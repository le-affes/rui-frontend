import { currentMonth, validMonth } from './domain/model.js';
import { createDevelopmentApi } from './persistence/api.js';
import { financialApi } from './persistence/financial-api.js';
import { createRemoteSession } from './state/remote-session.js';
import { $, svgIcon, notify, animateMonth } from './ui/common.js';
import { setupPlan } from './ui/plan.js';
import { setupForms } from './ui/forms.js';
import { setupCategories } from './ui/categories.js';
import { setupBackup } from './ui/backup.js';
import { setupReport } from './ui/report.js';
import { setupAccess } from './ui/access.js';

const api = createDevelopmentApi();
const financial = financialApi(api);
const remote = createRemoteSession({ api, financial, onChange: sessionChanged });
const state = Object.assign(remote.state, { month: currentMonth(), page: 'plan', categoryKind: 'expense', expanded: new Set() });
let access, writing = false, syncing, activityRequest, pendingSuccess, message = '';
let wasActive = false;
const views = new Map(), requests = new Set();
const context = { state, financial, mutate, readyToWrite, readView, reviewRevision, updateStatus };
const openEntry = setupForms(context);
const renderPlan = setupPlan({ ...context, openEntry, selectMonth });
const renderCategories = setupCategories(context);
const { renderReport, resetReport } = setupReport(context);
const closeProfile = setupBackup({ ...context, logout, exportData });
const pages = { plan: renderPlan, categories: renderCategories, report: renderReport };

function render() {
  if (state.active) pages[state.page]();
  updateStatus();
}
function updateStatus() {
  const pending = api.hasPending();
  const offline = !navigator.onLine || state.stale;
  $('storageError').textContent = writing ? 'Salvando…' : pending ?
    'Resultado pendente. Confirme a operação antes de continuar.' : message ||
    (offline && state.active ? 'Servidor indisponível ou dados desatualizados. Consulta disponível; alterações bloqueadas.' : '');
  $('retryWrite').hidden = !pending;
  $('retryWrite').disabled = writing || !navigator.onLine;
  for (const node of document.querySelectorAll('[data-write], [data-add], #periodEdit, #newCategory, [data-entry]'))
    node.disabled = offline || pending || writing;
  for (const dialog of document.querySelectorAll('dialog[open]')) {
    dialog.setAttribute('aria-busy', String(writing));
    let status = dialog.querySelector('.operation-status');
    if (!status) {
      status = document.createElement('p');
      status.className = 'operation-status';
      status.setAttribute('role', 'status');
      dialog.querySelector('.panel').append(status);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'small retry-operation';
      retry.textContent = 'Confirmar operação pendente';
      retry.onclick = retryWrite;
      dialog.querySelector('.panel').append(retry);
    }
    status.textContent = writing ? 'Salvando…' : pending ? 'Resultado pendente. Repita a mesma operação.' :
      offline ? 'Servidor indisponível. Aguarde a conexão para salvar.' : message;
    const retry = dialog.querySelector('.retry-operation');
    retry.hidden = !pending;
    retry.disabled = writing || !navigator.onLine;
    for (const field of dialog.querySelectorAll('input,select,button:not(.retry-operation)')) {
      if (field.matches('[data-close]')) field.disabled = writing;
      else if (field.matches('[type=submit],.danger,#resetPeriod')) field.disabled = writing || pending || offline;
      else if (field.matches('input,select')) field.disabled = writing || pending;
    }
  }
}
function sessionChanged() {
  if (!state.active && wasActive) {
    wasActive = false;
    views.clear();
    requests.clear();
    pendingSuccess = null;
    state.expanded.clear();
    closeProfile();
    renderPlan();
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    for (const form of document.querySelectorAll('dialog form')) form.reset();
    for (const node of document.querySelectorAll('#incomeList,#expenseList,#weeks,#categoryList,#reportList,#reportChart,#entryCategory'))
      node.replaceChildren();
    for (const id of ['balance','incomeTotal','expenseTotal','weeklyHero','reportTotal','reportPeriod','periodLabel','toast',
      'entryError','categoryError','periodError','dataError','storageError','accountName','accountEmail'])
      $(id).textContent = '';
    access?.show('Sessão encerrada. Conecte-se novamente.');
  }
  if (state.active) wasActive = true;
  render();
}
function readyToWrite() {
  if (!state.active || remote.expired()) throw new Error('Sessão encerrada.');
  if (writing) throw new Error('Aguarde a operação em andamento.');
  if (api.hasPending()) throw new Error('Confirme primeiro a operação pendente.');
  if (!navigator.onLine || state.stale) throw new Error('Sem conexão atualizada. Aguarde a sincronização.');
}
function conflict() {
  return Object.assign(new Error('Os dados mudaram. Revise os valores antes de salvar novamente.'), { status: 409 });
}
function reviewRevision(previous, description) {
  if (previous === state.revision) return previous;
  if (!confirm('Os dados foram atualizados. Dados atuais: ' + description +
    '\nDeseja continuar com os campos digitados usando a revisão atual?')) throw conflict();
  return state.revision;
}
async function mutate(expected, prepare, success = () => {}) {
  readyToWrite();
  writing = true;
  message = '';
  updateStatus();
  try {
    await syncing;
    if (!state.active || remote.expired()) throw new Error('Sessão encerrada.');
    if (!navigator.onLine || state.stale) throw new Error('Servidor indisponível.');
    if ((await financial.revision()).revision !== expected) throw conflict();
    if (!navigator.onLine || remote.expired()) throw new Error('Conexão ou sessão indisponível.');
    const perform = await prepare();
    if ((await financial.revision()).revision !== expected) throw conflict();
    if (!navigator.onLine || state.stale || !state.active || remote.expired())
      throw new Error('Servidor ou sessão indisponível.');
    pendingSuccess = success;
    await perform();
    pendingSuccess = null;
    if (!state.active || remote.expired()) return;
    await refreshAfterWrite();
    if (state.active) success();
  } catch (error) {
    if (error.status === 401) { remote.clear(); throw new Error('Sessão encerrada.'); }
    if (error.status === 409) {
      pendingSuccess = null;
      try { await remote.refresh(); } catch { state.stale = true; }
      throw conflict();
    }
    if (api.hasPending()) {
      state.stale = true;
      throw new Error('Resultado desconhecido. Use Confirmar operação pendente.');
    }
    if (error instanceof TypeError || error.name === 'TimeoutError' || error.status >= 500) {
      state.stale = true;
      throw new Error('Servidor indisponível. A alteração não foi salva. Seus campos foram preservados.');
    }
    throw error;
  } finally {
    writing = false;
    render();
  }
}
async function refreshAfterWrite() {
  try { await remote.refresh(); }
  catch (error) {
    if (error.status === 401) remote.clear();
    else {
      state.stale = true;
      message = 'Operação confirmada. Aguarde a atualização dos dados.';
    }
  }
}
async function retryWrite() {
  if (writing || !state.active || remote.expired() || !navigator.onLine || !api.hasPending()) return;
  writing = true;
  updateStatus();
  try {
    await api.retryPending();
    const success = pendingSuccess;
    pendingSuccess = null;
    await refreshAfterWrite();
    if (state.active) success?.();
  } catch (error) {
    if (error.status === 401) remote.clear();
    else if (!api.hasPending()) {
      pendingSuccess = null;
      message = 'Operação recusada. Revise os dados antes de tentar novamente.';
      await refreshAfterWrite();
      notify(message);
    } else notify('A confirmação continua pendente.');
  } finally {
    writing = false;
    render();
  }
}
function sync() {
  if (document.hidden || writing || !state.active || remote.expired()) return;
  if (!syncing) syncing = remote.check().then(() => {
    if (!state.stale && !api.hasPending()) message = '';
    updateStatus();
  }).finally(() => { syncing = null; });
}
// Só usa os detalhes remotos quando pertencem à revisão completa em exibição.
function readView(key, load) {
  const generation = state.generation, revision = state.revision, id = generation + ':' + revision + ':' + key;
  if (views.has(id)) return views.get(id);
  if (!state.active || state.stale || !navigator.onLine || writing || requests.has(id)) return null;
  requests.add(id);
  load().then(value => {
    if (state.active && state.generation === generation && state.revision === revision && value.revision === revision) {
      if (views.size >= 32) views.clear();
      views.set(id, value);
      render();
    }
  }).catch(error => {
    if (state.generation !== generation) return;
    if (error.status === 401) remote.clear();
    else if (state.active) { state.stale = true; updateStatus(); }
  }).finally(() => requests.delete(id));
  return null;
}
async function exportData() {
  if (!state.active || remote.expired() || !navigator.onLine || state.stale)
    throw new Error('Conecte-se para exportar os dados.');
  try { return await financial.export(); }
  catch (error) { if (error.status === 401) remote.clear(); throw error; }
}
async function logout() {
  if (api.hasPending() && !confirm('Há uma operação sem confirmação. Sair elimina a chave necessária para repeti-la. Continuar?')) return;
  if (!writing) {
    try { if (navigator.onLine) await api.logout(); }
    catch { /* A sessão local é descartada mesmo se o servidor estiver indisponível. */ }
    finally { remote.clear(); }
  }
}
function selectMonth(next) {
  if (!validMonth(next) || state.month === next) return;
  const direction = next > state.month ? 1 : -1;
  state.month = next;
  state.expanded.clear();
  render();
  animateMonth($('monthname'), direction);
  animateMonth($('planPage'), direction);
}
function navigate(next) {
  if (state.page === next) return;
  state.page = next;
  state.expanded.clear();
  resetReport();
  document.querySelector('.monthbar').hidden = next !== 'plan';
  for (const page of Object.keys(pages)) $(page + 'Page').hidden = page !== next;
  for (const button of document.querySelectorAll('[data-page]')) {
    if (button.dataset.page === next) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  render();
  window.scrollTo(0, 0);
}
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(svgIcon(node.dataset.icon));
for (const button of document.querySelectorAll('[data-page]')) button.onclick = () => navigate(button.dataset.page);
$('retryWrite').onclick = retryWrite;
access = setupAccess({
  active: () => state.active,
  login: async secret => {
    if (!navigator.onLine) throw new Error('Sem conexão.');
    await remote.login(secret);
    views.clear();
    message = '';
    state.month = currentMonth();
    state.categoryKind = 'expense';
    state.expanded.clear();
    navigate('plan');
    render();
  },
  onVisibilityChange(open) {
    for (const node of document.querySelectorAll('.head, main.wrap, .tabbar')) node.hidden = open;
    if (open) closeProfile();
    if (!open) render();
  },
});
for (const event of ['pointerdown', 'keydown', 'input', 'click']) {
  document.addEventListener(event, e => {
    if (!e.isTrusted || !state.active || remote.expired() || !navigator.onLine || activityRequest) return;
    activityRequest = remote.activity().finally(() => { activityRequest = null; });
  }, true);
}
document.addEventListener('visibilitychange', () => { remote.expired(); sync(); });
window.addEventListener('pageshow', () => { remote.expired(); sync(); });
window.addEventListener('focus', sync);
window.addEventListener('online', sync);
window.addEventListener('offline', () => { state.stale = true; updateStatus(); });
setInterval(sync, 60000);
setInterval(() => remote.expired(), 1000);
document.addEventListener('cancel', e => { if (writing) e.preventDefault(); }, true);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A primeira instalação também dispara este evento. A atualização de um
    // shell existente é aplicada ao reabrir ou recarregar a página.
    if (state.active) notify('Nova versão disponível. Reabra o Rui após concluir sua edição.');
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(() => notify('Modo offline indisponível.'));
}

