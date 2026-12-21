# Historia projektu · DeathKing / Forge Masters WWW

Chronologiczny, zanonimizowany zapis prac wykonanych od startu formularza WWW aż do **PRD Wersja 26**.

---

## Etap 1 — Baza startowa (Wersje początkowe)
- Powstał formularz WWW oparty na Google Apps Script (`ForgeWWW.gs` + `DeathKing.html`) połączony z arkuszem `Zasoby graczy` i `Panel lidera`.
- Dodano bramkę PIN (`FORGE_WWW_PIN` + `FORGE_WWW_SALT` + `SHA-256` + limit 10 prób / 60 s w `CacheService`), zapis częściowy i pełne potwierdzenie, wykrywanie konfliktów `baseline` oraz ochronę formuł.
- Udostępniono pierwszą paczkę startową na GitHubie (`4e2df61`).

## Etap 2 — UX, ikony, popup „Co nowego?” i poprawki dat
- Zamieniono skrzyżowane młoty w nagłówku na ikonę klanową, dopracowano układ mobilny, zapamiętywanie ostatniego nicku w `localStorage` (`Zasoby`) oraz złoty przycisk `👤 Profil` w nagłówku.
- Wdrożono dynamiczny popup **„Co nowego w DeathKing?”** czytany z `Konfiguracja formularza!A15` (limit 500 znaków, czysty tekst z bezpiecznym pogrubieniem przed ` — `, potwierdzenie per przeglądarka pod kluczem `NEWS_ACK_KEY`).
- Poprawiono obliczanie dni (`daysSince`) z UTC na lokalną datę kalendarzową, aby zlikwidować przesunięcie „wczoraj / dziś” w godzinach porannych.

## Etap 3 — Jakość danych i logika gotowości wojennej (5/8 + wtorek 03:00 CET)
- Przeanalizowano historyczne pomyłki przy wpisywaniu zasobów i oczyszczono wskazane przypadki; dyskusję o *soft-warningu* odłożono do zebrania większej próbki z kolejnych tygodni.
- Rozszerzono okno gotowości przed wojną do **wtorku 03:00 CET** oraz zaktualizowano logikę tak, aby gracz mający pełne potwierdzenie **lub aktualizację co najmniej 5 z 8 zasobów w oknie** (także w kilku osobnych zapisach) liczył się do gotowości i potencjału klanu.
- Zaktualizowano opis zasad w UI, popup dla klanu oraz logikę formularza i arkusza.

## Etap 4 — Profil gracza, 24 osiągnięcia i luki w rankingu
- Rozbudowano profil gracza (`forgeWWWJa`): miejsca w rankingach z informacją **ile dokładnie brakuje do miejsca oczko wyżej** (oraz przewaga nad miejscem niżej), stan 8 zasobów i wykres/tabela historii zmian z ostatnich 6 tygodni.
- Dodano system **24 osiągnięć** z podniesionymi przez użytkownika progami, kolejnością rang **`Epik > Złoto > Srebro > Brąz`**, serią tygodniową, paskiem **⚡ Seria dzienna** (`1/3/7/14/21` dni) oraz jednorazowym osiągnięciem **🔁 Ręka na pulsie** (`2/3/4/5` zapisów w 1 dzień), a cały blok osiągnięć przeniesiono na sam dół profilu pod historię zmian.

## Etap 5 — Trendy klanu, Hall of Fame i optymalizacja testów (do PRD Wersja 22)
- W **Trendy klanu** dodano kolumny **Liczba zasobu** oraz **Zmiana zasobu** obok zmiany punktowej, sekcję **🚀 Największe przyrosty (ostatnie 7 dni) · Top 5** oraz **📉 Największe spadki (ostatnie 7 dni) · Top 5** wraz z poprawną polską odmianą `wpis / wpisy / wpisów`.
- W zakładce **Rankingi** wydzielono dwa podwidoki: **🏆 Rankingi tygodnia** i **🏛️ Hall of Fame** (podium Top 3, tabela wszech czasów i historia tygodni z arkusza `Hall of Fame`).
- Rozbito monolityczny skrypt testowy na modułową suitę (`tmp/run-tests.mjs` + 4 pliki `tmp/tests/*.test.mjs`) jako nowy standard weryfikacji przed każdym wdrożeniem.
- Zsynchronizowano stan PRD Wersja 22 z GitHubem (`a307ad5`).

## Etap 6 — Integracja Discord (próby i powitanie) + prywatny draft sezonowy (poza tym repo)
- Przygotowano komunikację przez Discord Webhook (testy połączenia, symulacje przypomnień poniedziałkowych, eksport i mapowanie nicków z wykluczeniem botów oraz alt-konta) i opublikowano oficjalną wiadomość powitalną na kanale klanowym z bieżącym pulsem klanu.
- Równolegle na prywatnej kopii rozpoczęto prace nad sezonową skórką świąteczną z przełącznikiem motywów w `Konfiguracja formularza` — **celowo nie jest ona częścią produkcyjnego repozytorium `forge-masters-www`**.

## Etap 7 — Roadmapa motywacyjna Etap B + C, wykres dzienny i kompaktowy nagłówek (PRD Wersje 23–26)
- **Wersja 23**: w Profilu gracza dodano przełącznik wykresu `#me-chart-daily` (*wpis po wpisie* vs *Tylko najaktualniejszy wpis danego dnia*), zapisywany w `localStorage` pod kluczem `forge-dkg-me-daily`, wraz z czystym helperem `aggregateMeChartPoints` oraz oznaczeniem `(2×)` w tabeli.
- **Wersja 24 + hotfix Wersja 25 (Etap B)**:
  - `#7`: dodano endpoint `forgeWWWPuls(token)` oraz pasek **Puls dzisiejszy** (`#today-pulse`) w zakładce `Zasoby`; w hotfixie v25 dopięto brakującą dyspozycję `runner.forgeWWWPuls(token)` w `request()` (i zabezpieczono automatycznym testem w `html-hygiene.test.mjs`).
  - `#5`: dodano `pctGrowthByCol` / `pctMinBaseByCol` w `forgeWWWTrendy(token)` oraz kartę **📈 Największy progres % (ostatnie 7 dni) · Top 5** w `Trendy klanu`.
  - `#6`: rozszerzono `forgeWWWJa()` o `monthActiveDays` / `monthDayOf` i dodano pigułki **🏆 Rekord serii** oraz **📅 Ten miesiąc: X/Y dni** w `#me-achievements`.
- **Wersja 26 (Etap C + kompaktowy nagłówek S23)**:
  - Kompaktowy nagłówek mobilny w jednej linii (`DeathKing · DKG` + `👤 nick` + ikonka SVG `#logout`, usunięty podtytuł `.sub`, niższe zakładki `38px`).
  - `#4`: dodano `forgeWWWCelKlanu_` zwracany z `forgeWWWPuls` wyłącznie w oknie poniedziałkowym (pon. 00:00 – wt. 03:00 CET) oraz pasek `#goal-bar` (helpery `formatCompactPts`, `buildGoalLines`).
  - `#1`: dodano `forgeWWWEfektZapisu_` podpięty do `forgeWWWZapis` oraz modal **„Efekt Twojego zapisu”** (`#effect-modal`) po zapisie zasobów.
- **Operacje na produkcji (poza kodem w repo)**: zaktualizowano komunikat w `Konfiguracja formularza!A15` pod funkcje v26, wykonano rotację `FORGE_WWW_PIN` w `ScriptProperties` (bez ujawniania wartości), wysłano piątkowy raport dziennego pulsu na kanał klanowy Discord oraz przeprowadzono rotację 2 wpisów w rosterze arkusza z zachowaniem formuł.
- **Poza zakresem tego repo**: prywatny draft skórki świątecznej (`christmas-draft/`) oraz roboczy przewodnik PDF (odłożona poprawa zrzutów ekranu i układu jednokolumnowego pod telefon).

## Etap 8 — Szybszy start, feedback po zapisie, świąteczna edycja i płynne odświeżanie (PRD Wersje 27–33)
- **PR #1 (`1cdd6fa` / merge `81c80b6`)**: połączony odczyt startowy `forgeWWWStart(token, savedNick)`, poprawki P0/P1 startu, poprawka fałszywych odznak/rekordu przy braku `beforeJa`, pojedynczy skan `Historia wpisów` przy zapisie zasobów oraz poprawka świeżości widoków po zapisie.
- **PR #2 (`33aab9f` / merge `ca31d88`, PRD Wersja 28)**: rozbudowany feedback po zapisie zasobów klanowych (bez skórki).
- **Wersja 29**: wdrożenie świątecznej skórki v8 (zielono-złoty nagłówek, naprzemienne zielone/czerwone zakładki, lampki, czapka Mikołaja, kołyszące się bombki, choinki na przycisku `Zapisz`, padający śnieg `54` płatki z `❄️` toggle, dopasowanie mobilne `<=639px`), osadzona melodyjka MP3 (`playGiftMelody` / `<audio id="gift-melody">`, bez zewnętrznych zależności sieciowych) oraz zaktualizowane życzenia.
- **Wersja 30**: automatyczne jednorazowe otwarcie prezentu przy pierwszym wejściu w przeglądarce (`hasOpenedGift()` + `if (IS_XMAS && !hasOpenedGift()) openGiftModal()`), zapamiętywane po rozpakowaniu i zamknięciu w `localStorage`.
- **Wersja 31**: doprecyzowana wskazówka w życzeniach o ponownym otwarciu przyciskiem `„🎄 Wesołych Świąt!”` w nagłówku (backend bez zmian względem `ca31d88`).
- **PR #4 (`41d8f87` / merge `1aab1a1`, PRD Wersja 32 · 21.12.2026, 00:16 CET)**: przesunięcie okna widoczności poniedziałkowego paska gotowości `#goal-bar` z pon. 00:00 na **pon. 01:00 – wt. przed 03:00** czasu polskiego.
- **PR #5 (merge `a858f7b`, PRD Wersja 33 · 21.12.2026, 15:07 CET)**: poprawiony odczyt punktów efektu zapisu (`totalPoints` zamiast `overallPoints`), zwiększony zakres dziennego Pulsu z 500 do **1000** ostatnich wpisów, ujednolicona granica serii tygodniowej **pon. 01:00 – wt. przed 03:00**, rozróżnienie `valuesChanged` / `historyRecorded` oraz płynne odświeżanie widoków z zachowaniem poprzednich danych.
