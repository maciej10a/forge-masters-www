# Handover dla kolejnego czatu · DeathKing WWW (PRD Wersja 33)

Ten dokument zbiera najważniejszy kontekst z dotychczasowej współpracy, aby kolejna sesja AI (np. nowy formularz — **aplikacja lidera**) od razu znała stan produkcji, ustalone zasady klanowe i ograniczenia techniczne.

---

## 1. Gdzie jesteśmy teraz (stan produkcyjny: PRD Wersja 33 · 21.12.2026)

Repozytorium (`main` po PR #5, `a858f7b`) w pełni odpowiada działającej produkcji **PRD Wersja 33 (`21.12.2026, 15:07 CET`)** na tym samym linku `/exec` (`Ja` / `Każdy`, strefa `Europe/Warsaw`, rollback: `Wersja 32`):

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

## 3. Aplikacja Lidera — stan na 22.12.2026 (TEST Wersja 12)

Aplikacja lidera działa jako **osobny projekt Apps Script / osobny `/exec`** (bez ingerencji w produkcyjny `ForgeWWW.gs` v33), na razie na prywatnej kopii arkusza **TEST**:

- **Pliki w repo**:
  - `outputs/leader-www/Leader.html` — UI klienta (zero `innerHTML`, 3 zakładki: `📋 Aktywność`, `💎 Punkty i zasoby`, `📈 Trendy klanu`, ciemny podgląd Discord Embedów w modalu).
  - `outputs/leader-www/LeaderWWW.gs` — standalone backend Apps Script z osadzonym `Leader.html`.
  - `outputs/leader-www/discord-relay-worker.js` — lekki darmowy Cloudflare Worker relay (`POST /send`, `X-Relay-Secret`, routing 2 kanałów Discord, `?wait=true`).
  - `tmp/run-leader-tests.mjs` + `tmp/tests/leader-*.mjs` — suita testowa aplikacji lidera (**3/3 PASSED**).
### Stan TEST i Workera (22.12.2026)

- TEST **Wersja 12**: dwa pliki w edytorze, `Kod.gs` (`LeaderWWW.gs` bez `leaderWWWHtml_()`, `doGet` czyta `createHtmlOutputFromFile("Leader")`) i `Leader.html`. Cofnięcie: Wersja 11 (odświeżanie listy), 10 (`a4864fe`) lub 9 (`b873d2e`).
- Worker zaktualizowany ręcznie przez właściciela do wersji z `a4864fe` (wcześniej działał starszy, jednokanałowy kod spoza repo). Wdrożonego kodu nie zweryfikowano przez API (brak uprawnień konektora).
- Potwierdzone przez właściciela: widok `⚔️ Jeszcze niegotowi przed wojną` oraz dostarczenie wiadomości „Punkty” na testowy `#codziennik`.
- **Niesprawdzone**: kanał `#najważniejsze-info`, pingi do niegotowych, liczniki `x/8`.
- Na czas testów `DISCORD_WEBHOOK_IMPORTANT_URL` może mieć ten sam webhook co `DISCORD_WEBHOOK_URL`; docelowe webhooki właściciel poda po udanych testach (ustawia je w Secrets, nigdy w repo).
- **W TEST od Wersji 11**: przed podglądem wiadomości Discord panel pobiera świeże dane (przycisk wysyłki zablokowany do czasu odczytu). Sama wysyłka już wcześniej liczyła listę od nowa po stronie serwera. Zachowania po zalogowaniu w Wersji 11 jeszcze nie potwierdzono.
- Wysyłka kodu do TEST: `clasp` 3.4.1 w folderze `forge-clasp` w profilu użytkownika, poza repo (`clasp pull` i porównanie przed `clasp push`).
- **W TEST od Wersji 12** (działania po zalogowaniu i wysyłki jeszcze nie potwierdzono): osobny poniedziałkowy wzór właściciela dla `#najważniejsze-info` (`Gotowość przed wtorkową wojną`): pingi **tylko dla graczy bez żadnego wpisu** od pon. 01:00, ruch w skarbcu = netto z kolumny G wg daty poniedziałku. `#codziennik` bez zmian (wszyscy niegotowi). Nazwa bota `DeathKing · DKG` jest w kodzie; ikonka z `FORGE_LEADER_BOT_AVATAR_URL` (wariant PNG, URL nie w repo).
- **Do zrobienia (propozycja, bez decyzji właściciela)**: brać gotowość, listę i potencjał (`L10`) z zakładki `Gotowość przed wojną` (układ PRD i TEST zgodny w sprawdzonych nagłówkach i formułach; okno od pon. 00:00, a panel liczy od 01:00; niepusta `C5` = inny tydzień, wtedy nie wysyłać).
- Na razie wysyłka tylko przez testowy webhook w Cloudflare; kopia TEST arkusza ma inne dane niż PRD, a pingi są prawdziwe.
- Testy Panelu padają na kopii roboczej z CRLF (`core.autocrlf=true`); uruchamiaj je na plikach z LF.

- **Klucze konfiguracji (`ScriptProperties` projektu Apps Script lidera)**:
  - `FORGE_LEADER_SHEET_ID` — ID arkusza (`TEST` lub docelowo `PRD`)
  - `FORGE_LEADER_PIN` (+ auto-generowane `FORGE_LEADER_SALT`)
  - `FORGE_LEADER_ENV` — `TEST` albo `PRD`
  - `FORGE_LEADER_PLAYER_FORM_URL` — opcjonalny klikalny link `/exec` do **formularza graczy** (PRD v33)
  - `FORGE_LEADER_BOT_AVATAR_URL` — opcjonalna ikona bota (awatar webhooka + ikonka w stopce embeda)
  - `FORGE_LEADER_DISCORD_RELAY_URL` + `FORGE_LEADER_DISCORD_RELAY_SECRET` — wysyłka przez Cloudflare Worker (omija `HTTP 429` ze wspólnego IP Google)
  - `FORGE_LEADER_DISCORD_WEBHOOK` / `FORGE_LEADER_DISCORD_WEBHOOK_IMPORTANT` — opcjonalny fallback bezpośredni (bez relay)
- **Secrets w Cloudflare Workerze**:
  - `DISCORD_WEBHOOK_URL` — kanał `#codziennik`
  - `DISCORD_WEBHOOK_IMPORTANT_URL` — kanał `#najważniejsze-info`
  - `RELAY_SECRET` — zgodny z `FORGE_LEADER_DISCORD_RELAY_SECRET`
- **Ustalone zachowanie powiadomień Discord**:
  - `✅ Dzisiaj wpisali się` — bez przycisku wysyłki (nie pingujemy aktywnych).
  - `⏳ Dzisiaj NIE wpisali się` — realne pingi `<@ID>` nad embedem; w oknie `pon. 01:00 – wt. przed 03:00` czasu polskiego pingi dostają tylko osoby niegotowe (bez pełnego potwierdzenia i z mniej niż 5/8 zasobów od początku okna) i działa automatyczny **layout przedwojenny** z paskiem gotowości i dwa przyciski: **`#codziennik`** oraz **`#najważniejsze-info`**.
  - `3+ / 5+ / 7+ dni` — pingi `<@ID>` nad embedem (z deduplikacją alt-kont i pomijaniem pustych ID).
  - `points`, `resources`, `trends` — bogate embedy **bez pingów**.
- **Przed przejściem na PRD aplikacji lidera**:
  1. W `Secrets` Cloudflare Workera podmienić `DISCORD_WEBHOOK_URL` i `DISCORD_WEBHOOK_IMPORTANT_URL` na docelowe kanały klanowe oraz wygenerować świeży `RELAY_SECRET`.
  2. Utworzyć osobny projekt Apps Script PRD (lub zaktualizować docelowy) z `FORGE_LEADER_SHEET_ID` arkusza PRD, silnym `FORGE_LEADER_PIN`, `FORGE_LEADER_ENV=PRD` i świeżym `FORGE_LEADER_DISCORD_RELAY_SECRET`.
  3. Rozważyć przyszłe rozszerzenia: zarządzanie rosterem z ochroną formuł, wpisy `Hall of Fame`, podgląd `Błędne aktualizacje`, edycja `Konfiguracja formularza!A15`.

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
