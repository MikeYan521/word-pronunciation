"""Self-owned email/password accounts, sessions and per-user data isolation.

Only Python's standard library is used.  Passwords are stored as salted
PBKDF2-HMAC-SHA256 verifiers; session tokens are random 256-bit values and only
their SHA-256 digests are kept in the account database.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from . import config, db


_EMAIL_RE = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)
_PASSWORD_SCHEME = "pbkdf2_sha256"
_MIN_PASSWORD_LENGTH = 8
_MAX_PASSWORD_LENGTH = 256
_MAX_STATE_BYTES = 256 * 1024
_initialized_paths: set[Path] = set()
_ready_user_dbs: set[Path] = set()
_init_lock = threading.Lock()

_SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS user_state (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


class AccountError(ValueError):
    """A user-facing registration/login validation error."""


def accounts_db_path() -> Path:
    return config.DATA_DIR / "accounts.sqlite3"


def user_db_path(user_id: int) -> Path:
    return config.DATA_DIR / "users" / f"{int(user_id)}.sqlite3"


def _connect() -> sqlite3.Connection:
    path = accounts_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _init_lock:
        if path not in _initialized_paths:
            setup = sqlite3.connect(path, timeout=30)
            try:
                setup.executescript(_SCHEMA)
                setup.commit()
            finally:
                setup.close()
            _initialized_paths.add(path)
    conn = sqlite3.connect(path, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    _connect().close()


def _b64encode(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")


def _b64decode(value: str) -> bytes:
    return base64.b64decode(value.encode("ascii"), validate=True)


def normalize_email(value: Any) -> str:
    email = str(value or "").strip().lower()
    if len(email) > 254 or not _EMAIL_RE.fullmatch(email):
        raise AccountError("请输入有效的邮箱地址")
    return email


def validate_password(value: Any) -> str:
    password = str(value or "")
    if len(password) < _MIN_PASSWORD_LENGTH:
        raise AccountError(f"密码至少需要 {_MIN_PASSWORD_LENGTH} 个字符")
    if len(password) > _MAX_PASSWORD_LENGTH:
        raise AccountError(f"密码不能超过 {_MAX_PASSWORD_LENGTH} 个字符")
    if not password.strip():
        raise AccountError("密码不能全部是空格")
    return password


def hash_password(password: str, *, iterations: int | None = None,
                  salt: bytes | None = None) -> str:
    rounds = int(iterations or config.ACCOUNT_PBKDF2_ITERATIONS)
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, rounds, dklen=32
    )
    return f"{_PASSWORD_SCHEME}${rounds}${_b64encode(salt)}${_b64encode(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, rounds_text, salt_text, digest_text = str(encoded).split("$", 3)
        if scheme != _PASSWORD_SCHEME:
            return False
        rounds = int(rounds_text)
        if rounds < 100_000 or rounds > 5_000_000:
            return False
        salt = _b64decode(salt_text)
        expected = _b64decode(digest_text)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, rounds, dklen=len(expected)
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _public_user(row: sqlite3.Row | dict[str, Any]) -> dict[str, Any]:
    return {"id": int(row["id"]), "email": row["email"], "created_at": row["created_at"]}


def _iso_utc(timestamp: float | None = None) -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(timestamp or time.time()))


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _issue_session(conn: sqlite3.Connection, user_id: int) -> str:
    now = int(time.time())
    conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
    token = secrets.token_urlsafe(32)
    expires_at = now + max(1, config.ACCOUNT_SESSION_DAYS) * 86400
    conn.execute(
        "INSERT INTO sessions(token_hash, user_id, created_at, expires_at, last_seen_at) "
        "VALUES(?,?,?,?,?)",
        (_token_digest(token), user_id, now, expires_at, now),
    )
    return token


def _copy_guest_database(target: Path) -> bool:
    """Copy the local guest DB into a brand-new account database."""
    source = config.DB_PATH
    if not source.exists() or source.resolve() == target.resolve():
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    src = sqlite3.connect(source, timeout=30)
    dst = sqlite3.connect(target, timeout=30)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    return True


def ensure_user_database(user_id: int, *, adopt_guest: bool | None = None) -> Path:
    """Create/upgrade a user's isolated vocabulary database."""
    target = user_db_path(user_id)
    with _init_lock:
        if target in _ready_user_dbs and target.exists():
            return target
    target.parent.mkdir(parents=True, exist_ok=True)
    should_adopt = config.ADOPT_GUEST_DATA if adopt_guest is None else adopt_guest
    if not target.exists() and should_adopt:
        _copy_guest_database(target)
    db.init_db(target)
    with _init_lock:
        _ready_user_dbs.add(target)
    return target


def register(email: Any, password: Any) -> dict[str, Any]:
    clean_email = normalize_email(email)
    clean_password = validate_password(password)
    password_hash = hash_password(clean_password)
    conn = _connect()
    try:
        created_at = _iso_utc()
        try:
            cur = conn.execute(
                "INSERT INTO users(email, password_hash, created_at) VALUES(?,?,?)",
                (clean_email, password_hash, created_at),
            )
        except sqlite3.IntegrityError as exc:
            raise AccountError("这个邮箱已经注册，请直接登录") from exc
        user_id = int(cur.lastrowid)
        token = _issue_session(conn, user_id)
        conn.commit()
    finally:
        conn.close()
    ensure_user_database(user_id)
    return {
        "token": token,
        "user": {"id": user_id, "email": clean_email, "created_at": created_at},
    }


def login(email: Any, password: Any) -> dict[str, Any]:
    clean_email = normalize_email(email)
    candidate = str(password or "")
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT id, email, password_hash, created_at FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()
        if row is None or not verify_password(candidate, row["password_hash"]):
            raise AccountError("邮箱或密码错误")
        token = _issue_session(conn, int(row["id"]))
        conn.commit()
        user = _public_user(row)
    finally:
        conn.close()
    ensure_user_database(user["id"])
    return {"token": token, "user": user}


def authenticate(token: Any) -> dict[str, Any] | None:
    if not token:
        return None
    conn = _connect()
    try:
        now = int(time.time())
        row = conn.execute(
            "SELECT u.id, u.email, u.created_at, s.expires_at "
            "FROM sessions s JOIN users u ON u.id = s.user_id "
            "WHERE s.token_hash = ? AND s.expires_at > ?",
            (_token_digest(str(token)), now),
        ).fetchone()
        if row is None:
            return None
        conn.execute(
            "UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?",
            (now, _token_digest(str(token))),
        )
        conn.commit()
        return _public_user(row)
    finally:
        conn.close()


def logout(token: Any) -> bool:
    if not token:
        return False
    conn = _connect()
    try:
        cur = conn.execute(
            "DELETE FROM sessions WHERE token_hash = ?", (_token_digest(str(token)),)
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def get_state(user_id: int) -> dict[str, Any]:
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT state_json FROM user_state WHERE user_id = ?", (int(user_id),)
        ).fetchone()
    finally:
        conn.close()
    if row is None:
        return {}
    try:
        state = json.loads(row["state_json"])
        return state if isinstance(state, dict) else {}
    except (TypeError, ValueError):
        return {}


def save_state(user_id: int, state: Any) -> dict[str, Any]:
    if not isinstance(state, dict):
        raise AccountError("同步数据格式错误")
    # Only small client preferences/game snapshots belong here.  Books and
    # learning records live in the per-user relational database.
    for key, value in state.items():
        if key not in {"game", "loop"} or not isinstance(value, str):
            raise AccountError("同步数据包含不支持的字段")
    encoded = json.dumps(state, ensure_ascii=False, separators=(",", ":"))
    if len(encoded.encode("utf-8")) > _MAX_STATE_BYTES:
        raise AccountError("同步数据过大")
    conn = _connect()
    try:
        conn.execute(
            "INSERT INTO user_state(user_id, state_json, updated_at) VALUES(?,?,?) "
            "ON CONFLICT(user_id) DO UPDATE SET "
            "state_json = excluded.state_json, updated_at = excluded.updated_at",
            (int(user_id), encoded, _iso_utc()),
        )
        conn.commit()
    finally:
        conn.close()
    return state
