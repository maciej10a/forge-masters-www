import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const sourceGs = fs.readFileSync('tmp/forge-web-source.gs', 'utf8');
const prdGs = fs.readFileSync('outputs/forge-www/ForgeWWW.gs', 'utf8');
const htmlSrc = fs.readFileSync('outputs/forge-www/DeathKing.html', 'utf8');
const SHEET_ID = 'TWOJE_ID_ARKUSZA';

function createServerFixture({
  badHeader = false,
  maxCols = 31,
  maxRows = 52,
  throwListRead = false,
  throwOpen = false,
  throwPanelOnce = false,
  pin = null,
  initialHammers = 29000,
} = {}) {
  const cfg = vm.runInNewContext(sourceGs + '\nPARAMETRY');
  const headers = Array(31).fill('');
  headers[0] = badHeader ? 'BAD_HEADER' : 'Nick';
  cfg.pola.forEach(p => { headers[p.kolumna - 1] = p.naglowek; });

  const row = Array(31).fill('');
  row[0] = 'TEST01';
  row[1] = 35; row[2] = initialHammers; row[3] = 10;
  row[5] = 70; row[6] = 14000; row[7] = 15; row[8] = 300;
  row[11] = 50; row[12] = 45000; row[13] = 12;
  row[16] = 36; row[17] = 12000; row[18] = 10; row[19] = 10; row[20] = 100;
  row[23] = 1000; row[24] = 50;
  row[26] = 20; row[27] = 20; row[28] = 20;
  row[30] = new Date('2026-12-19T00:00:00Z');

  const rows = [row, ...Array.from({ length: 49 }, (_, i) => {
    const r = Array(31).fill('');
    r[0] = `TEST${String(i + 2).padStart(2, '0')}`;
    r[2] = 10000;
    return r;
  })];

  const histRows = [
    ['2026-12-18 09:00:00', '2026-12-18', 'TEST01', 'Młotki', 25000, 27000, 2000, 's1', 'WWW'],
    ['2026-12-19 09:00:00', '2026-12-19', 'TEST01', 'Młotki', 27000, 29000, 2000, 's2', 'WWW'],
    ['2026-12-20 08:00:00', '2026-12-20', 'TEST01', 'Skorupki', 13500, 14000, 500, 's2b', 'WWW'],
    ['2026-12-19 09:00:00', '2026-12-19', 'TEST01', 'Potwierdzenie całego stanu', '', '2026-12-19', '', 's2', 'WWW'],
  ];

  const rangeCalls = [];
  let histReads = 0;
  let panelCalls = 0;

  const baza = {
    getMaxColumns: () => maxCols,
    getMaxRows: () => maxRows,
    getSheetId: () => 648146192,
    getRange: (r, c, h, w) => {
      rangeCalls.push({ r, c, h, w });
      if (throwListRead) throw new Error('Simulated list read failure');
      return {
        getValues: () => {
          if (r === 2 && h === 51 && w === 31) return [headers.slice(), ...rows.map(x => x.slice())];
          if (r === 2 && h === 1) return [headers.slice(0, w)];
          if (r === 3 && h === 50 && w === 1) return rows.map(x => [x[0]]);
          if (r >= 3 && h === 1) return [rows[r - 3].slice(0, w)];
          throw new Error(`Unexpected range ${r},${c},${h},${w}`);
        },
        getFormulas: () => [Array(w).fill('')],
      };
    },
  };

  const hist = {
    getSheetId: () => 800101,
    getLastRow: () => 1 + histRows.length,
    getRange: (r, c, h, w) => {
      histReads++;
      return { getValues: () => histRows.slice(r - 2, r - 2 + h).map(x => x.slice(c - 1, c - 1 + w)) };
    },
  };

  const panel = {
    getRange: range => {
      panelCalls++;
      if (throwPanelOnce && panelCalls === 1) throw new Error('Simulated Panel lidera failure');
      if (range === 'G5') return { getValue: () => 'Potwierdzono w tygodniu: 10/50' };
      if (range === 'J60:J109') return { getValues: () => Array.from({ length: 50 }, (_, i) => [i === 0]) };
      if (range === 'J8:U57') return { getValues: () => Array.from({ length: 50 }, (_, i) => i === 0 ? [row[2] * 10, 1000, 1000, 1000, 1000, 1, 1, 1, 1, 1, row[2] * 10 + 4000, 1] : ['', '', '', '', '', '', '', '', '', '', '', '']) };
      if (range === 'D5:G15') return { getValues: () => [[50, '', '', 'Potwierdzono w tygodniu: 10/50'], ['', '', '', ''], ['', '', '', ''], [1000, 500000, 0.2, ''], [1000, 500000, 0.2, ''], [1000, 500000, 0.2, ''], [10, '', '', ''], [1000, '', '', ''], [100, 500000, 0.2, ''], [100, 10000, 0.2, ''], [5, '', '', '']] };
      throw new Error('Unexpected panel range: ' + range);
    },
  };

  const errSheet = { getSheetId: () => 800107 };
  const ss = {
    getId: () => SHEET_ID,
    getSpreadsheetTimeZone: () => 'Europe/Warsaw',
    getSheetById: id => (id === 648146192 ? baza : id === 800101 ? hist : errSheet),
    getSheetByName: n => (n === 'Panel lidera' ? panel : n === 'Błędne aktualizacje' ? errSheet : null),
  };

  const props = new Map();
  if (pin !== null) props.set('FORGE_WWW_PIN', pin);
  const fixedDate = new Date('2026-12-20T12:00:00Z');
  const FakeDate = class extends Date {
    constructor(...args) {
      if (args.length === 0) super(fixedDate.getTime());
      else super(...args);
    }
    static now() { return fixedDate.getTime(); }
  };

  const ctx = vm.createContext({
    console,
    Date: FakeDate,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, String(v)) }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => { if (throwOpen) throw new Error('Simulated sheet open failure'); return ss; },
      openById: () => { if (throwOpen) throw new Error('Simulated sheet open failure'); return ss; },
      flush() {},
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (_a, s) => crypto.createHash('sha256').update(s, 'utf8').digest(),
      base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
      formatDate: (d, _tz, fmt) => {
        const iso = d.toISOString();
        if (fmt === 'yyyy-MM-dd') return iso.slice(0, 10);
        if (fmt === 'yyyy-MM-dd HH:mm') return iso.slice(0, 16).replace('T', ' ');
        return '2026-12-20 12:00:00';
      },
      getUuid: () => 'fixture-uuid',
    },
    Sheets: {
      Spreadsheets: {
        batchUpdate: b => {
          for (const req of b.requests) {
            if (req.updateCells && req.updateCells.start.sheetId === 648146192) {
              const u = req.updateCells.rows[0].values[0].userEnteredValue;
              const colIdx = req.updateCells.start.columnIndex;
              row[colIdx] = u.numberValue !== undefined ? u.numberValue : (u.stringValue ?? '');
            }
            if (req.appendCells && req.appendCells.sheetId === 800101) {
              for (const rowObj of req.appendCells.rows) {
                histRows.push(rowObj.values.map(c => c.userEnteredValue?.numberValue ?? c.userEnteredValue?.stringValue ?? c.userEnteredValue?.boolValue ?? ''));
              }
            }
          }
        },
      },
    },
  });
  vm.runInContext(sourceGs + '\n' + prdGs, ctx);
  return { ctx, rangeCalls, getHistReads: () => histReads };
}

function createClientFixture({ token = 'tok-1', savedNick = 'TEST_A' } = {}) {
  const script = htmlSrc.replace(/\r\n/g, '\n').match(/<script>([\s\S]*?)<\/script>/)[1];
  const ids = [...htmlSrc.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]);
  const makeEl = (tag = 'div', id = '') => {
    const classSet = new Set();
    const attrs = new Map();
    let _text = '';
    const el = {
      tagName: tag.toUpperCase(), id,
      hidden: ['confirm-modal', 'news-modal', 'effect-modal', 'pin-gate', 'clan-view', 'rankings-view', 'me-view'].includes(id),
      disabled: false, checked: false, value: '', type: '', dataset: {},
      options: (id === 'nick' || id === 'me-nick') ? [{ text: '—', value: '' }] : [],
      children: [],
      style: { setProperty() {}, getPropertyValue: () => '' },
      classList: {
        add: (...n) => n.forEach(x => classSet.add(x)),
        remove: (...n) => n.forEach(x => classSet.delete(x)),
        toggle: (n, f) => (f === undefined ? (classSet.has(n) ? (classSet.delete(n), false) : (classSet.add(n), true)) : (f ? classSet.add(n) : classSet.delete(n), Boolean(f))),
        contains: n => classSet.has(n),
      },
      get childElementCount() { return el.children.length; },
      get textContent() { return _text; },
      set textContent(v) { el.children.length = 0; _text = v == null ? '' : String(v); },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.has(k) ? attrs.get(k) : null,
      removeAttribute: k => attrs.delete(k),
      append: (...nodes) => { for (const n of nodes) el.children.push(n); },
      replaceChildren: (...nodes) => { el.children.length = 0; el.append(...nodes); },
      add: opt => el.options.push(opt),
      querySelectorAll: () => [],
      addEventListener() {}, focus() {}, select() {},
      onclick: null, onchange: null, onsubmit: null,
    };
    Object.defineProperty(el, 'length', { get: () => el.options.length, set: n => { el.options.length = n; } });
    return el;
  };
  const elements = new Map(ids.map(id => [id, makeEl('div', id)]));
  const storage = new Map();
  if (token) storage.set('forge-dkg-token', token);
  if (savedNick) storage.set('forge-dkg-nick', savedNick);
  const calls = { forgeWWWLoguj: [], forgeWWWStart: [], forgeWWWStan: [], forgeWWWPuls: [], forgeWWWKomunikat: [], forgeWWWZapis: [], forgeWWWKlan: [], forgeWWWTrendy: [], forgeWWWJa: [] };
  const makeRunner = (ok, fail) => {
    const r = { withSuccessHandler: fn => makeRunner(fn, fail), withFailureHandler: fn => makeRunner(ok, fn) };
    for (const k of Object.keys(calls)) {
      r[k] = (...args) => new Promise((res, rej) => calls[k].push({ args, resolve: res, reject: rej })).then(ok, fail);
    }
    return r;
  };
  const sandbox = {
    console, Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Error, RegExp, Promise,
    Option: function(t, v) { this.text = t; this.value = v; },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    document: {
      body: makeEl('body', 'body'),
      getElementById: id => elements.get(id) || null,
      createElement: tag => makeEl(tag),
      createElementNS: (_ns, tag) => makeEl(tag),
      createTextNode: t => ({ nodeType: 3, textContent: String(t) }),
      addEventListener() {},
    },
    google: { script: { run: makeRunner(() => {}, () => {}) } },
    setTimeout: () => 1,
    clearTimeout() {},
  };
  sandbox.window = sandbox;
  vm.runInNewContext(script, sandbox);
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  return { calls, storage, flush, sandbox, $: id => elements.get(id) };
}

const clone = x => JSON.parse(JSON.stringify(x));

export async function run() {
  // Feedback: an immediate busy button, no generic clan report, and no success on rejection.
  {
    const sf = createServerFixture();
    const wk = (flag, text) => ({ confirmedWeek: flag, confirmedWeekText: text });
    const contribution = (confirmed, before, after) => clone(sf.ctx.forgeWWWWkladWGotowosc_(confirmed, before, after));
    assert.deepEqual(contribution(true, wk(false,'48/50'), wk(true,'49/50')), {confirmedCount:49, confirmedTotal:50});
    for (const [confirmed,before,after] of [[false,wk(false,'48/50'),wk(true,'49/50')],[true,wk(false,'49/50'),wk(true,'49/50')],[true,wk(true,'48/50'),wk(true,'49/50')],[true,wk(false,'48/49'),wk(true,'49/50')],[true,null,wk(true,'49/50')],[true,wk(false,'48/50'),wk(true,'50/50')]]) assert.equal(contribution(confirmed,before,after),null);
    const fixture = createClientFixture();
    const base = {current:{3:400},confirmedAt:'2026-12-19'};
    fixture.calls.forgeWWWStart[0].resolve({nicks:['TEST_A'],state:base});
    await fixture.flush();
    const save = () => vm.runInNewContext('executeSave({3:"450"}, false)', fixture.sandbox);
    vm.runInNewContext("drafts.resources[3] = '450'", fixture.sandbox);
    const failed = save();
    assert.match(fixture.$('submit').textContent, /Zapisuję/);
    assert.equal(fixture.$('submit').disabled,true);
    fixture.calls.forgeWWWZapis.at(-1).resolve({error:'Błąd zapisu'});
    await failed;
    assert.equal(fixture.$('result').dataset.kind,'error');
    assert.equal(fixture.$('effect-modal').hidden,true);
    assert.equal(vm.runInNewContext('drafts.resources[3]',fixture.sandbox),'450');
    const run = async effect => {
      const promise = save();
      fixture.calls.forgeWWWZapis.at(-1).resolve({...base, message:'Zapisano.',resourceFeedback:'Dzięki! Zapisano zmienione pola.', effect});
      await promise;
      assert.match(fixture.$('result').textContent,/Dzięki/);
      const visible = fixture.$('effect-modal').hidden === false;
      const label = el => [el.textContent,...el.children.flatMap(label)];
      const content = label(fixture.$('effect-list')).join(' ');
      fixture.$('effect-close').onclick();
      return {visible,content};
    };
    assert.equal((await run({streakDays:6,monthDayOf:20,pointsDelta:0,clanGoal:{confirmedCount:49}})).visible,false);
    const award = await run({isNewStreakRecord:true,streakDays:7,newBadges:[{title:'Seria dzienna',kind:'upgraded'}]});
    assert.equal(award.visible,true); assert.match(award.content,/7 dni.*NOWY REKORD/); assert.match(award.content,/Seria dzienna/);
    const clan = await run({clanContribution:{confirmedCount:49,confirmedTotal:50}});
    assert.equal(clan.visible,true); assert.match(clan.content,/49\/50/); assert.doesNotMatch(clan.content,/brakuje|w tym tygodniu/);
  }

  // Post-save continuity: trusted fields appear immediately, summaries stay server-owned.
  {
    const c = createClientFixture();
    const run = script => vm.runInNewContext(script, c.sandbox);
    const count = key => c.calls[key].length;
    const base = {current:{3:400},confirmedAt:'2026-12-19'};
    c.calls.forgeWWWStart[0].resolve({nicks:['TEST_A','TEST_B'],state:base});
    await c.flush();
    run(`clanData = {players:[{nick:'TEST_A',values:{3:400,7:500},confirmedAt:'2026-12-19'},{nick:'TEST_B',values:{3:900}}],leaderSummary:{totalPoints:7},updatedAt:'PREV'};
      meData = {nick:'TEST_A',current:{3:400},confirmedAt:'2026-12-19',ranking:{overallRank:5}};
      trendsData = {updatedAt:'PREV',weekly:[]}; clanDirty = trendsDirty = meDirty = false;`);
    const save = run('executeSave({3:"450"}, false)');
    c.calls.forgeWWWZapis.at(-1).resolve({current:{3:450},confirmedAt:'2026-12-20',changed:true,message:'Zapisano.'});
    await save;
    assert.equal(run('clanData.players[0].values[3]'),450);
    assert.equal(run('clanData.players[0].values[7]'),500);
    assert.equal(run('clanData.players[1].values[3]'),900);
    assert.equal(run('clanData.leaderSummary.totalPoints'),7);
    assert.equal(run('meData.current[3]'),450);
    assert.equal(run('meData.ranking.overallRank'),5);
    assert.deepEqual(['forgeWWWKlan','forgeWWWTrendy','forgeWWWJa'].map(count),[0,0,0]);

    c.$('clan').onclick();
    assert.equal(count('forgeWWWKlan'),1);
    assert.equal(c.$('clan-content').hidden,false);
    assert.match(c.$('clan-updated').textContent,/do odświeżenia/);
    c.$('rankings').onclick();
    assert.equal(count('forgeWWWKlan'),1);
    assert.equal(c.$('rankings-content').hidden,false);
    c.calls.forgeWWWKlan.at(-1).resolve({players:[],leaderSummary:{totalPoints:8},updatedAt:'NEW'});
    await c.flush();
    assert.equal(run('clanData.leaderSummary.totalPoints'),8);
    assert.doesNotMatch(c.$('rankings-updated').textContent,/poprzednie/);

    c.$('clan').onclick();
    c.$('clan-sub-trends').onclick();
    assert.equal(count('forgeWWWTrendy'),1);
    assert.equal(c.$('trends-content').hidden,false);
    assert.equal(c.$('trends-loading').hidden,true);
    assert.match(c.$('clan-updated').textContent,/poprzednie.*odświeżam/);
    c.$('resources').onclick();
    const saveAgain = run('executeSave({3:"451"}, false)');
    c.calls.forgeWWWZapis.at(-1).resolve({current:{3:451},confirmedAt:'2026-12-20',changed:true,message:'Zapisano.'});
    await saveAgain;
    assert.equal(count('forgeWWWTrendy'),1);
    c.$('clan').onclick();
    assert.equal(count('forgeWWWTrendy'),2);
    c.calls.forgeWWWTrendy[0].resolve({updatedAt:'STALE',weekly:[]});
    await c.flush();
    assert.equal(run('trendsData.updatedAt'),'PREV');
    c.calls.forgeWWWTrendy[1].resolve({updatedAt:'FRESH',weekly:[]});
    await c.flush();
    assert.equal(run('trendsData.updatedAt'),'FRESH');

    c.$('resources').onclick();
    const pulseCount = count('forgeWWWPuls');
    const noop = run('executeSave({3:"451"}, false)');
    c.calls.forgeWWWZapis.at(-1).resolve({current:{3:451},confirmedAt:'2026-12-20',changed:false,message:'Bez zmian.'});
    await noop;
    assert.equal(run('trendsDirty'),false);
    assert.equal(count('forgeWWWPuls'),pulseCount);

    const whileLeaving = run('executeSave({3:"452"}, false)');
    run("tab='clan'; clanSubTab='trends';");
    c.calls.forgeWWWZapis.at(-1).resolve({current:{3:452},confirmedAt:'2026-12-20',changed:true,message:'Zapisano.'});
    await whileLeaving;
    assert.equal(count('forgeWWWTrendy'),3);
    c.calls.forgeWWWTrendy.at(-1).reject(new Error('Test odczytu'));
    await c.flush();
    assert.equal(c.$('trends-content').hidden,false);
    assert.equal(c.$('trends-error').hidden,false);
    assert.match(c.$('clan-updated').textContent,/poprzednie/);

    c.$('resources').onclick();
    const duringLogout = run('executeSave({3:"453"}, false)');
    run('lockApp()');
    c.calls.forgeWWWZapis.at(-1).resolve({current:{3:453},confirmedAt:'2026-12-20',changed:true,message:'Zapisano.'});
    await duringLogout;
    assert.equal(run('state'),null);
    assert.equal(run('clanData'),null);
  }

  // Distinguish resource changes, activity-only writes and explicit confirmation.
  {
    for (const [amount, confirm, valuesChanged] of [['45000',false,false],['45001',false,true],['45000',true,false]]) {
      const sf = createServerFixture({initialHammers:45000});
      const baseline = clone(sf.ctx.forgeWWWStan('TEST01','').current);
      const result = clone(sf.ctx.forgeWWWZapis({nick:'TEST01',section:'resources',fields:{3:amount},baseline,confirm,token:''}));
      assert.equal(result.error,undefined);
      assert.equal(result.current[3],Number(amount));
      assert.equal(result.valuesChanged,valuesChanged);
      assert.equal(result.historyRecorded,true);
      assert.equal(result.effect.pointsDelta,valuesChanged ? 10 : 0);
      assert.equal(result.changed,true);
      if (confirm) assert.match(result.resourceFeedback,/potwierdzony/);
      else if (valuesChanged) assert.match(result.resourceFeedback,/zmienione pola/);
      else assert.match(result.resourceFeedback,/Odnotowano wpis\. Wartości bez zmian/);
    }
  }

  // P1: Optional state failure in forgeWWWStart falls back to state:null, while real errors still throw
  {
    const badHdr = createServerFixture({ badHeader: true });
    const res = clone(badHdr.ctx.forgeWWWStart('', 'TEST01'));
    assert.equal(res.nicks.length, 50);
    assert.equal(res.state, null);
    assert.throws(() => badHdr.ctx.forgeWWWStan('TEST01', ''), /Sprawdź układ zakładki Zasoby graczy/);

    const trunc = createServerFixture({ maxCols: 10 });
    const tRes = clone(trunc.ctx.forgeWWWStart('', 'TEST01'));
    assert.equal(tRes.nicks.length, 50);
    assert.equal(tRes.state, null);
    assert.deepEqual(trunc.rangeCalls[0], { r: 3, c: 1, h: 50, w: 1 });

    const ok = createServerFixture();
    const oRes = clone(ok.ctx.forgeWWWStart('', 'TEST01'));
    assert.equal(ok.rangeCalls.length, 1);
    assert.deepEqual(oRes.state, clone(ok.ctx.forgeWWWStan('TEST01', '')));

    assert.throws(() => createServerFixture({ throwListRead: true }).ctx.forgeWWWStart('', 'TEST01'), /Simulated list read failure/);
    assert.throws(() => createServerFixture({ throwOpen: true }).ctx.forgeWWWStart('', 'TEST01'), /Simulated sheet open failure/);
    assert.throws(() => createServerFixture({ pin: '999999' }).ctx.forgeWWWStart('bad-tok', 'TEST01'), /Wymagany aktualny PIN klanu/);
  }

  // False-badge/record fix + single history scan (1 read) on save
  {
    const hFail = createServerFixture({ initialHammers: 45000, throwPanelOnce: true });
    const base = clone(hFail.ctx.forgeWWWStan('TEST01', '').current);
    const saved = clone(hFail.ctx.forgeWWWZapis({ nick: 'TEST01', section: 'resources', fields: { 3: '46000' }, baseline: base, confirm: false, token: '' }));
    assert.equal(saved.current[3], 46000);
    assert.deepEqual(saved.effect.newBadges, []);
    assert.equal(saved.effect.isNewStreakRecord, false);
    assert.equal(hFail.getHistReads(), 1);

    const hReal = createServerFixture({ initialHammers: 29000 });
    const base2 = clone(hReal.ctx.forgeWWWStan('TEST01', '').current);
    const saved2 = clone(hReal.ctx.forgeWWWZapis({ nick: 'TEST01', section: 'resources', fields: { 3: '31000' }, baseline: base2, confirm: false, token: '' }));
    assert.ok(saved2.effect.newBadges.some(b => b.id === 'vault_hammers'));
    assert.equal(hReal.getHistReads(), 1);
  }

  // P0: Two-tab nick preference race (bootstrap + post-PIN) & stable single-RPC path
  const STATE_A = { current: { 3: 11111 }, confirmedAt: '2026-12-19' };
  const STATE_B = { current: { 3: 99999 }, confirmedAt: '2026-12-20' };

  // Stable A
  {
    const c = createClientFixture({ savedNick: 'TEST_A' });
    c.calls.forgeWWWStart[0].resolve({ nicks: ['TEST_A', 'TEST_B'], state: STATE_A });
    await c.flush();
    assert.equal(c.$('nick').value, 'TEST_A');
    assert.equal(c.calls.forgeWWWStan.length, 0);
    assert.equal(c.$('submit').disabled, false);
  }

  // Race A -> B during bootstrap()
  {
    const c = createClientFixture({ savedNick: 'TEST_A' });
    c.storage.set('forge-dkg-nick', 'TEST_B');
    c.calls.forgeWWWStart[0].resolve({ nicks: ['TEST_A', 'TEST_B'], state: STATE_A });
    await c.flush();
    assert.equal(c.$('nick').value, 'TEST_B');
    assert.equal(c.$('submit').disabled, true);
    assert.equal(c.calls.forgeWWWStan.length, 1);
    assert.deepEqual(c.calls.forgeWWWStan[0].args, ['TEST_B', 'tok-1']);
  }

  // Race A -> B during post-PIN start
  {
    const c = createClientFixture({ token: '', savedNick: 'TEST_A' });
    c.calls.forgeWWWStart[0].reject(new Error('Wymagany aktualny PIN klanu.'));
    await c.flush();
    c.$('pin-input').value = '999999';
    c.$('pin-form').onsubmit({ preventDefault() {} });
    c.calls.forgeWWWLoguj[0].resolve({ ok: true, token: 'tok-2' });
    await c.flush();
    c.storage.set('forge-dkg-nick', 'TEST_B');
    c.calls.forgeWWWStart[1].resolve({ nicks: ['TEST_A', 'TEST_B'], state: STATE_A });
    await c.flush();
    assert.equal(c.$('nick').value, 'TEST_B');
    assert.equal(c.$('submit').disabled, true);
    assert.deepEqual(c.calls.forgeWWWStan[0].args, ['TEST_B', 'tok-2']);
    c.calls.forgeWWWStan[0].resolve(STATE_B);
    await c.flush();
    assert.equal(c.$('submit').disabled, false);
  }

  // Cleared preference A -> ""
  {
    const c = createClientFixture({ savedNick: 'TEST_A' });
    c.storage.delete('forge-dkg-nick');
    c.calls.forgeWWWStart[0].resolve({ nicks: ['TEST_A', 'TEST_B'], state: STATE_A });
    await c.flush();
    assert.equal(c.$('nick').value, '');
    assert.equal(c.$('submit').disabled, true);
    assert.equal(c.calls.forgeWWWStan.length, 0);
  }

  // Legacy array fallback & invalid state fallback
  {
    const c1 = createClientFixture({ savedNick: 'TEST_A' });
    c1.calls.forgeWWWStart[0].resolve(['TEST_A', 'TEST_B']);
    await c1.flush();
    assert.equal(c1.calls.forgeWWWStan.length, 1);

    const c2 = createClientFixture({ savedNick: 'TEST_A' });
    c2.calls.forgeWWWStart[0].resolve({ nicks: ['TEST_A', 'TEST_B'], state: { confirmedAt: '2026-12-19' } });
    await c2.flush();
    assert.equal(c2.$('submit').disabled, true);
    assert.equal(c2.calls.forgeWWWStan.length, 1);
  }
}
