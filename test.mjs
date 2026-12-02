import { test } from 'node:test';
import assert from 'node:assert/strict';
import plugin, { parseUsage } from './dist/server.js';

const page = `<h2>Usage credits<span id="usage-plan">pro</span></h2><div><div data-usage-meter><div data-usage-track aria-label="Session usage 12.5% used"></div></div><div class="local-time" data-time="2026-10-28T14:00:00Z">Resets in 33 minutes.</div></div><div><div data-usage-meter><div data-usage-track aria-label="Weekly usage 42% used"></div></div><div class="local-time" data-time="2026-11-04T12:00:00Z">Resets in 7 days.</div></div>`;
test('associates reset times with each usage window without guessing', () => {
  const usage = parseUsage(page);
  assert.equal(usage.status, 'ok');
  assert.equal(usage.planLabel, 'Pro');
  assert.equal(usage.accountEmail, null);
  const named = `${page}<div id="settings-account-menu-name">name</div><div>person@example.com</div>`;
  assert.equal(parseUsage(named).accountEmail, 'person@example.com');
  assert.equal(parseUsage(named + '<div id="settings-account-menu-name">other</div>').accountEmail, null);
  assert.equal(parseUsage(page.replace('<span id="usage-plan">pro</span>', '')).planLabel, null);
  assert.equal(parseUsage(page.replace('>pro</span>', '>???</span>')).planLabel, null);
  assert.deepEqual(usage.windows.map(x => [x.usedPercent, x.resetsAt]), [[12.5, '2026-10-28T14:00:00.000Z'], [42, '2026-11-04T12:00:00.000Z']]);
  const missingReset = parseUsage(page.replace('2026-10-28T14:00:00Z', 'invalid'));
  assert.equal(missingReset.windows[0].resetsAt, null);
  assert.equal(missingReset.windows[1].resetsAt, '2026-11-04T12:00:00.000Z');
  assert.equal(parseUsage('<div data-usage-track aria-label="Weekly usage 0% used">').status, 'error');
  assert.equal(parseUsage(page + page).status, 'error');
});
test('handles authentication, caching, redirects and secret changes', async () => {
  let secret, change, handlers, calls = 0;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, 'https://ollama.com/settings');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.cookie, '__Secure-session=testtoken');
    return new Response(page, { status: 200 });
  };
  try {
    plugin({ settings: { define: () => ({ get: async () => ({ sessionCookie: secret }), onChange: fn => { change = fn; } }) }, rpc: { register: (_contract, h) => { handlers = h; } } });
    const get = (refresh = false) => handlers['provider-usage.v1.getResource']({ resourceId: 'account', refresh });
    assert.equal((await get()).usage.status, 'unauthenticated');
    secret = 'testtoken'; change();
    assert.equal((await get()).usage.status, 'ok');
    assert.equal((await get()).usage.status, 'ok');
    assert.equal(calls, 1);
    globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } });
    assert.equal((await get(true)).usage.status, 'expired');
    secret = 'testtoken;evil=1'; change();
    assert.equal((await get()).usage.status, 'error');
    await assert.rejects(() => handlers['provider-usage.v1.getResource']({ resourceId: 'unknown', refresh: false }));
  } finally { globalThis.fetch = oldFetch; }
});
