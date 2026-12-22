import assert from 'node:assert/strict';
import { createLeaderHarness } from './leader-harness.mjs';

export async function run() {
  const h = createLeaderHarness();
  const { token } = h.login();

  // 1. Trends structure & values
  const tr = h.api.leaderWWWTrendy(token);
  assert.equal(tr.weekly.length, 2);
  assert.equal(tr.weekly[0].isCurrent, false);
  assert.equal(tr.weekly[0].total, 990180);
  assert.equal(tr.weekly[1].isCurrent, true);
  assert.equal(tr.weekly[1].total, 1160220);
  assert.ok(Array.isArray(tr.overview) && tr.overview.length === 7);
  assert.equal(tr.growthByCol[3][0].nick, 'Gracz_01');
  assert.equal(tr.growthByCol[3][0].gain, 5000);
  assert.equal(tr.dropByCol[3][0].nick, 'Gracz_04');
  assert.equal(tr.dropByCol[3][0].gain, -2000);
  assert.ok(tr.discordPreview.trends.embeds[0].title.includes('Trendy tygodniowe klanu'));
  assert.equal(tr.discordPreview.trends.content, '');

  // 2. All 7 Discord kinds send rich embeds with safe allowed_mentions
  const kinds = ['notToday', 'inactive3', 'inactive5', 'inactive7', 'points', 'resources', 'trends'];
  const pingKinds = new Set(['notToday', 'inactive3', 'inactive5', 'inactive7']);
  for (const kind of kinds) {
    const res = h.api.leaderWWWSendDiscord(token, kind);
    assert.equal(res.ok, true, `kind=${kind} should succeed`);
    assert.equal(res.kind, kind);
    assert.ok(res.sentChunks >= 1);
  }
  assert.equal(h.fetchCalls.length, 7);
  h.fetchCalls.forEach((call, idx) => {
    const kind = kinds[idx];
    assert.equal(call.payload.username, 'DeathKing · DKG');
    assert.deepEqual(JSON.parse(JSON.stringify(call.payload.allowed_mentions)), { parse: ['users'] });
    assert.ok(Array.isArray(call.payload.embeds) && call.payload.embeds.length === 1);
    const embed = call.payload.embeds[0];
    assert.ok(embed.title.startsWith('[TEST] '));
    for (const f of (embed.fields || [])) {
      assert.ok(f.value.length <= 1024, `field too long in ${kind}`);
    }
    if (pingKinds.has(kind)) {
      assert.ok(call.payload.content && call.payload.content.includes('<@'), `expected pings in ${kind}`);
    } else {
      assert.ok(!call.payload.content, `expected no pings in ${kind}`);
    }
  });

  // 3. Invalid kind rejected
  const badKind = h.api.leaderWWWSendDiscord(token, 'unknown');
  assert.ok(badKind.error);

  // 4. HTTP error handled without leaking webhook URL
  h.setFetchStatus(400);
  const httpErr = h.api.leaderWWWSendDiscord(token, 'resources');
  assert.match(httpErr.error, /HTTP 400/);
  assert.ok(!httpErr.error.includes('discord.com/api/webhooks'));

  // 5. Missing/invalid webhook handled cleanly
  const noWh = createLeaderHarness({ webhookUrl: 'https://example.com/not-discord' });
  const t2 = noWh.login().token;
  const whErr = noWh.api.leaderWWWSendDiscord(t2, 'resources');
  assert.match(whErr.error, /FORGE_LEADER_DISCORD_WEBHOOK/);
  assert.ok(!whErr.error.includes('example.com'));

  // 6. Optional playerFormUrl and botAvatarUrl injected from ScriptProperties
  const customH = createLeaderHarness({
    playerFormUrl: 'https://example.test/form',
    botAvatarUrl: 'https://example.test/avatar.png',
  });
  const t3 = customH.login().token;
  const customRes = customH.api.leaderWWWSendDiscord(t3, 'resources');
  assert.equal(customRes.ok, true);
  const customPayload = customH.fetchCalls[0].payload;
  assert.equal(customPayload.avatar_url, 'https://example.test/avatar.png');
  assert.equal(customPayload.embeds[0].url, 'https://example.test/form');
  assert.ok(customPayload.embeds[0].description.includes('[Formularz DeathKing](https://example.test/form)'));
  assert.equal(customPayload.embeds[0].footer.icon_url, 'https://example.test/avatar.png');

  // 7. HTTP 429 retry handling
  const r1 = createLeaderHarness();
  const r1t = r1.login().token;
  r1.setFetchQueue([
    { code: 429, body: JSON.stringify({ retry_after: 1.2 }), headers: {} },
    { code: 204, body: '', headers: {} },
  ]);
  const r1Res = r1.api.leaderWWWSendDiscord(r1t, 'resources');
  assert.equal(r1Res.ok, true);
  assert.equal(r1.fetchCalls.length, 2);
  assert.equal(r1.sleepCalls.length, 1);
  assert.equal(r1.sleepCalls[0], 1450);

  // Long Retry-After header (> 12 s) stops immediately
  const r2 = createLeaderHarness();
  const r2t = r2.login().token;
  r2.setFetchQueue([
    { code: 429, body: '', headers: { 'Retry-After': '120' } },
  ]);
  const r2Res = r2.api.leaderWWWSendDiscord(r2t, 'resources');
  assert.match(r2Res.error, /120 s/);
  assert.ok(!r2Res.error.includes('discord.com/api/webhooks'));
  assert.equal(r2.fetchCalls.length, 1);
  assert.equal(r2.sleepCalls.length, 0);

  // 3 consecutive 429s without retry_after exhaust retries cleanly
  const r3 = createLeaderHarness();
  const r3t = r3.login().token;
  r3.setFetchStatus(429);
  const r3Res = r3.api.leaderWWWSendDiscord(r3t, 'resources');
  assert.match(r3Res.error, /HTTP 429/);
  assert.equal(r3.fetchCalls.length, 3);
  assert.equal(r3.sleepCalls.length, 2);

  // 8. Cloudflare Worker relay mode (without direct webhook)
  const relH = createLeaderHarness({
    webhookUrl: null,
    relayUrl: 'https://relay.example.test/send',
    relaySecret: 'test-shared-secret-xyz',
  });
  const relToken = relH.login().token;
  const relDash = relH.api.leaderWWWDashboard(relToken);
  assert.equal(relDash.webhookConfigured, true);
  relH.setFetchQueue([{ code: 200, body: JSON.stringify({ ok: true, id: '987654321' }), headers: {} }]);
  const relRes = relH.api.leaderWWWSendDiscord(relToken, 'resources');
  assert.equal(relRes.ok, true);
  assert.equal(relRes.via, 'relay');
  assert.equal(relRes.channel, 'codziennik');
  assert.equal(relRes.messageId, '987654321');
  assert.equal(relH.fetchCalls[0].url, 'https://relay.example.test/send');
  assert.equal(relH.fetchCalls[0].opts.headers['X-Relay-Secret'], 'test-shared-secret-xyz');
  assert.equal(relH.fetchCalls[0].payload.channel, 'codziennik');

  relH.setFetchQueue([{ code: 200, body: JSON.stringify({ ok: true, id: '112233' }), headers: {} }]);
  const impRes = relH.api.leaderWWWSendDiscord(relToken, 'notToday', 'important');
  assert.equal(impRes.ok, true);
  assert.equal(impRes.channel, 'important');
  assert.equal(relH.fetchCalls[1].payload.channel, 'important');

  // 9. Worker file unit checks
  const workerMod = await import('../../outputs/leader-www/discord-relay-worker.js');
  const origFetch = globalThis.fetch;
  try {
    let seenUrl = '';
    let seenBody = null;
    globalThis.fetch = async (url, init) => {
      seenUrl = String(url);
      seenBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: '1234567890' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const env = {
      DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/100000000000000000/FAKE_TOKEN',
      DISCORD_WEBHOOK_IMPORTANT_URL: 'https://discord.com/api/webhooks/200000000000000000/FAKE_IMPORTANT',
      RELAY_SECRET: 'worker-secret-123',
    };
    const badMethod = await workerMod.default.fetch(new Request('https://relay.example.test/send', { method: 'GET' }), env);
    assert.equal(badMethod.status, 404);
    const badSecret = await workerMod.default.fetch(
      new Request('https://relay.example.test/send', { method: 'POST', headers: { 'X-Relay-Secret': 'wrong' }, body: '{}' }),
      env
    );
    assert.equal(badSecret.status, 401);
    const okResp = await workerMod.default.fetch(
      new Request('https://relay.example.test/send', {
        method: 'POST',
        headers: { 'X-Relay-Secret': 'worker-secret-123', 'content-type': 'application/json' },
        body: JSON.stringify({ channel: 'codziennik', content: 'test' }),
      }),
      env
    );
    assert.equal(okResp.status, 200);
    const okData = await okResp.json();
    assert.equal(okData.ok, true);
    assert.equal(okData.id, '1234567890');
    assert.ok(seenUrl.includes('/100000000000000000/'));
    assert.ok(seenUrl.endsWith('?wait=true'));
    assert.equal(seenBody.channel, undefined);
    assert.deepEqual(seenBody.allowed_mentions, { parse: ['users'] });

    const impResp = await workerMod.default.fetch(
      new Request('https://relay.example.test/send', {
        method: 'POST',
        headers: { 'X-Relay-Secret': 'worker-secret-123', 'content-type': 'application/json' },
        body: JSON.stringify({ channel: 'important', content: 'monday alert' }),
      }),
      env
    );
    assert.equal(impResp.status, 200);
    assert.ok(seenUrl.includes('/200000000000000000/'));
    assert.equal(seenBody.channel, undefined);

    const missingImp = await workerMod.default.fetch(
      new Request('https://relay.example.test/send', {
        method: 'POST',
        headers: { 'X-Relay-Secret': 'worker-secret-123', 'content-type': 'application/json' },
        body: JSON.stringify({ channel: 'important', content: 'x' }),
      }),
      { DISCORD_WEBHOOK_URL: env.DISCORD_WEBHOOK_URL, RELAY_SECRET: env.RELAY_SECRET }
    );
    assert.equal(missingImp.status, 500);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 10. Worker overrides unsafe allowed_mentions from caller
  try {
    let body = null;
    globalThis.fetch = async (_url, init) => { body = JSON.parse(init.body); return new Response('{"id":"1"}', { status: 200 }); };
    await workerMod.default.fetch(
      new Request('https://relay.example.test/send', {
        method: 'POST',
        headers: { 'X-Relay-Secret': 's' },
        body: JSON.stringify({ content: '@everyone', allowed_mentions: { parse: ['everyone', 'roles'] } }),
      }),
      { RELAY_SECRET: 's', DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/1/FAKE' }
    );
    assert.deepEqual(body.allowed_mentions, { parse: ['users'] });
  } finally {
    globalThis.fetch = origFetch;
  }

  // 11. War window (Mon 01:00 - Tue <03:00) pings only players who are not ready
  const names = ['Młotki', 'Skorupki', 'Zwierzaki i jaja do połączenia', 'Kupony umiejętności', 'Klucze do wierzchowców'];
  const entry = (ts, nick, name) => [ts, ts.slice(0, 10), nick, name, 1, 2, 1];
  const warHist = [
    entry('2026-12-21 20:00:00', 'Gracz_01', 'Potwierdzenie całego stanu'),
    ...names.map(n => entry('2026-12-21 21:00:00', 'Gracz_02', n)),
    ...names.slice(0, 4).map(n => entry('2026-12-21 21:00:00', 'Gracz_03', n)),
    entry('2026-12-21 21:05:00', 'Gracz_03', 'Młotki'),
    entry('2026-12-21 00:30:00', 'Gracz_05', 'Potwierdzenie całego stanu'),
  ];
  const at = nowIso => {
    const w = createLeaderHarness({ nowIso, histRows: warHist });
    const dash = w.api.leaderWWWDashboard(w.login().token);
    return { dash, msg: dash.discordPreview.notToday };
  };
  const ping = n => '<@10000000000000000' + n + '>';

  for (const nowIso of ['2026-12-21 22:00:00', '2026-12-22 02:59:00']) {
    const { dash, msg } = at(nowIso);
    assert.equal(dash.isMondayWar, true, nowIso);
    assert.ok(!msg.content.includes(ping(1)), 'confirmed player must not be pinged');
    assert.ok(!msg.content.includes(ping(2)), 'player with 5/8 must not be pinged');
    assert.ok(!msg.content.includes(ping(3)), 'player with any entry is not pinged');
    assert.ok(msg.content.includes(ping(5)), 'entry before 01:00 does not count');
    assert.equal(dash.notReady.length, 5);
    assert.equal(dash.notReady.find(p => p.nick === 'Gracz_03').warCount, 4);
    assert.ok(msg.embeds[0].fields.find(f => f.name === '📊 Gotowość klanu').value.startsWith('**2 / 7**'));
  }
  assert.equal(at('2026-12-21 00:59:00').dash.isMondayWar, false);
  assert.equal(at('2026-12-21 01:00:00').dash.isMondayWar, true);
  assert.equal(at('2026-12-22 03:00:00').dash.isMondayWar, false);

  // Wpis dodany po otwarciu panelu: wysyłka liczy listę od nowa i nie pinguje tej osoby.
  {
    const hist = [];
    const late = createLeaderHarness({ nowIso: '2026-12-21 20:00:00', histRows: hist });
    const tok = late.login().token;
    const before = late.api.leaderWWWDashboard(tok);
    assert.ok(before.notReady.some(x => x.nick === 'Gracz_03'));
    hist.push(['2026-12-21 19:59:00', '2026-12-21', 'Gracz_03', 'Potwierdzenie całego stanu', '', '2026-12-21', '']);
    const sent = late.api.leaderWWWSendDiscord(tok, 'notToday');
    assert.equal(sent.ok, true);
    const content = late.fetchCalls.map(c => c.payload.content || '').join(' ');
    assert.ok(content.includes('<@100000000000000001>'));
    assert.ok(!content.includes('<@100000000000000003>'), 'player who just confirmed must not be pinged');
  }

  // Poniedziałkowy wzór na #najważniejsze-info.
  {
    const icon = 'https://example.test/icon.png';
    const mon = createLeaderHarness({
      nowIso: '2026-12-21 20:00:00', botAvatarUrl: icon, relayUrl: 'https://relay.example.test/send', relaySecret: 's',
      histRows: [
        ['2026-12-21 10:00:00', '2026-12-21', 'Gracz_01', 'Młotki', 100, 600, 500],
        ['2026-12-21 11:00:00', '2026-12-21', 'Gracz_02', 'Kryształy', 50, 20, -30],
        ['2026-12-19 11:00:00', '2026-12-19', 'Gracz_03', 'Młotki', 0, 999, 999],
      ],
    });
    const tok = mon.login().token;
    const preview = mon.api.leaderWWWDashboard(tok).discordPreview.notToday;
    assert.equal(mon.api.leaderWWWSendDiscord(tok, 'notToday', 'important').ok, true);
    const payload = mon.fetchCalls[0].payload;
    assert.equal(payload.channel, 'important');
    assert.equal(payload.username, 'DeathKing · DKG');
    assert.equal(payload.avatar_url, icon);
    assert.equal(payload.content, preview.content);
    assert.ok(payload.content.startsWith('🔔 **Jeszcze bez wpisu w tym oknie (4 slotów / 3 os.):**'));
    assert.ok(!payload.content.includes('<@100000000000000001>'), 'player with an entry is not pinged');
    assert.equal(payload.content.split('<@100000000000000005>').length, 2, 'shared Discord ID pinged once');
    const embed = payload.embeds[0];
    assert.ok(embed.title.endsWith('📊 Gotowość przed wtorkową wojną · Poniedziałek (21.12)'));
    assert.equal(embed.footer.text, 'DeathKing · DKG · Gotowość przed wojną');
    assert.equal(embed.footer.icon_url, icon);
    assert.ok(embed.fields[1].name.startsWith('👥 Dzisiaj uzupełnili (2 / 7 · 29%)'));
    assert.ok(embed.fields.find(f => f.name.includes('skarbcu')).value.includes('🔨 **+500** Młotków'));
    assert.ok(embed.fields.find(f => f.name.includes('skarbcu')).value.includes('💎 **-30** Kryształów'));

    const list = embed.fields.find(f => f.name === '📋 Jeszcze bez wpisu (4)');
    assert.ok(list.value.includes('`Gracz_03`') && !list.value.includes('`Gracz_01`'));
    assert.ok(!JSON.stringify(embed).includes('<@'), 'mentions only above the embed');

    // Oba kanały dostają tę samą wiadomość; w inne dni bez gotowości i skarbca.
    assert.equal(mon.api.leaderWWWSendDiscord(tok, 'notToday', 'codziennik').ok, true);
    const daily = mon.fetchCalls.at(-1).payload;
    assert.equal(daily.content, payload.content);
    assert.deepEqual(JSON.parse(JSON.stringify(daily.embeds[0].fields)), JSON.parse(JSON.stringify(embed.fields)));
    const wed = createLeaderHarness({ nowIso: '2026-12-23 20:00:00' });
    const wedMsg = wed.api.leaderWWWDashboard(wed.login().token).discordPreview.notToday;
    assert.ok(!wedMsg.embeds[0].fields.some(f => /Gotowość|skarbcu/.test(f.name)));

    // Nazwa i ikonka bota w każdym typie wiadomości.
    for (const kind of ['notToday', 'inactive3', 'inactive5', 'inactive7', 'points', 'resources', 'trends']) {
      const before = mon.fetchCalls.length;
      assert.equal(mon.api.leaderWWWSendDiscord(tok, kind).ok, true, kind);
      const sent = mon.fetchCalls.slice(before).map(c => c.payload);
      assert.ok(sent.every(p => p.username === 'DeathKing · DKG' && p.avatar_url === icon), kind);
      assert.equal(sent.at(-1).embeds[0].footer.icon_url, icon, kind);
    }
  }

  // Na PRD bez FORGE_LEADER_PINGS=on wiadomość idzie zwykłym tekstem, bez oznaczeń.
  {
    const send = (env, flag) => {
      const x = createLeaderHarness({ env, relayUrl: 'https://relay.example.test/send', relaySecret: 's' });
      if (flag) x.props.set('FORGE_LEADER_PINGS', flag);
      const tok = x.login().token;
      for (const kind of ['notToday', 'inactive3', 'inactive5', 'inactive7']) {
        assert.equal(x.api.leaderWWWSendDiscord(tok, kind, 'important').ok, true, kind);
      }
      return x.fetchCalls.map(c => JSON.stringify(c.payload));
    };
    assert.ok(send('PRD').every(p => !p.includes('<@') && p.includes('@Gracz_')));
    assert.ok(send('PRD', 'on').every(p => p.includes('<@')));
    assert.ok(send('TEST', 'off').every(p => !p.includes('<@')));
  }

  // Na PRD brak PIN-u blokuje logowanie, odczyt i wysyłkę.
  {
    const x = createLeaderHarness({ env: 'PRD', initialPin: null, relayUrl: 'https://relay.example.test/send', relaySecret: 's' });
    assert.ok(x.api.leaderWWWLoguj('').error);
    assert.throws(() => x.api.leaderWWWDashboard(''), /FORGE_LEADER_PIN/);
    assert.throws(() => x.api.leaderWWWSendDiscord('', 'notToday'), /FORGE_LEADER_PIN/);
    assert.equal(x.fetchCalls.length, 0);
  }

  // 12. Chunk splitting for long messages
  const chunks = h.api.leaderWWWSplitChunks_(Array.from({ length: 120 }, (_, i) => `Wiersz testowy numer ${i}`).join('\n'), 200);
  assert.ok(chunks.length > 5);
  assert.ok(chunks.every(c => c.length <= 200));
}
