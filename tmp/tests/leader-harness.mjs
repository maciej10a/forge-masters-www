import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

export const leaderGs = fs.readFileSync('outputs/leader-www/LeaderWWW.gs', 'utf8');
export const leaderHtml = fs.readFileSync('outputs/leader-www/Leader.html', 'utf8');

export function createLeaderHarness({
  initialPin = '739154',
  sheetId = 'TEST_SHEET_ID_12345',
  webhookUrl = 'https://discord.com/api/webhooks/100000000000000000/FAKE_TEST_TOKEN',
  relayUrl = '',
  relaySecret = '',
  env = 'TEST',
  playerFormUrl = '',
  botAvatarUrl = '',
  nowIso = '2026-12-21 15:40:00',
  discordRows = null,
  histRows = null,
  players = null,
} = {}) {
  const props = new Map();
  if (sheetId !== null) props.set('FORGE_LEADER_SHEET_ID', sheetId);
  if (initialPin !== null) props.set('FORGE_LEADER_PIN', initialPin);
  if (webhookUrl !== null) props.set('FORGE_LEADER_DISCORD_WEBHOOK', webhookUrl);
  if (relayUrl) props.set('FORGE_LEADER_DISCORD_RELAY_URL', relayUrl);
  if (relaySecret) props.set('FORGE_LEADER_DISCORD_RELAY_SECRET', relaySecret);
  if (env !== null) props.set('FORGE_LEADER_ENV', env);
  if (playerFormUrl) props.set('FORGE_LEADER_PLAYER_FORM_URL', playerFormUrl);
  if (botAvatarUrl) props.set('FORGE_LEADER_BOT_AVATAR_URL', botAvatarUrl);

  const cacheMap = new Map();
  const fetchCalls = [];
  const sleepCalls = [];
  let nextFetchStatus = 204;
  let fetchQueue = [];

  const headers = Array(29).fill('');
  headers[0] = 'Nick';
  [
    [2, 'kuźnia'], [4, '+% free wykucie'], [6, 'lvl'], [8, 'szansa +%'],
    [12, 'lvl'], [14, 'koszt -%'], [17, 'lvl'], [19, 'koszt -%'],
    [20, 'szansa +%'], [27, 'Tech kuźnia %'], [28, 'Tech Moc %'], [29, 'Tech Tech %'],
  ].forEach(([col, h]) => { headers[col - 1] = h; });

  const makeRow = (nick, { hammers = 10000, shells = 2000, petsMerge = 100, coupons = 5000, keys = 3000, mountsMerge = 20, vials = 100, crystals = 10, forgeLvl = 30, confirmedAt = '' } = {}) => {
    const r = Array(31).fill('');
    r[0] = nick;
    r[1] = forgeLvl;
    r[2] = hammers;
    r[5] = 70;
    r[6] = shells;
    r[8] = petsMerge;
    r[11] = 50;
    r[12] = coupons;
    r[16] = 40;
    r[17] = keys;
    r[20] = mountsMerge;
    r[23] = vials;
    r[24] = crystals;
    r[26] = 15;
    r[27] = 10;
    r[28] = 12;
    r[30] = confirmedAt;
    return r;
  };

  const defaultPlayers = [
    makeRow('Gracz_01', { hammers: 20000, forgeLvl: 35, confirmedAt: '2026-12-21' }),
    makeRow('Gracz_02', { hammers: 15000, forgeLvl: 32, confirmedAt: '2026-12-21' }),
    makeRow('Gracz_03', { hammers: 12000, forgeLvl: 31, confirmedAt: '2026-12-19' }),
    makeRow('Gracz_04', { hammers: 10000, forgeLvl: 30, confirmedAt: '2026-12-17' }),
    makeRow('Gracz_05', { hammers: 9000, forgeLvl: 29, confirmedAt: '2026-12-15' }),
    makeRow('Gracz_06', { hammers: 8000, forgeLvl: 28, confirmedAt: '2026-12-12' }),
    makeRow('Gracz_07', { hammers: 7000, forgeLvl: 27, confirmedAt: '' }),
  ];
  const activeRows = players || defaultPlayers;
  const full50 = [...activeRows, ...Array.from({ length: Math.max(0, 50 - activeRows.length) }, () => Array(31).fill(''))].slice(0, 50);

  const defaultHist = [
    ['2026-12-21 14:15:00', '2026-12-21', 'Gracz_01', 'Młotki', 15000, 20000, 5000],
    ['2026-12-21 11:02:00', '2026-12-21', 'Gracz_02', 'Młotki', 14000, 15000, 1000],
    ['2026-12-19 10:00:00', '2026-12-19', 'Gracz_03', 'Młotki', 10000, 12000, 2000],
    ['2026-12-17 09:00:00', '2026-12-17', 'Gracz_04', 'Młotki', 12000, 10000, -2000],
    ['2026-12-15 08:00:00', '2026-12-15', 'Gracz_05', 'Młotki', 8500, 9000, 500],
    ['2026-12-12 07:00:00', '2026-12-12', 'Gracz_06', 'Młotki', 7000, 8000, 1000],
    ['2026-12-14 02:00:00', '2026-12-14', 'Gracz_01', 'Potwierdzenie całego stanu', '', '2026-12-14', ''],
  ];
  const allHist = histRows !== null ? histRows : defaultHist;

  const defaultDiscord = [
    ['Gracz_01', 'Gracz01', '100000000000000001', ''],
    ['Gracz_02', 'Gracz02', '100000000000000002', ''],
    ['Gracz_03', 'Gracz03', '100000000000000003', ''],
    ['Gracz_04', 'Gracz04', '', 'Pominięty (bez pingu)'],
    ['Gracz_05', 'Gracz05', '100000000000000005', ''],
    ['Gracz_06', 'Gracz05', '100000000000000005', 'Alt-konto Gracz_05'],
    ['Gracz_07', 'Gracz07', '100000000000000007', ''],
  ];
  const allDiscord = discordRows !== null ? discordRows : defaultDiscord;

  const panelVals = [
    [7, '', '', 'Potwierdzono w tygodniu: 2/7'],
    ['', '', '', ''],
    ['', '', '', ''],
    [35000, 210000, 0.42, ''],
    [10000, 150000, 0.51, ''],
    [6000, 480000, 0.38, ''],
    [40, '', '', ''],
    [4000, '', '', ''],
    [200, 320000, 0.33, ''],
    [200, 220, 0.60, ''],
    [20, '', '', ''],
  ];
  const trendyVals = [
    ['14.12 · 4 os.', 180000, 120000, 420000, 290000, 180, 990180],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Szacunek według stawek Panelu lidera.', '', '', '', '', '', ''],
  ];
  const trendyMonVals = [[46370], [''], [''], [''], [''], ['']];

  const catTop5Vals = [
    ['Kuźnia', 'Gracz_01', 1, 95000], [], [], [], [],
    ['Umiejętności', 'Gracz_02', 1, 76000], [], [], [], [],
    ['Wierzchowce', 'Gracz_01', 1, 180000], [], [], [], [],
    ['Zwierzaki', 'Gracz_03', 1, 110000], [], [], [], [],
    ['Darowizny', 'Gracz_02', 1, 130], [], [], [], [],
  ];
  const sheets = {
    'Zasoby graczy': {
      getMaxColumns: () => 31,
      getMaxRows: () => 100,
      getRange: (r, c, h, w) => ({
        getValues: () => (r === 2 ? [headers] : full50.map(x => x.slice(0, w))),
      }),
    },
    'Historia wpisów': {
      getLastRow: () => allHist.length + 1,
      getRange: (r, c, h, w) => ({
        getValues: () => allHist.slice(r - 2, r - 2 + h).map(row => row.slice(c - 1, c - 1 + w)),
      }),
    },
    'Discord': {
      getLastRow: () => allDiscord.length + 3,
      getRange: (r, c, h, w) => ({
        getValues: () => allDiscord.slice(r - 4, r - 4 + h).map(row => row.slice(c - 1, c - 1 + w)),
      }),
    },
    'Panel lidera': {
      getRange: range => {
        if (range === 'D5:G15') return { getValues: () => panelVals };
        if (range === 'B29:E53') return { getValues: () => catTop5Vals };
        throw new Error('Unexpected Panel lidera range: ' + range);
      },
    },
    'Trendy zasobów': {
      getRange: range => {
        if (range === 'B210:H216') return { getValues: () => trendyVals };
        if (range === 'AI21:AI26') return { getValues: () => trendyMonVals };
        throw new Error('Unexpected Trendy zasobów range: ' + range);
      },
    },
  };

  const spreadsheet = {
    getId: () => sheetId || 'UNSET',
    getSpreadsheetTimeZone: () => 'Europe/Warsaw',
    getSheetByName: name => sheets[name] || null,
  };

  const fixedMs = Date.parse(nowIso.replace(' ', 'T') + 'Z');
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(fixedMs);
      else super(...args);
    }
    static now() { return fixedMs; }
  }

  const sandbox = {
    console,
    Date: FakeDate,
    Number, String, Boolean, Array, Object, Math, RegExp, Error, JSON, Map, Set,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, String(v)); },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => (cacheMap.has(k) ? cacheMap.get(k) : null),
        put: (k, v) => { cacheMap.set(k, String(v)); },
        remove: k => { cacheMap.delete(k); },
      }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: () => crypto.randomUUID(),
      sleep: ms => { sleepCalls.push(ms); },
      computeDigest: (_alg, str) => Array.from(crypto.createHash('sha256').update(String(str), 'utf8').digest()),
      base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'),
      formatDate: (d, _tz, fmt) => {
        const dt = d instanceof RealDate ? d : new RealDate(d);
        const p = n => String(n).padStart(2, '0');
        const y = dt.getUTCFullYear();
        const m = p(dt.getUTCMonth() + 1);
        const day = p(dt.getUTCDate());
        const hh = p(dt.getUTCHours());
        const mm = p(dt.getUTCMinutes());
        const ss = p(dt.getUTCSeconds());
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
        if (fmt === 'yyyy-MM-dd HH:mm') return `${y}-${m}-${day} ${hh}:${mm}`;
        if (fmt === 'yyyy-MM-dd') return `${y}-${m}-${day}`;
        return dt.toISOString();
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => null,
      openById: id => {
        if (id !== sheetId) throw new Error('Wrong sheet id: ' + id);
        return spreadsheet;
      },
    },
    HtmlService: {
      createHtmlOutput: html => ({
        html,
        setTitle() { return this; },
        addMetaTag() { return this; },
      }),
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        fetchCalls.push({ url, opts, payload: opts && opts.payload ? JSON.parse(opts.payload) : null });
        if (fetchQueue.length) {
          const item = fetchQueue.shift();
          return {
            getResponseCode: () => item.code,
            getContentText: () => item.body || '',
            getAllHeaders: () => item.headers || {},
          };
        }
        const code = nextFetchStatus;
        return { getResponseCode: () => code, getContentText: () => '', getAllHeaders: () => ({}) };
      },
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(leaderGs, sandbox);

  return {
    api: sandbox,
    props,
    fetchCalls,
    sleepCalls,
    setFetchStatus: code => { nextFetchStatus = code; fetchQueue = []; },
    setFetchQueue: list => { fetchQueue = list.slice(); },
    login: (pin = initialPin) => sandbox.leaderWWWLoguj(pin),
  };
}
