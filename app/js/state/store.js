import { currentMonth, validMonth, validate } from '../domain/model.js';

export function createStore(repository) {
  const state = {
    data: null,
    month: currentMonth(),
    page: 'plan',
    categoryKind: 'expense',
    expanded: new Set(),
    storageError: '',
  };
  try {
    state.data = repository.read();
  } catch (error) {
    state.storageError = error.message;
    state.data = validate({ version: 1, entries: [], periods: {} });
  }
  function commit(next) {
    try {
      repository.write(next);
      state.storageError = '';
    } catch (error) {
      state.storageError = error.message;
    }
    state.data = next;
  }
  function selectMonth(next) {
    if (!validMonth(next) || state.month === next) return false;
    state.month = next;
    state.expanded.clear();
    return true;
  }
  function navigate(next) {
    if (state.page === next) return false;
    state.page = next;
    state.expanded.clear();
    return true;
  }
  return { state, commit, selectMonth, navigate };
}
