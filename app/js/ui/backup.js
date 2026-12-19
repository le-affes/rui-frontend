import { $, el } from './common.js';
import { exportBackup } from '../persistence/local.js';
export function setupBackup({ state, exportData, logout, updateStatus }) {
  const profile = $('settings');
  const menu = $('profileMenu');
  function closeProfile(restoreFocus = false) {
    menu.hidden = true;
    profile.setAttribute('aria-expanded', 'false');
    if (restoreFocus) profile.focus({ preventScroll: true });
  }
  profile.onclick = () => {
    if (!menu.hidden) return closeProfile();
    $('accountName').textContent = state.account?.name || 'Sessão de desenvolvimento';
    $('accountEmail').textContent = state.account?.email || '';
    menu.hidden = false;
    profile.setAttribute('aria-expanded', 'true');
  };
  document.addEventListener('click', event => {
    if (!menu.hidden && !event.target.closest('.profile-control')) closeProfile();
  });
  document.addEventListener('focusin', event => {
    if (!menu.hidden && !event.target.closest('.profile-control')) closeProfile();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeProfile(true);
    }
  });
  $('openData').onclick = () => {
    closeProfile(true);
    $('dataError').textContent = '';
    $('dataDialog').showModal();
    updateStatus();
  };
  $('logout').onclick = async () => {
    closeProfile(true);
    $('logout').disabled = true;
    try { await logout(); }
    finally { $('logout').disabled = false; }
  };
  $('export').onclick = async () => {
    $('export').disabled = true;
    try {
      const blob = new Blob([exportBackup(await exportData())], { type: 'application/json' }),
        url = URL.createObjectURL(blob),
        a = el('a');
      a.href = url;
      a.download = 'meu-orcamento-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      $('dataError').textContent = error.message;
    } finally {
      $('export').disabled = false;
    }
  };
  return closeProfile;
}
