import { validate } from '../domain/model.js';

// Os dados financeiros e as credenciais ficam somente na memória desta aba.
export function createRemoteSession({ api, financial, now = () => Date.now(), onChange = () => {} }) {
  const timeout = 20 * 60 * 1000;
  const empty = () => validate({ version: 1, entries: [], periods: {}, categories: [] });
  const state = { data: empty(), revision: null, active: false, stale: false, busy: false, generation: 0, account: null };
  let lastActivity = 0;
  let generation = 0;
  let checkPromise;
  function publish() { onChange(state); }
  function clear() {
    generation++;
    state.generation = generation;
    checkPromise = null;
    api.clear();
    state.data = empty();
    state.account = null;
    state.revision = null;
    state.active = false;
    state.stale = false;
    state.busy = false;
    lastActivity = 0;
    publish();
  }
  async function login(secret) {
    clear();
    const token = generation;
    const started = now();
    state.busy = true;
    publish();
    try {
      const account = await api.login(secret);
      const snapshot = await financial.snapshot();
      if (generation !== token) return;
      state.data = snapshot.data;
      state.account = account || null;
      state.revision = snapshot.revision;
      state.active = true;
      lastActivity = started;
    } catch (error) {
      if (generation === token) clear();
      throw error;
    } finally {
      if (generation === token) { state.busy = false; publish(); }
    }
  }
  function expired() {
    if (state.active && now() - lastActivity >= timeout) {
      clear();
      return true;
    }
    return false;
  }
  async function activity() {
    if (!state.active || expired()) return;
    const token = generation;
    const started = now();
    try {
      await financial.activity();
      if (generation === token && !expired()) lastActivity = Math.max(lastActivity, started);
    } catch (error) {
      if (generation === token && error.status === 401) clear();
      else if (generation === token) { state.stale = true; publish(); }
    }
  }
  async function refresh() {
    if (!state.active || expired()) throw new Error('Sessão encerrada.');
    const token = generation;
    const snapshot = await financial.snapshot();
    if (generation !== token) throw new Error('Sessão encerrada.');
    state.data = snapshot.data;
    state.revision = snapshot.revision;
    state.stale = false;
    publish();
  }
  function check() {
    if (!state.active || expired()) return Promise.resolve();
    if (checkPromise) return checkPromise;
    const token = generation;
    checkPromise = (async () => {
      try {
        const current = await financial.revision();
        if (generation !== token) return;
        if (current.revision !== state.revision) {
          const snapshot = await financial.snapshot();
          if (generation !== token) return;
          state.data = snapshot.data;
          state.revision = snapshot.revision;
        }
        state.stale = false;
      } catch (error) {
        if (generation !== token) return;
        if (error.status === 401) clear();
        else state.stale = true;
      } finally {
        if (generation === token) publish();
      }
    })().finally(() => { if (generation === token) checkPromise = null; });
    return checkPromise;
  }
  return { state, login, clear, activity, check, expired, refresh };
}
