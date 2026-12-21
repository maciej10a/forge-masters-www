import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

export const PRD_ID = 'TWOJE_ID_ARKUSZA';
export const sourceGs = fs.readFileSync('tmp/forge-web-source.gs', 'utf8');
export const prdGs = fs.readFileSync('outputs/forge-www/ForgeWWW.gs', 'utf8');

export function createPrdHarness({
  initialPin = '482915',
  newsText = '',
  hasConfigSheet = true,
  extraNicks = [],
  hofRows = null,
  nowIso = '2026-12-07 18:52:00',
} = {}) {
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
  row[1] = 35;
  row[2] = 31000;
  row[5] = 70;
  row[11] = 50;
  row[16] = 36;
  row[26] = 10;
  row[27] = 15;
  row[28] = 12.5;
  row[30] = new Date('2026-12-07T00:00:00Z');
  const extraRows = extraNicks.map(n => {
    const er = row.slice();
    er[0] = n;
    return er;
  });
  const allRows = [row, ...extraRows, ...Array.from({ length: 49 - extraRows.length }, () => Array(31).fill(''))];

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
    [574543, 3072694, 0.21, ''],
    [832400, 5859844, 0.71, ''],
    [311800, 36344160, 0.42, ''],
    [526, '', '', ''],
    [120262, '', '', ''],
    [12089, 27200250, 0.24, ''],
    [42050, 51680, 0.36, ''],
    [4815, '', '', ''],
  ];
  const totalTop5Vals = [
    [1, 'ManiaQ', 0.161, 24490568],
    [2, 'Mariusz2347', 0.126, 19052890],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
  ];
  const catTop5Vals = [
    ['Kuźnia', 'Julia1005', 1, 473736],
    ['', 'SpryMason11991', 2, 242075],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['Umiejętności', 'ManiaQ', 1, 21820641],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['Wierzchowce', 'Mariusz2347', 1, 17083440],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['Zwierzaki', 'Romeo1005', 1, 3375000],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['Darowizny', 'p0nczek', 1, 8270],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
  ];
  const busyTop5Vals = [
    ['🥇  1', 'betonowybeton', 7],
    ['🥈  2', 'Kuszerosky', 5],
    ['', '', ''],
    ['', '', ''],
    ['', '', ''],
  ];
  const plWeekFlags = Array.from({ length: 50 }, (_, i) => [i === 0]);
  const plRowsFull = Array.from({ length: 50 }, (_, i) =>
    i === 0
      ? [172308, 178453, 851040, 675000, 1720, 15, 36, 18, 34, 21, 1878521, 2]
      : i === 1
        ? [300000, 500000, 900000, 800000, 5000, 1, 1, 1, 1, 1, 2505000, 1]
        : ['', '', '', '', '', '', '', '', '', '', '', ''],
  );
  const panelSheet = {
    getRange: range => {
      if (range === 'D5:G15') return { getValues: () => panelVals };
      if (range === 'B70:E74') return { getValues: () => totalTop5Vals };
      if (range === 'B29:E53') return { getValues: () => catTop5Vals };
      if (range === 'G21:I25') return { getValues: () => busyTop5Vals };
      if (range === 'G5') return { getValue: () => 'Potwierdzono w tygodniu: 30/50' };
      if (range === 'J60:J109') return { getValues: () => plWeekFlags };
      if (range === 'J8:U57') return { getValues: () => plRowsFull };
      throw new Error('Unexpected Panel lidera range: ' + range);
    },
  };
  const trendyVals = [
    ['07.12 · 35 os.', 5048378, 9518765, 46133280, 45978750, 83828, 106763001],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Szacunek według stawek Panelu lidera.', '', '', '', '', '', ''],
  ];
  const trendyMonVals = [
    [46363],
    [''],
    [''],
    [''],
    [''],
    [''],
  ];
  const trendySheet = {
    getRange: range => {
      if (range === 'B210:H216') return { getValues: () => trendyVals };
      if (range === 'AI21:AI26') return { getValues: () => trendyMonVals };
      throw new Error('Unexpected Trendy zasobów range: ' + range);
    },
  };
  const histRows = [
    ['2026-10-01 10:00:00', '2026-10-01', 'B4LON', 'Młotki', 1000, 2000, 1000],
    ['2026-11-29 10:00:00', '2026-11-29', 'B4LON', 'Młotki', 15000, 20000, 5000],
    ['2026-12-06 14:00:00', '2026-12-06', 'B4LON', 'Młotki', 25000, 31000, 6000],
    ['2026-12-02 09:00:00', '2026-12-02', 'B4LON', 'Młotki', 20000, 25000, 5000],
    ['2026-12-06 14:00:00', '2026-12-06', 'B4LON', 'Potwierdzenie całego stanu', '', '2026-12-06', ''],
    ['2026-12-05 11:00:00', '2026-12-05', 'InnyGracz', 'Młotki', 100, 500, 400],
  ];
  const hist = id => ({
    getSheetId: () => id,
    getLastRow: () => 1 + (id === 800101 ? histRows.length : 0),
    getRange: (r, c, h, w) => ({ getValues: () => id === 800101 && Number.isInteger(r) && Number.isInteger(h) ? histRows.slice(r - 2, r - 2 + h).map(row => row.slice(c - 1, c - 1 + w)) : histRows }),
  });
  let currentNewsText = newsText;
  const configSheet = {
    getRange: range => {
      assert.equal(range, 'A15');
      return { getDisplayValue: () => currentNewsText };
    },
  };
  const hofSheet = hofRows === null ? null : {
    getLastRow: () => 3 + hofRows.length,
    getRange: (r, c, h, w) => {
      assert.equal(r, 4);
      assert.equal(c, 1);
      assert.equal(w, 7);
      return { getValues: () => hofRows.slice(0, h) };
    },
  };
  const sheet = {
    getId: () => PRD_ID,
    getSpreadsheetTimeZone: () => 'Europe/Warsaw',
    getSheetById: id => (id === 648146192 ? base : hist(id)),
    getSheetByName: n => (
      n === 'Panel lidera'
        ? panelSheet
        : n === 'Trendy zasobów'
          ? trendySheet
          : n === 'Konfiguracja formularza'
            ? (hasConfigSheet ? configSheet : null)
            : n === 'Hall of Fame'
              ? hofSheet
              : hist(n === 'Historia parametrów' ? 800106 : 800107)
    ),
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
        if (fmt === 'yyyy-MM-dd HH:mm') return nowIso.slice(0, 16);
        if (fmt === 'dd.MM.yyyy') {
          return String(d.getUTCDate()).padStart(2, '0') + '.' +
            String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear();
        }
        return nowIso;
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
            if (req.appendCells && req.appendCells.sheetId === 800101) {
              for (const r of req.appendCells.rows) {
                const v = r.values.map(x => x.userEnteredValue?.stringValue ?? x.userEnteredValue?.numberValue ?? '');
                histRows.push([v[1], v[2], v[3]]);
              }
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
  return {
    ctx,
    props,
    cacheMap,
    row,
    histRows,
    setNewsText: v => { currentNewsText = v; },
    getLockCalled: () => lockCalled,
    getSheetWrites: () => sheetWrites,
    getErrLogs: () => errLogs,
  };
}
