# Handover dla kolejnego czatu · DeathKing WWW (PRD Wersja 33)

Ten dokument zbiera najważniejszy kontekst z dotychczasowej współpracy, aby kolejna sesja AI (np. nowy formularz — **aplikacja lidera**) od razu znała stan produkcji, ustalone zasady klanowe i ograniczenia techniczne.

---

## 1. Gdzie jesteśmy teraz (stan produkcyjny: PRD Wersja 33 · 21.12.2026)

Formularz graczy w repozytorium (stan po PR #5, `a858f7b`) odpowiada działającej produkcji **PRD Wersja 33 (`21.12.2026, 15:07 CET`)** na tym samym linku `/exec` (`Ja` / `Każdy`, strefa `Europe/Warsaw`, rollback: `Wersja 32`):

- **Kod aplikacji (`outputs/forge-www/ForgeWWW.gs` + `DeathKing.html`)**:
  - Kompletny formularz 4-zakładkowy (`Zasoby`, `Poziomy i bonusy`, `Cały klan`, `Rankingi`) + profil gracza (`👤`).
  - **Edycja świąteczna (v29–v31)**: skórka świąteczna v8 (lampki, bombki, choinki, 54 płatki śniegu z `❄️` toggle, dopasowanie mobilne), osadzona melodyjka MP3 (`playGiftMelody` / `<audio id="gift-melody">`, zero zależności sieciowych), jednorazowe auto-otwarcie prezentu przy pierwszym wejściu (`hasOpenedGift()`) oraz przycisk `🎄 Wesołych Świąt!` w nagłówku.
  - **PR #1 (PRD v27)**: połączony odczyt startowy `forgeWWWStart(token, savedNick)`, poprawki P0/P1 startu, poprawka fałszywych odznak przy braku `beforeJa`, pojedynczy skan `Historia wpisów` przy zapisie, poprawka świeżości widoków.
  - **PR #2 (PRD v28)**: rozbudowany feedback po zapisie zasobów klanowych.
  - **PR #4 (PRD v32)**: okno widoczności poniedziałkowego paska gotowości `#goal-bar` od **pon. 01:00 do wt. przed 03:00** czasu polskiego.
  - **PR #5 (PRD v33)**:
    - efekt zapisu czyta `totalPoints` (zamiast `overallPoints`),
    - **Puls dzienny** (`forgeWWWPuls`) skanuje **1000** ostatnich wpisów (zamiast 500),
    - granica serii tygodniowej ujednolicona do **pon. 01:00 – wt. przed 03:00**,
    - rozróżnienie `valuesChanged` / `historyRecorded` w odpowiedzi `forgeWWWZapis`,
    - płynne odświeżanie widoków z zachowaniem poprzednich danych w trakcie ładowania (`updateConfirmedViews`, `refreshVisibleSummary`).
- **Historia zmian w arkuszu produkcyjnym (`Zmiany w arkuszu`)**: ciągła i kompletna od `v26` do `Wersja 33` (wiersze `70–77`, bez luk i duplikatów).
- **Suita testowa**: `node tmp/run-tests.mjs` — **5/5 modułów** (`auth-save`, `profile-achievements`, `trends-hof`, `html-hygiene`, `start-freshness`).

---

## 2. Ustalone zasady biznesowe i techniczne (nie zmieniać bez zgody)

1. **Okno gotowości przed wojną i seria tygodniowa**:
   - Okno trwa **od poniedziałku 01:00 do wtorku przed 03:00** czasu polskiego (`Europe/Warsaw`).
   - Kwalifikację gotowości daje pełne potwierdzenie całego stanu **lub** aktualizacja co najmniej **5 z 8 zasobów** w oknie (również w osobnych wpisach).
2. **Bezpieczeństwo danych w arkuszu i DOM**:
   - Nigdy nie używaj `innerHTML` do renderowania treści z arkusza (`Konfiguracja formularza!A15`, nicków, historii, osiągnięć, HoF, trendów, efektu zapisu).
   - Każde nowe wywołanie `request('forgeWWW...')` musi mieć gałąź dyspozycji `runner.<fn>` (sprawdzane przez `html-hygiene.test.mjs`).
   - `forgeWWWZapis` pilnuje `baseline` i nie nadpisuje komórek z formułami.
   - Zero prawdziwych ID arkuszy, URL-i wdrożeń, webhooków Discord, prywatnych ID graczy i PIN-ów w repozytorium Git.
3. **Ważne wnioski techniczne z poprzednich testów**:
   - **Etap B (tabela `Dane techniczne` jako cache bez wyzwalacza): NO-GO** — edycje środkowych wierszy nie są wykrywane bez pełnego hasha zawartości, a klucz dzienny psuje dokładne ruchome okno 7 dni. Surowa historia pozostaje źródłem prawdy.
   - **Google Sheets `LET(...)`**: nie używać nazw zmiennych wyglądających jak adres komórki (np. `C1`, `CNT1`) — dają `#NAME?`. Używać czystych literowych nazw (np. `first`, `second`, `third`, `other`).
   - **Wklejanie do Monaco w Apps Script**: piaskownica subagenta przeglądarkowego blokuje `Control+v` (do małych poprawek działa `Ctrl+H`; pełne podmiany dużych plików wykonuje właściciel z lokalnego pliku/schowka).
   - **Dwa konta Google**: wtyczka Drive jest połączona z innym kontem niż panel przeglądarki / arkusz PRD — zawsze sprawdzać, które konto ma dostęp.

---

## 3. Aplikacja Lidera — stan na 22.12.2026 (działa na PRD)

Panel Lidera to **osobna aplikacja** (bez zmian w `ForgeWWW.gs`). Od 22.12.2026 działa na arkuszu PRD, w projekcie Apps Script **powiązanym z tym arkuszem** (`PRD · DeathKing Panel Lidera (przy arkuszu)`, obok projektu formularza graczy). Kod panelu scalono w PR #7 (`12c614f`); w dniu scalenia wdrożony `Kod.gs` i `Leader.html` były z nim identyczne.

- **Dlaczego projekt przy arkuszu:** wcześniejszy projekt samodzielny pokazywał właścicielowi z kilkoma kontami Google błąd Dysku (w adresie pojawiało się `/u/1/`). Przyczyny nie ustalono; jego wdrożenie usunięto.
- **Pliki w repo**:
  - `outputs/leader-www/Leader.html` — UI klienta (zero `innerHTML`).
  - `outputs/leader-www/LeaderWWW.gs` — backend z osadzonym `Leader.html`.
  - `outputs/leader-www/discord-relay-worker.js` — Cloudflare Worker relay (`POST /send`, `X-Relay-Secret`, 2 kanały).
  - `tmp/run-leader-tests.mjs` + `tmp/tests/leader-*.mjs` — suita Panelu (3/3). Pada na kopii roboczej z CRLF; uruchamiaj na plikach z LF.

### Co działa

- **Zakładki**: `Aktywność`, `Wpisy`, `Wiadomości`, `Punkty i zasoby`, `Trendy klanu`.
- **Wpisy**: ostatni wpis, `Cały stan` ✅/❌, zasoby x/8; sortowanie po kolumnach, kolory wieku wpisu z legendą, która filtruje listę.
- **Ostatni odczyt** jest trzymany w `localStorage` (do 24 h) i pokazywany przed odświeżeniem.
- **Wiadomości**: przypomnienia (dzisiaj, 3+, 5+, 7+ dni) na `#codziennik` albo `#najważniejsze-info`; przed podglądem panel pobiera świeże dane.
- **Poniedziałek (pon. 01:00 – wt. 03:00)**: gotowość klanu, lista bez wpisu i ruch w skarbcu; oznaczani tylko gracze bez wpisu. Poza oknem zwykłe „brak dzisiejszego wpisu”.
- Gracze bez ID Discord nie trafiają na listy w wiadomościach.

### Stan i następne kroki

- PRD: `FORGE_LEADER_ENV=PRD`, `FORGE_LEADER_PINGS=on`. Właściciel podmienił webhooki w Workerze PRD na docelowe (typ Secret). **Każda wysyłka z panelu pinguje prawdziwych graczy.** Wysyłki po podmianie agent nie weryfikował.
- TEST (osobna kopia arkusza) został na Wersji 19, bez zmian z końcówki PR #7.
- Wdraża tylko właściciel lub agent za jego osobną zgodą: `clasp` z folderu poza repo, `clasp pull` i porównanie przed `clasp push`, potem aktualizacja istniejącego wdrożenia (ten sam `/exec`). W Apps Script backend to `LeaderWWW.gs` bez `leaderWWWHtml_()`, a `doGet` czyta `createHtmlOutputFromFile("Leader")`.
- Otwarte: test przypomnienia poza oknem wojennym, opcjonalny `FORGE_LEADER_PLAYER_FORM_URL`, ewentualnie czytanie tylko świeżej części historii (pobranie danych na PRD trwało ok. 2,7–3,9 s).

- **Klucze konfiguracji (`ScriptProperties` projektu Apps Script lidera)**:
  - `FORGE_LEADER_SHEET_ID` — ID arkusza (`TEST` lub docelowo `PRD`)
  - `FORGE_LEADER_PIN` (+ auto-generowane `FORGE_LEADER_SALT`)
  - `FORGE_LEADER_ENV` — `TEST` albo `PRD`
  - `FORGE_LEADER_PLAYER_FORM_URL` — opcjonalny klikalny link `/exec` do **formularza graczy** (PRD v33)
  - `FORGE_LEADER_PINGS` — `off` wyłącza oznaczenia graczy, `on` włącza
  - `FORGE_LEADER_BOT_AVATAR_URL` — opcjonalna ikona bota (awatar webhooka + ikonka w stopce embeda)
  - `FORGE_LEADER_DISCORD_RELAY_URL` + `FORGE_LEADER_DISCORD_RELAY_SECRET` — wysyłka przez Cloudflare Worker (omija `HTTP 429` ze wspólnego IP Google)
  - `FORGE_LEADER_DISCORD_WEBHOOK` / `FORGE_LEADER_DISCORD_WEBHOOK_IMPORTANT` — opcjonalny fallback bezpośredni (bez relay)
- **Secrets w Cloudflare Workerze**:
  - `DISCORD_WEBHOOK_URL` — kanał `#codziennik`
  - `DISCORD_WEBHOOK_IMPORTANT_URL` — kanał `#najważniejsze-info`
  - `RELAY_SECRET` — zgodny z `FORGE_LEADER_DISCORD_RELAY_SECRET`

---

## 4. Checklista na start nowej rozmowy

1. Sprawdź repozytorium i uruchom obie suity testów lokalnych:
   ```bash
   node tmp/run-tests.mjs
   node tmp/run-leader-tests.mjs
   ```
2. Przeczytaj [`AGENTS.md`](../AGENTS.md) przed zmianami w kodzie lub testach.
3. Nie mieszaj zmian aplikacji lidera z bieżącym produkcyjnym `ForgeWWW.gs` (`Wersja 33`) bez jawnego zatwierdzenia zakresu.
4. Przy dużych wklejeniach do Monaco w Apps Script pamiętaj, że subagent bez `Ctrl+V` może być wolny — do ręcznych podmian używaj **Zarządzaj wdrożeniami → Edytuj (ołówek) → Nowa wersja** (ten sam `/exec`), żeby nie tworzyć duplikatów wdrożeń.
