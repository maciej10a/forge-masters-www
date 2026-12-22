const LEADER_SHEET_ID_PLACEHOLDER = "TWOJE_ID_ARKUSZA";
const LEADER_SHEET_ID_KEY = "FORGE_LEADER_SHEET_ID";
const LEADER_PIN_KEY = "FORGE_LEADER_PIN";
const LEADER_SALT_KEY = "FORGE_LEADER_SALT";
const LEADER_WEBHOOK_KEY = "FORGE_LEADER_DISCORD_WEBHOOK";
const LEADER_WEBHOOK_IMPORTANT_KEY = "FORGE_LEADER_DISCORD_WEBHOOK_IMPORTANT";
const LEADER_RELAY_URL_KEY = "FORGE_LEADER_DISCORD_RELAY_URL";
const LEADER_RELAY_SECRET_KEY = "FORGE_LEADER_DISCORD_RELAY_SECRET";
const LEADER_ENV_KEY = "FORGE_LEADER_ENV";
const LEADER_PLAYER_FORM_URL_KEY = "FORGE_LEADER_PLAYER_FORM_URL";
const LEADER_BOT_AVATAR_URL_KEY = "FORGE_LEADER_BOT_AVATAR_URL";
const LEADER_PINGS_KEY = "FORGE_LEADER_PINGS";
const LEADER_PIN_FAILS_KEY = "forge_leader_pin_fails";

const LEADER_DISCORD_KINDS = ["notToday", "inactive3", "inactive5", "inactive7", "points", "resources", "trends"];
const LEADER_DISCORD_CHUNK_LIMIT = 1950;
const LEADER_DISCORD_FIELD_LIMIT = 1024;
const LEADER_DAYS_PL = ["Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"];

const LEADER_ZASOBY = [
  { nazwa: "Młotki", kolumna: 3 },
  { nazwa: "Skorupki", kolumna: 7 },
  { nazwa: "Zwierzaki i jaja do połączenia", kolumna: 9 },
  { nazwa: "Kupony umiejętności", kolumna: 13 },
  { nazwa: "Klucze do wierzchowców", kolumna: 18 },
  { nazwa: "Wierzchowce do połączenia", kolumna: 21 },
  { nazwa: "Fiolki", kolumna: 24 },
  { nazwa: "Kryształy", kolumna: 25 },
];

const LEADER_PARAMETRY_NAGLOWKI = [
  { kolumna: 2, naglowek: "kuźnia" },
  { kolumna: 4, naglowek: "+% free wykucie" },
  { kolumna: 6, naglowek: "lvl" },
  { kolumna: 8, naglowek: "szansa +%" },
  { kolumna: 12, naglowek: "lvl" },
  { kolumna: 14, naglowek: "koszt -%" },
  { kolumna: 17, naglowek: "lvl" },
  { kolumna: 19, naglowek: "koszt -%" },
  { kolumna: 20, naglowek: "szansa +%" },
  { kolumna: 27, naglowek: "Tech kuźnia %" },
  { kolumna: 28, naglowek: "Tech Moc %" },
  { kolumna: 29, naglowek: "Tech Tech %" },
];

function doGet() {
  return HtmlService.createHtmlOutput(leaderWWWHtml_())
    .setTitle("DeathKing · Panel Lidera")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover");
}

function leaderWWWEnv_() {
  const props = PropertiesService.getScriptProperties();
  const raw = String(props.getProperty(LEADER_ENV_KEY) || "TEST").trim().toUpperCase();
  return raw === "PRD" ? "PRD" : "TEST";
}

function leaderWWWWebhook_(channel) {
  const props = PropertiesService.getScriptProperties();
  const key = channel === "important" ? LEADER_WEBHOOK_IMPORTANT_KEY : LEADER_WEBHOOK_KEY;
  const url = String(props.getProperty(key) || "").trim();
  if (!url) return "";
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(url)) {
    return "";
  }
  return url;
}

function leaderWWWRelayConfig_() {
  const props = PropertiesService.getScriptProperties();
  const url = String(props.getProperty(LEADER_RELAY_URL_KEY) || "").trim();
  const secret = String(props.getProperty(LEADER_RELAY_SECRET_KEY) || "").trim();
  if (!url || !secret) return null;
  if (!/^https:\/\/\S+$/.test(url)) return null;
  return { url, secret };
}

function leaderWWWWebhookConfigured_() {
  return Boolean(leaderWWWRelayConfig_() || leaderWWWWebhook_());
}

function leaderWWWPlayerFormUrl_() {
  const props = PropertiesService.getScriptProperties();
  const url = String(props.getProperty(LEADER_PLAYER_FORM_URL_KEY) || "").trim();
  return /^https:\/\/\S+$/.test(url) ? url : "";
}

function leaderWWWBotAvatarUrl_() {
  const props = PropertiesService.getScriptProperties();
  const url = String(props.getProperty(LEADER_BOT_AVATAR_URL_KEY) || "").trim();
  return /^https:\/\/\S+$/.test(url) ? url : "";
}

function leaderWWWKonfigPin_() {
  const props = PropertiesService.getScriptProperties();
  const pin = String(props.getProperty(LEADER_PIN_KEY) || "").trim();
  if (!pin) return null;
  let salt = String(props.getProperty(LEADER_SALT_KEY) || "").trim();
  if (!salt) {
    salt = Utilities.getUuid();
    props.setProperty(LEADER_SALT_KEY, salt);
  }
  return { pin, salt };
}

function leaderWWWToken_(pin, salt) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ":" + pin, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(digest);
}

function leaderWWWAutoryzuj_(token) {
  const cfg = leaderWWWKonfigPin_();
  if (!cfg) {
    if (leaderWWWEnv_() !== "PRD") return;
    const brak = new Error("Na PRD najpierw ustaw FORGE_LEADER_PIN w ScriptProperties.");
    brak.bladAutoryzacji = true;
    throw brak;
  }
  const expected = leaderWWWToken_(cfg.pin, cfg.salt);
  if (typeof token !== "string" || token !== expected) {
    const blad = new Error("Wymagany aktualny PIN lidera.");
    blad.bladAutoryzacji = true;
    throw blad;
  }
}

function leaderWWWLoguj(pin) {
  const cfg = leaderWWWKonfigPin_();
  const env = leaderWWWEnv_();
  if (!cfg) return env === "PRD" ? { error: "Na PRD najpierw ustaw FORGE_LEADER_PIN w ScriptProperties." } : { ok: true, token: "", env };
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get(LEADER_PIN_FAILS_KEY) || "0");
  if (fails >= 10) {
    return { error: "Zbyt wiele błędnych prób PIN. Odczekaj minutę." };
  }
  const wpis = String(pin || "").trim();
  if (!wpis || wpis !== cfg.pin) {
    cache.put(LEADER_PIN_FAILS_KEY, String(fails + 1), 60);
    return { error: "Nieprawidłowy PIN lidera." };
  }
  cache.remove(LEADER_PIN_FAILS_KEY);
  return { ok: true, token: leaderWWWToken_(cfg.pin, cfg.salt), env };
}

function leaderWWWPlik_() {
  const props = PropertiesService.getScriptProperties();
  const id = String(props.getProperty(LEADER_SHEET_ID_KEY) || LEADER_SHEET_ID_PLACEHOLDER).trim();
  if (!id || id === LEADER_SHEET_ID_PLACEHOLDER) {
    throw new Error("Ustaw FORGE_LEADER_SHEET_ID w ScriptProperties.");
  }
  const aktywny = SpreadsheetApp.getActiveSpreadsheet();
  if (aktywny && aktywny.getId() === id) return aktywny;
  return SpreadsheetApp.openById(id);
}

function leaderWWWPasujeNaglowki_(baza) {
  if (!baza || baza.getMaxColumns() < 29 || baza.getMaxRows() < 52) return false;
  const naglowki = baza.getRange(2, 1, 1, 29).getValues()[0];
  return naglowki[0] === "Nick" &&
    LEADER_PARAMETRY_NAGLOWKI.every(p => naglowki[p.kolumna - 1] === p.naglowek);
}

function leaderWWWParsujCzas_(wartosc, strefa) {
  let tekst = "";
  if (wartosc instanceof Date || Object.prototype.toString.call(wartosc) === "[object Date]") {
    if (!Number.isFinite(wartosc.getTime())) return null;
    tekst = Utilities.formatDate(wartosc, strefa, "yyyy-MM-dd HH:mm:ss");
  } else if (typeof wartosc === "number" && Number.isFinite(wartosc) && wartosc > 25569) {
    const dt = new Date(Math.round((Math.floor(wartosc) - 25569) * 86400000));
    tekst = Utilities.formatDate(dt, "UTC", "yyyy-MM-dd") + " 00:00:00";
  } else if (typeof wartosc === "string") {
    tekst = wartosc.trim();
  } else {
    return null;
  }
  const m = tekst.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (!Number.isFinite(ms)) return null;
  const hh = m[4] || "00";
  const mm = m[5] || "00";
  return {
    ms,
    dayMs: Date.UTC(+m[1], +m[2] - 1, +m[3]),
    isoDate: m[1] + "-" + m[2] + "-" + m[3],
    hhmm: hh + ":" + mm,
  };
}

function leaderWWWFmtInt_(v) {
  const n = Math.round(Number(v) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function leaderWWWFmtDelta_(v) {
  return (v > 0 ? "+" : "") + leaderWWWFmtInt_(v);
}

function leaderWWWFmtSigned_(v) {
  const n = Math.round(Number(v) || 0);
  if (n > 0) return "+" + leaderWWWFmtInt_(n);
  if (n < 0) return "-" + leaderWWWFmtInt_(Math.abs(n));
  return "0";
}

function leaderWWWDataPl_(strefa) {
  const teraz = leaderWWWParsujCzas_(new Date(), strefa);
  if (!teraz) return { dayName: "Dziś", ddmm: "", dow: -1, isMondayWar: false, warStartMs: null };
  const dt = new Date(teraz.dayMs);
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dow = dt.getUTCDay();
  const hour = Number(String(teraz.hhmm || "00").slice(0, 2)) || 0;
  // Ta sama reguła co w formularzu graczy: pon. 01:00 – wt. przed 03:00.
  const isMondayWar = (dow === 1 && hour >= 1) || (dow === 2 && hour < 3);
  const mondayMs = dow === 2 ? teraz.dayMs - 86400000 : teraz.dayMs;
  return {
    dayName: LEADER_DAYS_PL[dow] || "Dziś",
    ddmm: dd + "." + mm,
    dow,
    isMondayWar,
    warStartMs: isMondayWar ? mondayMs + 3600000 : null,
  };
}

function leaderWWWSplitPills_(items, maxLen) {
  const limit = maxLen || 980;
  const arr = items || [];
  if (!arr.length) return [];
  const parts = [];
  let cur = "";
  for (let i = 0; i < arr.length; i++) {
    const item = String(arr[i] || "");
    if (!item) continue;
    const cand = cur ? (cur + ", " + item) : item;
    if (cand.length > limit && cur) {
      parts.push(cur);
      cur = item;
    } else {
      cur = cand;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

function leaderWWWTrimField_(text) {
  const s = String(text || "");
  return s.length <= LEADER_DISCORD_FIELD_LIMIT ? s : (s.slice(0, LEADER_DISCORD_FIELD_LIMIT - 1) + "…");
}

function leaderWWWDayWord_(n) {
  return n === 1 ? "dzień" : "dni";
}

function leaderWWWDiscordMap_(plik) {
  const sheet = plik.getSheetByName("Discord");
  const byNick = {};
  if (!sheet) return byNick;
  const lastRow = sheet.getLastRow();
  if (lastRow < 4) return byNick;
  const rows = sheet.getRange(4, 1, lastRow - 3, 4).getValues();
  for (let i = 0; i < rows.length; i++) {
    const nick = String(rows[i][0] || "").trim();
    if (!nick) continue;
    const rawId = String(rows[i][2] || "").trim();
    const validId = /^\d{15,22}$/.test(rawId) ? rawId : "";
    byNick[nick.toLowerCase()] = {
      nick,
      discordName: String(rows[i][1] || "").trim(),
      discordId: validId,
    };
  }
  return byNick;
}

function leaderWWWPanelSummary_(plik, bazaVals) {
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const allClanResources = {};
  LEADER_ZASOBY.forEach(({ kolumna }) => { allClanResources[kolumna] = 0; });
  for (let i = 0; i < bazaVals.length; i++) {
    const r = bazaVals[i];
    LEADER_ZASOBY.forEach(({ kolumna }) => {
      const v = num(r[kolumna - 1]);
      if (v !== null) allClanResources[kolumna] += v;
    });
  }

  const panel = plik.getSheetByName("Panel lidera");
  if (!panel) {
    return {
      confirmedWeekText: "",
      totalPoints: null,
      categories: [],
      allClanResources,
    };
  }
  const vals = panel.getRange("D5:G15").getValues();
  const categories = [
    { section: "Kuźnia", points: num(vals[3][1]), top5Share: num(vals[3][2]), items: [{ label: "Młotki", value: num(vals[3][0]) }] },
    { section: "Umiejętności", points: num(vals[4][1]), top5Share: num(vals[4][2]), items: [{ label: "Kupony", value: num(vals[4][0]) }] },
    { section: "Wierzchowce", points: num(vals[5][1]), top5Share: num(vals[5][2]), items: [{ label: "Klucze", value: num(vals[5][0]) }, { label: "Do połączenia", value: num(vals[6][0]) }] },
    { section: "Zwierzaki", points: num(vals[8][1]), top5Share: num(vals[8][2]), items: [{ label: "Skorupki", value: num(vals[7][0]) }, { label: "Do połączenia", value: num(vals[8][0]) }] },
    { section: "Darowizny", points: num(vals[9][1]), top5Share: num(vals[9][2]), items: [{ label: "Fiolki", value: num(vals[9][0]) }, { label: "Kryształy", value: num(vals[10][0]) }] },
  ];
  const ptsList = categories.map(c => c.points).filter(v => v !== null);
  const totalPoints = ptsList.length ? ptsList.reduce((acc, v) => acc + v, 0) : null;

  const catLeaders = [];
  try {
    const catRaw = panel.getRange("B29:E53").getValues();
    const spec = [
      { section: "Kuźnia", icon: "🔨", offset: 0 },
      { section: "Umiejętności", icon: "⚡", offset: 5 },
      { section: "Wierzch.", icon: "🐴", offset: 10 },
      { section: "Zwierzaki", icon: "🐾", offset: 15 },
      { section: "Darowizny", icon: "💎", offset: 20 },
    ];
    spec.forEach(({ section, icon, offset }) => {
      const r = catRaw[offset] || [];
      const nick = typeof r[1] === "string" ? r[1].trim() : "";
      if (nick) catLeaders.push({ section, icon, nick, value: num(r[3]) });
    });
  } catch (_) {}

  return {
    confirmedWeekText: typeof vals[0][3] === "string" ? vals[0][3].trim() : "",
    totalPoints,
    categories,
    catLeaders,
    allClanResources,
  };
}

function leaderWWWAktywnosc_(plik, bazaVals, discordMap, strefa) {
  const teraz = leaderWWWParsujCzas_(new Date(), strefa);
  const todayDayMs = teraz ? teraz.dayMs : Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const todayIso = teraz ? teraz.isoDate : "";
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const nazwaToCol = {};
  LEADER_ZASOBY.forEach(({ kolumna, nazwa }) => { nazwaToCol[nazwa] = kolumna; });
  const todayDeltas = {};
  LEADER_ZASOBY.forEach(({ kolumna }) => { todayDeltas[kolumna] = 0; });
  let todayEntriesCount = 0;

  const lastLogByNick = {};
  // Dzień ostatniego wpisu gracza: faktycznie wpisane zasoby i osobno potwierdzenie całego stanu.
  const lastDayByNick = {};
  const warStartMs = leaderWWWDataPl_(strefa).warStartMs;
  const warByNick = {};
  // Poniedziałek bieżącego okna i netto z kolumny G wg „Data stanu” (kolumna B).
  const mondayIso = warStartMs !== null ? new Date(warStartMs).toISOString().slice(0, 10) : "";
  const mondayDeltas = {};
  LEADER_ZASOBY.forEach(({ kolumna }) => { mondayDeltas[kolumna] = 0; });
  const historia = plik.getSheetByName("Historia wpisów");
  if (historia) {
    const lastRow = historia.getLastRow();
    if (lastRow >= 2) {
      const vals = historia.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < vals.length; i++) {
        const r = vals[i];
        const nick = String(r[2] || "").trim();
        if (!nick) continue;
        const ts = leaderWWWParsujCzas_(r[0], strefa);
        if (!ts) continue;
        const key = nick.toLowerCase();
        const prev = lastLogByNick[key];
        if (!prev || ts.ms >= prev.ms) {
          lastLogByNick[key] = ts;
        }
        let day = lastDayByNick[key];
        if (!day || ts.isoDate > day.iso) day = lastDayByNick[key] = { iso: ts.isoDate, conf: false, res: {} };
        if (ts.isoDate === day.iso) {
          const nazwa = String(r[3] || "").trim();
          if (nazwa === "Potwierdzenie całego stanu") day.conf = true;
          else if (nazwaToCol[nazwa]) day.res[nazwaToCol[nazwa]] = true;
        }
        if (mondayIso) {
          const stan = leaderWWWParsujCzas_(r[1], strefa);
          const col = nazwaToCol[String(r[3] || "").trim()] || 0;
          const delta = num(r[6]);
          if (stan && stan.isoDate === mondayIso && col && delta !== null) mondayDeltas[col] += delta;
        }
        if (warStartMs !== null && ts.ms >= warStartMs) {
          if (!warByNick[key]) warByNick[key] = { conf: false, res: {} };
          const nazwa = String(r[3] || "").trim();
          if (nazwa === "Potwierdzenie całego stanu") warByNick[key].conf = true;
          else if (nazwaToCol[nazwa]) warByNick[key].res[nazwaToCol[nazwa]] = true;
        }
        if (todayIso && ts.isoDate === todayIso) {
          todayEntriesCount++;
          const col = nazwaToCol[String(r[3] || "").trim()] || 0;
          if (col) {
            let delta = num(r[6]);
            if (delta === null) {
              const bef = num(r[4]);
              const aft = num(r[5]);
              if (bef !== null && aft !== null) delta = aft - bef;
            }
            if (delta !== null) todayDeltas[col] += delta;
          }
        }
      }
    }
  }

  const today = [];
  const notToday = [];
  const inactive3 = [];
  const inactive5 = [];
  const inactive7 = [];
  const notReady = [];
  const missing = [];
  const lastUpdates = [];

  for (let i = 0; i < bazaVals.length; i++) {
    const row = bazaVals[i];
    const nick = String(row[0] || "").trim();
    if (!nick) continue;
    const key = nick.toLowerCase();
    const dc = discordMap[key] || null;
    const discordId = dc ? dc.discordId : "";
    const hasDiscordId = Boolean(discordId);
    const logTs = lastLogByNick[key] || null;
    const fallbackTs = !logTs ? leaderWWWParsujCzas_(row[30], strefa) : null;
    const bestTs = logTs || fallbackTs;
    const daysSince = bestTs ? Math.max(0, Math.round((todayDayMs - bestTs.dayMs) / 86400000)) : null;

    const day = lastDayByNick[key];
    lastUpdates.push({
      nick,
      lastDate: bestTs ? bestTs.isoDate : "",
      lastTime: logTs ? logTs.hhmm : "",
      count: day ? Object.keys(day.res).length : null,
      confirmed: day ? day.conf : null,
      daysSince,
    });

    if (warStartMs !== null) {
      const war = warByNick[key];
      if (!war) missing.push({ nick, hasDiscordId, discordId });
      const warCount = war ? Object.keys(war.res).length : 0;
      if (!war || (!war.conf && warCount < 5)) {
        notReady.push({ nick, warCount, hasDiscordId, discordId });
      }
    }

    if (daysSince === 0 && bestTs && bestTs.isoDate === todayIso) {
      today.push({
        nick,
        lastTime: logTs ? logTs.hhmm : "",
        lastMs: bestTs.ms,
        hasDiscordId,
        discordId,
      });
    } else {
      const entry = {
        nick,
        daysSince,
        lastDate: bestTs ? bestTs.isoDate : "",
        hasDiscordId,
        discordId,
      };
      notToday.push(entry);
      if (daysSince === null || daysSince >= 3) inactive3.push(entry);
      if (daysSince === null || daysSince >= 5) inactive5.push(entry);
      if (daysSince === null || daysSince >= 7) inactive7.push(entry);
    }
  }

  today.sort((a, b) => (b.lastMs - a.lastMs) || a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" }));
  const cmpInactive = (a, b) => {
    const da = a.daysSince === null ? 999999 : a.daysSince;
    const db = b.daysSince === null ? 999999 : b.daysSince;
    return (db - da) || a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" });
  };
  notToday.sort(cmpInactive);
  inactive3.sort(cmpInactive);
  inactive5.sort(cmpInactive);
  inactive7.sort(cmpInactive);
  notReady.sort((a, b) => (a.warCount - b.warCount) || a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" }));

  lastUpdates.sort((a, b) => a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" }));

  const stripInternal = list => list.map(({ nick, lastTime, daysSince, lastDate, hasDiscordId }) => {
    const obj = { nick, hasDiscordId };
    if (lastTime !== undefined) obj.lastTime = lastTime;
    if (daysSince !== undefined) obj.daysSince = daysSince;
    if (lastDate !== undefined) obj.lastDate = lastDate;
    return obj;
  });

  return {
    todayEntriesCount,
    todayDeltas,
    todayRaw: today,
    notTodayRaw: notToday,
    inactive3Raw: inactive3,
    inactive5Raw: inactive5,
    inactive7Raw: inactive7,
    notReadyRaw: notReady,
    missingRaw: missing,
    mondayDeltas,
    mondayIso,
    lastUpdates: lastUpdates.map(({ nick, lastDate, lastTime, count, confirmed, daysSince }) => ({ nick, lastDate, lastTime, count, confirmed, daysSince })),
    notReady: notReady.map(({ nick, warCount, hasDiscordId }) => ({ nick, warCount, hasDiscordId })),
    today: stripInternal(today),
    notToday: stripInternal(notToday),
    inactive3: stripInternal(inactive3),
    inactive5: stripInternal(inactive5),
    inactive7: stripInternal(inactive7),
  };
}

// Oznaczenia: na PRD wyłączone, dopóki FORGE_LEADER_PINGS=on; w TEST włączone, chyba że "off".
function leaderWWWPingi_() {
  const raw = String(PropertiesService.getScriptProperties().getProperty(LEADER_PINGS_KEY) || "").trim().toLowerCase();
  if (raw === "on") return true;
  if (raw === "off") return false;
  return leaderWWWEnv_() !== "PRD";
}

function leaderWWWMentions_(list) {
  const pingi = leaderWWWPingi_();
  const seenIds = {};
  const mentions = [];
  const skippedNoPing = [];
  for (let i = 0; i < (list || []).length; i++) {
    const p = list[i];
    if (p.discordId) {
      if (!seenIds[p.discordId]) {
        seenIds[p.discordId] = true;
        mentions.push(pingi ? "<@" + p.discordId + ">" : "@" + p.nick);
      }
    } else {
      skippedNoPing.push(p.nick);
    }
  }
  return { mentions, mentionCount: pingi ? mentions.length : 0, persons: mentions.length, skippedNoPing };
}

function leaderWWWZbudujDiscord_(kind, ctx) {
  const envPrefix = ctx.env === "TEST" ? "[TEST] " : "";
  const total = ctx.totalPlayers || 0;
  const dateInfo = ctx.dateInfo || { dayName: "Dziś", ddmm: "" };
  const dateTag = dateInfo.ddmm ? (" (" + dateInfo.ddmm + ")") : "";
  const formUrl = ctx.playerFormUrl || "";
  const botAvatarUrl = ctx.botAvatarUrl || "";
  const formLink = formUrl ? ("[Formularz DeathKing](" + formUrl + ")") : "**Formularz DeathKing**";
  const timestamp = new Date().toISOString();
  // Gracze bez ID Discord nie trafiają do list w wiadomościach (w panelu nadal ich widać).
  const withId = list => (list || []).filter(p => p.hasDiscordId);

  const makeEmbed = (title, color, description, fields, footerText) => {
    const footer = { text: "DeathKing · DKG · " + footerText };
    if (botAvatarUrl) footer.icon_url = botAvatarUrl;
    const embed = {
      title: envPrefix + title,
      color,
      description,
      fields: (fields || []).map(f => ({
        name: String(f.name || ""),
        value: leaderWWWTrimField_(f.value || "—"),
        inline: Boolean(f.inline),
      })),
      footer,
      timestamp,
    };
    if (formUrl) embed.url = formUrl;
    return embed;
  };

  // Poniedziałkowy raport (oba kanały): pingi tylko dla graczy bez żadnego wpisu w oknie.
  if (kind === "notToday" && dateInfo.isMondayWar) {
    const activity = ctx.activity || {};
    const allMissing = activity.missingRaw || [];
    const missing = withId(allMissing);
    const { mentions, mentionCount, persons: uniquePersons, skippedNoPing } = leaderWWWMentions_(missing);
    const done = Math.max(0, total - allMissing.length);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const points = (ctx.summary || {}).totalPoints;
    const ready = Math.max(0, total - (activity.notReadyRaw || []).length);
    const readyPct = total > 0 ? Math.round((ready / total) * 100) : 0;
    const filled = Math.max(0, Math.min(10, Math.round(readyPct / 10)));
    const bar = "🟩".repeat(filled) + "⬜".repeat(10 - filled);
    const deltas = activity.mondayDeltas || {};
    const ruch = [
      ["🔨", 3, "Młotków"], ["🎫", 13, "Kuponów"], ["🔑", 18, "Kluczy"], ["🐎", 21, "Wierzch. do poł."],
      ["🥚", 7, "Skorupek"], ["🐾", 9, "Zwierz. do poł."], ["🧪", 24, "Fiolek"], ["💎", 25, "Kryształów"],
    ].map(([icon, col, label]) => icon + " **" + leaderWWWFmtSigned_(deltas[col] || 0) + "** " + label).join("\n");
    const mon = String(activity.mondayIso || "");
    // Lista po nickach w karcie; oznaczenia tylko w treści nad nią.
    const missingFields = leaderWWWSplitPills_(missing.map(p => "`" + p.nick + "`"), 940).map((chunk, idx) => ({
      name: idx === 0 ? ("📋 Jeszcze bez wpisu (" + missing.length + ")") : "📋 Jeszcze bez wpisu (cd.)",
      value: chunk,
    }));
    if (!missing.length) missingFields.push({ name: "📋 Jeszcze bez wpisu (0)", value: "Wszyscy się wpisali 🎉" });
    const embed = makeEmbed(
      "📊 Gotowość przed wtorkową wojną · Poniedziałek (" + mon.slice(8, 10) + "." + mon.slice(5, 7) + ")",
      0xf5b82e,
      "Dzisiejszy raport z arkusza **Zasoby klanowe** (👉 " + formLink + "):",
      [
        { name: "📊 Gotowość klanu", value: "**" + ready + " / " + total + "** (" + readyPct + "%)\n" + bar },
        {
          name: "👥 Dzisiaj uzupełnili (" + done + " / " + total + " · " + pct + "%) — bardzo dziękujemy <3",
          value: "Potwierdzony potencjał klanu: **" + (typeof points === "number" ? leaderWWWFmtInt_(points) + " pkt" : "brak danych") + "**",
        },
        ...missingFields,
        { name: "📦 Dzisiejszy ruch w skarbcu klanu", value: ruch },
        {
          name: "⏳ Okno zamyka się we wtorek o 03:00",
          value: "Jeśli masz chwilkę, potwierdź cały stan lub zaktualizuj co najmniej **5 z 8** zasobów w formularzu — podbijesz gotowość klanu i utrzymasz 🔥 **serię przed wojną** 💪",
        },
      ],
      "Gotowość przed wojną"
    );
    const persons = uniquePersons + skippedNoPing.length;
    const content = mentions.length
      ? "🔔 **Jeszcze bez wpisu w tym oknie (" + missing.length + " slotów / " + persons + " os.):**\n" + mentions.join(" ")
      : "";
    return { content, embeds: [embed], mentionCount, skippedNoPing };
  }

  if (kind === "notToday") {
    const list = withId(ctx.activity && ctx.activity.notTodayRaw);
    const todayCount = ((ctx.activity && ctx.activity.todayRaw) || []).length;

    const { mentions, mentionCount, skippedNoPing } = leaderWWWMentions_(list);
    const fields = [];
    if (!list.length) {
      fields.push({
        name: "✅ Komplet!",
        value: "Wszyscy gracze wpisali dziś stan! 🎉",
      });
    } else {
      const pills = leaderWWWSplitPills_(list.map(p => "`" + p.nick + "`"), 940);
      pills.forEach((chunk, idx) => {
        fields.push({
          name: idx === 0 ? ("📋 Brak dzisiejszego wpisu (" + list.length + " / " + total + ")") : "📋 Brak dzisiejszego wpisu (cd.)",
          value: chunk,
        });
      });
      fields.push({
        name: "⚡ Pilnujesz serii dziennej?",
        value: "Wrzuć szybki wpis w formularzu — utrzymasz **⚡ serię dzienną** i podbijesz statystyki klanu 💪",
      });
    }
    const embed = makeEmbed(
      "⏳ Dzisiaj jeszcze brak wpisu · " + dateInfo.dayName + dateTag,
      0xf5b82e,
      "Dzisiaj stan zaktualizowało **" + todayCount + " / " + total + "** graczy — czekamy jeszcze na **" + list.length + " os.** w 👉 " + formLink + "!",
      fields,
      "Dzisiejsze przypomnienie"
    );
    return { content: mentions.join(" "), embeds: [embed], mentionCount, skippedNoPing };
  }

  if (kind === "inactive3" || kind === "inactive5" || kind === "inactive7") {
    const days = kind === "inactive3" ? 3 : kind === "inactive5" ? 5 : 7;
    const list = withId(kind === "inactive3"
      ? ctx.activity.inactive3Raw
      : kind === "inactive5" ? ctx.activity.inactive5Raw : ctx.activity.inactive7Raw);
    const { mentions, mentionCount, skippedNoPing } = leaderWWWMentions_(list);
    const icon = days === 7 ? "🚨" : days === 5 ? "⚠️" : "⏰";
    const color = days === 7 ? 0xe2474b : days === 5 ? 0xe68a2e : 0xf5b82e;
    const fields = [];
    if (!list.length) {
      fields.push({
        name: "✅ Świetna robota!",
        value: "Wszyscy gracze mają świeże wpisy z ostatnich dni! 🎉",
      });
    } else {
      const pills = leaderWWWSplitPills_(list.map(p => "`" + p.nick + "`" + (typeof p.daysSince === "number" ? " (" + p.daysSince + "d)" : " (brak)")), 940);
      pills.forEach((chunk, idx) => {
        fields.push({
          name: idx === 0 ? ("📋 Osoby do uzupełnienia (" + list.length + " / " + total + ")") : "📋 Osoby do uzupełnienia (cd.)",
          value: chunk,
        });
      });
    }
    const embed = makeEmbed(
      icon + " Przypomnienie · brak wpisu od " + days + "+ dni" + dateTag,
      color,
      "Prosimy o krótką aktualizację zasobów w 👉 " + formLink + ".\nLiczba graczy bez wpisu przez min. **" + days + " dni**: **" + list.length + " / " + total + "**.",
      fields,
      "Przypomnienie o aktualizacji"
    );
    return { content: mentions.join(" "), embeds: [embed], mentionCount, skippedNoPing };
  }

  if (kind === "points") {
    const sum = ctx.summary || {};
    const catLines = (sum.categories || []).map(c => {
      const shareTxt = typeof c.top5Share === "number" ? (" (Top 5: " + Math.round(c.top5Share * 100) + "%)") : "";
      const ptsTxt = typeof c.points === "number" ? (leaderWWWFmtInt_(c.points) + " pkt") : "—";
      return "• **" + c.section + "**: " + ptsTxt + shareTxt;
    });
    const fields = [{
      name: "📊 Podział na kategorie",
      value: catLines.length ? catLines.join("\n") : "Brak danych kategorii.",
      inline: true,
    }];
    if (sum.catLeaders && sum.catLeaders.length) {
      fields.push({
        name: "⚔️ Liderzy kategorii (#1)",
        value: sum.catLeaders.map(l => l.icon + " " + l.section + ": **" + l.nick + "**").join("\n"),
        inline: true,
      });
    }
    const embed = makeEmbed(
      "🏆 Potencjał punktowy klanu · " + dateInfo.dayName + dateTag,
      0xf5b82e,
      (sum.confirmedWeekText || "Bieżący tydzień") + "\n💎 Łącznie: **" + (typeof sum.totalPoints === "number" ? leaderWWWFmtInt_(sum.totalPoints) + " pkt" : "brak danych") + "**",
      fields,
      "Potencjał punktowy"
    );
    return { content: "", embeds: [embed], mentionCount: 0, skippedNoPing: [] };
  }

  if (kind === "resources") {
    const sum = ctx.summary || {};
    const allClan = sum.allClanResources || {};
    const deltas = (ctx.activity && ctx.activity.todayDeltas) || {};
    const confirmedMap = {};
    (sum.categories || []).forEach(c => {
      (c.items || []).forEach(it => { confirmedMap[c.section + ":" + it.label] = it.value; });
    });
    const pairs = [
      [[3, "🔨", "Młotków", "Kuźnia:Młotki"], [13, "🎟️", "Kuponów", "Umiejętności:Kupony"]],
      [[18, "🗝️", "Kluczy", "Wierzchowce:Klucze"], [21, "🐴", "Wierzch. do poł.", "Wierzchowce:Do połączenia"]],
      [[7, "🥚", "Skorupek", "Zwierzaki:Skorupki"], [9, "🐾", "Zwierz. do poł.", "Zwierzaki:Do połączenia"]],
      [[24, "🧪", "Fiolek", "Darowizny:Fiolki"], [25, "💎", "Kryształów", "Darowizny:Kryształy"]],
    ];
    const fmtPairs = fn => pairs.map(([a, b]) => fn(a) + " · " + fn(b)).join("\n");
    const fields = [
      {
        name: "✅ Skarbiec potwierdzony w tygodniu",
        value: fmtPairs(([col, icon, lbl, key]) => icon + " **" + (typeof confirmedMap[key] === "number" ? leaderWWWFmtInt_(confirmedMap[key]) : "—") + "** " + lbl),
      },
      {
        name: "🏰 Cały klan (" + total + " os.)",
        value: fmtPairs(([col, icon, lbl]) => icon + " **" + leaderWWWFmtInt_(allClan[col] || 0) + "** " + lbl),
      },
      {
        name: "🔄 Dzisiejszy ruch netto" + dateTag,
        value: fmtPairs(([col, icon, lbl]) => icon + " **" + leaderWWWFmtSigned_(deltas[col] || 0) + "** " + lbl),
      },
    ];
    const embed = makeEmbed(
      "📦 Skarbiec klanu na dzisiaj" + dateTag,
      0x1f9bf0,
      (sum.confirmedWeekText || "Bieżący stan skarbca") + " · dane z arkusza **Zasoby klanowe** (👉 " + formLink + ")",
      fields,
      "Skarbiec klanu"
    );
    return { content: "", embeds: [embed], mentionCount: 0, skippedNoPing: [] };
  }

  if (kind === "trends") {
    const weekly = (ctx.trends && Array.isArray(ctx.trends.weekly)) ? ctx.trends.weekly : [];
    const weekLines = [];
    for (let i = Math.max(0, weekly.length - 4); i < weekly.length; i++) {
      const w = weekly[i];
      const prev = i > 0 ? weekly[i - 1] : null;
      let diffTxt = "";
      if (prev && typeof w.total === "number" && typeof prev.total === "number") {
        const d = w.total - prev.total;
        const pct = prev.total > 0 ? (" · " + (d >= 0 ? "+" : "") + (Math.round((d / prev.total) * 1000) / 10).toString().replace(".", ",") + "%") : "";
        diffTxt = " (" + leaderWWWFmtDelta_(d) + pct + ")";
      }
      weekLines.push("• **" + w.label + "**: " + leaderWWWFmtInt_(w.total) + " pkt" + diffTxt);
    }
    const fields = [{
      name: "📅 Potencjał tydzień po tygodniu",
      value: weekLines.length ? weekLines.join("\n") : "Brak danych tygodniowych.",
    }];
    const topHammers = ctx.trends && ctx.trends.growthByCol && ctx.trends.growthByCol[3] ? ctx.trends.growthByCol[3] : [];
    if (topHammers.length) {
      fields.push({
        name: "🚀 Top 3 przyrost Młotków (7 dni)",
        value: topHammers.slice(0, 3).map((r, i) => (i === 0 ? "🥇 " : i === 1 ? "🥈 " : "🥉 ") + "**" + r.nick + "** (+" + leaderWWWFmtInt_(r.gain) + ")").join("\n"),
      });
    }
    const embed = makeEmbed(
      "📈 Trendy tygodniowe klanu · " + dateInfo.dayName + dateTag,
      0x1f9bf0,
      "Podsumowanie zmian potencjału punktowego z **Trendy zasobów** i **Historii wpisów**.",
      fields,
      "Trendy klanu"
    );
    return { content: "", embeds: [embed], mentionCount: 0, skippedNoPing: [] };
  }

  throw new Error("Nieobsługiwany typ wiadomości Discord.");
}

function leaderWWWPobierzBaze_(plik) {
  const baza = plik.getSheetByName("Zasoby graczy");
  if (!baza || !leaderWWWPasujeNaglowki_(baza)) {
    throw new Error("Sprawdź układ zakładki Zasoby graczy.");
  }
  const rows = baza.getRange(3, 1, 50, 31).getValues()
    .filter(w => typeof w[0] === "string" && w[0].trim() !== "");
  return rows;
}

function leaderWWWDashboard(token) {
  // Pomiar czasu kroków: same milisekundy, bez danych graczy. Widoczne w „Uruchomienia”.
  const czasy = [];
  let ostatni = Date.now();
  const krok = nazwa => { const teraz = Date.now(); czasy.push(nazwa + "=" + (teraz - ostatni)); ostatni = teraz; };
  leaderWWWAutoryzuj_(token);
  krok("auth");
  const plik = leaderWWWPlik_();
  const strefa = plik.getSpreadsheetTimeZone();
  const env = leaderWWWEnv_();
  krok("otwarcie");
  const bazaVals = leaderWWWPobierzBaze_(plik);
  krok("gracze");
  const discordMap = leaderWWWDiscordMap_(plik);
  krok("discord");
  const activity = leaderWWWAktywnosc_(plik, bazaVals, discordMap, strefa);
  krok("historia");
  const summary = leaderWWWPanelSummary_(plik, bazaVals);
  krok("panel");
  const dateInfo = leaderWWWDataPl_(strefa);
  const ctx = {
    env,
    totalPlayers: bazaVals.length,
    activity,
    summary,
    dateInfo,
    playerFormUrl: leaderWWWPlayerFormUrl_(),
    botAvatarUrl: leaderWWWBotAvatarUrl_(),
  };

  const discordPreview = {};
  ["notToday", "inactive3", "inactive5", "inactive7", "points", "resources"].forEach(k => {
    discordPreview[k] = leaderWWWZbudujDiscord_(k, ctx);
  });

  krok("wiadomosci");
  console.log("czasy ms: " + czasy.join(" "));

  return {
    env,
    isMondayWar: Boolean(dateInfo.isMondayWar),
    webhookConfigured: leaderWWWWebhookConfigured_(),
    updatedAt: Utilities.formatDate(new Date(), strefa, "yyyy-MM-dd HH:mm"),
    totalPlayers: bazaVals.length,
    today: activity.today,
    notToday: activity.notToday,
    notReady: activity.notReady,
    inactive3: activity.inactive3,
    inactive5: activity.inactive5,
    inactive7: activity.inactive7,
    lastUpdates: activity.lastUpdates,
    summary,
    discordPreview,
  };
}

function leaderWWWTrendy_(plik, bazaVals, strefa, env) {
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const summary = leaderWWWPanelSummary_(plik, bazaVals);
  const pctMinBaseByCol = { 3: 3000, 7: 1000, 9: 100, 13: 5000, 18: 3000, 21: 30, 24: 500, 25: 50 };
  const growthByCol = {};
  const pctGrowthByCol = {};
  const dropByCol = {};
  const nazwaToCol = {};
  const aggByCol = {};
  LEADER_ZASOBY.forEach(({ kolumna, nazwa }) => {
    growthByCol[kolumna] = [];
    pctGrowthByCol[kolumna] = [];
    dropByCol[kolumna] = [];
    nazwaToCol[nazwa] = kolumna;
    aggByCol[kolumna] = {};
  });

  const allEntries = [];
  const historia = plik.getSheetByName("Historia wpisów");
  if (historia) {
    const lastRow = historia.getLastRow();
    if (lastRow >= 2) {
      const teraz = leaderWWWParsujCzas_(new Date(), strefa);
      const cutoffMs = teraz ? (teraz.ms - 7 * 86400000) : 0;
      const logVals = historia.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < logVals.length; i++) {
        const r = logVals[i];
        const nick = String(r[2] || "").trim();
        if (!nick) continue;
        const ts = leaderWWWParsujCzas_(r[0], strefa);
        if (!ts) continue;
        const zasobName = String(r[3] || "").trim();
        const col = nazwaToCol[zasobName] || 0;
        const bef = num(r[4]);
        const aft = num(r[5]);
        allEntries.push({ idx: i, ms: ts.ms, nick, zasobName, col, bef, aft });

        if (!col || ts.ms < cutoffMs) continue;
        let delta = num(r[6]);
        if (delta === null && bef !== null && aft !== null) delta = aft - bef;
        if (delta === null) continue;
        if (!aggByCol[col][nick]) aggByCol[col][nick] = { gain: 0, entries: 0, firstMs: null, baseVal: null };
        const bucket = aggByCol[col][nick];
        bucket.gain += delta;
        bucket.entries += 1;
        if (bef !== null && bef >= 0 && (bucket.firstMs === null || ts.ms < bucket.firstMs)) {
          bucket.firstMs = ts.ms;
          bucket.baseVal = bef;
        }
      }
      Object.keys(aggByCol).forEach(col => {
        const minBase = pctMinBaseByCol[col] || 1;
        growthByCol[col] = Object.entries(aggByCol[col])
          .filter(([, st]) => st.gain > 0)
          .sort((a, b) => (b[1].gain - a[1].gain) || a[0].localeCompare(b[0], "pl", { sensitivity: "base" }))
          .slice(0, 5)
          .map(([nick, st], idx) => ({ rank: idx + 1, nick, gain: st.gain, entries: st.entries }));
        pctGrowthByCol[col] = Object.entries(aggByCol[col])
          .filter(([, st]) => st.gain > 0 && st.baseVal !== null && st.baseVal >= minBase)
          .map(([nick, st]) => ({
            nick,
            pct: Math.round((st.gain / st.baseVal) * 1000) / 10,
            gain: st.gain,
            baseVal: st.baseVal,
            entries: st.entries,
          }))
          .sort((a, b) => (b.pct - a.pct) || (b.gain - a.gain) || a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" }))
          .slice(0, 5)
          .map((item, idx) => ({ rank: idx + 1, ...item }));
        dropByCol[col] = Object.entries(aggByCol[col])
          .filter(([, st]) => st.gain < 0)
          .sort((a, b) => (a[1].gain - b[1].gain) || a[0].localeCompare(b[0], "pl", { sensitivity: "base" }))
          .slice(0, 5)
          .map(([nick, st], idx) => ({ rank: idx + 1, nick, gain: st.gain, entries: st.entries }));
      });
    }
  }

  const buildHistResources = monMs => {
    const sums = {};
    LEADER_ZASOBY.forEach(({ kolumna }) => { sums[kolumna] = 0; });
    if (monMs !== null && bazaVals.length) {
      const startMs = monMs + 3600000;
      const endMs = monMs + 27 * 3600000;
      const winByNick = {};
      for (let i = 0; i < allEntries.length; i++) {
        const e = allEntries[i];
        if (e.ms < startMs || e.ms >= endMs) continue;
        if (!winByNick[e.nick]) winByNick[e.nick] = { conf: false, res: {} };
        if (e.zasobName === "Potwierdzenie całego stanu") winByNick[e.nick].conf = true;
        else if (e.col) winByNick[e.nick].res[e.col] = true;
      }
      const activePlayers = [];
      const activeSet = {};
      for (let p = 0; p < bazaVals.length; p++) {
        const nick = String(bazaVals[p][0] || "").trim();
        const w = winByNick[nick];
        if (w && (w.conf || Object.keys(w.res).length >= 5)) {
          activePlayers.push(bazaVals[p]);
          activeSet[nick] = true;
        }
      }
      if (activePlayers.length) {
        const bestBefore = {};
        const bestAfter = {};
        for (let i = 0; i < allEntries.length; i++) {
          const e = allEntries[i];
          if (!e.col || !activeSet[e.nick]) continue;
          const k = e.nick + "\x1d" + e.col;
          if (e.ms < endMs) {
            if (e.aft === null) continue;
            const cur = bestBefore[k];
            if (!cur || e.ms > cur.ms || (e.ms === cur.ms && e.idx > cur.idx)) {
              bestBefore[k] = { ms: e.ms, idx: e.idx, val: e.aft };
            }
          } else {
            if (e.bef === null) continue;
            const cur = bestAfter[k];
            if (!cur || e.ms < cur.ms || (e.ms === cur.ms && e.idx < cur.idx)) {
              bestAfter[k] = { ms: e.ms, idx: e.idx, val: e.bef };
            }
          }
        }
        for (let p = 0; p < activePlayers.length; p++) {
          const row = activePlayers[p];
          const nick = String(row[0] || "").trim();
          LEADER_ZASOBY.forEach(({ kolumna }) => {
            const k = nick + "\x1d" + kolumna;
            const val = bestBefore[k] ? bestBefore[k].val : (bestAfter[k] ? bestAfter[k].val : (num(row[kolumna - 1]) || 0));
            sums[kolumna] += val;
          });
        }
      }
    }
    return {
      "Kuźnia": [{ label: "Młotki", value: sums[3] }],
      "Umiejętności": [{ label: "Kupony", value: sums[13] }],
      "Wierzchowce": [{ label: "Klucze", value: sums[18] }, { label: "Do połączenia", value: sums[21] }],
      "Zwierzaki": [{ label: "Skorupki", value: sums[7] }, { label: "Do połączenia", value: sums[9] }],
      "Darowizny": [{ label: "Fiolki", value: sums[24] }, { label: "Kryształy", value: sums[25] }],
    };
  };

  const weekly = [];
  let weeklyNote = "";
  const trendy = plik.getSheetByName("Trendy zasobów");
  if (trendy) {
    const tVals = trendy.getRange("B210:H216").getValues();
    const monVals = trendy.getRange("AI21:AI26").getValues();
    for (let i = 0; i < 6; i++) {
      const r = tVals[i];
      const label = typeof r[0] === "string" ? r[0].trim() : "";
      const total = num(r[6]);
      if (!label || total === null) continue;
      const rawMon = monVals[i] ? monVals[i][0] : null;
      let monMs = null;
      if (typeof rawMon === "number" && Number.isFinite(rawMon) && rawMon > 25569) {
        monMs = Math.round((Math.floor(rawMon) - 25569) * 86400000);
      } else {
        const monTs = leaderWWWParsujCzas_(rawMon, strefa);
        if (monTs) monMs = monTs.dayMs;
      }
      weekly.push({
        label,
        isCurrent: false,
        total,
        categories: {
          "Kuźnia": num(r[1]),
          "Umiejętności": num(r[2]),
          "Wierzchowce": num(r[3]),
          "Zwierzaki": num(r[4]),
          "Darowizny": num(r[5]),
        },
        resources: buildHistResources(monMs),
      });
    }
    if (tVals[6] && typeof tVals[6][0] === "string") {
      weeklyNote = tVals[6][0].trim();
    }
  }
  if (typeof summary.totalPoints === "number") {
    const m = String(summary.confirmedWeekText || "").match(/(\d+)\s*\/\s*\d+/);
    const curLabel = m ? ("Bieżący · " + m[1] + " os.") : "Bieżący";
    const curCats = {};
    const curRes = {};
    (summary.categories || []).forEach(c => {
      curCats[c.section] = c.points;
      curRes[c.section] = c.items || [];
    });
    weekly.push({
      label: curLabel,
      isCurrent: true,
      total: summary.totalPoints,
      categories: curCats,
      resources: curRes,
    });
  }

  const overviewSpec = [
    { col: 2, label: "Kuźnia · poziom", section: "Kuźnia", unit: "" },
    { col: 6, label: "Zwierzaki · poziom", section: "Zwierzaki", unit: "" },
    { col: 12, label: "Umiejętności · poziom", section: "Umiejętności", unit: "" },
    { col: 17, label: "Wierzchowce · poziom", section: "Wierzchowce", unit: "" },
    { col: 27, label: "Tech Kuźnia", section: "Technologie", unit: "%" },
    { col: 28, label: "Tech Moc", section: "Technologie", unit: "%" },
    { col: 29, label: "Tech Tech", section: "Technologie", unit: "%" },
  ];
  const round1 = v => Math.round(v * 10) / 10;
  const overview = overviewSpec.map(spec => {
    const vals = [];
    for (let i = 0; i < bazaVals.length; i++) {
      const w = bazaVals[i];
      const v = num(w[spec.col - 1]);
      if (v === null) continue;
      if (spec.unit === "%" ? v < 0 : v <= 0) continue;
      vals.push({ nick: String(w[0]).trim(), v });
    }
    vals.sort((a, b) => a.v - b.v);
    const count = vals.length;
    if (!count) {
      return { label: spec.label, section: spec.section, unit: spec.unit, count: 0, avg: null, median: null, max: null, maxNick: "" };
    }
    const sum = vals.reduce((acc, x) => acc + x.v, 0);
    const mid = Math.floor(count / 2);
    const medRaw = count % 2 === 1 ? vals[mid].v : (vals[mid - 1].v + vals[mid].v) / 2;
    const top = vals[count - 1];
    return {
      label: spec.label,
      section: spec.section,
      unit: spec.unit,
      count,
      avg: round1(sum / count),
      median: round1(medRaw),
      max: top.v,
      maxNick: top.nick,
    };
  });

  const result = {
    updatedAt: Utilities.formatDate(new Date(), strefa, "yyyy-MM-dd HH:mm"),
    confirmedWeekText: summary.confirmedWeekText,
    weekly,
    weeklyNote,
    overview,
    growthByCol,
    pctGrowthByCol,
    pctMinBaseByCol,
    dropByCol,
  };
  result.discordPreview = {
    trends: leaderWWWZbudujDiscord_("trends", {
      env,
      totalPlayers: bazaVals.length,
      trends: result,
      dateInfo: leaderWWWDataPl_(strefa),
      playerFormUrl: leaderWWWPlayerFormUrl_(),
      botAvatarUrl: leaderWWWBotAvatarUrl_(),
    }),
  };
  return result;
}

function leaderWWWTrendy(token) {
  leaderWWWAutoryzuj_(token);
  const plik = leaderWWWPlik_();
  const strefa = plik.getSpreadsheetTimeZone();
  const env = leaderWWWEnv_();
  const bazaVals = leaderWWWPobierzBaze_(plik);
  return leaderWWWTrendy_(plik, bazaVals, strefa, env);
}

function leaderWWWSplitChunks_(text, limit) {
  const max = limit || LEADER_DISCORD_CHUNK_LIMIT;
  const str = String(text || "");
  if (str.length <= max) return [str];
  const lines = str.split("\n");
  const chunks = [];
  let cur = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > max) {
      if (cur) { chunks.push(cur); cur = ""; }
      for (let pos = 0; pos < line.length; pos += max) {
        chunks.push(line.slice(pos, pos + max));
      }
      continue;
    }
    const cand = cur ? (cur + "\n" + line) : line;
    if (cand.length > max) {
      chunks.push(cur);
      cur = line;
    } else {
      cur = cand;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function leaderWWWRetryAfterSec_(resp) {
  try {
    const raw = resp && typeof resp.getContentText === "function" ? String(resp.getContentText() || "") : "";
    if (raw && raw.trim().charAt(0) === "{") {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.retry_after === "number" && Number.isFinite(parsed.retry_after) && parsed.retry_after >= 0) {
        return parsed.retry_after;
      }
    }
  } catch (_) {}
  try {
    const headers = resp && typeof resp.getAllHeaders === "function"
      ? resp.getAllHeaders()
      : (resp && typeof resp.getHeaders === "function" ? resp.getHeaders() : null);
    if (headers && typeof headers === "object") {
      const keys = Object.keys(headers);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i].toLowerCase();
        if (k === "retry-after" || k === "x-ratelimit-reset-after") {
          const val = Number(String(headers[keys[i]] || "").trim());
          if (Number.isFinite(val) && val >= 0) return val;
        }
      }
    }
  } catch (_) {}
  return null;
}

function leaderWWWFetchDiscord_(targetUrl, payloadObj, extraHeaders) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const fetchOpts = {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payloadObj),
      muteHttpExceptions: true,
    };
    if (extraHeaders && typeof extraHeaders === "object") {
      fetchOpts.headers = extraHeaders;
    }
    const resp = UrlFetchApp.fetch(targetUrl, fetchOpts);
    const code = resp && typeof resp.getResponseCode === "function" ? resp.getResponseCode() : 0;
    if (code >= 200 && code < 300) {
      let messageId = "";
      try {
        const raw = resp && typeof resp.getContentText === "function" ? String(resp.getContentText() || "") : "";
        if (raw && raw.trim().charAt(0) === "{") {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.id === "string") messageId = parsed.id;
        }
      } catch (_) {}
      return { ok: true, code, attempts: attempt + 1, messageId };
    }
    if (code === 429) {
      const retrySec = leaderWWWRetryAfterSec_(resp);
      if (retrySec !== null && retrySec > 12) {
        return { error: "Discord tymczasowo ograniczył wysyłkę ze wspólnego IP Google (HTTP 429). Odczekaj ok. " + Math.ceil(retrySec) + " s i spróbuj ponownie." };
      }
      if (attempt < 2) {
        const waitMs = retrySec !== null
          ? Math.min(12500, Math.max(800, Math.ceil(retrySec * 1000) + 250))
          : (1500 * (attempt + 1));
        Utilities.sleep(waitMs);
        continue;
      }
      return { error: "Discord chwilowo ograniczył wysyłkę ze wspólnego IP Google (HTTP 429). Odczekaj chwilę i spróbuj ponownie." };
    }
    return { error: "Discord odrzucił żądanie (HTTP " + code + ")." };
  }
  return { error: "Discord chwilowo ograniczył wysyłkę (HTTP 429)." };
}

function leaderWWWSendDiscord(token, kind, channel) {
  leaderWWWAutoryzuj_(token);
  if (LEADER_DISCORD_KINDS.indexOf(kind) < 0) {
    return { error: "Nieznany typ powiadomienia Discord." };
  }
  const ch = channel === "important" ? "important" : "codziennik";
  const relay = leaderWWWRelayConfig_();
  const webhook = relay ? "" : leaderWWWWebhook_(ch);
  if (!relay && !webhook) {
    return {
      error: ch === "important"
        ? "Brak poprawnego URL webhooka dla #najważniejsze-info (FORGE_LEADER_DISCORD_WEBHOOK_IMPORTANT)."
        : "Brak poprawnej konfiguracji Discorda w ScriptProperties (FORGE_LEADER_DISCORD_RELAY_URL + SECRET lub FORGE_LEADER_DISCORD_WEBHOOK).",
    };
  }
  const targetUrl = relay ? relay.url : webhook;
  const extraHeaders = relay ? { "X-Relay-Secret": relay.secret } : null;
  const plik = leaderWWWPlik_();
  const strefa = plik.getSpreadsheetTimeZone();
  const env = leaderWWWEnv_();
  const bazaVals = leaderWWWPobierzBaze_(plik);

  let built;
  const dateInfo = leaderWWWDataPl_(strefa);
  const playerFormUrl = leaderWWWPlayerFormUrl_();
  const botAvatarUrl = leaderWWWBotAvatarUrl_();
  if (kind === "trends") {
    const trends = leaderWWWTrendy_(plik, bazaVals, strefa, env);
    built = trends.discordPreview.trends;
  } else {
    const discordMap = leaderWWWDiscordMap_(plik);
    const activity = leaderWWWAktywnosc_(plik, bazaVals, discordMap, strefa);
    const summary = leaderWWWPanelSummary_(plik, bazaVals);
    built = leaderWWWZbudujDiscord_(kind, { env, totalPlayers: bazaVals.length, activity, summary, dateInfo, playerFormUrl, botAvatarUrl, channel: ch });
  }

  // Numer wiadomości tylko w TEST, żeby łatwo wskazać, którą poprawić.
  if (env === "TEST" && built.embeds && built.embeds[0]) {
    const nr = { notToday: 1, inactive3: 3, inactive5: 4, inactive7: 5, points: 6, resources: 7, trends: 8 }[kind];
    built.embeds[0].title = built.embeds[0].title.replace("[TEST] ", "[TEST] 【" + nr + "】 ");
  }

  const contentText = String(built.content || "");
  const chunks = contentText.length > LEADER_DISCORD_CHUNK_LIMIT
    ? leaderWWWSplitChunks_(contentText, LEADER_DISCORD_CHUNK_LIMIT)
    : [contentText];
  let lastMessageId = "";
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const payload = {
      username: "DeathKing · DKG",
      allowed_mentions: { parse: ["users"] },
    };
    if (relay) payload.channel = ch;
    if (botAvatarUrl) payload.avatar_url = botAvatarUrl;
    if (chunks[i]) payload.content = chunks[i];
    if (isLast && built.embeds && built.embeds.length) payload.embeds = built.embeds;
    const res = leaderWWWFetchDiscord_(targetUrl, payload, extraHeaders);
    if (!res.ok) return { error: res.error };
    if (res.messageId) lastMessageId = res.messageId;
    if (!isLast) Utilities.sleep(600);
  }

  return {
    ok: true,
    kind,
    channel: ch,
    via: relay ? "relay" : "direct",
    sentChunks: chunks.length,
    mentionCount: built.mentionCount,
    skippedNoPing: built.skippedNoPing,
    messageId: lastMessageId,
  };
}

function leaderWWWHtml_() {
  return "<!doctype html>\n<html lang=\"pl\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>DeathKing · Panel Lidera</title>\n<style>\n:root {\n  color-scheme: light;\n  --bg: #2f3445;\n  --panel: #3c4257;\n  --card: #f3efe6;\n  --ink: #24262e;\n  --muted: #626675;\n  --line: #1e2130;\n  --blue: #1f9bf0;\n  --gold: #f5b82e;\n  --green: #47c46a;\n  --green-dark: #21883f;\n  --red: #e2474b;\n  --orange: #e68a2e;\n  --discord: #5865f2;\n  --discord-dark: #434fd1;\n}\n* { box-sizing: border-box; }\nhtml, body {\n  margin: 0;\n  background: var(--bg);\n  color: var(--ink);\n  font-family: system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif;\n  line-height: 1.4;\n}\nheader {\n  background: var(--panel);\n  color: #fff;\n  padding: 8px 10px 8px;\n  border-bottom: 3px solid var(--line);\n  position: sticky;\n  top: 0;\n  z-index: 10;\n}\n.head-inner {\n  max-width: 860px;\n  margin: 0 auto;\n}\n.head-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: nowrap;\n}\nheader h1 {\n  margin: 0;\n  font-size: 16.5px;\n  font-weight: 800;\n  letter-spacing: .1px;\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.head-actions {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex: none;\n}\n.env-badge {\n  padding: 3px 8px;\n  border-radius: 999px;\n  font-size: 11px;\n  font-weight: 800;\n  background: #3d2c08;\n  color: #ffd966;\n  border: 1.5px solid #f5b82e;\n  white-space: nowrap;\n}\n.env-badge.prd {\n  background: #143622;\n  color: #95f2ab;\n  border-color: #47c46a;\n}\n.logout-btn {\n  width: 30px;\n  min-width: 30px;\n  height: 30px;\n  padding: 0;\n  border: 1.5px solid #6b728e;\n  border-radius: 9px;\n  background: #272c3c;\n  color: #e4e7f2;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  cursor: pointer;\n}\n.logout-btn:hover { background: #32384c; }\n.tabs {\n  display: grid;\n  grid-template-columns: repeat(6, 1fr);\n  gap: 6px;\n  margin-top: 8px;\n}\n.tabs button {\n  grid-column: span 2;\n  min-height: 40px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  padding: 6px 6px;\n  font: 700 13.5px/1.15 inherit;\n  background: #535a73;\n  color: #fff;\n  cursor: pointer;\n}\n.tabs button:nth-child(n+4) {\n  grid-column: span 3;\n}\n.tabs button[aria-pressed=\"true\"] {\n  background: var(--blue);\n  color: #fff;\n}\n@media (max-width: 440px) {\n  .tabs button { font-size: 12px; padding: 6px 4px; }\n}\n@media (min-width: 640px) {\n  header { padding: 10px 14px 9px; }\n  header h1 { font-size: 19px; }\n  .logout-btn { width: 32px; min-width: 32px; height: 32px; }\n  .tabs button { min-height: 42px; font-size: 14px; }\n}\nbutton:focus-visible, select:focus-visible, input:focus-visible {\n  outline: 3px solid var(--gold);\n  outline-offset: 2px;\n}\nbutton:disabled { opacity: .58; cursor: default; }\nmain {\n  max-width: 860px;\n  margin: 0 auto;\n  padding: 14px 12px 42px;\n}\n[hidden] { display: none !important; }\n\n/* Bramka PIN */\n.pin-wrap {\n  max-width: 460px;\n  margin: 28px auto;\n  padding: 0 12px;\n}\n.pin-card {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-left: 10px solid var(--gold);\n  border-radius: 14px;\n  padding: 18px 16px 16px;\n}\n.pin-card h2 {\n  margin: 0 0 6px;\n  font-size: 18px;\n  font-weight: 800;\n}\n.pin-hint {\n  margin: 0 0 13px;\n  font-size: 13.5px;\n  color: var(--muted);\n}\n.pin-row {\n  display: flex;\n  gap: 8px;\n  margin-bottom: 12px;\n}\n.pin-row input {\n  flex: 1;\n  min-width: 0;\n  min-height: 48px;\n  font-size: 19px;\n  font-weight: 700;\n  letter-spacing: 2px;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.pin-toggle {\n  flex: none;\n  min-width: 48px;\n  min-height: 48px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  font-size: 18px;\n  cursor: pointer;\n}\n.pin-submit {\n  width: 100%;\n  min-height: 48px;\n  font: 800 16px/1.2 inherit;\n  padding: 10px 14px;\n  border: 2px solid var(--line);\n  border-radius: 11px;\n  background: var(--green);\n  color: #102415;\n  cursor: pointer;\n}\n.pin-err {\n  margin: 10px 0 0;\n  font-size: 13.5px;\n  font-weight: 700;\n  color: #a61c20;\n  overflow-wrap: anywhere;\n}\n.pin-err:empty { display: none; }\n\n/* Toolbar i stany */\n.toolbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 10px;\n  color: #d5d8e4;\n  font-size: 13px;\n}\n.btn-sec {\n  min-height: 38px;\n  padding: 6px 12px;\n  border: 2px solid var(--line);\n  border-radius: 9px;\n  background: #535a73;\n  color: #fff;\n  font: 700 13px/1.1 inherit;\n  cursor: pointer;\n}\n.btn-discord {\n  min-height: 38px;\n  padding: 7px 12px;\n  border: 2px solid var(--line);\n  border-radius: 9px;\n  background: var(--discord);\n  color: #fff;\n  font: 750 13px/1.15 inherit;\n  cursor: pointer;\n  white-space: nowrap;\n}\n.btn-discord:hover { background: var(--discord-dark); }\n.btn-group {\n  display: flex;\n  gap: 6px;\n  flex-wrap: wrap;\n  justify-content: flex-end;\n}\n.btn-discord.btn-important {\n  background: #c9343a;\n  color: #fff;\n}\n.btn-discord.btn-important:hover {\n  background: #a5242a;\n}\n.loading {\n  padding: 28px 14px;\n  text-align: center;\n  color: #fff;\n  font-weight: 700;\n}\n.err-box {\n  background: #fde8e8;\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--red);\n  border-radius: 13px;\n  padding: 14px;\n  margin-bottom: 12px;\n}\n.err-box strong {\n  display: block;\n  color: #8f1d20;\n  margin-bottom: 4px;\n}\n.err-box p {\n  margin: 0 0 10px;\n  font-size: 14px;\n  color: #4a2022;\n}\n\n/* KPI i karty */\n.kpis {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-bottom: 12px;\n}\n@media (min-width: 660px) {\n  .kpis { grid-template-columns: repeat(5, minmax(0, 1fr)); }\n}\n.kpi {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-top: 5px solid var(--blue);\n  border-radius: 12px;\n  padding: 9px 11px;\n}\n.kpi.ok { border-top-color: var(--green); }\n.kpi.warn { border-top-color: var(--gold); }\n.kpi.orange { border-top-color: var(--orange); }\n.kpi.red { border-top-color: var(--red); }\n.kpi .n {\n  font-size: 21px;\n  font-weight: 850;\n  font-variant-numeric: tabular-nums;\n}\n.kpi .l {\n  font-size: 12px;\n  color: var(--muted);\n  font-weight: 650;\n}\n.card {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 14px;\n  padding: 12px 13px;\n  margin-bottom: 12px;\n}\n.card.border-ok { border-left: 9px solid var(--green); }\n.card.border-warn { border-left: 9px solid var(--gold); }\n.card.border-orange { border-left: 9px solid var(--orange); }\n.card.border-red { border-left: 9px solid var(--red); }\n.card.border-gold { border-left: 9px solid var(--gold); }\n.card.border-blue { border-left: 9px solid var(--blue); }\n.card-head {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 10px;\n  flex-wrap: wrap;\n  margin-bottom: 8px;\n}\n.card-head h2, .card-head h3 {\n  margin: 0;\n  font-size: 15.5px;\n  font-weight: 850;\n}\n.card-sub {\n  margin: 2px 0 0;\n  font-size: 12px;\n  color: var(--muted);\n}\n.player-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n.chip {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  background: #fff;\n  border: 1.5px solid #c6cad8;\n  border-radius: 999px;\n  padding: 4px 10px;\n  font-size: 13px;\n  font-weight: 700;\n  color: var(--ink);\n}\n.chip .meta {\n  font-size: 11px;\n  font-weight: 800;\n  color: var(--muted);\n}\n.chip.late { border-color: #d69412; background: #fff8e6; }\n.chip.very-late { border-color: #e68a2e; background: #fff1e3; }\n.chip.critical { border-color: #e2474b; background: #fdecec; color: #7a1417; }\n.chip .noping {\n  font-size: 10px;\n  font-weight: 800;\n  background: #eceef4;\n  color: #525768;\n  border-radius: 6px;\n  padding: 1px 5px;\n}\n.empty-note {\n  font-size: 13px;\n  color: var(--muted);\n  font-style: italic;\n  margin: 4px 0 0;\n}\n\n/* Punkty i zasoby */\n.big-total {\n  font-size: 24px;\n  font-weight: 900;\n  margin: 2px 0 10px;\n  font-variant-numeric: tabular-nums;\n}\n.pgrid {\n  display: grid;\n  grid-template-columns: 1fr;\n  gap: 8px;\n}\n@media (min-width: 440px) {\n  .pgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (min-width: 660px) {\n  .pgrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n}\n.pm {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 10px;\n  padding: 8px 10px;\n}\n.pm .cat {\n  font-size: 12.5px;\n  font-weight: 800;\n  color: #24262e;\n}\n.pm .pts {\n  font-size: 18px;\n  font-weight: 850;\n  margin: 2px 0;\n  font-variant-numeric: tabular-nums;\n}\n.pm .sub {\n  font-size: 11.5px;\n  color: #3a3d48;\n}\n.sgrid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n@media (min-width: 580px) {\n  .sgrid { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.sm {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 10px;\n  padding: 8px 9px;\n}\n.sm .n {\n  font-size: 18px;\n  font-weight: 850;\n  font-variant-numeric: tabular-nums;\n}\n.sm .l {\n  font-size: 11.5px;\n  color: #24262e;\n  font-weight: 700;\n}\n.sm .all {\n  font-size: 11px;\n  color: #4d5160;\n  margin-top: 2px;\n}\n\n/* Trendy klanu (z DeathKing.html) */\n.me-chart-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 8px;\n}\n.me-chart-meta {\n  font-size: 12.5px;\n  font-weight: 700;\n  color: var(--muted);\n}\n.sumy-note {\n  margin: 0 0 8px;\n  font-size: 12px;\n  color: var(--muted);\n}\n.me-svg-wrap {\n  background: #fff;\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  padding: 8px 6px 4px;\n  overflow: hidden;\n}\n#trends-chart {\n  display: block;\n  width: 100%;\n  height: auto;\n}\n#trends-cat-select, #trends-growth-select, #trends-pct-select, #trends-drop-select {\n  min-height: 40px;\n  font: inherit;\n  font-size: 14px;\n  font-weight: 750;\n  padding: 6px 10px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n  max-width: 100%;\n}\n.me-hist-wrap {\n  margin-top: 10px;\n  max-height: 260px;\n  overflow: auto;\n  border: 1.5px solid #c9ccda;\n  border-radius: 10px;\n  background: #fff;\n}\n.me-hist {\n  width: 100%;\n  border-collapse: collapse;\n  font-size: 12.5px;\n}\n.me-hist th, .me-hist td {\n  padding: 6px 8px;\n  border-bottom: 1px solid #ececf2;\n  text-align: right;\n  white-space: nowrap;\n}\n.me-hist th {\n  position: sticky;\n  top: 0;\n  background: #e9e7f2;\n  z-index: 1;\n}\n.me-hist th:first-child, .me-hist td:first-child {\n  text-align: left;\n  font-weight: 600;\n}\n.me-hist-wrap.updates-wrap {\n  max-height: none;\n}\n/* Kolory wieku wpisu jak w arkuszu (formatowanie warunkowe „Zasoby graczy”). */\n.age-0 { background: #87cf69; }\n.age-1 { background: #c7f0d0; }\n.age-2 { background: #ffd2a3; }\n.age-3 { background: #fff1a3; }\n.age-4 { background: #ffb9bd; }\n.me-hist th button { border: 0; background: none; padding: 4px 0; font: inherit; font-weight: 700; color: inherit; cursor: pointer; }\n.age-legend { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; font-size: 12px; }\n.age-legend button { padding: 6px 10px; border: 2px solid #c9ccda; border-radius: 8px; font: inherit; cursor: pointer; }\n.age-legend button[aria-pressed=\"true\"] { border-color: #1f2430; font-weight: 700; }\n.age-count { margin-top: 6px; font-size: 12px; }\n.tr-res-line {\n  white-space: nowrap;\n  font-variant-numeric: tabular-nums;\n  line-height: 1.35;\n}\n.delta-up { color: var(--green-dark); font-weight: 750; }\n.delta-down { color: var(--red); font-weight: 750; }\n.leader-foot {\n  margin: 8px 0 0;\n  font-size: 11.5px;\n  color: var(--muted);\n}\n.tr-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-top: 8px;\n}\n@media (min-width: 620px) {\n  .tr-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.tr-ov {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 7px solid var(--fc);\n  border-radius: 10px;\n  padding: 8px 9px;\n}\n.tr-ov .o-lbl { font-size: 11.5px; font-weight: 800; color: #24262e; }\n.tr-ov .o-avg { font-size: 17px; font-weight: 850; margin: 3px 0 2px; font-variant-numeric: tabular-nums; }\n.tr-ov .o-sub { font-size: 11px; color: #464a57; line-height: 1.3; }\n.rk-list {\n  list-style: none;\n  margin: 0;\n  padding: 4px 2px 2px;\n}\n.rk-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 7px 2px;\n  border-bottom: 1px solid rgba(30, 33, 48, .12);\n}\n.rk-row:last-child { border-bottom: 0; }\n.rk-left { display: flex; align-items: center; gap: 8px; min-width: 0; }\n.rk-rank { min-width: 24px; text-align: center; font-weight: 850; font-size: 14px; }\n.rk-nick { font-weight: 750; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.rk-right { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }\n.rk-share {\n  font-size: 11px;\n  font-weight: 800;\n  padding: 1px 6px;\n  border-radius: 999px;\n  background: #fff;\n  color: #363946;\n  border: 1px solid rgba(30, 33, 48, .22);\n}\n.rk-val { font-weight: 850; font-size: 14px; font-variant-numeric: tabular-nums; }\n.rk-empty { padding: 10px 4px; font-size: 13px; color: var(--muted); font-style: italic; }\n\n/* Modal Discord */\n.modal-backdrop {\n  position: fixed;\n  inset: 0;\n  z-index: 30;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 16px;\n  background: rgba(16, 20, 32, 0.74);\n}\n.modal-card {\n  width: min(540px, 100%);\n  max-height: calc(100vh - 32px);\n  display: flex;\n  flex-direction: column;\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-left: 10px solid var(--discord);\n  border-radius: 14px;\n  padding: 16px;\n  box-shadow: 0 18px 40px rgba(0, 0, 0, .44);\n}\n.modal-card h2 {\n  margin: 0 0 6px;\n  font-size: 17.5px;\n  font-weight: 850;\n}\n.modal-meta {\n  font-size: 12.5px;\n  color: var(--muted);\n  margin-bottom: 10px;\n  line-height: 1.4;\n}\n.dc-preview-wrap {\n  margin: 0 0 12px;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #313338;\n  color: #dbdee1;\n  font-size: 13px;\n  line-height: 1.42;\n  overflow-y: auto;\n  max-height: 48vh;\n}\n.dc-pings {\n  margin-bottom: 8px;\n  font-size: 12.5px;\n  color: #c9cdfb;\n  background: rgba(88, 101, 242, 0.22);\n  border-radius: 6px;\n  padding: 4px 8px;\n  overflow-wrap: anywhere;\n}\n.dc-embed {\n  background: #2b2d31;\n  border-left: 4px solid #f5b82e;\n  border-radius: 6px;\n  padding: 10px 12px;\n}\n.dc-title {\n  font-size: 14.5px;\n  font-weight: 800;\n  color: #fff;\n  margin-bottom: 5px;\n}\n.dc-desc {\n  font-size: 13px;\n  color: #dbdee1;\n  margin-bottom: 8px;\n  overflow-wrap: anywhere;\n}\n.dc-fields {\n  display: grid;\n  grid-template-columns: 1fr;\n  gap: 8px;\n}\n@media (min-width: 460px) {\n  .dc-fields.has-inline {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n  }\n}\n.dc-field {\n  min-width: 0;\n}\n.dc-field.full {\n  grid-column: 1 / -1;\n}\n.dc-field-name {\n  font-size: 12.5px;\n  font-weight: 800;\n  color: #fff;\n  margin-bottom: 2px;\n}\n.dc-field-val {\n  font-size: 12.5px;\n  color: #dbdee1;\n  overflow-wrap: anywhere;\n}\n.dc-code {\n  background: #1e1f22;\n  border: 1px solid #3f4147;\n  border-radius: 4px;\n  padding: 1px 4px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  font-size: 11.5px;\n  color: #f2f3f5;\n}\n.dc-link {\n  color: #00a8fc;\n  font-weight: 700;\n}\n.dc-footer {\n  margin-top: 9px;\n  font-size: 11px;\n  color: #949ba4;\n}\n.modal-status {\n  margin: 0 0 10px;\n  font-size: 13px;\n  font-weight: 700;\n}\n.modal-status:empty { display: none; }\n.modal-status.ok { color: var(--green-dark); }\n.modal-status.err { color: #a61c20; }\n.modal-actions {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 8px;\n}\n@media (max-width: 420px) {\n  .modal-actions { grid-template-columns: 1fr; }\n}\n.modal-actions button {\n  min-height: 46px;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  font: 800 14.5px/1.2 inherit;\n  cursor: pointer;\n}\n.btn-cancel {\n  background: #535a73;\n  color: #fff;\n}\n</style>\n</head>\n<body>\n<header>\n  <div class=\"head-inner\">\n    <div class=\"head-top\">\n      <h1>DeathKing · Panel Lidera</h1>\n      <div class=\"head-actions\">\n        <span id=\"env-badge\" class=\"env-badge\" hidden>TRYB TEST</span>\n        <button type=\"button\" id=\"logout\" class=\"logout-btn\" title=\"Wyloguj\" aria-label=\"Wyloguj\" hidden>\n          <svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n            <path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"></path>\n            <polyline points=\"16 17 21 12 16 7\"></polyline>\n            <line x1=\"21\" y1=\"12\" x2=\"9\" y2=\"12\"></line>\n          </svg>\n        </button>\n      </div>\n    </div>\n    <nav id=\"main-tabs\" class=\"tabs\" role=\"tablist\" aria-label=\"Widoki panelu lidera\" hidden>\n      <button type=\"button\" id=\"tab-activity\" role=\"tab\" aria-pressed=\"true\">📋 Aktywność</button>\n      <button type=\"button\" id=\"tab-updates\" role=\"tab\" aria-pressed=\"false\">🕒 Wpisy</button>\n      <button type=\"button\" id=\"tab-messages\" role=\"tab\" aria-pressed=\"false\">💬 Wiadomości</button>\n      <button type=\"button\" id=\"tab-summary\" role=\"tab\" aria-pressed=\"false\">💎 Punkty i zasoby</button>\n      <button type=\"button\" id=\"tab-trends\" role=\"tab\" aria-pressed=\"false\">📈 Trendy klanu</button>\n    </nav>\n  </div>\n</header>\n\n<section id=\"pin-gate\" class=\"pin-wrap\">\n  <form id=\"pin-form\" class=\"pin-card\">\n    <h2>Panel Lidera · DeathKing [DKG]</h2>\n    <p class=\"pin-hint\">Wpisz PIN lidera, aby otworzyć statystyki aktywności, punkty, zasoby, trendy i wysyłkę powiadomień Discord.</p>\n    <div class=\"pin-row\">\n      <input id=\"pin-input\" type=\"password\" inputmode=\"numeric\" autocomplete=\"current-password\" placeholder=\"PIN lidera\">\n      <button type=\"button\" id=\"pin-toggle\" class=\"pin-toggle\" aria-label=\"Pokaż lub ukryj PIN\">👁️</button>\n    </div>\n    <button type=\"submit\" id=\"pin-submit\" class=\"pin-submit\">Odblokuj panel</button>\n    <p id=\"pin-err\" class=\"pin-err\" role=\"alert\"></p>\n  </form>\n</section>\n\n<main id=\"app-main\" hidden>\n  <section id=\"activity-view\">\n    <div class=\"toolbar\">\n      <span id=\"dash-updated\">Ładowanie danych…</span>\n      <button type=\"button\" id=\"dash-refresh\" class=\"btn-sec\">↻ Odśwież</button>\n    </div>\n    <div id=\"dash-loading\" class=\"loading\" hidden>Wczytuję aktywność i podsumowanie klanu…</div>\n    <div id=\"dash-error\" class=\"err-box\" hidden>\n      <strong>Nie udało się wczytać danych lidera</strong>\n      <p id=\"dash-error-msg\"></p>\n      <button type=\"button\" id=\"dash-retry\" class=\"btn-sec\">Spróbuj ponownie</button>\n    </div>\n    <div id=\"activity-content\" hidden>\n      <div id=\"pane-activity\">\n      <div id=\"activity-kpis\" class=\"kpis\"></div>\n\n      <article id=\"card-today\" class=\"card border-ok\">\n        <div class=\"card-head\">\n          <div>\n            <h2>✅ Dzisiaj wpisali się</h2>\n            <p class=\"card-sub\" id=\"today-sub\"></p>\n          </div>\n        </div>\n        <div id=\"today-list\" class=\"player-chips\"></div>\n      </article>\n\n      </div>\n\n      <div id=\"pane-updates\" hidden>\n      <article id=\"card-last-updates\" class=\"card\">\n        <div class=\"card-head\">\n          <div>\n            <h2>🕒 Ostatnie aktualizacje</h2>\n            <p class=\"card-sub\">Wszyscy gracze. W dniu ostatniego wpisu: czy potwierdzili cały stan i ile z 8 zasobów faktycznie wpisali. Listę można sortować: kliknij nagłówek kolumny, drugie kliknięcie odwraca kolejność. Można też filtrować: kliknij kolor, a drugie kliknięcie przywróci wszystkich.</p>\n          </div>\n        </div>\n        <div class=\"age-legend\" role=\"group\" aria-label=\"Filtr i legenda kolorów: ile dni od ostatniego wpisu\">\n          <button type=\"button\" class=\"age-0\" data-age=\"0\" aria-pressed=\"false\">Dzisiaj</button>\n          <button type=\"button\" class=\"age-1\" data-age=\"1\" aria-pressed=\"false\">1 dzień temu</button>\n          <button type=\"button\" class=\"age-2\" data-age=\"2\" aria-pressed=\"false\">2 dni temu</button>\n          <button type=\"button\" class=\"age-3\" data-age=\"3\" aria-pressed=\"false\">3 dni temu</button>\n          <button type=\"button\" class=\"age-4\" data-age=\"4\" aria-pressed=\"false\">4 dni i więcej</button>\n        </div>\n        <div class=\"age-count\" id=\"age-count\" aria-live=\"polite\"></div>\n        <div class=\"me-hist-wrap updates-wrap\">\n          <table class=\"me-hist\">\n            <thead><tr><th><button type=\"button\" data-sort=\"name\">Gracz ▲</button></th><th><button type=\"button\" data-sort=\"last\">Ostatnio</button></th><th><button type=\"button\" data-sort=\"full\">Cały stan</button></th><th><button type=\"button\" data-sort=\"count\">Zasoby</button></th></tr></thead>\n            <tbody id=\"last-updates-body\"></tbody>\n          </table>\n        </div>\n      </article>\n      </div>\n\n      <div id=\"pane-messages\" hidden>\n      <article id=\"card-not-today\" class=\"card border-warn\">\n        <div class=\"card-head\">\n          <div>\n            <h2 id=\"not-today-title\">⏳ Dzisiaj NIE wpisali się</h2>\n            <p class=\"card-sub\" id=\"not-today-sub\"></p>\n          </div>\n          <div class=\"btn-group\">\n            <button type=\"button\" class=\"btn-discord\" data-discord-kind=\"notToday\" data-discord-channel=\"codziennik\">💬 Wyślij na #codziennik</button>\n            <button type=\"button\" class=\"btn-discord btn-important\" data-discord-kind=\"notToday\" data-discord-channel=\"important\">🚨 Wyślij na #najważniejsze-info</button>\n          </div>\n        </div>\n        <div id=\"not-today-list\" class=\"player-chips\"></div>\n      </article>\n\n      <article id=\"card-inactive3\" class=\"card border-warn\">\n        <div class=\"card-head\">\n          <div>\n            <h2>⏰ Nie wpisali się przez 3+ dni</h2>\n            <p class=\"card-sub\" id=\"inactive3-sub\"></p>\n          </div>\n          <div class=\"btn-group\">\n            <button type=\"button\" class=\"btn-discord\" data-discord-kind=\"inactive3\" data-discord-channel=\"codziennik\">💬 Wyślij na #codziennik</button>\n            <button type=\"button\" class=\"btn-discord btn-important\" data-discord-kind=\"inactive3\" data-discord-channel=\"important\">🚨 Wyślij na #najważniejsze-info</button>\n          </div>\n        </div>\n        <div id=\"inactive3-list\" class=\"player-chips\"></div>\n      </article>\n\n      <article id=\"card-inactive5\" class=\"card border-orange\">\n        <div class=\"card-head\">\n          <div>\n            <h2>⚠️ Nie wpisali się przez 5+ dni</h2>\n            <p class=\"card-sub\" id=\"inactive5-sub\"></p>\n          </div>\n          <div class=\"btn-group\">\n            <button type=\"button\" class=\"btn-discord\" data-discord-kind=\"inactive5\" data-discord-channel=\"codziennik\">💬 Wyślij na #codziennik</button>\n            <button type=\"button\" class=\"btn-discord btn-important\" data-discord-kind=\"inactive5\" data-discord-channel=\"important\">🚨 Wyślij na #najważniejsze-info</button>\n          </div>\n        </div>\n        <div id=\"inactive5-list\" class=\"player-chips\"></div>\n      </article>\n\n      <article id=\"card-inactive7\" class=\"card border-red\">\n        <div class=\"card-head\">\n          <div>\n            <h2>🚨 Nie wpisali się przez 7+ dni</h2>\n            <p class=\"card-sub\" id=\"inactive7-sub\"></p>\n          </div>\n          <div class=\"btn-group\">\n            <button type=\"button\" class=\"btn-discord\" data-discord-kind=\"inactive7\" data-discord-channel=\"codziennik\">💬 Wyślij na #codziennik</button>\n            <button type=\"button\" class=\"btn-discord btn-important\" data-discord-kind=\"inactive7\" data-discord-channel=\"important\">🚨 Wyślij na #najważniejsze-info</button>\n          </div>\n        </div>\n        <div id=\"inactive7-list\" class=\"player-chips\"></div>\n      </article>\n      </div>\n    </div>\n  </section>\n\n  <section id=\"summary-view\" hidden>\n    <div class=\"toolbar\">\n      <span id=\"summary-updated\">Dane z Panelu lidera i Zasobów graczy</span>\n      <button type=\"button\" id=\"summary-refresh\" class=\"btn-sec\">↻ Odśwież</button>\n    </div>\n    <div id=\"summary-content\" hidden>\n      <article id=\"card-points\" class=\"card border-gold\">\n        <div class=\"card-head\">\n          <div>\n            <h2>🏆 Potencjał punktowy klanu</h2>\n            <p class=\"card-sub\" id=\"points-sub\"></p>\n          </div>\n        </div>\n        <div id=\"points-total\" class=\"big-total\"></div>\n        <div id=\"points-grid\" class=\"pgrid\"></div>\n      </article>\n\n      <article id=\"card-resources\" class=\"card border-blue\">\n        <div class=\"card-head\">\n          <div>\n            <h2>📦 Liczby zasobów klanu</h2>\n            <p class=\"card-sub\" id=\"resources-sub\"></p>\n          </div>\n        </div>\n        <div id=\"resources-grid\" class=\"sgrid\"></div>\n      </article>\n    </div>\n  </section>\n\n  <section id=\"trends-view\" hidden>\n    <div class=\"toolbar\">\n      <span id=\"trends-updated\">Dane z Trendy zasobów i Historii wpisów</span>\n      <button type=\"button\" id=\"trends-refresh\" class=\"btn-sec\">↻ Odśwież</button>\n    </div>\n    <div id=\"trends-loading\" class=\"loading\" hidden>Ładowanie trendów i statystyk klanu…</div>\n    <div id=\"trends-error\" class=\"err-box\" hidden>\n      <strong>Nie udało się wczytać trendów klanu</strong>\n      <p id=\"trends-error-msg\"></p>\n      <button type=\"button\" id=\"trends-retry\" class=\"btn-sec\">Spróbuj ponownie</button>\n    </div>\n    <div id=\"trends-content\" hidden>\n      <article class=\"card\">\n        <div class=\"card-head\">\n          <div>\n            <h3>📈 Potencjał punktowy klanu · tydzień po tygodniu</h3>\n            <div class=\"me-chart-meta\" id=\"trends-chart-meta\"></div>\n          </div>\n          <div style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap\">\n            <select id=\"trends-cat-select\" aria-label=\"Wybierz kategorię potencjału\"></select>\n          </div>\n        </div>\n        <div class=\"me-svg-wrap\">\n          <svg id=\"trends-chart\" viewBox=\"0 0 640 230\" role=\"img\" aria-label=\"Wykres potencjału punktowego klanu tydzień po tygodniu\"></svg>\n        </div>\n        <div class=\"me-hist-wrap\">\n          <table class=\"me-hist\">\n            <thead id=\"trends-weekly-head\">\n              <tr><th>Tydzień</th><th>Potencjał pkt</th><th>Zmiana</th></tr>\n            </thead>\n            <tbody id=\"trends-weekly-body\"></tbody>\n          </table>\n        </div>\n        <p class=\"leader-foot\" id=\"trends-weekly-note\"></p>\n      </article>\n      <article class=\"card\">\n        <h3>📊 Przekrój klanu — poziomy i bonusy Tech</h3>\n        <p class=\"sumy-note\">Średnia, mediana i maksimum wśród aktywnych wpisów w bazie klanu.</p>\n        <div class=\"tr-grid\" id=\"trends-overview\"></div>\n      </article>\n      <article class=\"card\">\n        <div class=\"me-chart-head\">\n          <div>\n            <h3>🚀 Największe przyrosty (ostatnie 7 dni) · Top 5</h3>\n            <div class=\"sumy-note\" style=\"margin:0\">Suma zmian w Historii wpisów z ostatnich 7 dni</div>\n          </div>\n          <select id=\"trends-growth-select\" aria-label=\"Wybierz zasób przyrostów\"></select>\n        </div>\n        <ul class=\"rk-list\" id=\"trends-growth-list\"></ul>\n      </article>\n      <article class=\"card\">\n        <div class=\"me-chart-head\">\n          <div>\n            <h3>📈 Największy progres % (ostatnie 7 dni) · Top 5</h3>\n            <div class=\"sumy-note\" id=\"trends-pct-note\" style=\"margin:0\">Wzrost procentowy w ostatnich 7 dniach</div>\n          </div>\n          <select id=\"trends-pct-select\" aria-label=\"Wybierz zasób progresu procentowego\"></select>\n        </div>\n        <ul class=\"rk-list\" id=\"trends-pct-list\"></ul>\n      </article>\n      <article class=\"card\">\n        <div class=\"me-chart-head\">\n          <div>\n            <h3>📉 Największe spadki (ostatnie 7 dni) · Top 5</h3>\n            <div class=\"sumy-note\" style=\"margin:0\">Suma zmian w Historii wpisów z ostatnich 7 dni</div>\n          </div>\n          <select id=\"trends-drop-select\" aria-label=\"Wybierz zasób spadków\"></select>\n        </div>\n        <ul class=\"rk-list\" id=\"trends-drop-list\"></ul>\n      </article>\n    </div>\n  </section>\n</main>\n\n<div id=\"discord-modal\" class=\"modal-backdrop\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"discord-modal-title\" hidden>\n  <div class=\"modal-card\">\n    <h2 id=\"discord-modal-title\">Podgląd wiadomości Discord</h2>\n    <div id=\"discord-modal-meta\" class=\"modal-meta\"></div>\n    <div id=\"discord-modal-preview\" class=\"dc-preview-wrap\"></div>\n    <p id=\"discord-modal-status\" class=\"modal-status\" role=\"status\" aria-live=\"polite\"></p>\n    <div class=\"modal-actions\">\n      <button type=\"button\" id=\"discord-send-btn\" class=\"btn-discord\">🚀 Wyślij na Discord</button>\n      <button type=\"button\" id=\"discord-cancel-btn\" class=\"btn-cancel\">Zamknij</button>\n    </div>\n  </div>\n</div>\n\n<script>\nconst TOKEN_KEY = 'forge-dkg-leader-token';\nconst CACHE_KEY = 'forge-dkg-leader-dash';\nconst CACHE_MAX_MS = 24 * 60 * 60 * 1000;\nconst SECTION_HSL = {\n  'Kuźnia': [212, 78],\n  'Zwierzaki': [28, 92],\n  'Umiejętności': [128, 52],\n  'Wierzchowce': [48, 95],\n  'Darowizny': [168, 48],\n  'Technologie': [268, 62],\n  'Łącznie': [45, 92]\n};\nconst SECTION_ICON = {\n  'Kuźnia': '🔨',\n  'Zwierzaki': '🐾',\n  'Umiejętności': '📘',\n  'Wierzchowce': '🐎',\n  'Darowizny': '🧪',\n  'Technologie': '⚙️',\n  'Łącznie': '🏆'\n};\nconst RESOURCE_LIST = [\n  [3, 'Młotki', 'Kuźnia'],\n  [7, 'Skorupki', 'Zwierzaki'],\n  [9, 'Zwierzaki do połączenia', 'Zwierzaki'],\n  [13, 'Kupony umiejętności', 'Umiejętności'],\n  [18, 'Klucze do wierzchowców', 'Wierzchowce'],\n  [21, 'Wierzchowce do połączenia', 'Wierzchowce'],\n  [24, 'Fiolki', 'Darowizny'],\n  [25, 'Kryształy', 'Darowizny']\n];\nconst DISCORD_TITLES = {\n  notToday: 'Przypomnienie: brak dzisiejszego wpisu',\n  inactive3: 'Przypomnienie: brak wpisu 3+ dni',\n  inactive5: 'Przypomnienie: brak wpisu 5+ dni',\n  inactive7: 'Pilne przypomnienie: brak wpisu 7+ dni',\n  points: 'Potencjał punktowy klanu',\n  resources: 'Liczby zasobów klanu',\n  trends: 'Trendy tygodniowe klanu'\n};\n\nconst $ = id => document.getElementById(id);\nconst remote = typeof google !== 'undefined' && Boolean(google.script && google.script.run);\nconst fmtInt = v => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(Math.round(Number(v) || 0));\nconst fmtNum = v => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 }).format(Number(v) || 0);\nconst fmtDelta = v => (v > 0 ? '+' : '') + fmtInt(v);\nconst hsl = (section, l) => {\n  const [h, s] = SECTION_HSL[section] || [0, 0];\n  return 'hsl(' + h + ',' + s + '%,' + l + '%)';\n};\nconst rankMedal = r => r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : String(r);\nconst wpisWord = n => n === 1 ? ' wpis' : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? ' wpisy' : ' wpisów');\nconst dayWord = n => n === 1 ? 'dzień' : 'dni';\n\nlet token = '';\ntry { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (_) {}\nlet activeTab = 'activity';\nlet dashData = null;\nlet dashLoading = false;\nlet dashError = '';\nlet trendsData = null;\nlet trendsLoading = false;\nlet trendsError = '';\nlet selectedTrendCat = 'total';\nlet selectedGrowthCol = 3;\nlet selectedPctCol = 3;\nlet selectedDropCol = 3;\nlet activeDiscordKind = '';\nlet activeDiscordChannel = 'codziennik';\nlet discordSending = false;\n\nfunction isAuthError(err) {\n  const msg = String((err && err.message) || err || '');\n  return /PIN|autoryzacj|sesja wygas/i.test(msg);\n}\n\nfunction demoDashboard() {\n  return {\n    env: 'TEST',\n    isMondayWar: true,\n    webhookConfigured: true,\n    updatedAt: '2026-12-21 15:40',\n    totalPlayers: 6,\n    lastUpdates: [\n      { nick: 'Gracz_01', lastDate: '2026-12-21', lastTime: '14:15', count: 7, confirmed: false, daysSince: 0 },\n      { nick: 'Gracz_02', lastDate: '2026-12-21', lastTime: '11:02', count: 1, confirmed: false, daysSince: 0 },\n      { nick: 'Gracz_03', lastDate: '2026-12-19', lastTime: '20:40', count: 8, confirmed: true, daysSince: 2 },\n      { nick: 'Gracz_04', lastDate: '2026-12-17', lastTime: '09:00', count: 3, confirmed: false, daysSince: 4 },\n      { nick: 'Gracz_05', lastDate: '2026-12-15', lastTime: '18:05', count: 8, confirmed: true, daysSince: 6 },\n      { nick: 'Gracz_06', lastDate: '', lastTime: '', count: null, confirmed: null, daysSince: null }\n    ],\n    today: [\n      { nick: 'Gracz_01', lastTime: '14:15', hasDiscordId: true },\n      { nick: 'Gracz_02', lastTime: '11:02', hasDiscordId: true }\n    ],\n    notToday: [\n      { nick: 'Gracz_06', daysSince: 9, lastDate: '2026-12-12', hasDiscordId: true },\n      { nick: 'Gracz_05', daysSince: 6, lastDate: '2026-12-15', hasDiscordId: true },\n      { nick: 'Gracz_04', daysSince: 4, lastDate: '2026-12-17', hasDiscordId: false },\n      { nick: 'Gracz_03', daysSince: 2, lastDate: '2026-12-19', hasDiscordId: true }\n    ],\n    notReady: [\n      { nick: 'Gracz_03', warCount: 0, hasDiscordId: true },\n      { nick: 'Gracz_04', warCount: 0, hasDiscordId: false },\n      { nick: 'Gracz_05', warCount: 0, hasDiscordId: true },\n      { nick: 'Gracz_06', warCount: 0, hasDiscordId: true }\n    ],\n    inactive3: [\n      { nick: 'Gracz_06', daysSince: 9, lastDate: '2026-12-12', hasDiscordId: true },\n      { nick: 'Gracz_05', daysSince: 6, lastDate: '2026-12-15', hasDiscordId: true },\n      { nick: 'Gracz_04', daysSince: 4, lastDate: '2026-12-17', hasDiscordId: false }\n    ],\n    inactive5: [\n      { nick: 'Gracz_06', daysSince: 9, lastDate: '2026-12-12', hasDiscordId: true },\n      { nick: 'Gracz_05', daysSince: 6, lastDate: '2026-12-15', hasDiscordId: true }\n    ],\n    inactive7: [\n      { nick: 'Gracz_06', daysSince: 9, lastDate: '2026-12-12', hasDiscordId: true }\n    ],\n    summary: {\n      confirmedWeekText: 'Potwierdzono w tygodniu: 2/6',\n      totalPoints: 12450000,\n      categories: [\n        { section: 'Kuźnia', points: 1200000, top5Share: 0.35, items: [{ label: 'Młotki', value: 180000 }] },\n        { section: 'Umiejętności', points: 2450000, top5Share: 0.42, items: [{ label: 'Kupony', value: 320000 }] },\n        { section: 'Wierzchowce', points: 4800000, top5Share: 0.31, items: [{ label: 'Klucze', value: 125000 }, { label: 'Do połączenia', value: 240 }] },\n        { section: 'Zwierzaki', points: 3995000, top5Share: 0.38, items: [{ label: 'Skorupki', value: 94000 }, { label: 'Do połączenia', value: 1850 }] },\n        { section: 'Darowizny', points: 5000, top5Share: 0.51, items: [{ label: 'Fiolki', value: 1400 }, { label: 'Kryształy', value: 220 }] }\n      ],\n      allClanResources: { 3: 320000, 7: 165000, 9: 3100, 13: 540000, 18: 210000, 21: 420, 24: 2600, 25: 410 }\n    },\n    discordPreview: {\n      notToday: { content: '<@100000000000000006> <@100000000000000005> <@100000000000000003>', embeds: [{ title: '[TEST] ⏳ Dzisiaj jeszcze brak wpisu', color: 0xf5b82e, description: 'DEMO · Dzisiaj wpisało 2/6 graczy.', fields: [{ name: '📋 Brak dzisiejszego wpisu (4 / 6)', value: '`Gracz_06`, `Gracz_05`, `Gracz_04`, `Gracz_03`' }], footer: { text: 'DeathKing · DKG · Dzisiejsze przypomnienie' } }], mentionCount: 3, skippedNoPing: ['Gracz_04'] },\n      inactive3: { content: '<@100000000000000006> <@100000000000000005>', embeds: [{ title: '[TEST] ⏰ Przypomnienie · brak wpisu od 3+ dni', color: 0xf5b82e, description: 'DEMO · Brak wpisu 3+ dni: 3 os.', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 2, skippedNoPing: ['Gracz_04'] },\n      inactive5: { content: '<@100000000000000006> <@100000000000000005>', embeds: [{ title: '[TEST] ⚠️ Przypomnienie · brak wpisu od 5+ dni', color: 0xe68a2e, description: 'DEMO · Brak wpisu 5+ dni: 2 os.', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 2, skippedNoPing: [] },\n      inactive7: { content: '<@100000000000000006>', embeds: [{ title: '[TEST] 🚨 Przypomnienie · brak wpisu od 7+ dni', color: 0xe2474b, description: 'DEMO · Brak wpisu 7+ dni: 1 os.', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 1, skippedNoPing: [] },\n      points: { content: '', embeds: [{ title: '[TEST] 🏆 Potencjał punktowy klanu', color: 0xf5b82e, description: 'DEMO · Potencjał klanu: **12 450 000 pkt**', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 0, skippedNoPing: [] },\n      resources: { content: '', embeds: [{ title: '[TEST] 📦 Skarbiec klanu na dzisiaj', color: 0x1f9bf0, description: 'DEMO · Zasoby klanu', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 0, skippedNoPing: [] }\n    }\n  };\n}\n\nfunction demoTrends() {\n  return {\n    updatedAt: '2026-12-21 15:40',\n    weeklyNote: 'Dane podglądowe (tryb lokalny).',\n    weekly: [\n      { label: '14.12 · 4 os.', isCurrent: false, total: 11200000, categories: { 'Kuźnia': 1000000 }, resources: { 'Kuźnia': [{ label: 'Młotki', value: 150000 }] } },\n      { label: 'Bieżący · 2 os.', isCurrent: true, total: 12450000, categories: { 'Kuźnia': 1200000 }, resources: { 'Kuźnia': [{ label: 'Młotki', value: 180000 }] } }\n    ],\n    overview: [\n      { label: 'Kuźnia · poziom', section: 'Kuźnia', unit: '', count: 6, avg: 31.5, median: 32, max: 35, maxNick: 'Gracz_01' }\n    ],\n    growthByCol: { 3: [{ rank: 1, nick: 'Gracz_01', gain: 12000, entries: 3 }] },\n    pctGrowthByCol: { 3: [{ rank: 1, nick: 'Gracz_01', pct: 18.5, gain: 12000, baseVal: 65000, entries: 3 }] },\n    pctMinBaseByCol: { 3: 3000 },\n    dropByCol: { 3: [] },\n    discordPreview: {\n      trends: { content: '', embeds: [{ title: '[TEST] 📈 Trendy tygodniowe klanu', color: 0x1f9bf0, description: 'DEMO · 12 450 000 pkt (+1 250 000 pkt)', fields: [], footer: { text: 'DeathKing · DKG' } }], mentionCount: 0, skippedNoPing: [] }\n    }\n  };\n}\n\nfunction request(fn, ...args) {\n  if (!remote) {\n    return new Promise((resolve, reject) => {\n      setTimeout(() => {\n        if (fn === 'leaderWWWLoguj') return resolve({ ok: true, token: 'demo-token', env: 'TEST' });\n        if (fn === 'leaderWWWDashboard') return resolve(demoDashboard());\n        if (fn === 'leaderWWWTrendy') return resolve(demoTrends());\n        if (fn === 'leaderWWWSendDiscord') return resolve({ ok: true, sentChunks: 1, mentionCount: 0, channel: args[1] || 'codziennik' });\n        reject(new Error('Nieznana funkcja: ' + fn));\n      }, 150);\n    });\n  }\n  return new Promise((resolve, reject) => {\n    const runner = google.script.run.withSuccessHandler(resolve).withFailureHandler(reject);\n    if (fn === 'leaderWWWLoguj') runner.leaderWWWLoguj(args[0]);\n    else if (fn === 'leaderWWWDashboard') runner.leaderWWWDashboard(token);\n    else if (fn === 'leaderWWWTrendy') runner.leaderWWWTrendy(token);\n    else if (fn === 'leaderWWWSendDiscord') runner.leaderWWWSendDiscord(token, args[0], args[1] || 'codziennik');\n    else reject(new Error('Nieznana funkcja: ' + fn));\n  });\n}\n\n// Ostatni odczyt trzymany w przeglądarce, żeby tabele były od razu po wejściu.\n// Bez podglądów Discorda (zawierają ID graczy); wysyłka i tak pobiera świeże dane.\nfunction saveDashCache(data) {\n  if ($('app-main').hidden) return;\n  try {\n    const { discordPreview, ...rest } = data;\n    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: rest }));\n  } catch (_) {}\n}\n\nfunction readDashCache() {\n  try {\n    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');\n    return c && c.data && Date.now() - c.savedAt < CACHE_MAX_MS ? c.data : null;\n  } catch (_) {\n    return null;\n  }\n}\n\nfunction lockApp(message) {\n  try { localStorage.removeItem(CACHE_KEY); } catch (_) {}\n  token = '';\n  try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}\n  dashData = null;\n  trendsData = null;\n  $('app-main').hidden = true;\n  $('main-tabs').hidden = true;\n  $('logout').hidden = true;\n  $('env-badge').hidden = true;\n  $('pin-gate').hidden = false;\n  $('pin-err').textContent = message || '';\n  $('pin-input').value = '';\n}\n\nfunction unlockApp(env) {\n  $('pin-gate').hidden = true;\n  $('app-main').hidden = false;\n  $('main-tabs').hidden = false;\n  $('logout').hidden = false;\n  updateEnvBadge(env);\n  setTab(activeTab);\n  loadDashboard(true);\n}\n\nfunction updateEnvBadge(env) {\n  const badge = $('env-badge');\n  const label = String(env || 'TEST').toUpperCase();\n  badge.textContent = label === 'PRD' ? 'PRD' : 'TRYB TEST';\n  badge.className = 'env-badge' + (label === 'PRD' ? ' prd' : '');\n  badge.hidden = false;\n}\n\nfunction setTab(next) {\n  activeTab = next;\n  $('tab-activity').setAttribute('aria-pressed', String(next === 'activity'));\n  $('tab-updates').setAttribute('aria-pressed', String(next === 'updates'));\n  $('tab-messages').setAttribute('aria-pressed', String(next === 'messages'));\n  $('tab-summary').setAttribute('aria-pressed', String(next === 'summary'));\n  $('tab-trends').setAttribute('aria-pressed', String(next === 'trends'));\n  // Aktywność, Wpisy i Wiadomości dzielą odświeżanie oraz stany ładowania.\n  $('activity-view').hidden = !['activity', 'updates', 'messages'].includes(next);\n  ['activity', 'updates', 'messages'].forEach(name => { $('pane-' + name).hidden = next !== name; });\n  $('summary-view').hidden = next !== 'summary';\n  $('trends-view').hidden = next !== 'trends';\n  if (next === 'trends' && !trendsData && !trendsLoading) loadTrends(false);\n}\n\nfunction renderPlayerChips(container, list, mode) {\n  container.replaceChildren();\n  if (!list || !list.length) {\n    const p = document.createElement('p');\n    p.className = 'empty-note';\n    p.textContent = mode === 'today' ? 'Nikt jeszcze dzisiaj nie wpisał danych.' : 'Brak graczy w tej grupie — świetna robota!';\n    container.append(p);\n    return;\n  }\n  list.forEach(item => {\n    const chip = document.createElement('span');\n    chip.className = 'chip';\n    if (mode === 'inactive3' || mode === 'war') chip.classList.add('late');\n    else if (mode === 'inactive5') chip.classList.add('very-late');\n    else if (mode === 'inactive7') chip.classList.add('critical');\n\n    const name = document.createElement('span');\n    name.textContent = item.nick;\n    chip.append(name);\n\n    const meta = document.createElement('span');\n    meta.className = 'meta';\n    if (mode === 'today') {\n      meta.textContent = item.lastTime || '';\n    } else if (mode === 'war') {\n      meta.textContent = item.warCount + '/8';\n    } else {\n      meta.textContent = typeof item.daysSince === 'number' ? (item.daysSince + ' ' + dayWord(item.daysSince)) : 'brak wpisu';\n    }\n    if (meta.textContent) chip.append(meta);\n\n    if (mode !== 'today' && !item.hasDiscordId) {\n      const np = document.createElement('span');\n      np.className = 'noping';\n      np.textContent = 'bez DC ID';\n      chip.append(np);\n    }\n    container.append(chip);\n  });\n}\n\n// Pierwsze kliknięcie: A–Z, najnowsze, potwierdzone, najwięcej zasobów; kolejne odwraca.\nconst SORT_COLUMNS = {\n  name: { label: 'Gracz', first: 1, value: p => p.nick.toLowerCase() },\n  last: { label: 'Ostatnio', first: -1, value: p => p.lastDate ? p.lastDate + ' ' + (p.lastTime || '') : null },\n  full: { label: 'Cały stan', first: -1, value: p => p.confirmed === null ? null : Number(p.confirmed) },\n  count: { label: 'Zasoby', first: -1, value: p => p.count }\n};\nlet updatesSort = { key: 'name', dir: 1 };\n\n// Brak danych zawsze na końcu; przy remisie zostaje kolejność alfabetyczna.\nfunction sortUpdates(list) {\n  const value = SORT_COLUMNS[updatesSort.key].value;\n  return list.slice().sort((a, b) => {\n    const x = value(a), y = value(b);\n    if (x === null || y === null) return x === y ? 0 : (x === null ? 1 : -1);\n    if (x === y) return 0;\n    const cmp = typeof x === 'string' ? x.localeCompare(y, 'pl') : x - y;\n    return cmp * updatesSort.dir;\n  });\n}\n\n// Filtr po kolorze: null = wszyscy. Gracze bez żadnego wpisu nie mają koloru.\nlet updatesAge = null;\nconst ageOf = p => typeof p.daysSince === 'number' ? Math.min(p.daysSince, 4) : null;\n\nfunction renderLastUpdates(list) {\n  const body = $('last-updates-body');\n  body.textContent = '';\n  const shown = updatesAge === null ? list : list.filter(p => ageOf(p) === updatesAge);\n  $('age-count').textContent = updatesAge === null ? '' : 'Pokazano ' + shown.length + ' z ' + list.length + ' graczy.';\n  sortUpdates(shown).forEach(p => {\n    const tr = document.createElement('tr');\n    const when = p.lastDate\n      ? p.lastDate.slice(8, 10) + '.' + p.lastDate.slice(5, 7) + (p.lastTime ? ' ' + p.lastTime : '')\n      : 'brak';\n    const full = p.confirmed === null ? '—' : p.confirmed ? '✅' : '❌';\n    const age = typeof p.daysSince === 'number' ? 'age-' + Math.min(p.daysSince, 4) : '';\n    [p.nick, when, full, p.count === null ? '—' : p.count + '/8'].forEach((text, col) => {\n      const td = document.createElement('td');\n      if (age && col < 2) td.className = age;\n      td.textContent = text;\n      tr.append(td);\n    });\n    body.append(tr);\n  });\n}\n\nfunction renderDashboard() {\n  const hasData = Boolean(dashData);\n  $('dash-loading').hidden = !dashLoading || hasData;\n  $('dash-error').hidden = !dashError || dashLoading;\n  $('dash-error-msg').textContent = dashError;\n  $('dash-refresh').disabled = dashLoading;\n  $('summary-refresh').disabled = dashLoading;\n  $('activity-content').hidden = !hasData;\n  $('summary-content').hidden = !hasData;\n  if (!hasData) return;\n\n  updateEnvBadge(dashData.env);\n  const stamp = 'Odczyt: ' + (dashData.updatedAt || '—') + (dashLoading ? ' · odświeżam…' : '');\n  $('dash-updated').textContent = stamp;\n  $('summary-updated').textContent = stamp;\n\n  const total = dashData.totalPlayers || 0;\n  const todayList = dashData.today || [];\n  const notTodayList = dashData.notToday || [];\n  const i3 = dashData.inactive3 || [];\n  const i5 = dashData.inactive5 || [];\n  const i7 = dashData.inactive7 || [];\n\n  const kpis = $('activity-kpis');\n  kpis.replaceChildren();\n  [\n    ['ok', todayList.length + '/' + total, 'Dzisiaj'],\n    ['warn', String(notTodayList.length), 'Brak dziś'],\n    ['warn', String(i3.length), '3+ dni bez wpisu'],\n    ['orange', String(i5.length), '5+ dni bez wpisu'],\n    ['red', String(i7.length), '7+ dni bez wpisu']\n  ].forEach(([cls, num, lbl]) => {\n    const box = document.createElement('div');\n    box.className = 'kpi ' + cls;\n    const n = document.createElement('div');\n    n.className = 'n';\n    n.textContent = num;\n    const l = document.createElement('div');\n    l.className = 'l';\n    l.textContent = lbl;\n    box.append(n, l);\n    kpis.append(box);\n  });\n\n  $('today-sub').textContent = todayList.length + ' z ' + total + ' graczy uzupełniło dziś dane.';\n  const war = Boolean(dashData.isMondayWar);\n  const notReadyList = dashData.notReady || [];\n  $('not-today-title').textContent = war ? '⚔️ Jeszcze niegotowi przed wojną' : '⏳ Dzisiaj NIE wpisali się';\n  $('not-today-sub').textContent = war\n    ? notReadyList.length + ' z ' + total + ' graczy bez potwierdzenia i z mniej niż 5/8 zasobów od pon. 01:00.'\n    : notTodayList.length + ' z ' + total + ' graczy nie wpisało jeszcze dziś danych.';\n  $('inactive3-sub').textContent = i3.length + ' graczy nie wpisało się od co najmniej 3 dni (łącznie z 5+ i 7+).';\n  $('inactive5-sub').textContent = i5.length + ' graczy nie wpisało się od co najmniej 5 dni (łącznie z 7+).';\n  $('inactive7-sub').textContent = i7.length + ' graczy nie wpisało się od co najmniej 7 dni.';\n\n  renderLastUpdates(dashData.lastUpdates || []);\n  renderPlayerChips($('today-list'), todayList, 'today');\n  renderPlayerChips($('not-today-list'), war ? notReadyList : notTodayList, war ? 'war' : 'inactive3');\n  renderPlayerChips($('inactive3-list'), i3, 'inactive3');\n  renderPlayerChips($('inactive5-list'), i5, 'inactive5');\n  renderPlayerChips($('inactive7-list'), i7, 'inactive7');\n\n  // Punkty i zasoby\n  const sum = dashData.summary || {};\n  $('points-sub').textContent = sum.confirmedWeekText || 'Bieżący tydzień · Panel lidera';\n  $('points-total').textContent = typeof sum.totalPoints === 'number' ? fmtInt(sum.totalPoints) + ' pkt' : 'Brak danych';\n\n  const pGrid = $('points-grid');\n  pGrid.replaceChildren();\n  const confirmedByLabel = {};\n  (sum.categories || []).forEach(cat => {\n    const card = document.createElement('div');\n    card.className = 'pm';\n    card.style.setProperty('--fc', hsl(cat.section, 68));\n    card.style.setProperty('--ft', hsl(cat.section, 96));\n    const title = document.createElement('div');\n    title.className = 'cat';\n    title.textContent = (SECTION_ICON[cat.section] || '') + ' ' + cat.section;\n    const pts = document.createElement('div');\n    pts.className = 'pts';\n    pts.textContent = typeof cat.points === 'number' ? fmtInt(cat.points) + ' pkt' : '—';\n    const sub = document.createElement('div');\n    sub.className = 'sub';\n    sub.textContent = typeof cat.top5Share === 'number'\n      ? ('Udział Top 5: ' + Math.round(cat.top5Share * 100) + '%')\n      : 'Brak udziału Top 5';\n    card.append(title, pts, sub);\n    pGrid.append(card);\n    (cat.items || []).forEach(it => {\n      confirmedByLabel[cat.section + ':' + it.label] = it.value;\n    });\n  });\n\n  $('resources-sub').textContent = 'Potwierdzone w tygodniu (Panel lidera) · poniżej cały klan (' + total + ' os.)';\n  const rGrid = $('resources-grid');\n  rGrid.replaceChildren();\n  const allClan = sum.allClanResources || {};\n  const labelMap = {\n    3: 'Kuźnia:Młotki',\n    7: 'Zwierzaki:Skorupki',\n    9: 'Zwierzaki:Do połączenia',\n    13: 'Umiejętności:Kupony',\n    18: 'Wierzchowce:Klucze',\n    21: 'Wierzchowce:Do połączenia',\n    24: 'Darowizny:Fiolki',\n    25: 'Darowizny:Kryształy'\n  };\n  RESOURCE_LIST.forEach(([col, label, sec]) => {\n    const box = document.createElement('div');\n    box.className = 'sm';\n    box.style.setProperty('--fc', hsl(sec, 68));\n    box.style.setProperty('--ft', hsl(sec, 96));\n    const confVal = confirmedByLabel[labelMap[col]];\n    const n = document.createElement('div');\n    n.className = 'n';\n    n.textContent = typeof confVal === 'number' ? fmtInt(confVal) : '—';\n    const l = document.createElement('div');\n    l.className = 'l';\n    l.textContent = (SECTION_ICON[sec] || '') + ' ' + label;\n    const all = document.createElement('div');\n    all.className = 'all';\n    all.textContent = 'Cały klan: ' + fmtInt(allClan[col] || 0);\n    box.append(n, l, all);\n    rGrid.append(box);\n  });\n}\n\nasync function loadDashboard(force) {\n  if (dashLoading) return;\n  if (!force && dashData) {\n    renderDashboard();\n    return;\n  }\n  if (!dashData) dashData = readDashCache();\n  dashLoading = true;\n  dashError = '';\n  renderDashboard();\n  try {\n    const res = await request('leaderWWWDashboard');\n    if (!res || res.error) throw new Error((res && res.error) || 'Nieprawidłowa odpowiedź serwera.');\n    dashData = res;\n    saveDashCache(res);\n  } catch (err) {\n    if (isAuthError(err)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    dashError = (err && err.message) ? err.message : 'Nie udało się odczytać danych.';\n  } finally {\n    dashLoading = false;\n    renderDashboard();\n  }\n}\n\nfunction populateTrendsSelects() {\n  const catSel = $('trends-cat-select');\n  if (catSel && !catSel.options.length) {\n    catSel.add(new Option('🏆 Łączny potencjał klanu', 'total'));\n    ['Kuźnia', 'Umiejętności', 'Wierzchowce', 'Zwierzaki', 'Darowizny'].forEach(sec => {\n      catSel.add(new Option((SECTION_ICON[sec] || '') + ' ' + sec, sec));\n    });\n    catSel.value = selectedTrendCat;\n  }\n  [['trends-growth-select', selectedGrowthCol], ['trends-pct-select', selectedPctCol], ['trends-drop-select', selectedDropCol]].forEach(([id, val]) => {\n    const sel = $(id);\n    if (sel && !sel.options.length) {\n      RESOURCE_LIST.forEach(([col, lbl, sec]) => {\n        sel.add(new Option((SECTION_ICON[sec] || '') + ' ' + lbl, String(col)));\n      });\n      sel.value = String(val);\n    }\n  });\n}\n\nfunction renderTrendsView() {\n  const hasData = Boolean(trendsData);\n  $('trends-updated').textContent = hasData && trendsData.updatedAt\n    ? 'Trendy klanu · odczyt: ' + trendsData.updatedAt + (trendsLoading ? ' · odświeżam…' : '')\n    : 'Dane z Trendy zasobów i Historii wpisów';\n  $('trends-refresh').disabled = trendsLoading;\n  $('trends-loading').hidden = !trendsLoading || hasData;\n  $('trends-error').hidden = !trendsError || trendsLoading;\n  $('trends-error-msg').textContent = trendsError;\n  $('trends-content').hidden = !hasData;\n  if (!hasData) return;\n\n  populateTrendsSelects();\n  $('trends-cat-select').value = selectedTrendCat;\n  $('trends-growth-select').value = String(selectedGrowthCol);\n  $('trends-pct-select').value = String(selectedPctCol);\n  $('trends-drop-select').value = String(selectedDropCol);\n\n  const isTotal = selectedTrendCat === 'total';\n  const weekly = Array.isArray(trendsData.weekly) ? trendsData.weekly : [];\n  const pts = weekly.map(w => ({\n    label: w.label,\n    isCurrent: Boolean(w.isCurrent),\n    val: isTotal\n      ? (typeof w.total === 'number' ? w.total : null)\n      : (w.categories && typeof w.categories[selectedTrendCat] === 'number' ? w.categories[selectedTrendCat] : null),\n    resItems: (!isTotal && w.resources && Array.isArray(w.resources[selectedTrendCat])) ? w.resources[selectedTrendCat] : null\n  })).filter(p => p.val !== null);\n\n  const metaEl = $('trends-chart-meta');\n  if (pts.length >= 2) {\n    const prev = pts[pts.length - 2].val;\n    const last = pts[pts.length - 1].val;\n    const diff = last - prev;\n    const pct = prev > 0 ? new Intl.NumberFormat('pl-PL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(diff / prev) : '';\n    metaEl.textContent = 'Ostatni punkt: ' + fmtInt(last) + ' pkt (' + fmtDelta(diff) + (pct ? ' · ' + pct : '') + ' vs poprzedni)';\n  } else if (pts.length === 1) {\n    metaEl.textContent = 'Ostatni punkt: ' + fmtInt(pts[0].val) + ' pkt';\n  } else {\n    metaEl.textContent = 'Brak punktów do wyświetlenia.';\n  }\n\n  const svg = $('trends-chart');\n  const NS = 'http://www.w3.org/2000/svg';\n  svg.replaceChildren();\n  const W = 640, H = 230, padL = 78, padR = 26, padT = 18, padB = 34;\n  const plotW = W - padL - padR;\n  const plotH = H - padT - padB;\n  const el = (tag, attrs) => {\n    const node = document.createElementNS(NS, tag);\n    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));\n    return node;\n  };\n  if (!pts.length) {\n    const t = el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: '#626675', 'font-size': 14, 'font-weight': 600 });\n    t.textContent = 'Brak historycznych danych tygodniowych.';\n    svg.append(t);\n  } else {\n    const vals = pts.map(p => p.val);\n    let minV = Math.min(...vals), maxV = Math.max(...vals);\n    if (minV === maxV) {\n      const pad = Math.max(100, Math.round(Math.abs(maxV) * 0.1));\n      minV = Math.max(0, minV - pad);\n      maxV = maxV + pad;\n    } else {\n      const span = maxV - minV;\n      minV = Math.max(0, minV - span * 0.12);\n      maxV = maxV + span * 0.1;\n    }\n    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV || 1)) * plotH;\n    const xOf = idx => pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;\n    const secKey = isTotal ? 'Łącznie' : selectedTrendCat;\n    const strokeClr = hsl(secKey, 42);\n    const fillClr = hsl(secKey, 82);\n\n    for (let g = 0; g <= 4; g++) {\n      const frac = g / 4;\n      const y = padT + plotH * frac;\n      const tickVal = maxV - (maxV - minV) * frac;\n      svg.append(el('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: g === 4 ? '#aeb4c5' : '#eceef4', 'stroke-width': 1 }));\n      const lbl = el('text', { x: padL - 6, y: y + 4, 'text-anchor': 'end', fill: '#626675', 'font-size': 10.5, 'font-weight': 600 });\n      lbl.textContent = fmtInt(tickVal);\n      svg.append(lbl);\n    }\n\n    const coords = pts.map((p, i) => [xOf(i), yOf(p.val)]);\n    if (coords.length >= 2) {\n      const baseLineY = padT + plotH;\n      const areaD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ') +\n        ' L ' + coords[coords.length - 1][0].toFixed(1) + ' ' + baseLineY +\n        ' L ' + coords[0][0].toFixed(1) + ' ' + baseLineY + ' Z';\n      svg.append(el('path', { d: areaD, fill: fillClr, opacity: 0.42 }));\n      const lineD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ');\n      svg.append(el('path', { d: lineD, fill: 'none', stroke: strokeClr, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));\n    }\n    pts.forEach((p, idx) => {\n      const [cx, cy] = coords[idx];\n      const dot = el('circle', {\n        cx: cx.toFixed(1), cy: cy.toFixed(1), r: p.isCurrent ? 7 : 5.5,\n        fill: p.isCurrent ? '#f5b82e' : '#ffffff', stroke: strokeClr, 'stroke-width': 3\n      });\n      const ttl = document.createElementNS(NS, 'title');\n      ttl.textContent = p.label + ': ' + fmtInt(p.val) + ' pkt';\n      dot.append(ttl);\n      svg.append(dot);\n      const anchor = pts.length === 1 ? 'middle' : idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle';\n      const dt = el('text', { x: cx.toFixed(1), y: H - 10, 'text-anchor': anchor, fill: '#464a57', 'font-size': 11, 'font-weight': 650 });\n      dt.textContent = p.label.split(' · ')[0];\n      svg.append(dt);\n    });\n  }\n\n  const wHeadRow = document.createElement('tr');\n  (isTotal ? ['Tydzień', 'Potencjał pkt', 'Zmiana'] : ['Tydzień', 'Potencjał pkt', 'Zmiana pkt', 'Liczba zasobu', 'Zmiana zasobu']).forEach(txt => {\n    const th = document.createElement('th');\n    th.textContent = txt;\n    wHeadRow.append(th);\n  });\n  $('trends-weekly-head').replaceChildren(wHeadRow);\n\n  const wBody = $('trends-weekly-body');\n  wBody.replaceChildren();\n  for (let i = pts.length - 1; i >= 0; i--) {\n    const p = pts[i];\n    const diff = i > 0 ? p.val - pts[i - 1].val : null;\n    const tr = document.createElement('tr');\n    const tdL = document.createElement('td');\n    tdL.textContent = p.label;\n    const tdV = document.createElement('td');\n    tdV.textContent = fmtInt(p.val) + ' pkt';\n    const tdD = document.createElement('td');\n    tdD.textContent = diff === null ? '—' : fmtDelta(diff);\n    if (diff !== null) tdD.className = diff > 0 ? 'delta-up' : diff < 0 ? 'delta-down' : '';\n    tr.append(tdL, tdV, tdD);\n    if (!isTotal) {\n      const tdRes = document.createElement('td');\n      const tdResD = document.createElement('td');\n      const curItems = p.resItems || [];\n      const prevItems = (i > 0 && pts[i - 1].resItems) ? pts[i - 1].resItems : null;\n      if (!curItems.length) {\n        tdRes.textContent = '—';\n        tdResD.textContent = '—';\n      } else {\n        curItems.forEach((it, idx) => {\n          const line = document.createElement('div');\n          line.className = 'tr-res-line';\n          const valTxt = typeof it.value === 'number' ? fmtInt(it.value) : '—';\n          line.textContent = curItems.length > 1 ? (it.label + ': ' + valTxt) : (valTxt + ' ' + it.label);\n          tdRes.append(line);\n          const dLine = document.createElement('div');\n          dLine.className = 'tr-res-line';\n          const prevIt = prevItems && prevItems[idx];\n          if (prevIt && typeof it.value === 'number' && typeof prevIt.value === 'number') {\n            const rd = it.value - prevIt.value;\n            if (rd > 0) dLine.classList.add('delta-up');\n            else if (rd < 0) dLine.classList.add('delta-down');\n            const txt = fmtDelta(rd);\n            dLine.textContent = curItems.length > 1 ? (it.label + ': ' + txt) : txt;\n          } else {\n            dLine.textContent = '—';\n          }\n          tdResD.append(dLine);\n        });\n      }\n      tr.append(tdRes, tdResD);\n    }\n    wBody.append(tr);\n  }\n  $('trends-weekly-note').textContent = trendsData.weeklyNote || '';\n\n  const ovBox = $('trends-overview');\n  ovBox.replaceChildren();\n  (trendsData.overview || []).forEach(ov => {\n    const card = document.createElement('div');\n    card.className = 'tr-ov';\n    card.style.setProperty('--fc', hsl(ov.section, 68));\n    card.style.setProperty('--ft', hsl(ov.section, 96));\n    const lbl = document.createElement('div');\n    lbl.className = 'o-lbl';\n    lbl.textContent = (SECTION_ICON[ov.section] || '') + ' ' + ov.label;\n    const avg = document.createElement('div');\n    avg.className = 'o-avg';\n    avg.textContent = typeof ov.avg === 'number' ? fmtNum(ov.avg) + ov.unit : 'brak';\n    const sub = document.createElement('div');\n    sub.className = 'o-sub';\n    sub.textContent = ov.count\n      ? 'Med: ' + fmtNum(ov.median) + ov.unit + ' · Max: ' + fmtNum(ov.max) + ov.unit + (ov.maxNick ? ' (' + ov.maxNick + ')' : '') + ' · n=' + ov.count\n      : 'Brak danych w bazie';\n    card.append(lbl, avg, sub);\n    ovBox.append(card);\n  });\n\n  const renderDeltaList = (listEl, mapByCol, col, emptyText, isDrop) => {\n    listEl.replaceChildren();\n    const rows = (mapByCol && Array.isArray(mapByCol[col])) ? mapByCol[col] : [];\n    if (!rows.length) {\n      const empty = document.createElement('div');\n      empty.className = 'rk-empty';\n      empty.textContent = emptyText;\n      listEl.append(empty);\n      return;\n    }\n    rows.forEach((r, idx) => {\n      const li = document.createElement('li');\n      li.className = 'rk-row';\n      const left = document.createElement('div');\n      left.className = 'rk-left';\n      const rkEl = document.createElement('span');\n      rkEl.className = 'rk-rank';\n      rkEl.textContent = rankMedal(r.rank || idx + 1);\n      const nkEl = document.createElement('span');\n      nkEl.className = 'rk-nick';\n      nkEl.textContent = r.nick;\n      left.append(rkEl, nkEl);\n      const right = document.createElement('div');\n      right.className = 'rk-right';\n      const cntEl = document.createElement('span');\n      cntEl.className = 'rk-share';\n      cntEl.textContent = r.entries + wpisWord(r.entries);\n      const valEl = document.createElement('span');\n      valEl.className = 'rk-val ' + (isDrop ? 'delta-down' : 'delta-up');\n      valEl.textContent = (isDrop ? '-' : '+') + fmtInt(Math.abs(r.gain));\n      right.append(cntEl, valEl);\n      li.append(left, right);\n      listEl.append(li);\n    });\n  };\n  renderDeltaList($('trends-growth-list'), trendsData.growthByCol, selectedGrowthCol, 'Brak dodatnich przyrostów w ostatnich 7 dniach dla tego zasobu.', false);\n\n  const pctList = $('trends-pct-list');\n  pctList.replaceChildren();\n  const minBase = (trendsData.pctMinBaseByCol && trendsData.pctMinBaseByCol[selectedPctCol]) || 1;\n  $('trends-pct-note').textContent = 'Wzrost % z ostatnich 7 dni · próg bazowy min. ' + fmtInt(minBase);\n  const pctRows = (trendsData.pctGrowthByCol && Array.isArray(trendsData.pctGrowthByCol[selectedPctCol])) ? trendsData.pctGrowthByCol[selectedPctCol] : [];\n  if (!pctRows.length) {\n    const empty = document.createElement('div');\n    empty.className = 'rk-empty';\n    empty.textContent = 'Brak przyrostów spełniających próg bazowy w ostatnich 7 dniach.';\n    pctList.append(empty);\n  } else {\n    const fmtPct = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });\n    pctRows.forEach((r, idx) => {\n      const li = document.createElement('li');\n      li.className = 'rk-row';\n      const left = document.createElement('div');\n      left.className = 'rk-left';\n      const rkEl = document.createElement('span');\n      rkEl.className = 'rk-rank';\n      rkEl.textContent = rankMedal(r.rank || idx + 1);\n      const nkEl = document.createElement('span');\n      nkEl.className = 'rk-nick';\n      nkEl.textContent = r.nick;\n      left.append(rkEl, nkEl);\n      const right = document.createElement('div');\n      right.className = 'rk-right';\n      const infoEl = document.createElement('span');\n      infoEl.className = 'rk-share';\n      infoEl.textContent = '+' + fmtInt(r.gain) + ' · ' + r.entries + wpisWord(r.entries);\n      const valEl = document.createElement('span');\n      valEl.className = 'rk-val delta-up';\n      valEl.textContent = '+' + fmtPct.format(r.pct) + '%';\n      right.append(infoEl, valEl);\n      li.append(left, right);\n      pctList.append(li);\n    });\n  }\n  renderDeltaList($('trends-drop-list'), trendsData.dropByCol, selectedDropCol, 'Brak spadków w ostatnich 7 dniach dla tego zasobu.', true);\n}\n\nasync function loadTrends(force) {\n  if (trendsLoading) return;\n  if (!force && trendsData) {\n    renderTrendsView();\n    return;\n  }\n  trendsLoading = true;\n  trendsError = '';\n  renderTrendsView();\n  try {\n    const res = await request('leaderWWWTrendy');\n    if (!res || res.error) throw new Error((res && res.error) || 'Nieprawidłowa odpowiedź serwera.');\n    trendsData = res;\n  } catch (err) {\n    if (isAuthError(err)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    trendsError = (err && err.message) ? err.message : 'Nie udało się odczytać trendów.';\n  } finally {\n    trendsLoading = false;\n    renderTrendsView();\n  }\n}\n\nfunction getPreview(kind) {\n  if (kind === 'trends') {\n    return trendsData && trendsData.discordPreview ? trendsData.discordPreview.trends : null;\n  }\n  return dashData && dashData.discordPreview ? dashData.discordPreview[kind] : null;\n}\n\nfunction renderDiscordMarkdown(container, text) {\n  const lines = String(text || '').split('\\n');\n  const tokenRe = /(\\*\\*[^*]+\\*\\*|`[^`]+`|\\[[^\\]]+\\]\\(https:\\/\\/[^)\\s]+\\))/g;\n  lines.forEach((line, idx) => {\n    if (idx > 0) container.append(document.createElement('br'));\n    let last = 0;\n    let m;\n    tokenRe.lastIndex = 0;\n    while ((m = tokenRe.exec(line)) !== null) {\n      if (m.index > last) container.append(document.createTextNode(line.slice(last, m.index)));\n      const tok = m[0];\n      if (tok.startsWith('**') && tok.endsWith('**')) {\n        const el = document.createElement('strong');\n        el.textContent = tok.slice(2, -2);\n        container.append(el);\n      } else if (tok.startsWith('`') && tok.endsWith('`')) {\n        const el = document.createElement('code');\n        el.className = 'dc-code';\n        el.textContent = tok.slice(1, -1);\n        container.append(el);\n      } else if (tok.startsWith('[')) {\n        const lm = tok.match(/^\\[([^\\]]+)\\]\\(/);\n        const el = document.createElement('span');\n        el.className = 'dc-link';\n        el.textContent = lm ? lm[1] : tok;\n        container.append(el);\n      }\n      last = m.index + tok.length;\n    }\n    if (last < line.length) container.append(document.createTextNode(line.slice(last)));\n  });\n}\n\nfunction renderDiscordPreview(container, preview) {\n  container.replaceChildren();\n  if (!preview) {\n    container.textContent = 'Brak podglądu wiadomości.';\n    return;\n  }\n  if (preview.content) {\n    const pings = document.createElement('div');\n    pings.className = 'dc-pings';\n    pings.textContent = preview.content;\n    container.append(pings);\n  }\n  const embed = preview.embeds && preview.embeds[0];\n  if (!embed) return;\n  const card = document.createElement('div');\n  card.className = 'dc-embed';\n  if (typeof embed.color === 'number') {\n    card.style.borderLeftColor = '#' + embed.color.toString(16).padStart(6, '0');\n  }\n  if (embed.title) {\n    const t = document.createElement('div');\n    t.className = 'dc-title';\n    t.textContent = embed.title;\n    card.append(t);\n  }\n  if (embed.description) {\n    const d = document.createElement('div');\n    d.className = 'dc-desc';\n    renderDiscordMarkdown(d, embed.description);\n    card.append(d);\n  }\n  if (Array.isArray(embed.fields) && embed.fields.length) {\n    const wrap = document.createElement('div');\n    wrap.className = 'dc-fields' + (embed.fields.some(f => f.inline) ? ' has-inline' : '');\n    embed.fields.forEach(f => {\n      const box = document.createElement('div');\n      box.className = 'dc-field' + (f.inline ? ' inline' : ' full');\n      const nm = document.createElement('div');\n      nm.className = 'dc-field-name';\n      nm.textContent = f.name || '';\n      const vl = document.createElement('div');\n      vl.className = 'dc-field-val';\n      renderDiscordMarkdown(vl, f.value || '');\n      box.append(nm, vl);\n      wrap.append(box);\n    });\n    card.append(wrap);\n  }\n  if (embed.footer && embed.footer.text) {\n    const ft = document.createElement('div');\n    ft.className = 'dc-footer';\n    ft.textContent = embed.footer.text;\n    card.append(ft);\n  }\n  container.append(card);\n}\n\nlet discordOpenSeq = 0;\n\n// Świeży odczyt arkusza przed podglądem: ktoś mógł się wpisać po otwarciu panelu.\nasync function openDiscordModal(kind, channel) {\n  if (discordSending) return;\n  const seq = ++discordOpenSeq;\n  activeDiscordKind = '';\n  $('discord-modal-title').textContent = 'Discord';\n  $('discord-modal-meta').textContent = '';\n  $('discord-modal-preview').replaceChildren();\n  $('discord-modal-status').className = 'modal-status';\n  $('discord-modal-status').textContent = 'Odświeżam listę graczy…';\n  $('discord-send-btn').disabled = true;\n  $('discord-modal').hidden = false;\n\n  if (kind !== 'trends') {\n    try {\n      const res = await request('leaderWWWDashboard');\n      if (!res || res.error) throw new Error((res && res.error) || 'Nieprawidłowa odpowiedź serwera.');\n      if (seq !== discordOpenSeq) return;\n      dashData = res;\n      saveDashCache(res);\n      renderDashboard();\n    } catch (err) {\n      if (seq !== discordOpenSeq) return;\n      if (isAuthError(err)) {\n        closeDiscordModal();\n        lockApp('Sesja wygasła lub PIN został zmieniony.');\n        return;\n      }\n      $('discord-modal-status').className = 'modal-status err';\n      $('discord-modal-status').textContent = '❌ Nie udało się odświeżyć listy. Zamknij i spróbuj ponownie.';\n      return;\n    }\n  }\n  showDiscordPreview(kind, channel);\n}\n\nfunction showDiscordPreview(kind, channel) {\n  const preview = getPreview(kind);\n  activeDiscordKind = kind;\n  activeDiscordChannel = channel === 'important' ? 'important' : 'codziennik';\n  const chLabel = activeDiscordChannel === 'important' ? '#najważniejsze-info' : '#codziennik';\n  const title = kind === 'notToday' && dashData && dashData.isMondayWar\n    ? 'Przypomnienie przed wojną: brak gotowości'\n    : (DISCORD_TITLES[kind] || kind);\n  $('discord-modal-title').textContent = 'Discord (' + chLabel + ') · ' + title;\n  const envText = dashData && dashData.env === 'PRD' ? 'PRD' : 'TRYB TEST';\n  const parts = ['Kanał: ' + chLabel, 'Środowisko: ' + envText];\n  if (preview) {\n    parts.push('Oznaczeń <@ID>: ' + (preview.mentionCount || 0));\n    if (preview.skippedNoPing && preview.skippedNoPing.length) {\n      parts.push('Bez ID Discord: ' + preview.skippedNoPing.join(', '));\n    }\n  }\n  if (dashData && dashData.webhookConfigured === false) {\n    parts.push('⚠️ Webhook nie jest skonfigurowany w ScriptProperties');\n  }\n  $('discord-modal-meta').textContent = parts.join(' · ');\n  renderDiscordPreview($('discord-modal-preview'), preview);\n  $('discord-modal-status').textContent = '';\n  $('discord-modal-status').className = 'modal-status';\n  $('discord-send-btn').textContent = activeDiscordChannel === 'important' ? '🚨 Wyślij na #najważniejsze-info' : '🚀 Wyślij na #codziennik';\n  $('discord-send-btn').className = activeDiscordChannel === 'important' ? 'btn-discord btn-important' : 'btn-discord';\n  $('discord-send-btn').disabled = !preview || discordSending || (dashData && dashData.webhookConfigured === false);\n}\n\nfunction closeDiscordModal() {\n  if (discordSending) return;\n  discordOpenSeq++;\n  $('discord-modal').hidden = true;\n  activeDiscordKind = '';\n  activeDiscordChannel = 'codziennik';\n}\n\nasync function sendDiscordMessage() {\n  if (!activeDiscordKind || discordSending) return;\n  discordSending = true;\n  $('discord-send-btn').disabled = true;\n  $('discord-cancel-btn').disabled = true;\n  $('discord-modal-status').className = 'modal-status';\n  const chLabel = activeDiscordChannel === 'important' ? '#najważniejsze-info' : '#codziennik';\n  $('discord-modal-status').textContent = 'Wysyłam wiadomość na ' + chLabel + '…';\n  try {\n    const res = await request('leaderWWWSendDiscord', activeDiscordKind, activeDiscordChannel);\n    if (!res || res.error) throw new Error((res && res.error) || 'Wysyłka nie powiodła się.');\n    $('discord-modal-status').className = 'modal-status ok';\n    // Serwer liczy listę od nowa przy wysyłce, więc liczba oznaczeń może być mniejsza niż w podglądzie.\n    $('discord-modal-status').textContent = '✅ Wysłano na ' + chLabel + ' (' + (res.sentChunks || 1) + ' wiad., oznaczeń: ' + (res.mentionCount || 0) + ').';\n  } catch (err) {\n    if (isAuthError(err)) {\n      discordSending = false;\n      $('discord-cancel-btn').disabled = false;\n      closeDiscordModal();\n      lockApp('Sesja wygasła lub PIN został zmieniony.');\n      return;\n    }\n    $('discord-modal-status').className = 'modal-status err';\n    $('discord-modal-status').textContent = '❌ ' + ((err && err.message) || 'Błąd wysyłki na Discord.');\n    $('discord-send-btn').disabled = false;\n  } finally {\n    discordSending = false;\n    $('discord-cancel-btn').disabled = false;\n  }\n}\n\n$('pin-toggle').addEventListener('click', () => {\n  const inp = $('pin-input');\n  inp.type = inp.type === 'password' ? 'text' : 'password';\n});\n$('pin-form').addEventListener('submit', async e => {\n  e.preventDefault();\n  $('pin-err').textContent = '';\n  $('pin-submit').disabled = true;\n  try {\n    const res = await request('leaderWWWLoguj', $('pin-input').value);\n    if (!res || res.error) {\n      $('pin-err').textContent = (res && res.error) || 'Nieprawidłowy PIN lidera.';\n      return;\n    }\n    token = res.token || '';\n    try { localStorage.setItem(TOKEN_KEY, token); } catch (_) {}\n    unlockApp(res.env);\n  } catch (err) {\n    $('pin-err').textContent = (err && err.message) || 'Błąd logowania.';\n  } finally {\n    $('pin-submit').disabled = false;\n  }\n});\n$('logout').addEventListener('click', () => lockApp(''));\n$('tab-activity').addEventListener('click', () => setTab('activity'));\ndocument.querySelectorAll('[data-age]').forEach(btn => btn.addEventListener('click', () => {\n  const age = Number(btn.getAttribute('data-age'));\n  updatesAge = updatesAge === age ? null : age;\n  document.querySelectorAll('[data-age]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-age')) === updatesAge)));\n  renderLastUpdates((dashData && dashData.lastUpdates) || []);\n}));\ndocument.querySelectorAll('[data-sort]').forEach(btn => btn.addEventListener('click', () => {\n  const key = btn.getAttribute('data-sort');\n  updatesSort = { key, dir: updatesSort.key === key ? -updatesSort.dir : SORT_COLUMNS[key].first };\n  document.querySelectorAll('[data-sort]').forEach(b => {\n    const k = b.getAttribute('data-sort');\n    b.textContent = SORT_COLUMNS[k].label + (k === key ? (updatesSort.dir === 1 ? ' ▲' : ' ▼') : '');\n  });\n  renderLastUpdates((dashData && dashData.lastUpdates) || []);\n}));\n$('tab-updates').addEventListener('click', () => setTab('updates'));\n$('tab-messages').addEventListener('click', () => setTab('messages'));\n$('tab-summary').addEventListener('click', () => setTab('summary'));\n$('tab-trends').addEventListener('click', () => setTab('trends'));\n$('dash-refresh').addEventListener('click', () => loadDashboard(true));\n$('dash-retry').addEventListener('click', () => loadDashboard(true));\n$('summary-refresh').addEventListener('click', () => loadDashboard(true));\n$('trends-refresh').addEventListener('click', () => loadTrends(true));\n$('trends-retry').addEventListener('click', () => loadTrends(true));\n$('trends-cat-select').addEventListener('change', e => { selectedTrendCat = e.target.value; renderTrendsView(); });\n$('trends-growth-select').addEventListener('change', e => { selectedGrowthCol = Number(e.target.value); renderTrendsView(); });\n$('trends-pct-select').addEventListener('change', e => { selectedPctCol = Number(e.target.value); renderTrendsView(); });\n$('trends-drop-select').addEventListener('change', e => { selectedDropCol = Number(e.target.value); renderTrendsView(); });\n$('discord-send-btn').addEventListener('click', sendDiscordMessage);\n$('discord-cancel-btn').addEventListener('click', closeDiscordModal);\n$('discord-modal').addEventListener('click', e => {\n  if (e.target === $('discord-modal')) closeDiscordModal();\n});\ndocument.addEventListener('click', e => {\n  const btn = e.target && e.target.closest ? e.target.closest('[data-discord-kind]') : null;\n  if (btn) openDiscordModal(btn.getAttribute('data-discord-kind'), btn.getAttribute('data-discord-channel') || 'codziennik');\n});\n\nif (token || !remote) {\n  unlockApp('TEST');\n}\n</script>\n</body>\n</html>\n";
}
