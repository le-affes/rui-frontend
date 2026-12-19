import { $ } from './common.js';

// Cadastro e login locais. As contas são descartadas ao reiniciar o Go.
export function setupAccess({ login, active, onVisibilityChange }) {
  const page = $('accessPage');
  const form = $('accessForm');
  const title = $('accessTitle');
  const name = $('accessName');
  const email = $('accessEmail');
  const password = $('accessPassword');
  const confirm = $('accessConfirm');
  const error = $('accessError');
  const status = $('accessStatus');
  const welcome = $('welcomeView');
  const auth = $('authView');
  const switchLink = $('accessLink');
  const originalTitle = document.title;
  const toggles = form.querySelectorAll('[aria-controls]');
  let signup = false;

  function setVisible(button, visible) {
    $(button.getAttribute('aria-controls')).type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
  }
  for (const button of toggles) {
    button.onclick = () => setVisible(button, button.getAttribute('aria-pressed') !== 'true');
  }

  function clearFeedback() {
    const invalid = form.querySelector('[aria-invalid]');
    invalid?.removeAttribute('aria-invalid');
    invalid?.removeAttribute('aria-describedby');
    error.textContent = '';
    status.textContent = '';
    form.insertBefore(error, $('accessSubmit'));
  }
  function reset() {
    form.reset();
    for (const button of toggles) setVisible(button, false);
    clearFeedback();
    $('welcomeStatus').textContent = '';
  }
  function showError(input, message) {
    input.closest('.access-field').append(error);
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    input.focus();
  }
  form.oninput = clearFeedback;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if ($('accessSubmit').disabled) return;
    clearFeedback();
    if (!navigator.onLine) return showError(password, 'Conecte-se à rede para iniciar a sessão.');
    if (signup && !name.value.trim()) return showError(name, 'Informe seu nome.');
    if (!email.validity.valid) return showError(email, 'Informe um e-mail válido.');
    if (password.value.length < 8) return showError(password, 'Informe uma senha com pelo menos 8 caracteres.');
    if (signup && !confirm.value) return showError(confirm, 'Confirme sua senha.');
    if (signup && password.value !== confirm.value)
      return showError(confirm, 'As senhas não coincidem.');
    const credentials = { signup, name: name.value.trim(), email: email.value.trim(), password: password.value };
    password.value = '';
    confirm.value = '';
    $('accessSubmit').disabled = true;
    status.textContent = signup ? 'Criando conta…' : 'Entrando…';
    try {
      await login(credentials);
      location.hash = '';
      changeScreen();
    } catch (err) {
      error.textContent = err.status ? err.message : 'Não foi possível conectar ao servidor local.';
      status.textContent = '';
    } finally {
      $('accessSubmit').disabled = false;
    }
  };

  function isAccessRoute() {
    return !active() || location.hash === '#login' || location.hash === '#cadastro';
  }

  function renderScreen() {
    const open = isAccessRoute();
    if (!open && page.hidden) return;
    if (page.hidden || !open) {
      document.querySelector('dialog[open]')?.close();
      page.hidden = !open;
      document.body.classList.toggle('access-mode', open);
      onVisibilityChange(open);
    }
    if (open) {
      signup = location.hash === '#cadastro';
      const home = !signup && location.hash !== '#login';
      page.classList.toggle('welcome', home);
      welcome.hidden = !home;
      auth.hidden = home;
      $('accessBack').hidden = home;
      if (home) {
        page.classList.remove('signup');
        $('accessPose').src = 'assets/Rui_pose_12.png';
        document.title = 'Rui · Bem-vindo';
        $('welcomeTitle').focus({ preventScroll: true });
        window.scrollTo(0, 0);
        return;
      }
      page.classList.toggle('signup', signup);
      for (const input of [name, confirm]) {
        input.disabled = !signup;
        input.closest('.access-field').hidden = !signup;
      }
      email.disabled = false;
      email.closest('.access-field').hidden = false;
      document.querySelector('label[for="accessPassword"]').textContent = 'Senha';
      password.autocomplete = signup ? 'new-password' : 'current-password';
      $('accessHint').textContent = 'Desenvolvimento local. Use dados fictícios. As contas somem ao reiniciar o servidor.';
      $('accessPose').src = signup ? 'assets/Rui_pose_10.png' : 'assets/Rui_pose_08.png';
      title.textContent = signup ? 'Criar conta' : 'Entrar no Rui';
      document.title = 'Rui · ' + title.textContent;
      $('accessSubmit').querySelector('span').textContent = signup ? 'Criar conta' : 'Entrar';
      page.querySelector('.access-switch span').textContent = signup ? 'Já tem conta?' : 'Ainda não tem conta?';
      switchLink.textContent = signup ? 'Entrar' : 'Criar conta';
      switchLink.href = signup ? '#login' : '#cadastro';
      title.focus({ preventScroll: true });
    } else {
      document.title = originalTitle;
      $('settings').focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }

  function changeScreen(event) {
    if (page.hidden && !isAccessRoute()) return;
    // Limpa os campos antes de o navegador capturar a tela de saída.
    reset();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      renderScreen();
    } else if (event && document.startViewTransition) {
      document.startViewTransition(renderScreen);
    } else {
      // Acesso direto ou navegador sem suporte à transição entre telas.
      renderScreen();
      const content = page.hidden ? document.querySelector('main.wrap') : page.querySelector('.access-wrap');
      content.animate?.(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  }

  for (const button of document.querySelectorAll('[data-access]')) {
    button.onclick = () => { location.hash = button.dataset.access; };
  }
  switchLink.onclick = event => { if ($('accessSubmit').disabled) event.preventDefault(); };
  $('accessBack').onclick = () => {
    if (!$('accessSubmit').disabled) location.hash = '';
  };
  window.addEventListener('hashchange', changeScreen);
  window.addEventListener('pagehide', reset);
  changeScreen();
  return { show(message = '') {
    history.replaceState(null, '', location.pathname + location.search);
    reset();
    renderScreen();
    if (message) $('welcomeStatus').textContent = message;
  }};
}
