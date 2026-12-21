import assert from 'node:assert/strict';
import vm from 'node:vm';
import { leaderGs, leaderHtml } from './leader-harness.mjs';

export async function run() {
  // 1. Embedded HTML matches Leader.html 1:1
  const embedded = vm.runInNewContext(leaderGs + '\nleaderWWWHtml_()');
  assert.equal(embedded, leaderHtml, 'leaderWWWHtml_() must match outputs/leader-www/Leader.html exactly');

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
