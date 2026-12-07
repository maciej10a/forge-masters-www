const KOPIA_TESTOWA = "TWOJE_ID_ARKUSZA";
const KARTY = [5, 22, 39];
const ARKUSZE = { formularz: 800100, gracze: 648146192, wpisy: 800101 };
const WYCZYSC = "— Wyczyść kartę —";
const PRZESLIJ = "PRZESLIJ_V2";
const OCZEKUJE = "NIE";
const KOLUMNA_REZERWACJI = 4;
const ZASOBY = [
  { nazwa: "Młotki", kolumna: 3 },
  { nazwa: "Skorupki", kolumna: 7 },
  { nazwa: "Zwierzaki i jaja do połączenia", kolumna: 9 },
  { nazwa: "Kupony umiejętności", kolumna: 13 },
  { nazwa: "Klucze do wierzchowców", kolumna: 18 },
  { nazwa: "Wierzchowce do połączenia", kolumna: 21 },
  { nazwa: "Fiolki", kolumna: 24 },
  { nazwa: "Kryształy", kolumna: 25 },
];

function instalujZapis() {
  const plik = SpreadsheetApp.getActiveSpreadsheet();
  if (!plik || plik.getId() !== KOPIA_TESTOWA) throw new Error("Otwórz skrypt z kopii testowej.");
  if (typeof Sheets === "undefined") throw new Error("Dodaj usługę Google Sheets API z identyfikatorem Sheets.");
  Sheets.Spreadsheets.get(plik.getId(), { fields: "spreadsheetId" });
  const zainstalowany = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === "zapiszPoEdycji" && trigger.getTriggerSourceId() === plik.getId()
  );
  if (!zainstalowany) ScriptApp.newTrigger("zapiszPoEdycji").forSpreadsheet(plik).onEdit().create();
  const formularz = plik.getSheetById(ARKUSZE.formularz);
  const id = formularz.getSheetId();
  const zapisy = [
    wpiszKomorke_(id, 2, 1, "Po komunikacie Edytujesz wpisz zasoby w żółtych polach."),
    wpiszKomorke_(id, 3, 1, "0 zeruje zasób. Puste pole zachowuje stan. Data zapisu uzupełni się sama."),
    { updateDimensionProperties: {
      range: { sheetId: id, dimension: "COLUMNS", startIndex: 3, endIndex: 4 },
      properties: { hiddenByUser: true }, fields: "hiddenByUser",
    }},
  ];
  for (const poczatek of KARTY) {
    const wierszDaty = poczatek + 10;
    zapisy.push({ updateCells: {
      range: { sheetId: id, startRowIndex: wierszDaty, endRowIndex: wierszDaty + 1,
        startColumnIndex: 0, endColumnIndex: 3 },
      rows: [{ values: [{}, {}, {}] }], fields: "userEnteredValue,dataValidation,note",
    }});
    zapisy.push({ updateDimensionProperties: {
      range: { sheetId: id, dimension: "ROWS", startIndex: wierszDaty, endIndex: wierszDaty + 1 },
      properties: { hiddenByUser: true }, fields: "hiddenByUser",
    }});
    const nick = formularz.getRange(poczatek + 1, 2).getValue();
    const szkic = maSzkic_(formularz, poczatek);
    const status = szkic
      ? "Szkic zachowany. Wybierz Wyczyść kartę, aby rozpocząć nowy wpis."
      : nick && nick !== WYCZYSC ? "Edytujesz — " + nick : "Gotowe do zapisu";
    zapisy.push(wpiszKomorke_(formularz.getSheetId(), poczatek + 1, KOLUMNA_REZERWACJI,
      !szkic && nick && nick !== WYCZYSC ? nick : null));
    zapisy.push(wpiszKomorke_(formularz.getSheetId(), poczatek + 14, 1, status));
  }
  Sheets.Spreadsheets.batchUpdate({ requests: zapisy }, plik.getId());
}

function zapiszPoEdycji(e) {
  if (!e || !e.range || !e.source || e.source.getId() !== KOPIA_TESTOWA) return;
  const pole = e.range;
  const formularz = pole.getSheet();
  if (formularz.getSheetId() !== ARKUSZE.formularz || pole.getNumRows() !== 1 || pole.getNumColumns() !== 1) return;
  const zmianaNicku = pole.getColumn() === 2;
  const anulowanie = zmianaNicku && (e.value === WYCZYSC || e.value === undefined);
  const wyslanie = pole.getColumn() === 3 && e.value === PRZESLIJ;
  if (!zmianaNicku && !wyslanie) return;
  const poczatek = pole.getRow() - (zmianaNicku ? 1 : 13);
  const numerKarty = KARTY.indexOf(poczatek) + 1;
  if (numerKarty === 0) return;

  const status = formularz.getRange(poczatek + 14, 1);
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(25000)) {
    if (wyslanie && pole.getValue() === PRZESLIJ) {
      const komunikat = "Zapis zajęty. Dane są w karcie. Zaznacz Prześlij ponownie.";
      odnotujBladFormularza_(e.source, formularz, poczatek, numerKarty, ZASOBY, "Zapis zajęty", komunikat, null, formularz.getRange(poczatek + 12, 3).getValue() === true);
      pole.setValue(OCZEKUJE);
      status.setValue(komunikat);
    } else if (anulowanie && (pole.getValue() === WYCZYSC || pole.getValue() === "")) {
      status.setValue("Zapis zajęty. Ponownie wybierz Wyczyść kartę.");
    } else if (zmianaNicku && pole.getValue() === e.value) {
      status.setValue("Zapis zajęty. Spróbuj wybrać kartę ponownie.");
    }
    return;
  }
  try {
    if (anulowanie) {
      const wybranaOpcja = pole.getValue();
      if (wybranaOpcja !== WYCZYSC && wybranaOpcja !== "") return;
      const operacja = wyczyscKarte_(formularz.getSheetId(), poczatek, "Karta wyczyszczona");
      Sheets.Spreadsheets.batchUpdate({ requests: operacja }, e.source.getId());
      return;
    }
    if (zmianaNicku) {
      rezerwujKarte_(e.source, formularz, poczatek, e.value);
      return;
    }
    if (pole.getValue() !== PRZESLIJ) return;
    const nick = formularz.getRange(poczatek + 1, 2).getValue();
    const rezerwacja = formularz.getRange(poczatek + 1, KOLUMNA_REZERWACJI).getValue();
    if (!nick || nick !== rezerwacja) {
      problem_("Karta nie jest przypisana do wybranego nicku. Sprawdź nick lub wybierz Wyczyść kartę.");
    }
    const pola = formularz.getRange(poczatek + 3, 3, ZASOBY.length, 1);
    if (pola.getFormulas().flat().some(Boolean)) problem_("Wpisz wartości bez formuł.");
    const robocze = pola.getValues().map(wiersz => wiersz[0]);
    const calyStan = formularz.getRange(poczatek + 12, 3).getValue() === true;
    const gracze = e.source.getSheetById(ARKUSZE.gracze);
    const log = e.source.getSheetById(ARKUSZE.wpisy);
    const lista = gracze.getRange(3, 1, 50, 1).getValues().map(wiersz => wiersz[0]);
    const pierwszy = lista.indexOf(nick);
    if (typeof nick !== "string" || !nick || pierwszy < 0 || pierwszy !== lista.lastIndexOf(nick)) {
      problem_("Wybierz prawidłowy, unikalny nick.");
    }
    const wiersz = pierwszy + 3;
    const poprzedni = gracze.getRange(wiersz, 1, 1, 31).getValues()[0];
    if (poprzedni[0] !== nick) problem_("Lista graczy się zmieniła. Spróbuj ponownie.");
    const strefa = e.source.getSpreadsheetTimeZone();
    const teraz = new Date();
    const czas = Utilities.formatDate(teraz, strefa, "yyyy-MM-dd HH:mm:ss");
    const dataStanu = czas.slice(0, 10);
    const poprzedniaData = poprzedni[30] instanceof Date
      ? Utilities.formatDate(poprzedni[30], strefa, "yyyy-MM-dd") : "";
    const operacja = zbudujZapis_({
      nick, poprzedni, robocze, calyStan, dataStanu, poprzedniaData, poczatek, numerKarty, wiersz,
      datyZasobow: ostatnieDatyZasobow_(log, nick, strefa), czas,
      identyfikator: Utilities.getUuid(),
      graczeId: gracze.getSheetId(), formularzId: formularz.getSheetId(), logId: log.getSheetId(),
    });
    if (formularz.getRange(poczatek + 1, 2).getValue() !== nick) {
      problem_("Nick na karcie się zmienił. Sprawdź wpis przed ponownym wysłaniem.");
    }
    Sheets.Spreadsheets.batchUpdate({ requests: operacja }, e.source.getId());
  } catch (blad) {
    if (wyslanie && pole.getValue() === PRZESLIJ) {
      const komunikat = blad.bladWpisu ? blad.message : "Zapis niepotwierdzony. Sprawdź log przed ponowną próbą.";
      odnotujBladFormularza_(e.source, formularz, poczatek, numerKarty, ZASOBY, blad.bladWpisu ? "Odrzucony wpis" : "Zapis niepotwierdzony", komunikat, blad.bladWpisu ? null : blad, formularz.getRange(poczatek + 12, 3).getValue() === true);
      pole.setValue(OCZEKUJE);
      status.setValue(komunikat);
    } else if (anulowanie && (pole.getValue() === WYCZYSC || pole.getValue() === "")) {
      status.setValue("Nie udało się wyczyścić karty. Spróbuj ponownie.");
    } else if (zmianaNicku && pole.getValue() === e.value) {
      status.setValue("Nie udało się zająć karty. Wybierz Wyczyść kartę i spróbuj ponownie.");
    }
    if (!blad.bladWpisu) console.error(String(blad));
  } finally {
    blokada.releaseLock();
  }
}

function maSzkic_(formularz, poczatek) {
  const pola = formularz.getRange(poczatek + 3, 3, ZASOBY.length, 1).getValues().flat();
  return pola.some(wartosc => wartosc !== "") ||
    formularz.getRange(poczatek + 12, 3).getValue() === true;
}

function rezerwujKarte_(plik, formularz, poczatek, wybrany) {
  const wiersz = poczatek + 1;
  if (typeof wybrany !== "string" || formularz.getRange(wiersz, 2).getValue() !== wybrany) return;
  const id = formularz.getSheetId();
  const przypisany = formularz.getRange(wiersz, KOLUMNA_REZERWACJI).getValue();
  const zapisy = [];
  let status = "Edytujesz — " + wybrany;
  if (przypisany && przypisany !== wybrany) {
    zapisy.push(wpiszKomorke_(id, wiersz, 2, przypisany));
    status = "Karta zajęta przez " + przypisany + ". Użyj innej karty.";
  } else if (!przypisany && maSzkic_(formularz, poczatek)) {
    status = "Wybierz Wyczyść kartę przed rozpoczęciem nowego wpisu.";
  } else if (!przypisany) {
    zapisy.push(wpiszKomorke_(id, wiersz, KOLUMNA_REZERWACJI, wybrany));
  }
  zapisy.push(wpiszKomorke_(id, poczatek + 14, 1, status));
  Sheets.Spreadsheets.batchUpdate({ requests: zapisy }, plik.getId());
}

function ostatnieDatyZasobow_(log, nick, strefa) {
  const daty = new Map();
  const ostatniWiersz = log.getLastRow();
  if (ostatniWiersz < 2) return daty;
  const zasoby = new Set(ZASOBY.map(zasob => zasob.nazwa));
  const wpisy = log.getRange(2, 2, ostatniWiersz - 1, 3).getValues();
  for (const [wartosc, gracz, zasob] of wpisy) {
    if (gracz !== nick || !zasoby.has(zasob)) continue;
    const iso = wartosc instanceof Date ? Utilities.formatDate(wartosc, strefa, "yyyy-MM-dd") : wartosc;
    if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > (daty.get(zasob) || "")) {
      daty.set(zasob, iso);
    }
  }
  return daty;
}

function zbudujZapis_(dane) {
  const { nick, poprzedni, robocze, calyStan, dataStanu, poprzedniaData, poczatek, numerKarty,
    wiersz, czas, identyfikator, graczeId, formularzId, logId } = dane;
  if (poprzedniaData && dataStanu < poprzedniaData) {
    problem_("Ostatnie potwierdzenie ma datę późniejszą niż dzisiaj. Sprawdź datę w zakładce z zasobami graczy.");
  }
  const datyZasobow = dane.datyZasobow || new Map();
  if (calyStan && Array.from(datyZasobow.values()).some(data => data > dataStanu)) {
    problem_("Data całego stanu jest starsza niż ostatni wpis któregoś zasobu.");
  }
  if (!calyStan && robocze.every(wartosc => wartosc === "")) {
    problem_("Wpisz zasób lub potwierdź cały stan.");
  }
  const zapisy = [];
  const historia = [];
  for (const [i, zasob] of ZASOBY.entries()) {
    const po = robocze[i];
    if (po === "") continue;
    if (!Number.isSafeInteger(po) || po < 0) problem_(zasob.nazwa + " — wpisz liczbę całkowitą lub 0.");
    const ostatnia = datyZasobow.get(zasob.nazwa) || "";
    if (dataStanu < ostatnia) {
      problem_(zasob.nazwa + " — wpis ma starszą datę niż zapis w logu (" + ostatnia + ").");
    }
    const przed = poprzedni[zasob.kolumna - 1];
    if (przed !== po) zapisy.push(wpiszKomorke_(graczeId, wiersz, zasob.kolumna, po));
    if (przed !== po || dataStanu > (ostatnia > poprzedniaData ? ostatnia : poprzedniaData)) {
      const zmiana = typeof przed === "number" ? po - przed : "";
      historia.push([czas, dataStanu, nick, zasob.nazwa, przed, po, zmiana, identyfikator, numerKarty]);
    }
  }
  if (calyStan) {
    const serialDaty = Date.parse(dataStanu + "T00:00:00Z") / 86400000 + 25569;
    zapisy.push(wpiszKomorke_(graczeId, wiersz, 31, serialDaty));
    historia.push([czas, dataStanu, nick, "Potwierdzenie całego stanu", poprzedniaData,
      dataStanu, "", identyfikator, numerKarty]);
  }
  if (historia.length === 0) {
    historia.push([czas, dataStanu, nick, "Bez zmian", "", "", "", identyfikator, numerKarty]);
  }
  zapisy.push({ appendCells: {
    sheetId: logId,
    rows: historia.map(w => ({ values: w.map(komorka_) })),
    fields: "userEnteredValue",
  }});
  return zapisy.concat(wyczyscKarte_(formularzId, poczatek, "Zapisano — " + nick + " • " + czas));
}

function wyczyscKarte_(formularzId, poczatek, status) {
  const pola = [
    wpiszKomorke_(formularzId, poczatek + 1, 2, null),
    wpiszKomorke_(formularzId, poczatek + 1, KOLUMNA_REZERWACJI, null),
  ];
  for (let i = 3; i <= 10; i++) pola.push(wpiszKomorke_(formularzId, poczatek + i, 3, null));
  pola.push(wpiszKomorke_(formularzId, poczatek + 12, 3, false));
  pola.push(wpiszKomorke_(formularzId, poczatek + 13, 3, OCZEKUJE));
  pola.push(wpiszKomorke_(formularzId, poczatek + 14, 1, status));
  return pola;
}

function komorka_(wartosc) {
  if (wartosc === null || wartosc === undefined || wartosc === "") return {};
  if (typeof wartosc === "number") return { userEnteredValue: { numberValue: wartosc } };
  if (typeof wartosc === "boolean") return { userEnteredValue: { boolValue: wartosc } };
  return { userEnteredValue: { stringValue: String(wartosc) } };
}

function wpiszKomorke_(sheetId, row, column, wartosc) {
  return { updateCells: {
    start: { sheetId, rowIndex: row - 1, columnIndex: column - 1 },
    rows: [{ values: [komorka_(wartosc)] }],
    fields: "userEnteredValue",
  }};
}

function problem_(tekst) {
  const blad = new Error(tekst);
  blad.bladWpisu = true;
  throw blad;
}

function odnotujBladFormularza_(plik, formularz, poczatek, slot, pola, rodzaj, komunikat, blad, calyStan) {
  try {
    const historia = plik.getSheetByName("Błędne aktualizacje");
    if (!historia) throw new Error("Brak zakładki Błędne aktualizacje.");
    const nick = formularz.getRange(poczatek + 1, 2).getDisplayValue();
    const zakres = formularz.getRange(poczatek + 3, 3, pola.length, 1);
    const wpisy = zakres.getDisplayValues().flat();
    const formuly = zakres.getFormulas().flat();
    const dane = pola.flatMap((pole, i) => {
      const wpis = formuly[i] || wpisy[i];
      return wpis === "" ? [] : [pole.nazwa + ": " + wpis.slice(0, 150)];
    });
    if (calyStan) dane.push("Potwierdzenie całego stanu: tak");
    const czas = Utilities.formatDate(new Date(), plik.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");
    const wiersz = [czas, formularz.getName(), slot, nick, rodzaj, komunikat, dane.join("\n"),
      blad ? String(blad).slice(0, 500) : ""];
    Sheets.Spreadsheets.batchUpdate({ requests: [{ appendCells: {
      sheetId: historia.getSheetId(), rows: [{ values: wiersz.map(wartosc => ({
        userEnteredValue: typeof wartosc === "number" ? { numberValue: wartosc } : { stringValue: wartosc },
      })) }], fields: "userEnteredValue",
    }}] }, plik.getId());
  } catch (bladRejestru) {
    console.error("Nie udało się zarejestrować błędu formularza: " + String(bladRejestru));
  }
}
const PARAMETRY = {
  formularz: "Aktualizuj parametry",
  historia: "Historia parametrów",
  baza: "Zasoby graczy",
  karta: [5, 25, 45],
  wyczysc: "— Wyczyść kartę —",
  przeslij: "PRZESLIJ_PARAMETRY",
  oczekuje: "NIE",
  ustawienia: "KONFIGURACJA_PARAMETROW",
  pola: [
    { kolumna: 2, naglowek: "kuźnia", nazwa: "Kuźnia • poziom", typ: "kuznia" },
    { kolumna: 4, naglowek: "+% free wykucie", nazwa: "Kuźnia • darmowe wykucie (%)", typ: "redukcja" },
    { kolumna: 6, naglowek: "lvl", nazwa: "Zwierzaki • poziom", typ: "poziom" },
    { kolumna: 8, naglowek: "szansa +%", nazwa: "Zwierzaki • bonus szansy (%)", typ: "bonus" },
    { kolumna: 12, naglowek: "lvl", nazwa: "Umiejętności • poziom", typ: "poziom" },
    { kolumna: 14, naglowek: "koszt -%", nazwa: "Umiejętności • redukcja kosztu (%)", typ: "redukcja" },
    { kolumna: 17, naglowek: "lvl", nazwa: "Wierzchowce • poziom", typ: "poziom" },
    { kolumna: 19, naglowek: "koszt -%", nazwa: "Wierzchowce • redukcja kosztu (%)", typ: "redukcja" },
    { kolumna: 20, naglowek: "szansa +%", nazwa: "Wierzchowce • bonus szansy (%)", typ: "bonus" },
    { kolumna: 27, naglowek: "Tech kuźnia %", nazwa: "Tech kuźnia (%)", typ: "tech" },
    { kolumna: 28, naglowek: "Tech Moc %", nazwa: "Tech Moc (%)", typ: "tech" },
    { kolumna: 29, naglowek: "Tech Tech %", nazwa: "Tech Tech (%)", typ: "tech" }
  ]
};

function instalujZapisParametrow() {
  const plik = SpreadsheetApp.getActiveSpreadsheet();
  const formularz = plik.getSheetByName(PARAMETRY.formularz);
  const historia = plik.getSheetByName(PARAMETRY.historia);
  const baza = plik.getSheetByName(PARAMETRY.baza);
  if (!formularz || !historia || !baza || !pasujaNaglowkiParametrow_(baza)) {
    throw new Error("Sprawdź zakładki formularza, historii i nagłówki Zasobów graczy.");
  }
  if (typeof Sheets === "undefined") throw new Error("Włącz usługę Sheets w projekcie Apps Script.");
  Sheets.Spreadsheets.get(plik.getId(), { fields: "spreadsheetId" });
  const konfiguracja = {
    plik: plik.getId(), formularz: formularz.getSheetId(),
    historia: historia.getSheetId(), baza: baza.getSheetId()
  };
  PropertiesService.getDocumentProperties().setProperty(PARAMETRY.ustawienia, JSON.stringify(konfiguracja));
  const gotowy = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === "zapiszParametryPoEdycji" && trigger.getTriggerSourceId() === plik.getId());
  if (!gotowy) ScriptApp.newTrigger("zapiszParametryPoEdycji").forSpreadsheet(plik).onEdit().create();
}

function zapiszParametryPoEdycji(zdarzenie) {
  if (!zdarzenie || !zdarzenie.range || !zdarzenie.source) return;
  const komorka = zdarzenie.range;
  if (komorka.getNumRows() !== 1 || komorka.getNumColumns() !== 1) return;
  const zmianaNicku = komorka.getColumn() === 2;
  const wyslanie = komorka.getColumn() === 3 && zdarzenie.value === PARAMETRY.przeslij;
  if (!zmianaNicku && !wyslanie) return;
  const poczatek = komorka.getRow() - (zmianaNicku ? 1 : 16);
  const karta = PARAMETRY.karta.indexOf(poczatek) + 1;
  if (!karta) return;
  const zapis = PropertiesService.getDocumentProperties().getProperty(PARAMETRY.ustawienia);
  if (!zapis) return;
  const konfiguracja = JSON.parse(zapis);
  const plik = zdarzenie.source;
  const formularz = komorka.getSheet();
  if (plik.getId() !== konfiguracja.plik || formularz.getSheetId() !== konfiguracja.formularz) return;

  const stan = formularz.getRange(poczatek + 17, 1);
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(25000)) {
    const komunikat = "Zapis zajęty. Spróbuj ponownie.";
    if (wyslanie && komorka.getValue() === PARAMETRY.przeslij) {
      odnotujBladFormularza_(plik, formularz, poczatek, karta, PARAMETRY.pola, "Zapis zajęty", komunikat);
      komorka.setValue(PARAMETRY.oczekuje);
    }
    stan.setValue(komunikat);
    return;
  }
  try {
    if (zmianaNicku) {
      wybierzKarteParametrow_(plik, formularz, poczatek, zdarzenie.value);
    } else if (komorka.getValue() === PARAMETRY.przeslij) {
      zapiszKarteParametrow_(plik, formularz, konfiguracja, poczatek, karta);
    }
  } catch (blad) {
    if (wyslanie && komorka.getValue() === PARAMETRY.przeslij) {
      const komunikat = blad.bladParametrow ? blad.message : "Zapis niepotwierdzony. Sprawdź Historię parametrów przed ponowieniem. Jeśli problem wróci, oznacz @stefansiarasiarzewski_ na Discordzie i dołącz zrzut.";
      odnotujBladFormularza_(plik, formularz, poczatek, karta, PARAMETRY.pola, blad.bladParametrow ? "Odrzucony wpis" : "Zapis niepotwierdzony", komunikat, blad.bladParametrow ? null : blad);
      komorka.setValue(PARAMETRY.oczekuje);
      stan.setValue(komunikat);
    } else if (zmianaNicku && komorka.getValue() === (zdarzenie.value || "")) {
      stan.setValue(blad.bladParametrow ? blad.message : "Spróbuj ponownie wybrać kartę.");
    }
    if (!blad.bladParametrow) console.error(String(blad));
  } finally {
    blokada.releaseLock();
  }
}

function wybierzKarteParametrow_(plik, formularz, poczatek, wartosc) {
  const aktualny = formularz.getRange(poczatek + 1, 2).getValue();
  const id = formularz.getSheetId();
  if (aktualny !== (wartosc || "")) return;
  if (!aktualny || aktualny === PARAMETRY.wyczysc) {
    Sheets.Spreadsheets.batchUpdate({ requests: wyczyscKarteParametrow_(id, poczatek, "Karta wyczyszczona") }, plik.getId());
    return;
  }
  const rezerwacja = formularz.getRange(poczatek + 1, 4).getValue();
  const szkic = formularz.getRange(poczatek + 3, 3, PARAMETRY.pola.length, 1)
    .getValues().some(([wpis]) => wpis !== "");
  const zapisy = [];
  let status = "Edytujesz — " + aktualny;
  if (rezerwacja && rezerwacja !== aktualny) {
    zapisy.push(wpiszPoleParametrow_(id, poczatek + 1, 2, rezerwacja));
    status = "Karta zajęta przez " + rezerwacja + ". Użyj innego slotu.";
  } else if (!rezerwacja && szkic) {
    status = "Wybierz Wyczyść kartę przed rozpoczęciem nowego wpisu.";
  } else if (!rezerwacja) {
    zapisy.push(wpiszPoleParametrow_(id, poczatek + 1, 4, aktualny));
  }
  zapisy.push(wpiszPoleParametrow_(id, poczatek + 17, 1, status));
  Sheets.Spreadsheets.batchUpdate({ requests: zapisy }, plik.getId());
}

function zapiszKarteParametrow_(plik, formularz, konfiguracja, poczatek, karta) {
  const [nick, , rezerwacja] = formularz.getRange(poczatek + 1, 2, 1, 3).getValues()[0];
  if (!nick || nick !== rezerwacja) bladParametrow_("Wybierz nick i poczekaj na komunikat Edytujesz.");
  const baza = plik.getSheetById(konfiguracja.baza);
  const historia = plik.getSheetById(konfiguracja.historia);
  if (!baza || !historia || !pasujaNaglowkiParametrow_(baza)) {
    bladParametrow_("Układ bazy lub historii został zmieniony. Oznacz @stefansiarasiarzewski_ na Discordzie i dołącz zrzut komunikatu.");
  }
  const lista = baza.getRange(3, 1, 50, 1).getValues().flat();
  const wiersz = wybierzWierszParametrow_(lista, nick);
  const komorkiBazy = baza.getRange(wiersz, 1, 1, 29);
  const poprzednie = komorkiBazy.getValues()[0];
  const pola = formularz.getRange(poczatek + 3, 3, PARAMETRY.pola.length, 1);
  const zmiany = ustalZmianyParametrow_(poprzednie, komorkiBazy.getFormulas()[0],
    pola.getValues().flat(), pola.getFormulas().flat(), pola.getNumberFormats().flat(), wiersz);
  if (poprzednie[0] !== nick || formularz.getRange(poczatek + 1, 2).getValue() !== nick) {
    bladParametrow_("Nick na karcie lub w bazie się zmienił. Sprawdź wpis.");
  }
  const czas = Utilities.formatDate(new Date(), plik.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const zapisy = przygotujZapisParametrow_({
    konfiguracja, poczatek, karta, nick, wiersz, zmiany, czas, identyfikator: Utilities.getUuid()
  });
  Sheets.Spreadsheets.batchUpdate({ requests: zapisy }, plik.getId());
}

function pasujaNaglowkiParametrow_(baza) {
  if (baza.getMaxColumns() < 29 || baza.getMaxRows() < 52) return false;
  const naglowki = baza.getRange(2, 1, 1, 29).getValues()[0];
  return naglowki[0] === "Nick" &&
    PARAMETRY.pola.every(pole => naglowki[pole.kolumna - 1] === pole.naglowek);
}

function wybierzWierszParametrow_(lista, nick) {
  const indeks = lista.indexOf(nick);
  if (typeof nick !== "string" || indeks < 0 || indeks !== lista.lastIndexOf(nick)) {
    bladParametrow_("Wybierz prawidłowy, unikalny nick.");
  }
  return indeks + 3;
}

function ustalZmianyParametrow_(poprzednie, formulyBazy, wpisy, formulyWpisu, formatyWpisu, wiersz) {
  const zmiany = [];
  let uzupelniono = false;
  PARAMETRY.pola.forEach((pole, indeks) => {
    if (formulyWpisu[indeks]) bladParametrow_(pole.nazwa + " — wpisz liczbę bez formuły.");
    if (wpisy[indeks] === "" || wpisy[indeks] == null) return;
    uzupelniono = true;
    const nowa = przeliczWartoscParametru_(pole, wpisy[indeks], formatyWpisu[indeks]);
    const pozycja = pole.kolumna - 1;
    if (formulyBazy[pozycja]) bladParametrow_(pole.nazwa + " — w bazie jest formuła (wiersz " + wiersz + ", nick: " + poprzednie[0] + "). Oznacz @stefansiarasiarzewski_ na Discordzie i dołącz zrzut komunikatu.");
    if (poprzednie[pozycja] !== nowa) zmiany.push({ pole, przed: poprzednie[pozycja], po: nowa });
  });
  if (!uzupelniono) bladParametrow_("Wpisz przynajmniej jedną nową wartość.");
  return zmiany;
}

function przeliczWartoscParametru_(pole, wpis, format) {
  const procent = ["redukcja", "bonus", "tech"].includes(pole.typ);
  const tekstWpisu = JSON.stringify(String(wpis).slice(0, 40));
  const liczbaTekstowa = /^[0-9]+(?:[,.][0-9]+)?$/;
  if (typeof wpis === "string") {
    let tekst = wpis.trim();
    if (procent) tekst = tekst.replace(/\s*%$/, "");
    wpis = liczbaTekstowa.test(tekst) ? Number(tekst.replace(",", ".")) : NaN;
  } else if (typeof wpis === "number" && (format || "").includes("%")) {
    wpis = procent ? Number((wpis * 100).toPrecision(15)) : NaN;
  }
  if (!Number.isFinite(wpis) || wpis < 0 || wpis > Number.MAX_SAFE_INTEGER) {
    const przyklad = procent ? "12,5" : pole.typ === "kuznia" ? "31" : "88";
    bladParametrow_(pole.nazwa + " — odrzucono " + tekstWpisu + ". Wpisz liczbę, np. " + przyklad + ".");
  }
  if (pole.typ === "kuznia" && (!Number.isInteger(wpis) || wpis < 1 || wpis > 50)) {
    bladParametrow_(pole.nazwa + " — odrzucono " + tekstWpisu + ". Wpisz liczbę całkowitą od 1 do 50, np. 31.");
  }
  if (pole.typ === "redukcja" && wpis >= 100) {
    bladParametrow_(pole.nazwa + " — odrzucono " + tekstWpisu + ". Wpisz wartość od 0 do poniżej 100%, np. 12,5.");
  }
  if (pole.typ === "tech" && wpis > 100) {
    bladParametrow_(pole.nazwa + " — odrzucono " + tekstWpisu + ". Wpisz wartość od 0 do 100%, np. 12,5.");
  }
  return wpis;
}

function przygotujZapisParametrow_(dane) {
  const { konfiguracja, poczatek, karta, nick, wiersz, zmiany, czas, identyfikator } = dane;
  const zapisy = zmiany.map(({ pole, po }) => wpiszPoleParametrow_(konfiguracja.baza, wiersz, pole.kolumna, po));
  if (zmiany.length) zapisy.push({ appendCells: {
    sheetId: konfiguracja.historia,
    rows: zmiany.map(({ pole, przed, po }) => ({
      values: [czas, nick, pole.nazwa, przed, po, identyfikator, karta].map(komorkaParametrow_)
    })),
    fields: "userEnteredValue"
  }});
  const status = zmiany.length ? "Zapisano — " + nick + " • " + czas : "Wszystkie podane wartości były już zapisane.";
  return zapisy.concat(wyczyscKarteParametrow_(konfiguracja.formularz, poczatek, status));
}

function wyczyscKarteParametrow_(id, poczatek, status) {
  return [
    wpiszPoleParametrow_(id, poczatek + 1, 2, null),
    wpiszPoleParametrow_(id, poczatek + 1, 4, null),
    { updateCells: {
      range: { sheetId: id, startRowIndex: poczatek + 2, endRowIndex: poczatek + 14,
        startColumnIndex: 2, endColumnIndex: 3 },
      rows: PARAMETRY.pola.map(() => ({ values: [{ userEnteredFormat: { numberFormat: { type: "TEXT" } } }] })),
      fields: "userEnteredValue,userEnteredFormat.numberFormat"
    }},
    wpiszPoleParametrow_(id, poczatek + 16, 3, PARAMETRY.oczekuje),
    wpiszPoleParametrow_(id, poczatek + 17, 1, status)
  ];
}

function wpiszPoleParametrow_(sheetId, wiersz, kolumna, wartosc) {
  return { updateCells: {
    start: { sheetId, rowIndex: wiersz - 1, columnIndex: kolumna - 1 },
    rows: [{ values: [komorkaParametrow_(wartosc)] }],
    fields: "userEnteredValue"
  }};
}

function komorkaParametrow_(wartosc) {
  if (wartosc === null || wartosc === undefined || wartosc === "") return {};
  if (typeof wartosc === "number") return { userEnteredValue: { numberValue: wartosc } };
  if (typeof wartosc === "boolean") return { userEnteredValue: { boolValue: wartosc } };
  return { userEnteredValue: { stringValue: String(wartosc) } };
}

function bladParametrow_(komunikat) {
  const blad = new Error(komunikat);
  blad.bladParametrow = true;
  throw blad;
}

