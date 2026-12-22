import assert from 'node:assert/strict';
import vm from 'node:vm';
import { leaderGs, leaderHtml } from './leader-harness.mjs';

export async function run() {
  runDashCache();
  await runDiscordRefresh();
  // 1. Embedded HTML matches Leader.html 1:1
  const embedded = vm.runInNewContext(leaderGs + '\nleaderWWWHtml_()');
  assert.equal(embedded, leaderHtml, 'leaderWWWHtml_() must match outputs/leader-www/Leader.html exactly');

  // Tylko przypomnienia o wpisach mają przyciski Discord, każde na oba kanały.
  const buttons = [...leaderHtml.matchAll(/data-discord-kind="(\w+)" data-discord-channel="(\w+)"/g)].map(b => b[1] + ':' + b[2]);
  assert.deepEqual(buttons, ['notToday', 'inactive3', 'inactive5', 'inactive7']
    .flatMap(k => [k + ':codziennik', k + ':important']));
  assert.ok(!/data-discord-kind="(points|resources|trends)"/.test(leaderHtml));

  // 2. Client JS syntax valid
  const scriptMatch = leaderHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'Missing <script> tag in Leader.html');
  const js = scriptMatch[1];
  new Function(js);

  // 3. No innerHTML anywhere in Leader.html
  assert.ok(!/\.innerHTML\s*=/.test(leaderHtml), 'Leader.html must not assign innerHTML');
  assert.ok(!/outerHTML/.test(leaderHtml), 'Leader.html must not use outerHTML');

  // 4. All $('id') exist in HTML
  const idsInHtml = new Set([...leaderHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const missingIds = [...js.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]).filter(id => !idsInHtml.has(id));
  assert.deepEqual([...new Set(missingIds)], [], 'Missing DOM ids referenced by $()');

  // 5. All request('leaderWWW...') have runner.<fn> dispatch
  const reqFns = [...new Set([...js.matchAll(/request\('(leaderWWW[^']+)'/g)].map(m => m[1]))];
  assert.ok(reqFns.length >= 4, 'Expected at least 4 leaderWWW endpoints');
  for (const fn of reqFns) {
    assert.ok(js.includes('runner.' + fn + '('), `Missing runner.${fn} dispatch`);
    assert.ok(new RegExp(`function\\s+${fn}\\s*\\(`).test(leaderGs), `Missing backend function ${fn}`);
  }

  // 6. Privacy / secret scan on leader artifacts (generic patterns, no real IDs in tests)
  for (const [label, text] of [['Leader.html', leaderHtml], ['LeaderWWW.gs', leaderGs]]) {
    assert.ok(!/discord(?:app)?\.com\/api\/webhooks\/\d+/.test(text), `${label} must not hardcode Discord webhook URL`);
    assert.ok(!/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]{20,}/.test(text), `${label} must not hardcode spreadsheet URL/ID`);
    assert.ok(!/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/.test(text), `${label} must not hardcode Apps Script /exec URL`);
    assert.ok(!/workers\.dev/i.test(text), `${label} must not hardcode Cloudflare Worker URL`);
    assert.ok(!/cdn\.discordapp\.com/i.test(text), `${label} must not hardcode Discord CDN avatar URL`);
    assert.ok(!/@gmail\.com/i.test(text), `${label} must not contain personal email addresses`);
  }
}

// Pamięć w przeglądarce: bez podglądów Discorda, ważna dobę, nie zapisuje po wylogowaniu.
function runDashCache() {
  const js = leaderHtml.replace(/\r\n/g, '\n').match(/<script>([\s\S]*?)<\/script>/)[1];
  const code = js.slice(js.indexOf('function saveDashCache'), js.indexOf('function lockApp'));
  const store = new Map();
  const app = { hidden: false };
  const ctx = {
    CACHE_KEY: 'k', CACHE_MAX_MS: 1000, $: () => app, Date, JSON,
    localStorage: { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) ?? null },
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);

  ctx.saveDashCache({ totalPlayers: 3, discordPreview: { notToday: { content: '<@1>' } } });
  assert.ok(!store.get('k').includes('<@1>'), 'Discord preview must not be stored');
  assert.equal(ctx.readDashCache().totalPlayers, 3);

  store.set('k', JSON.stringify({ savedAt: Date.now() - 5000, data: { totalPlayers: 3 } }));
  assert.equal(ctx.readDashCache(), null, 'expired cache is ignored');

  store.clear();
  app.hidden = true;
  ctx.saveDashCache({ totalPlayers: 3 });
  assert.equal(store.size, 0, 'nothing is stored after logout');
  assert.ok(js.includes('localStorage.removeItem(CACHE_KEY)'), 'logout clears the cache');
}

// Podgląd Discord musi najpierw pobrać świeżą listę, a przycisk wysyłki czeka na wynik.
async function runDiscordRefresh() {
  const js = leaderHtml.replace(/\r\n/g, '\n').match(/<script>([\s\S]*?)<\/script>/)[1];
  const code = js.slice(js.indexOf('let discordOpenSeq'), js.indexOf('async function sendDiscordMessage'));
  const els = {};
  const $ = id => (els[id] ||= { textContent: '', className: '', disabled: false, hidden: true, replaceChildren() {} });
  const pending = [];
  const shown = [];
  const ctx = {
    $, DISCORD_TITLES: {}, discordSending: false, activeDiscordKind: '', activeDiscordChannel: 'codziennik',
    dashData: { discordPreview: { notToday: { mentionCount: 2 } } },
    request: fn => new Promise((resolve, reject) => pending.push({ fn, resolve, reject })),
    renderDashboard() {}, saveDashCache() {}, isAuthError: () => false, lockApp() {},
    renderDiscordPreview: (_el, p) => shown.push(p.mentionCount),
  };
  ctx.getPreview = kind => ctx.dashData.discordPreview[kind];
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const fresh = n => ({ discordPreview: { notToday: { mentionCount: n } } });

  const open = ctx.openDiscordModal('notToday', 'codziennik');
  assert.equal(pending[0].fn, 'leaderWWWDashboard');
  assert.equal($('discord-send-btn').disabled, true, 'send blocked while refreshing');
  assert.deepEqual(shown, [], 'stale preview must not be shown');
  pending[0].resolve(fresh(1));
  await open;
  assert.deepEqual(shown, [1]);
  assert.equal($('discord-send-btn').disabled, false);

  const failed = ctx.openDiscordModal('notToday', 'codziennik');
  pending[1].reject(new Error('offline'));
  await failed;
  assert.equal($('discord-send-btn').disabled, true, 'send stays blocked when refresh fails');
  assert.equal(ctx.activeDiscordKind, '');

  const cancelled = ctx.openDiscordModal('notToday', 'codziennik');
  ctx.closeDiscordModal();
  pending[2].resolve(fresh(5));
  await cancelled;
  assert.equal($('discord-modal').hidden, true, 'closed modal must stay closed');
  assert.deepEqual(shown, [1]);
}
