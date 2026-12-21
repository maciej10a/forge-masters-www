import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import { run as runLeaderAuthActivity } from './tests/leader-auth-activity.test.mjs';
import { run as runLeaderTrendsDiscord } from './tests/leader-trends-discord.test.mjs';
import { run as runLeaderHtmlHygiene } from './tests/leader-html-hygiene.test.mjs';

const SUITES = [
  ['leader-auth-activity', runLeaderAuthActivity],
  ['leader-trends-discord', runLeaderTrendsDiscord],
  ['leader-html-hygiene', runLeaderHtmlHygiene],
];

export async function runAllLeaderTests(filters = []) {
  const needles = filters.map(f => String(f).toLowerCase()).filter(Boolean);
  const selected = needles.length
    ? SUITES.filter(([name]) => needles.some(n => name.includes(n)))
    : SUITES;

  if (!selected.length) {
    throw new Error(`No leader test modules matched filter: ${filters.join(', ')}`);
  }

  const totalStart = performance.now();
  for (const [name, fn] of selected) {
    const t0 = performance.now();
    await fn();
    const dt = (performance.now() - t0).toFixed(1);
    console.log(`PASS ${name} (${dt} ms)`);
  }
  const totalMs = (performance.now() - totalStart).toFixed(1);
  console.log(`LEADER APP TEST SUITE PASSED (${selected.length}/${SUITES.length} modules, ${totalMs} ms).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runAllLeaderTests(process.argv.slice(2));
}
