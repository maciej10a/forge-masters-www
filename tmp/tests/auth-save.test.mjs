import assert from 'node:assert/strict';
import { createPrdHarness } from './harness.mjs';

export function run() {
  // 1. PIN authentication, rate limit, token generation & rotation
  {
    const h = createPrdHarness({ initialPin: '482915' });
    const { ctx, props, cacheMap } = h;

    for (const badToken of [undefined, '', 'wrong-token']) {
      assert.throws(() => ctx.forgeWWWStart(badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWStan('B4LON', badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWKlan(badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWJa('B4LON', badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWTrendy(badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWKomunikat(badToken), /Wymagany aktualny PIN klanu/);
      assert.throws(() => ctx.forgeWWWPuls(badToken), /Wymagany aktualny PIN klanu/);
      const zRes = ctx.forgeWWWZapis({
        nick: 'B4LON',
        section: 'resources',
        fields: { 3: '1' },
        baseline: { 3: 31000 },
        token: badToken,
      });
      assert.equal(zRes.authRequired, true);
      assert.match(zRes.error, /Wymagany aktualny PIN klanu/);
    }
    assert.equal(h.getLockCalled(), 0);
    assert.equal(h.getSheetWrites(), 0);
    assert.equal(h.getErrLogs(), 0);

    for (let i = 0; i < 10; i++) {
      const r = ctx.forgeWWWLoguj('0000');
      assert.equal(r.error, 'Nieprawidłowy PIN klanu.');
    }
    const rateLimited = ctx.forgeWWWLoguj('482915');
    assert.match(rateLimited.error, /Zbyt wiele błędnych prób PIN/);

    cacheMap.clear();
    const loginOk = ctx.forgeWWWLoguj('482915');
    assert.equal(loginOk.ok, true);
    assert.ok(loginOk.token && loginOk.token.length >= 32);
    assert.ok(!loginOk.token.includes('482915'));

    assert.deepEqual(ctx.forgeWWWStart(loginOk.token), ['B4LON']);
    assert.equal(ctx.forgeWWWStan('B4LON', loginOk.token).current[3], 31000);

    const saveOk = ctx.forgeWWWZapis({
      nick: 'B4LON',
      section: 'resources',
      fields: { 3: '31005' },
      baseline: { 3: 31000 },
      confirm: false,
      token: loginOk.token,
    });
    assert.equal(saveOk.message, 'Zapisano aktualizację.');
    assert.equal(h.row[2], 31005);

    // Rotating FORGE_WWW_PIN immediately invalidates old token across all endpoints
    props.set('FORGE_WWW_PIN', '999111');
    assert.throws(() => ctx.forgeWWWStart(loginOk.token), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWStan('B4LON', loginOk.token), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWKlan(loginOk.token), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWJa('B4LON', loginOk.token), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWTrendy(loginOk.token), /Wymagany aktualny PIN klanu/);
    assert.equal(
      ctx.forgeWWWZapis({
        nick: 'B4LON',
        section: 'resources',
        fields: { 3: '1' },
        baseline: { 3: 31005 },
        token: loginOk.token,
      }).authRequired,
      true,
    );
  }

  // 2. Empty PIN disables gate
  {
    const { ctx } = createPrdHarness({ initialPin: '' });
    assert.deepEqual(ctx.forgeWWWStart(''), ['B4LON']);
    assert.equal(ctx.forgeWWWKlan('').players.length, 1);
  }

  // 3. Variant C backend behavior (8/8 auto-confirm, 1-7 partial, 0 explicit confirm, atomic invalid)
  {
    const h = createPrdHarness({ initialPin: '' });
    h.row[30] = '';
    const { ctx, row, histRows } = h;

    const rPart = ctx.forgeWWWZapis({
      nick: 'B4LON',
      section: 'resources',
      fields: { 3: '32000' },
      baseline: ctx.forgeWWWStan('B4LON', '').current,
      confirm: false,
      token: '',
    });
    assert.equal(rPart.message, 'Zapisano aktualizację.');
    assert.equal(row[2], 32000);
    assert.equal(row[30], '');

    const rFull8 = ctx.forgeWWWZapis({
      nick: 'B4LON',
      section: 'resources',
      fields: { 3: '100', 7: '20', 9: '30', 13: '40', 18: '50', 21: '6', 24: '70', 25: '8' },
      baseline: ctx.forgeWWWStan('B4LON', '').current,
      confirm: true,
      token: '',
    });
    assert.equal(rFull8.message, 'Zapisano i potwierdzono cały stan.');
    assert.ok(rFull8.effect, 'Resource save must return post-save effect');
    assert.equal(rFull8.effect.nick, 'B4LON');
    assert.equal(rFull8.effect.confirmedNow, true);
    assert.equal(typeof rFull8.effect.streakDays, 'number');
    assert.equal(typeof rFull8.effect.monthActiveDays, 'number');
    assert.equal(rFull8.effect.clanContribution, null, 'Static weekly snapshot must not be attributed to this save');
    assert.match(rFull8.resourceFeedback, /Dzięki.*potwierdzony/);
    assert.equal(row[2], 100);
    assert.equal(row[24], 8);
    assert.ok(row[30] > 45000);
    assert.ok(histRows.some(r => r[2] === 'Potwierdzenie całego stanu'));

    row[30] = '';
    const histLenBefore = histRows.length;
    const rEmptyConf = ctx.forgeWWWZapis({
      nick: 'B4LON',
      section: 'resources',
      fields: {},
      baseline: ctx.forgeWWWStan('B4LON', '').current,
      confirm: true,
      token: '',
    });
    assert.equal(rEmptyConf.message, 'Zapisano i potwierdzono cały stan.');
    assert.equal(row[2], 100);
    assert.ok(row[30] > 45000);
    assert.equal(histRows[histLenBefore][2], 'Potwierdzenie całego stanu');

    const writesBefore = h.getSheetWrites();
    const rInvalid = ctx.forgeWWWZapis({
      nick: 'B4LON',
      section: 'resources',
      fields: { 3: '200', 7: '25', 9: '35', 13: '45', 18: '55', 21: '7', 24: 'abc', 25: '9' },
      baseline: ctx.forgeWWWStan('B4LON', '').current,
      confirm: true,
      token: '',
    });
    assert.match(rInvalid.error, /odrzucono/);
    assert.equal(h.getSheetWrites(), writesBefore);
    assert.equal(row[2], 100);
  }

  // 4. forgeWWWKomunikat (A15 trim, CRLF, 500-char limit, empty, missing sheet)
  {
    const h = createPrdHarness({ initialPin: '' });
    assert.deepEqual(JSON.parse(JSON.stringify(h.ctx.forgeWWWKomunikat(''))), { text: '' });
    h.setNewsText('   \n  \t ');
    assert.deepEqual(JSON.parse(JSON.stringify(h.ctx.forgeWWWKomunikat(''))), { text: '' });
    h.setNewsText('  Hej\r\nLinia 2  ');
    assert.deepEqual(JSON.parse(JSON.stringify(h.ctx.forgeWWWKomunikat(''))), { text: 'Hej\nLinia 2' });
    h.setNewsText('X'.repeat(550));
    assert.equal(h.ctx.forgeWWWKomunikat('').text.length, 500);

    const noSheet = createPrdHarness({ initialPin: '', hasConfigSheet: false });
    assert.deepEqual(JSON.parse(JSON.stringify(noSheet.ctx.forgeWWWKomunikat(''))), { text: '' });
  }

  // 5. forgeWWWPuls (today unique updaters, totalPlayers, Monday-only goal visibility)
  {
    // Friday -> isMondayWindow: false, goal: null
    const hEmpty = createPrdHarness({ initialPin: '', nowIso: '2026-12-18 17:40:00' });
    const emptyPuls = JSON.parse(JSON.stringify(hEmpty.ctx.forgeWWWPuls('')));
    assert.equal(emptyPuls.todayCount, 0);
    assert.equal(emptyPuls.totalPlayers, 1);
    assert.equal(emptyPuls.lastNick, '');
    assert.equal(emptyPuls.minutesAgo, null);
    assert.equal(emptyPuls.isMondayWindow, false);
    assert.equal(emptyPuls.goal, null);

    // Monday 00:59 -> BEFORE 01:00 window starts -> goal: null (do not show previous week)
    const hMonEarly = createPrdHarness({ initialPin: '', nowIso: '2026-12-07 00:59:00' });
    const monEarlyPuls = JSON.parse(JSON.stringify(hMonEarly.ctx.forgeWWWPuls('')));
    assert.equal(monEarlyPuls.isMondayWindow, false);
    assert.equal(monEarlyPuls.goal, null);

    // Monday 01:00 -> exact start of Monday window -> goal populated
    const hMon01 = createPrdHarness({ initialPin: '', nowIso: '2026-12-07 01:00:00' });
    const mon01Puls = JSON.parse(JSON.stringify(hMon01.ctx.forgeWWWPuls('')));
    assert.equal(mon01Puls.isMondayWindow, true);
    assert.ok(mon01Puls.goal);

    // Tuesday 02:59 -> last minute inside window -> goal populated
    const hTueLast = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 02:59:00' });
    const tueLastPuls = JSON.parse(JSON.stringify(hTueLast.ctx.forgeWWWPuls('')));
    assert.equal(tueLastPuls.isMondayWindow, true);
    assert.ok(tueLastPuls.goal);

    // Tuesday 03:00 -> exact end of Monday window -> goal: null
    const hTue03 = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 03:00:00' });
    const tue03Puls = JSON.parse(JSON.stringify(hTue03.ctx.forgeWWWPuls('')));
    assert.equal(tue03Puls.isMondayWindow, false);
    assert.equal(tue03Puls.goal, null);

    // Tuesday 03:05 -> outside Monday window -> goal: null
    const hTueLate = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 03:05:00' });
    const tueLatePuls = JSON.parse(JSON.stringify(hTueLate.ctx.forgeWWWPuls('')));
    assert.equal(tueLatePuls.isMondayWindow, false);
    assert.equal(tueLatePuls.goal, null);

    // Monday 10:00 & Tuesday 02:30 -> inside Monday window -> goal populated
    const hMon = createPrdHarness({ initialPin: '', nowIso: '2026-12-07 10:00:00' });
    const monPuls = JSON.parse(JSON.stringify(hMon.ctx.forgeWWWPuls('')));
    assert.equal(monPuls.isMondayWindow, true);
    assert.ok(monPuls.goal);
    assert.equal(monPuls.goal.confirmedCount, 30);
    assert.equal(monPuls.goal.confirmedTotal, 50);
    assert.equal(monPuls.goal.confirmedPct, 60);
    assert.equal(monPuls.goal.missingCount, 20);
    assert.equal(monPuls.goal.recordPoints, 106763001);
    assert.ok(monPuls.goal.toRecord > 0);

    const hTueEarly = createPrdHarness({ initialPin: '', nowIso: '2026-12-08 02:30:00' });
    const tueEarlyPuls = JSON.parse(JSON.stringify(hTueEarly.ctx.forgeWWWPuls('')));
    assert.equal(tueEarlyPuls.isMondayWindow, true);
    assert.ok(tueEarlyPuls.goal);

    const hLive = createPrdHarness({ initialPin: '', extraNicks: ['ManiaQ'], nowIso: '2026-12-18 17:40:00' });
    hLive.histRows.push(
      ['2026-12-18 10:00:00', '2026-12-18', 'B4LON', 'Młotki', 1000, 1500, 500],
      ['2026-12-18 17:32:00', '2026-12-18', 'ManiaQ', 'Fiolki', 500, 700, 200],
      ['2026-12-18 17:35:00', '2026-12-18', 'b4lon', 'Klucze do wierzchowców', 100, 200, 100],
    );
    const livePuls = JSON.parse(JSON.stringify(hLive.ctx.forgeWWWPuls('')));
    assert.equal(livePuls.todayCount, 2);
    assert.equal(livePuls.totalPlayers, 2);
    assert.equal(livePuls.lastNick, 'b4lon');
    assert.equal(livePuls.lastTime, '17:35');
    assert.equal(livePuls.minutesAgo, 5);
    assert.equal(livePuls.isMondayWindow, false);
    assert.equal(livePuls.goal, null);
  }
}
