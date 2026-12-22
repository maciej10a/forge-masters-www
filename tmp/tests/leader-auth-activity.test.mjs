import assert from 'node:assert/strict';
import { createLeaderHarness } from './leader-harness.mjs';

export async function run() {
  const h = createLeaderHarness();

  // 1. Auth rejection on all endpoints
  assert.throws(() => h.api.leaderWWWDashboard('bad-token'), /PIN lidera/);
  assert.throws(() => h.api.leaderWWWTrendy('bad-token'), /PIN lidera/);
  assert.throws(() => h.api.leaderWWWSendDiscord('bad-token', 'notToday'), /PIN lidera/);

  // 2. Wrong PIN & rate-limit
  for (let i = 0; i < 10; i++) {
    const fail = h.login('000000');
    assert.ok(fail.error);
  }
  const limited = h.login('739154');
  assert.match(limited.error, /Zbyt wiele/);

  // Fresh harness for valid login
  const okH = createLeaderHarness();
  const auth = okH.login();
  assert.equal(auth.ok, true);
  assert.equal(auth.env, 'TEST');
  assert.ok(typeof auth.token === 'string' && auth.token.length >= 32);

  // 3. Dashboard activity buckets
  const dash = okH.api.leaderWWWDashboard(auth.token);
  assert.equal(dash.env, 'TEST');
  assert.equal(dash.webhookConfigured, true);
  assert.equal(dash.totalPlayers, 7);

  assert.deepEqual(Array.from(dash.today.map(x => x.nick)), ['Gracz_01', 'Gracz_02']);
  assert.equal(dash.today[0].lastTime, '14:15');
  assert.equal(dash.today[1].lastTime, '11:02');

  // notToday: everyone except Gracz_01 and Gracz_02
  assert.deepEqual(Array.from(dash.notToday.map(x => x.nick)), ['Gracz_07', 'Gracz_06', 'Gracz_05', 'Gracz_04', 'Gracz_03']);

  // 3+ days: Gracz_07 (null), Gracz_06 (9d), Gracz_05 (6d), Gracz_04 (4d)
  assert.deepEqual(Array.from(dash.inactive3.map(x => x.nick)), ['Gracz_07', 'Gracz_06', 'Gracz_05', 'Gracz_04']);
  assert.equal(dash.inactive3[0].daysSince, null);
  assert.equal(dash.inactive3[1].daysSince, 9);
  assert.equal(dash.inactive3[2].daysSince, 6);
  assert.equal(dash.inactive3[3].daysSince, 4);
  assert.equal(dash.inactive3[3].hasDiscordId, false);

  // 5+ days: Gracz_07 (null), Gracz_06 (9d), Gracz_05 (6d)
  assert.deepEqual(Array.from(dash.inactive5.map(x => x.nick)), ['Gracz_07', 'Gracz_06', 'Gracz_05']);

  // 7+ days: Gracz_07 (null), Gracz_06 (9d)
  assert.deepEqual(Array.from(dash.inactive7.map(x => x.nick)), ['Gracz_07', 'Gracz_06']);

  // 4. Discord previews: no `today`, pings on `notToday`/`inactive*`, zero pings on `points`/`resources`
  assert.equal(dash.discordPreview.today, undefined);
  const pNot = dash.discordPreview.notToday;
  // Poniedziałek: pingi tylko dla graczy bez żadnego wpisu w oknie; gotowość jako dodatkowe pole.
  assert.ok(pNot.mentionCount > 0);
  assert.equal(dash.isMondayWar, true);
  assert.ok(pNot.embeds[0].title.includes('Gotowość przed wtorkową wojną'));
  assert.equal((pNot.content.match(/100000000000000005/g) || []).length, 1);
  const ready = pNot.embeds[0].fields.find(f => f.name === '📊 Gotowość klanu');
  assert.ok(ready.value.includes('0 / 7') && ready.value.includes('⬜'.repeat(10)));
  assert.ok(pNot.embeds[0].fields.some(f => f.name.includes('ruch w skarbcu')));

  // Gracz bez ID Discord (Gracz_04) nie trafia do wiadomości; tabela ostatnich aktualizacji x/8.
  assert.ok(!JSON.stringify([pNot, dash.discordPreview.inactive3]).includes('Gracz_04'));
  assert.ok(!JSON.stringify(dash.discordPreview).includes('Bez ID Discord'));
  assert.equal(dash.lastUpdates.length, 7);
  assert.ok(dash.lastUpdates.every(u => u.count === null || (u.count >= 0 && u.count <= 8)));
  {
    const row = (nick, name) => ['2026-12-21 10:00:00', '2026-12-21', nick, name, 1, 2, 1];
    const x = createLeaderHarness({ histRows: [row('Gracz_01', 'Młotki'), row('Gracz_01', 'Młotki'), row('Gracz_01', 'Fiolki'), row('Gracz_02', 'Potwierdzenie całego stanu')] });
    const by = new Map(Array.from(x.api.leaderWWWDashboard(x.login().token).lastUpdates, u => [u.nick, u]));
    assert.deepEqual([by.get('Gracz_01').count, by.get('Gracz_01').confirmed], [2, false]);
    assert.deepEqual([by.get('Gracz_02').count, by.get('Gracz_02').confirmed], [0, true]);
  }
  assert.ok(dash.lastUpdates.every(u => u.daysSince === null || u.daysSince >= 0));
  assert.ok(dash.lastUpdates.some(u => u.daysSince === 9));
  const nicks = Array.from(dash.lastUpdates, u => u.nick);
  assert.deepEqual(nicks, nicks.slice().sort((a, b) => a.localeCompare(b, 'pl', { sensitivity: 'base' })));

  // Non-Monday date (Wednesday 2026-12-23) -> standard daily layout
  const wedH = createLeaderHarness({ nowIso: '2026-12-23 15:40:00' });
  const wedAuth = wedH.login();
  const wedDash = wedH.api.leaderWWWDashboard(wedAuth.token);
  const wedNot = wedDash.discordPreview.notToday;
  assert.equal(wedDash.isMondayWar, false);
  assert.ok(wedNot.embeds[0].title.includes('⏳ Dzisiaj jeszcze brak wpisu · Środa (23.12)'));
  assert.ok(wedNot.embeds[0].fields.some(f => f.name.includes('Pilnujesz serii dziennej')));

  const p3 = dash.discordPreview.inactive3;
  assert.equal(p3.mentionCount, 2); // 100...007 and 100...005 (deduped!)
  assert.deepEqual(Array.from(p3.skippedNoPing), []);
  assert.equal((p3.content.match(/100000000000000005/g) || []).length, 1);

  assert.equal(dash.discordPreview.points.content, '');
  assert.equal(dash.discordPreview.points.mentionCount, 0);
  assert.ok(dash.discordPreview.points.embeds[0].fields.some(f => f.name.includes('Liderzy kategorii')));
  assert.equal(dash.discordPreview.resources.content, '');
  assert.equal(dash.discordPreview.resources.mentionCount, 0);
  assert.ok(dash.discordPreview.resources.embeds[0].fields.some(f => f.value.includes('+6 000')));

  // 5. Points and resources summary
  assert.equal(dash.summary.totalPoints, 210000 + 150000 + 480000 + 320000 + 220);
  assert.equal(dash.summary.allClanResources[3], 20000 + 15000 + 12000 + 10000 + 9000 + 8000 + 7000);
  assert.equal(dash.summary.categories[0].items[0].value, 35000);
  assert.equal(dash.summary.catLeaders.length, 5);
}
