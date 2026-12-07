import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const sourceGs = fs.readFileSync('tmp/forge-web-source.gs', 'utf8');
const prdGs = fs.readFileSync('outputs/forge-www/ForgeWWW.gs', 'utf8');
const PRD_ID = 'TWOJE_ID_ARKUSZA';

function createPrdHarness({ initialPin = '482915' } = {}) {
  const props = new Map();
  if (initialPin !== null) props.set('FORGE_WWW_PIN', initialPin);
  const cacheMap = new Map();
  let lockCalled = 0;
  let sheetWrites = 0;
  let errLogs = 0;

  const config = vm.runInNewContext(sourceGs + '\nPARAMETRY');
  const headers = Array(29).fill('');
  headers[0] = 'Nick';
  config.pola.forEach(p => { headers[p.kolumna - 1] = p.naglowek; });
  const row = Array(31).fill('');
  row[0] = 'B4LON';
  row[2] = 31000;
  row[30] = new Date('2026-12-07T00:00:00Z');
  const allRows = [row, ...Array.from({ length: 49 }, () => Array(31).fill(''))];

  const base = {
    getMaxColumns: () => 31,
    getMaxRows: () => 1000,
    getSheetId: () => 648146192,
    getRange: (r, c, h, w) => ({
      getValues: () => (r === 2 ? [headers] : h === 50 && w === 31 ? allRows.map(x => x.slice()) : h === 50 ? allRows.map(x => [x[0]]) : [row.slice()]),
      getFormulas: () => [Array(31).fill('')],
    }),
  };
  const panelVals = [
    [50, '', '', 'Potwierdzono w tygodniu: 30/50'],
    ['', '', '', ''],
    ['', '', '', ''],
    [574543, 3072694, '', ''],
    [832400, 5859844, '', ''],
    [311800, 36344160, '', ''],
    [526, '', '', ''],
    [120262, '', '', ''],
    [12089, 27200250, '', ''],
    [42050, 51680, '', ''],
    [4815, '', '', ''],
  ];
  const panelSheet = {
    getRange: range => {
      assert.equal(range, 'D5:G15');
      return { getValues: () => panelVals };
    },
  };
  const hist = id => ({ getSheetId: () => id, getLastRow: () => 1 });
  const sheet = {
    getId: () => PRD_ID,
    getSpreadsheetTimeZone: () => 'Europe/Warsaw',
    getSheetById: id => (id === 648146192 ? base : hist(id)),
    getSheetByName: n => (n === 'Panel lidera' ? panelSheet : hist(n === 'Historia parametrów' ? 800106 : 800107)),
  };

  const ctx = vm.createContext({
    console,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => props.get(k) ?? null,
        setProperty: (k, v) => props.set(k, String(v)),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => cacheMap.get(k) ?? null,
        put: (k, v) => cacheMap.set(k, String(v)),
        remove: k => cacheMap.delete(k),
      }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => null,
      openById: id => {
        assert.equal(id, PRD_ID);
        return sheet;
      },
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          lockCalled++;
          return true;
        },
        releaseLock() {},
      }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (_alg, str) => crypto.createHash('sha256').update(str, 'utf8').digest(),
      base64EncodeWebSafe: buf => Buffer.from(buf).toString('base64url'),
      formatDate: (d, _tz, fmt) => {
        if (fmt === 'yyyy-MM-dd') return d.toISOString().slice(0, 10);
        if (fmt === 'yyyy-MM-dd HH:mm') return '2026-12-07 18:52';
        return '2026-12-07 18:52:00';
      },
      getUuid: () => 'salt-uuid-1234',
    },
    Sheets: {
      Spreadsheets: {
        batchUpdate: (b, id) => {
          assert.equal(id, PRD_ID);
          for (const req of b.requests) {
            if (req.updateCells) {
              sheetWrites++;
              row[req.updateCells.start.columnIndex] = req.updateCells.rows[0].values[0].userEnteredValue.numberValue;
            }
            if (req.appendCells && req.appendCells.sheetId === 800107) {
              errLogs++;
            }
          }
        },
      },
    },
  });

  vm.runInContext(sourceGs + '\n' + prdGs, ctx);
  return { ctx, props, cacheMap, row, getLockCalled: () => lockCalled, getSheetWrites: () => sheetWrites, getErrLogs: () => errLogs };
}

// 1. With FORGE_WWW_PIN='482915'
{
  const h = createPrdHarness({ initialPin: '482915' });
  const { ctx, props, cacheMap } = h;

  // Unauthenticated or wrong-token calls blocked BEFORE LockService or sheet writes
  for (const badToken of [undefined, '', 'wrong-token']) {
    assert.throws(() => ctx.forgeWWWStart(badToken), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWStan('B4LON', badToken), /Wymagany aktualny PIN klanu/);
    assert.throws(() => ctx.forgeWWWKlan(badToken), /Wymagany aktualny PIN klanu/);
    const zRes = ctx.forgeWWWZapis({ nick: 'B4LON', section: 'resources', fields: { 3: '1' }, baseline: { 3: 31000 }, token: badToken });
    assert.equal(zRes.authRequired, true);
    assert.match(zRes.error, /Wymagany aktualny PIN klanu/);
  }
  assert.equal(h.getLockCalled(), 0);
  assert.equal(h.getSheetWrites(), 0);
  assert.equal(h.getErrLogs(), 0);

  // Wrong PIN x10 -> rate limit
  for (let i = 0; i < 10; i++) {
    const r = ctx.forgeWWWLoguj('0000');
    assert.equal(r.error, 'Nieprawidłowy PIN klanu.');
  }
  const rateLimited = ctx.forgeWWWLoguj('482915');
  assert.match(rateLimited.error, /Zbyt wiele błędnych prób PIN/);

  // Clear cache -> valid PIN returns SHA-256 token not containing PIN
  cacheMap.clear();
  const loginOk = ctx.forgeWWWLoguj('482915');
  assert.equal(loginOk.ok, true);
  assert.ok(loginOk.token && loginOk.token.length >= 32);
  assert.ok(!loginOk.token.includes('482915'));

  // All 4 endpoints succeed with valid token
  assert.deepEqual(ctx.forgeWWWStart(loginOk.token), ['B4LON']);
  assert.equal(ctx.forgeWWWStan('B4LON', loginOk.token).current[3], 31000);
  const klanRes = ctx.forgeWWWKlan(loginOk.token);
  assert.equal(klanRes.players.length, 1);
  assert.equal(klanRes.leaderSummary.confirmedWeekText, 'Potwierdzono w tygodniu: 30/50');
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

  // Rotating FORGE_WWW_PIN immediately invalidates old token across all 4 endpoints
  props.set('FORGE_WWW_PIN', '999111');
  assert.throws(() => ctx.forgeWWWStart(loginOk.token), /Wymagany aktualny PIN klanu/);
  assert.throws(() => ctx.forgeWWWStan('B4LON', loginOk.token), /Wymagany aktualny PIN klanu/);
  assert.throws(() => ctx.forgeWWWKlan(loginOk.token), /Wymagany aktualny PIN klanu/);
  assert.equal(
    ctx.forgeWWWZapis({ nick: 'B4LON', section: 'resources', fields: { 3: '1' }, baseline: { 3: 31005 }, token: loginOk.token }).authRequired,
    true,
  );
}

// 2. Empty PIN disables gate
{
  const { ctx } = createPrdHarness({ initialPin: '' });
  assert.deepEqual(ctx.forgeWWWStart(''), ['B4LON']);
  assert.equal(ctx.forgeWWWKlan('').players.length, 1);
}

// 3. Embedded HTML/JS & security hygiene checks
{
  assert.ok(!prdGs.includes('482915'), 'Temporary PIN must NEVER be hardcoded in ForgeWWW-prd.gs');
  assert.equal((prdGs.match(/function doGet\(/g) || []).length, 1);
  const ctx = vm.createContext({});
  vm.runInContext(prdGs, ctx);
  const html = ctx.forgeWWWHtml_();
  assert.ok(!html.includes('Kopia testowa'), 'HTML must not contain Kopia testowa');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m);
  new vm.Script(m[1]);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]);
  const refs = [...m[1].matchAll(/\$\('([^']+)'\)/g)].map(x => x[1]);
  assert.deepEqual(refs.filter(id => !ids.includes(id)), []);
}

console.log('PRD PIN & REGRESSION TEST SUITE PASSED.');

