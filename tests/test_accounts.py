"""Account registration, login, isolation and HTTP auth tests."""

from __future__ import annotations

import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from app import accounts, config, db, library, server
from tests.base import TempDataTestCase


class TestAccounts(TempDataTestCase):
    def test_register_login_authenticate_and_logout(self):
        result = accounts.register(" Learner@QQ.COM ", "safe-pass-123")
        self.assertEqual(result["user"]["email"], "learner@qq.com")
        self.assertRegex(result["token"], r"^[A-Za-z0-9_-]+$")
        self.assertEqual(accounts.authenticate(result["token"])["id"], result["user"]["id"])

        with accounts._connect() as conn:
            stored = conn.execute(
                "SELECT password_hash FROM users WHERE id = ?", (result["user"]["id"],)
            ).fetchone()["password_hash"]
        self.assertTrue(stored.startswith("pbkdf2_sha256$"))
        self.assertNotIn("safe-pass-123", stored)

        with self.assertRaisesRegex(accounts.AccountError, "已经注册"):
            accounts.register("learner@qq.com", "another-pass-456")
        with self.assertRaisesRegex(accounts.AccountError, "邮箱或密码错误"):
            accounts.login("learner@qq.com", "wrong-password")

        logged_in = accounts.login("LEARNER@qq.com", "safe-pass-123")
        self.assertNotEqual(logged_in["token"], result["token"])
        self.assertTrue(accounts.logout(logged_in["token"]))
        self.assertIsNone(accounts.authenticate(logged_in["token"]))
        self.assertIsNotNone(accounts.authenticate(result["token"]))

    def test_validation_rejects_bad_email_and_short_password(self):
        for email in ("", "not-an-email", "a@b", "@qq.com"):
            with self.subTest(email=email):
                with self.assertRaises(accounts.AccountError):
                    accounts.register(email, "12345678")
        with self.assertRaisesRegex(accounts.AccountError, "至少需要 8 个字符"):
            accounts.register("user@qq.com", "1234567")
        with self.assertRaisesRegex(accounts.AccountError, "不能全部是空格"):
            accounts.register("user@qq.com", "        ")

    def test_password_hashes_use_unique_salts(self):
        first = accounts.hash_password("same-password", iterations=100_000)
        second = accounts.hash_password("same-password", iterations=100_000)
        self.assertNotEqual(first, second)
        self.assertTrue(accounts.verify_password("same-password", first))
        self.assertTrue(accounts.verify_password("same-password", second))
        self.assertFalse(accounts.verify_password("other-password", first))

    def test_state_is_private_and_validated(self):
        first = accounts.register("one@qq.com", "password-123")
        second = accounts.register("two@qq.com", "password-456")
        accounts.save_state(first["user"]["id"], {
            "game": '{"coins":12}', "loop": '{"enabled":true}',
        })
        self.assertEqual(accounts.get_state(first["user"]["id"])["game"], '{"coins":12}')
        self.assertEqual(accounts.get_state(second["user"]["id"]), {})
        with self.assertRaises(accounts.AccountError):
            accounts.save_state(first["user"]["id"], {"unexpected": "value"})
        with self.assertRaises(accounts.AccountError):
            accounts.save_state(first["user"]["id"], {"game": "x" * (300 * 1024)})


class TestAccountDatabaseIsolation(TempDataTestCase):
    def _insert_book(self, title: str) -> None:
        with db.session() as conn:
            conn.execute(
                "INSERT INTO textbooks(title, status, created_at) VALUES(?,?,?)",
                (title, "parsed", db.now()),
            )

    def test_first_account_can_adopt_guest_library(self):
        self._insert_book("Guest Book")
        original = config.ADOPT_GUEST_DATA
        config.ADOPT_GUEST_DATA = True
        try:
            result = accounts.register("owner@qq.com", "password-123")
        finally:
            config.ADOPT_GUEST_DATA = original
        self.assertTrue(accounts.user_db_path(result["user"]["id"]).exists())
        with db.database(accounts.user_db_path(result["user"]["id"])):
            self.assertEqual([book["title"] for book in library.list_textbooks()], ["Guest Book"])
        # Guest data itself remains available for the local, logged-out mode.
        self.assertEqual([book["title"] for book in library.list_textbooks()], ["Guest Book"])

    def test_accounts_have_separate_vocab_and_state_databases(self):
        original = config.ADOPT_GUEST_DATA
        config.ADOPT_GUEST_DATA = False
        try:
            first = accounts.register("one@qq.com", "password-123")
            second = accounts.register("two@qq.com", "password-456")
        finally:
            config.ADOPT_GUEST_DATA = original

        first_path = accounts.user_db_path(first["user"]["id"])
        second_path = accounts.user_db_path(second["user"]["id"])
        with db.database(first_path):
            self._insert_book("Only One")
            self.assertEqual([b["title"] for b in library.list_textbooks()], ["Only One"])
        with db.database(second_path):
            self.assertEqual(library.list_textbooks(), [])
            self._insert_book("Only Two")
            self.assertEqual([b["title"] for b in library.list_textbooks()], ["Only Two"])
        with db.database(first_path):
            self.assertEqual([b["title"] for b in library.list_textbooks()], ["Only One"])


class TestAccountHttp(TempDataTestCase):
    def setUp(self):
        super().setUp()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)
        super().tearDown()

    def request(self, method, path, body=None, token=None):
        data = None if body is None else json.dumps(body).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def test_register_me_logout_and_protected_data(self):
        status, registered = self.request("POST", "/api/auth/register", {
            "email": "http@qq.com", "password": "password-123",
        })
        self.assertEqual(status, 201)
        token = registered["token"]
        status, me = self.request("GET", "/api/auth/me", token=token)
        self.assertEqual((status, me["user"]["email"]), (200, "http@qq.com"))
        status, books = self.request("GET", "/api/textbooks", token=token)
        self.assertEqual((status, books), (200, {"textbooks": []}))

        status, saved = self.request("POST", "/api/account/state", {
            "state": {"game": '{"coins":9}'},
        }, token=token)
        self.assertEqual(status, 200)
        status, loaded = self.request("GET", "/api/account/state", token=token)
        self.assertEqual(loaded["state"]["game"], '{"coins":9}')

        status, _ = self.request("POST", "/api/auth/logout", {}, token=token)
        self.assertEqual(status, 200)
        status, rejected = self.request("GET", "/api/textbooks", token=token)
        self.assertEqual(status, 401)
        self.assertIn("过期", rejected["error"])

    def test_required_account_blocks_anonymous_data_access(self):
        original = config.REQUIRE_ACCOUNT
        config.REQUIRE_ACCOUNT = True
        try:
            status, payload = self.request("GET", "/api/textbooks")
        finally:
            config.REQUIRE_ACCOUNT = original
        self.assertEqual(status, 401)
        self.assertIn("先登录", payload["error"])


if __name__ == "__main__":
    unittest.main()
