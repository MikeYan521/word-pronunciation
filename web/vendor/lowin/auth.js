/*
 * Lowin login/register flip animation.
 * Source: https://github.com/nauvalazhar/lowin (MIT)
 * Copyright (c) 2018 itskodinger
 * Adapted for the English Buddy account page.
 */

export class LowinAuth {
  constructor(root) {
    this.root = root;
    this.brand = root.querySelector('.lowin-brand');
    this.wrapper = root.querySelector('.lowin-wrapper');
    this.loginBox = root.querySelector('.lowin-login');
    this.registerBox = root.querySelector('.lowin-register');
    this.footer = root.querySelector('.lowin-footer');
    this.registerLink = root.querySelector('.register-link');
    this.loginLink = root.querySelector('.login-link');
    this.wrapperHeight = 0;
    this.current = 'login';
    this.switching = false;
  }

  setHeight(height) {
    this.wrapper.style.minHeight = `${height}px`;
  }

  brandBounce() {
    this.brand.classList.remove('lowin-animated');
    this.brand.classList.add('lowin-animated');
    setTimeout(() => this.brand.classList.remove('lowin-animated'), 1000);
  }

  register(event) {
    event?.preventDefault();
    this.current = 'register';
    this.loginBox.classList.remove('lowin-animatedback');
    this.loginBox.classList.add('lowin-animated');
    setTimeout(() => {
      this.loginBox.style.display = 'none';
      this.loginBox.classList.remove('lowin-animated');
    }, 500);

    this.registerBox.classList.remove('lowin-animated-flipback');
    this.registerBox.style.display = 'block';
    this.registerBox.classList.add('lowin-animated-flip');
    this.setHeight(this.registerBox.offsetHeight + this.footer.offsetHeight);
  }

  login(event) {
    event?.preventDefault();
    this.current = 'login';
    this.registerBox.classList.remove('lowin-animated-flip');
    this.registerBox.classList.add('lowin-animated-flipback');
    this.loginBox.style.display = 'block';
    this.loginBox.classList.remove('lowin-animated', 'lowin-flip');
    this.loginBox.classList.add('lowin-animatedback');
    setTimeout(() => {
      this.registerBox.style.display = 'none';
    }, 500);
    setTimeout(() => {
      this.registerBox.classList.remove('lowin-animated-flipback');
      this.loginBox.classList.remove('lowin-animatedback');
    }, 1000);
    this.setHeight(this.loginBox.offsetHeight + this.footer.offsetHeight);
  }

  showInitial(mode = 'login') {
    this.setHeight(
      (mode === 'register' ? this.registerBox : this.loginBox).offsetHeight
      + this.footer.offsetHeight,
    );
    if (mode === 'register') {
      this.loginBox.style.display = 'none';
      this.loginBox.classList.add('lowin-flip');
      this.registerBox.style.display = 'block';
      this.registerBox.classList.remove('lowin-flip');
      this.current = 'register';
    } else {
      this.registerBox.style.display = 'none';
      this.registerBox.classList.add('lowin-flip');
      this.loginBox.style.display = 'block';
      this.loginBox.classList.remove('lowin-flip');
      this.current = 'login';
    }
  }

  switchTo(mode, animate = true) {
    if (this.switching || mode === this.current) return;
    this.switching = true;
    if (animate) this.brandBounce();
    if (mode === 'register') this.register();
    else this.login();
    setTimeout(() => { this.switching = false; }, 1000);
  }

  init({ initial = 'login', onModeChange = null } = {}) {
    this.showInitial(initial);
    this.registerLink?.addEventListener('click', (event) => {
      event.preventDefault();
      if (this.current === 'register' || this.switching) return;
      this.switchTo('register');
      history.replaceState(null, '', '#/register');
      onModeChange?.('register');
    });
    this.loginLink?.addEventListener('click', (event) => {
      event.preventDefault();
      if (this.current === 'login' || this.switching) return;
      this.switchTo('login');
      history.replaceState(null, '', '#/login');
      onModeChange?.('login');
    });
  }
}
