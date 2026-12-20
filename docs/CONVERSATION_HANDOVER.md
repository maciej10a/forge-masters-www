# Handover dla kolejnego czatu · DeathKing WWW (PRD Wersja 26)

Ten dokument zbiera najważniejszy kontekst z dotychczasowej współpracy, aby kolejna sesja AI od razu znała stan produkcji, ustalone zasady klanowe oraz tematy czekające w kolejce.

---

## 1. Gdzie jesteśmy teraz (stan produkcyjny: PRD Wersja 26)

Repozytorium odzwierciedla **aktualną produkcję PRD (Wersja 26)** działającą na formularzu klanowym DeathKing · DKG:
- Kompletny formularz 4-zakładkowy (`Zasoby`, `Poziomy i bonusy`, `Cały klan`, `Rankingi`) + profil gracza (`👤`).
- **Kompaktowy nagłówek mobilny (S23)**: `DeathKing · DKG` + złoty przycisk `👤 nick` + ikonka SVG wylogowania w jednej linii (bez podtytułu `.sub`, niższe zakładki `38px`).
- Bramka PIN (token w `localStorage`, produkcyjny PIN przechowywany wyłącznie w `ScriptProperties` jako `FORGE_WWW_PIN`), automatyczne wczytywanie ostatniego nicku w `Zasoby`, modal potwierdzenia przy wpisie częściowym (`1–7/8` zasobów) i auto-potwierdzenie przy `8/8`.
- **Etap B (wdrożony w PRD v24 + hotfix v25)**:
  - `#7` **Puls dzisiejszy** (`forgeWWWPuls` → `#today-pulse`) w zakładce `Zasoby` (liczba osób i ostatni wpis dziś).
  - `#5` **Największy progres % (ostatnie 7 dni) · Top 5** (`pctGrowthByCol` / `pctMinBaseByCol`) w `Trendy klanu`.
  - `#6` **Rekord serii** i **aktywność miesięczna** (`monthActiveDays` / `monthDayOf`) w `Profilu gracza`.
- **Etap C (wdrożony w PRD v26)**:
  - `#4` **Poniedziałkowy pasek celu i rekordu klanu** (`forgeWWWCelKlanu_` → `#goal-bar`), wyświetlany wyłącznie w oknie poniedziałkowym (pon. 00:00 – wt. 03:00 CET).
  - `#1` **Modal „Efekt Twojego zapisu”** (`forgeWWWEfektZapisu_` → `#effect-modal`) po zapisaniu zasobów: delta pkt potencjału, awanse w rankingach, odblokowane odznaki, stan serii/miesiąca i postęp celu klanu.
- **Przełącznik wykresu w Profilu gracza (v23)**: `#me-chart-daily` (*wpis po wpisie* vs *Tylko najaktualniejszy wpis danego dnia*), zapamiętywany w `localStorage` pod kluczem `forge-dkg-me-daily`, oznaczenie `(2×)` w tabeli.
- Dynamiczny popup `Co nowego w DeathKing?` z `Konfiguracja formularza!A15` — zaktualizowany na produkcji pod funkcje v26 (do 500 znaków, pogrubienia przed ` — `).
- Rozbudowane **Trendy klanu**: wykres i tabela tydzień po tygodniu z **liczbą zasobu i zmianą zasobu**, przekrój Tech, **Top 5 przyrostów**, **Top 5 spadków** oraz **Top 5 progresu %** z ostatnich 7 dni.
- **Hall of Fame** w zakładce `Rankingi` (podium Top 3, tabela wszech czasów, historia tygodni z zakładki `Hall of Fame`).
- Zmodułowana suita testowa `node tmp/run-tests.mjs` (`auth-save`, `profile-achievements`, `trends-hof`, `html-hygiene`).

---

## 2. Ustalone zasady biznesowe i UX (nie zmieniać bez zgody)

1. **Okno gotowości przed wojną**:
   - Okno trwa **od poniedziałku 01:00 do wtorku 03:00 CET**.
   - Kwalifikację gotowości daje **pełne potwierdzenie całego stanu** ALBO aktualizacja co najmniej **5 z 8 zasobów** w oknie (liczą się również osobne, pojedyncze wpisy w trakcie okna).
   - Uwaga implementacyjna dla dat: `daysSince()` porównuje lokalną datę kalendarzową (`new Date()`), aby uniknąć przesunięć strefowych nad ranem.
2. **Bezpieczeństwo danych w arkuszu i DOM**:
   - Nigdy nie używaj `innerHTML` do renderowania treści z arkusza (`Konfiguracja formularza!A15`, nicków, historii, osiągnięć, HoF, trendów, efektu zapisu).
   - Każde nowe wywołanie `request('forgeWWW...')` po stronie klienta musi mieć odpowiednią gałąź dyspozycji `runner.<fn>` (weryfikowane automatycznie w `html-hygiene.test.mjs`).
   - `forgeWWWZapis` pilnuje `baseline` (wykrywanie konfliktów edycji) i nie nadpisuje komórek z formułami.
3. **Osiągnięcia (24 odznaki)**:
   - Użytkownik świadomie podniósł progi (m.in. uzupełnienia `7 / 15 / 30 / 60`, seria dzienna `1 / 3 / 7 / 14 / 21`, rekord jednodniowy `2 / 3 / 4 / 5` jako osiągnięcie jednorazowe pamiętające najlepszy wynik, Hall of Fame `1 / 3 / 5 / 10` razy w Top 5).
   - Sekcja osiągnięć ma znajdować się **na samym dole profilu gracza** (pod historią zmian między wpisami).
4. **Komunikaty Discord**:
   - Na oficjalnym kanale klanowym opublikowano wiadomość powitalną bota (`DeathKing · DKG`) oraz piątkowy raport dziennego pulsu aktywności (bez gotowości tygodniowej z poniedziałku).
   - Lista graczy jest zmapowana w zakładce `Discord` (z wykluczeniem botów oraz dublera/alt-konta).
5. **Standard testów i izolacji**:
   - Wszystkie zmiany najpierw na kopii testowej; produkcję aktualizujemy pod tym samym linkiem `/exec` i dokumentujemy w `Zmiany w arkuszu`.
   - Zero prawdziwych ID arkuszy, URL-i wdrożeń, webhooków Discord, prywatnych ID graczy i PIN-ów w repozytorium Git.

---

## 3. Tematy w trakcie / odłożone na później (NIE ma ich w tym repo)

1. **Sezonowe motywy graficzne (skórka świąteczna)**:
   - Skórka świąteczna była rozwijana osobno na **prywatnej kopii** (`christmas-draft/`, nie jest wdrożona na PRD) — **celowo wyłączona z tego repozytorium**, dopóki nie trafi na produkcję.
   - W planach jest przełącznik motywów w `Konfiguracja formularza` (np. `domyslny` / motyw sezonowy) bez ponownego wdrożenia kodu oraz kolejne motywy okolicznościowe.
2. **Automatyczne poniedziałkowe przypomnienia na Discordzie (Etap A roadmapy motywacyjnej)**:
   - `#8` + `#4` (pozytywne przypomnienie zaczynające się od wspólnego postępu, celu/rekordu klanu i wyróżnienia największego progresu %, z neutralnym pingiem brakujących osób na dole).
3. **Przewodnik PDF dla klanu**:
   - Wygenerowano pierwszą wersję roboczą przewodnika PDF, ale poprawa zrzutów ekranu i układu jednokolumnowego pod telefony została świadomie odłożona na później (plik PDF nie jest commitowany do repozytorium).
4. **Ochrona przed literówkami (soft-warning przy dużych skokach)**:
   - Po incydencie z błędnym wpisem temat *soft-warningu* pozostaje odłożony do czasu zebrania większej próbki czystych danych.
5. **Porządkowanie kolejności w rosterze**:
   - W arkuszu produkcyjnym dokonano rotacji dwóch graczy (z zachowaniem formuł); ewentualne alfabetyczne przesunięcie wiersza pozostawiono do ręcznego wykonania przez administratora.

---

## 4. Checklista na start nowej rozmowy

1. Sprawdź repozytorium i uruchom testy lokalne:
   ```bash
   node tmp/run-tests.mjs
   ```
2. Przeczytaj `AGENTS.md`, jeśli planujesz edycję `DeathKing.html` lub `ForgeWWW.gs`.
3. Zanim wdrożysz cokolwiek do arkusza PRD, zapytaj użytkownika o potwierdzenie zakresu i zachowaj kopię przed wdrożeniem.
