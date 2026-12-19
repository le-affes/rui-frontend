import test from 'node:test';
import assert from 'node:assert/strict';
import { createDevelopmentApi } from '../app/js/persistence/api.js';
import { financialApi } from '../app/js/persistence/financial-api.js';

test('repetições preservam chave, revisão e corpo após perda de resposta', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    if (url.pathname === '/_dev/session')
      return new Response(JSON.stringify({ deviceSession: 'sessao-ficticia' }));
    calls.push(options);
    if (calls.length < 3) throw new TypeError('rede indisponível');
    return new Response(JSON.stringify({ revision: 'nova' }));
  };
  try {
    const api = createDevelopmentApi();
    await api.login('segredo-ficticio-para-teste-com-32-caracteres');
    await assert.rejects(api.write('/api/v1/entries', 'POST', 'rev', { name: 'Teste' }));
    assert.equal(api.hasPending(), true);
    await api.retryPending();
    assert.equal(api.hasPending(), false);
    assert.equal(new Set(calls.map(c => c.headers.get('Idempotency-Key'))).size, 1);
    assert.equal(new Set(calls.map(c => c.headers.get('X-Expected-Revision'))).size, 1);
    assert.equal(new Set(calls.map(c => c.body)).size, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('snapshot só é entregue depois de uma exportação entre revisões iguais', async () => {
  const revisions = ['1', '2', '2', '2'];
  let exports = 0;
  const api = { request: async path => path.endsWith('/sync/revision')
    ? { revision: revisions.shift() }
    : (exports++, { version: 1, entries: [], categories: [], periods: {} }) };
  const snapshot = await financialApi(api).snapshot();
  assert.equal(snapshot.revision, '2');
  assert.equal(exports, 2);
});

test('paginação reinicia após conflito sem entregar páginas antigas', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async url => {
    if (url.pathname === '/_dev/session')
      return new Response(JSON.stringify({ deviceSession: 'sessao-ficticia' }));
    calls++;
    if (calls === 1) return Response.json({ revision: 'antiga', items: ['antigo'], nextCursor: 'cursor' });
    if (calls === 2) return Response.json({ code: 'revision_conflict' }, { status: 409 });
    return Response.json({ revision: 'nova', items: ['atual'], nextCursor: null });
  };
  try {
    const api = createDevelopmentApi();
    await api.login('segredo-ficticio-para-teste-com-32-caracteres');
    assert.deepEqual(await api.list('/api/v1/entries'), { revision: 'nova', items: ['atual'] });
  } finally {
    globalThis.fetch = original;
  }
});
