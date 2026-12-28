// Dedicated login/register page. Card layout and flip interaction are adapted
// from Lowin (nauvalazhar/lowin, MIT) — see web/vendor/lowin/LICENSE.txt.

import { authenticate, getAccountContext } from '../account.js?v=20261228-2';
import { toast } from '../ui.js?v=20261228-2';
import { onUnmount } from '../lifecycle.js?v=20261228-2';
import { LowinAuth } from '../../vendor/lowin/auth.js?v=20261228-2';

const PAGE_TEMPLATE = `
<div class="lowin">
  <a class="lowin-home" href="#/">← 返回单词学习</a>
  <div class="lowin-brand">
    <img src="assets/red-panda-hero.png?v=20261228-2" alt="English Buddy">
  </div>
  <div class="lowin-wrapper">
    <div class="lowin-box lowin-login">
      <div class="lowin-box-inner">
        <form id="login-form" novalidate>
          <p>登录后继续你的单词学习</p>
          <div class="lowin-notice" data-service-notice role="status"></div>
          <div class="lowin-group">
            <label for="login-email">邮箱</label>
            <input class="lowin-input" id="login-email" name="email" type="email"
              autocomplete="username" inputmode="email" placeholder="name@qq.com" required>
          </div>
          <div class="lowin-group">
            <label for="login-password">密码</label>
            <input class="lowin-input" id="login-password" name="password" type="password"
              autocomplete="current-password" placeholder="输入密码" minlength="8" maxlength="256" required>
          </div>
          <div class="lowin-error" id="login-error" role="alert" aria-live="polite"></div>
          <button class="lowin-btn login-btn" type="submit">登录</button>
          <div class="text-foot">
            还没有账号？<a href="#/register" class="register-link">立即注册</a>
          </div>
        </form>
      </div>
    </div>

    <div class="lowin-box lowin-register">
      <div class="lowin-box-inner">
        <form id="register-form" novalidate>
          <p>创建账号，同步单词书与学习记录</p>
          <div class="lowin-notice" data-service-notice role="status"></div>
          <div class="lowin-group">
            <label for="register-email">邮箱</label>
            <input class="lowin-input" id="register-email" name="email" type="email"
              autocomplete="username" inputmode="email" placeholder="name@qq.com" required>
          </div>
          <div class="lowin-group">
            <label for="register-password">密码</label>
            <input class="lowin-input" id="register-password" name="password" type="password"
              autocomplete="new-password" placeholder="至少 8 个字符" minlength="8" maxlength="256" required>
          </div>
          <div class="lowin-group">
            <label for="register-confirm">确认密码</label>
            <input class="lowin-input" id="register-confirm" name="password_confirm" type="password"
              autocomplete="new-password" placeholder="再次输入密码" minlength="8" maxlength="256" required>
          </div>
          <div class="lowin-error" id="register-error" role="alert" aria-live="polite"></div>
          <button class="lowin-btn register-btn" type="submit">注册并登录</button>
          <div class="text-foot">
            已有账号？<a href="#/login" class="login-link">返回登录</a>
          </div>
        </form>
      </div>
    </div>
  </div>

  <footer class="lowin-footer">
    界面基于 <a href="https://github.com/nauvalazhar/lowin" target="_blank"
      rel="noopener noreferrer">Lowin · @itskodinger (MIT)</a>
  </footer>
</div>`;

function validateCredentials(emailInput, passwordInput, errorBox, { registering = false } = {}) {
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!email || !emailInput.checkValidity()) {
    errorBox.textContent = '请输入有效的邮箱地址';
    emailInput.focus();
    return null;
  }
  if (!password) {
    errorBox.textContent = '请输入密码';
    passwordInput.focus();
    return null;
  }
  if (password.length < 8) {
    errorBox.textContent = '密码至少需要 8 个字符';
    passwordInput.focus();
    return null;
  }
  if (registering) {
    const confirmInput = document.getElementById('register-confirm');
    if (password !== confirmInput.value) {
      errorBox.textContent = '两次输入的密码不一致';
      confirmInput.focus();
      return null;
    }
  }
  return { email, password };
}

export async function render(root, mode = 'login') {
  const initialMode = mode === 'register' ? 'register' : 'login';
  const context = getAccountContext();
  if (context.session?.token) {
    location.hash = '/';
    return;
  }

  document.body.classList.add('auth-page-active');
  onUnmount(() => document.body.classList.remove('auth-page-active'));
  root.innerHTML = PAGE_TEMPLATE;

  const serviceNotices = root.querySelectorAll('[data-service-notice]');
  const submitButtons = root.querySelectorAll('.lowin-btn');
  if (!context.available) {
    const message = context.backendError
      ? `账号服务未连接：${context.backendError}`
      : '当前是浏览器本地模式。要使用邮箱账号和跨设备同步，请启动 Python 后端，'
        + '或在 web/config.js 中配置账号后端的 HTTPS 地址。';
    serviceNotices.forEach((node) => {
      node.textContent = message;
      node.classList.add('show');
    });
    submitButtons.forEach((button) => { button.disabled = true; });
  }

  const auth = new LowinAuth(root.querySelector('.lowin'));
  auth.init({
    initial: initialMode,
    onModeChange(nextMode) {
      root.querySelector('#login-error').textContent = '';
      root.querySelector('#register-error').textContent = '';
      const target = root.querySelector(nextMode === 'register' ? '#register-email' : '#login-email');
      setTimeout(() => target?.focus(), 520);
    },
  });

  const loginForm = root.querySelector('#login-form');
  const registerForm = root.querySelector('#register-form');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('.login-btn');
    const errorBox = root.querySelector('#login-error');
    errorBox.textContent = '';
    if (button.disabled) return;
    const values = validateCredentials(
      root.querySelector('#login-email'),
      root.querySelector('#login-password'),
      errorBox,
    );
    if (!values) return;
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = '正在登录…';
    try {
      await authenticate('login', values.email, values.password);
      button.textContent = '登录成功，正在进入…';
      toast('登录成功', 'ok');
      location.reload();
    } catch (err) {
      errorBox.textContent = err?.message || '登录失败，请稍后再试';
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = registerForm.querySelector('.register-btn');
    const errorBox = root.querySelector('#register-error');
    errorBox.textContent = '';
    if (button.disabled) return;
    const values = validateCredentials(
      root.querySelector('#register-email'),
      root.querySelector('#register-password'),
      errorBox,
      { registering: true },
    );
    if (!values) return;
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = '正在创建账号…';
    try {
      await authenticate('register', values.email, values.password);
      button.textContent = '注册成功，正在进入…';
      toast('注册成功，已登录并开启同步', 'ok');
      location.reload();
    } catch (err) {
      errorBox.textContent = err?.message || '注册失败，请稍后再试';
      button.disabled = false;
      button.textContent = originalText;
    }
  });
}
