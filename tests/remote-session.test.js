import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteSession } from '../app/js/state/remote-session.js';

test('verificações não renovam a sessão e expiração apaga a visão financeira', async () => {
  let clock = 0, cleared = 0;
  const api = { clear: () => cleared++, login: async () => {} };
  const financial = {
    snapshot: async () => ({ revision: '1', data: { version: 1, entries: [], categories: [], periods: {} } }),
    revision: async () => ({ revision: '1' }),
    activity: async () => {},
  };
  const session = createRemoteSession({ api, financial, now: () => clock });
  await session.login('fictício');
  assert.equal(session.state.active, true);
  clock = 19 * 60000;
  await session.check();
  clock = 20 * 60000;
  await session.check();
  assert.equal(session.state.active, false);
  assert.equal(session.state.revision, null);
  assert.equal(cleared, 2);
});
