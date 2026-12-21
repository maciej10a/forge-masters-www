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
  assert.equal(pNot.mentionCount, 5); // war window: nobody has 5/8 yet; 05/06 deduped, 04 has no ID
  assert.deepEqual(Array.from(pNot.skippedNoPing), ['Gracz_04']);
  assert.ok(pNot.content.includes('<@100000000000000007>'));
  assert.ok(pNot.content.includes('<@100000000000000003>'));
  assert.equal((pNot.content.match(/100000000000000005/g) || []).length, 1);
  // Default harness date is Monday 2026-12-21 -> Monday pre-war layout
  assert.equal(dash.isMondayWar, true);
  assert.ok(pNot.embeds[0].title.includes('⚔️ Przypomnienie przed wojną · poniedziałek'));
  const inlineFields = pNot.embeds[0].fields.filter(f => f.inline);
  assert.equal(inlineFields.length, 3);
  assert.equal(inlineFields[0].name, '📊 Gotowość klanu');
  assert.ok(inlineFields[0].value.includes('0 / 7') && inlineFields[0].value.includes('0%'));
  assert.ok(inlineFields[0].value.includes('⬜'.repeat(10)));
  assert.equal(inlineFields[1].name, '🏆 Obecny potencjał');
  assert.ok(inlineFields[1].value.includes('1 160 220 pkt'));
  assert.equal(inlineFields[2].name, '⏰ Koniec okna');
  assert.ok(inlineFields[2].value.includes('03:00 CET'));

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
  assert.deepEqual(Array.from(p3.skippedNoPing), ['Gracz_04']);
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
