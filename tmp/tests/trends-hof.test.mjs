import assert from 'node:assert/strict';
import { createPrdHarness } from './harness.mjs';

export function run() {
  // 1. Clan leaderSummary & rankings
  {
    const { ctx } = createPrdHarness({ initialPin: '' });
    const klanRes = ctx.forgeWWWKlan('');
    assert.equal(klanRes.players.length, 1);
    assert.equal(klanRes.leaderSummary.confirmedWeekText, 'Potwierdzono w tygodniu: 30/50');
    assert.equal(klanRes.leaderSummary.totalPoints, 3072694 + 5859844 + 36344160 + 27200250 + 51680);
    assert.deepEqual(
      JSON.parse(JSON.stringify(klanRes.leaderSummary.categories.map(c => [c.section, c.points, c.items]))),
      [
        ['Kuźnia', 3072694, [{ label: 'Młotki', value: 574543 }]],
        ['Umiejętności', 5859844, [{ label: 'Kupony', value: 832400 }]],
        ['Wierzchowce', 36344160, [{ label: 'Klucze', value: 311800 }, { label: 'Do połączenia', value: 526 }]],
        ['Zwierzaki', 27200250, [{ label: 'Skorupki', value: 120262 }, { label: 'Do połączenia', value: 12089 }]],
        ['Darowizny', 51680, [{ label: 'Fiolki', value: 42050 }, { label: 'Kryształy', value: 4815 }]],
      ],
    );
    assert.deepEqual(
      JSON.parse(JSON.stringify(klanRes.leaderSummary.rankings.map(r => r.id))),
      ['total', 'kuznia', 'umiejetnosci', 'wierzchowce', 'zwierzaki', 'darowizny', 'najpilniejsi'],
    );
    assert.deepEqual(JSON.parse(JSON.stringify(klanRes.leaderSummary.rankings[0].rows)), [
      { rank: 1, nick: 'ManiaQ', share: 0.161, value: 24490568 },
      { rank: 2, nick: 'Mariusz2347', share: 0.126, value: 19052890 },
    ]);
    assert.equal(klanRes.leaderSummary.rankings[1].top5Share, 0.21);
    assert.deepEqual(JSON.parse(JSON.stringify(klanRes.leaderSummary.rankings[1].rows)), [
      { rank: 1, nick: 'Julia1005', value: 473736 },
      { rank: 2, nick: 'SpryMason11991', value: 242075 },
    ]);
    assert.deepEqual(JSON.parse(JSON.stringify(klanRes.leaderSummary.rankings[6].rows)), [
      { rank: 1, nick: 'betonowybeton', value: 7 },
      { rank: 2, nick: 'Kuszerosky', value: 5 },
    ]);
  }

  // 2. Weekly Trends, overview, growthByCol, dropByCol & historical reconstruction
  {
    const h = createPrdHarness({ initialPin: '' });
    const trRes = h.ctx.forgeWWWTrendy('');
    assert.equal(trRes.weekly.length, 2);
    assert.equal(trRes.weekly[0].label, '07.12 · 35 os.');
    assert.equal(trRes.weekly[1].label, 'Bieżący · 30 os.');
    assert.equal(trRes.weekly[1].isCurrent, true);
    assert.equal(trRes.weekly[1].total, 3072694 + 5859844 + 36344160 + 27200250 + 51680);
    assert.equal(trRes.overview.length, 7);
    assert.equal(trRes.overview[0].avg, 35);
    assert.equal(trRes.overview[0].maxNick, 'B4LON');
    assert.equal(trRes.overview[6].max, 12.5);
    assert.deepEqual(
      JSON.parse(JSON.stringify(trRes.growthByCol[3])),
      [
        { rank: 1, nick: 'B4LON', gain: 11000, entries: 2 },
        { rank: 2, nick: 'InnyGracz', gain: 400, entries: 1 },
      ],
    );

    const h3 = createPrdHarness({ initialPin: '' });
    h3.histRows.push(
      ['2026-12-07 18:00:00', '2026-12-07', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-12-07', ''],
      ['2026-12-07 20:00:00', '2026-12-07', 'B4LON', 'Młotki', 31000, 35000, 4000],
      ['2026-12-10 12:00:00', '2026-12-10', 'B4LON', 'Młotki', 35000, 40000, 5000],
      ['2026-12-10 12:00:00', '2026-12-10', 'B4LON', 'Klucze do wierzchowców', 12000, 15000, 3000],
      ['2026-12-10 12:00:00', '2026-12-10', 'B4LON', 'Wierzchowce do połączenia', 40, 55, 15],
    );
    const tr = JSON.parse(JSON.stringify(h3.ctx.forgeWWWTrendy('')));
    assert.deepEqual(tr.weekly[0].resources['Kuźnia'], [{ label: 'Młotki', value: 35000 }]);
    assert.deepEqual(tr.weekly[0].resources['Wierzchowce'], [
      { label: 'Klucze', value: 12000 },
      { label: 'Do połączenia', value: 40 },
    ]);
    assert.deepEqual(tr.weekly[1].resources['Kuźnia'], [{ label: 'Młotki', value: 574543 }]);
    assert.deepEqual(tr.weekly[1].resources['Wierzchowce'], [
      { label: 'Klucze', value: 311800 },
      { label: 'Do połączenia', value: 526 },
    ]);

    h3.histRows.push(
      ['2026-12-06 10:00:00', '2026-12-06', 'ZetaDrop', 'Młotki', 20000, 16000, -4000],
      ['2026-12-06 11:00:00', '2026-12-06', 'AlfaDrop', 'Młotki', 20000, 16000, -4000],
      ['2026-12-05 12:00:00', '2026-12-05', 'MegaDrop', 'Młotki', 50000, 35000, -15000],
      ['2026-12-06 12:00:00', '2026-12-06', 'MegaDrop', 'Młotki', 35000, 36000, 1000],
    );
    const trDrops = JSON.parse(JSON.stringify(h3.ctx.forgeWWWTrendy('')));
    assert.deepEqual(trDrops.dropByCol[3], [
      { rank: 1, nick: 'MegaDrop', gain: -14000, entries: 2 },
      { rank: 2, nick: 'AlfaDrop', gain: -4000, entries: 1 },
      { rank: 3, nick: 'ZetaDrop', gain: -4000, entries: 1 },
    ]);
  }

  // 3. New edge cases: net-zero exclusion & Top-5 cap on drops
  {
    const hCap = createPrdHarness({ initialPin: '' });
    hCap.histRows.length = 0;
    hCap.histRows.push(
      ['2026-12-05 10:00:00', '2026-12-05', 'ZeroNet', 'Młotki', 10000, 5000, -5000],
      ['2026-12-06 10:00:00', '2026-12-06', 'ZeroNet', 'Młotki', 5000, 10000, 5000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop1', 'Młotki', 10000, 9000, -1000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop2', 'Młotki', 10000, 8000, -2000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop3', 'Młotki', 10000, 7000, -3000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop4', 'Młotki', 10000, 6000, -4000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop5', 'Młotki', 10000, 5000, -5000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop6', 'Młotki', 10000, 4000, -6000],
      ['2026-12-06 10:00:00', '2026-12-06', 'Drop7', 'Młotki', 10000, 3000, -7000],
    );
    const trCap = JSON.parse(JSON.stringify(hCap.ctx.forgeWWWTrendy('')));
    assert.deepEqual(trCap.growthByCol[3], []);
    assert.deepEqual(trCap.dropByCol[3], [
      { rank: 1, nick: 'Drop7', gain: -7000, entries: 1 },
      { rank: 2, nick: 'Drop6', gain: -6000, entries: 1 },
      { rank: 3, nick: 'Drop5', gain: -5000, entries: 1 },
      { rank: 4, nick: 'Drop4', gain: -4000, entries: 1 },
      { rank: 5, nick: 'Drop3', gain: -3000, entries: 1 },
    ]);
  }

  // 4. Hall of Fame aggregation, tie-breaking, row deduplication & badge
  {
    const hEmpty = createPrdHarness({ initialPin: '', hofRows: [] });
    const kEmpty = JSON.parse(JSON.stringify(hEmpty.ctx.forgeWWWKlan('')));
    assert.deepEqual(kEmpty.hallOfFame, { weeksCount: 0, weeks: [], standings: [], byNick: {} });

    const hHof = createPrdHarness({
      initialPin: '',
      extraNicks: ['ManiaQ', 'Slavo'],
      hofRows: [
        [new Date('2026-12-07T12:00:00Z'), 'maniaq', 'B4LON', 'ManiaQ', 'Slavo', '', 'Wojna #1'],
        ['14.12.2026', 'B4LON', 'Slavo', 'ManiaQ', '', '', 'Wojna #2'],
        ['', '', '', '', '', '', ''],
      ],
    });
    const kHof = JSON.parse(JSON.stringify(hHof.ctx.forgeWWWKlan('')));
    assert.equal(kHof.hallOfFame.weeksCount, 2);
    assert.equal(kHof.hallOfFame.weeks[0].week, '14.12.2026');
    assert.deepEqual(
      kHof.hallOfFame.standings.map(s => [s.rank, s.nick, s.top5, s.first, s.second, s.third]),
      [
        [1, 'B4LON', 2, 1, 1, 0],
        [2, 'ManiaQ', 2, 1, 0, 1],
        [3, 'Slavo', 2, 0, 1, 0],
      ],
    );
    const jaHof = JSON.parse(JSON.stringify(hHof.ctx.forgeWWWJa('B4LON', '')));
    const hofBadge = jaHof.achievements.find(a => a.id === 'hall_of_fame');
    assert.equal(hofBadge.unlocked, true);
    assert.equal(hofBadge.tier, 'bronze');
    assert.equal(hofBadge.detail, '2 tygodnie w Top 5 wojny (🥇×1)');
    assert.equal(hofBadge.nextHint, 'Następny próg: 3 tyg. w Top 5 (brakuje 1).');
  }

  // 5. Percentage growth Top 5 (pctGrowthByCol) with minimum base threshold filter
  {
    const hPct = createPrdHarness({ initialPin: '' });
    hPct.histRows.length = 0;
    hPct.histRows.push(
      ['2026-12-06 10:00:00', '2026-12-06', 'TinyBase', 'Młotki', 500, 5000, 4500], // baseVal < 3000 -> excluded
      ['2026-12-06 10:00:00', '2026-12-06', 'SmallGain', 'Młotki', 10000, 12000, 2000], // +20.0%
      ['2026-12-05 10:00:00', '2026-12-05', 'HeroPct', 'Młotki', 4000, 5000, 1000],
      ['2026-12-06 12:00:00', '2026-12-06', 'HeroPct', 'Młotki', 5000, 7000, 2000], // earliest baseVal=4000, total gain=3000 -> +75.0%
    );
    const trPct = JSON.parse(JSON.stringify(hPct.ctx.forgeWWWTrendy('')));
    assert.equal(trPct.pctMinBaseByCol[3], 3000);
    assert.deepEqual(trPct.pctGrowthByCol[3], [
      { rank: 1, nick: 'HeroPct', pct: 75, gain: 3000, baseVal: 4000, entries: 2 },
      { rank: 2, nick: 'SmallGain', pct: 20, gain: 2000, baseVal: 10000, entries: 1 },
    ]);
  }
}
