import vm from 'node:vm';
import assert from 'node:assert/strict';
import { prdGs } from './harness.mjs';

export function run() {
  assert.ok(!prdGs.includes('482915'), 'Temporary PIN must NEVER be hardcoded in ForgeWWW.gs');
  assert.equal((prdGs.match(/function doGet\(/g) || []).length, 1);

  const ctx = vm.createContext({});
  vm.runInContext(prdGs, ctx);
  const html = ctx.forgeWWWHtml_();
  assert.ok(html.includes('Seria tygodniowa:') && html.includes('Pon. od 01:00 do wt. przed 03:00'), 'Streak wording must match the weekly boundary');

  assert.ok(!html.includes('Kopia testowa'), 'HTML must not contain Kopia testowa');
  assert.ok(!html.includes('id="confirm-wrap"'), 'Old checkbox confirm-wrap must be removed');
  assert.ok(!html.includes('id="confirm"'), 'Old checkbox confirm must be removed');
  assert.ok(html.includes('pełne potw. (≤7 dni)'), 'Cały klan tile label must remain untouched');
  assert.ok(html.includes('class="brand-icon"') && html.includes('src="data:image/jpeg;base64,'), 'Header must contain inlined brand-icon JPEG');
  assert.ok(!html.includes('<div class="sub">Aktualizacja zasobów i podgląd klanu</div>'), 'Header subtitle must be removed for compact mobile view');
  assert.ok(html.includes('id="logout"') && html.includes('aria-label="Wyloguj"') && html.includes('<svg viewBox="0 0 24 24"'), 'Logout button must use compact icon with aria-label');
  assert.ok(!html.includes('<h1>⚒ DeathKing'), 'Old crossed hammers emoji in H1 must be replaced');
  assert.ok(html.includes("'Kuźnia': '🔨'"), 'Kuźnia hammer icon must remain untouched');

  const requiredIds = [
    'confirm-modal', 'modal-title', 'modal-body', 'modal-full', 'modal-partial', 'modal-cancel',
    'news-modal', 'news-title', 'news-body', 'news-ack',
    'effect-modal', 'effect-title', 'effect-sub', 'effect-list', 'effect-close',
    'rankings', 'rankings-view', 'rankings-content', 'rankings-refresh',
    'rk-sub-weekly', 'rk-sub-hof', 'rk-weekly-panel', 'rk-hof-panel', 'hof-podium', 'hof-standings-card', 'hof-weeks-card',
    'me', 'me-view', 'me-nick', 'me-achievements', 'me-chart-select', 'me-chart', 'me-chart-daily', 'me-chart-mode',
    'today-pulse', 'goal-bar',
    'clan-sub-table', 'clan-sub-trends', 'clan-table-panel', 'clan-trends-panel',
    'trends-cat-select', 'trends-chart', 'trends-weekly-head', 'trends-overview',
    'trends-growth-select', 'trends-growth-list', 'trends-pct-select', 'trends-pct-list', 'trends-pct-note',
    'trends-drop-select', 'trends-drop-list',
  ];
  for (const modalId of requiredIds) {
    assert.ok(html.includes(`id="${modalId}"`), `Missing element ${modalId}`);
  }

  assert.ok(html.includes('🏆 Rankingi tygodnia') && html.includes('🏛️ Hall of Fame') && html.includes('function renderHallOfFame'), 'Missing Hall of Fame UI subtabs/renderer');
  assert.ok(html.includes('Liczba zasobu') && html.includes('Zmiana zasobu') && html.includes('tr-res-line'), 'Missing resource count & delta columns in Trends table');
  assert.ok(html.includes('📉 Największe spadki (ostatnie 7 dni) · Top 5') && html.includes('dropByCol'), 'Missing Top 5 drops card in Trends UI');
  assert.ok(
    html.indexOf('id="me-chart-card"') !== -1 && html.indexOf('id="me-achievements"') > html.indexOf('id="me-chart-card"'),
    '#me-achievements must be placed after #me-chart-card at bottom of #me-content',
  );
  assert.ok(html.includes('function renderMeAchievements') && html.includes('ach-next'), 'Missing renderMeAchievements or ach-next helper');
  assert.ok(html.includes('.ach-streak-pill.daily') && html.includes('.ach-streak-pill.record') && html.includes('.ach-streak-pill.month') && html.includes('Seria dzienna:'), 'Missing daily/record/month streak pills in UI');
  assert.ok(html.includes('epic: 4, gold: 3'), 'tierOrder must rank epic above gold');
  assert.ok(html.includes('s-gap') && html.includes('c-gap') && html.includes('overallAbove') && html.includes('overallBelow'), 'Missing next-rank gap rendering in DeathKing.html');
  assert.ok(html.includes("const NEWS_ACK_KEY = 'forge-dkg-news-ack';"), 'Missing NEWS_ACK_KEY');
  assert.ok(html.includes('background: var(--gold);'), 'v11 gold profile button style must be preserved');
  assert.ok(html.includes('function renderNewsBody') && html.includes('renderNewsBody($(\'news-body\'), parts.body);') && html.includes('st.textContent = line.slice(0, sep);'), 'News body must safely bold labels via renderNewsBody + textContent');
  assert.ok(!html.includes("$('news-body').innerHTML"), 'News body must never use innerHTML');
  assert.ok(html.includes('function updateMeButtonLabel'), 'Missing updateMeButtonLabel helper');
  assert.ok(html.includes("$('nick').value = saved;") && html.includes("$('nick').onchange()"), 'Wersja 7 saved-nick auto-load in Zasoby must be preserved');

  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m);

  for (const fnName of ['renderMeAchievements', 'renderHallOfFame', 'renderTrendsView', 'renderMeChart', 'renderTodayPulse', 'renderGoalBar', 'openEffectModal']) {
    const fnRe = new RegExp(`function ${fnName}\\([\\s\\S]*?\\n\\}`);
    const match = m[1].match(fnRe);
    assert.ok(match && !match[0].includes('innerHTML'), `${fnName} must never use innerHTML`);
  }

  new vm.Script(m[1]);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]);
  const refs = [...m[1].matchAll(/\$\('([^']+)'\)/g)].map(x => x[1]);
  assert.deepEqual(refs.filter(id => !ids.includes(id)), []);

  // Pure helper: resourceConfirmMode
  const fnMatch = m[1].match(/function resourceConfirmMode\([\s\S]*?\n\}/);
  assert.ok(fnMatch, 'resourceConfirmMode helper must exist in client JS');
  const fnCtx = vm.createContext({});
  vm.runInContext(fnMatch[0], fnCtx);
  assert.equal(fnCtx.resourceConfirmMode(8, 8), 'auto-full');
  for (let n = 1; n <= 7; n++) assert.equal(fnCtx.resourceConfirmMode(n, 8), 'ask-partial');
  assert.equal(fnCtx.resourceConfirmMode(0, 8), 'ask-empty');

  // Pure helper: daysSince morning local date behavior
  const dsMatch = m[1].match(/function daysSince\([\s\S]*?\n\}/);
  assert.ok(dsMatch, 'daysSince helper must exist in client JS');
  const FakeDate = class extends Date {
    constructor(...args) {
      if (args.length === 0) super(2026, 11, 13, 9, 57, 0);
      else super(...args);
    }
  };
  const dsCtx = vm.createContext({ Date: FakeDate });
  vm.runInContext(dsMatch[0], dsCtx);
  assert.equal(dsCtx.daysSince('2026-12-13'), 0);
  assert.equal(dsCtx.daysSince('2026-12-12'), 1);
  assert.equal(dsCtx.daysSince('2026-12-06'), 7);
  assert.equal(dsCtx.daysSince('2026-12-05'), 8);
  assert.equal(dsCtx.daysSince('invalid'), null);

  // Pure helpers: normalizeNewsText & splitNewsContent
  const normMatch = m[1].match(/function normalizeNewsText\([\s\S]*?\n\}/);
  const splitMatch = m[1].match(/function splitNewsContent\([\s\S]*?\n\}/);
  assert.ok(normMatch && splitMatch, 'normalizeNewsText and splitNewsContent helpers must exist');
  const newsCtx = vm.createContext({});
  vm.runInContext(normMatch[0] + '\n' + splitMatch[0], newsCtx);
  assert.equal(newsCtx.normalizeNewsText('  Hej\r\nLinia 2  '), 'Hej\nLinia 2');
  assert.equal(newsCtx.normalizeNewsText('   '), '');
  assert.equal(newsCtx.normalizeNewsText('a'.repeat(550)).length, 500);
  const sp1 = newsCtx.splitNewsContent('Co nowego w DeathKing?\n\n<b>Test</b>\nLinia 2');
  assert.equal(sp1.title, 'Co nowego w DeathKing?');
  assert.equal(sp1.body, '<b>Test</b>\nLinia 2');
  const sp2 = newsCtx.splitNewsContent('Inny komunikat\n<b>HTML</b>');
  assert.equal(sp2.title, 'Co nowego w DeathKing?');
  assert.equal(sp2.body, 'Inny komunikat\n<b>HTML</b>');

  // New checks: Polish entry pluralization helper (wpisWord) & strict achievement tierOrder
  const wpisMatch = m[1].match(/const wpisWord = [^\n;]+;/);
  assert.ok(wpisMatch, 'wpisWord helper must exist in renderTrendsView');
  const wpisCtx = vm.createContext({});
  vm.runInContext(wpisMatch[0].replace(/^const /, 'var '), wpisCtx);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 12, 22, 25].map(n => [n, wpisCtx.wpisWord(n)]),
    [
      [1, ' wpis'],
      [2, ' wpisy'],
      [3, ' wpisy'],
      [4, ' wpisy'],
      [5, ' wpisów'],
      [12, ' wpisów'],
      [22, ' wpisy'],
      [25, ' wpisów'],
    ],
  );

  const tierMatch = m[1].match(/const tierOrder = \{[^}]+\};/);
  assert.ok(tierMatch, 'tierOrder must exist in renderMeAchievements');
  const tierCtx = vm.createContext({});
  vm.runInContext(tierMatch[0].replace(/^const /, 'var '), tierCtx);
  const tiers = ['legend', 'epic', 'gold', 'silver', 'bronze', 'locked'];
  for (let i = 0; i < tiers.length - 1; i++) {
    assert.ok(tierCtx.tierOrder[tiers[i]] > tierCtx.tierOrder[tiers[i + 1]], `${tiers[i]} must rank above ${tiers[i + 1]}`);
  }

  // Pure helper: aggregateMeChartPoints (entry-by-entry vs latest entry per day)
  const aggMatch = m[1].match(/function aggregateMeChartPoints\([\s\S]*?\n\}/);
  assert.ok(aggMatch, 'aggregateMeChartPoints helper must exist in client JS');
  const aggCtx = vm.createContext({});
  vm.runInContext(aggMatch[0], aggCtx);
  const sample = [
    { ms: 200, t: '2026-12-10 18:00', date: '2026-12-10', before: 1200, after: 1500, delta: 300 },
    { ms: 100, t: '2026-12-10 09:00', date: '2026-12-10', before: 1000, after: 1200, delta: 200 },
    { ms: 300, t: '2026-12-12 10:00', date: '2026-12-12', before: 1500, after: 1400, delta: -100 },
    { ms: 400, t: '2026-12-12 21:00', date: '2026-12-12', before: 1400, after: 1400, delta: null },
    { ms: 500, t: '2026-12-13 08:00', date: '2026-12-13', before: 1400, after: 1450, delta: null },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(aggCtx.aggregateMeChartPoints([], true))), []);
  assert.equal(aggCtx.aggregateMeChartPoints(sample, false).length, 5);
  const daily = JSON.parse(JSON.stringify(aggCtx.aggregateMeChartPoints(sample, true)));
  assert.equal(daily.length, 3);
  assert.deepEqual(daily[0], {
    ms: 200,
    t: '2026-12-10 18:00',
    date: '2026-12-10',
    before: 1000,
    after: 1500,
    delta: 500,
    dayEntries: 2,
  });
  assert.deepEqual(daily[1], {
    ms: 400,
    t: '2026-12-12 21:00',
    date: '2026-12-12',
    before: 1500,
    after: 1400,
    delta: -100,
    dayEntries: 2,
  });
  assert.deepEqual(daily[2], {
    ms: 500,
    t: '2026-12-13 08:00',
    date: '2026-12-13',
    before: 1400,
    after: 1450,
    delta: null,
    dayEntries: 1,
  });
  const sumRaw = sample.reduce((a, p) => a + (typeof p.delta === 'number' ? p.delta : 0), 0);
  const sumDaily = daily.reduce((a, p) => a + (typeof p.delta === 'number' ? p.delta : 0), 0);
  assert.equal(sumDaily, sumRaw);

  // Pure helper: formatPulseText
  const pulseMatch = m[1].match(/function formatPulseText\([\s\S]*?\n\}/);
  assert.ok(pulseMatch, 'formatPulseText helper must exist in client JS');
  const pulseCtx = vm.createContext({});
  vm.runInContext(pulseMatch[0], pulseCtx);
  assert.match(pulseCtx.formatPulseText({ todayCount: 0, totalPlayers: 50 }), /nikt się nie wpisał/);
  assert.equal(
    pulseCtx.formatPulseText({ todayCount: 1, totalPlayers: 50, lastNick: 'Test', minutesAgo: 0 }),
    '👥 Dziś wpisało się 1/50 osoba (ostatni: Test · przed chwilą)',
  );
  assert.equal(
    pulseCtx.formatPulseText({ todayCount: 23, totalPlayers: 50, lastNick: 'Kuszerosky', minutesAgo: 12 }),
    '👥 Dziś wpisało się 23/50 osoby (ostatni: Kuszerosky · 12 min temu)',
  );
  assert.equal(
    pulseCtx.formatPulseText({ todayCount: 26, totalPlayers: 50, lastNick: 'Screez', minutesAgo: 120, lastTime: '15:10' }),
    '👥 Dziś wpisało się 26/50 osób (ostatni: Screez · o 15:10)',
  );

  // Pure helpers: formatCompactPts & buildGoalLines
  const fmtIntMatch = m[1].match(/function formatInt\([\s\S]*?\n\}/);
  const compactMatch = m[1].match(/function formatCompactPts\([\s\S]*?\n\}/);
  const goalMatch = m[1].match(/function buildGoalLines\([\s\S]*?\n\}/);
  assert.ok(fmtIntMatch && compactMatch && goalMatch, 'formatCompactPts and buildGoalLines helpers must exist');
  const goalCtx = vm.createContext({ Intl });
  vm.runInContext(fmtIntMatch[0] + '\n' + compactMatch[0] + '\n' + goalMatch[0], goalCtx);
  assert.equal(goalCtx.formatCompactPts(144500000), '144,5 mln pkt');
  assert.equal(goalCtx.formatCompactPts(850400), '850 tys. pkt');
  const glMiss = goalCtx.buildGoalLines({ confirmedCount: 44, confirmedTotal: 50, confirmedPct: 88, missingCount: 6, totalPoints: 144500000, recordPoints: 149000000, toRecord: 4500000 });
  assert.match(glMiss.topLine, /44\/50 \(88%\).*brakuje 6 os/);
  assert.equal(glMiss.pctWidth, '88%');
  assert.equal(glMiss.isRecordBroken, false);
  assert.match(glMiss.subLine, /do rekordu \(149,0 mln pkt\) brakuje 4,5 mln pkt/);
  const glRec = goalCtx.buildGoalLines({ confirmedCount: 50, confirmedTotal: 50, confirmedPct: 100, missingCount: 0, totalPoints: 152000000, recordPoints: 149000000, toRecord: -3000000 });
  assert.equal(glRec.isRecordBroken, true);
  assert.match(glRec.topLine, /100% klanu gotowe/);
  assert.match(glRec.subLine, /REKORD KLANU POBITY/);

  // Every remote request('forgeWWW...') call must have an explicit runner.<fn>(...) dispatch
  for (const [, fnName] of m[1].matchAll(/request\(['"](forgeWWW[^'"]+)['"]/g)) {
    assert.ok(
      m[1].includes(`if (name === '${fnName}') runner.${fnName}(`),
      `Missing runner.${fnName} dispatch inside remote request()`,
    );
  }
}
