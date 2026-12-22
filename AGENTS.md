# AGENTS.md — Forge Masters / DeathKing WWW

Repozytorium zawiera produkcyjny kod formularza WWW klanu **DeathKing · DKG** (**PRD Wersja 33**), oparty na Google Sheets + Google Apps Script Web App (`outputs/forge-www/ForgeWWW.gs`) oraz jednopikowym interfejsie HTML/CSS/JS (`outputs/forge-www/DeathKing.html`), wraz z modułową suitą testów w `tmp/`.

> Kontekst kontynuacji prac i ustaleń z poprzednich rozmów znajduje się w [`docs/CONVERSATION_HANDOVER.md`](docs/CONVERSATION_HANDOVER.md) oraz [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md).

**Panel Lidera** (`outputs/leader-www/`, testy `node tmp/run-leader-tests.mjs`, 3/3 na plikach z LF) to osobna aplikacja Apps Script. Jej opis i stan są w sekcji 3 handoveru; po zmianie `Leader.html` osadź go w `leaderWWWHtml_()` w `LeaderWWW.gs`.

---

## 1. Zasady bezwzględne (Safety & Privacy)

1. **Zero sekretów i prywatnych ID w repozytorium**:
   - W `outputs/forge-www/ForgeWWW.gs`, `tmp/forge-web-source.gs` oraz `tmp/tests/harness.mjs` używaj wyłącznie placeholdera `"TWOJE_ID_ARKUSZA"`.
   - Nigdy nie wpisuj do kodu, testów ani dokumentacji: prawdziwych ID arkuszy Google, ID projektów Apps Script, produkcyjnych URL `/exec`, adresów e-mail, jawnych PIN-ów, prywatnych ID graczy Discord ani linków/tokenów webhooków Discord.
   - Produkcyjny PIN klanu jest przechowywany wyłącznie w **Właściwościach skryptu** (`ScriptProperties`) pod kluczem `FORGE_WWW_PIN` (w testach lokalnych używany jest wyłącznie syntetyczny PIN mockowy).
2. **Brak bezpośrednich skrótów do produkcji**:
   - Przed edycją produkcyjnego Apps Script zawsze sprawdź, czy aktualny kod w edytorze odpowiada wersji z repozytorium.
   - Nietrywialne zmiany testuj najpierw na prywatnej kopii arkusza i skryptu.
   - Przed wdrożeniem produkcyjnym wykonaj kopię zapasową, zaktualizuj istniejące wdrożenie Web App (ten sam link `/exec`) oraz dopisz datę, godzinę CET i sposób cofnięcia w zakładce `Zmiany w arkuszu`.
3. **Styl odpowiedzi dla użytkownika**:
   - Odpowiadaj zwięźle po polsku.
   - Podawaj wyłącznie fakty, wyniki testów i zachowania faktycznie zweryfikowane na plikach lub w działaniu.

---

## 2. Standard edycji i testów

1. Główne pliki produkcyjne:
   - `outputs/forge-www/DeathKing.html` — źródło UI/CSS/JS klienta.
   - `outputs/forge-www/ForgeWWW.gs` — backend Google Apps Script (`forgeWWWHtml_()` zwraca osadzony HTML z `DeathKing.html`).
2. Po każdej zmianie w `DeathKing.html`:
   - Osadź aktualny HTML w funkcji `forgeWWWHtml_()` w `outputs/forge-www/ForgeWWW.gs`.
   - Zachowaj wszystkie istniejące kontrakty HTML/JS, dyspozycję każdego `request('forgeWWW...')` w `runner.<fn>` oraz brak `innerHTML` przy renderowaniu danych użytkownika/arkusza.
3. **Uruchamianie testów (Node.js)**:
   - Pełna suita modułowa:
     ```bash
     node tmp/run-tests.mjs
     ```
   - Obsługiwane moduły (można filtrować nazwą, np. `node tmp/run-tests.mjs html`):
     - `tmp/tests/auth-save.test.mjs` — bramka PIN, `SHA-256` z solą, rate-limit, zapis zasobów/parametrów, auto-potwierdzenie przy 8/8, ochrona formuł, `baseline`, `forgeWWWPuls` (okno poniedziałkowe vs poza oknem) oraz `effect` w `forgeWWWZapis`.
     - `tmp/tests/profile-achievements.test.mjs` — `forgeWWWJa`, rankingi gracza, podpowiedź ile brakuje do miejsca wyżej (`overallAbove` / `s-gap`), seria tygodniowa i dzienna, rekord serii i aktywność miesięczna (`monthActiveDays` / `monthDayOf`), wszystkie 24 osiągnięcia.
     - `tmp/tests/trends-hof.test.mjs` — `forgeWWWKlan`, `forgeWWWTrendy` (liczba i zmiana zasobów, przyrosty, spadki oraz **progres %** Top 5), `Hall of Fame` (podium, tabela, tygodnie).
     - `tmp/tests/html-hygiene.test.mjs` — poprawność osadzonego HTML/JS, weryfikacja brakujących `$('id')`, spójność wywołań `request('forgeWWW...')` z `runner.<fn>`, brak `innerHTML` w kluczowych rendererach, pomocniki czystego JS (`resourceConfirmMode`, `daysSince`, `normalizeNewsText`, `splitNewsContent`, `wpisWord`, `tierOrder`, `aggregateMeChartPoints`, `formatPulseText`, `formatCompactPts`, `buildGoalLines`).
     - `tmp/tests/start-freshness.test.mjs` — odczyt startowy i świeżość widoków.
   - Dla kompatybilności wstecznej działa też wrapper:
     ```bash
     node tmp/forge-web-pin-test.mjs
     ```
   - Zasada: przed każdym commitem lub wdrożeniem wszystkie 5 modułów musi przejść (`PRD PIN & REGRESSION TEST SUITE PASSED (5/5 modules, ...)`).

---

## 3. Architektura aplikacji (PRD Wersja 33)

### Widoki klienta (`outputs/forge-www/DeathKing.html`)
- **Bramka PIN** (`#pin-gate`): autoryzacja tokenem w `localStorage` (zapamiętywana w przeglądarce) + kompaktowa ikonka SVG `#logout` w jednym wierszu nagłówka (zoptymalizowanym pod małe ekrany mobilne, np. S23 `360px`, bez redundantnego podtytułu `.sub`).
- **Popup informacyjny „Co nowego w DeathKing?”** (`#news-modal`): czytany na żywo z `Konfiguracja formularza!A15` bez konieczności nowego wdrożenia; limit 500 znaków, czysty tekst (bez interpretacji HTML, z bezpiecznym pogrubieniem prefiksów przed ` — ` przez `document.createElement('strong')` + `textContent`), potwierdzany przyciskiem „Rozumiem” osobno w każdej przeglądarce (`NEWS_ACK_KEY`).
- **Modal „Efekt Twojego zapisu”** (`#effect-modal`): wyświetlany po zapisaniu zasobów — podsumowuje przyrost pkt potencjału z wpisu, ewentualny awans w rankingu kategorii, odblokowane/podniesione odznaki, stan serii i aktywności miesięcznej oraz (w oknie poniedziałkowym) postęp celu klanu.
- **Zakładki główne**:
  1. `Zasoby` — edycja 8 zasobów klanowych (zapamiętywanie ostatniego nicku, puste pole = bez zmian, `0` = wyzerowanie, 8/8 = automatyczne pełne potwierdzenie, 1–7/8 = wybór w modalu), dyskretny pasek **Puls dzisiejszy** (`#today-pulse`: kto i ile osób uzupełniło dziś) oraz **poniedziałkowy pasek celu i rekordu klanu** (`#goal-bar`, widoczny wyłącznie w oknie poniedziałek 01:00 – wtorek przed 03:00 czasu polskiego).
  2. `Poziomy i bonusy` — edycja parametrów gracza i bonusów Tech.
  3. `Cały klan` — dwa podwidoki:
     - `📋 Stany i tabela`: podsumowanie gotowości w oknie wojennym, potencjał i skarbiec z `Panel lidera`, wyszukiwarka i sortowalna tabela (data starsza niż 7 dni oznaczona na czerwono).
     - `📈 Trendy klanu`: wykres i tabela tydzień po tygodniu (potencjał pkt, zmiana pkt, **liczba zasobu**, **zmiana zasobu**), przekrój Tech klanu, **🚀 Największe przyrosty (ostatnie 7 dni) · Top 5**, **📉 Największe spadki (ostatnie 7 dni) · Top 5** oraz **📈 Największy progres % (ostatnie 7 dni) · Top 5**.
  4. `Rankingi` — dwa podwidoki:
     - `🏆 Rankingi tygodnia`: ranking łączny + 5 kategorii + najpilniejsi z `Panel lidera`.
     - `🏛️ Hall of Fame`: podium Top 3 i tabela wszech czasów na podstawie arkusza `Hall of Fame`.
- **👤 Profil gracza** (`#me`, złoty przycisk w nagłówku): pozycje w rankingach, dokładna strata/przewaga punktowa do gracza oczko wyżej i niżej, stan 8 zasobów, seria tygodniowa, **⚡ Seria dzienna**, **🏆 Rekord serii**, **📅 Ten miesiąc: X/Y dni**, historia zmian między wpisami z ostatnich 6 tygodni (wykres z przełącznikiem **`#me-chart-daily`**: *wpis po wpisie* vs *Tylko najaktualniejszy wpis danego dnia* zapamiętywanym w `localStorage` pod `forge-dkg-me-daily`, tabela z oznaczeniem `(2×)`) oraz sekcja **24 osiągnięć** na samym dole (sortowanych wg rangi `Epik > Złoto > Srebro > Brąz`).

### Endpointy Apps Script (`outputs/forge-www/ForgeWWW.gs`)
- `doGet()` — serwuje HTML z `HtmlService`.
- `forgeWWWLoguj(pin)` — weryfikuje `FORGE_WWW_PIN`, utrzymuje limit 10 błędnych prób / 60 s (`CacheService`), zwraca token `SHA-256`.
- `forgeWWWStart(token, savedNick)` — połączony odczyt startowy, zwraca m.in. posortowaną listę nicków z `Zasoby graczy`.
- `forgeWWWKomunikat(token)` — odczytuje `Konfiguracja formularza!A15` (max 500 znaków).
- `forgeWWWStan(nick, token)` — pobiera aktualny stan gracza i datę ostatniego pełnego potwierdzenia.
- `forgeWWWPuls(token)` — zwraca dzisiejszy puls aktywności (liczba osób i ostatni wpis) oraz — wyłącznie w oknie poniedziałkowym (pon. 01:00 – wt. przed 03:00 czasu polskiego) — dane celu i rekordu klanu (`forgeWWWCelKlanu_`).
- `forgeWWWKlan(token)` — zwraca stany klanu (`Zasoby graczy`) oraz dane podsumowania i rankingów (`Panel lidera`).
- `forgeWWWJa(nick, token)` — oblicza profil gracza, miejsca w rankingach z deltami do sąsiadów, 6-tygodniową historię, serie, rekord serii, aktywność w bieżącym miesiącu (`monthActiveDays`, `monthDayOf`) i 24 osiągnięcia (`forgeWWWOsiagniecia_`).
- `forgeWWWTrendy(token)` — liczy trendy tygodniowe z `Trendy zasobów` + przyrosty, spadki oraz progres % (`pctGrowthByCol`, `pctMinBaseByCol`) z ostatnich 7 dni z `Historia wpisów`.
- `forgeWWWZapis(dane)` — zapisuje zmiany pod `LockService`, sprawdza `baseline` (konflikty równoczesnej edycji), chroni komórki z formułami, dopisuje logi do `Historia wpisów`, `Historia parametrów` lub `Błędne aktualizacje` oraz zwraca podsumowanie efektu zapisu (`forgeWWWEfektZapisu_`).

### Zależności w Google Sheets (kontrakt)
- `Kod.gs` + `Parametry.gs` + `ArchiwumTygodniowe.gs` żyją w projekcie Apps Script arkusza (w repozytorium lokalna kopia testowa `Kod.gs` + `Parametry.gs` znajduje się w `tmp/forge-web-source.gs` wyłącznie na potrzeby testów w `node:vm`).
- Zakładki wykorzystywane przez formularz i integracje: `Zasoby graczy`, `Panel lidera`, `Historia wpisów`, `Historia parametrów`, `Trendy zasobów`, `Hall of Fame`, `Konfiguracja formularza`, `Błędne aktualizacje`, `Discord` (mapowanie nicków do powiadomień webhook).
