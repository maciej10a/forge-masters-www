import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import { run as runAuthSave } from './tests/auth-save.test.mjs';
import { run as runProfileAchievements } from './tests/profile-achievements.test.mjs';
import { run as runTrendsHof } from './tests/trends-hof.test.mjs';
import { run as runHtmlHygiene } from './tests/html-hygiene.test.mjs';
import { run as runStartFreshness } from './tests/start-freshness.test.mjs';

const SUITES = [
  ['auth-save', runAuthSave],
  ['profile-achievements', runProfileAchievements],
  ['trends-hof', runTrendsHof],
  ['html-hygiene', runHtmlHygiene],
  ['start-freshness', runStartFreshness],
];

export async function runAllTests(filters = []) {
  const needles = filters.map(f => String(f).toLowerCase()).filter(Boolean);
  const selected = needles.length
    ? SUITES.filter(([name]) => needles.some(n => name.includes(n)))
    : SUITES;

  if (!selected.length) {
    throw new Error(`No test modules matched filter: ${filters.join(', ')}`);
  }

  const totalStart = performance.now();
  for (const [name, fn] of selected) {
    const t0 = performance.now();
    await fn();
    const dt = (performance.now() - t0).toFixed(1);
    console.log(`PASS ${name} (${dt} ms)`);
  }
  const totalMs = (performance.now() - totalStart).toFixed(1);
  console.log(`PRD PIN & REGRESSION TEST SUITE PASSED (${selected.length}/${SUITES.length} modules, ${totalMs} ms).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runAllTests(process.argv.slice(2));
}
