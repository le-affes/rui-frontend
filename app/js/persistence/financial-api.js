import { validate } from '../domain/model.js';

// A revisão global envolve a exportação para evitar publicar uma visão parcial.
export function financialApi(api) {
  const get = path => api.request('/api/v1' + path);
  const enc = value => encodeURIComponent(value);
  async function snapshot() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const before = await get('/sync/revision');
      let data;
      try { data = validate(await get('/export')); }
      catch (error) { if (error.status === 409 && attempt < 2) continue; throw error; }
      // Listagens paginadas são verificadas contra a mesma revisão global.
      if (api.list) {
        const entries = await api.list('/api/v1/entries?limit=100');
        const categories = await api.list('/api/v1/categories?limit=100');
        if (entries.revision !== before.revision || categories.revision !== before.revision) continue;
        if (entries.items.length !== data.entries.length || categories.items.length !== data.categories.length)
          throw new Error('A exportação e as listagens divergem.');
      }
      const after = await get('/sync/revision');
      if (before.revision === after.revision) return { data, revision: after.revision };
    }
    throw new Error('Os dados foram alterados durante a atualização. Tente novamente.');
  }
  async function revision(path) {
    return (await get(path)).revision;
  }
  function entryBody(entry) {
    const { name, kind, amount, frequency, start, end, categoryId } = entry;
    return { name, kind, amount, frequency, start, ...(end ? { end } : {}),
      ...(categoryId ? { categoryId } : {}) };
  }
  function categoryBody(category) {
    const { name, icon, kind, color } = category;
    return { name, icon, kind, color };
  }
  return {
    snapshot,
    export: () => get('/export'),
    revision: () => get('/sync/revision'),
    activity: () => api.request('/api/v1/session/activity', { method: 'POST' }),
    creationVersion: () => revision('/write-context'),
    createEntry: (entry, version) => api.write('/api/v1/entries', 'POST', version, entryBody(entry)),
    updateEntry: (id, version, entry) => api.write('/api/v1/entries/' + enc(id), 'PUT', version, entryBody(entry)),
    entryVersion: id => revision('/entries/' + enc(id)),
    deleteEntry: (id, version) => api.write('/api/v1/entries/' + enc(id), 'DELETE', version),
    occurrenceVersion: (id, month) => revision('/entries/' + enc(id) + '/occurrences/' + enc(month)),
    deleteOccurrence: (id, month, version) => api.write('/api/v1/entries/' + enc(id) + '/occurrences/' + enc(month), 'DELETE', version),
    mark: (id, month, checked, version) => api.write('/api/v1/entries/' + enc(id) + '/status/' + enc(month), checked ? 'PUT' : 'DELETE', version),
    createCategory: (category, version) => api.write('/api/v1/categories', 'POST', version, categoryBody(category)),
    categoryVersion: id => revision('/categories/' + enc(id)),
    updateCategory: (id, version, category) => api.write('/api/v1/categories/' + enc(id), 'PUT', version, categoryBody(category)),
    archiveCategory: (id, version) => api.write('/api/v1/categories/' + enc(id), 'DELETE', version),
    periodVersion: month => get('/periods/' + enc(month)),
    setPeriod: (month, version, period) => api.write('/api/v1/periods/' + enc(month), period ? 'PUT' : 'DELETE', version, period || undefined),
    planning: month => get('/planning/' + enc(month)),
    analysis: (from, to) => get('/analysis/expenses?from=' + enc(from) + '&to=' + enc(to)),
  };
}
