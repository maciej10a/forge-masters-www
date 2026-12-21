import assert from 'node:assert/strict';
import { createPrdHarness } from './harness.mjs';

export function run() {
  // Puls: 1000 ostatnich zdarzeń to zapas, nie gwarancja bez limitu.
  {
    const day = '2026-12-09';
    const old = '2026-12-08';
    const nicks = ['B4LON', ...Array.from({ length: 49 }, (_, i) => 'FIK-' + (i + 2))];
    const event = (date, nick, clock = '02:00:00') => [date + ' ' + clock, date, nick, 'Młotki', 5, 6, 1, 'fixture'];
    const runPuls = history => {
      const { ctx, histRows } = createPrdHarness({ initialPin: '', nowIso: day + ' 08:00:00', extraNicks: nicks.slice(1) });
      histRows.splice(0, histRows.length, ...history);
      return ctx.forgeWWWPuls('');
    };
    const roster = nicks.map(nick => event(day, nick));
    for (const n of [500, 501, 900, 1000]) {
      const repeated = Array.from({ length: n - 50 }, (_, i) => event(day, nicks[1 + i % 49].toLowerCase()));
      const result = runPuls([...roster, ...repeated]);
      assert.equal(result.todayCount, 50, 'Puls przy ' + n + ' zdarzeniach');
      assert.equal(result.totalPlayers, 50);
    }
    const mixed = runPuls([
      event(day, nicks[0], '02:00:00'),
      ...Array.from({ length: 930 }, () => event(old, 'TYLKO-WCZORAJ')),
      event(day, nicks[1], '02:04:00'),
      event(day, nicks[0].toLowerCase(), '02:01:00'),
    ]);
    assert.equal(mixed.todayCount, 2);
    assert.equal(mixed.lastNick, nicks[1]);
    assert.equal(mixed.lastTime, '02:04');
    assert.equal(runPuls([event(old, nicks[0])]).todayCount, 0);
  }
  // Punktualna seria: okno wojny jest w czasie lokalnym arkusza, [pon. 01:00, wt. 03:00).
  {
    const mon = '2026-12-07 ';
    const tue = '2026-12-08 ';
    const confirm = ts => [ts, ts.slice(0, 10), 'B4LON', 'Potwierdzenie całego stanu', '', ts.slice(0, 10), '', ts];
    const resources = ['Młotki', 'Skorupki', 'Zwierzaki i jaja do połączenia', 'Kupony umiejętności', 'Klucze do wierzchowców'];
    const entries = (ts, names) => names.map(name => [ts, ts.slice(0, 10), 'B4LON', name, 5, 6, 1, ts]);
    const profile = (nowIso, events) => {
      const { ctx, histRows } = createPrdHarness({ initialPin: '', nowIso });
      histRows.splice(0, histRows.length, ...events);
      return ctx.forgeWWWJa('B4LON', '');
    };
    for (const [ts, valid] of [
      ['2026-12-06 23:59:59', false],
      [mon + '00:00:00', false], [mon + '00:59:59', false],
      [mon + '01:00:00', true], [tue + '02:59:59', true], [tue + '03:00:00', false],
    ]) {
      const p = profile(tue + '04:00:00', [confirm(ts)]);
      assert.equal(p.streakWeeks, valid ? 1 : 0, 'Seria tygodniowa: ' + ts);
      assert.equal(p.daysWithEntries, 1, 'Nie zmienia się dzienna aktywność: ' + ts);
    }
    assert.equal(profile(tue + '04:00:00', entries(mon + '01:00:00', resources)).streakWeeks, 1);
    assert.equal(profile(tue + '04:00:00', entries(mon + '00:59:59', resources)).streakWeeks, 0);
    assert.equal(profile(tue + '04:00:00', entries(mon + '01:00:00', [...resources.slice(0, 4), resources[0]])).streakWeeks, 0);
    assert.equal(profile(tue + '04:00:00', [...entries(mon + '00:59:59', [resources[0]]), ...entries(mon + '01:00:00', resources.slice(1))]).streakWeeks, 0);
    const lockedLabel = profile(tue + '04:00:00', []).achievements.find(a => a.id === 'streak');
    assert.match(lockedLabel.nextHint, /pon\. 01:00 do wt\. przed 03:00/);
    const prev = confirm('2026-11-30 01:00:00');
    assert.equal(profile(mon + '00:59:59', [prev, confirm(mon + '00:58:00')]).streakWeeks, 1);
    assert.equal(profile(mon + '01:01:00', [prev, confirm(mon + '01:00:00')]).streakWeeks, 2);
    assert.equal(profile(tue + '03:00:00', [prev]).streakWeeks, 0);
    for (const [m,now] of [['2026-03-30','2026-03-31 04:00:00'], ['2026-10-26','2026-10-27 04:00:00']]) {
      assert.equal(profile(now, [confirm(m + ' 00:59:59')]).streakWeeks, 0);
      assert.equal(profile(now, [confirm(m + ' 01:00:00')]).streakWeeks, 1);
    }
  }
  // 1. Baseline forgeWWWJa profile & all 24 achievements
  {
    const h = createPrdHarness({ initialPin: '' });
    const { ctx } = h;
    const jaRes = ctx.forgeWWWJa('B4LON', '');
    assert.equal(jaRes.nick, 'B4LON');
    assert.equal(jaRes.confirmedWeek, true);
    assert.equal(jaRes.daysWithEntries, 4);
    assert.equal(jaRes.ranking.overallRank, 2);
    assert.equal(jaRes.ranking.rankedCount, 2);
    assert.equal(jaRes.ranking.categories.length, 5);
    assert.equal(jaRes.ranking.categories[0].rank, 15);
    assert.equal(typeof jaRes.streakWeeks, 'number');
    assert.equal(jaRes.streakDays, 1);
    assert.equal(jaRes.bestStreakDays, 1);
    assert.equal(jaRes.monthActiveDays, 2);
    assert.equal(jaRes.monthDayOf, 7);
    assert.equal(jaRes.maxSubsInDay, 1);
    assert.equal(jaRes.achievements.length, 24);

    const achMap = Object.fromEntries(JSON.parse(JSON.stringify(jaRes.achievements)).map(a => [a.id, a]));
    assert.equal(achMap.war_ready.unlocked, true);
    assert.equal(achMap.day_sprint.unlocked, false);
    assert.equal(achMap.day_sprint.tier, 'locked');
    assert.equal(achMap.day_sprint.detail, 'Maks. 1 zapis w 1 dzień');
    assert.equal(achMap.daily_streak.unlocked, true);
    assert.equal(achMap.daily_streak.tier, 'bronze');
    assert.equal(achMap.daily_streak.detail, '1 dzień z rzędu');
    assert.equal(achMap.daily_streak.nextHint, 'Następny próg: 3 dni z rzędu (brakuje 2).');
    assert.equal(achMap.hall_of_fame.unlocked, false);
    assert.equal(achMap.hall_of_fame.tier, 'locked');
    assert.equal(achMap.hall_of_fame.nextHint, 'Wejdź do Top 5 wojny w dowolnym tygodniu (brakuje 1).');
    assert.equal(achMap.veteran.unlocked, false);
    assert.equal(achMap.veteran.tier, 'locked');
    assert.equal(achMap.top_rank.tier, 'gold');
    assert.equal(achMap.firepower.tier, 'bronze');
    assert.equal(achMap.vault_hammers.tier, 'bronze');
    assert.equal(achMap.mvp_7d.unlocked, true);
    assert.match(achMap.mvp_7d.detail, /Młotki \+11 000/);

    assert.deepEqual(
      JSON.parse(JSON.stringify(jaRes.seriesByCol[3])),
      [
        { t: '2026-11-29 10:00', date: '2026-11-29', before: 15000, after: 20000, delta: 5000 },
        { t: '2026-12-02 09:00', date: '2026-12-02', before: 20000, after: 25000, delta: 5000 },
        { t: '2026-12-06 14:00', date: '2026-12-06', before: 25000, after: 31000, delta: 6000 },
      ],
    );

    // Direct unit check on forgeWWWOsiagniecia_ for all 24 badges and thresholds
    const fullAch = JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({
      confirmedWeek: true,
      streakWeeks: 5,
      streakDays: 7,
      bestStreakDays: 7,
      maxSubsInDay: 4,
      hasEarlyBird: true,
      hasNightOwl: true,
      hasBuzzerBeater: true,
      daysWithEntries: 15,
      full8Count: 15,
      bigWarDrop: { col: 13, nazwa: 'Kupony umiejętności', drop: -68800 },
      ranking: {
        totalPoints: 10500000,
        overallRank: 1,
        categories: [
          { section: 'Kuźnia', rank: 1 },
          { section: 'Umiejętności', rank: 3 },
          { section: 'Wierzchowce', rank: 4 },
          { section: 'Zwierzaki', rank: 5 },
          { section: 'Darowizny', rank: 10 },
        ],
      },
      mvpCols: [{ nazwa: 'Młotki', gain: 15000 }],
      techSum: 162.5,
      levelSum: 300,
      hofTop5: 3,
      hofFirst: 1,
      current: { 3: 150000, 13: 250000, 18: 40000, 9: 800 },
    })));
    assert.equal(fullAch.length, 24);
    const fMap = Object.fromEntries(fullAch.map(a => [a.id, a]));
    assert.equal(fMap.day_sprint.tier, 'gold');
    assert.equal(fMap.day_sprint.detail, 'Rekord: 4 zapisy w 1 dzień');
    assert.equal(fMap.day_sprint.nextHint, 'Następny próg: 5 zapisów w 1 dzień (brakuje 1).');
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 7].map(n => {
        const b = JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ maxSubsInDay: n }))).find(a => a.id === 'day_sprint');
        return [b.tier, b.detail];
      }),
      [
        ['locked', 'Brak wielokrotnego wpisu w 1 dzień'],
        ['locked', 'Maks. 1 zapis w 1 dzień'],
        ['bronze', 'Rekord: 2 zapisy w 1 dzień'],
        ['silver', 'Rekord: 3 zapisy w 1 dzień'],
        ['gold', 'Rekord: 4 zapisy w 1 dzień'],
        ['legend', 'Rekord: 5 zapisów w 1 dzień'],
        ['legend', 'Rekord: 7 zapisów w 1 dzień'],
      ],
    );
    assert.equal(fMap.daily_streak.tier, 'gold');
    assert.equal(fMap.daily_streak.detail, '7 dni z rzędu');
    assert.equal(fMap.daily_streak.nextHint, 'Następny próg: 14 dni z rzędu (brakuje 7).');
    assert.deepEqual(
      [0, 1, 3, 7, 14, 21].map(n =>
        JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ streakDays: n, bestStreakDays: n }))).find(a => a.id === 'daily_streak').tier,
      ),
      ['locked', 'bronze', 'silver', 'gold', 'epic', 'legend'],
    );
    const dailyRec = JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ streakDays: 2, bestStreakDays: 7 }))).find(a => a.id === 'daily_streak');
    assert.equal(dailyRec.tier, 'gold');
    assert.equal(dailyRec.detail, 'Rekord: 7 dni z rzędu (teraz: 2)');
    assert.equal(dailyRec.nextHint, 'Następny próg: 14 dni z rzędu (brakuje 7).');

    assert.equal(fMap.hall_of_fame.tier, 'silver');
    assert.equal(fMap.hall_of_fame.unlocked, true);
    assert.equal(fMap.hall_of_fame.detail, '3 tygodnie w Top 5 wojny (🥇×1)');
    assert.equal(fMap.hall_of_fame.nextHint, 'Następny próg: 5 tyg. w Top 5 (brakuje 2).');
    assert.deepEqual(
      [0, 1, 3, 5, 10].map(n =>
        JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ hofTop5: n, hofFirst: n > 0 ? 1 : 0 }))).find(a => a.id === 'hall_of_fame').tier,
      ),
      ['locked', 'bronze', 'silver', 'gold', 'legend'],
    );
    assert.equal(fMap.streak.tier, 'silver');
    assert.equal(fMap.early_bird.unlocked, true);
    assert.equal(fMap.night_owl.tier, 'epic');
    assert.equal(fMap.buzzer_beater.tier, 'epic');
    assert.equal(fMap.veteran.tier, 'silver');
    assert.equal(fMap.perfectionist.tier, 'silver');
    assert.equal(fMap.all_in_war.tier, 'epic');
    assert.equal(fMap.clan_leader.tier, 'legend');
    assert.equal(fMap.cat_king.unlocked, true);
    assert.equal(fMap.cat_top5.unlocked, true);
    assert.equal(fMap.all_rounder.tier, 'silver');
    assert.equal(fMap.firepower.tier, 'legend');
    assert.equal(fMap.tech_master.tier, 'gold');
    assert.equal(fMap.architect.tier, 'gold');
    assert.equal(fMap.architect.detail, 'Łącznie 300 poz. (Kuźnia + Zwierzaki + Umiej. + Wierzch.)');
    assert.equal(fMap.architect.nextHint, 'Następny próg: 340 łącznego poziomu (brakuje 40).');
    const zeroArch = JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ levelSum: 0 }))).find(a => a.id === 'architect');
    assert.equal(zeroArch.tier, 'locked');
    assert.equal(zeroArch.nextHint, 'Zbierz łącznie 240 poziomów (Kuźnia + Zwierzaki + Umiej. + Wierzch.) — uzupełnij „Poziomy i bonusy”.');
    const midArch = JSON.parse(JSON.stringify(ctx.forgeWWWOsiagniecia_({ levelSum: 215 }))).find(a => a.id === 'architect');
    assert.equal(midArch.tier, 'locked');
    assert.equal(midArch.nextHint, 'Zbierz łącznie 240 poziomów (Kuźnia + Zwierzaki + Umiej. + Wierzch.) — masz 215 (brakuje 25).');
    assert.equal(fMap.streak.nextHint, 'Następny próg: 10 tyg. z rzędu (brakuje 5).');
    assert.equal(fMap.veteran.nextHint, 'Następny próg: 30 unikalnych dni (brakuje 15).');
    assert.equal(fMap.perfectionist.nextHint, 'Następny próg: 30 zapisów 8/8 naraz (brakuje 15).');
    assert.equal(fMap.tech_master.nextHint, 'Następny próg: 210% sumy Tech (brakuje 47,5%).');
    assert.equal(fMap.stables.nextHint, 'Następny próg: 60 000 Kluczy (brakuje 20 000).');
    assert.equal(fMap.breeder.nextHint, 'Następny próg: 1 200 do połączenia (brakuje 400).');
    assert.equal(fMap.vault_hammers.tier, 'legend');
    assert.equal(fMap.librarian.tier, 'legend');
    assert.equal(fMap.stables.tier, 'gold');
    assert.equal(fMap.breeder.tier, 'silver');
  }

  // 2. Multi-player next-rank neighbor & #1 lead calculation
  {
    const h2 = createPrdHarness({ initialPin: '', extraNicks: ['ManiaQ'] });
    const jaB4 = JSON.parse(JSON.stringify(h2.ctx.forgeWWWJa('B4LON', '')));
    assert.deepEqual(jaB4.ranking.overallAbove, { nick: 'ManiaQ', rank: 1, points: 2505000, gap: 2505000 - 1878521 });
    assert.equal(jaB4.ranking.overallBelow, null);
    assert.deepEqual(jaB4.ranking.categories[0].above, { nick: 'ManiaQ', rank: 1, points: 300000, gap: 300000 - 172308 });
    assert.deepEqual(jaB4.ranking.categories[4].above, { nick: 'ManiaQ', rank: 1, points: 5000, gap: 5000 - 1720 });

    const jaLeader = JSON.parse(JSON.stringify(h2.ctx.forgeWWWJa('ManiaQ', '')));
    assert.equal(jaLeader.ranking.overallAbove, null);
    assert.deepEqual(jaLeader.ranking.overallBelow, { nick: 'B4LON', rank: 2, points: 1878521, lead: 2505000 - 1878521 });
    assert.deepEqual(jaLeader.ranking.categories[0].below, { nick: 'B4LON', rank: 15, points: 172308, lead: 300000 - 172308 });
  }

  // 3. Daily streak calculation (active consecutive days & broken historical record)
  {
    const h4 = createPrdHarness({ initialPin: '' });
    h4.histRows.push(
      ['2026-12-05 10:00:00', '2026-12-05', 'B4LON', 'Młotki', 25000, 26000, 1000],
      ['2026-12-07 09:00:00', '2026-12-07', 'B4LON', 'Młotki', 31000, 32000, 1000],
    );
    const ja3 = JSON.parse(JSON.stringify(h4.ctx.forgeWWWJa('B4LON', '')));
    assert.equal(ja3.streakDays, 3);
    assert.equal(ja3.bestStreakDays, 3);
    const ds3 = ja3.achievements.find(a => a.id === 'daily_streak');
    assert.equal(ds3.tier, 'silver');
    assert.equal(ds3.detail, '3 dni z rzędu');

    const h5 = createPrdHarness({ initialPin: '' });
    h5.histRows.length = 0;
    h5.histRows.push(
      ['2026-11-28 10:00:00', '2026-11-28', 'B4LON', 'Młotki', 1000, 2000, 1000],
      ['2026-11-29 10:00:00', '2026-11-29', 'B4LON', 'Młotki', 2000, 3000, 1000],
      ['2026-11-30 10:00:00', '2026-11-30', 'B4LON', 'Młotki', 3000, 4000, 1000],
      ['2026-12-01 10:00:00', '2026-12-01', 'B4LON', 'Młotki', 4000, 5000, 1000],
    );
    const jaBroken = JSON.parse(JSON.stringify(h5.ctx.forgeWWWJa('B4LON', '')));
    assert.equal(jaBroken.streakDays, 0);
    assert.equal(jaBroken.bestStreakDays, 4);
    const dsBroken = jaBroken.achievements.find(a => a.id === 'daily_streak');
    assert.equal(dsBroken.tier, 'silver');
    assert.equal(dsBroken.detail, 'Rekord: 4 dni z rzędu');
  }

  // 4. Permanent single-day multi-save record (day_sprint) & UUID deduplication
  {
    const h6 = createPrdHarness({ initialPin: '' });
    h6.histRows.length = 0;
    h6.histRows.push(
      ['2026-12-01 09:00:00', '2026-12-01', 'B4LON', 'Młotki', 1000, 1100, 100, 'u-same-1'],
      ['2026-12-01 09:00:00', '2026-12-01', 'B4LON', 'Skorupki', 200, 300, 100, 'u-same-1'],
      ['2026-12-01 13:00:00', '2026-12-01', 'B4LON', 'Młotki', 1100, 1200, 100, 'u-2'],
      ['2026-12-01 19:00:00', '2026-12-01', 'B4LON', 'Kupony umiejętności', 500, 600, 100, 'u-3'],
    );
    const jaSprint = JSON.parse(JSON.stringify(h6.ctx.forgeWWWJa('B4LON', '')));
    assert.equal(jaSprint.maxSubsInDay, 3);
    const spBadge = jaSprint.achievements.find(a => a.id === 'day_sprint');
    assert.equal(spBadge.unlocked, true);
    assert.equal(spBadge.tier, 'silver');
    assert.equal(spBadge.detail, 'Rekord: 3 zapisy w 1 dzień');
    assert.equal(spBadge.nextHint, 'Następny próg: 4 zapisy w 1 dzień (brakuje 1).');
  }

  // 5. War window edge cases: >=5/8 partial rule, Tue 02:59 vs 03:01, and grace window
  {
    // 5/8 distinct resources without Potwierdzenie całego stanu -> streakWeeks = 1; 4/8 -> 0
    const h5of8 = createPrdHarness({ initialPin: '' });
    h5of8.histRows.length = 0;
    h5of8.histRows.push(
      ['2026-12-07 09:00:00', '2026-12-07', 'B4LON', 'Młotki', 1000, 1100, 100, 'u1'],
      ['2026-12-07 10:00:00', '2026-12-07', 'B4LON', 'Skorupki', 100, 110, 10, 'u2'],
      ['2026-12-07 11:00:00', '2026-12-07', 'B4LON', 'Kupony umiejętności', 200, 210, 10, 'u3'],
      ['2026-12-07 12:00:00', '2026-12-07', 'B4LON', 'Klucze do wierzchowców', 300, 310, 10, 'u4'],
    );
    assert.equal(h5of8.ctx.forgeWWWJa('B4LON', '').streakWeeks, 0);
    h5of8.histRows.push(['2026-12-07 13:00:00', '2026-12-07', 'B4LON', 'Fiolki', 400, 410, 10, 'u5']);
    assert.equal(h5of8.ctx.forgeWWWJa('B4LON', '').streakWeeks, 1);

    // Tue 02:59 belongs to Monday window + unlocks buzzer_beater
    const h0259 = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 10:00:00' });
    h0259.histRows.length = 0;
    h0259.histRows.push(
      ['2026-12-08 02:59:00', '2026-12-08', 'B4LON', 'Młotki', 1000, 1100, 100, 'u-bb'],
      ['2026-12-08 02:59:00', '2026-12-08', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-12-08', '', 'u-bb'],
    );
    const ja0259 = JSON.parse(JSON.stringify(h0259.ctx.forgeWWWJa('B4LON', '')));
    assert.equal(ja0259.streakWeeks, 1);
    assert.equal(ja0259.achievements.find(a => a.id === 'buzzer_beater').unlocked, true);

    // Tue 03:01 is outside Monday window and does NOT unlock buzzer_beater
    const h0301 = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 10:00:00' });
    h0301.histRows.length = 0;
    h0301.histRows.push(
      ['2026-12-08 03:01:00', '2026-12-08', 'B4LON', 'Młotki', 1000, 1100, 100, 'u-late'],
      ['2026-12-08 03:01:00', '2026-12-08', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-12-08', '', 'u-late'],
    );
    const ja0301 = JSON.parse(JSON.stringify(h0301.ctx.forgeWWWJa('B4LON', '')));
    assert.equal(ja0301.streakWeeks, 0);
    assert.equal(ja0301.achievements.find(a => a.id === 'buzzer_beater').unlocked, false);

    // Grace period: previous Monday streak stays alive at Tue 02:30, expires at Tue 03:05
    const hGraceOk = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 02:30:00' });
    hGraceOk.histRows.length = 0;
    hGraceOk.histRows.push(['2026-11-30 15:00:00', '2026-11-30', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-11-30', '', 'u-prev']);
    assert.equal(hGraceOk.ctx.forgeWWWJa('B4LON', '').streakWeeks, 1);

    const hGraceExp = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 03:05:00' });
    hGraceExp.histRows.length = 0;
    hGraceExp.histRows.push(['2026-11-30 15:00:00', '2026-11-30', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-11-30', '', 'u-prev']);
    assert.equal(hGraceExp.ctx.forgeWWWJa('B4LON', '').streakWeeks, 0);
  }
}
