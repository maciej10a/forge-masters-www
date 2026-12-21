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

## 3. Punkt startowy dla kolejnego czatu — nowy formularz: aplikacja lidera

Kolejna sesja skupi się na **nowym formularzu — aplikacji lidera**. Przed rozpoczęciem implementacji warto ustalić:
1. Czy aplikacja lidera ma być **osobnym projektem Apps Script / osobnym `/exec`**, czy wydzielonym widokiem/trybem (z osobnym PIN-em lub rolą w `ScriptProperties`) korzystającym z tego samego arkusza `Zasoby klanowe v.2`.
2. Zakres funkcji (np. zarządzanie rosterem z zachowaniem formuł, wpisywanie wyników `Hall of Fame`, zarządzanie komunikatem `Konfiguracja formularza!A15`, podgląd `Błędne aktualizacje`, gotowość przed wojną, akcje Discord/podsumowania).
3. Zasady autoryzacji i izolacji — **najpierw prywatna kopia TEST na fikcyjnych danych**, potem decyzja o PRD.

---

## 4. Checklista na start nowej rozmowy

1. Sprawdź repozytorium i uruchom testy lokalne:
   ```bash
   node tmp/run-tests.mjs
   ```
2. Przeczytaj [`AGENTS.md`](../AGENTS.md) przed zmianami w kodzie lub testach.
3. Nie mieszaj zmian aplikacji lidera z bieżącym produkcyjnym `ForgeWWW.gs` (`Wersja 33`) bez jawnego zatwierdzenia zakresu.
