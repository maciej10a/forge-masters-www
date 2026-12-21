# Forge Masters · DeathKing WWW (PRD Wersja 33 · 21.12.2026)

Formularz WWW oraz panel statystyk dla klanu **DeathKing · DKG** oparty na Google Sheets i Google Apps Script. Kod w repozytorium jest zanonimizowany pod kątem publicznego GitHuba (wszystkie prywatne ID arkuszy, linki wdrożeń, e-maile, webhooki, prywatne ID graczy i PIN-y zostały zastąpione placeholderami).

> **Kontynuacja pracy z AI:** przeczytaj [`AGENTS.md`](AGENTS.md) oraz [`docs/CONVERSATION_HANDOVER.md`](docs/CONVERSATION_HANDOVER.md). Historia zmian znajduje się w [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md).

---

## Główne funkcje (stan PRD Wersja 33 · 21.12.2026)

- **Płynne odświeżanie i spójność (Wersja 33 · PR #5)** — odczyt punktów efektu zapisu z `totalPoints`, **Puls dzienny** z ostatnich 1000 wpisów, granica serii tygodniowej od pon. 01:00 do wt. przed 03:00, rozróżnienie `valuesChanged` / `historyRecorded` oraz zachowanie poprzednich widoków w trakcie odświeżania.

- **Edycja świąteczna (v29–v31)** — świąteczna skórka v8 (lampki, bombki, choinki, padający śnieg z przełącznikiem `❄️`), osadzona melodyjka MP3 przy rozpakowaniu prezentu, prezent z życzeniami pokazywany przy pierwszym wejściu w przeglądarce oraz ponowne otwarcie przyciskiem `🎄 Wesołych Świąt!` w nagłówku.

- **Kompaktowy nagłówek mobilny (S23)** — nazwa `DeathKing · DKG`, złoty przycisk `👤 nick` oraz ikonka wylogowania SVG w jednym wierszu (bez podtytułu `.sub`, niższe zakładki `38px`).
- **Bramka PIN** (`FORGE_WWW_PIN` w `ScriptProperties`) z tokenem `SHA-256` z solą, limitem 10 błędnych prób / 60 s (`CacheService`) oraz zapamiętywaniem sesji w `localStorage`.
- **Popup „Co nowego w DeathKing?”** odczytywany dynamicznie z `Konfiguracja formularza!A15` (do 500 znaków, bezpieczne pogrubienia prefiksów przed ` — ` bez `innerHTML`).
- **Zasoby i Poziomy/bonusy**:
  - Zapamiętywanie ostatnio użytego nicku w `localStorage`.
  - Puste pole = bez zmian, `0` = wyzerowanie, `8/8` zasobów = automatyczne pełne potwierdzenie, `1–7/8` = wybór w modalu.
  - **Puls dzisiejszy** (`#today-pulse` z `forgeWWWPuls`) — informacja, ile osób zaktualizowało dziś zasoby i kto zrobił to jako ostatni.
  - **Poniedziałkowy pasek celu i rekordu klanu** (`#goal-bar`) — widoczny wyłącznie w oknie poniedziałkowym (pon. 01:00 – wt. przed 03:00, czasu polskiego).
  - **Modal „Efekt Twojego zapisu”** (`#effect-modal` z `forgeWWWEfektZapisu_`) — po zapisie zasobów pokazuje przyrost pkt potencjału, awanse w rankingach, odblokowane odznaki, stan serii/miesiąca i postęp celu klanu.
  - Ochrona komórek z formułami oraz wykrywanie konfliktów `baseline` pod `LockService`.
- **Cały klan**:
  - **Stany i tabela**: podgląd gotowości, skarbca i potencjału z `Panel lidera`, wyszukiwarka i sortowanie tabeli.
  - **Trendy klanu**: wykres i tabela tydzień po tygodniu (potencjał pkt, zmiana pkt, liczba zasobu i zmiana zasobu), przekrój Tech, **Top 5 przyrostów**, **Top 5 spadków** oraz **Top 5 największego progresu %** z ostatnich 7 dni.
- **Rankingi**:
  - **Rankingi tygodnia**: potencjał łączny, 5 kategorii oraz najpilniejsi z `Panel lidera`.
  - **Hall of Fame**: podium Top 3 i zestawienie wszech czasów z zakładki `Hall of Fame`.
- **Profil gracza (`👤`)**:
  - Pozycje we wszystkich kategoriach z dokładną różnicą punktową do miejsca wyżej i niżej.
  - Historia zmian z 6 tygodni z przełącznikiem **`wpis po wpisie` / `Tylko najaktualniejszy wpis danego dnia`** (`#me-chart-daily`, zapis w `localStorage` pod `forge-dkg-me-daily`, oznaczenie `(2×)` w tabeli).
  - Seria tygodniowa, **⚡ Seria dzienna**, **🏆 Rekord serii**, **📅 Ten miesiąc: X/Y dni** oraz **24 osiągnięcia** (rangi `Epik > Złoto > Srebro > Brąz`).

---

## Szybki start na własnej kopii

1. **Zrób własną kopię arkusza** w Google Drive (`Plik -> Utwórz kopię`) i skopiuj `<TWOJE_ID_ARKUSZA>` z URL arkusza.
2. **Podmień ID arkusza w kodzie**:
   - W pliku [`outputs/forge-www/ForgeWWW.gs`](outputs/forge-www/ForgeWWW.gs) w linii 1 ustaw:
     ```javascript
     const FORGE_WWW_ID = "<TWOJE_ID_ARKUSZA>";
     ```
3. **Wgraj do Apps Script swojej kopii**:
   - Otwórz `Rozszerzenia -> Apps Script`, dodaj/zaktualizuj plik `ForgeWWW.gs` (nie nadpisuj `Kod.gs`, `Parametry.gs` ani `ArchiwumTygodniowe.gs`).
4. **Ustaw własny PIN testowy (opcjonalnie)**:
   - `Ustawienia projektu -> Właściwości skryptu` -> `FORGE_WWW_PIN`. Puste pole wyłącza bramkę PIN.
5. **Wdróż jako Aplikacja internetowa**:
   - `Wdróż -> Nowe wdrożenie -> Aplikacja internetowa`, `Wykonaj jako: Ja`, `Kto ma dostęp: Tylko ja` (do testów) lub `Każdy` (z bramką PIN).

---

## Struktura repozytorium

- `AGENTS.md` — reguły dla agentów AI, architektura i standardy weryfikacji.
- `CLAUDE.md` — skrót wskazujący na `AGENTS.md` i dokumenty handover.
- [Roadmapa](docs/ROADMAP.md) — uzgodnione tematy do późniejszego sprawdzenia.
- `docs/CONVERSATION_HANDOVER.md` — aktualny stan, ustalone zasady i backlog na następny czat.
- `docs/PROJECT_HISTORY.md` — chronologia zmian od startera do PRD Wersja 33.
- `outputs/forge-www/DeathKing.html` — źródło interfejsu WWW.
- `outputs/forge-www/ForgeWWW.gs` — backend Google Apps Script + osadzony HTML w `forgeWWWHtml_()`.
- `tmp/run-tests.mjs` — modułowy runner testów (`node:vm`, bez połączenia z Google).
- `tmp/tests/` — moduły testowe: `harness.mjs`, `auth-save.test.mjs`, `profile-achievements.test.mjs`, `trends-hof.test.mjs`, `html-hygiene.test.mjs`, `start-freshness.test.mjs`.
- `tmp/forge-web-pin-test.mjs` — wrapper uruchamiający `tmp/run-tests.mjs`.
- `tmp/forge-web-source.gs` — zanonimizowana kopia zależności (`Kod.gs` + `Parametry.gs`) wyłącznie do testów lokalnych.
- `tmp/inspect-xlsx.mjs` — skrypt pomocniczy do inspekcji wyeksportowanych plików `.xlsx`.

---

## Uruchamianie testów lokalnie

Wymagany Node.js (z katalogu głównego repozytorium):

```bash
node tmp/run-tests.mjs
```

Lub wybrane moduły:

```bash
node tmp/run-tests.mjs auth html
```

Oczekiwany wynik pełnego uruchomienia: `PRD PIN & REGRESSION TEST SUITE PASSED (5/5 modules, ...)`.
Po każdej edycji w `outputs/forge-www/DeathKing.html` osadź zaktualizowany HTML w `forgeWWWHtml_()` w `outputs/forge-www/ForgeWWW.gs` i ponownie uruchom pełną suitę testów.
