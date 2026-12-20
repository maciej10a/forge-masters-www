const FORGE_WWW_ID = "TWOJE_ID_ARKUSZA";
const FORGE_WWW_PIN_KEY = "FORGE_WWW_PIN";
const FORGE_WWW_SALT_KEY = "FORGE_WWW_SALT";
const FORGE_WWW_PIN_FAILS_KEY = "forge_www_pin_fails";
const FORGE_WWW_KOMUNIKAT_ARKUSZ = "Konfiguracja formularza";
const FORGE_WWW_KOMUNIKAT_KOMORKA = "A15";
const FORGE_WWW_KOMUNIKAT_LIMIT = 500;
const FORGE_WWW_HOF_ARKUSZ = "Hall of Fame";

function doGet() {
  return HtmlService.createHtmlOutput(forgeWWWHtml_())
    .setTitle("Forge Masters · Aktualizacja klanu")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover");
}

function forgeWWWKonfigPin_() {
  const props = PropertiesService.getScriptProperties();
  const pin = String(props.getProperty(FORGE_WWW_PIN_KEY) || "").trim();
  if (!pin) return null;
  let salt = String(props.getProperty(FORGE_WWW_SALT_KEY) || "").trim();
  if (!salt) {
    salt = Utilities.getUuid();
    props.setProperty(FORGE_WWW_SALT_KEY, salt);
  }
  return { pin, salt };
}

function forgeWWWToken_(pin, salt) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ":" + pin, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(digest);
}

function forgeWWWAutoryzuj_(token) {
  const cfg = forgeWWWKonfigPin_();
  if (!cfg) return;
  const expected = forgeWWWToken_(cfg.pin, cfg.salt);
  if (typeof token !== "string" || token !== expected) {
    const blad = new Error("Wymagany aktualny PIN klanu.");
    blad.bladAutoryzacji = true;
    throw blad;
  }
}

function forgeWWWLoguj(pin) {
  const cfg = forgeWWWKonfigPin_();
  if (!cfg) return { ok: true, token: "" };
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get(FORGE_WWW_PIN_FAILS_KEY) || "0");
  if (fails >= 10) {
    return { error: "Zbyt wiele błędnych prób PIN. Odczekaj minutę." };
  }
  const wpis = String(pin || "").trim();
  if (!wpis || wpis !== cfg.pin) {
    cache.put(FORGE_WWW_PIN_FAILS_KEY, String(fails + 1), 60);
    return { error: "Nieprawidłowy PIN klanu." };
  }
  cache.remove(FORGE_WWW_PIN_FAILS_KEY);
  return { ok: true, token: forgeWWWToken_(cfg.pin, cfg.salt) };
}

function forgeWWWPlik_() {
  const aktywny = SpreadsheetApp.getActiveSpreadsheet();
  if (aktywny && aktywny.getId() !== FORGE_WWW_ID) throw new Error("Formularz działa wyłącznie na arkuszu produkcyjnym.");
  return aktywny || SpreadsheetApp.openById(FORGE_WWW_ID);
}

function forgeWWWStart(token, savedNick) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const baza = plik.getSheetById(ARKUSZE.gracze);
  if (savedNick === undefined) {
    const lista = baza.getRange(3, 1, 50, 1).getValues().flat();
    return lista
      .filter(nick => typeof nick === "string" && nick.trim() !== "")
      .sort((a, b) => a.localeCompare(b, "pl", { sensitivity: "base" }));
  }
  const wantNick = typeof savedNick === "string" ? savedNick : "";
  if (!wantNick) {
    const lista = baza.getRange(3, 1, 50, 1).getValues().flat();
    const nicks = lista
      .filter(nick => typeof nick === "string" && nick.trim() !== "")
      .sort((a, b) => a.localeCompare(b, "pl", { sensitivity: "base" }));
    return { nicks, state: null };
  }
  const maxCols = baza.getMaxColumns();
  const maxRows = baza.getMaxRows();
  if (maxCols < 31 || maxRows < 52) {
    const lista = baza.getRange(3, 1, 50, 1).getValues().flat();
    const nicks = lista
      .filter(nick => typeof nick === "string" && nick.trim() !== "")
      .sort((a, b) => a.localeCompare(b, "pl", { sensitivity: "base" }));
    return { nicks, state: null };
  }
  const block = baza.getRange(2, 1, 51, 31).getValues();
  const headers = block[0] || [];
  const rows = block.slice(1);
  const lista = rows.map(w => w[0]);
  const nicks = lista
    .filter(nick => typeof nick === "string" && nick.trim() !== "")
    .sort((a, b) => a.localeCompare(b, "pl", { sensitivity: "base" }));
  let state = null;
  const headersOk = headers[0] === "Nick" &&
    PARAMETRY.pola.every(pole => headers[pole.kolumna - 1] === pole.naglowek);
  if (headersOk) {
    const idx = lista.indexOf(wantNick);
    if (idx >= 0 && idx === lista.lastIndexOf(wantNick)) {
      const wiersz = rows[idx];
      state = {
        current: forgeWWWWartosci_(wiersz),
        confirmedAt: forgeWWWDataPotwierdzenia_(wiersz[30], plik.getSpreadsheetTimeZone()),
      };
    }
  }
  return { nicks, state };
}

function forgeWWWKomunikat(token) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const konfig = plik.getSheetByName(FORGE_WWW_KOMUNIKAT_ARKUSZ);
  if (!konfig) return { text: "" };
  const surowy = konfig.getRange(FORGE_WWW_KOMUNIKAT_KOMORKA).getDisplayValue();
  const tekst = String(surowy == null ? "" : surowy)
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, FORGE_WWW_KOMUNIKAT_LIMIT);
  return { text: tekst };
}

function forgeWWWCelKlanu_(plik, fallbackTotal) {
  const panel = plik.getSheetByName("Panel lidera");
  if (!panel) return null;
  const vals = panel.getRange("D5:G15").getValues();
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const cats = [num(vals[3][1]), num(vals[4][1]), num(vals[5][1]), num(vals[8][1]), num(vals[9][1])].filter(v => v !== null);
  const totalPoints = cats.length ? cats.reduce((acc, v) => acc + v, 0) : null;
  const rawConf = typeof vals[0][3] === "string" ? vals[0][3].trim() : "";
  const m = rawConf.match(/(\d+)\s*\/\s*(\d+)/);
  const confirmedCount = m ? Number(m[1]) : 0;
  const confirmedTotal = m ? Number(m[2]) : (fallbackTotal || 0);
  const confirmedPct = confirmedTotal > 0 ? Math.round((confirmedCount / confirmedTotal) * 100) : 0;
  const missingCount = Math.max(0, confirmedTotal - confirmedCount);

  let recordPoints = 0;
  const trendy = plik.getSheetByName("Trendy zasobów");
  if (trendy) {
    const tVals = trendy.getRange("B210:H216").getValues();
    for (let i = 0; i < 6; i++) {
      const label = tVals[i] && typeof tVals[i][0] === "string" ? tVals[i][0].trim() : "";
      const tot = tVals[i] ? num(tVals[i][6]) : null;
      if (label && tot !== null && tot > recordPoints) recordPoints = tot;
    }
  }
  const toRecord = (recordPoints > 0 && totalPoints !== null) ? (recordPoints - totalPoints) : null;
  return {
    confirmedCount,
    confirmedTotal,
    confirmedPct,
    missingCount,
    totalPoints,
    recordPoints,
    toRecord,
  };
}

function forgeWWWWkladWGotowosc_(calyStan, before, after) {
  if (!calyStan || before?.confirmedWeek !== false || after?.confirmedWeek !== true) return null;
  const parse = v => typeof v === "string" ? v.match(/(?:^|\D)(\d+)\s*\/\s*(\d+)(?!\d)/) : null;
  const b = parse(before.confirmedWeekText), a = parse(after.confirmedWeekText);
  if (!a || !b) return null;
  const previous = Number(b[1]), confirmedCount = Number(a[1]), confirmedTotal = Number(a[2]);
  if (![previous, confirmedCount, confirmedTotal].every(Number.isSafeInteger) || Number(b[2]) !== confirmedTotal || confirmedCount !== previous + 1 || confirmedCount > confirmedTotal) return null;
  return { confirmedCount, confirmedTotal };
}

function forgeWWWEfektZapisu_(nick, calyStan, beforeJa, afterJa) {
  if (!afterJa) return null;
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const bRank = (beforeJa && beforeJa.ranking) || {};
  const aRank = afterJa.ranking || {};
  const pointsBefore = num(bRank.overallPoints);
  const pointsAfter = num(aRank.overallPoints);
  const pointsDelta = (pointsBefore !== null && pointsAfter !== null) ? (pointsAfter - pointsBefore) : null;
  const overallRankBefore = num(bRank.overallRank);
  const overallRankAfter = num(aRank.overallRank);
  const overallRankDelta = (overallRankBefore !== null && overallRankAfter !== null && overallRankBefore > overallRankAfter)
    ? (overallRankBefore - overallRankAfter)
    : 0;

  const bCats = {};
  (bRank.categories || []).forEach(c => { bCats[c.section] = c; });
  const categoryMoves = [];
  (aRank.categories || []).forEach(c => {
    const prev = bCats[c.section];
    if (prev && typeof prev.rank === "number" && typeof c.rank === "number" && prev.rank > c.rank) {
      categoryMoves.push({
        section: c.section,
        icon: c.icon || "",
        beforeRank: prev.rank,
        afterRank: c.rank,
        delta: prev.rank - c.rank,
      });
    }
  });

  const hasBefore = Boolean(beforeJa && typeof beforeJa === "object");
  const hasBeforeAch = hasBefore && Array.isArray(beforeJa.achievements);
  const tierRank = { locked: 0, bronze: 1, silver: 2, gold: 3, epic: 4, legend: 5 };
  const bAch = {};
  if (hasBeforeAch) {
    beforeJa.achievements.forEach(a => { if (a && a.id) bAch[a.id] = a; });
  }
  const newBadges = [];
  if (hasBeforeAch) {
    (afterJa.achievements || []).forEach(a => {
      if (!a || !a.unlocked) return;
      const prev = bAch[a.id];
      if (!prev || !prev.unlocked) {
        newBadges.push({ id: a.id, icon: a.icon || "", title: a.title || "", tier: a.tier || "bronze", kind: "unlocked" });
      } else if ((tierRank[a.tier] || 0) > (tierRank[prev.tier] || 0)) {
        newBadges.push({ id: a.id, icon: a.icon || "", title: a.title || "", tier: a.tier || "bronze", kind: "upgraded" });
      }
    });
  }

  const hasBeforeBest = hasBefore && typeof beforeJa.bestStreakDays === "number";
  const prevBest = hasBeforeBest ? beforeJa.bestStreakDays : null;
  const isNewStreakRecord = Boolean(hasBeforeBest && typeof afterJa.bestStreakDays === "number" && afterJa.bestStreakDays > prevBest);
  const confirmedNow = Boolean(calyStan) || Boolean(hasBefore && afterJa.confirmedWeek && !beforeJa.confirmedWeek);
  return {
    nick: afterJa.nick || nick,
    pointsBefore,
    pointsAfter,
    pointsDelta,
    overallRankBefore,
    overallRankAfter,
    overallRankDelta,
    categoryMoves,
    newBadges,
    streakDays: afterJa.streakDays || 0,
    bestStreakDays: afterJa.bestStreakDays || 0,
    isNewStreakRecord,
    monthActiveDays: afterJa.monthActiveDays || 0,
    monthDayOf: afterJa.monthDayOf || 0,
    confirmedNow,
    clanContribution: forgeWWWWkladWGotowosc_(calyStan, beforeJa, afterJa),
  };
}

function forgeWWWPuls(token) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const strefa = plik.getSpreadsheetTimeZone();
  const baza = plik.getSheetById(ARKUSZE.gracze);
  const totalPlayers = baza
    ? baza.getRange(3, 1, 50, 1).getValues().filter(w => typeof w[0] === "string" && w[0].trim() !== "").length
    : 0;

  const teraz = forgeWWWParsujCzas_(new Date(), strefa);
  const todayIso = teraz ? teraz.isoDate : "";
  const nowMs = teraz ? teraz.ms : Date.now();
  const seenToday = {};
  let lastMs = null;
  let lastNick = "";
  let lastTime = "";

  const historia = plik.getSheetById(ARKUSZE.wpisy);
  if (historia) {
    const lastRow = historia.getLastRow();
    if (lastRow >= 2 && todayIso) {
      const startRow = Math.max(2, lastRow - 499);
      const vals = historia.getRange(startRow, 1, lastRow - startRow + 1, 3).getValues();
      for (let i = 0; i < vals.length; i++) {
        const nick = String(vals[i][2] || "").trim();
        if (!nick) continue;
        const ts = forgeWWWParsujCzas_(vals[i][0], strefa);
        if (!ts || ts.isoDate !== todayIso) continue;
        seenToday[nick.toLowerCase()] = true;
        if (lastMs === null || ts.ms >= lastMs) {
          lastMs = ts.ms;
          lastNick = nick;
          lastTime = ts.label.slice(11, 16);
        }
      }
    }
  }

  const nowD = new Date(nowMs);
  const dowMon0 = (nowD.getUTCDay() + 6) % 7;
  const isMondayWindow = (dowMon0 === 0 && nowD.getUTCHours() >= 1) || (dowMon0 === 1 && nowD.getUTCHours() < 3);
  const goal = isMondayWindow ? forgeWWWCelKlanu_(plik, totalPlayers) : null;

  return {
    todayCount: Object.keys(seenToday).length,
    totalPlayers,
    lastNick,
    lastTime,
    minutesAgo: lastMs !== null ? Math.max(0, Math.round((nowMs - lastMs) / 60000)) : null,
    isMondayWindow,
    goal,
  };
}

function forgeWWWHallOfFame_(plik, canonicalNicks) {
  const hof = plik.getSheetByName(FORGE_WWW_HOF_ARKUSZ);
  if (!hof) return { weeksCount: 0, weeks: [], standings: [], byNick: {} };
  const lastRow = hof.getLastRow();
  if (lastRow < 4) return { weeksCount: 0, weeks: [], standings: [], byNick: {} };

  const strefa = plik.getSpreadsheetTimeZone();
  const canonMap = {};
  (canonicalNicks || []).forEach(n => {
    if (typeof n === "string" && n.trim()) canonMap[n.trim().toLowerCase()] = n.trim();
  });

  const vals = hof.getRange(4, 1, lastRow - 3, 7).getValues();
  const weeks = [];
  const byNick = {};

  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    const rowTop5 = [];
    const seenInRow = {};
    for (let p = 1; p <= 5; p++) {
      const rawNick = typeof r[p] === "string" ? r[p].trim() : "";
      if (!rawNick) continue;
      const canon = canonMap[rawNick.toLowerCase()] || rawNick;
      if (seenInRow[canon]) continue;
      seenInRow[canon] = true;
      rowTop5.push({ place: p, nick: canon });
    }
    if (!rowTop5.length) continue;

    const rawWeek = r[0];
    let week = "";
    if (rawWeek instanceof Date || Object.prototype.toString.call(rawWeek) === "[object Date]") {
      if (Number.isFinite(rawWeek.getTime())) week = Utilities.formatDate(rawWeek, strefa, "dd.MM.yyyy");
    } else if (typeof rawWeek === "number" && Number.isFinite(rawWeek) && rawWeek > 25569) {
      const wd = new Date(Math.round((Math.floor(rawWeek) - 25569) * 86400000));
      week = Utilities.formatDate(wd, "UTC", "dd.MM.yyyy");
    } else if (typeof rawWeek === "string") {
      week = rawWeek.trim();
    }
    if (!week) week = "Tydzień " + (weeks.length + 1);
    const note = typeof r[6] === "string" ? r[6].trim() : "";
    weeks.push({ week, note, top5: rowTop5 });

    rowTop5.forEach(({ place, nick }) => {
      if (!byNick[nick]) {
        byNick[nick] = { nick, top5: 0, first: 0, second: 0, third: 0, fourth: 0, fifth: 0, lastWeek: "" };
      }
      const st = byNick[nick];
      st.top5 += 1;
      if (place === 1) st.first += 1;
      else if (place === 2) st.second += 1;
      else if (place === 3) st.third += 1;
      else if (place === 4) st.fourth += 1;
      else if (place === 5) st.fifth += 1;
      st.lastWeek = week;
    });
  }

  const standings = Object.values(byNick)
    .sort((a, b) =>
      (b.top5 - a.top5) ||
      (b.first - a.first) ||
      (b.second - a.second) ||
      (b.third - a.third) ||
      (b.fourth - a.fourth) ||
      a.nick.localeCompare(b.nick, "pl", { sensitivity: "base" })
    )
    .map((s, idx) => ({ rank: idx + 1, ...s }));

  return {
    weeksCount: weeks.length,
    weeks: weeks.slice().reverse(),
    standings,
    byNick,
  };
}

function forgeWWWGracz_(plik, nick) {
  const baza = plik.getSheetById(ARKUSZE.gracze);
  if (!baza || !pasujaNaglowkiParametrow_(baza)) problem_("Sprawdź układ zakładki Zasoby graczy.");
  const lista = baza.getRange(3, 1, 50, 1).getValues().flat();
  const wiersz = wybierzWierszParametrow_(lista, nick);
  return { baza, wiersz, zakres: baza.getRange(wiersz, 1, 1, 31), lista };
}

function forgeWWWWartosci_(wiersz) {
  return Object.fromEntries([...ZASOBY, ...PARAMETRY.pola].map(({ kolumna }) => [
    kolumna, typeof wiersz[kolumna - 1] === "number" ? wiersz[kolumna - 1] : "",
  ]));
}

function forgeWWWDataPotwierdzenia_(wartosc, strefa) {
  if (wartosc instanceof Date || Object.prototype.toString.call(wartosc) === "[object Date]") {
    return Utilities.formatDate(wartosc, strefa, "yyyy-MM-dd");
  }
  if (typeof wartosc === "string" && wartosc.trim()) return wartosc.trim();
  return "";
}

function forgeWWWStan(nick, token) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const { zakres } = forgeWWWGracz_(plik, nick);
  const wiersz = zakres.getValues()[0];
  return {
    current: forgeWWWWartosci_(wiersz),
    confirmedAt: forgeWWWDataPotwierdzenia_(wiersz[30], plik.getSpreadsheetTimeZone()),
  };
}

function forgeWWWPanelLidera_(plik) {
  const panel = plik.getSheetByName("Panel lidera");
  if (!panel) return null;
  const vals = panel.getRange("D5:G15").getValues();
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const categories = [
    { section: "Kuźnia", points: num(vals[3][1]), top5Share: num(vals[3][2]), items: [{ label: "Młotki", value: num(vals[3][0]) }] },
    { section: "Umiejętności", points: num(vals[4][1]), top5Share: num(vals[4][2]), items: [{ label: "Kupony", value: num(vals[4][0]) }] },
    { section: "Wierzchowce", points: num(vals[5][1]), top5Share: num(vals[5][2]), items: [{ label: "Klucze", value: num(vals[5][0]) }, { label: "Do połączenia", value: num(vals[6][0]) }] },
    { section: "Zwierzaki", points: num(vals[8][1]), top5Share: num(vals[8][2]), items: [{ label: "Skorupki", value: num(vals[7][0]) }, { label: "Do połączenia", value: num(vals[8][0]) }] },
    { section: "Darowizny", points: num(vals[9][1]), top5Share: num(vals[9][2]), items: [{ label: "Fiolki", value: num(vals[9][0]) }, { label: "Kryształy", value: num(vals[10][0]) }] },
  ];
  const ptsList = categories.map(c => c.points).filter(v => v !== null);
  const totalPoints = ptsList.length ? ptsList.reduce((acc, v) => acc + v, 0) : null;

  const totalRaw = panel.getRange("B70:E74").getValues();
  const catRaw = panel.getRange("B29:E53").getValues();
  const busyRaw = panel.getRange("G21:I25").getValues();

  const totalRows = totalRaw.flatMap((r, idx) => {
    const nick = typeof r[1] === "string" ? r[1].trim() : "";
    const value = num(r[3]);
    if (!nick || value === null) return [];
    const rank = num(r[0]) ?? (idx + 1);
    const share = num(r[2]);
    return [share !== null ? { rank, nick, share, value } : { rank, nick, value }];
  });

  const catSpec = [
    { id: "kuznia", title: "Kuźnia", section: "Kuźnia", icon: "🔨", offset: 0, catIdx: 0 },
    { id: "umiejetnosci", title: "Umiejętności", section: "Umiejętności", icon: "📘", offset: 5, catIdx: 1 },
    { id: "wierzchowce", title: "Wierzchowce", section: "Wierzchowce", icon: "🐎", offset: 10, catIdx: 2 },
    { id: "zwierzaki", title: "Zwierzaki", section: "Zwierzaki", icon: "🐾", offset: 15, catIdx: 3 },
    { id: "darowizny", title: "Darowizny", section: "Darowizny", icon: "🧪", offset: 20, catIdx: 4 },
  ];

  const catRankings = catSpec.map(spec => {
    const rows = catRaw.slice(spec.offset, spec.offset + 5).flatMap((r, idx) => {
      const nick = typeof r[1] === "string" ? r[1].trim() : "";
      const value = num(r[3]);
      if (!nick || value === null) return [];
      return [{ rank: num(r[2]) ?? (idx + 1), nick, value }];
    });
    const meta = categories[spec.catIdx];
    const obj = {
      id: spec.id,
      title: spec.title,
      section: spec.section,
      icon: spec.icon,
      unit: "pkt",
      totalPoints: meta.points,
      rows,
    };
    if (meta.top5Share !== null) obj.top5Share = meta.top5Share;
    return obj;
  });

  const busyRows = busyRaw.flatMap((r, idx) => {
    const nick = typeof r[1] === "string" ? r[1].trim() : "";
    const value = num(r[2]);
    if (!nick || value === null) return [];
    const m = String(r[0] ?? "").match(/\d+/);
    const rank = m ? Number(m[0]) : (idx + 1);
    return [{ rank, nick, value }];
  });

  const rankings = [
    {
      id: "total",
      title: "Łączny potencjał punktowy",
      section: "Łącznie",
      icon: "🏆",
      unit: "pkt",
      subtitle: "Suma 5 kategorii · bieżący tydzień (tylko pełne potwierdzenie)",
      totalPoints,
      rows: totalRows,
    },
    ...catRankings,
    {
      id: "najpilniejsi",
      title: "Najpilniejsi gracze",
      section: "Aktywność",
      icon: "🔥",
      unit: "dni",
      subtitle: "Liczba dni z wpisem zasobów",
      rows: busyRows,
    },
  ];

  return {
    confirmedWeekText: typeof vals[0][3] === "string" ? vals[0][3].trim() : "",
    totalPoints,
    categories,
    rankings,
  };
}

function forgeWWWKlan(token) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const baza = plik.getSheetById(ARKUSZE.gracze);
  if (!baza || !pasujaNaglowkiParametrow_(baza)) {
    throw new Error("Sprawdź układ zakładki Zasoby graczy.");
  }
  const strefa = plik.getSpreadsheetTimeZone();
  const wiersze = baza.getRange(3, 1, 50, 31).getValues();
  const players = wiersze
    .filter(wiersz => typeof wiersz[0] === "string" && wiersz[0].trim() !== "")
    .map(wiersz => ({
      nick: wiersz[0],
      confirmedAt: forgeWWWDataPotwierdzenia_(wiersz[30], strefa),
      values: forgeWWWWartosci_(wiersz),
    }));
  return {
    updatedAt: Utilities.formatDate(new Date(), strefa, "yyyy-MM-dd HH:mm"),
    leaderSummary: forgeWWWPanelLidera_(plik),
    hallOfFame: forgeWWWHallOfFame_(plik, players.map(p => p.nick)),
    players,
  };
}

function forgeWWWParsujCzas_(wartosc, strefa) {
  let tekst = "";
  if (wartosc instanceof Date || Object.prototype.toString.call(wartosc) === "[object Date]") {
    if (!Number.isFinite(wartosc.getTime())) return null;
    tekst = Utilities.formatDate(wartosc, strefa, "yyyy-MM-dd HH:mm:ss");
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
    label: m[1] + "-" + m[2] + "-" + m[3] + " " + hh + ":" + mm,
    isoDate: m[1] + "-" + m[2] + "-" + m[3],
  };
}

function forgeWWWOstatnieDatyZLogVals_(logVals, nick, strefa) {
  const daty = new Map();
  if (!logVals || !logVals.length) return daty;
  const zasoby = new Set(ZASOBY.map(zasob => zasob.nazwa));
  for (let i = 0; i < logVals.length; i++) {
    const r = logVals[i];
    const wartosc = r[1];
    const gracz = r[2];
    const zasob = r[3];
    if (gracz !== nick || !zasoby.has(zasob)) continue;
    const iso = wartosc instanceof Date ? Utilities.formatDate(wartosc, strefa, "yyyy-MM-dd") : wartosc;
    if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > (daty.get(zasob) || "")) {
      daty.set(zasob, iso);
    }
  }
  return daty;
}

function forgeWWWJa(nick, token) {
  forgeWWWAutoryzuj_(token);
  return forgeWWWJa_(forgeWWWPlik_(), nick, null);
}

function forgeWWWJa_(plik, nick, opts) {
  const strefa = plik.getSpreadsheetTimeZone();
  const { wiersz, zakres, lista } = forgeWWWGracz_(plik, nick);
  const rowVals = zakres.getValues()[0];
  const current = forgeWWWWartosci_(rowVals);
  const confirmedAt = forgeWWWDataPotwierdzenia_(rowVals[30], strefa);
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);

  let confirmedWeek = false;
  let confirmedWeekText = "";
  let ranking = null;
  const panel = plik.getSheetByName("Panel lidera");
  if (panel) {
    const idx = wiersz - 3;
    confirmedWeekText = String(panel.getRange("G5").getValue() || "").trim();
    const weekFlags = panel.getRange("J60:J109").getValues();
    confirmedWeek = Boolean(weekFlags[idx] && weekFlags[idx][0] === true);
    const rowsPL = panel.getRange("J8:U57").getValues();
    let clanTotalPoints = 0;
    let rankedCount = 0;
    const catMeta = [
      { section: "Kuźnia", pIdx: 0, rIdx: 5 },
      { section: "Umiejętności", pIdx: 1, rIdx: 6 },
      { section: "Wierzchowce", pIdx: 2, rIdx: 7 },
      { section: "Zwierzaki", pIdx: 3, rIdx: 8 },
      { section: "Darowizny", pIdx: 4, rIdx: 9 },
    ];
    const catCounts = [0, 0, 0, 0, 0];
    for (let i = 0; i < rowsPL.length; i++) {
      const r = rowsPL[i];
      const tot = num(r[10]);
      if (tot !== null && tot > 0) {
        clanTotalPoints += tot;
        rankedCount++;
      }
      for (let c = 0; c < catMeta.length; c++) {
        const pv = num(r[catMeta[c].pIdx]);
        if (pv !== null && pv > 0) catCounts[c]++;
      }
    }
    const findNeighbor = (myPts, myRank, pCol, rCol) => {
      if (myPts === null || myRank === null) return { above: null, below: null };
      let bestAbove = null;
      let bestBelow = null;
      for (let i = 0; i < rowsPL.length; i++) {
        if (i === idx) continue;
        const nNick = typeof lista[i] === "string" ? lista[i].trim() : "";
        if (!nNick) continue;
        const r = rowsPL[i];
        if (!r) continue;
        const oPts = num(r[pCol]);
        const oRank = num(r[rCol]);
        if (oPts === null || oRank === null) continue;
        if (myRank > 1 && oPts > myPts) {
          if (!bestAbove || oPts < bestAbove.points) {
            bestAbove = { nick: nNick, rank: oRank, points: oPts, gap: Math.max(1, Math.ceil(oPts - myPts)) };
          }
        } else if (myRank === 1 && oPts <= myPts) {
          if (!bestBelow || oPts > bestBelow.points) {
            bestBelow = { nick: nNick, rank: oRank, points: oPts, lead: Math.max(0, Math.floor(myPts - oPts)) };
          }
        }
      }
      return { above: bestAbove, below: bestBelow };
    };
    const myPL = rowsPL[idx] || [];
    const totalPoints = num(myPL[10]);
    const overallRank = num(myPL[11]);
    const share = (totalPoints !== null && clanTotalPoints > 0) ? totalPoints / clanTotalPoints : null;
    const overallNbr = findNeighbor(totalPoints, overallRank, 10, 11);
    ranking = {
      totalPoints,
      overallRank,
      overallAbove: overallNbr.above,
      overallBelow: overallNbr.below,
      rankedCount,
      clanTotalPoints: clanTotalPoints > 0 ? clanTotalPoints : null,
      share,
      categories: catMeta.map((m, c) => {
        const cPts = num(myPL[m.pIdx]);
        const cRank = num(myPL[m.rIdx]);
        const cNbr = findNeighbor(cPts, cRank, m.pIdx, m.rIdx);
        return {
          section: m.section,
          points: cPts,
          rank: cRank,
          above: cNbr.above,
          below: cNbr.below,
          rankedCount: catCounts[c],
        };
      }),
    };
  }

  const seriesByCol = {};
  const nazwaToCol = {};
  ZASOBY.forEach(({ kolumna, nazwa }) => {
    seriesByCol[kolumna] = [];
    nazwaToCol[nazwa] = kolumna;
  });

  let daysWithEntries = 0;
  let hasNightOwl = false;
  let hasEarlyBird = false;
  let hasBuzzerBeater = false;
  let streakWeeks = 0;
  let streakDays = 0;
  let bestStreakDays = 0;
  let maxSubsInDay = 0;
  let full8Count = 0;
  let bigWarDrop = null;
  let bigWarScore = 0;
  const warDropThresholds = { 3: 40000, 13: 60000, 7: 30000, 18: 15000, 9: 500 };
  const mvpCols = [];
  const teraz = forgeWWWParsujCzas_(new Date(), strefa);
  const nowMs = teraz ? teraz.ms : Date.now();
  const nowD = new Date(nowMs);
  let monthActiveDays = 0;
  const monthDayOf = nowD.getUTCDate();
  const injectedLogVals = opts && Array.isArray(opts.logVals) ? opts.logVals : null;
  const historia = injectedLogVals ? null : plik.getSheetById(ARKUSZE.wpisy);
  const logVals = injectedLogVals
    ? injectedLogVals
    : (historia && historia.getLastRow() >= 2 ? historia.getRange(2, 1, historia.getLastRow() - 1, 8).getValues() : null);
  if (logVals && logVals.length) {
    {
      const cutoffMs = nowMs - 42 * 86400000;
      const cutoff7Ms = nowMs - 7 * 86400000;
      const dowMon0 = (nowD.getUTCDay() + 6) % 7;
      const curMondayMs = Date.UTC(nowD.getUTCFullYear(), nowD.getUTCMonth(), nowD.getUTCDate() - dowMon0);
      const seenDates = {};
      const winMap = {};
      const subResById = {};
      const subsByDate = {};
      const growthByColNick = {};
      ZASOBY.forEach(({ kolumna }) => { growthByColNick[kolumna] = {}; });

      for (let i = 0; i < logVals.length; i++) {
        const r = logVals[i];
        const rowNick = String(r[2] || "").trim();
        if (!rowNick) continue;
        const ts = forgeWWWParsujCzas_(r[0], strefa);
        if (!ts) continue;
        const zasobName = String(r[3] || "").trim();
        const col = nazwaToCol[zasobName];

        if (col && ts.ms >= cutoff7Ms && ts.ms <= nowMs) {
          const dVal = num(r[6]);
          if (dVal !== null) {
            growthByColNick[col][rowNick] = (growthByColNick[col][rowNick] || 0) + dVal;
          }
        }

        if (rowNick !== nick) continue;
        seenDates[ts.isoDate] = true;
        const subKey = String(r[7] || "").trim() || String(ts.ms);
        if (!subsByDate[ts.isoDate]) subsByDate[ts.isoDate] = {};
        subsByDate[ts.isoDate][subKey] = true;

        const td = new Date(ts.ms);
        const tdow = (td.getUTCDay() + 6) % 7;
        if (col && td.getUTCHours() < 5) hasNightOwl = true;
        if (col && ts.ms >= curMondayMs && ts.ms < curMondayMs + 12 * 3600000) hasEarlyBird = true;
        if (col && tdow === 1 && td.getUTCHours() < 3) hasBuzzerBeater = true;

        if (col) {
          if (!subResById[subKey]) subResById[subKey] = {};
          subResById[subKey][col] = true;

          if (warDropThresholds[col]) {
            const dValNick = num(r[6]);
            if (dValNick !== null && dValNick < 0 && Math.abs(dValNick) >= warDropThresholds[col]) {
              const sc = Math.abs(dValNick) / warDropThresholds[col];
              if (sc > bigWarScore) {
                bigWarScore = sc;
                bigWarDrop = { col, nazwa: zasobName, drop: dValNick };
              }
            }
          }
        }

        let wMs = null;
        if (tdow === 0) {
          wMs = Date.UTC(td.getUTCFullYear(), td.getUTCMonth(), td.getUTCDate());
        } else if (tdow === 1 && td.getUTCHours() < 3) {
          wMs = Date.UTC(td.getUTCFullYear(), td.getUTCMonth(), td.getUTCDate() - 1);
        }
        if (wMs !== null) {
          if (!winMap[wMs]) winMap[wMs] = { conf: false, res: {} };
          if (zasobName === "Potwierdzenie całego stanu") winMap[wMs].conf = true;
          else if (col) winMap[wMs].res[col] = true;
        }

        if (ts.ms < cutoffMs || !col) continue;
        const afterVal = num(r[5]);
        if (afterVal === null) continue;
        seriesByCol[col].push({
          ms: ts.ms,
          t: ts.label,
          date: ts.isoDate,
          before: num(r[4]),
          after: afterVal,
          delta: num(r[6]),
        });
      }
      daysWithEntries = Object.keys(seenDates).length;
      const toIsoUtc = ms => {
        const dd = new Date(ms);
        return dd.getUTCFullYear() + "-" + String(dd.getUTCMonth() + 1).padStart(2, "0") + "-" + String(dd.getUTCDate()).padStart(2, "0");
      };
      const todayUtcMs = Date.UTC(nowD.getUTCFullYear(), nowD.getUTCMonth(), nowD.getUTCDate());
      let dayPtr = seenDates[toIsoUtc(todayUtcMs)]
        ? todayUtcMs
        : (seenDates[toIsoUtc(todayUtcMs - 86400000)] ? todayUtcMs - 86400000 : null);
      while (dayPtr !== null && seenDates[toIsoUtc(dayPtr)]) {
        streakDays++;
        dayPtr -= 86400000;
      }
      const sortedDayMs = Object.keys(seenDates)
        .map(k => {
          const p = k.split("-");
          return Date.UTC(+p[0], +p[1] - 1, +p[2]);
        })
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      let runDays = 0;
      for (let i = 0; i < sortedDayMs.length; i++) {
        if (i === 0 || sortedDayMs[i] - sortedDayMs[i - 1] === 86400000) runDays++;
        else runDays = 1;
        if (runDays > bestStreakDays) bestStreakDays = runDays;
      }
      const curMonthPrefix = nowD.getUTCFullYear() + "-" + String(nowD.getUTCMonth() + 1).padStart(2, "0") + "-";
      Object.keys(seenDates).forEach(k => { if (k.indexOf(curMonthPrefix) === 0) monthActiveDays++; });
      Object.keys(subResById).forEach(k => {
        if (Object.keys(subResById[k]).length === 8) full8Count++;
      });
      Object.keys(subsByDate).forEach(d => {
        const cnt = Object.keys(subsByDate[d]).length;
        if (cnt > maxSubsInDay) maxSubsInDay = cnt;
      });

      const isWinOk = ms => Boolean(winMap[ms] && (winMap[ms].conf || Object.keys(winMap[ms].res).length >= 5));
      let ptrMs = isWinOk(curMondayMs)
        ? curMondayMs
        : (nowMs < curMondayMs + 27 * 3600000 ? curMondayMs - 7 * 86400000 : null);
      while (ptrMs !== null && isWinOk(ptrMs)) {
        streakWeeks++;
        ptrMs -= 7 * 86400000;
      }

      ZASOBY.forEach(({ kolumna, nazwa }) => {
        const map = growthByColNick[kolumna];
        const myGain = map[nick] || 0;
        if (myGain <= 0) return;
        let maxGain = 0;
        Object.keys(map).forEach(k => { if (map[k] > maxGain) maxGain = map[k]; });
        if (myGain === maxGain) mvpCols.push({ col: kolumna, nazwa, gain: myGain });
      });

      Object.keys(seriesByCol).forEach(col => {
        seriesByCol[col].sort((a, b) => a.ms - b.ms);
        seriesByCol[col] = seriesByCol[col].map(({ t, date, before, after, delta }) => ({ t, date, before, after, delta }));
      });
    }
  }

  const techSum = Math.round(((num(current[27]) || 0) + (num(current[28]) || 0) + (num(current[29]) || 0)) * 10) / 10;
  const levelSum = Math.round(((num(current[2]) || 0) + (num(current[6]) || 0) + (num(current[12]) || 0) + (num(current[17]) || 0)) * 10) / 10;
  const hof = forgeWWWHallOfFame_(plik, lista);
  const hofRec = hof && hof.byNick ? (hof.byNick[rowVals[0]] || null) : null;
  const achievements = forgeWWWOsiagniecia_({
    confirmedWeek,
    streakWeeks,
    streakDays,
    bestStreakDays,
    monthActiveDays,
    monthDayOf,
    maxSubsInDay,
    hasEarlyBird,
    hasNightOwl,
    hasBuzzerBeater,
    daysWithEntries,
    full8Count,
    bigWarDrop,
    ranking,
    mvpCols,
    techSum,
    levelSum,
    hofTop5: hofRec ? hofRec.top5 : 0,
    hofFirst: hofRec ? hofRec.first : 0,
    current,
  });

  return {
    nick: rowVals[0],
    updatedAt: Utilities.formatDate(new Date(), strefa, "yyyy-MM-dd HH:mm"),
    confirmedAt,
    confirmedWeek,
    confirmedWeekText,
    daysWithEntries,
    streakWeeks,
    streakDays,
    bestStreakDays,
    monthActiveDays,
    monthDayOf,
    maxSubsInDay,
    achievements,
    current,
    ranking,
    seriesByCol,
  };
}

function forgeWWWOsiagniecia_(d) {
  const fmtInt = v => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const fmtPct = v => String(Math.round(v * 10) / 10).replace(".", ",") + "%";
  const fmtLvl = v => String(Math.round(v * 10) / 10).replace(".", ",");
  const rk = d.ranking || {};
  const cur = d.current || {};
  const cats = Array.isArray(rk.categories) ? rk.categories : [];
  const totalPts = typeof rk.totalPoints === "number" ? rk.totalPoints : 0;
  const rank = typeof rk.overallRank === "number" ? rk.overallRank : null;
  const top1Cats = cats.filter(c => c.rank === 1).map(c => c.section);
  const top5Count = cats.filter(c => typeof c.rank === "number" && c.rank <= 5).length;
  const rankedCats = cats.filter(c => typeof c.rank === "number" && c.rank > 0);
  const all5Ranked = rankedCats.length === 5;
  const worstCatRank = all5Ranked ? Math.max(...rankedCats.map(c => c.rank)) : null;
  const mvps = Array.isArray(d.mvpCols) ? d.mvpCols : [];

  const hammers = typeof cur[3] === "number" ? cur[3] : 0;
  const coupons = typeof cur[13] === "number" ? cur[13] : 0;
  const keys = typeof cur[18] === "number" ? cur[18] : 0;
  const petsMerge = typeof cur[9] === "number" ? cur[9] : 0;
  const lvlSum = typeof d.levelSum === "number" ? d.levelSum : 0;
  const full8 = typeof d.full8Count === "number" ? d.full8Count : 0;
  const hofTop5 = typeof d.hofTop5 === "number" ? d.hofTop5 : 0;
  const hofFirst = typeof d.hofFirst === "number" ? d.hofFirst : 0;

  const tier4 = (val, p1, p2, p3, p4) => val >= p4 ? "legend" : val >= p3 ? "gold" : val >= p2 ? "silver" : val >= p1 ? "bronze" : "locked";
  const tier5 = (val, p1, p2, p3, p4, p5) => val >= p5 ? "legend" : val >= p4 ? "epic" : val >= p3 ? "gold" : val >= p2 ? "silver" : val >= p1 ? "bronze" : "locked";
  const next4 = (val, p1, p2, p3, p4, lbl) => {
    if (val >= p4) return "Maksymalna ranga!";
    const nxt = val >= p3 ? p4 : val >= p2 ? p3 : val >= p1 ? p2 : p1;
    const miss = Math.max(1, Math.ceil(nxt - val));
    return "Następny próg: " + fmtInt(nxt) + (lbl ? " " + lbl : "") + " (brakuje " + fmtInt(miss) + ").";
  };

  const streakNxt = d.streakWeeks >= 20 ? null : (d.streakWeeks >= 10 ? 20 : d.streakWeeks >= 5 ? 10 : d.streakWeeks >= 2 ? 5 : 2);
  const streakDays = typeof d.streakDays === "number" ? d.streakDays : 0;
  const dailyBest = Math.max(streakDays, typeof d.bestStreakDays === "number" ? d.bestStreakDays : 0);
  const dailyTier = tier5(dailyBest, 1, 3, 7, 14, 21);
  const dailyNxt = dailyBest >= 21 ? null : (dailyBest >= 14 ? 21 : dailyBest >= 7 ? 14 : dailyBest >= 3 ? 7 : dailyBest >= 1 ? 3 : 1);
  const dayWord = n => n === 1 ? "dzień" : "dni";
  const maxSubsInDay = typeof d.maxSubsInDay === "number" ? d.maxSubsInDay : 0;
  const daySprintTier = tier4(maxSubsInDay, 2, 3, 4, 5);
  const subWord = n => n === 1 ? "zapis" : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? "zapisy" : "zapisów");
  const fireNxt = totalPts >= 10000000 ? null : (totalPts >= 5000000 ? 10000000 : totalPts >= 3000000 ? 5000000 : totalPts >= 1000000 ? 3000000 : 1000000);
  const fireLbl = fireNxt === 10000000 ? "10 mln" : fireNxt === 5000000 ? "5 mln" : fireNxt === 3000000 ? "3 mln" : "1 mln";
  const techNxt = d.techSum >= 210 ? null : (d.techSum >= 160 ? 210 : d.techSum >= 120 ? 160 : d.techSum >= 90 ? 120 : 90);
  const archNxt = lvlSum >= 340 ? null : (lvlSum >= 300 ? 340 : lvlSum >= 275 ? 300 : 275);

  const streakTier = tier4(d.streakWeeks, 2, 5, 10, 20);
  const vetTier = tier4(d.daysWithEntries, 7, 15, 30, 60);
  const eliteTier = rank !== null && rank <= 3 ? "gold" : rank !== null && rank <= 5 ? "silver" : rank !== null && rank <= 10 ? "bronze" : "locked";
  const allRoundTier = worstCatRank !== null && worstCatRank <= 5 ? "gold" : worstCatRank !== null && worstCatRank <= 10 ? "silver" : worstCatRank !== null && worstCatRank <= 15 ? "bronze" : "locked";
  const fireTier = tier4(totalPts, 1000000, 3000000, 5000000, 10000000);
  const techTier = tier4(d.techSum, 90, 120, 160, 210);
  const hammersTier = tier4(hammers, 30000, 60000, 100000, 150000);
  const couponsTier = tier4(coupons, 50000, 100000, 150000, 250000);
  const keysTier = tier4(keys, 15000, 25000, 40000, 60000);
  const petsTier = tier4(petsMerge, 400, 800, 1200, 2000);
  const archTier = tier4(lvlSum, 240, 275, 300, 340);
  const perfTier = tier4(full8, 7, 15, 30, 60);
  const hofTier = tier4(hofTop5, 1, 3, 5, 10);
  const hofWord = hofTop5 === 1
    ? "tydzień"
    : ((hofTop5 % 10 >= 2 && hofTop5 % 10 <= 4 && (hofTop5 % 100 < 12 || hofTop5 % 100 > 14)) ? "tygodnie" : "tygodni");

  return [
    {
      id: "war_ready",
      icon: "✅",
      title: "Gotowy na wojnę",
      tier: d.confirmedWeek ? "bronze" : "locked",
      unlocked: Boolean(d.confirmedWeek),
      detail: d.confirmedWeek ? "Stan na bieżący tydzień zaliczony" : "Brak pełnego stanu w tym tyg.",
      nextHint: "Zapisz co najmniej 5/8 zasobów lub potwierdź cały stan w tym tygodniu.",
    },
    {
      id: "streak",
      icon: "🔥",
      title: "Seria na czas",
      tier: streakTier,
      unlocked: streakTier !== "locked",
      detail: d.streakWeeks > 0 ? (d.streakWeeks + " tyg. z rzędu przed wojną") : "Brak aktywnej serii",
      nextHint: streakNxt === null ? "Maksymalna ranga!" : "Następny próg: " + streakNxt + " tyg. z rzędu (brakuje " + (streakNxt - d.streakWeeks) + ").",
    },
    {
      id: "daily_streak",
      icon: "⚡",
      title: "Seria dzienna",
      tier: dailyTier,
      unlocked: dailyTier !== "locked",
      detail: dailyBest <= 0
        ? "Brak aktywnej serii dziennej"
        : (streakDays >= dailyBest
          ? (dailyBest + " " + dayWord(dailyBest) + " z rzędu")
          : ("Rekord: " + dailyBest + " " + dayWord(dailyBest) + " z rzędu" + (streakDays > 0 ? " (teraz: " + streakDays + ")" : ""))),
      nextHint: dailyNxt === null
        ? "Maksymalna ranga!"
        : (dailyBest === 0
          ? "Zapisz zasoby przynajmniej 1 dzień, aby rozpocząć serię dzienną."
          : ("Następny próg: " + dailyNxt + " " + dayWord(dailyNxt) + " z rzędu (brakuje " + (dailyNxt - dailyBest) + ").")),
    },
    {
      id: "day_sprint",
      icon: "🔁",
      title: "Ręka na pulsie",
      tier: daySprintTier,
      unlocked: daySprintTier !== "locked",
      detail: maxSubsInDay >= 2
        ? ("Rekord: " + maxSubsInDay + " " + subWord(maxSubsInDay) + " w 1 dzień")
        : (maxSubsInDay === 1 ? "Maks. 1 zapis w 1 dzień" : "Brak wielokrotnego wpisu w 1 dzień"),
      nextHint: maxSubsInDay >= 5
        ? "Maksymalna ranga!"
        : (maxSubsInDay < 2
          ? "Zaktualizuj zasoby min. 2 razy w ciągu jednego dnia (rekord zostaje na stałe)."
          : ("Następny próg: " + (maxSubsInDay + 1) + " " + subWord(maxSubsInDay + 1) + " w 1 dzień (brakuje 1).")),
    },
    {
      id: "early_bird",
      icon: "⏰",
      title: "Ranny ptaszek",
      tier: d.hasEarlyBird ? "silver" : "locked",
      unlocked: Boolean(d.hasEarlyBird),
      detail: d.hasEarlyBird ? "Wpis w poniedziałek przed 12:00" : "Jeszcze nie w tym tygodniu",
      nextHint: "Wyślij wpis zasobów w poniedziałek przed 12:00 czasu polskiego.",
    },
    {
      id: "night_owl",
      icon: "🦉",
      title: "Nocna zmiana",
      tier: d.hasNightOwl ? "epic" : "locked",
      unlocked: Boolean(d.hasNightOwl),
      detail: d.hasNightOwl ? "Wpis między 00:00 a 05:00" : "Brak nocnego wpisu w historii",
      nextHint: "Zapisz aktualizację zasobów między północą a 05:00.",
    },
    {
      id: "buzzer_beater",
      icon: "🎯",
      title: "Na styk",
      tier: d.hasBuzzerBeater ? "epic" : "locked",
      unlocked: Boolean(d.hasBuzzerBeater),
      detail: d.hasBuzzerBeater ? "Wpis rzutem na taśmę (wt 00:00–03:00)" : "Brak nocnej dogrywki we wtorek",
      nextHint: "Wyślij wpis we wtorek między 00:00 a 03:00 przed zamknięciem okna.",
    },
    {
      id: "veteran",
      icon: "📅",
      title: "Weteran wpisów",
      tier: vetTier,
      unlocked: vetTier !== "locked",
      detail: d.daysWithEntries + " dni z zapisem w historii",
      nextHint: next4(d.daysWithEntries, 7, 15, 30, 60, "unikalnych dni"),
    },
    {
      id: "perfectionist",
      icon: "💯",
      title: "Perfekcjonista",
      tier: perfTier,
      unlocked: perfTier !== "locked",
      detail: full8 + " razy pełne 8/8 jednym zapisem",
      nextHint: next4(full8, 7, 15, 30, 60, "zapisów 8/8 naraz"),
    },
    {
      id: "all_in_war",
      icon: "💥",
      title: "Wszystko na stół",
      tier: d.bigWarDrop ? "epic" : "locked",
      unlocked: Boolean(d.bigWarDrop),
      detail: d.bigWarDrop ? ("Zrzut: " + d.bigWarDrop.nazwa + " " + fmtInt(d.bigWarDrop.drop)) : "Duży zrzut wojenny w historii",
      nextHint: "Jednorazowy spadek min. 40k Młotków, 60k Kuponów, 30k Skorupek, 15k Kluczy lub 500 Zwierzaków.",
    },
    {
      id: "clan_leader",
      icon: "👑",
      title: "Lider klanu",
      tier: rank === 1 ? "legend" : "locked",
      unlocked: rank === 1,
      detail: rank === 1 ? "#1 w łącznym potencjale klanu" : (rank !== null ? "Obecnie #" + rank + " w klanie" : "Brak miejsca w rankingu"),
      nextHint: "Zdobądź #1 miejsce w łącznym potencjale punktowym klanu.",
    },
    {
      id: "top_rank",
      icon: "🥇",
      title: "Elita klanu",
      tier: eliteTier,
      unlocked: eliteTier !== "locked",
      detail: rank !== null ? ("Miejsce #" + rank + " w klanie") : "Poza rankingiem tygodnia",
      nextHint: rank !== null && rank <= 3 ? "Maksymalna ranga!" : "Awansuj do Top " + (rank !== null && rank <= 5 ? 3 : rank !== null && rank <= 10 ? 5 : 10) + " potencjału klanu.",
    },
    {
      id: "cat_king",
      icon: "⚔️",
      title: "Mistrz kategorii",
      tier: top1Cats.length > 0 ? "gold" : "locked",
      unlocked: top1Cats.length > 0,
      detail: top1Cats.length > 0 ? ("#1: " + top1Cats.join(", ")) : "Brak #1 w kategorii",
      nextHint: "Zajmij #1 miejsce w dowolnej z 5 kategorii wojennych.",
    },
    {
      id: "cat_top5",
      icon: "🎖️",
      title: "Specjalista Top 5",
      tier: top5Count > 0 ? "silver" : "locked",
      unlocked: top5Count > 0,
      detail: top5Count > 0 ? ("Top 5 w " + top5Count + " kat.") : "Brak kategorii w Top 5",
      nextHint: "Wejdź do Top 5 w co najmniej 1 z 5 kategorii.",
    },
    {
      id: "hall_of_fame",
      icon: "🏛️",
      title: "Hall of Fame",
      tier: hofTier,
      unlocked: hofTier !== "locked",
      detail: hofTop5 > 0
        ? (hofTop5 + " " + hofWord + " w Top 5 wojny" + (hofFirst > 0 ? " (🥇×" + hofFirst + ")" : ""))
        : "Brak wpisów w Hall of Fame",
      nextHint: hofTop5 >= 10
        ? "Maksymalna ranga!"
        : (hofTop5 === 0
          ? "Wejdź do Top 5 wojny w dowolnym tygodniu (brakuje 1)."
          : next4(hofTop5, 1, 3, 5, 10, "tyg. w Top 5")),
    },
    {
      id: "all_rounder",
      icon: "⚖️",
      title: "Wszechstronny",
      tier: allRoundTier,
      unlocked: allRoundTier !== "locked",
      detail: all5Ranked ? ("Najniższa kat.: #" + worstCatRank) : (rankedCats.length + " / 5 kat. w rankingu"),
      nextHint: worstCatRank !== null && worstCatRank <= 5
        ? "Maksymalna ranga!"
        : ("Awansuj do Top " + (worstCatRank !== null && worstCatRank <= 10 ? 5 : worstCatRank !== null && worstCatRank <= 15 ? 10 : 15) + " we wszystkich 5 kategoriach."),
    },
    {
      id: "firepower",
      icon: "💎",
      title: "Siła ognia",
      tier: fireTier,
      unlocked: fireTier !== "locked",
      detail: totalPts > 0 ? (fmtInt(totalPts) + " pkt potencjału") : "Brak potencjału w tym tyg.",
      nextHint: fireNxt === null ? "Maksymalna ranga!" : "Następny próg: " + fireLbl + " pkt (brakuje " + fmtInt(Math.max(1, Math.ceil(fireNxt - totalPts))) + ").",
    },
    {
      id: "mvp_7d",
      icon: "🚀",
      title: "Farma tygodnia",
      tier: mvps.length > 0 ? "gold" : "locked",
      unlocked: mvps.length > 0,
      detail: mvps.length > 0 ? ("#1 (7 dni): " + mvps[0].nazwa + " +" + fmtInt(mvps[0].gain)) : "Najlepszy przyrost w 7 dni",
      nextHint: "Osiągnij najwyższy 7-dniowy przyrost w klanie w dowolnym zasobie.",
    },
    {
      id: "tech_master",
      icon: "⚙️",
      title: "Mistrz Tech",
      tier: techTier,
      unlocked: techTier !== "locked",
      detail: "Suma Tech: " + fmtPct(d.techSum),
      nextHint: techNxt === null ? "Maksymalna ranga!" : "Następny próg: " + techNxt + "% sumy Tech (brakuje " + fmtPct(Math.round(Math.max(0.1, techNxt - d.techSum) * 10) / 10) + ").",
    },
    {
      id: "architect",
      icon: "🏗️",
      title: "Architekt",
      tier: archTier,
      unlocked: archTier !== "locked",
      detail: "Łącznie " + fmtLvl(lvlSum) + " poz. (Kuźnia + Zwierzaki + Umiej. + Wierzch.)",
      nextHint: archNxt === null
        ? "Maksymalna ranga!"
        : (lvlSum < 240
          ? ("Zbierz łącznie 240 poziomów (Kuźnia + Zwierzaki + Umiej. + Wierzch.)" + (lvlSum > 0 ? (" — masz " + fmtLvl(lvlSum) + " (brakuje " + fmtLvl(Math.max(0.1, Math.round((240 - lvlSum) * 10) / 10)) + ").") : " — uzupełnij „Poziomy i bonusy”."))
          : ("Następny próg: " + archNxt + " łącznego poziomu (brakuje " + fmtLvl(Math.max(0.1, Math.round((archNxt - lvlSum) * 10) / 10)) + ").")),
    },
    {
      id: "vault_hammers",
      icon: "🔨",
      title: "Skarbiec Młotków",
      tier: hammersTier,
      unlocked: hammersTier !== "locked",
      detail: fmtInt(hammers) + " Młotków",
      nextHint: next4(hammers, 30000, 60000, 100000, 150000, "Młotków"),
    },
    {
      id: "librarian",
      icon: "📘",
      title: "Bibliotekarz",
      tier: couponsTier,
      unlocked: couponsTier !== "locked",
      detail: fmtInt(coupons) + " Kuponów",
      nextHint: next4(coupons, 50000, 100000, 150000, 250000, "Kuponów"),
    },
    {
      id: "stables",
      icon: "🐎",
      title: "Stadnina",
      tier: keysTier,
      unlocked: keysTier !== "locked",
      detail: fmtInt(keys) + " Kluczy",
      nextHint: next4(keys, 15000, 25000, 40000, 60000, "Kluczy"),
    },
    {
      id: "breeder",
      icon: "🐾",
      title: "Hodowca",
      tier: petsTier,
      unlocked: petsTier !== "locked",
      detail: fmtInt(petsMerge) + " Zwierzaków do poł.",
      nextHint: next4(petsMerge, 400, 800, 1200, 2000, "do połączenia"),
    },
  ];
}

function forgeWWWTrendy(token) {
  forgeWWWAutoryzuj_(token);
  const plik = forgeWWWPlik_();
  const strefa = plik.getSpreadsheetTimeZone();
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const leader = forgeWWWPanelLidera_(plik);

  const baza = plik.getSheetById(ARKUSZE.gracze);
  if (!baza || !pasujaNaglowkiParametrow_(baza)) {
    throw new Error("Sprawdź układ zakładki Zasoby graczy.");
  }
  const bazaVals = baza.getRange(3, 1, 50, 31).getValues()
    .filter(w => typeof w[0] === "string" && w[0].trim() !== "");

  const pctMinBaseByCol = { 3: 3000, 7: 1000, 9: 100, 13: 5000, 18: 3000, 21: 30, 24: 500, 25: 50 };
  const growthByCol = {};
  const pctGrowthByCol = {};
  const dropByCol = {};
  const nazwaToCol = {};
  const aggByCol = {};
  ZASOBY.forEach(({ kolumna, nazwa }) => {
    growthByCol[kolumna] = [];
    pctGrowthByCol[kolumna] = [];
    dropByCol[kolumna] = [];
    nazwaToCol[nazwa] = kolumna;
    aggByCol[kolumna] = {};
  });

  const allEntries = [];
  const historia = plik.getSheetById(ARKUSZE.wpisy);
  if (historia) {
    const lastRow = historia.getLastRow();
    if (lastRow >= 2) {
      const teraz = forgeWWWParsujCzas_(new Date(), strefa);
      const cutoffMs = teraz ? (teraz.ms - 7 * 86400000) : 0;
      const logVals = historia.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < logVals.length; i++) {
        const r = logVals[i];
        const nick = String(r[2] || "").trim();
        if (!nick) continue;
        const ts = forgeWWWParsujCzas_(r[0], strefa);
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
    ZASOBY.forEach(({ kolumna }) => { sums[kolumna] = 0; });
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
          ZASOBY.forEach(({ kolumna }) => {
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
        const monTs = forgeWWWParsujCzas_(rawMon, strefa);
        if (monTs) {
          const md = monTs.isoDate.split("-");
          monMs = Date.UTC(+md[0], +md[1] - 1, +md[2]);
        }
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
  if (leader && typeof leader.totalPoints === "number") {
    const m = String(leader.confirmedWeekText || "").match(/(\d+)\s*\/\s*\d+/);
    const curLabel = m ? ("Bieżący · " + m[1] + " os.") : "Bieżący";
    const curCats = {};
    const curRes = {};
    (leader.categories || []).forEach(c => {
      curCats[c.section] = c.points;
      curRes[c.section] = c.items || [];
    });
    weekly.push({
      label: curLabel,
      isCurrent: true,
      total: leader.totalPoints,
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

  return {
    updatedAt: Utilities.formatDate(new Date(), strefa, "yyyy-MM-dd HH:mm"),
    confirmedWeekText: leader ? leader.confirmedWeekText : "",
    weekly,
    weeklyNote,
    overview,
    growthByCol,
    pctGrowthByCol,
    pctMinBaseByCol,
    dropByCol,
  };
}

function forgeWWWZapis(dane) {
  if (!dane || !["resources", "parameters"].includes(dane.section) || !dane.fields || !dane.baseline) {
    return { error: "Nieprawidłowe zgłoszenie. Odśwież formularz." };
  }
  try {
    forgeWWWAutoryzuj_(dane.token);
  } catch (bladAuth) {
    return { error: bladAuth.message, authRequired: true };
  }
  const plik = forgeWWWPlik_();
  const zasoby = dane.section === "resources";
  const pola = zasoby ? ZASOBY : PARAMETRY.pola;
  const calyStan = zasoby && dane.confirm === true;
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(10000)) {
    const komunikat = "Zapis zajęty. Spróbuj ponownie.";
    forgeWWWLog_(plik, dane, pola, "Zapis zajęty", komunikat);
    return { error: komunikat };
  }
  try {
    const { baza, wiersz, zakres } = forgeWWWGracz_(plik, dane.nick);
    const poprzedni = zakres.getValues()[0];
    const formuly = zakres.getFormulas()[0];
    const current = forgeWWWWartosci_(poprzedni);
    const wpisy = pola.map(({ kolumna, nazwa }) => {
      const surowa = dane.fields[kolumna];
      if (surowa !== undefined && (typeof surowa !== "string" || surowa.length > 150)) problem_(nazwa + " — wpisz krótszą wartość liczbową.");
      const wpis = surowa?.trim() || "";
      if ((wpis !== "" || calyStan) && dane.baseline[kolumna] !== current[kolumna]) {
        problem_(nazwa + " — stan zmienił się od wczytania. Odśwież formularz.");
      }
      if (!zasoby || wpis === "") return wpis;
      if (formuly[kolumna - 1]) problem_(nazwa + " — w bazie jest formuła. Oznacz @stefansiarasiarzewski_ na Discordzie.");
      if (!/^\d+$/.test(wpis)) problem_(nazwa + " — odrzucono " + JSON.stringify(wpis.slice(0,40)) + ". Wpisz liczbę całkowitą lub 0.");
      return Number(wpis);
    });
    const data = new Date();
    const strefa = plik.getSpreadsheetTimeZone();
    const czas = Utilities.formatDate(data, strefa, "yyyy-MM-dd HH:mm:ss");
    const identyfikator = Utilities.getUuid();
    const historia = zasoby ? plik.getSheetById(ARKUSZE.wpisy) : plik.getSheetByName(PARAMETRY.historia);
    if (!historia) problem_("Brak zakładki historii. Oznacz @stefansiarasiarzewski_ na Discordzie.");
    const bazaId = baza.getSheetId(), historiaId = historia.getSheetId();
    let zapisy;
    let sharedLogVals = null;
    if (zasoby) {
      const lastHistRow = historia.getLastRow();
      sharedLogVals = lastHistRow >= 2 ? historia.getRange(2, 1, lastHistRow - 1, 8).getValues() : [];
      const poprzedniaData = poprzedni[30] instanceof Date ? Utilities.formatDate(poprzedni[30], strefa, "yyyy-MM-dd") : "";
      zapisy = zbudujZapis_({nick:dane.nick, poprzedni, robocze:wpisy, calyStan, dataStanu:czas.slice(0,10), poprzedniaData,
        poczatek:5, numerKarty:"WWW", wiersz, czas, identyfikator, graczeId:bazaId, formularzId:ARKUSZE.formularz,
        logId:historiaId, datyZasobow:forgeWWWOstatnieDatyZLogVals_(sharedLogVals,dane.nick,strefa)});
    } else {
      const zmiany = ustalZmianyParametrow_(poprzedni, formuly, wpisy, pola.map(() => ""), pola.map(() => "@"), wiersz);
      zapisy = przygotujZapisParametrow_({konfiguracja:{baza:bazaId,historia:historiaId,formularz:800105},
        poczatek:5,karta:"WWW",nick:dane.nick,wiersz,zmiany,czas,identyfikator});
    }
    // Existing builders also prepare slot cleanup, which the web form never applies.
    zapisy = zapisy.filter(z => z.updateCells?.start?.sheetId === bazaId || z.appendCells?.sheetId === historiaId);
    let beforeJa = null;
    if (zasoby && zapisy.length) {
      try { beforeJa = forgeWWWJa_(plik, dane.nick, { logVals: sharedLogVals }); } catch (_) {}
    }
    if (zapisy.length) Sheets.Spreadsheets.batchUpdate({ requests:zapisy }, plik.getId());
    const zapisanyWiersz = [...poprzedni];
    for (const { updateCells } of zapisy) {
      if (!updateCells) continue;
      zapisanyWiersz[updateCells.start.columnIndex] = updateCells.rows[0].values[0].userEnteredValue.numberValue;
    }
    const po = forgeWWWWartosci_(zapisanyWiersz);
    const confirmedAt = calyStan ? czas.slice(0, 10) : forgeWWWDataPotwierdzenia_(poprzedni[30], strefa);
    let effect = null;
    if (zasoby && zapisy.length) {
      try {
        if (typeof SpreadsheetApp.flush === "function") SpreadsheetApp.flush();
        const appendedRows = [];
        for (const req of zapisy) {
          if (req.appendCells && req.appendCells.sheetId === historiaId && Array.isArray(req.appendCells.rows)) {
            for (const rowObj of req.appendCells.rows) {
              appendedRows.push((rowObj.values || []).slice(0, 8).map(cell => {
                const u = cell && cell.userEnteredValue;
                if (!u) return "";
                if (u.numberValue !== undefined) return u.numberValue;
                if (u.stringValue !== undefined) return u.stringValue;
                if (u.boolValue !== undefined) return u.boolValue;
                return "";
              }));
            }
          }
        }
        const afterJa = forgeWWWJa_(plik, dane.nick, { logVals: sharedLogVals.concat(appendedRows) });
        effect = forgeWWWEfektZapisu_(dane.nick, calyStan, beforeJa, afterJa);
      } catch (_) {}
    }
    const wynik = { current:po,confirmedAt,message:calyStan ? "Zapisano i potwierdzono cały stan." : zapisy.length ? "Zapisano aktualizację." : "Podane wartości były już zapisane." };
    if (zasoby) {
      wynik.resourceFeedback = calyStan
        ? "✅ Dzięki! Twój stan został zapisany i potwierdzony."
        : zapisy.length ? "✅ Dzięki! Zapisano zmienione pola." : "✓ Podane wartości były już zapisane.";
    }
    if (effect) wynik.effect = effect;
    return wynik;
  } catch (blad) {
    const walidacja = blad.bladWpisu || blad.bladParametrow;
    const komunikat = walidacja ? blad.message : "Zapis niepotwierdzony. Sprawdź historię przed ponowieniem.";
    forgeWWWLog_(plik, dane, pola, walidacja ? "Odrzucony wpis" : "Zapis niepotwierdzony", komunikat, walidacja ? null : blad);
    return { error:komunikat };
  } finally {
    blokada.releaseLock();
  }
}

function forgeWWWLog_(plik, dane, pola, rodzaj, komunikat, blad) {
  try {
    const historia = plik.getSheetByName("Błędne aktualizacje");
    const czas = Utilities.formatDate(new Date(), plik.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");
    const wpisy = pola.flatMap(({kolumna,nazwa}) => {
      const wartosc = dane.fields[kolumna];
      return typeof wartosc === "string" && wartosc.trim() ? [nazwa + ": " + wartosc.slice(0,150)] : [];
    });
    if (dane.section === "resources" && dane.confirm === true) wpisy.push("Potwierdzenie całego stanu: tak");
    const wartosci = [czas, dane.section === "resources" ? "WWW · Zasoby" : "WWW · Poziomy i bonusy", "WWW",
      typeof dane.nick === "string" ? dane.nick.slice(0, 100) : "", rodzaj, komunikat, wpisy.join("\n"), blad ? String(blad).slice(0,500) : ""];
    Sheets.Spreadsheets.batchUpdate({requests:[{appendCells:{sheetId:historia.getSheetId(),fields:"userEnteredValue",
      rows:[{values:wartosci.map(stringValue => ({userEnteredValue:{stringValue}}))}]}}]},plik.getId());
  } catch (bladLogu) {
    console.error(String(bladLogu));
  }
}

function forgeWWWHtml_() {
  return "<!doctype html>\n<html lang=\"pl\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>Forge Masters · DeathKing [DKG]</title>\n<style>\n:root {\n  color-scheme: light;\n  --bg: #2f3445;\n  --panel: #3c4257;\n  --card: #f3efe6;\n  --ink: #24262e;\n  --muted: #626675;\n  --line: #1e2130;\n  --blue: #1f9bf0;\n  --gold: #f5b82e;\n  --green: #47c46a;\n  --green-dark: #21883f;\n  --red: #e2474b;\n}\n* { box-sizing: border-box; }\nhtml, body {\n  margin: 0;\n  background: var(--bg);\n  color: var(--ink);\n  font-family: system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif;\n  line-height: 1.4;\n}\nheader {\n  background: var(--panel);\n  color: #fff;\n  padding: 8px 10px 8px;\n  border-bottom: 3px solid var(--line);\n  position: sticky;\n  top: 0;\n  z-index: 10;\n}\n.head-inner {\n  max-width: 820px;\n  margin: 0 auto;\n}\n.head-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  flex-wrap: nowrap;\n}\nheader h1 {\n  margin: 0;\n  font-size: 17px;\n  font-weight: 800;\n  letter-spacing: .1px;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex: none;\n  white-space: nowrap;\n}\n.brand-icon {\n  width: 26px;\n  height: 26px;\n  border-radius: 7px;\n  object-fit: cover;\n  border: 1.5px solid #6b728e;\n  flex: none;\n}\n.mode {\n  padding: 3px 9px;\n  border-radius: 999px;\n  font-size: 11px;\n  font-weight: 700;\n  background: #272c3c;\n  color: #f5d87e;\n  border: 1px solid #6b728e;\n  white-space: nowrap;\n}\n.mode:empty { display: none; }\n.tabs {\n  display: grid;\n  grid-template-columns: repeat(4, 1fr);\n  gap: 5px;\n  margin-top: 7px;\n}\n@media (max-width: 520px) {\n  .tabs { grid-template-columns: repeat(2, 1fr); }\n}\n.tabs button {\n  min-height: 38px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  padding: 6px 5px;\n  font: 700 13.5px/1.15 inherit;\n  background: #535a73;\n  color: #fff;\n  cursor: pointer;\n}\n.tabs button[aria-pressed=\"true\"] {\n  background: var(--blue);\n  color: #fff;\n}\n.tabs button:disabled, select:disabled, button:disabled {\n  opacity: .58;\n  cursor: default;\n}\nbutton:focus-visible, select:focus-visible, input:focus-visible {\n  outline: 3px solid var(--gold);\n  outline-offset: 2px;\n}\nmain {\n  max-width: 820px;\n  margin: 0 auto;\n  padding: 14px 12px 128px;\n}\nmain.clan-mode {\n  padding-bottom: 36px;\n}\n.box {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 14px;\n  padding: 13px 14px;\n  margin-bottom: 12px;\n}\nlabel.big {\n  display: block;\n  font-weight: 800;\n  font-size: 15px;\n  margin-bottom: 6px;\n}\nselect, input { font: inherit; }\n#nick {\n  width: 100%;\n  min-height: 48px;\n  font-size: 17px;\n  font-weight: 600;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.meta {\n  font-size: 13px;\n  color: var(--muted);\n  margin-top: 8px;\n}\n.meta:empty { display: none; }\n.meta b.ok { color: var(--green-dark); }\n.meta b.old { color: var(--red); }\n.hint {\n  color: #d5d8e4;\n  font-size: 13px;\n  margin: 4px 2px 12px;\n}\n.empty {\n  padding: 20px 14px;\n  background: var(--card);\n  border: 2px dashed #6b728e;\n  border-radius: 14px;\n  color: var(--muted);\n  text-align: center;\n  font-weight: 600;\n}\n.sec {\n  border: 2px solid var(--line);\n  border-left: 10px solid var(--c);\n  border-radius: 14px;\n  margin-bottom: 14px;\n  overflow: hidden;\n  background: var(--t);\n}\n.sec h2 {\n  margin: 0;\n  padding: 9px 12px;\n  font-size: 16px;\n  font-weight: 800;\n  border-bottom: 2px solid var(--line);\n  background: var(--c);\n  color: #1b1d24;\n  letter-spacing: .2px;\n}\n.grid {\n  display: grid;\n  grid-template-columns: 1fr;\n  gap: 10px;\n  padding: 11px;\n  background: var(--t);\n}\n@media (min-width: 540px) {\n  .grid { grid-template-columns: repeat(2, 1fr); }\n}\n.f {\n  background: var(--ft);\n  border-radius: 12px;\n  padding: 8px 9px 9px;\n  border: 1.5px solid var(--fc);\n}\n.f label {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  margin-bottom: 6px;\n  font-size: 14px;\n  font-weight: 750;\n  color: #24262e;\n}\n.f .f-head {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 5px;\n}\n.f .tag {\n  display: inline-block;\n  font-size: 10px;\n  font-weight: 800;\n  text-transform: uppercase;\n  letter-spacing: .3px;\n  background: var(--fc);\n  color: var(--ftc, #1b1d24);\n  border: 1px solid rgba(0, 0, 0, .22);\n  border-radius: 6px;\n  padding: 1px 6px;\n}\n.f .cur {\n  font-size: 12.5px;\n  font-weight: 600;\n  color: #464a57;\n}\n.f input {\n  width: 100%;\n  min-height: 46px;\n  font-size: 17px;\n  font-weight: 600;\n  padding: 9px 11px;\n  border: 2px solid var(--fc);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.f input::placeholder {\n  color: #7c8090;\n  font-weight: 450;\n}\n.f input:focus {\n  outline: none;\n  border-color: var(--line);\n  box-shadow: 0 0 0 3px var(--fc);\n}\n.f input.changed {\n  border-color: var(--gold);\n  background: #fff8e3;\n}\n.modal-backdrop {\n  position: fixed;\n  inset: 0;\n  z-index: 30;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 16px;\n  background: rgba(16, 20, 32, 0.72);\n}\n.modal-card {\n  width: min(440px, 100%);\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-left: 10px solid var(--gold);\n  border-radius: 14px;\n  padding: 18px 16px 16px;\n  box-shadow: 0 18px 40px rgba(0, 0, 0, .42);\n}\n.modal-card h2 {\n  margin: 0 0 8px;\n  font-size: 18px;\n  font-weight: 800;\n}\n.modal-body {\n  margin: 0 0 14px;\n  font-size: 14px;\n  color: #363946;\n  line-height: 1.45;\n}\n.modal-actions {\n  display: grid;\n  gap: 8px;\n}\n.modal-actions button {\n  width: 100%;\n  min-height: 48px;\n  padding: 10px 14px;\n  border: 2px solid var(--line);\n  border-radius: 11px;\n  font: 800 15px/1.2 inherit;\n  cursor: pointer;\n}\n.btn-partial {\n  background: #fff;\n  color: var(--ink);\n}\n.news-card {\n  width: min(480px, 100%);\n  max-height: calc(100vh - 32px);\n  display: flex;\n  flex-direction: column;\n}\n.news-body {\n  margin: 0 0 16px;\n  font-size: 14.5px;\n  color: #24262e;\n  line-height: 1.5;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  overflow-y: auto;\n  max-height: 55vh;\n}\n.btn-cancel {\n  background: #535a73;\n  color: #fff;\n  font-weight: 700 !important;\n}\n.bar[hidden], section[hidden], .box[hidden], main[hidden], nav[hidden], .pin-wrap[hidden], .logout-btn[hidden], .me-btn[hidden], .modal-backdrop[hidden], .modal-actions button[hidden], .rk-view-blk[hidden], .me-blk[hidden], .tr-blk[hidden] {\n  display: none !important;\n}\n.head-actions {\n  display: flex;\n  align-items: center;\n  gap: 5px;\n  flex-wrap: nowrap;\n  justify-content: flex-end;\n  min-width: 0;\n}\n.me-btn, .logout-btn {\n  min-height: 30px;\n  padding: 4px 8px;\n  border: 1.5px solid #6b728e;\n  border-radius: 9px;\n  background: #272c3c;\n  color: #e4e7f2;\n  font: 700 11.5px/1.1 inherit;\n  cursor: pointer;\n  white-space: nowrap;\n}\n.me-btn {\n  flex: 0 1 auto;\n  min-width: 0;\n  max-width: 128px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  background: var(--gold);\n  border-color: #ffd372;\n  color: var(--ink);\n}\n.logout-btn {\n  width: 30px;\n  min-width: 30px;\n  height: 30px;\n  padding: 0;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n}\n@media (min-width: 640px) {\n  header { padding: 10px 14px 9px; }\n  header h1 { font-size: 20px; gap: 8px; }\n  .brand-icon { width: 28px; height: 28px; }\n  .head-actions { gap: 6px; }\n  .me-btn { min-height: 32px; font-size: 12px; padding: 4px 10px; max-width: 185px; }\n  .logout-btn { width: 32px; min-width: 32px; height: 32px; min-height: 32px; }\n  .tabs { margin-top: 9px; gap: 6px; }\n  .tabs button { min-height: 42px; font-size: 14px; padding: 8px 6px; }\n}\n.me-btn:hover {\n  background: #ffd372;\n}\n.logout-btn:hover {\n  background: #32384c;\n}\n.me-btn[aria-pressed=\"true\"] {\n  background: var(--blue);\n  border-color: var(--line);\n}\n.pin-wrap {\n  max-width: 460px;\n  margin: 26px auto;\n  padding: 0 12px;\n}\n.pin-card {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-left: 10px solid var(--blue);\n  border-radius: 14px;\n  padding: 18px 16px 16px;\n}\n.pin-card h2 {\n  margin: 0 0 6px;\n  font-size: 18px;\n  font-weight: 800;\n}\n.pin-card .pin-hint {\n  margin: 0 0 13px;\n  font-size: 13.5px;\n  color: var(--muted);\n}\n.pin-row {\n  display: flex;\n  gap: 8px;\n  margin-bottom: 12px;\n}\n.pin-row input {\n  flex: 1;\n  min-width: 0;\n  min-height: 48px;\n  font-size: 19px;\n  font-weight: 700;\n  letter-spacing: 2px;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.pin-toggle {\n  flex: none;\n  min-width: 48px;\n  min-height: 48px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  font-size: 18px;\n  cursor: pointer;\n}\n.pin-err {\n  margin: 10px 0 0;\n  font-size: 13.5px;\n  font-weight: 700;\n  color: #a61c20;\n  overflow-wrap: anywhere;\n}\n.pin-err:empty { display: none; }\n.bar {\n  position: fixed;\n  left: 0;\n  right: 0;\n  bottom: 0;\n  background: var(--panel);\n  border-top: 3px solid var(--line);\n  padding: 9px 12px max(9px, env(safe-area-inset-bottom));\n  z-index: 12;\n}\n.bar-in {\n  max-width: 820px;\n  margin: 0 auto;\n}\n.save {\n  width: 100%;\n  min-height: 50px;\n  font: 800 18px/1.2 inherit;\n  padding: 12px 16px;\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  background: var(--green);\n  color: #102415;\n  cursor: pointer;\n}\n.save:disabled {\n  background: #7b8094;\n  color: #e5e7ef;\n  cursor: default;\n}\n.result {\n  margin: 7px 2px 0;\n  font-size: 13px;\n  font-weight: 650;\n  color: #d8dbe8;\n  overflow-wrap: anywhere;\n}\n.result:empty { display: none; }\n.result[data-kind=\"error\"] { color: #ff9c9f; }\n.result[data-kind=\"ok\"] { color: #95f2ab; }\n\n/* Cały klan */\n.clan-toolbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 10px;\n  color: #d5d8e4;\n  font-size: 13px;\n}\n.btn-sec {\n  min-height: 38px;\n  padding: 6px 12px;\n  border: 2px solid var(--line);\n  border-radius: 9px;\n  background: #535a73;\n  color: #fff;\n  font: 700 13px/1.1 inherit;\n  cursor: pointer;\n}\n.clan-loading {\n  padding: 28px 14px;\n  text-align: center;\n  color: #fff;\n  font-weight: 700;\n}\n.clan-error {\n  background: #fde8e8;\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--red);\n  border-radius: 13px;\n  padding: 14px;\n  margin-bottom: 12px;\n}\n.clan-error strong {\n  display: block;\n  color: #8f1d20;\n  margin-bottom: 4px;\n}\n.clan-error p {\n  margin: 0 0 10px;\n  font-size: 14px;\n  color: #4a2022;\n}\n.stats {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 8px;\n  margin-bottom: 10px;\n}\n.stat {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  padding: 8px 10px;\n}\n.stat .n {\n  font-size: 20px;\n  font-weight: 800;\n}\n.stat .l {\n  font-size: 11.5px;\n  color: var(--muted);\n  line-height: 1.25;\n}\n.sumy {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 14px;\n  padding: 11px;\n  margin-bottom: 10px;\n}\n.sumy h3 {\n  margin: 0 0 4px;\n  font-size: 15px;\n  font-weight: 800;\n}\n.sumy-note {\n  margin: 0 0 9px;\n  font-size: 12px;\n  color: var(--muted);\n}\n.sgrid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n@media (min-width: 560px) {\n  .sgrid { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.sm {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 10px;\n  padding: 6px 8px;\n}\n.sm .n {\n  font-size: 18px;\n  font-weight: 800;\n}\n.sm .l {\n  font-size: 11.5px;\n  color: #3a3d48;\n  font-weight: 650;\n}\n.sumy[hidden] {\n  display: none !important;\n}\n.pgrid-leader {\n  display: grid;\n  grid-template-columns: 1fr;\n  gap: 8px;\n}\n@media (min-width: 420px) {\n  .pgrid-leader { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (min-width: 640px) {\n  .pgrid-leader { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n}\n.pm {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 10px;\n  padding: 7px 9px;\n}\n.pm .cat {\n  font-size: 12px;\n  font-weight: 800;\n  color: #24262e;\n}\n.pm .pts {\n  font-size: 18px;\n  font-weight: 850;\n  margin: 2px 0 3px;\n}\n.pm .sub {\n  font-size: 11.5px;\n  color: #3a3d48;\n  line-height: 1.3;\n}\n.leader-foot {\n  margin: 8px 0 0;\n  font-size: 11.5px;\n  color: var(--muted);\n}\n.search {\n  width: 100%;\n  min-height: 46px;\n  font-size: 16px;\n  padding: 10px 12px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  margin-bottom: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.tw {\n  overflow: auto;\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  background: #fff;\n  max-height: 68vh;\n  -webkit-overflow-scrolling: touch;\n}\ntable {\n  border-collapse: collapse;\n  font-size: 13px;\n  white-space: nowrap;\n  width: 100%;\n}\nth, td {\n  padding: 7px 9px;\n  border-bottom: 1px solid #e3e3ea;\n  text-align: right;\n}\nth {\n  position: sticky;\n  top: 0;\n  background: #e9e7f2;\n  cursor: pointer;\n  user-select: none;\n  font-size: 12px;\n  z-index: 2;\n}\ntr.r2 th {\n  top: 29px;\n}\nth.grp {\n  font-size: 12px;\n  font-weight: 800;\n  color: #1b1d24;\n  text-align: center;\n  border-left: 2px solid var(--line);\n  cursor: default;\n}\nth.first, td.first {\n  border-left: 2px solid var(--line);\n}\ntd:first-child, th:first-child {\n  position: sticky;\n  left: 0;\n  background: #fff;\n  text-align: left;\n  font-weight: 700;\n  z-index: 1;\n}\nth:first-child {\n  z-index: 3;\n  background: #e9e7f2;\n}\ntbody tr:hover td {\n  filter: brightness(.97);\n}\ntd.old { color: var(--red); font-weight: 700; }\ntd.ok { color: var(--green-dark); font-weight: 700; }\ntd.none { color: #9c9ea9; font-style: italic; }\ntd.empty-row {\n  text-align: center;\n  color: var(--muted);\n  padding: 18px 12px;\n  font-weight: 600;\n}\n@media (max-width: 440px) {\n  .tabs button { font-size: 12.5px; padding: 6px 4px; }\n  .stats { grid-template-columns: 1fr; }\n}\n\n/* Rankingi */\n.rk-summary {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n  margin-bottom: 12px;\n}\n.rk-pill {\n  flex: 1 1 200px;\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  padding: 8px 11px;\n  font-size: 13px;\n  color: var(--muted);\n}\n.rk-pill strong {\n  display: block;\n  margin-top: 2px;\n  font-size: 17px;\n  font-weight: 850;\n  color: var(--ink);\n}\n.rk-hero {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-top: 6px solid var(--gold);\n  border-radius: 14px;\n  overflow: hidden;\n  margin-bottom: 12px;\n}\n.rk-hero .rk-head {\n  background: linear-gradient(90deg, #ffe299, #fff2cc);\n  border-bottom: 2px solid var(--line);\n}\n.rk-grid {\n  display: grid;\n  grid-template-columns: 1fr;\n  gap: 12px;\n}\n@media (min-width: 620px) {\n  .rk-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n.rk-card {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 14px;\n  overflow: hidden;\n  display: flex;\n  flex-direction: column;\n}\n.rk-head {\n  padding: 9px 11px;\n  background: var(--fc);\n  border-bottom: 2px solid var(--line);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.rk-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 850;\n  color: #1b1d24;\n}\n.rk-badge {\n  font-size: 11.5px;\n  font-weight: 800;\n  padding: 2px 8px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, .86);\n  color: #1b1d24;\n  border: 1px solid rgba(0, 0, 0, .2);\n  white-space: nowrap;\n}\n.rk-sub {\n  margin: 0;\n  padding: 6px 11px 0;\n  font-size: 11.5px;\n  color: var(--muted);\n}\n.rk-list {\n  list-style: none;\n  margin: 0;\n  padding: 6px 11px 10px;\n}\n.rk-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 7px 2px;\n  border-bottom: 1px solid rgba(30, 33, 48, .12);\n}\n.rk-row:last-child {\n  border-bottom: 0;\n  padding-bottom: 2px;\n}\n.rk-left {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n.rk-rank {\n  min-width: 24px;\n  text-align: center;\n  font-weight: 850;\n  font-size: 14px;\n  color: var(--ink);\n}\n.rk-nick {\n  font-weight: 750;\n  font-size: 14px;\n  color: var(--ink);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.rk-right {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  flex-shrink: 0;\n}\n.rk-share {\n  font-size: 11px;\n  font-weight: 800;\n  padding: 1px 6px;\n  border-radius: 999px;\n  background: #fff;\n  color: #363946;\n  border: 1px solid rgba(30, 33, 48, .22);\n}\n.rk-val {\n  font-weight: 850;\n  font-size: 14px;\n  color: #1b1d24;\n  font-variant-numeric: tabular-nums;\n}\n.rk-empty {\n  padding: 12px 11px;\n  font-size: 13px;\n  color: var(--muted);\n  font-style: italic;\n}\n\n/* Podzakładka Hall of Fame */\n.hof-podium {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  align-items: end;\n  gap: 8px;\n  margin-bottom: 12px;\n}\n.hof-slot {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  text-align: center;\n  min-width: 0;\n}\n.hof-slot-card {\n  width: 100%;\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 12px 12px 4px 4px;\n  padding: 9px 6px 8px;\n  box-shadow: 0 4px 12px rgba(0, 0, 0, .18);\n  min-width: 0;\n}\n.hof-slot.p1 .hof-slot-card {\n  background: linear-gradient(180deg, #fff6d6, #ffebc2);\n  border-color: #d69412;\n}\n.hof-slot.p2 .hof-slot-card {\n  background: linear-gradient(180deg, #f4f7fc, #e6ebf4);\n  border-color: #7c8aa5;\n}\n.hof-slot.p3 .hof-slot-card {\n  background: linear-gradient(180deg, #fdf3eb, #f5e2d2);\n  border-color: #b87333;\n}\n.hof-medal {\n  font-size: 22px;\n  line-height: 1.1;\n}\n.hof-slot.p1 .hof-medal { font-size: 26px; }\n.hof-nick {\n  font-size: 13.5px;\n  font-weight: 850;\n  color: var(--ink);\n  margin-top: 3px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.hof-score {\n  font-size: 12.5px;\n  font-weight: 800;\n  color: #3a3d48;\n  margin-top: 2px;\n  font-variant-numeric: tabular-nums;\n}\n.hof-medals {\n  font-size: 10.5px;\n  color: #555a6a;\n  margin-top: 2px;\n  line-height: 1.25;\n}\n.hof-pedestal {\n  width: 100%;\n  border: 2px solid var(--line);\n  border-top: 0;\n  border-radius: 0 0 10px 10px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  font-weight: 900;\n  font-size: 15px;\n  color: #1b1d24;\n}\n.hof-slot.p1 .hof-pedestal {\n  height: 54px;\n  background: linear-gradient(180deg, #f5b82e, #dca016);\n}\n.hof-slot.p2 .hof-pedestal {\n  height: 38px;\n  background: linear-gradient(180deg, #cdd5e3, #aab5c8);\n}\n.hof-slot.p3 .hof-pedestal {\n  height: 26px;\n  background: linear-gradient(180deg, #dfb089, #c48758);\n}\n.hof-weeks-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  margin-top: 8px;\n}\n.hof-week-item {\n  background: #fff;\n  border: 1.5px solid #c9ccda;\n  border-radius: 10px;\n  padding: 8px 10px;\n}\n.hof-week-top {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 6px;\n}\n.hof-week-title {\n  font-size: 13.5px;\n  font-weight: 850;\n  color: var(--ink);\n}\n.hof-week-note {\n  font-size: 11.5px;\n  color: var(--muted);\n}\n.hof-week-badges {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 5px;\n}\n.hof-w-badge {\n  font-size: 12px;\n  font-weight: 750;\n  padding: 3px 8px;\n  border-radius: 999px;\n  background: #f1f2f6;\n  border: 1px solid #c9ccda;\n  color: var(--ink);\n}\n.hof-w-badge.p1 { background: #fff3c9; border-color: #d69412; font-weight: 850; }\n.hof-w-badge.p2 { background: #eef2f9; border-color: #8c98b0; }\n.hof-w-badge.p3 { background: #faece0; border-color: #b87333; }\n@media (max-width: 440px) {\n  .hof-podium { gap: 5px; }\n  .hof-slot-card { padding: 7px 4px 6px; }\n  .hof-nick { font-size: 11.5px; }\n  .hof-score { font-size: 11px; }\n  .hof-medals { font-size: 9.5px; }\n}\n\n/* Widok Ja */\n.me-toolbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 12px;\n}\n.me-nick-wrap {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex: 1 1 220px;\n  min-width: 0;\n}\n.me-nick-wrap label {\n  font-size: 13px;\n  font-weight: 800;\n  color: #fff;\n  white-space: nowrap;\n}\n#me-nick {\n  flex: 1;\n  min-width: 0;\n  min-height: 40px;\n  font-size: 15px;\n  font-weight: 700;\n  padding: 6px 10px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n}\n.me-tools-right {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  color: #d5d8e4;\n  font-size: 12.5px;\n}\n.me-card {\n  background: var(--card);\n  border: 2px solid var(--line);\n  border-radius: 14px;\n  padding: 12px;\n  margin-bottom: 12px;\n}\n.me-card h3 {\n  margin: 0 0 4px;\n  font-size: 15.5px;\n  font-weight: 850;\n}\n.me-kpis {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin: 10px 0;\n}\n@media (min-width: 620px) {\n  .me-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.me-kpi {\n  background: #fff;\n  border: 2px solid var(--line);\n  border-radius: 11px;\n  padding: 8px 10px;\n}\n.me-kpi.gold {\n  border-top: 5px solid var(--gold);\n  background: #fff9ea;\n}\n.me-kpi .k {\n  font-size: 11.5px;\n  color: var(--muted);\n  font-weight: 650;\n}\n.me-kpi .v {\n  font-size: 17px;\n  font-weight: 850;\n  color: var(--ink);\n  margin-top: 2px;\n  font-variant-numeric: tabular-nums;\n}\n.me-kpi .s {\n  font-size: 11.5px;\n  color: #464a57;\n  margin-top: 2px;\n}\n.me-kpi .s-gap {\n  font-size: 11px;\n  font-weight: 750;\n  color: #8a5600;\n  margin-top: 3px;\n  font-variant-numeric: tabular-nums;\n}\n.me-kpi .s-gap.lead {\n  color: var(--green-dark);\n}\n.me-cat-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n@media (min-width: 620px) {\n  .me-cat-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }\n}\n.me-cat {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 7px solid var(--fc);\n  border-radius: 10px;\n  padding: 7px 8px;\n}\n.me-cat .c-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 4px;\n  font-size: 12px;\n  font-weight: 800;\n}\n.me-cat .c-rank {\n  font-size: 11px;\n  font-weight: 800;\n  padding: 1px 6px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, .9);\n  border: 1px solid rgba(0, 0, 0, .2);\n}\n.me-cat .c-pts {\n  font-size: 14.5px;\n  font-weight: 850;\n  margin-top: 4px;\n  font-variant-numeric: tabular-nums;\n}\n.me-cat .c-gap {\n  font-size: 10.5px;\n  font-weight: 700;\n  color: #464a57;\n  margin-top: 3px;\n  line-height: 1.25;\n  font-variant-numeric: tabular-nums;\n  word-break: break-word;\n}\n.me-cat .c-gap.lead {\n  color: var(--green-dark);\n}\n.me-res-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-top: 8px;\n}\n@media (min-width: 620px) {\n  .me-res-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.me-res {\n  text-align: left;\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 8px solid var(--fc);\n  border-radius: 11px;\n  padding: 8px 9px;\n  cursor: pointer;\n  color: var(--ink);\n  font: inherit;\n}\n.me-res.active {\n  box-shadow: 0 0 0 3px var(--blue);\n  background: #fff;\n}\n.me-res .r-lbl {\n  font-size: 11.5px;\n  font-weight: 750;\n  color: #3a3d48;\n  line-height: 1.25;\n}\n.me-res .r-val {\n  font-size: 17px;\n  font-weight: 850;\n  margin: 3px 0 2px;\n  font-variant-numeric: tabular-nums;\n}\n.me-res .r-delta {\n  font-size: 11.5px;\n  font-weight: 750;\n  color: var(--muted);\n}\n.me-res .r-delta.up { color: var(--green-dark); }\n.me-res .r-delta.down { color: var(--red); }\n.me-chart-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 8px;\n}\n#me-chart-select {\n  min-height: 40px;\n  font-size: 14.5px;\n  font-weight: 750;\n  padding: 6px 10px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n  max-width: 100%;\n}\n.me-chart-meta {\n  font-size: 12.5px;\n  font-weight: 700;\n  color: var(--muted);\n}\n.me-chart-toggle {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  background: #f5f6fb;\n  border: 1.5px solid #d5d9e8;\n  border-radius: 10px;\n  padding: 7px 10px;\n  margin-bottom: 8px;\n  cursor: pointer;\n  user-select: none;\n}\n.me-chart-toggle-l {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  font-size: 13px;\n  font-weight: 700;\n  color: var(--ink);\n}\n.me-chart-toggle input[type=\"checkbox\"] {\n  width: 17px;\n  height: 17px;\n  accent-color: var(--blue);\n  cursor: pointer;\n  margin: 0;\n  flex: none;\n}\n.me-chart-mode {\n  font-size: 12px;\n  font-weight: 750;\n  color: var(--blue-dark);\n  background: #e7eefc;\n  border: 1px solid #c4d5fa;\n  border-radius: 999px;\n  padding: 2px 9px;\n}\n.me-detail {\n  background: #fff;\n  border: 1.5px solid #c9ccda;\n  border-radius: 10px;\n  padding: 7px 10px;\n  font-size: 13px;\n  margin-bottom: 8px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.me-svg-wrap {\n  background: #fff;\n  border: 2px solid var(--line);\n  border-radius: 12px;\n  padding: 8px 6px 4px;\n  overflow: hidden;\n}\n#me-chart {\n  display: block;\n  width: 100%;\n  height: auto;\n}\n.me-pt {\n  cursor: pointer;\n}\n.me-hist-wrap {\n  margin-top: 10px;\n  max-height: 220px;\n  overflow: auto;\n  border: 1.5px solid #c9ccda;\n  border-radius: 10px;\n  background: #fff;\n}\n.me-hist {\n  width: 100%;\n  border-collapse: collapse;\n  font-size: 12.5px;\n}\n.me-hist th, .me-hist td {\n  padding: 6px 8px;\n  border-bottom: 1px solid #ececf2;\n}\n.me-hist th {\n  position: sticky;\n  top: 0;\n  background: #e9e7f2;\n  cursor: default;\n  z-index: 1;\n}\n.me-hist th:first-child, .me-hist td:first-child {\n  position: static;\n  text-align: left;\n  font-weight: 600;\n  background: inherit;\n}\n.me-hist tbody tr {\n  cursor: pointer;\n}\n.me-hist tbody tr.selected td {\n  background: #e6f2ff;\n  font-weight: 750;\n}\n.delta-up { color: var(--green-dark); font-weight: 750; }\n.delta-down { color: var(--red); font-weight: 750; }\n\n/* Osiągnięcia w Profilu gracza */\n.ach-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-bottom: 8px;\n}\n.ach-head-right {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n.ach-count-pill {\n  font-size: 12px;\n  font-weight: 850;\n  padding: 2px 9px;\n  border-radius: 999px;\n  background: #fff;\n  color: var(--ink);\n  border: 1.5px solid var(--line);\n}\n.ach-streak-pill {\n  font-size: 12px;\n  font-weight: 850;\n  padding: 2px 9px;\n  border-radius: 999px;\n  background: #fff3d1;\n  color: #6b4500;\n  border: 1.5px solid #c98a18;\n}\n.ach-streak-pill.daily {\n  background: #e6f2ff;\n  color: #0f4c81;\n  border-color: #2f7de1;\n}\n.ach-streak-pill.record {\n  background: #fff5e0;\n  color: #7a4600;\n  border-color: #d9931c;\n}\n.ach-streak-pill.month {\n  background: #e8f8ed;\n  color: #145e2d;\n  border-color: #2fa15b;\n}\n.pulse-bar {\n  background: rgba(255, 255, 255, .08);\n  border: 1px solid rgba(255, 255, 255, .16);\n  border-radius: 10px;\n  padding: 6px 10px;\n  margin: 0 0 9px;\n  font-size: 12.5px;\n  font-weight: 600;\n  color: #e2e8f5;\n  line-height: 1.35;\n}\n.pulse-bar[hidden] {\n  display: none !important;\n}\n.goal-bar {\n  background: linear-gradient(135deg, rgba(245, 184, 46, .14), rgba(71, 196, 106, .10));\n  border: 1px solid rgba(245, 184, 46, .42);\n  border-radius: 10px;\n  padding: 7px 10px;\n  margin: 0 0 9px;\n  color: #f4f6fc;\n  font-size: 12.5px;\n  line-height: 1.35;\n}\n.goal-bar[hidden] {\n  display: none !important;\n}\n.goal-top {\n  font-weight: 700;\n  color: #ffe9ad;\n  margin-bottom: 5px;\n}\n.goal-track {\n  height: 7px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, .14);\n  overflow: hidden;\n  margin-bottom: 4px;\n}\n.goal-fill {\n  height: 100%;\n  border-radius: 999px;\n  background: linear-gradient(90deg, #47c46a, #f5b82e);\n  transition: width .25s ease;\n}\n.goal-sub {\n  font-size: 12px;\n  color: #dce3f2;\n  font-weight: 600;\n}\n.effect-card {\n  border-left-color: var(--green);\n}\n.effect-list {\n  display: grid;\n  gap: 7px;\n  margin: 0 0 14px;\n  max-height: 48vh;\n  overflow-y: auto;\n}\n.effect-row {\n  background: #fff;\n  border: 1.5px solid #cfd3e2;\n  border-radius: 10px;\n  padding: 7px 10px;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n.effect-k {\n  font-size: 11.5px;\n  font-weight: 750;\n  color: var(--muted);\n}\n.effect-v {\n  font-size: 13.5px;\n  font-weight: 750;\n  color: var(--ink);\n  line-height: 1.35;\n}\n.effect-v.up { color: var(--green-dark); }\n.effect-badge-new {\n  display: inline-block;\n  margin: 2px 4px 0 0;\n  padding: 2px 8px;\n  border-radius: 999px;\n  background: #fff3d1;\n  border: 1px solid #d9931c;\n  color: #6b4500;\n  font-size: 12px;\n  font-weight: 750;\n}\n.ach-bar {\n  height: 9px;\n  border-radius: 999px;\n  background: #dcd8cc;\n  border: 1.5px solid var(--line);\n  overflow: hidden;\n  margin-bottom: 10px;\n}\n.ach-bar-fill {\n  height: 100%;\n  background: linear-gradient(90deg, #e59a1a, #f5b82e);\n  transition: width .25s ease;\n}\n.ach-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n@media (min-width: 620px) {\n  .ach-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n}\n.ach-tile {\n  background: #fff;\n  border: 2px solid var(--line);\n  border-left-width: 7px;\n  border-radius: 11px;\n  padding: 8px 9px;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n}\n.ach-tile.tier-bronze { border-left-color: #b87333; background: #fdf5ec; }\n.ach-tile.tier-silver { border-left-color: #7c8aa5; background: #f3f6fb; }\n.ach-tile.tier-gold { border-left-color: #e29d13; background: #fff9e6; }\n.ach-tile.tier-epic { border-left-color: #7e52c7; background: #f5f0fd; }\n.ach-tile.tier-legend { border-left-color: #d94626; background: linear-gradient(135deg, #fff6db, #ffe6dc); }\n.ach-tile.tier-locked { border-left-color: #9ba0b2; background: #eceae2; opacity: .82; }\n.ach-top {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 5px;\n}\n.ach-title {\n  font-size: 12.5px;\n  font-weight: 850;\n  color: var(--ink);\n  line-height: 1.25;\n}\n.ach-tier {\n  font-size: 10px;\n  font-weight: 850;\n  text-transform: uppercase;\n  padding: 1px 6px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, .9);\n  border: 1px solid rgba(30, 33, 48, .22);\n  color: #24262e;\n  white-space: nowrap;\n  flex-shrink: 0;\n}\n.ach-detail {\n  font-size: 11.5px;\n  color: #464a57;\n  line-height: 1.3;\n}\n.ach-next {\n  font-size: 10.5px;\n  color: #626675;\n  margin-top: 2px;\n}\n.ach-locked-wrap {\n  margin-top: 10px;\n}\n.ach-locked-wrap summary {\n  cursor: pointer;\n  font-size: 12.5px;\n  font-weight: 800;\n  color: #3a3d48;\n  user-select: none;\n  padding: 4px 0;\n}\n.ach-locked-wrap .ach-grid {\n  margin-top: 8px;\n}\n\n/* Podwidok Trendy klanu */\n.subtabs {\n  display: grid;\n  grid-template-columns: repeat(2, 1fr);\n  gap: 8px;\n  margin-bottom: 12px;\n}\n.subtabs button {\n  min-height: 42px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  padding: 7px 10px;\n  font: 750 13.5px/1.15 inherit;\n  background: #535a73;\n  color: #fff;\n  cursor: pointer;\n}\n.subtabs button[aria-pressed=\"true\"] {\n  background: var(--blue);\n  color: #fff;\n}\n.tr-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-top: 8px;\n}\n@media (min-width: 620px) {\n  .tr-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n}\n.tr-ov {\n  background: var(--ft);\n  border: 2px solid var(--line);\n  border-left: 7px solid var(--fc);\n  border-radius: 10px;\n  padding: 8px 9px;\n}\n.tr-ov .o-lbl {\n  font-size: 11.5px;\n  font-weight: 800;\n  color: #24262e;\n}\n.tr-ov .o-avg {\n  font-size: 17px;\n  font-weight: 850;\n  margin: 3px 0 2px;\n  font-variant-numeric: tabular-nums;\n}\n.tr-ov .o-sub {\n  font-size: 11px;\n  color: #464a57;\n  line-height: 1.3;\n}\n.tr-res-line {\n  white-space: nowrap;\n  font-variant-numeric: tabular-nums;\n  line-height: 1.35;\n}\n#trends-chart {\n  display: block;\n  width: 100%;\n  height: auto;\n}\n#trends-cat-select, #trends-growth-select, #trends-pct-select, #trends-drop-select {\n  min-height: 40px;\n  font-size: 14px;\n  font-weight: 750;\n  padding: 6px 10px;\n  border: 2px solid var(--line);\n  border-radius: 10px;\n  background: #fff;\n  color: var(--ink);\n  max-width: 100%;\n}\n</style>\n</head>\n<body>\n<header>\n  <div class=\"head-inner\">\n    <div class=\"head-top\">\n      <h1><img class=\"brand-icon\" src=\"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAUEBAQEAwUEBAQGBQUGCA0ICAcHCBALDAkNExAUExIQEhIUFx0ZFBYcFhISGiMaHB4fISEhFBkkJyQgJh0gISD/2wBDAQUGBggHCA8ICA8gFRIVICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICD/wAARCAA4ADgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD4zX7wrWtpRbRHbnLjn8OR/n3rLj+9WiRvtUUHB9apEstxXHmCJl3JJFyvyZDc5xWpFqy/Y5R5AJcj0CZ9fXr2FUdF0641CQCN5CB8qHJxurXTwzq//CWJpUVnJJO2GACcEkdcGkBjTPJHDcytI0kkuAzAFcAn9frVS6nS4jzhiy8A+mTk/wCH4Vr69pdzpV35F07iOT7zZ+42ayIVKieNyGdcEZ/iFUlrYG9NDJxgmipJDlzkAfSikVcW3QsegPPerlzJ88i7fLVRtA9Kr24HGTgDkmmyvv3SdmboafQR2vht4f7LktNVnu4rQws9sLWMMTN2B78mnxan4iGlmVdZb7YP3C2u798Ie7A9evFcdb3s7eXbtIwj6feI210qaLci+F4Z0EQXZvDg/Ltxit5V1KMY8uxlGDjJyvuX/E4EmmJBpEl5NZpbo919pQDbN3x3/HNcYsjK6t1LJtJ/rSXN5cq0tuJmMWduNxORUQbMSt/dODmlVq+1nzWsFKn7OPLe5FKCCaKmuCpwR6UVgagoIt2PTtmmbC0eB/D1qV3DJtXgfnTIpjE+CMqBjHrQwRFCypL8+dp4rfEGqrZCUXP7kjOA/b1rHaFCwcNlG7jtUaxTO21SxUcEg8UhhIPNlOwkqOM0+QBE29OhqURrGn73hV6AdSajCtcTcqcHoBQIi3boyD2oqaS32Luz3ooERRZbAA5HYVYMSOBvIQn8f5UUUxitbzWzICQ8L4PXjPv6GnNNs6pgA8j0NFFS9xiR2zXDBien3Yx1PvVr9zal40dWlJChB2/GiimhFC4c+azAnafWiiimCP/Z\" alt=\"\" width=\"28\" height=\"28\"><span>DeathKing · DKG</span></h1>\n      <div class=\"head-actions\">\n        <span id=\"mode\" class=\"mode\"></span>\n        <button type=\"button\" id=\"me\" class=\"me-btn\" aria-pressed=\"false\" hidden>👤 Profil</button>\n        <button type=\"button\" id=\"logout\" class=\"logout-btn\" aria-label=\"Wyloguj\" title=\"Wyloguj\" hidden><svg viewBox=\"0 0 24 24\" width=\"15\" height=\"15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/><polyline points=\"16 17 21 12 16 7\"/><line x1=\"21\" y1=\"12\" x2=\"9\" y2=\"12\"/></svg></button>\n      </div>\n    </div>\n    <nav class=\"tabs\" id=\"tabs\" aria-label=\"Widoki aplikacji\" hidden>\n      <button type=\"button\" id=\"resources\" aria-pressed=\"true\">Zasoby</button>\n      <button type=\"button\" id=\"parameters\" aria-pressed=\"false\">Poziomy i bonusy</button>\n      <button type=\"button\" id=\"clan\" aria-pressed=\"false\">Cały klan</button>\n      <button type=\"button\" id=\"rankings\" aria-pressed=\"false\">Rankingi</button>\n    </nav>\n  </div>\n</header>\n\n<div id=\"pin-gate\" class=\"pin-wrap\" hidden>\n  <form id=\"pin-form\" class=\"pin-card\" novalidate>\n    <h2>🔒 Dostęp dla klanu</h2>\n    <p class=\"pin-hint\">Wpisz PIN klanu, aby otworzyć formularz i podgląd zasobów. Na tym urządzeniu wystarczy wpisać go raz.</p>\n    <label class=\"big\" for=\"pin-input\">PIN klanu</label>\n    <div class=\"pin-row\">\n      <input id=\"pin-input\" type=\"password\" inputmode=\"numeric\" autocomplete=\"off\" placeholder=\"Wpisz PIN\">\n      <button type=\"button\" id=\"pin-toggle\" class=\"pin-toggle\" aria-label=\"Pokaż lub ukryj PIN\">👁</button>\n    </div>\n    <button type=\"submit\" id=\"pin-submit\" class=\"save\">🔓 Wejdź</button>\n    <p id=\"pin-error\" class=\"pin-err\" role=\"status\" aria-live=\"polite\"></p>\n  </form>\n</div>\n\n<main id=\"main\" hidden>\n  <div class=\"box\" id=\"player-box\">\n    <label class=\"big\" for=\"nick\">Twój nick</label>\n    <select id=\"nick\"><option value=\"\">— wybierz swój nick —</option></select>\n    <div class=\"meta\" id=\"meta\"></div>\n  </div>\n\n  <form id=\"update\" novalidate>\n    <div class=\"pulse-bar\" id=\"today-pulse\" hidden></div>\n    <div class=\"goal-bar\" id=\"goal-bar\" hidden></div>\n    <p class=\"hint\" id=\"instructions\">Puste pole zachowuje wartość. Wpisz 0, jeśli zasób się skończył. Wpisanie wszystkich 8 zasobów automatycznie potwierdza cały stan.</p>\n    <div id=\"fields\"></div>\n  </form>\n\n  <section id=\"clan-view\" hidden>\n    <div class=\"clan-toolbar\">\n      <span id=\"clan-updated\">Dane z zakładki Zasoby graczy</span>\n      <button type=\"button\" class=\"btn-sec\" id=\"clan-refresh\">↻ Odśwież</button>\n    </div>\n    <div class=\"subtabs\" role=\"tablist\" aria-label=\"Podwidoki klanu\">\n      <button type=\"button\" id=\"clan-sub-table\" aria-pressed=\"true\">📋 Stany i tabela</button>\n      <button type=\"button\" id=\"clan-sub-trends\" aria-pressed=\"false\">📈 Trendy klanu</button>\n    </div>\n    <div id=\"clan-table-panel\" class=\"tr-blk\">\n      <div id=\"clan-loading\" class=\"clan-loading\" hidden>Ładowanie danych całego klanu…</div>\n      <div id=\"clan-error\" class=\"clan-error\" hidden>\n        <strong>Nie udało się wczytać widoku klanu</strong>\n        <p id=\"clan-error-msg\"></p>\n        <button type=\"button\" class=\"btn-sec\" id=\"clan-retry\">Spróbuj ponownie</button>\n      </div>\n      <div id=\"clan-content\" hidden>\n        <div class=\"stats\" id=\"clan-stats\"></div>\n        <div class=\"sumy\" id=\"clan-leader\" hidden></div>\n        <div class=\"sumy\" id=\"clan-sums\"></div>\n        <input class=\"search\" id=\"clan-search\" type=\"search\" autocomplete=\"off\" placeholder=\"🔍 Szukaj nicku…\">\n        <div class=\"tw\"><table id=\"clan-table\"></table></div>\n        <p class=\"hint\">Kliknij nagłówek kolumny, aby posortować. Czerwona data = ostatnie pełne potwierdzenie starsze niż 7 dni.</p>\n      </div>\n    </div>\n    <div id=\"clan-trends-panel\" class=\"tr-blk\" hidden>\n      <div id=\"trends-loading\" class=\"clan-loading tr-blk\" hidden>Ładowanie trendów i statystyk klanu…</div>\n      <div id=\"trends-error\" class=\"clan-error tr-blk\" hidden>\n        <strong>Nie udało się wczytać trendów klanu</strong>\n        <p id=\"trends-error-msg\"></p>\n        <button type=\"button\" class=\"btn-sec\" id=\"trends-retry\">Spróbuj ponownie</button>\n      </div>\n      <div id=\"trends-content\" class=\"tr-blk\" hidden>\n        <div class=\"me-card\">\n          <div class=\"me-chart-head\">\n            <div>\n              <h3>📈 Potencjał punktowy klanu · tydzień po tygodniu</h3>\n              <div class=\"me-chart-meta\" id=\"trends-chart-meta\"></div>\n            </div>\n            <select id=\"trends-cat-select\" aria-label=\"Wybierz kategorię potencjału\"></select>\n          </div>\n          <div class=\"me-svg-wrap\">\n            <svg id=\"trends-chart\" viewBox=\"0 0 640 230\" role=\"img\" aria-label=\"Wykres potencjału punktowego klanu tydzień po tygodniu\"></svg>\n          </div>\n          <div class=\"me-hist-wrap\">\n            <table class=\"me-hist\">\n              <thead id=\"trends-weekly-head\">\n                <tr><th>Tydzień</th><th>Potencjał pkt</th><th>Zmiana</th></tr>\n              </thead>\n              <tbody id=\"trends-weekly-body\"></tbody>\n            </table>\n          </div>\n          <p class=\"leader-foot\" id=\"trends-weekly-note\"></p>\n        </div>\n        <div class=\"me-card\">\n          <h3>📊 Przekrój klanu — poziomy i bonusy Tech</h3>\n          <p class=\"sumy-note\">Średnia, mediana i maksimum wśród aktywnych wpisów w bazie klanu.</p>\n          <div class=\"tr-grid\" id=\"trends-overview\"></div>\n        </div>\n        <div class=\"me-card\">\n          <div class=\"me-chart-head\">\n            <div>\n              <h3>🚀 Największe przyrosty (ostatnie 7 dni) · Top 5</h3>\n              <div class=\"sumy-note\" style=\"margin:0\">Suma zmian w Historii wpisów z ostatnich 7 dni</div>\n            </div>\n            <select id=\"trends-growth-select\" aria-label=\"Wybierz zasób przyrostów\"></select>\n          </div>\n          <ul class=\"rk-list\" id=\"trends-growth-list\"></ul>\n        </div>\n        <div class=\"me-card\">\n          <div class=\"me-chart-head\">\n            <div>\n              <h3>📈 Największy progres % (ostatnie 7 dni) · Top 5</h3>\n              <div class=\"sumy-note\" id=\"trends-pct-note\" style=\"margin:0\">Wzrost procentowy w ostatnich 7 dniach</div>\n            </div>\n            <select id=\"trends-pct-select\" aria-label=\"Wybierz zasób progresu procentowego\"></select>\n          </div>\n          <ul class=\"rk-list\" id=\"trends-pct-list\"></ul>\n        </div>\n        <div class=\"me-card\">\n          <div class=\"me-chart-head\">\n            <div>\n              <h3>📉 Największe spadki (ostatnie 7 dni) · Top 5</h3>\n              <div class=\"sumy-note\" style=\"margin:0\">Suma zmian w Historii wpisów z ostatnich 7 dni</div>\n            </div>\n            <select id=\"trends-drop-select\" aria-label=\"Wybierz zasób spadków\"></select>\n          </div>\n          <ul class=\"rk-list\" id=\"trends-drop-list\"></ul>\n        </div>\n      </div>\n    </div>\n  </section>\n\n  <section id=\"rankings-view\" hidden>\n    <div class=\"clan-toolbar\">\n      <span id=\"rankings-updated\">Dane z zakładki Panel lidera</span>\n      <button type=\"button\" class=\"btn-sec\" id=\"rankings-refresh\">↻ Odśwież</button>\n    </div>\n    <div class=\"subtabs\" role=\"tablist\" aria-label=\"Widok rankingów\">\n      <button type=\"button\" id=\"rk-sub-weekly\" aria-pressed=\"true\">🏆 Rankingi tygodnia</button>\n      <button type=\"button\" id=\"rk-sub-hof\" aria-pressed=\"false\">🏛️ Hall of Fame</button>\n    </div>\n    <div id=\"rankings-loading\" class=\"clan-loading rk-view-blk\" hidden>Ładowanie rankingów z Panelu lidera…</div>\n    <div id=\"rankings-error\" class=\"clan-error rk-view-blk\" hidden>\n      <strong>Nie udało się wczytać rankingów</strong>\n      <p id=\"rankings-error-msg\"></p>\n      <button type=\"button\" class=\"btn-sec\" id=\"rankings-retry\">Spróbuj ponownie</button>\n    </div>\n    <div id=\"rankings-content\" class=\"rk-view-blk\" hidden>\n      <div id=\"rk-weekly-panel\">\n        <div class=\"rk-summary\" id=\"rankings-summary\"></div>\n        <div id=\"rankings-hero\"></div>\n        <div class=\"rk-grid\" id=\"rankings-grid\"></div>\n        <p class=\"hint\">Rankingi aktualizują się na bieżąco zgodnie z Panelem lidera (bieżący tydzień · tylko pełne potwierdzenie).</p>\n      </div>\n      <div id=\"rk-hof-panel\" hidden>\n        <div id=\"hof-podium\"></div>\n        <div class=\"me-card\" id=\"hof-standings-card\"></div>\n        <div class=\"me-card\" id=\"hof-weeks-card\"></div>\n      </div>\n    </div>\n  </section>\n\n  <section id=\"me-view\" hidden>\n    <div class=\"me-toolbar\">\n      <div class=\"me-nick-wrap\">\n        <label for=\"me-nick\">Gracz</label>\n        <select id=\"me-nick\"><option value=\"\">— wybierz nick —</option></select>\n      </div>\n      <div class=\"me-tools-right\">\n        <span id=\"me-updated\">Ostatnie 6 tygodni</span>\n        <button type=\"button\" class=\"btn-sec\" id=\"me-refresh\">↻ Odśwież</button>\n      </div>\n    </div>\n    <p id=\"me-empty\" class=\"empty me-blk\" hidden>Wybierz nick powyżej, aby zobaczyć swoje statystyki, pozycję w rankingu klanu i wykres zmian z ostatnich 6 tygodni.</p>\n    <div id=\"me-loading\" class=\"clan-loading me-blk\" hidden>Ładowanie Twoich statystyk i historii…</div>\n    <div id=\"me-error\" class=\"clan-error me-blk\" hidden>\n      <strong>Nie udało się wczytać Twoich statystyk</strong>\n      <p id=\"me-error-msg\"></p>\n      <button type=\"button\" class=\"btn-sec\" id=\"me-retry\">Spróbuj ponownie</button>\n    </div>\n    <div id=\"me-content\" class=\"me-blk\" hidden>\n      <div class=\"me-card\" id=\"me-hero\"></div>\n      <div class=\"me-card\" id=\"me-resources\"></div>\n      <div class=\"me-card\" id=\"me-chart-card\">\n        <div class=\"me-chart-head\">\n          <div>\n            <h3>📈 Historia zmian między wpisami (6 tygodni)</h3>\n            <div class=\"me-chart-meta\" id=\"me-chart-meta\"></div>\n          </div>\n          <select id=\"me-chart-select\" aria-label=\"Wybierz zasób na wykres\"></select>\n        </div>\n        <label class=\"me-chart-toggle\" for=\"me-chart-daily\">\n          <span class=\"me-chart-toggle-l\">\n            <input type=\"checkbox\" id=\"me-chart-daily\">\n            <span>Tylko najaktualniejszy wpis danego dnia</span>\n          </span>\n          <span class=\"me-chart-mode\" id=\"me-chart-mode\">Tryb: wpis po wpisie</span>\n        </label>\n        <div class=\"me-detail\" id=\"me-chart-detail\"></div>\n        <div class=\"me-svg-wrap\">\n          <svg id=\"me-chart\" viewBox=\"0 0 640 240\" role=\"img\" aria-label=\"Wykres zmian zasobu w ostatnich 6 tygodniach\"></svg>\n        </div>\n        <div class=\"me-hist-wrap\" id=\"me-hist-wrap\">\n          <table class=\"me-hist\">\n            <thead>\n              <tr><th>Data wpisu</th><th>Stan po</th><th>Zmiana</th></tr>\n            </thead>\n            <tbody id=\"me-history-body\"></tbody>\n          </table>\n        </div>\n      </div>\n      <div class=\"me-card\" id=\"me-achievements\"></div>\n    </div>\n  </section>\n</main>\n\n<div class=\"bar\" id=\"bar\" hidden>\n  <div class=\"bar-in\">\n    <button type=\"submit\" form=\"update\" class=\"save\" id=\"submit\" disabled>💾 Zapisz zasoby</button>\n    <p class=\"result\" id=\"result\" role=\"status\" aria-live=\"polite\"></p>\n  </div>\n</div>\n\n<div id=\"news-modal\" class=\"modal-backdrop\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"news-title\" hidden>\n  <div class=\"modal-card news-card\">\n    <h2 id=\"news-title\">📣 Co nowego w DeathKing?</h2>\n    <div id=\"news-body\" class=\"news-body\"></div>\n    <div class=\"modal-actions\">\n      <button type=\"button\" id=\"news-ack\" class=\"save\">Rozumiem</button>\n    </div>\n  </div>\n</div>\n\n<div id=\"effect-modal\" class=\"modal-backdrop\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"effect-title\" hidden>\n  <div class=\"modal-card effect-card\">\n    <h2 id=\"effect-title\">✨ Efekt Twojego zapisu</h2>\n    <p class=\"modal-body\" id=\"effect-sub\"></p>\n    <div class=\"effect-list\" id=\"effect-list\"></div>\n    <div class=\"modal-actions\">\n      <button type=\"button\" id=\"effect-close\" class=\"save\">Super, zamknij</button>\n    </div>\n  </div>\n</div>\n\n<div id=\"confirm-modal\" class=\"modal-backdrop\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"modal-title\" hidden>\n  <div class=\"modal-card\">\n    <h2 id=\"modal-title\">Potwierdzić cały stan zasobów?</h2>\n    <p id=\"modal-body\" class=\"modal-body\"></p>\n    <div class=\"modal-actions\">\n      <button type=\"button\" id=\"modal-full\" class=\"save\">✅ Tak, potwierdzam cały stan</button>\n      <button type=\"button\" id=\"modal-partial\" class=\"btn-partial\">✏️ Nie, zapisz tylko wpisane</button>\n      <button type=\"button\" id=\"modal-cancel\" class=\"btn-cancel\">Anuluj</button>\n    </div>\n  </div>\n</div>\n\n<script>\nconst SECTION_HSL = {\n  'Kuźnia': [212, 78],\n  'Zwierzaki': [28, 92],\n  'Umiejętności': [128, 52],\n  'Wierzchowce': [48, 95],\n  'Darowizny': [168, 48],\n  'Technologie': [268, 62],\n  'Aktywność': [268, 62],\n  'Łącznie': [45, 92]\n};\nconst SECTION_ICON = {\n  'Kuźnia': '🔨',\n  'Zwierzaki': '🐾',\n  'Umiejętności': '📘',\n  'Wierzchowce': '🐎',\n  'Darowizny': '🧪',\n  'Technologie': '⚙️',\n  'Aktywność': '🔥',\n  'Łącznie': '🏆'\n};\nconst SECTION_SHORT = {\n  'Kuźnia': 'Kuźnia',\n  'Zwierzaki': 'Zwierzaki',\n  'Umiejętności': 'Umiej.',\n  'Wierzchowce': 'Wierzch.',\n  'Darowizny': 'Darowizny',\n  'Technologie': 'Tech'\n};\nconst groups = {\n  resources: [\n    ['Kuźnia', [[3, 'Młotki']]],\n    ['Zwierzaki', [[7, 'Skorupki'], [9, 'Zwierzaki i jaja do połączenia']]],\n    ['Umiejętności', [[13, 'Kupony umiejętności']]],\n    ['Wierzchowce', [[18, 'Klucze do wierzchowców'], [21, 'Wierzchowce do połączenia']]],\n    ['Darowizny', [[24, 'Fiolki'], [25, 'Kryształy']]]\n  ],\n  parameters: [\n    ['Kuźnia', [[2, 'Poziom kuźni'], [4, 'Darmowe wykucie (%)']]],\n    ['Zwierzaki', [[6, 'Poziom zwierzaków'], [8, 'Bonus szansy (%)']]],\n    ['Umiejętności', [[12, 'Poziom umiejętności'], [14, 'Redukcja kosztu (%)']]],\n    ['Wierzchowce', [[17, 'Poziom wierzchowców'], [19, 'Redukcja kosztu (%)'], [20, 'Bonus szansy (%)']]],\n    ['Technologie', [[27, 'Tech Kuźnia (%)'], [28, 'Tech Moc (%)'], [29, 'Tech Tech (%)']]]\n  ]\n};\nconst clanColumns = [\n  { key: 2, label: 'Poziom', section: 'Kuźnia' },\n  { key: 3, label: 'Młotki', section: 'Kuźnia', isResource: true },\n  { key: 4, label: 'Darm. wyk. %', section: 'Kuźnia' },\n  { key: 6, label: 'Poziom', section: 'Zwierzaki' },\n  { key: 7, label: 'Skorupki', section: 'Zwierzaki', isResource: true },\n  { key: 8, label: 'Szansa %', section: 'Zwierzaki' },\n  { key: 9, label: 'Do połączenia', section: 'Zwierzaki', isResource: true },\n  { key: 12, label: 'Poziom', section: 'Umiejętności' },\n  { key: 13, label: 'Kupony', section: 'Umiejętności', isResource: true },\n  { key: 14, label: 'Red. kosztu %', section: 'Umiejętności' },\n  { key: 17, label: 'Poziom', section: 'Wierzchowce' },\n  { key: 18, label: 'Klucze', section: 'Wierzchowce', isResource: true },\n  { key: 19, label: 'Red. kosztu %', section: 'Wierzchowce' },\n  { key: 20, label: 'Szansa %', section: 'Wierzchowce' },\n  { key: 21, label: 'Do połączenia', section: 'Wierzchowce', isResource: true },\n  { key: 24, label: 'Fiolki', section: 'Darowizny', isResource: true },\n  { key: 25, label: 'Kryształy', section: 'Darowizny', isResource: true },\n  { key: 27, label: 'Tech Kuźnia %', section: 'Technologie' },\n  { key: 28, label: 'Tech Moc %', section: 'Technologie' },\n  { key: 29, label: 'Tech Tech %', section: 'Technologie' }\n];\nconst resourceSums = [\n  [3, 'Młotki', 'Kuźnia'],\n  [7, 'Skorupki', 'Zwierzaki'],\n  [9, 'Zwierzaki do połączenia', 'Zwierzaki'],\n  [13, 'Kupony umiejętności', 'Umiejętności'],\n  [18, 'Klucze do wierzchowców', 'Wierzchowce'],\n  [21, 'Wierzchowce do połączenia', 'Wierzchowce'],\n  [24, 'Fiolki', 'Darowizny'],\n  [25, 'Kryształy', 'Darowizny']\n];\nconst allFields = Object.fromEntries(Object.entries(groups).map(([name, cards]) =>\n  [name, cards.flatMap(([, fields]) => fields)]));\n\nconst hsl = (section, l) => {\n  const [h, s] = SECTION_HSL[section] || [0, 0];\n  return 'hsl(' + h + ',' + s + '%,' + l + '%)';\n};\nfunction fieldShade(section, index, total) {\n  const k = total > 1 ? index / (total - 1) : 0.45;\n  return {\n    c: hsl(section, Math.round(78 - k * 38)),\n    t: hsl(section, Math.round(97 - k * 12)),\n    tc: k > 0.58 ? '#fff' : '#1b1d24'\n  };\n}\nfunction clanColShade(colKey) {\n  const col = clanColumns.find(c => c.key === colKey);\n  if (!col) return { c: '#ddd', t: '#fff', tc: '#1b1d24' };\n  const inSec = clanColumns.filter(c => c.section === col.section);\n  return fieldShade(col.section, inSec.indexOf(col), inSec.length);\n}\n\nconst $ = id => document.getElementById(id);\nconst remote = typeof google !== 'undefined' && Boolean(google.script?.run);\nlet tab = 'resources';\nlet state = null;\nlet busy = false;\nlet sequence = 0;\nlet clanData = null;\nlet clanLoading = false;\nlet clanError = '';\nlet clanDirty = true;\nlet clanSeq = 0;\nlet sortKey = 'nick';\nlet sortDir = 1;\nlet meData = null;\nlet meLoading = false;\nlet meError = '';\nlet meDirty = true;\nlet meSeq = 0;\nlet selectedMeCol = 3;\nlet selectedPointIdx = -1;\nlet clanSubTab = 'table';\nlet rankingsSubTab = 'weekly';\nlet trendsData = null;\nlet trendsLoading = false;\nlet trendsError = '';\nlet trendsDirty = true;\nlet trendsSeq = 0;\nlet selectedTrendCat = 'total';\nlet selectedGrowthCol = 3;\nlet selectedPctCol = 3;\nlet selectedDropCol = 3;\nlet pulseSeq = 0;\nlet todayPulseText = '';\nlet todayGoal = null;\nconst drafts = { resources: {}, parameters: {} };\n\nconst currentDemo = {\n  2: 31, 3: 9300, 4: 15, 6: 70, 7: 420, 8: 12.5, 9: 42,\n  12: 50.5, 13: 8050, 14: 10, 17: 35, 18: 64, 19: 12, 20: 15, 21: 6,\n  24: 240, 25: 18, 27: 8, 28: 12, 29: 10\n};\nfunction demoRead() {\n  try { return JSON.parse(localStorage.getItem('forge-dkg-demo') || 'null') || { ...currentDemo }; }\n  catch { return { ...currentDemo }; }\n}\nfunction parseValue(key, raw, section, label) {\n  const value = raw.trim();\n  if (!value) return null;\n  const percent = label.includes('(%)');\n  const plain = percent ? value.replace(/\\s*%$/, '') : value;\n  const number = Number(plain.replace(',', '.'));\n  const valid = section === 'resources'\n    ? /^\\d+$/.test(plain) && Number.isSafeInteger(number)\n    : /^\\d+(?:[,.]\\d+)?$/.test(plain) && Number.isFinite(number) && number <= Number.MAX_SAFE_INTEGER;\n  if (!valid) throw Error(label + ' — odrzucono „' + value.slice(0, 40) + '”. Wpisz np. ' + (percent ? '12,5' : '31') + '.');\n  if (key === 2 && (!Number.isInteger(number) || number < 1 || number > 50)) throw Error(label + ' — wpisz cały poziom od 1 do 50.');\n  if ([4, 14, 19].includes(key) && number >= 100) throw Error(label + ' — wpisz wartość poniżej 100%.');\n  if ([27, 28, 29].includes(key) && number > 100) throw Error(label + ' — wpisz wartość od 0 do 100%.');\n  return number;\n}\nconst TOKEN_KEY = 'forge-dkg-token';\nconst NICK_KEY = 'forge-dkg-nick';\nfunction getToken() {\n  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }\n}\nfunction setToken(value) {\n  try {\n    if (value) localStorage.setItem(TOKEN_KEY, value);\n    else localStorage.removeItem(TOKEN_KEY);\n  } catch {}\n}\nfunction getSavedNick() {\n  try { return localStorage.getItem(NICK_KEY) || ''; } catch { return ''; }\n}\nfunction setSavedNick(value) {\n  try {\n    if (value) localStorage.setItem(NICK_KEY, value);\n    else localStorage.removeItem(NICK_KEY);\n  } catch {}\n}\nfunction isAuthError(error) {\n  if (!error) return false;\n  if (error.authRequired) return true;\n  return String(error.message || error).includes('Wymagany aktualny PIN klanu');\n}\nasync function request(name, payload) {\n  const token = getToken();\n  if (remote) {\n    return new Promise((resolve, reject) => {\n      const runner = google.script.run.withSuccessHandler(resolve).withFailureHandler(reject);\n      if (name === 'forgeWWWLoguj') runner.forgeWWWLoguj(payload);\n      if (name === 'forgeWWWStart') runner.forgeWWWStart(token, payload);\n      if (name === 'forgeWWWStan') runner.forgeWWWStan(payload, token);\n      if (name === 'forgeWWWZapis') runner.forgeWWWZapis({ ...payload, token });\n      if (name === 'forgeWWWKlan') runner.forgeWWWKlan(token);\n      if (name === 'forgeWWWJa') runner.forgeWWWJa(payload, token);\n      if (name === 'forgeWWWTrendy') runner.forgeWWWTrendy(token);\n      if (name === 'forgeWWWKomunikat') runner.forgeWWWKomunikat(token);\n      if (name === 'forgeWWWPuls') runner.forgeWWWPuls(token);\n    });\n  }\n  if (name === 'forgeWWWLoguj') {\n    if (String(payload || '').trim() !== '1234') return { error: 'Nieprawidłowy PIN klanu.' };\n    return { ok: true, token: 'demo-token' };\n  }\n  if (token !== 'demo-token') {\n    if (name === 'forgeWWWZapis') return { error: 'Wymagany aktualny PIN klanu.', authRequired: true };\n    throw Error('Wymagany aktualny PIN klanu.');\n  }\n  if (name === 'forgeWWWStart') { const nicks = ['DEMO Parametry']; if (payload !== undefined) return { nicks, state: payload && nicks.includes(payload) ? { current: demoRead(), confirmedAt: '2026-12-07' } : null }; return nicks; }\n  if (name === 'forgeWWWStan') return { current: demoRead(), confirmedAt: '2026-12-07' };\n  if (name === 'forgeWWWKomunikat') return { text: '' };\n  if (name === 'forgeWWWTrendy') {\n    return {\n      updatedAt: '2026-12-13 02:10',\n      confirmedWeekText: 'Potwierdzono w tygodniu: 1/3',\n      weekly: [\n        {\n          label: '07.12 · 35 os.', isCurrent: false, total: 106763002,\n          categories: { 'Kuźnia': 5048378, 'Umiejętności': 9518766, 'Wierzchowce': 46133280, 'Zwierzaki': 45978750, 'Darowizny': 83828 },\n          resources: {\n            'Kuźnia': [{ label: 'Młotki', value: 1003584 }],\n            'Umiejętności': [{ label: 'Kupony', value: 1494690 }],\n            'Wierzchowce': [{ label: 'Klucze', value: 561740 }, { label: 'Do połączenia', value: 825 }],\n            'Zwierzaki': [{ label: 'Skorupki', value: 223317 }, { label: 'Do połączenia', value: 22198 }],\n            'Darowizny': [{ label: 'Fiolki', value: 83250 }, { label: 'Kryształy', value: 4254 }]\n          }\n        },\n        {\n          label: 'Bieżący · 47 os.', isCurrent: true, total: 151701349,\n          categories: { 'Kuźnia': 6750829, 'Umiejętności': 34295906, 'Wierzchowce': 55450440, 'Zwierzaki': 55131750, 'Darowizny': 72424 },\n          resources: {\n            'Kuźnia': [{ label: 'Młotki', value: 1627007 }],\n            'Umiejętności': [{ label: 'Kupony', value: 2580300 }],\n            'Wierzchowce': [{ label: 'Klucze', value: 925300 }, { label: 'Do połączenia', value: 1601 }],\n            'Zwierzaki': [{ label: 'Skorupki', value: 502714 }, { label: 'Do połączenia', value: 26780 }],\n            'Darowizny': [{ label: 'Fiolki', value: 34665 }, { label: 'Kryształy', value: 406 }]\n          }\n        }\n      ],\n      weeklyNote: 'Szacunek według stawek Panelu lidera.',\n      overview: [\n        { label: 'Kuźnia · poziom', section: 'Kuźnia', unit: '', count: 48, avg: 31.2, median: 31, max: 42, maxNick: 'ManiaQ' },\n        { label: 'Zwierzaki · poziom', section: 'Zwierzaki', unit: '', count: 48, avg: 68.5, median: 69, max: 85, maxNick: 'Romeo1005' },\n        { label: 'Umiejętności · poziom', section: 'Umiejętności', unit: '', count: 48, avg: 52.1, median: 51, max: 66, maxNick: 'ManiaQ' },\n        { label: 'Wierzchowce · poziom', section: 'Wierzchowce', unit: '', count: 48, avg: 36.4, median: 36, max: 48, maxNick: 'Mariusz2347' },\n        { label: 'Tech Kuźnia', section: 'Technologie', unit: '%', count: 45, avg: 14.2, median: 14, max: 28, maxNick: 'Julia1005' },\n        { label: 'Tech Moc', section: 'Technologie', unit: '%', count: 45, avg: 18.6, median: 18, max: 32, maxNick: 'Mariusz2347' },\n        { label: 'Tech Tech', section: 'Technologie', unit: '%', count: 45, avg: 16.0, median: 15.5, max: 36.6, maxNick: 'ManiaQ' }\n      ],\n      growthByCol: {\n        3: [{ rank: 1, nick: 'DEMO Parametry', gain: 3200, entries: 3 }],\n        7: [{ rank: 1, nick: 'DEMO Parametry', gain: 120, entries: 2 }],\n        9: [], 13: [], 18: [], 21: [], 24: [], 25: []\n      },\n      dropByCol: {\n        3: [{ rank: 1, nick: 'DEMO Gracz 2', gain: -1800, entries: 2 }],\n        7: [], 9: [], 13: [], 18: [], 21: [], 24: [], 25: []\n      }\n    };\n  }\n  if (name === 'forgeWWWJa') {\n    const d = demoRead();\n    return {\n      nick: payload || 'DEMO Parametry',\n      updatedAt: '2026-12-12 20:55',\n      confirmedAt: '2026-12-12',\n      confirmedWeek: true,\n      confirmedWeekText: 'Potwierdzono w tygodniu: 1/3',\n      daysWithEntries: 6,\n      streakWeeks: 2,\n      streakDays: 3,\n      bestStreakDays: 3,\n      achievements: [\n        { id: 'war_ready', icon: '✅', title: 'Gotowy na wojnę', tier: 'bronze', unlocked: true, detail: 'Stan na bieżący tydzień zaliczony', nextHint: '' },\n        { id: 'streak', icon: '🔥', title: 'Seria na czas', tier: 'bronze', unlocked: true, detail: '2 tyg. z rzędu przed wojną', nextHint: 'Następny próg: 5 tyg. z rzędu (brakuje 3).' },\n        { id: 'daily_streak', icon: '⚡', title: 'Seria dzienna', tier: 'silver', unlocked: true, detail: '3 dni z rzędu', nextHint: 'Następny próg: 7 dni z rzędu (brakuje 4).' },\n        { id: 'clan_leader', icon: '👑', title: 'Lider klanu', tier: 'legend', unlocked: true, detail: '#1 w łącznym potencjale klanu', nextHint: '' },\n        { id: 'early_bird', icon: '⏰', title: 'Ranny ptaszek', tier: 'locked', unlocked: false, detail: 'Jeszcze nie w tym tygodniu', nextHint: 'Wyślij wpis zasobów w poniedziałek przed 12:00 czasu polskiego.' }\n      ],\n      current: d,\n      ranking: {\n        totalPoints: 72528628,\n        overallRank: 1,\n        rankedCount: 3,\n        clanTotalPoints: 72528628,\n        share: 1,\n        categories: [\n          { section: 'Kuźnia', points: 3072694, rank: 1, rankedCount: 1 },\n          { section: 'Umiejętności', points: 5859844, rank: 1, rankedCount: 1 },\n          { section: 'Wierzchowce', points: 36344160, rank: 1, rankedCount: 1 },\n          { section: 'Zwierzaki', points: 27200250, rank: 1, rankedCount: 1 },\n          { section: 'Darowizny', points: 51680, rank: 1, rankedCount: 1 }\n        ]\n      },\n      seriesByCol: {\n        3: [\n          { t: '2026-12-02 08:09', date: '2026-12-02', before: 2600, after: 4900, delta: 2300 },\n          { t: '2026-12-04 08:04', date: '2026-12-04', before: 4900, after: 9300, delta: 4400 },\n          { t: '2026-12-07 20:21', date: '2026-12-07', before: 9300, after: Number(d[3]) || 9300, delta: (Number(d[3]) || 9300) - 9300 }\n        ],\n        7: [{ t: '2026-12-07 20:21', date: '2026-12-07', before: 380, after: Number(d[7]) || 420, delta: 40 }],\n        9: [], 13: [], 18: [], 21: [], 24: [], 25: []\n      }\n    };\n  }\n  if (name === 'forgeWWWKlan') {\n    const d = demoRead();\n    return {\n      updatedAt: '2026-12-07 17:20',\n      leaderSummary: {\n        confirmedWeekText: 'Potwierdzono w tygodniu: 1/3',\n        totalPoints: 72528628,\n        categories: [\n          { section: 'Kuźnia', points: 3072694, top5Share: 0.45, items: [{ label: 'Młotki', value: 574543 }] },\n          { section: 'Umiejętności', points: 5859844, top5Share: 0.71, items: [{ label: 'Kupony', value: 832400 }] },\n          { section: 'Wierzchowce', points: 36344160, top5Share: 0.42, items: [{ label: 'Klucze', value: 311800 }, { label: 'Do połączenia', value: 526 }] },\n          { section: 'Zwierzaki', points: 27200250, top5Share: 0.24, items: [{ label: 'Skorupki', value: 120262 }, { label: 'Do połączenia', value: 12089 }] },\n          { section: 'Darowizny', points: 51680, top5Share: 0.36, items: [{ label: 'Fiolki', value: 42050 }, { label: 'Kryształy', value: 4815 }] }\n        ],\n        rankings: [\n          {\n            id: 'total',\n            title: 'Łączny potencjał punktowy',\n            section: 'Łącznie',\n            icon: '🏆',\n            unit: 'pkt',\n            subtitle: 'Suma 5 kategorii · bieżący tydzień (tylko pełne potwierdzenie)',\n            totalPoints: 72528628,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', share: 1, value: 72528628 }]\n          },\n          {\n            id: 'kuznia',\n            title: 'Kuźnia',\n            section: 'Kuźnia',\n            icon: '🔨',\n            unit: 'pkt',\n            totalPoints: 3072694,\n            top5Share: 1,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 3072694 }]\n          },\n          {\n            id: 'umiejetnosci',\n            title: 'Umiejętności',\n            section: 'Umiejętności',\n            icon: '📘',\n            unit: 'pkt',\n            totalPoints: 5859844,\n            top5Share: 1,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 5859844 }]\n          },\n          {\n            id: 'wierzchowce',\n            title: 'Wierzchowce',\n            section: 'Wierzchowce',\n            icon: '🐎',\n            unit: 'pkt',\n            totalPoints: 36344160,\n            top5Share: 1,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 36344160 }]\n          },\n          {\n            id: 'zwierzaki',\n            title: 'Zwierzaki',\n            section: 'Zwierzaki',\n            icon: '🐾',\n            unit: 'pkt',\n            totalPoints: 27200250,\n            top5Share: 1,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 27200250 }]\n          },\n          {\n            id: 'darowizny',\n            title: 'Darowizny',\n            section: 'Darowizny',\n            icon: '🧪',\n            unit: 'pkt',\n            totalPoints: 51680,\n            top5Share: 1,\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 51680 }]\n          },\n          {\n            id: 'najpilniejsi',\n            title: 'Najpilniejsi gracze',\n            section: 'Aktywność',\n            icon: '🔥',\n            unit: 'dni',\n            subtitle: 'Liczba dni z wpisem zasobów',\n            rows: [{ rank: 1, nick: 'DEMO Parametry', value: 7 }]\n          }\n        ]\n      },\n      hallOfFame: {\n        weeksCount: 2,\n        weeks: [\n          { week: '14.12.2026', note: 'Wojna #2', top5: [{ place: 1, nick: 'DEMO Parametry' }, { place: 2, nick: 'GraczZero' }, { place: 3, nick: 'NowyGracz' }] },\n          { week: '07.12.2026', note: 'Wojna #1', top5: [{ place: 1, nick: 'GraczZero' }, { place: 2, nick: 'DEMO Parametry' }] }\n        ],\n        standings: [\n          { rank: 1, nick: 'DEMO Parametry', top5: 2, first: 1, second: 1, third: 0, fourth: 0, fifth: 0, lastWeek: '14.12.2026' },\n          { rank: 2, nick: 'GraczZero', top5: 2, first: 1, second: 1, third: 0, fourth: 0, fifth: 0, lastWeek: '14.12.2026' },\n          { rank: 3, nick: 'NowyGracz', top5: 1, first: 0, second: 0, third: 1, fourth: 0, fifth: 0, lastWeek: '14.12.2026' }\n        ],\n        byNick: {}\n      },\n      players: [\n        { nick: 'DEMO Parametry', confirmedAt: '2026-12-07', values: d },\n        { nick: 'GraczZero', confirmedAt: '2026-11-20', values: { 2: 20, 3: 0, 4: '', 6: 50, 7: 0, 8: '', 9: '', 12: 40, 13: 100, 14: 0, 17: '', 18: 0, 19: '', 20: '', 21: '', 24: 0, 25: '', 27: '', 28: '', 29: '' } },\n        { nick: 'NowyGracz', confirmedAt: '', values: { 2: '', 3: '', 4: '', 6: '', 7: '', 8: '', 9: '', 12: '', 13: '', 14: '', 17: '', 18: '', 19: '', 20: '', 21: '', 24: '', 25: '', 27: '', 28: '', 29: '' } }\n      ]\n    };\n  }\n  const current = demoRead();\n  const updates = allFields[payload.section].flatMap(([key, label]) => {\n    const number = parseValue(key, payload.fields[key] || '', payload.section, label);\n    return number === null ? [] : [[key, number]];\n  });\n  if (!updates.length && !payload.confirm) throw Error('Wpisz przynajmniej jedną wartość lub potwierdź cały stan.');\n  updates.forEach(([key, value]) => current[key] = value);\n  localStorage.setItem('forge-dkg-demo', JSON.stringify(current));\n  return {\n    current,\n    confirmedAt: payload.confirm ? '2026-12-07' : '2026-12-07',\n    message: payload.confirm ? 'Zapis testowy. Cały stan potwierdzony.' : 'Zapis testowy. Zaktualizowano podane pola.'\n  };\n}\n\nfunction message(text, kind = '') {\n  $('result').textContent = text;\n  $('result').dataset.kind = kind;\n}\nfunction formatNumber(value) {\n  if (typeof value === 'number') {\n    return new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 8 }).format(value);\n  }\n  return 'brak';\n}\nfunction daysSince(iso) {\n  const m = typeof iso === 'string' && iso.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);\n  if (!m) return null;\n  const now = new Date();\n  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());\n  const targetUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));\n  return Math.round((todayUtc - targetUtc) / 864e5);\n}\nfunction renderMeta() {\n  const m = $('meta');\n  m.textContent = '';\n  if (!state) return;\n  m.append('Ostatnie pełne potwierdzenie: ');\n  const b = document.createElement('b');\n  if (state.confirmedAt) {\n    const d = daysSince(state.confirmedAt);\n    const suffix = d === null ? '' : d === 0 ? ' (dziś)' : d === 1 ? ' (wczoraj)' : d > 1 ? ' (' + d + ' dni temu)' : '';\n    b.textContent = state.confirmedAt + suffix;\n    b.className = d !== null && d > 7 ? 'old' : 'ok';\n  } else {\n    b.textContent = 'brak';\n  }\n  m.append(b);\n}\nfunction sync() {\n  $('nick').disabled = busy;\n  $('me-nick').disabled = busy || meLoading;\n  $('submit').disabled = busy || !state;\n  $('resources').disabled = busy;\n  $('parameters').disabled = busy;\n  $('clan').disabled = busy;\n  $('rankings').disabled = busy;\n  $('me').disabled = busy;\n  $('fields').querySelectorAll('input').forEach(input => input.disabled = busy);\n}\n\nfunction renderEdit() {\n  const resource = tab === 'resources';\n  $('submit').textContent = resource ? '💾 Zapisz zasoby' : '💾 Zapisz poziomy i bonusy';\n  $('instructions').textContent = resource\n    ? 'Puste pole zachowuje wartość. Wpisz 0, jeśli zasób się skończył. Wpisanie wszystkich 8 zasobów automatycznie potwierdza cały stan.'\n    : 'Puste pole zachowuje wartość. Procent wpisz np. jako 12,5.';\n  renderMeta();\n  $('fields').replaceChildren();\n  if (!state) {\n    const empty = document.createElement('p');\n    empty.className = 'empty';\n    empty.textContent = 'Wybierz nick powyżej, aby zobaczyć swój obecny stan.';\n    $('fields').append(empty);\n  } else {\n    for (const [heading, fields] of groups[tab]) {\n      const sec = document.createElement('section');\n      sec.className = 'sec';\n      sec.style.setProperty('--c', hsl(heading, 70));\n      sec.style.setProperty('--t', hsl(heading, 95));\n\n      const title = document.createElement('h2');\n      title.textContent = (SECTION_ICON[heading] || '') + ' ' + heading.toUpperCase();\n      sec.append(title);\n\n      const grid = document.createElement('div');\n      grid.className = 'grid';\n\n      fields.forEach(([key, label], idx) => {\n        const shade = fieldShade(heading, idx, fields.length);\n        const field = document.createElement('div');\n        field.className = 'f';\n        field.style.setProperty('--fc', shade.c);\n        field.style.setProperty('--ft', shade.t);\n        field.style.setProperty('--ftc', shade.tc);\n\n        const lbl = document.createElement('label');\n        lbl.htmlFor = 'field-' + key;\n\n        const head = document.createElement('span');\n        head.className = 'f-head';\n        const tag = document.createElement('span');\n        tag.className = 'tag';\n        tag.textContent = SECTION_SHORT[heading] || heading;\n        head.append(tag, document.createTextNode(label));\n\n        const cur = document.createElement('span');\n        cur.className = 'cur';\n        cur.textContent = 'Obecnie: ' + formatNumber(state.current[key]);\n\n        lbl.append(head, cur);\n\n        const input = document.createElement('input');\n        input.id = lbl.htmlFor;\n        input.type = 'text';\n        input.autocomplete = 'off';\n        input.inputMode = resource ? 'numeric' : 'decimal';\n        input.placeholder = 'Wpisz nową wartość';\n        input.value = drafts[tab][key] || '';\n        input.classList.toggle('changed', input.value.trim() !== '');\n        input.addEventListener('input', () => {\n          drafts[tab][key] = input.value;\n          input.classList.toggle('changed', input.value.trim() !== '');\n        });\n\n        field.append(lbl, input);\n        grid.append(field);\n      });\n\n      sec.append(grid);\n      $('fields').append(sec);\n    }\n  }\n}\n\nfunction renderClanTable() {\n  if (!clanData) return;\n  const players = clanData.players || [];\n  const q = $('clan-search').value.trim().toLowerCase();\n  const filtered = players.filter(p => !q || p.nick.toLowerCase().includes(q));\n\n  const getVal = (p, k) => {\n    if (k === 'nick') return p.nick.toLowerCase();\n    if (k === 'confirmedAt') return p.confirmedAt || '';\n    const v = p.values ? p.values[k] : '';\n    return typeof v === 'number' ? v : null;\n  };\n  filtered.sort((a, b) => {\n    const x = getVal(a, sortKey);\n    const y = getVal(b, sortKey);\n    if (x === null || x === '') return (y === null || y === '') ? 0 : 1;\n    if (y === null || y === '') return -1;\n    if (typeof x === 'string' && typeof y === 'string') {\n      return x.localeCompare(y, 'pl', { sensitivity: 'base' }) * sortDir;\n    }\n    return (x > y ? 1 : x < y ? -1 : 0) * sortDir;\n  });\n\n  // Stats\n  const total = players.length;\n  const fresh = players.filter(p => {\n    const d = daysSince(p.confirmedAt);\n    return d !== null && d <= 7;\n  }).length;\n  const missingConf = players.filter(p => !p.confirmedAt).length;\n  const st = $('clan-stats');\n  st.replaceChildren();\n  [\n    [total, 'graczy w bazie'],\n    [fresh, 'pełne potw. (≤7 dni)'],\n    [missingConf, 'bez pełnego potw.']\n  ].forEach(([n, l]) => {\n    const card = document.createElement('div');\n    card.className = 'stat';\n    const num = document.createElement('div');\n    num.className = 'n';\n    num.textContent = String(n);\n    const lbl = document.createElement('div');\n    lbl.className = 'l';\n    lbl.textContent = l;\n    card.append(num, lbl);\n    st.append(card);\n  });\n\n  // Leader panel point potential (confirmed weekly potential)\n  const leaderBox = $('clan-leader');\n  leaderBox.replaceChildren();\n  const leader = clanData.leaderSummary;\n  if (leader && Array.isArray(leader.categories) && leader.categories.length) {\n    leaderBox.hidden = false;\n    const lh3 = document.createElement('h3');\n    lh3.textContent = '🏆 Potencjał punktowy (Panel lidera · bieżący tydzień)';\n    const lnote = document.createElement('p');\n    lnote.className = 'sumy-note';\n    lnote.textContent = (leader.confirmedWeekText ? leader.confirmedWeekText + ' · ' : '') + 'tylko zasoby z pełnym potwierdzeniem';\n    const lgrid = document.createElement('div');\n    lgrid.className = 'pgrid-leader';\n    leader.categories.forEach(cat => {\n      const tile = document.createElement('div');\n      tile.className = 'pm';\n      tile.style.setProperty('--fc', hsl(cat.section, 65));\n      tile.style.setProperty('--ft', hsl(cat.section, 95));\n      const cTitle = document.createElement('div');\n      cTitle.className = 'cat';\n      cTitle.textContent = (SECTION_ICON[cat.section] || '') + ' ' + cat.section;\n      const pts = document.createElement('div');\n      pts.className = 'pts';\n      pts.textContent = typeof cat.points === 'number'\n        ? new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(Math.round(cat.points)) + ' pkt'\n        : 'brak';\n      const sub = document.createElement('div');\n      sub.className = 'sub';\n      sub.textContent = (cat.items || [])\n        .map(it => it.label + ': ' + (typeof it.value === 'number' ? formatNumber(it.value) : 'brak'))\n        .join(' · ');\n      tile.append(cTitle, pts, sub);\n      lgrid.append(tile);\n    });\n    const lfoot = document.createElement('p');\n    lfoot.className = 'leader-foot';\n    lfoot.textContent = 'Punkty za zwierzaki obejmują łączenie. Darowizny uwzględniają bonus technologii.';\n    leaderBox.append(lh3, lnote, lgrid, lfoot);\n  } else {\n    leaderBox.hidden = true;\n  }\n\n  // Resource sums (last saved values)\n  const sumBox = $('clan-sums');\n  sumBox.replaceChildren();\n  const h3 = document.createElement('h3');\n  h3.textContent = '📦 Ostatnie zapisane stany (suma zasobów)';\n  const note = document.createElement('p');\n  note.className = 'sumy-note';\n  note.textContent = 'Surowe ostatnie zapisane stany z bazy — nie są potwierdzonym potencjałem na wojnę.';\n  const sgrid = document.createElement('div');\n  sgrid.className = 'sgrid';\n  resourceSums.forEach(([key, label, section]) => {\n    const sum = players.reduce((acc, p) => acc + (typeof p.values?.[key] === 'number' ? p.values[key] : 0), 0);\n    const shade = clanColShade(key);\n    const tile = document.createElement('div');\n    tile.className = 'sm';\n    tile.style.setProperty('--fc', shade.c);\n    tile.style.setProperty('--ft', shade.t);\n    const n = document.createElement('div');\n    n.className = 'n';\n    n.textContent = formatNumber(sum);\n    const l = document.createElement('div');\n    l.className = 'l';\n    l.textContent = (SECTION_ICON[section] || '') + ' ' + label;\n    tile.append(n, l);\n    sgrid.append(tile);\n  });\n  sumBox.append(h3, note, sgrid);\n\n  // Table\n  const table = $('clan-table');\n  table.replaceChildren();\n  const thead = document.createElement('thead');\n\n  const trGroup = document.createElement('tr');\n  const gNick = document.createElement('th');\n  gNick.className = 'grp';\n  gNick.style.borderLeft = '0';\n  const gConf = document.createElement('th');\n  gConf.className = 'grp';\n  gConf.style.borderLeft = '0';\n  trGroup.append(gNick, gConf);\n\n  let prevSec = null;\n  const firstInSec = new Set();\n  clanColumns.forEach(col => {\n    if (col.section !== prevSec) {\n      firstInSec.add(col.key);\n      const th = document.createElement('th');\n      th.className = 'grp';\n      th.textContent = (SECTION_ICON[col.section] || '') + ' ' + col.section;\n      th.style.background = hsl(col.section, 70);\n      th.colSpan = clanColumns.filter(c => c.section === col.section).length;\n      trGroup.append(th);\n      prevSec = col.section;\n    }\n  });\n  thead.append(trGroup);\n\n  const allCols = [\n    { key: 'nick', label: 'Nick' },\n    { key: 'confirmedAt', label: 'Ostatnie pełne potwierdzenie' },\n    ...clanColumns\n  ];\n  const trHead = document.createElement('tr');\n  trHead.className = 'r2';\n  allCols.forEach(col => {\n    const th = document.createElement('th');\n    if (firstInSec.has(col.key)) th.classList.add('first');\n    const arrow = sortKey === col.key ? (sortDir > 0 ? ' ▲' : ' ▼') : '';\n    th.textContent = col.label + arrow;\n    if (col.section) {\n      const shade = clanColShade(col.key);\n      th.style.background = shade.c;\n      th.style.color = shade.tc;\n      th.title = col.section;\n    }\n    th.onclick = () => {\n      if (sortKey === col.key) sortDir *= -1;\n      else { sortKey = col.key; sortDir = col.key === 'nick' ? 1 : -1; }\n      renderClanTable();\n    };\n    trHead.append(th);\n  });\n  thead.append(trHead);\n  table.append(thead);\n\n  const tbody = document.createElement('tbody');\n  if (!filtered.length) {\n    const tr = document.createElement('tr');\n    const td = document.createElement('td');\n    td.colSpan = allCols.length;\n    td.className = 'empty-row';\n    td.textContent = 'Brak graczy pasujących do wyszukiwania.';\n    tr.append(td);\n    tbody.append(tr);\n  } else {\n    filtered.forEach(p => {\n      const tr = document.createElement('tr');\n      allCols.forEach(col => {\n        const td = document.createElement('td');\n        if (col.key === 'nick') {\n          td.textContent = p.nick;\n        } else if (col.key === 'confirmedAt') {\n          if (p.confirmedAt) {\n            const d = daysSince(p.confirmedAt);\n            td.textContent = p.confirmedAt;\n            td.className = d !== null && d > 7 ? 'old' : 'ok';\n          } else {\n            td.textContent = 'brak';\n            td.className = 'none';\n          }\n        } else {\n          const val = p.values ? p.values[col.key] : '';\n          const shade = clanColShade(col.key);\n          td.style.background = shade.t;\n          if (firstInSec.has(col.key)) td.classList.add('first');\n          if (typeof val === 'number') {\n            td.textContent = formatNumber(val);\n          } else {\n            td.textContent = 'brak';\n            td.classList.add('none');\n          }\n        }\n        tr.append(td);\n      });\n      tbody.append(tr);\n    });\n  }\n  table.append(tbody);\n}\n\nfunction formatInt(value) {\n  return new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(Math.round(value));\n}\n\nfunction rankMedal(rank) {\n  if (rank === 1) return '🥇';\n  if (rank === 2) return '🥈';\n  if (rank === 3) return '🥉';\n  return String(rank || '');\n}\n\nfunction buildRankingCard(rk, isHero) {\n  const card = document.createElement('div');\n  card.className = isHero ? 'rk-hero' : 'rk-card';\n  if (!isHero) {\n    card.style.setProperty('--fc', hsl(rk.section, 70));\n    card.style.setProperty('--ft', hsl(rk.section, 96));\n  }\n\n  const head = document.createElement('div');\n  head.className = 'rk-head';\n  const title = document.createElement('h3');\n  title.className = 'rk-title';\n  title.textContent = (rk.icon || SECTION_ICON[rk.section] || '') + ' ' + rk.title + ' · Top 5';\n  head.append(title);\n\n  if (typeof rk.totalPoints === 'number') {\n    const badge = document.createElement('span');\n    badge.className = 'rk-badge';\n    let txt = formatInt(rk.totalPoints) + ' ' + (rk.unit || 'pkt');\n    if (typeof rk.top5Share === 'number') {\n      txt += ' · Top 5: ' + new Intl.NumberFormat('pl-PL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rk.top5Share);\n    }\n    badge.textContent = txt;\n    head.append(badge);\n  }\n  card.append(head);\n\n  if (rk.subtitle) {\n    const sub = document.createElement('p');\n    sub.className = 'rk-sub';\n    sub.textContent = rk.subtitle;\n    card.append(sub);\n  }\n\n  const rows = Array.isArray(rk.rows) ? rk.rows : [];\n  if (!rows.length) {\n    const empty = document.createElement('div');\n    empty.className = 'rk-empty';\n    empty.textContent = 'Brak potwierdzonych wpisów w bieżącym tygodniu.';\n    card.append(empty);\n    return card;\n  }\n\n  const list = document.createElement('ul');\n  list.className = 'rk-list';\n  rows.forEach((r, idx) => {\n    const li = document.createElement('li');\n    li.className = 'rk-row';\n\n    const left = document.createElement('div');\n    left.className = 'rk-left';\n    const rankEl = document.createElement('span');\n    rankEl.className = 'rk-rank';\n    rankEl.textContent = rankMedal(typeof r.rank === 'number' ? r.rank : idx + 1);\n    const nickEl = document.createElement('span');\n    nickEl.className = 'rk-nick';\n    nickEl.textContent = r.nick;\n    left.append(rankEl, nickEl);\n\n    const right = document.createElement('div');\n    right.className = 'rk-right';\n    if (typeof r.share === 'number') {\n      const shareEl = document.createElement('span');\n      shareEl.className = 'rk-share';\n      shareEl.textContent = new Intl.NumberFormat('pl-PL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(r.share);\n      right.append(shareEl);\n    }\n    const valEl = document.createElement('span');\n    valEl.className = 'rk-val';\n    valEl.textContent = (typeof r.value === 'number' ? formatInt(r.value) : 'brak') + ' ' + (rk.unit || 'pkt');\n    right.append(valEl);\n\n    li.append(left, right);\n    list.append(li);\n  });\n  card.append(list);\n  return card;\n}\n\nfunction renderHallOfFame() {\n  const hof = clanData && clanData.hallOfFame;\n  const standings = hof && Array.isArray(hof.standings) ? hof.standings : [];\n  const weeks = hof && Array.isArray(hof.weeks) ? hof.weeks : [];\n  const podiumBox = $('hof-podium');\n  const standCard = $('hof-standings-card');\n  const weeksCard = $('hof-weeks-card');\n  podiumBox.replaceChildren();\n  standCard.replaceChildren();\n  weeksCard.replaceChildren();\n\n  if (!standings.length) {\n    const h3 = document.createElement('h3');\n    h3.textContent = '🏛️ Hall of Fame · Top 5 wojny tygodnia';\n    const note = document.createElement('p');\n    note.className = 'sumy-note';\n    note.textContent = 'Brak jeszcze wpisanych tygodni. Wpisz Top 5 w zakładce „Hall of Fame” w arkuszu Google (od wiersza 4: Tydzień i nicki #1–#5), a podium, tabela i osiągnięcie zaktualizują się automatycznie.';\n    standCard.append(h3, note);\n    weeksCard.hidden = true;\n    return;\n  }\n\n  // Podium Top 3 (#2, #1, #3)\n  const podium = document.createElement('div');\n  podium.className = 'hof-podium';\n  const order = standings.length >= 2 ? [1, 0, 2] : [0];\n  order.forEach(idx => {\n    const s = standings[idx];\n    if (!s) return;\n    const pos = idx + 1;\n    const slot = document.createElement('div');\n    slot.className = 'hof-slot p' + pos;\n\n    const card = document.createElement('div');\n    card.className = 'hof-slot-card';\n    const medal = document.createElement('div');\n    medal.className = 'hof-medal';\n    medal.textContent = rankMedal(pos);\n    const nick = document.createElement('div');\n    nick.className = 'hof-nick';\n    nick.textContent = s.nick;\n    const score = document.createElement('div');\n    score.className = 'hof-score';\n    score.textContent = s.top5 + '× w Top 5';\n    const medals = document.createElement('div');\n    medals.className = 'hof-medals';\n    medals.textContent = '🥇' + s.first + ' · 🥈' + s.second + ' · 🥉' + s.third;\n    card.append(medal, nick, score, medals);\n\n    const ped = document.createElement('div');\n    ped.className = 'hof-pedestal';\n    ped.textContent = '#' + pos;\n\n    slot.append(card, ped);\n    podium.append(slot);\n  });\n  podiumBox.append(podium);\n\n  // Full standings table\n  const sH3 = document.createElement('h3');\n  sH3.textContent = '🏅 Klasyfikacja Hall of Fame (' + weeks.length + (weeks.length === 1 ? ' tydzień' : weeks.length < 5 ? ' tygodnie' : ' tygodni') + ')';\n  const sNote = document.createElement('p');\n  sNote.className = 'sumy-note';\n  sNote.textContent = 'Liczba tygodni ukończonych w Top 5 wojny (progi odznaki: 1 / 3 / 5 / 10). Sortowanie: Top 5, potem 🥇/🥈/🥉.';\n\n  const tWrap = document.createElement('div');\n  tWrap.className = 'me-hist-wrap';\n  const tbl = document.createElement('table');\n  tbl.className = 'me-hist';\n  const thead = document.createElement('thead');\n  const thr = document.createElement('tr');\n  ['#', 'Gracz', 'Top 5', '🥇', '🥈', '🥉', '#4–5'].forEach(txt => {\n    const th = document.createElement('th');\n    th.textContent = txt;\n    thr.append(th);\n  });\n  thead.append(thr);\n  const tbody = document.createElement('tbody');\n  standings.forEach(s => {\n    const tr = document.createElement('tr');\n    const cRank = document.createElement('td');\n    cRank.textContent = s.rank <= 3 ? rankMedal(s.rank) : String(s.rank);\n    const cNick = document.createElement('td');\n    cNick.textContent = s.nick;\n    const cTop5 = document.createElement('td');\n    cTop5.textContent = String(s.top5);\n    cTop5.style.fontWeight = '850';\n    const c1 = document.createElement('td');\n    c1.textContent = String(s.first || 0);\n    const c2 = document.createElement('td');\n    c2.textContent = String(s.second || 0);\n    const c3 = document.createElement('td');\n    c3.textContent = String(s.third || 0);\n    const c45 = document.createElement('td');\n    c45.textContent = String((s.fourth || 0) + (s.fifth || 0));\n    tr.append(cRank, cNick, cTop5, c1, c2, c3, c45);\n    tbody.append(tr);\n  });\n  tbl.append(thead, tbody);\n  tWrap.append(tbl);\n  standCard.append(sH3, sNote, tWrap);\n\n  // Weekly archive\n  weeksCard.hidden = false;\n  const wH3 = document.createElement('h3');\n  wH3.textContent = '📅 Historia tygodni (Top 5 wojny)';\n  const wList = document.createElement('div');\n  wList.className = 'hof-weeks-list';\n  weeks.forEach(w => {\n    const item = document.createElement('div');\n    item.className = 'hof-week-item';\n    const top = document.createElement('div');\n    top.className = 'hof-week-top';\n    const wt = document.createElement('span');\n    wt.className = 'hof-week-title';\n    wt.textContent = w.week;\n    top.append(wt);\n    if (w.note) {\n      const wn = document.createElement('span');\n      wn.className = 'hof-week-note';\n      wn.textContent = w.note;\n      top.append(wn);\n    }\n    const badges = document.createElement('div');\n    badges.className = 'hof-week-badges';\n    (w.top5 || []).forEach(entry => {\n      const b = document.createElement('span');\n      b.className = 'hof-w-badge' + (entry.place <= 3 ? ' p' + entry.place : '');\n      b.textContent = (entry.place <= 3 ? rankMedal(entry.place) : '#' + entry.place) + ' ' + entry.nick;\n      badges.append(b);\n    });\n    item.append(top, badges);\n    wList.append(item);\n  });\n  weeksCard.append(wH3, wList);\n}\n\nfunction renderRankingsView() {\n  const isHof = rankingsSubTab === 'hof';\n  $('rk-sub-weekly').setAttribute('aria-pressed', String(!isHof));\n  $('rk-sub-hof').setAttribute('aria-pressed', String(isHof));\n  $('rankings-updated').textContent = isHof\n    ? (clanData && clanData.updatedAt ? 'Hall of Fame · odczyt: ' + clanData.updatedAt : 'Dane z zakładki Hall of Fame')\n    : (clanData && clanData.updatedAt ? 'Odczyt z Panelu lidera: ' + clanData.updatedAt : 'Dane z zakładki Panel lidera');\n  $('rankings-refresh').disabled = clanLoading;\n  $('rankings-loading').hidden = !clanLoading;\n  $('rankings-error').hidden = !clanError || clanLoading;\n  $('rankings-error-msg').textContent = clanError;\n  const leader = clanData && clanData.leaderSummary;\n  const rankings = leader && Array.isArray(leader.rankings) ? leader.rankings : [];\n  const hasData = !clanLoading && !clanError && Boolean(clanData);\n  $('rankings-content').hidden = !hasData;\n  if (!hasData) return;\n\n  $('rk-weekly-panel').hidden = isHof;\n  $('rk-hof-panel').hidden = !isHof;\n  if (isHof) {\n    renderHallOfFame();\n    return;\n  }\n\n  const summaryEl = $('rankings-summary');\n  summaryEl.replaceChildren();\n  const weekPill = document.createElement('div');\n  weekPill.className = 'rk-pill';\n  weekPill.textContent = 'Status tygodnia (Panel lidera)';\n  const weekStrong = document.createElement('strong');\n  weekStrong.textContent = (leader && leader.confirmedWeekText) ? leader.confirmedWeekText : 'Bieżący tydzień';\n  weekPill.append(weekStrong);\n\n  const totalPill = document.createElement('div');\n  totalPill.className = 'rk-pill';\n  totalPill.textContent = 'Łączny potencjał klanu';\n  const totalStrong = document.createElement('strong');\n  totalStrong.textContent = (leader && typeof leader.totalPoints === 'number')\n    ? formatInt(leader.totalPoints) + ' pkt'\n    : 'brak danych';\n  totalPill.append(totalStrong);\n  summaryEl.append(weekPill, totalPill);\n\n  const heroBox = $('rankings-hero');\n  const gridBox = $('rankings-grid');\n  heroBox.replaceChildren();\n  gridBox.replaceChildren();\n\n  if (!rankings.length) {\n    const empty = document.createElement('div');\n    empty.className = 'empty';\n    empty.textContent = 'Brak danych rankingowych z Panelu lidera.';\n    gridBox.append(empty);\n    return;\n  }\n\n  const hero = rankings.find(r => r.id === 'total') || rankings[0];\n  if (hero) heroBox.append(buildRankingCard(hero, true));\n  rankings.filter(r => r !== hero).forEach(rk => gridBox.append(buildRankingCard(rk, false)));\n}\n\nfunction populateTrendsSelects() {\n  const catSel = $('trends-cat-select');\n  if (!catSel.options.length) {\n    [\n      ['total', '🏆 Razem pkt'],\n      ['Kuźnia', '🔨 Kuźnia'],\n      ['Umiejętności', '📘 Umiejętności'],\n      ['Wierzchowce', '🐎 Wierzchowce'],\n      ['Zwierzaki', '🐾 Zwierzaki'],\n      ['Darowizny', '🧪 Darowizny']\n    ].forEach(([k, lbl]) => catSel.add(new Option(lbl, k)));\n    catSel.value = selectedTrendCat;\n  }\n  [\n    [$('trends-growth-select'), selectedGrowthCol],\n    [$('trends-pct-select'), selectedPctCol],\n    [$('trends-drop-select'), selectedDropCol]\n  ].forEach(([sel, val]) => {\n    if (!sel.options.length) {\n      resourceSums.forEach(([col, lbl, sec]) => {\n        sel.add(new Option((SECTION_ICON[sec] || '') + ' ' + lbl, String(col)));\n      });\n      sel.value = String(val);\n    }\n  });\n}\n\nfunction renderTrendsView() {\n  const isTrends = clanSubTab === 'trends';\n  $('clan-sub-table').setAttribute('aria-pressed', String(!isTrends));\n  $('clan-sub-trends').setAttribute('aria-pressed', String(isTrends));\n  $('clan-table-panel').hidden = isTrends;\n  $('clan-trends-panel').hidden = !isTrends;\n  if (!isTrends) return;\n\n  $('clan-updated').textContent = trendsData && trendsData.updatedAt\n    ? 'Trendy klanu · odczyt: ' + trendsData.updatedAt\n    : 'Dane z Trendy zasobów i Historii wpisów';\n  $('clan-refresh').disabled = trendsLoading;\n  $('trends-loading').hidden = !trendsLoading;\n  $('trends-error').hidden = !trendsError || trendsLoading;\n  $('trends-error-msg').textContent = trendsError;\n  const hasData = !trendsLoading && !trendsError && Boolean(trendsData);\n  $('trends-content').hidden = !hasData;\n  if (!hasData) return;\n\n  populateTrendsSelects();\n  $('trends-cat-select').value = selectedTrendCat;\n  $('trends-growth-select').value = String(selectedGrowthCol);\n  $('trends-pct-select').value = String(selectedPctCol);\n  $('trends-drop-select').value = String(selectedDropCol);\n\n  // 1. Weekly chart & table\n  const isTotal = selectedTrendCat === 'total';\n  const weekly = Array.isArray(trendsData.weekly) ? trendsData.weekly : [];\n  const pts = weekly.map(w => ({\n    label: w.label,\n    isCurrent: Boolean(w.isCurrent),\n    val: isTotal\n      ? (typeof w.total === 'number' ? w.total : null)\n      : (w.categories && typeof w.categories[selectedTrendCat] === 'number' ? w.categories[selectedTrendCat] : null),\n    resItems: (!isTotal && w.resources && Array.isArray(w.resources[selectedTrendCat]))\n      ? w.resources[selectedTrendCat]\n      : null\n  })).filter(p => p.val !== null);\n\n  const metaEl = $('trends-chart-meta');\n  if (pts.length >= 2) {\n    const prev = pts[pts.length - 2].val;\n    const last = pts[pts.length - 1].val;\n    const diff = last - prev;\n    const pct = prev > 0 ? new Intl.NumberFormat('pl-PL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(diff / prev) : '';\n    metaEl.textContent = 'Ostatni punkt: ' + formatInt(last) + ' pkt (' + formatDeltaText(diff) + (pct ? ' · ' + pct : '') + ' vs poprzedni)';\n  } else if (pts.length === 1) {\n    metaEl.textContent = 'Ostatni punkt: ' + formatInt(pts[0].val) + ' pkt';\n  } else {\n    metaEl.textContent = 'Brak punktów do wyświetlenia.';\n  }\n\n  const svg = $('trends-chart');\n  const NS = 'http://www.w3.org/2000/svg';\n  svg.replaceChildren();\n  const W = 640, H = 230;\n  const padL = 78, padR = 26, padT = 18, padB = 34;\n  const plotW = W - padL - padR;\n  const plotH = H - padT - padB;\n  const el = (tag, attrs) => {\n    const node = document.createElementNS(NS, tag);\n    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));\n    return node;\n  };\n  if (!pts.length) {\n    const t = el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: '#626675', 'font-size': 14, 'font-weight': 600 });\n    t.textContent = 'Brak historycznych danych tygodniowych.';\n    svg.append(t);\n  } else {\n    const vals = pts.map(p => p.val);\n    let minV = Math.min(...vals);\n    let maxV = Math.max(...vals);\n    if (minV === maxV) {\n      const pad = Math.max(100, Math.round(Math.abs(maxV) * 0.1));\n      minV = Math.max(0, minV - pad);\n      maxV = maxV + pad;\n    } else {\n      const span = maxV - minV;\n      minV = Math.max(0, minV - span * 0.12);\n      maxV = maxV + span * 0.1;\n    }\n    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV || 1)) * plotH;\n    const xOf = idx => pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;\n    const secKey = selectedTrendCat === 'total' ? 'Łącznie' : selectedTrendCat;\n    const strokeClr = hsl(secKey, 42);\n    const fillClr = hsl(secKey, 82);\n\n    for (let g = 0; g <= 4; g++) {\n      const frac = g / 4;\n      const y = padT + plotH * frac;\n      const tickVal = maxV - (maxV - minV) * frac;\n      svg.append(el('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: g === 4 ? '#aeb4c5' : '#eceef4', 'stroke-width': 1 }));\n      const lbl = el('text', { x: padL - 6, y: y + 4, 'text-anchor': 'end', fill: '#626675', 'font-size': 10.5, 'font-weight': 600 });\n      lbl.textContent = formatInt(tickVal);\n      svg.append(lbl);\n    }\n\n    const coords = pts.map((p, i) => [xOf(i), yOf(p.val)]);\n    if (coords.length >= 2) {\n      const baseLineY = padT + plotH;\n      const areaD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ') +\n        ' L ' + coords[coords.length - 1][0].toFixed(1) + ' ' + baseLineY +\n        ' L ' + coords[0][0].toFixed(1) + ' ' + baseLineY + ' Z';\n      svg.append(el('path', { d: areaD, fill: fillClr, opacity: 0.42 }));\n      const lineD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ');\n      svg.append(el('path', { d: lineD, fill: 'none', stroke: strokeClr, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));\n    }\n\n    pts.forEach((p, idx) => {\n      const [cx, cy] = coords[idx];\n      const dot = el('circle', {\n        cx: cx.toFixed(1),\n        cy: cy.toFixed(1),\n        r: p.isCurrent ? 7 : 5.5,\n        fill: p.isCurrent ? '#f5b82e' : '#ffffff',\n        stroke: strokeClr,\n        'stroke-width': 3\n      });\n      const ttl = document.createElementNS(NS, 'title');\n      ttl.textContent = p.label + ': ' + formatInt(p.val) + ' pkt';\n      dot.append(ttl);\n      svg.append(dot);\n\n      const anchor = pts.length === 1 ? 'middle' : idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle';\n      const dt = el('text', { x: cx.toFixed(1), y: H - 10, 'text-anchor': anchor, fill: '#464a57', 'font-size': 11, 'font-weight': 650 });\n      dt.textContent = p.label.split(' · ')[0];\n      svg.append(dt);\n    });\n  }\n\n  const wHeadRow = document.createElement('tr');\n  (isTotal\n    ? ['Tydzień', 'Potencjał pkt', 'Zmiana']\n    : ['Tydzień', 'Potencjał pkt', 'Zmiana pkt', 'Liczba zasobu', 'Zmiana zasobu']\n  ).forEach(txt => {\n    const th = document.createElement('th');\n    th.textContent = txt;\n    wHeadRow.append(th);\n  });\n  $('trends-weekly-head').replaceChildren(wHeadRow);\n\n  const wBody = $('trends-weekly-body');\n  wBody.replaceChildren();\n  for (let i = pts.length - 1; i >= 0; i--) {\n    const p = pts[i];\n    const diff = i > 0 ? p.val - pts[i - 1].val : null;\n    const tr = document.createElement('tr');\n    const tdL = document.createElement('td');\n    tdL.textContent = p.label;\n    const tdV = document.createElement('td');\n    tdV.textContent = formatInt(p.val) + ' pkt';\n    const tdD = document.createElement('td');\n    tdD.textContent = diff === null ? '—' : formatDeltaText(diff);\n    if (diff !== null) tdD.className = diff > 0 ? 'delta-up' : diff < 0 ? 'delta-down' : '';\n    tr.append(tdL, tdV, tdD);\n    if (!isTotal) {\n      const tdRes = document.createElement('td');\n      const tdResD = document.createElement('td');\n      const curItems = p.resItems || [];\n      const prevItems = (i > 0 && pts[i - 1].resItems) ? pts[i - 1].resItems : null;\n      if (!curItems.length) {\n        tdRes.textContent = '—';\n        tdResD.textContent = '—';\n      } else {\n        curItems.forEach((it, idx) => {\n          const line = document.createElement('div');\n          line.className = 'tr-res-line';\n          const valTxt = typeof it.value === 'number' ? formatInt(it.value) : '—';\n          line.textContent = curItems.length > 1 ? (it.label + ': ' + valTxt) : (valTxt + ' ' + it.label);\n          tdRes.append(line);\n\n          const dLine = document.createElement('div');\n          dLine.className = 'tr-res-line';\n          const prevIt = prevItems && prevItems[idx];\n          if (prevIt && typeof it.value === 'number' && typeof prevIt.value === 'number') {\n            const rd = it.value - prevIt.value;\n            if (rd > 0) dLine.classList.add('delta-up');\n            else if (rd < 0) dLine.classList.add('delta-down');\n            const txt = formatDeltaText(rd);\n            dLine.textContent = curItems.length > 1 ? (it.label + ': ' + txt) : txt;\n          } else {\n            dLine.textContent = '—';\n          }\n          tdResD.append(dLine);\n        });\n      }\n      tr.append(tdRes, tdResD);\n    }\n    wBody.append(tr);\n  }\n  $('trends-weekly-note').textContent = trendsData.weeklyNote || '';\n\n  // 2. Clan overview\n  const ovBox = $('trends-overview');\n  ovBox.replaceChildren();\n  (trendsData.overview || []).forEach(ov => {\n    const card = document.createElement('div');\n    card.className = 'tr-ov';\n    card.style.setProperty('--fc', hsl(ov.section, 68));\n    card.style.setProperty('--ft', hsl(ov.section, 96));\n    const lbl = document.createElement('div');\n    lbl.className = 'o-lbl';\n    lbl.textContent = (SECTION_ICON[ov.section] || '') + ' ' + ov.label;\n    const avg = document.createElement('div');\n    avg.className = 'o-avg';\n    avg.textContent = typeof ov.avg === 'number' ? formatNumber(ov.avg) + ov.unit : 'brak';\n    const sub = document.createElement('div');\n    sub.className = 'o-sub';\n    sub.textContent = ov.count\n      ? 'Med: ' + formatNumber(ov.median) + ov.unit + ' · Max: ' + formatNumber(ov.max) + ov.unit + (ov.maxNick ? ' (' + ov.maxNick + ')' : '') + ' · n=' + ov.count\n      : 'Brak danych w bazie';\n    card.append(lbl, avg, sub);\n    ovBox.append(card);\n  });\n\n  // 3. Top 5 growth & 4. Top 5 drops (7 days)\n  const wpisWord = n => n === 1 ? ' wpis' : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? ' wpisy' : ' wpisów');\n  const renderDeltaList = (listEl, mapByCol, col, emptyText, isDrop) => {\n    listEl.replaceChildren();\n    const rows = (mapByCol && Array.isArray(mapByCol[col])) ? mapByCol[col] : [];\n    if (!rows.length) {\n      const empty = document.createElement('div');\n      empty.className = 'rk-empty';\n      empty.textContent = emptyText;\n      listEl.append(empty);\n      return;\n    }\n    rows.forEach((r, idx) => {\n      const li = document.createElement('li');\n      li.className = 'rk-row';\n      const left = document.createElement('div');\n      left.className = 'rk-left';\n      const rkEl = document.createElement('span');\n      rkEl.className = 'rk-rank';\n      rkEl.textContent = rankMedal(r.rank || idx + 1);\n      const nkEl = document.createElement('span');\n      nkEl.className = 'rk-nick';\n      nkEl.textContent = r.nick;\n      left.append(rkEl, nkEl);\n\n      const right = document.createElement('div');\n      right.className = 'rk-right';\n      const cntEl = document.createElement('span');\n      cntEl.className = 'rk-share';\n      cntEl.textContent = r.entries + wpisWord(r.entries);\n      const valEl = document.createElement('span');\n      valEl.className = 'rk-val ' + (isDrop ? 'delta-down' : 'delta-up');\n      valEl.textContent = (isDrop ? '-' : '+') + formatInt(Math.abs(r.gain));\n      right.append(cntEl, valEl);\n      li.append(left, right);\n      listEl.append(li);\n    });\n  };\n  renderDeltaList($('trends-growth-list'), trendsData.growthByCol, selectedGrowthCol, 'Brak dodatnich przyrostów w ostatnich 7 dniach dla tego zasobu.', false);\n\n  const pctList = $('trends-pct-list');\n  pctList.replaceChildren();\n  const minBase = (trendsData.pctMinBaseByCol && trendsData.pctMinBaseByCol[selectedPctCol]) || 1;\n  $('trends-pct-note').textContent = 'Wzrost % z ostatnich 7 dni · próg bazowy min. ' + formatInt(minBase);\n  const pctRows = (trendsData.pctGrowthByCol && Array.isArray(trendsData.pctGrowthByCol[selectedPctCol]))\n    ? trendsData.pctGrowthByCol[selectedPctCol]\n    : [];\n  if (!pctRows.length) {\n    const empty = document.createElement('div');\n    empty.className = 'rk-empty';\n    empty.textContent = 'Brak przyrostów spełniających próg bazowy w ostatnich 7 dniach.';\n    pctList.append(empty);\n  } else {\n    const fmtPct = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });\n    pctRows.forEach((r, idx) => {\n      const li = document.createElement('li');\n      li.className = 'rk-row';\n      const left = document.createElement('div');\n      left.className = 'rk-left';\n      const rkEl = document.createElement('span');\n      rkEl.className = 'rk-rank';\n      rkEl.textContent = rankMedal(r.rank || idx + 1);\n      const nkEl = document.createElement('span');\n      nkEl.className = 'rk-nick';\n      nkEl.textContent = r.nick;\n      left.append(rkEl, nkEl);\n\n      const right = document.createElement('div');\n      right.className = 'rk-right';\n      const infoEl = document.createElement('span');\n      infoEl.className = 'rk-share';\n      infoEl.textContent = '+' + formatInt(r.gain) + ' · ' + r.entries + wpisWord(r.entries);\n      const valEl = document.createElement('span');\n      valEl.className = 'rk-val delta-up';\n      valEl.textContent = '+' + fmtPct.format(r.pct) + '%';\n      right.append(infoEl, valEl);\n      li.append(left, right);\n      pctList.append(li);\n    });\n  }\n\n  renderDeltaList($('trends-drop-list'), trendsData.dropByCol, selectedDropCol, 'Brak spadków w ostatnich 7 dniach dla tego zasobu.', true);\n}\n\nasync function loadTrends(force = false) {\n  if (trendsLoading) return;\n  if (!force && !trendsDirty && trendsData) {\n    renderTrendsView();\n    return;\n  }\n  const reqId = ++trendsSeq;\n  trendsLoading = true;\n  trendsError = '';\n  renderTrendsView();\n  try {\n    const response = await request('forgeWWWTrendy');\n    if (reqId !== trendsSeq) return;\n    if (!response || response.error) throw Error(response?.error || 'Nieprawidłowa odpowiedź serwera.');\n    trendsData = response;\n    trendsDirty = false;\n  } catch (error) {\n    if (reqId !== trendsSeq) return;\n    if (isAuthError(error)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    trendsError = (error && error.message) ? error.message : 'Nie udało się odczytać trendów klanu.';\n  } finally {\n    if (reqId === trendsSeq) {\n      trendsLoading = false;\n      renderTrendsView();\n    }\n  }\n}\n\nfunction renderClanView() {\n  if (clanSubTab === 'trends') {\n    renderTrendsView();\n    return;\n  }\n  $('clan-sub-table').setAttribute('aria-pressed', 'true');\n  $('clan-sub-trends').setAttribute('aria-pressed', 'false');\n  $('clan-table-panel').hidden = false;\n  $('clan-trends-panel').hidden = true;\n  $('clan-updated').textContent = clanData && clanData.updatedAt\n    ? 'Odczyt z Zasobów graczy: ' + clanData.updatedAt\n    : 'Dane z zakładki Zasoby graczy';\n  $('clan-refresh').disabled = clanLoading;\n  $('clan-loading').hidden = !clanLoading;\n  $('clan-error').hidden = !clanError || clanLoading;\n  $('clan-error-msg').textContent = clanError;\n  $('clan-content').hidden = clanLoading || Boolean(clanError) || !clanData;\n  if (!clanLoading && !clanError && clanData) {\n    renderClanTable();\n  }\n}\n\nasync function loadClan(force = false) {\n  if (clanLoading) return;\n  if (!force && !clanDirty && clanData) {\n    renderClanView();\n    renderRankingsView();\n    return;\n  }\n  const reqId = ++clanSeq;\n  clanLoading = true;\n  clanError = '';\n  renderClanView();\n  renderRankingsView();\n  try {\n    const response = await request('forgeWWWKlan');\n    if (reqId !== clanSeq) return;\n    if (!response || response.error) throw Error(response?.error || 'Nieprawidłowa odpowiedź serwera.');\n    clanData = response;\n    clanDirty = false;\n  } catch (error) {\n    if (reqId !== clanSeq) return;\n    if (isAuthError(error)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    clanError = (error && error.message) ? error.message : 'Nie udało się odczytać danych klanu.';\n  } finally {\n    if (reqId === clanSeq) {\n      clanLoading = false;\n      renderClanView();\n      renderRankingsView();\n    }\n  }\n}\n\nfunction formatDeltaText(delta) {\n  if (typeof delta !== 'number' || !Number.isFinite(delta)) return 'brak danych';\n  if (delta === 0) return '0 (bez zmian)';\n  return (delta > 0 ? '+' : '') + formatInt(delta);\n}\n\nconst ME_CHART_DAILY_KEY = 'forge-dkg-me-daily';\nlet meChartDaily = false;\ntry { meChartDaily = localStorage.getItem(ME_CHART_DAILY_KEY) === '1'; } catch {}\n\nfunction aggregateMeChartPoints(rawPts, dailyOnly) {\n  if (!Array.isArray(rawPts) || !rawPts.length) return [];\n  if (!dailyOnly) return rawPts;\n  const sorted = rawPts.slice().sort((a, b) => (a.ms || 0) - (b.ms || 0));\n  const byDay = new Map();\n  for (const p of sorted) {\n    const dayKey = p.date || String(p.t || '').slice(0, 10);\n    const hasDelta = typeof p.delta === 'number' && Number.isFinite(p.delta);\n    const cur = byDay.get(dayKey);\n    if (!cur) {\n      byDay.set(dayKey, {\n        ms: p.ms,\n        t: p.t,\n        date: dayKey,\n        before: p.before,\n        after: p.after,\n        delta: hasDelta ? p.delta : null,\n        hasDelta,\n        dayEntries: 1,\n      });\n    } else {\n      cur.ms = p.ms;\n      cur.t = p.t;\n      cur.after = p.after;\n      if (hasDelta) {\n        cur.delta = cur.hasDelta ? (cur.delta + p.delta) : p.delta;\n        cur.hasDelta = true;\n      }\n      cur.dayEntries += 1;\n    }\n  }\n  return Array.from(byDay.values()).map(({ hasDelta, ...item }) => item);\n}\n\nfunction populateChartSelect() {\n  const sel = $('me-chart-select');\n  if (sel.options.length) return;\n  resourceSums.forEach(([col, label, section]) => {\n    sel.add(new Option((SECTION_ICON[section] || '') + ' ' + label, String(col)));\n  });\n  sel.value = String(selectedMeCol);\n}\n\nfunction renderMeChart() {\n  if (!meData) return;\n  populateChartSelect();\n  const metaTuple = resourceSums.find(([c]) => c === selectedMeCol) || resourceSums[0];\n  selectedMeCol = metaTuple[0];\n  $('me-chart-select').value = String(selectedMeCol);\n  const [, label, section] = metaTuple;\n  const rawPts = (meData.seriesByCol && Array.isArray(meData.seriesByCol[selectedMeCol]))\n    ? meData.seriesByCol[selectedMeCol]\n    : [];\n  const pts = aggregateMeChartPoints(rawPts, meChartDaily);\n\n  $('me-chart-daily').checked = meChartDaily;\n  $('me-chart-mode').textContent = meChartDaily ? 'Tryb: 1 wpis / dzień (najaktualniejszy)' : 'Tryb: wpis po wpisie';\n\n  if (selectedPointIdx < 0 || selectedPointIdx >= pts.length) {\n    selectedPointIdx = pts.length - 1;\n  }\n\n  const net = pts.length ? pts.reduce((acc, p) => acc + (typeof p.delta === 'number' ? p.delta : 0), 0) : null;\n  const plEntries = n => n === 1 ? '1 wpis' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? n + ' wpisy' : n + ' wpisów';\n  const countTxt = !pts.length\n    ? 'brak wpisów w ostatnich 6 tygodniach'\n    : meChartDaily\n      ? (pts.length === 1 ? '1 dzień' : pts.length + ' dni') + ' (z ' + plEntries(rawPts.length) + ') · suma zmian (6 tyg.): ' + formatDeltaText(net)\n      : plEntries(pts.length) + ' · suma zmian (6 tyg.): ' + formatDeltaText(net);\n  $('me-chart-meta').textContent = (SECTION_ICON[section] || '') + ' ' + label + ' · ' + countTxt;\n\n  const detail = $('me-chart-detail');\n  detail.replaceChildren();\n  if (!pts.length) {\n    const curVal = meData.current ? meData.current[selectedMeCol] : '';\n    detail.textContent = 'Brak zapisanych zmian w oknie 6 tygodni. Obecny stan w bazie: ' + formatNumber(curVal) + '.';\n  } else {\n    const p = pts[selectedPointIdx];\n    const leftSpan = document.createElement('span');\n    const bTime = document.createElement('strong');\n    bTime.textContent = p.t;\n    leftSpan.append('Wpis: ', bTime);\n    if (meChartDaily && p.dayEntries > 1) {\n      leftSpan.append(' (ostatni z ' + p.dayEntries + ' wpisów dnia)');\n    }\n\n    const rightSpan = document.createElement('span');\n    const bAfter = document.createElement('strong');\n    bAfter.textContent = formatInt(p.after);\n    const dSpan = document.createElement('span');\n    if (typeof p.delta === 'number') {\n      dSpan.className = p.delta > 0 ? 'delta-up' : p.delta < 0 ? 'delta-down' : '';\n      dSpan.textContent = ' (' + formatDeltaText(p.delta) + ')';\n    }\n    rightSpan.append('Stan po: ', bAfter, dSpan);\n    detail.append(leftSpan, rightSpan);\n  }\n\n  const svg = $('me-chart');\n  const NS = 'http://www.w3.org/2000/svg';\n  svg.replaceChildren();\n  const W = 640, H = 240;\n  const padL = 62, padR = 20, padT = 18, padB = 34;\n  const plotW = W - padL - padR;\n  const plotH = H - padT - padB;\n  const el = (tag, attrs) => {\n    const node = document.createElementNS(NS, tag);\n    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));\n    return node;\n  };\n\n  if (!pts.length) {\n    const t = el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: '#626675', 'font-size': 14, 'font-weight': 600 });\n    t.textContent = 'Brak wpisów tego zasobu w ostatnich 6 tygodniach.';\n    svg.append(t);\n    $('me-hist-wrap').hidden = true;\n    return;\n  }\n  $('me-hist-wrap').hidden = false;\n\n  const vals = pts.map(p => p.after);\n  let minV = Math.min(...vals);\n  let maxV = Math.max(...vals);\n  if (minV === maxV) {\n    const pad = Math.max(10, Math.round(Math.abs(maxV) * 0.1));\n    minV = Math.max(0, minV - pad);\n    maxV = maxV + pad;\n  } else {\n    const span = maxV - minV;\n    minV = Math.max(0, minV - span * 0.08);\n    maxV = maxV + span * 0.08;\n  }\n  const yOf = v => padT + plotH - ((v - minV) / (maxV - minV || 1)) * plotH;\n  const xOf = idx => pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;\n\n  const strokeClr = hsl(section, 42);\n  const fillClr = hsl(section, 82);\n\n  for (let g = 0; g <= 4; g++) {\n    const frac = g / 4;\n    const y = padT + plotH * frac;\n    const tickVal = maxV - (maxV - minV) * frac;\n    svg.append(el('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: g === 4 ? '#aeb4c5' : '#eceef4', 'stroke-width': 1 }));\n    const lbl = el('text', { x: padL - 6, y: y + 4, 'text-anchor': 'end', fill: '#626675', 'font-size': 11, 'font-weight': 600 });\n    lbl.textContent = formatInt(tickVal);\n    svg.append(lbl);\n  }\n\n  const coords = pts.map((p, i) => [xOf(i), yOf(p.after)]);\n  if (coords.length >= 2) {\n    const baseLineY = padT + plotH;\n    const areaD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ') +\n      ' L ' + coords[coords.length - 1][0].toFixed(1) + ' ' + baseLineY +\n      ' L ' + coords[0][0].toFixed(1) + ' ' + baseLineY + ' Z';\n    svg.append(el('path', { d: areaD, fill: fillClr, opacity: 0.45 }));\n    const lineD = 'M ' + coords.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ');\n    svg.append(el('path', { d: lineD, fill: 'none', stroke: strokeClr, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));\n  }\n\n  const labelIdx = new Set([0, Math.floor((pts.length - 1) / 2), pts.length - 1]);\n  pts.forEach((p, idx) => {\n    const [cx, cy] = coords[idx];\n    const isSel = idx === selectedPointIdx;\n    const dot = el('circle', {\n      cx: cx.toFixed(1),\n      cy: cy.toFixed(1),\n      r: isSel ? 7 : 5,\n      fill: isSel ? '#f5b82e' : '#ffffff',\n      stroke: strokeClr,\n      'stroke-width': isSel ? 3 : 2.5,\n      class: 'me-pt'\n    });\n    const titleEl = document.createElementNS(NS, 'title');\n    titleEl.textContent = p.t + ' · Po: ' + formatInt(p.after) + (typeof p.delta === 'number' ? ' (' + formatDeltaText(p.delta) + ')' : '');\n    dot.append(titleEl);\n    dot.onclick = () => {\n      selectedPointIdx = idx;\n      renderMeChart();\n    };\n    svg.append(dot);\n\n    if (labelIdx.has(idx)) {\n      const anchor = pts.length === 1 ? 'middle' : idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle';\n      const dt = el('text', { x: cx.toFixed(1), y: H - 10, 'text-anchor': anchor, fill: '#464a57', 'font-size': 11, 'font-weight': 650 });\n      dt.textContent = p.date.slice(5).split('-').reverse().join('.');\n      svg.append(dt);\n    }\n  });\n\n  const tbody = $('me-history-body');\n  tbody.replaceChildren();\n  for (let i = pts.length - 1; i >= 0; i--) {\n    const p = pts[i];\n    const tr = document.createElement('tr');\n    if (i === selectedPointIdx) tr.className = 'selected';\n    const tdDate = document.createElement('td');\n    tdDate.textContent = (meChartDaily && p.dayEntries > 1) ? (p.t + ' (' + p.dayEntries + '×)') : p.t;\n    const tdAfter = document.createElement('td');\n    tdAfter.textContent = formatInt(p.after);\n    const tdDelta = document.createElement('td');\n    tdDelta.textContent = formatDeltaText(p.delta);\n    if (typeof p.delta === 'number') {\n      tdDelta.className = p.delta > 0 ? 'delta-up' : p.delta < 0 ? 'delta-down' : '';\n    }\n    tr.append(tdDate, tdAfter, tdDelta);\n    tr.onclick = () => {\n      selectedPointIdx = i;\n      renderMeChart();\n    };\n    tbody.append(tr);\n  }\n}\n\nfunction renderMeAchievements() {\n  const card = $('me-achievements');\n  card.replaceChildren();\n  const list = Array.isArray(meData && meData.achievements) ? meData.achievements : [];\n  if (!list.length) {\n    card.hidden = true;\n    return;\n  }\n  card.hidden = false;\n\n  const tierOrder = { legend: 5, epic: 4, gold: 3, silver: 2, bronze: 1, locked: 0 };\n  const tierLabel = { legend: 'Legenda', gold: 'Złoto', epic: 'Epik', silver: 'Srebro', bronze: 'Brąz', locked: 'Blokada' };\n  const unlocked = list.filter(a => a && a.unlocked).sort((a, b) => (tierOrder[b.tier] || 0) - (tierOrder[a.tier] || 0));\n  const locked = list.filter(a => a && !a.unlocked);\n\n  const head = document.createElement('div');\n  head.className = 'ach-head';\n  const title = document.createElement('h3');\n  title.textContent = '🏅 Osiągnięcia i odznaki';\n  const right = document.createElement('div');\n  right.className = 'ach-head-right';\n  const streakWeeks = typeof meData.streakWeeks === 'number' ? meData.streakWeeks : 0;\n  if (streakWeeks > 0) {\n    const streakPill = document.createElement('span');\n    streakPill.className = 'ach-streak-pill';\n    streakPill.textContent = '🔥 Seria: ' + streakWeeks + ' tyg.';\n    right.append(streakPill);\n  }\n  const streakDays = typeof meData.streakDays === 'number' ? meData.streakDays : 0;\n  if (streakDays > 0) {\n    const dayPill = document.createElement('span');\n    dayPill.className = 'ach-streak-pill daily';\n    dayPill.textContent = '⚡ Seria dzienna: ' + streakDays + ' ' + (streakDays === 1 ? 'dzień' : 'dni');\n    right.append(dayPill);\n  }\n  const bestStreakDays = typeof meData.bestStreakDays === 'number' ? meData.bestStreakDays : 0;\n  if (bestStreakDays > 0) {\n    const recPill = document.createElement('span');\n    recPill.className = 'ach-streak-pill record';\n    recPill.textContent = '🏆 Rekord serii: ' + bestStreakDays + ' ' + (bestStreakDays === 1 ? 'dzień' : 'dni');\n    right.append(recPill);\n  }\n  const monthActiveDays = typeof meData.monthActiveDays === 'number' ? meData.monthActiveDays : 0;\n  const monthDayOf = typeof meData.monthDayOf === 'number' ? meData.monthDayOf : 0;\n  if (monthDayOf > 0) {\n    const monthPill = document.createElement('span');\n    monthPill.className = 'ach-streak-pill month';\n    monthPill.textContent = '📅 Ten miesiąc: ' + monthActiveDays + '/' + monthDayOf + ' dni';\n    right.append(monthPill);\n  }\n  const countPill = document.createElement('span');\n  countPill.className = 'ach-count-pill';\n  countPill.textContent = unlocked.length + ' / ' + list.length;\n  right.append(countPill);\n  head.append(title, right);\n\n  const bar = document.createElement('div');\n  bar.className = 'ach-bar';\n  const fill = document.createElement('div');\n  fill.className = 'ach-bar-fill';\n  fill.style.width = Math.round((unlocked.length / list.length) * 100) + '%';\n  bar.append(fill);\n\n  card.append(head, bar);\n\n  function buildTile(a, isLocked) {\n    const tile = document.createElement('div');\n    tile.className = 'ach-tile tier-' + (isLocked ? 'locked' : (a.tier || 'bronze'));\n    const top = document.createElement('div');\n    top.className = 'ach-top';\n    const tEl = document.createElement('div');\n    tEl.className = 'ach-title';\n    tEl.textContent = (a.icon || '') + ' ' + (a.title || '');\n    const badge = document.createElement('span');\n    badge.className = 'ach-tier';\n    badge.textContent = tierLabel[isLocked ? 'locked' : (a.tier || 'bronze')] || '';\n    top.append(tEl, badge);\n    const det = document.createElement('div');\n    det.className = 'ach-detail';\n    det.textContent = isLocked ? (a.nextHint || a.detail || '') : (a.detail || '');\n    tile.append(top, det);\n    if (!isLocked && a.nextHint && /^(Następny próg:|Awansuj do)/.test(a.nextHint)) {\n      const nxt = document.createElement('div');\n      nxt.className = 'ach-next';\n      nxt.textContent = a.nextHint;\n      tile.append(nxt);\n    }\n    return tile;\n  }\n\n  if (unlocked.length) {\n    const uGrid = document.createElement('div');\n    uGrid.className = 'ach-grid';\n    unlocked.forEach(a => uGrid.append(buildTile(a, false)));\n    card.append(uGrid);\n  } else {\n    const empty = document.createElement('p');\n    empty.className = 'sumy-note';\n    empty.textContent = 'Brak zdobytych odznak — zaktualizuj zasoby przed wojną, aby odblokować pierwsze.';\n    card.append(empty);\n  }\n\n  if (locked.length) {\n    const detWrap = document.createElement('details');\n    detWrap.className = 'ach-locked-wrap';\n    const sum = document.createElement('summary');\n    sum.textContent = '🔒 Do odblokowania (' + locked.length + ')';\n    const lGrid = document.createElement('div');\n    lGrid.className = 'ach-grid';\n    locked.forEach(a => lGrid.append(buildTile(a, true)));\n    detWrap.append(sum, lGrid);\n    card.append(detWrap);\n  }\n}\n\nfunction renderMeView() {\n  const nick = $('me-nick').value;\n  $('me-refresh').disabled = meLoading || !nick;\n  $('me-nick').disabled = busy || meLoading;\n  $('me-updated').textContent = meData && meData.updatedAt\n    ? 'Odczyt: ' + meData.updatedAt\n    : 'Ostatnie 6 tygodni';\n  $('me-empty').hidden = Boolean(nick) || meLoading;\n  $('me-loading').hidden = !meLoading;\n  $('me-error').hidden = !meError || meLoading || !nick;\n  $('me-error-msg').textContent = meError;\n  const ready = !meLoading && !meError && Boolean(nick) && Boolean(meData) && meData.nick === nick;\n  $('me-content').hidden = !ready;\n  if (!ready) return;\n\n  // 1. Hero + ranking\n  const hero = $('me-hero');\n  hero.replaceChildren();\n  const h3 = document.createElement('h3');\n  h3.textContent = '👤 ' + meData.nick + ' · Twój potencjał i pozycja w klanie';\n  const note = document.createElement('p');\n  note.className = 'sumy-note';\n  note.textContent = (meData.confirmedWeekText ? meData.confirmedWeekText + ' · ' : '') + 'dane bieżącego tygodnia z Panelu lidera';\n\n  const rk = meData.ranking || {};\n  const kpis = document.createElement('div');\n  kpis.className = 'me-kpis';\n  const shareText = typeof rk.share === 'number'\n    ? new Intl.NumberFormat('pl-PL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rk.share)\n    : 'brak';\n  const d = daysSince(meData.confirmedAt);\n  const confSub = meData.confirmedWeek\n    ? 'Potwierdzono w tym tygodniu'\n    : 'Brak pełnego potw. w tym tyg.';\n  const overallGapText = rk.overallAbove\n    ? ('▲ Do #' + (rk.overallAbove.rank || '') + ' (' + rk.overallAbove.nick + '): +' + formatInt(rk.overallAbove.gap) + ' pkt')\n    : (rk.overallRank === 1 && rk.overallBelow\n      ? (rk.overallBelow.lead === 0\n        ? ('👑 Remis na #1 z ' + rk.overallBelow.nick)\n        : ('👑 Przewaga nad #' + (rk.overallBelow.rank || 2) + ' (' + rk.overallBelow.nick + '): +' + formatInt(rk.overallBelow.lead) + ' pkt'))\n      : '');\n  [\n    {\n      k: 'Łączny potencjał (tydzień)',\n      v: typeof rk.totalPoints === 'number' ? formatInt(rk.totalPoints) + ' pkt' : 'brak',\n      s: 'Udział w klanie: ' + shareText,\n      gold: true\n    },\n    {\n      k: 'Miejsce w klanie (ogólne)',\n      v: typeof rk.overallRank === 'number' ? rankMedal(rk.overallRank) + (rk.overallRank <= 3 ? ' ' + rk.overallRank : '') : 'brak',\n      s: rk.rankedCount ? 'na ' + rk.rankedCount + ' graczy w rankingu' : 'brak pełnego potw. w tyg.',\n      gapText: overallGapText,\n      gapLead: rk.overallRank === 1\n    },\n    {\n      k: 'Ostatnie pełne potwierdzenie',\n      v: meData.confirmedAt || 'brak',\n      s: d !== null ? (d === 0 ? 'dziś · ' : d === 1 ? 'wczoraj · ' : d + ' dni temu · ') + confSub : confSub\n    },\n    {\n      k: 'Aktywność wpisów',\n      v: (typeof meData.daysWithEntries === 'number' ? meData.daysWithEntries : 0) + ' dni',\n      s: 'zapisanych w Historii wpisów'\n    }\n  ].forEach(item => {\n    const box = document.createElement('div');\n    box.className = 'me-kpi' + (item.gold ? ' gold' : '');\n    const kEl = document.createElement('div');\n    kEl.className = 'k';\n    kEl.textContent = item.k;\n    const vEl = document.createElement('div');\n    vEl.className = 'v';\n    vEl.textContent = item.v;\n    const sEl = document.createElement('div');\n    sEl.className = 's';\n    sEl.textContent = item.s;\n    box.append(kEl, vEl, sEl);\n    if (item.gapText) {\n      const gapEl = document.createElement('div');\n      gapEl.className = 's-gap' + (item.gapLead ? ' lead' : '');\n      gapEl.textContent = item.gapText;\n      box.append(gapEl);\n    }\n    kpis.append(box);\n  });\n\n  const catGrid = document.createElement('div');\n  catGrid.className = 'me-cat-grid';\n  (rk.categories || []).forEach(c => {\n    const tile = document.createElement('div');\n    tile.className = 'me-cat';\n    tile.style.setProperty('--fc', hsl(c.section, 68));\n    tile.style.setProperty('--ft', hsl(c.section, 96));\n\n    const top = document.createElement('div');\n    top.className = 'c-top';\n    const nameSpan = document.createElement('span');\n    nameSpan.textContent = (SECTION_ICON[c.section] || '') + ' ' + c.section;\n    const rankSpan = document.createElement('span');\n    rankSpan.className = 'c-rank';\n    rankSpan.textContent = typeof c.rank === 'number' ? '#' + c.rank + (c.rankedCount ? '/' + c.rankedCount : '') : '—';\n    top.append(nameSpan, rankSpan);\n\n    const pts = document.createElement('div');\n    pts.className = 'c-pts';\n    pts.textContent = typeof c.points === 'number' ? formatInt(c.points) + ' pkt' : 'brak';\n    tile.append(top, pts);\n    const catGapText = c.above\n      ? ('▲ #' + (c.above.rank || '') + ' ' + c.above.nick + ': +' + formatInt(c.above.gap) + ' pkt')\n      : (c.rank === 1 && c.below\n        ? (c.below.lead === 0 ? '👑 Remis na #1' : ('👑 +' + formatInt(c.below.lead) + ' pkt nad #2'))\n        : '');\n    if (catGapText) {\n      const gEl = document.createElement('div');\n      gEl.className = 'c-gap' + (c.rank === 1 ? ' lead' : '');\n      gEl.textContent = catGapText;\n      tile.append(gEl);\n    }\n    catGrid.append(tile);\n  });\n  hero.append(h3, note, kpis, catGrid);\n\n  renderMeAchievements();\n\n  // 2. All 8 resources\n  const resCard = $('me-resources');\n  resCard.replaceChildren();\n  const rTitle = document.createElement('h3');\n  rTitle.textContent = '📦 Twoje 8 zasobów (kliknij, aby pokazać na wykresie)';\n  const rGrid = document.createElement('div');\n  rGrid.className = 'me-res-grid';\n  resourceSums.forEach(([col, label, section]) => {\n    const btn = document.createElement('button');\n    btn.type = 'button';\n    btn.className = 'me-res' + (col === selectedMeCol ? ' active' : '');\n    const shade = clanColShade(col);\n    btn.style.setProperty('--fc', shade.c);\n    btn.style.setProperty('--ft', shade.t);\n\n    const lbl = document.createElement('div');\n    lbl.className = 'r-lbl';\n    lbl.textContent = (SECTION_ICON[section] || '') + ' ' + label;\n\n    const val = document.createElement('div');\n    val.className = 'r-val';\n    const curVal = meData.current ? meData.current[col] : '';\n    val.textContent = typeof curVal === 'number' ? formatInt(curVal) : 'brak';\n\n    const series = (meData.seriesByCol && meData.seriesByCol[col]) || [];\n    const last = series.length ? series[series.length - 1] : null;\n    const dlt = document.createElement('div');\n    dlt.className = 'r-delta';\n    if (!last) {\n      dlt.textContent = 'Brak wpisów (6 tyg.)';\n    } else if (typeof last.delta === 'number') {\n      dlt.textContent = 'Ostatnio: ' + formatDeltaText(last.delta);\n      if (last.delta > 0) dlt.classList.add('up');\n      else if (last.delta < 0) dlt.classList.add('down');\n    } else {\n      dlt.textContent = 'Ostatni wpis: ' + last.date;\n    }\n\n    btn.append(lbl, val, dlt);\n    btn.onclick = () => {\n      selectedMeCol = col;\n      selectedPointIdx = -1;\n      renderMeView();\n    };\n    rGrid.append(btn);\n  });\n  resCard.append(rTitle, rGrid);\n\n  renderMeChart();\n}\n\nasync function loadMe(force = false) {\n  const nick = $('me-nick').value;\n  if (!nick) {\n    renderMeView();\n    return;\n  }\n  if (meLoading) return;\n  if (!force && !meDirty && meData && meData.nick === nick) {\n    renderMeView();\n    return;\n  }\n  const reqId = ++meSeq;\n  meLoading = true;\n  meError = '';\n  renderMeView();\n  try {\n    const response = await request('forgeWWWJa', nick);\n    if (reqId !== meSeq) return;\n    if (!response || response.error) throw Error(response?.error || 'Nieprawidłowa odpowiedź serwera.');\n    meData = response;\n    meDirty = false;\n    selectedPointIdx = -1;\n  } catch (error) {\n    if (reqId !== meSeq) return;\n    if (isAuthError(error)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    meError = (error && error.message) ? error.message : 'Nie udało się wczytać Twoich statystyk.';\n  } finally {\n    if (reqId === meSeq) {\n      meLoading = false;\n      renderMeView();\n    }\n  }\n}\n\nfunction formatPulseText(p) {\n  if (!p || typeof p.todayCount !== 'number') return '';\n  if (p.todayCount <= 0) return '👥 Dziś jeszcze nikt nie zaktualizował stanu — bądź pierwszy!';\n  const n = p.todayCount;\n  const osWord = n === 1 ? ' osoba' : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? ' osoby' : ' osób');\n  const countPart = p.totalPlayers > 0 ? (n + '/' + p.totalPlayers + osWord) : (n + osWord);\n  let tail = '';\n  if (p.lastNick) {\n    let when = '';\n    if (typeof p.minutesAgo === 'number' && Number.isFinite(p.minutesAgo)) {\n      if (p.minutesAgo < 1) when = 'przed chwilą';\n      else if (p.minutesAgo < 60) when = p.minutesAgo + ' min temu';\n      else when = p.lastTime ? ('o ' + p.lastTime) : (Math.floor(p.minutesAgo / 60) + ' godz. temu');\n    } else if (p.lastTime) {\n      when = 'o ' + p.lastTime;\n    }\n    tail = ' (ostatni: ' + p.lastNick + (when ? ' · ' + when : '') + ')';\n  }\n  return '👥 Dziś zaktualizowało już ' + countPart + tail;\n}\n\nfunction formatCompactPts(v) {\n  if (typeof v !== 'number' || !Number.isFinite(v)) return 'brak';\n  const abs = Math.abs(v);\n  if (abs >= 1e6) {\n    return new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v / 1e6) + ' mln pkt';\n  }\n  if (abs >= 1e4) {\n    return new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(Math.round(v / 1e3)) + ' tys. pkt';\n  }\n  return formatInt(v) + ' pkt';\n}\n\nfunction buildGoalLines(goal) {\n  if (!goal || typeof goal.confirmedCount !== 'number') return null;\n  const pct = Math.max(0, Math.min(100, Number(goal.confirmedPct) || 0));\n  const miss = Math.max(0, Number(goal.missingCount) || 0);\n  const topLine = miss > 0\n    ? '🎯 Gotowość przed wojną: ' + goal.confirmedCount + '/' + goal.confirmedTotal + ' (' + pct + '%) · brakuje ' + miss + ' os. do 100%'\n    : '🎯 Gotowość przed wojną: ' + goal.confirmedCount + '/' + goal.confirmedTotal + ' (100% klanu gotowe!)';\n  let subLine = '';\n  let isRecordBroken = false;\n  if (typeof goal.totalPoints === 'number') {\n    subLine = 'Potencjał: ' + formatCompactPts(goal.totalPoints);\n    if (typeof goal.recordPoints === 'number' && goal.recordPoints > 0 && typeof goal.toRecord === 'number') {\n      if (goal.toRecord > 0) {\n        subLine += ' · do rekordu (' + formatCompactPts(goal.recordPoints) + ') brakuje ' + formatCompactPts(goal.toRecord);\n      } else {\n        isRecordBroken = true;\n        subLine += ' · REKORD KLANU POBITY (+' + formatCompactPts(Math.abs(goal.toRecord)) + ')!';\n      }\n    }\n  }\n  return { topLine, pctWidth: pct + '%', subLine, isRecordBroken };\n}\n\nfunction renderGoalBar() {\n  const el = $('goal-bar');\n  const lines = tab === 'resources' ? buildGoalLines(todayGoal) : null;\n  if (!lines) {\n    el.hidden = true;\n    el.replaceChildren();\n    return;\n  }\n  el.hidden = false;\n  el.replaceChildren();\n  const top = document.createElement('div');\n  top.className = 'goal-top';\n  top.textContent = lines.topLine;\n  const track = document.createElement('div');\n  track.className = 'goal-track';\n  const fill = document.createElement('div');\n  fill.className = 'goal-fill';\n  fill.style.width = lines.pctWidth;\n  track.append(fill);\n  el.append(top, track);\n  if (lines.subLine) {\n    const sub = document.createElement('div');\n    sub.className = 'goal-sub';\n    sub.textContent = lines.subLine;\n    el.append(sub);\n  }\n}\n\nfunction renderTodayPulse() {\n  const el = $('today-pulse');\n  el.textContent = todayPulseText;\n  el.hidden = tab !== 'resources' || !todayPulseText;\n  renderGoalBar();\n}\n\nasync function loadTodayPulse() {\n  const reqId = ++pulseSeq;\n  if (!remote) {\n    todayPulseText = formatPulseText({ todayCount: 1, totalPlayers: 50, lastNick: 'DEMO Parametry', minutesAgo: 3 });\n    todayGoal = null;\n    renderTodayPulse();\n    return;\n  }\n  try {\n    const res = await request('forgeWWWPuls');\n    if (!unlocked || reqId !== pulseSeq) return;\n    todayPulseText = formatPulseText(res);\n    todayGoal = (res && res.isMondayWindow && res.goal) ? res.goal : null;\n    renderTodayPulse();\n  } catch {}\n}\n\nfunction updateMeButtonLabel() {\n  const currentNick = $('me-nick').value || $('nick').value || getSavedNick();\n  $('me').textContent = currentNick ? ('👤 ' + currentNick) : '👤 Profil';\n  $('me').title = currentNick ? ('Statystyki gracza: ' + currentNick) : 'Wybierz nick, aby zobaczyć swoje statystyki';\n}\n\nfunction render() {\n  if (!unlocked) return;\n  const isClan = tab === 'clan';\n  const isRankings = tab === 'rankings';\n  const isMe = tab === 'me';\n  const isReadOnly = isClan || isRankings || isMe;\n  $('resources').setAttribute('aria-pressed', String(tab === 'resources'));\n  $('parameters').setAttribute('aria-pressed', String(tab === 'parameters'));\n  $('clan').setAttribute('aria-pressed', String(isClan));\n  $('rankings').setAttribute('aria-pressed', String(isRankings));\n  $('me').setAttribute('aria-pressed', String(isMe));\n  $('main').classList.toggle('clan-mode', isReadOnly);\n  $('player-box').hidden = isReadOnly;\n  $('update').hidden = isReadOnly;\n  $('bar').hidden = isReadOnly;\n  $('clan-view').hidden = !isClan;\n  $('rankings-view').hidden = !isRankings;\n  $('me-view').hidden = !isMe;\n  if (isClan) {\n    renderClanView();\n  } else if (isRankings) {\n    renderRankingsView();\n  } else if (isMe) {\n    renderMeView();\n  } else {\n    renderEdit();\n    renderTodayPulse();\n  }\n  sync();\n}\n\nfor (const section of ['resources', 'parameters', 'clan', 'rankings', 'me']) {\n  $(section).onclick = () => {\n    closeConfirmModal();\n    tab = section;\n    if (section !== 'clan' && section !== 'rankings' && section !== 'me') message('');\n    if (section === 'me' && !$('me-nick').value) {\n      const pref = $('nick').value || getSavedNick();\n      if (pref && [...$('me-nick').options].some(o => o.value === pref)) $('me-nick').value = pref;\n    }\n    render();\n    if (section === 'clan') {\n      if (clanSubTab === 'trends') loadTrends(false);\n      else loadClan(false);\n    }\n    if (section === 'rankings') loadClan(false);\n    if (section === 'me') loadMe(false);\n  };\n}\n$('clan-sub-table').onclick = () => {\n  clanSubTab = 'table';\n  renderClanView();\n  loadClan(false);\n};\n$('clan-sub-trends').onclick = () => {\n  clanSubTab = 'trends';\n  renderTrendsView();\n  loadTrends(false);\n};\n$('clan-refresh').onclick = () => (clanSubTab === 'trends' ? loadTrends(true) : loadClan(true));\n$('clan-retry').onclick = () => loadClan(true);\n$('trends-retry').onclick = () => loadTrends(true);\n$('trends-cat-select').onchange = () => {\n  selectedTrendCat = $('trends-cat-select').value || 'total';\n  renderTrendsView();\n};\n$('trends-growth-select').onchange = () => {\n  selectedGrowthCol = Number($('trends-growth-select').value) || 3;\n  renderTrendsView();\n};\n$('trends-pct-select').onchange = () => {\n  selectedPctCol = Number($('trends-pct-select').value) || 3;\n  renderTrendsView();\n};\n$('trends-drop-select').onchange = () => {\n  selectedDropCol = Number($('trends-drop-select').value) || 3;\n  renderTrendsView();\n};\n$('rankings-refresh').onclick = () => loadClan(true);\n$('rankings-retry').onclick = () => loadClan(true);\n$('rk-sub-weekly').onclick = () => {\n  rankingsSubTab = 'weekly';\n  renderRankingsView();\n  loadClan(false);\n};\n$('rk-sub-hof').onclick = () => {\n  rankingsSubTab = 'hof';\n  renderRankingsView();\n  loadClan(false);\n};\n$('me-refresh').onclick = () => loadMe(true);\n$('me-retry').onclick = () => loadMe(true);\n$('me-nick').onchange = () => {\n  const nick = $('me-nick').value;\n  setSavedNick(nick);\n  updateMeButtonLabel();\n  meDirty = true;\n  selectedPointIdx = -1;\n  loadMe(true);\n};\n$('me-chart-select').onchange = () => {\n  selectedMeCol = Number($('me-chart-select').value) || 3;\n  selectedPointIdx = -1;\n  renderMeView();\n};\n$('me-chart-daily').onchange = () => {\n  meChartDaily = $('me-chart-daily').checked;\n  try { localStorage.setItem(ME_CHART_DAILY_KEY, meChartDaily ? '1' : '0'); } catch {}\n  selectedPointIdx = -1;\n  renderMeChart();\n};\n$('clan-search').addEventListener('input', renderClanTable);\n\n$('nick').onchange = async () => {\n  closeConfirmModal();\n  const requestId = ++sequence;\n  drafts.resources = {};\n  drafts.parameters = {};\n  state = null;\n  render();\n  const nick = $('nick').value;\n  if (nick) {\n    setSavedNick(nick);\n    $('me-nick').value = nick;\n    meDirty = true;\n  }\n  updateMeButtonLabel();\n  if (!nick) { message(''); return; }\n  message('Wczytuję obecny stan…');\n  try {\n    const response = await request('forgeWWWStan', nick);\n    if (requestId !== sequence) return;\n    if (isAuthError(response)) { lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.'); return; }\n    if (response.error) throw Error(response.error);\n    state = response;\n    message('');\n    render();\n  } catch (error) {\n    if (requestId !== sequence) return;\n    if (isAuthError(error)) { lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.'); return; }\n    message(error.message, 'error');\n  }\n};\n\nfunction resourceConfirmMode(filledCount, totalCount) {\n  if (filledCount >= totalCount && totalCount > 0) return 'auto-full';\n  if (filledCount > 0) return 'ask-partial';\n  return 'ask-empty';\n}\n\nlet pendingSave = null;\nfunction closeConfirmModal() {\n  pendingSave = null;\n  $('confirm-modal').hidden = true;\n}\nfunction openConfirmModal(info) {\n  pendingSave = info;\n  const partial = info.mode === 'ask-partial';\n  $('modal-title').textContent = partial\n    ? 'Potwierdzić cały stan zasobów?'\n    : 'Potwierdzić obecny stan bez zmian?';\n  $('modal-body').textContent = partial\n    ? 'Wpisałeś ' + info.filledCount + ' z ' + info.totalCount + ' zasobów. Czy sprawdziłeś też pozostałe w grze (bez zmian) i potwierdzasz cały stan na wojnę?'\n    : 'Nie wpisałeś nowych wartości. Czy potwierdzasz, że wszystkie ' + info.totalCount + ' Twoich obecnych zasobów w bazie jest aktualnych?';\n  $('modal-partial').hidden = !partial;\n  if (partial) $('modal-partial').textContent = '✏️ Nie, zapisz tylko wpisane (' + info.filledCount + ')';\n  $('confirm-modal').hidden = false;\n  $('modal-full').focus();\n}\n\nasync function executeSave(fields, confirm) {\n  if (!state || busy || tab === 'clan' || tab === 'rankings' || tab === 'me') return;\n  busy = true;\n  message('Zapisuję…');\n  $('submit').textContent = '⏳ Zapisuję…';\n  sync();\n  try {\n    const response = await request('forgeWWWZapis', {\n      nick: $('nick').value,\n      section: tab,\n      fields,\n      baseline: state.current,\n      confirm: tab === 'resources' && confirm === true\n    });\n    if (isAuthError(response)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    if (response.error) throw Error(response.error);\n    state = response;\n    drafts[tab] = {};\n    clanDirty = true;\n    clanSeq++;\n    clanLoading = false;\n    meDirty = true;\n    meSeq++;\n    meLoading = false;\n    trendsDirty = true;\n    trendsSeq++;\n    trendsLoading = false;\n    const savedMessage = response.resourceFeedback || response.message;\n    message(savedMessage, 'ok');\n    if (tab === 'resources') {\n      if (response.effect) openEffectModal(response.effect, savedMessage);\n      loadTodayPulse();\n    }\n  } catch (error) {\n    if (isAuthError(error)) {\n      lockApp('Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.');\n      return;\n    }\n    message(error.message || 'Nie udało się potwierdzić zapisu. Sprawdź historię.', 'error');\n  } finally {\n    busy = false;\n    render();\n  }\n}\n\n$('modal-full').onclick = () => {\n  if (!pendingSave || busy) return;\n  const fields = pendingSave.fields;\n  closeConfirmModal();\n  executeSave(fields, true);\n};\n$('modal-partial').onclick = () => {\n  if (!pendingSave || busy) return;\n  const fields = pendingSave.fields;\n  closeConfirmModal();\n  executeSave(fields, false);\n};\n$('modal-cancel').onclick = closeConfirmModal;\n$('confirm-modal').onclick = event => {\n  if (event.target === $('confirm-modal')) closeConfirmModal();\n};\n$('effect-close').onclick = closeEffectModal;\n$('effect-modal').onclick = event => {\n  if (event.target === $('effect-modal')) closeEffectModal();\n};\ndocument.addEventListener('keydown', event => {\n  if (event.key !== 'Escape') return;\n  if (!$('confirm-modal').hidden) closeConfirmModal();\n  else if (!$('effect-modal').hidden) closeEffectModal();\n});\n\n$('update').onsubmit = event => {\n  event.preventDefault();\n  if (!state || busy || tab === 'clan' || tab === 'rankings' || tab === 'me') return;\n  const fields = Object.fromEntries(Object.entries(drafts[tab]).filter(([, v]) => v.trim() !== ''));\n  if (tab !== 'resources') {\n    executeSave(fields, false);\n    return;\n  }\n  const totalCount = allFields.resources.length;\n  const filledCount = allFields.resources.filter(([key]) => (drafts.resources[key] || '').trim() !== '').length;\n  const mode = resourceConfirmMode(filledCount, totalCount);\n  if (mode === 'auto-full') {\n    executeSave(fields, true);\n  } else {\n    openConfirmModal({ mode, filledCount, totalCount, fields });\n  }\n};\n\nfunction closeEffectModal() {\n  $('effect-modal').hidden = true;\n}\n\nfunction openEffectModal(effect, saveMsg) {\n  if (!effect) return;\n  $('effect-sub').textContent = (effect.nick ? effect.nick + ' · ' : '') + (saveMsg || 'Zapisano aktualizację zasobów.');\n  const listEl = $('effect-list');\n  listEl.replaceChildren();\n\n  const addRow = (kText, vText, isUp) => {\n    const row = document.createElement('div');\n    row.className = 'effect-row';\n    const kEl = document.createElement('div');\n    kEl.className = 'effect-k';\n    kEl.textContent = kText;\n    const vEl = document.createElement('div');\n    vEl.className = 'effect-v' + (isUp ? ' up' : '');\n    vEl.textContent = vText;\n    row.append(kEl, vEl);\n    listEl.append(row);\n    return row;\n  };\n\n  if (typeof effect.pointsAfter === 'number' && effect.pointsDelta > 0) {\n    const delta = typeof effect.pointsDelta === 'number' ? effect.pointsDelta : null;\n    const txt = delta !== null\n      ? (delta > 0 ? '+' + formatInt(delta) : formatInt(delta)) + ' pkt (razem: ' + formatInt(effect.pointsAfter) + ' pkt)'\n      : 'Twój obecny potencjał: ' + formatInt(effect.pointsAfter) + ' pkt';\n    addRow('💥 Twój potencjał z zasobów', txt, delta !== null && delta > 0);\n  }\n\n  const moves = [];\n  if (typeof effect.overallRankDelta === 'number' && effect.overallRankDelta > 0 && effect.overallRankAfter) {\n    moves.push('🏆 Ogólny: awans o ' + effect.overallRankDelta + ' na #' + effect.overallRankAfter);\n  }\n  (effect.categoryMoves || []).forEach(m => {\n    moves.push((m.icon ? m.icon + ' ' : '') + m.section + ': #' + m.beforeRank + ' → #' + m.afterRank);\n  });\n  if (moves.length) {\n    addRow('📈 Awans w rankingu', moves.join(' · '), true);\n  }\n\n  if (Array.isArray(effect.newBadges) && effect.newBadges.length) {\n    const bRow = document.createElement('div');\n    bRow.className = 'effect-row';\n    const kEl = document.createElement('div');\n    kEl.className = 'effect-k';\n    kEl.textContent = '🏅 Nowe odznaki / rangi';\n    const vEl = document.createElement('div');\n    vEl.className = 'effect-v';\n    effect.newBadges.forEach(b => {\n      const chip = document.createElement('span');\n      chip.className = 'effect-badge-new';\n      chip.textContent = (b.icon ? b.icon + ' ' : '') + b.title + (b.kind === 'upgraded' ? ' (awans!)' : '');\n      vEl.append(chip);\n    });\n    bRow.append(kEl, vEl);\n    listEl.append(bRow);\n  }\n\n  if (effect.isNewStreakRecord && effect.streakDays > 0) {\n    const parts = [];\n    if (effect.streakDays > 0) {\n      parts.push('⚡ Seria: ' + effect.streakDays + ' ' + (effect.streakDays === 1 ? 'dzień' : 'dni') + (effect.isNewStreakRecord ? ' (NOWY REKORD!)' : ''));\n    }\n    if (effect.monthDayOf > 0) {\n      parts.push('📅 Miesiąc: ' + effect.monthActiveDays + '/' + effect.monthDayOf + ' dni');\n    }\n    addRow('🔥 Twoja systematyczność', parts.join(' · '), Boolean(effect.isNewStreakRecord));\n  }\n\n  if (effect.clanContribution) {\n    const { confirmedCount, confirmedTotal } = effect.clanContribution;\n    addRow('🛡️ Twój wkład w gotowość klanu', 'Dzięki Twojemu potwierdzeniu: ' + confirmedCount + '/' + confirmedTotal + ' graczy.', true);\n  }\n\n  if (!listEl.childElementCount) return;\n  $('effect-modal').hidden = false;\n  $('effect-close').focus();\n}\n\nconst NEWS_ACK_KEY = 'forge-dkg-news-ack';\nlet newsSeq = 0;\nlet pendingNewsText = '';\nfunction normalizeNewsText(raw) {\n  return String(raw == null ? '' : raw).replace(/\\r\\n?/g, '\\n').trim().slice(0, 500);\n}\nfunction splitNewsContent(text) {\n  const lines = text.split('\\n');\n  const first = (lines[0] || '').trim();\n  const rest = lines.slice(1).join('\\n').replace(/^\\n+/, '');\n  if (first.toLowerCase() === 'co nowego w deathking?' && rest) {\n    return { title: first, body: rest };\n  }\n  return { title: 'Co nowego w DeathKing?', body: text };\n}\nfunction getAckedNews() {\n  try { return localStorage.getItem(NEWS_ACK_KEY) || ''; } catch { return ''; }\n}\nfunction setAckedNews(value) {\n  try {\n    if (value) localStorage.setItem(NEWS_ACK_KEY, value);\n  } catch {}\n}\nfunction closeNewsModal() {\n  pendingNewsText = '';\n  $('news-modal').hidden = true;\n}\nfunction renderNewsBody(el, text) {\n  el.replaceChildren();\n  const lines = text.split('\\n');\n  lines.forEach((line, i) => {\n    if (i > 0) el.append(document.createTextNode('\\n'));\n    const sep = line.indexOf(' — ');\n    if (sep > 0) {\n      const st = document.createElement('strong');\n      st.textContent = line.slice(0, sep);\n      el.append(st, document.createTextNode(line.slice(sep)));\n    } else {\n      el.append(document.createTextNode(line));\n    }\n  });\n}\nfunction openNewsModal(text) {\n  pendingNewsText = text;\n  const parts = splitNewsContent(text);\n  $('news-title').textContent = '📣 ' + parts.title;\n  renderNewsBody($('news-body'), parts.body);\n  $('news-modal').hidden = false;\n  $('news-ack').focus();\n}\n$('news-ack').onclick = () => {\n  if (pendingNewsText) setAckedNews(pendingNewsText);\n  closeNewsModal();\n};\nasync function checkNewsAnnouncement() {\n  const reqId = ++newsSeq;\n  try {\n    const res = await request('forgeWWWKomunikat');\n    if (!unlocked || reqId !== newsSeq) return;\n    const text = normalizeNewsText(res && res.text);\n    if (!text || text === getAckedNews()) return;\n    openNewsModal(text);\n  } catch {}\n}\n\nlet unlocked = false;\nfunction lockApp(errMsg = '') {\n  newsSeq++;\n  pulseSeq++;\n  todayPulseText = '';\n  todayGoal = null;\n  renderTodayPulse();\n  closeEffectModal();\n  closeNewsModal();\n  closeConfirmModal();\n  unlocked = false;\n  setToken('');\n  state = null;\n  clanData = null;\n  clanDirty = true;\n  clanSubTab = 'table';\n  trendsData = null;\n  trendsDirty = true;\n  meData = null;\n  meDirty = true;\n  drafts.resources = {};\n  drafts.parameters = {};\n  $('nick').length = 1;\n  $('nick').value = '';\n  $('me-nick').length = 1;\n  $('me-nick').value = '';\n  updateMeButtonLabel();\n  $('tabs').hidden = true;\n  $('main').hidden = true;\n  $('bar').hidden = true;\n  $('me').hidden = true;\n  $('logout').hidden = true;\n  $('pin-gate').hidden = false;\n  $('pin-error').textContent = errMsg;\n  $('pin-input').value = '';\n  $('pin-input').disabled = false;\n  $('pin-submit').disabled = false;\n  $('pin-submit').textContent = '🔓 Wejdź';\n}\nfunction unlockApp(startRes, requestedNick) {\n  const isObj = startRes && !Array.isArray(startRes) && Array.isArray(startRes.nicks);\n  const nicks = isObj ? startRes.nicks : (Array.isArray(startRes) ? startRes : []);\n  const rawState = isObj ? startRes.state : null;\n  const isValidInitState = Boolean(\n    rawState &&\n    typeof rawState === 'object' &&\n    !rawState.error &&\n    rawState.current &&\n    typeof rawState.current === 'object'\n  );\n  unlocked = true;\n  $('pin-gate').hidden = true;\n  $('pin-error').textContent = '';\n  $('tabs').hidden = false;\n  $('main').hidden = false;\n  $('me').hidden = false;\n  $('logout').hidden = !getToken();\n  $('nick').length = 1;\n  $('me-nick').length = 1;\n  for (const nick of nicks) {\n    $('nick').add(new Option(nick, nick));\n    $('me-nick').add(new Option(nick, nick));\n  }\n  const saved = getSavedNick();\n  const hasSaved = Boolean(saved && nicks.includes(saved));\n  const stateMatchesSaved = Boolean(\n    hasSaved &&\n    isValidInitState &&\n    typeof requestedNick === 'string' &&\n    requestedNick === saved\n  );\n  if (hasSaved) {\n    $('nick').value = saved;\n    $('me-nick').value = saved;\n  }\n  updateMeButtonLabel();\n  tab = 'resources';\n  sequence++;\n  drafts.resources = {};\n  drafts.parameters = {};\n  state = stateMatchesSaved ? rawState : null;\n  message('');\n  render();\n  if (hasSaved && !stateMatchesSaved && $('nick').onchange) $('nick').onchange();\n  // Defer non-critical reads so they never block rendering or editing of saved nick fields\n  setTimeout(() => {\n    if (!unlocked) return;\n    loadTodayPulse();\n    checkNewsAnnouncement();\n  }, 0);\n}\nasync function bootstrap() {\n  const hadToken = Boolean(getToken());\n  try {\n    const requestedNick = getSavedNick();\n    const startRes = await request('forgeWWWStart', requestedNick);\n    unlockApp(startRes, requestedNick);\n  } catch (error) {\n    if (isAuthError(error)) {\n      lockApp(hadToken ? 'Sesja wygasła lub PIN został zmieniony. Wpisz aktualny PIN.' : '');\n    } else {\n      lockApp('Nie udało się połączyć z arkuszem: ' + ((error && error.message) || error));\n    }\n  }\n}\n\n$('pin-toggle').onclick = () => {\n  const inp = $('pin-input');\n  inp.type = inp.type === 'password' ? 'text' : 'password';\n};\n$('logout').onclick = () => lockApp('');\n$('pin-form').onsubmit = async event => {\n  event.preventDefault();\n  const pin = $('pin-input').value.trim();\n  if (!pin) {\n    $('pin-error').textContent = 'Wpisz PIN klanu.';\n    $('pin-input').focus();\n    return;\n  }\n  $('pin-input').disabled = true;\n  $('pin-submit').disabled = true;\n  $('pin-submit').textContent = 'Sprawdzam…';\n  $('pin-error').textContent = '';\n  try {\n    const res = await request('forgeWWWLoguj', pin);\n    if (!res || res.error || !res.token) {\n      throw Error((res && res.error) || 'Nieprawidłowy PIN klanu.');\n    }\n    setToken(res.token);\n    const requestedNick = getSavedNick();\n    const startRes = await request('forgeWWWStart', requestedNick);\n    unlockApp(startRes, requestedNick);\n  } catch (error) {\n    setToken('');\n    $('pin-error').textContent = (error && error.message) || 'Błąd logowania.';\n    $('pin-input').disabled = false;\n    $('pin-submit').disabled = false;\n    $('pin-submit').textContent = '🔓 Wejdź';\n    $('pin-input').focus();\n    $('pin-input').select();\n  }\n};\n\n$('mode').textContent = remote ? '' : 'Draft · demo';\nbootstrap();\n</script>\n</body>\n</html>\n";
}
