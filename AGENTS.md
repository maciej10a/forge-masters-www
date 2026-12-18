# AGENTS.md — Forge Masters / DeathKing WWW

Repozytorium zawiera produkcyjny kod formularza WWW klanu **DeathKing · DKG** (**PRD Wersja 22**), oparty na Google Sheets + Google Apps Script Web App (`outputs/forge-www/ForgeWWW.gs`) oraz jednopikowym interfejsie HTML/CSS/JS (`outputs/forge-www/DeathKing.html`), wraz z modułową suitą testów w `tmp/`.

> Kontekst kontynuacji prac i ustaleń z poprzednich rozmów znajduje się w [`docs/CONVERSATION_HANDOVER.md`](docs/CONVERSATION_HANDOVER.md) oraz [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md).

---

## 1. Zasady bezwzględne (Safety & Privacy)

1. **Zero sekretów i prywatnych ID w repozytorium**:
   - W `outputs/forge-www/ForgeWWW.gs` oraz `tmp/forge-web-source.gs` używaj wyłącznie placeholdera `"TWOJE_ID_ARKUSZA"`.
   - Nigdy nie wpisuj do kodu, testów ani dokumentacji: prawdziwych ID arkuszy Google, ID projektów Apps Script, produkcyjnych URL `/exec`, adresów e-mail, jawnych PIN-ów ani linków/tokenów webhooków Discord.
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
   - Zachowaj wszystkie istniejące kontrakty HTML/JS oraz brak `innerHTML` przy renderowaniu danych użytkownika/arkusza.
3. **Uruchamianie testów (Node.js)**:
   - Pełna suita modułowa:
     ```bash
     node tmp/run-tests.mjs
     ```
   - Obsługiwane moduły (można filtrować nazwą, np. `node tmp/run-tests.mjs html`):
     - `tmp/tests/auth-save.test.mjs` — bramka PIN, `SHA-256` z solą, rate-limit, zapis zasobów/parametrów, auto-potwierdzenie przy 8/8, ochrona formuł i `baseline`.
     - `tmp/tests/profile-achievements.test.mjs` — `forgeWWWJa`, rankingi gracza, podpowiedź ile brakuje do miejsca wyżej (`overallAbove` / `s-gap`), seria tygodniowa i dzienna, wszystkie 24 osiągnięcia.
     - `tmp/tests/trends-hof.test.mjs` — `forgeWWWKlan`, `forgeWWWTrendy` (liczba i zmiana zasobów, przyrosty i spadki Top 5), `Hall of Fame` (podium, tabela, tygodnie).
     - `tmp/tests/html-hygiene.test.mjs` — poprawność osadzonego HTML/JS, weryfikacja brakujących `$('id')`, brak `innerHTML` w kluczowych rendererach, pomocniki czystego JS (`resourceConfirmMode`, `daysSince`, `normalizeNewsText`, `splitNewsContent`, `wpisWord`, `tierOrder`).
   - Dla kompatybilności wstecznej działa też wrapper:
     ```bash
     node tmp/forge-web-pin-test.mjs
     ```
   - Zasada: przed każdym commitem lub wdrożeniem wszystkie 4 moduły muszą przejść (`PRD PIN & REGRESSION TEST SUITE PASSED (4/4 modules, ...)`).

---

## 3. Architektura aplikacji (PRD Wersja 22)

### Widoki klienta (`outputs/forge-www/DeathKing.html`)
- **Bramka PIN** (`#pin-gate`): autoryzacja tokenem w `localStorage` (zapamiętywana w przeglądarce) + przycisk `Wyloguj`.
- **Popup informacyjny „Co nowego w DeathKing?”** (`#news-modal`): czytany na żywo z `Konfiguracja formularza!A15` bez konieczności nowego wdrożenia; limit 500 znaków, czysty tekst (bez interpretacji HTML, z bezpiecznym pogrubieniem prefiksów przed ` — ` przez `document.createElement('strong')` + `textContent`), potwierdzany przyciskiem „Rozumiem” osobno w każdej przeglądarce (`NEWS_ACK_KEY`).
- **Zakładki główne**:
  1. `Zasoby` — edycja 8 zasobów klanowych (zapamiętywanie ostatniego nicku w przeglądarce, puste pole = bez zmian, `0` = wyzerowanie, 8/8 = automatyczne pełne potwierdzenie, 1–7/8 = wybór w modalu między pełnym potwierdzeniem stanu a samym zapisem).
  2. `Poziomy i bonusy` — edycja parametrów gracza i bonusów Tech.
  3. `Cały klan` — dwa podwidoki:
     - `📋 Stany i tabela`: podsumowanie gotowości w oknie wojennym, potencjał i skarbiec z `Panel lidera`, wyszukiwarka i sortowalna tabela (data starsza niż 7 dni oznaczona na czerwono).
     - `📈 Trendy klanu`: wykres i tabela tydzień po tygodniu (potencjał pkt, zmiana pkt, **liczba zasobu**, **zmiana zasobu**), przekrój Tech klanu, **🚀 Największe przyrosty (ostatnie 7 dni) · Top 5** oraz **📉 Największe spadki (ostatnie 7 dni) · Top 5**.
  4. `Rankingi` — dwa podwidoki:
     - `🏆 Rankingi tygodnia`: ranking łączny + 5 kategorii + najpilniejsi z `Panel lidera`.
     - `🏛️ Hall of Fame`: podium Top 3 i tabela wszech czasów na podstawie arkusza `Hall of Fame`.
- **👤 Profil gracza** (`#me`, złoty przycisk w nagłówku): pozycje w rankingach, dokładna strata/przewaga punktowa do gracza oczko wyżej i niżej, stan 8 zasobów, seria tygodniowa, **⚡ Seria dzienna**, historia zmian między wpisami z ostatnich 6 tygodni (wykres + tabela) oraz sekcja **24 osiągnięć** na samym dole (sortowanych wg rangi `Epik > Złoto > Srebro > Brąz`).

### Endpointy Apps Script (`outputs/forge-www/ForgeWWW.gs`)
- `doGet()` — serwuje HTML z `HtmlService`.
- `forgeWWWLoguj(pin)` — weryfikuje `FORGE_WWW_PIN`, utrzymuje limit 10 błędnych prób / 60 s (`CacheService`), zwraca token `SHA-256`.
- `forgeWWWStart(token)` — zwraca posortowaną listę nicków z `Zasoby graczy`.
- `forgeWWWKomunikat(token)` — odczytuje `Konfiguracja formularza!A15` (max 500 znaków).
- `forgeWWWStan(nick, token)` — pobiera aktualny stan gracza i datę ostatniego pełnego potwierdzenia.
- `forgeWWWKlan(token)` — zwraca stany klanu (`Zasoby graczy`) oraz dane podsumowania i rankingów (`Panel lidera`).
- `forgeWWWJa(nick, token)` — oblicza profil gracza, miejsca w rankingach z deltami do sąsiadów, 6-tygodniową historię, serie i 24 osiągnięcia (`forgeWWWOsiagniecia_`).
- `forgeWWWTrendy(token)` — liczy trendy tygodniowe z `Trendy zasobów` + przyrosty/spadki 7-dniowe z `Historia wpisów`.
- `forgeWWWZapis(dane)` — zapisuje zmiany pod `LockService`, sprawdza `baseline` (konflikty równoczesnej edycji), chroni komórki z formułami i dopisuje logi do `Historia wpisów`, `Historia parametrów` lub `Błędne aktualizacje`.

### Zależności w Google Sheets (kontrakt)
- `Kod.gs` + `Parametry.gs` + `ArchiwumTygodniowe.gs` żyją w projekcie Apps Script arkusza (w repozytorium lokalna kopia testowa `Kod.gs` + `Parametry.gs` znajduje się w `tmp/forge-web-source.gs` wyłącznie na potrzeby testów w `node:vm`).
- Zakładki wykorzystywane przez formularz: `Zasoby graczy`, `Panel lidera`, `Historia wpisów`, `Historia parametrów`, `Trendy zasobów`, `Hall of Fame`, `Konfiguracja formularza`, `Błędne aktualizacje`.
