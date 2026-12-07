# Starter dla zespołu · Forge Masters / DeathKing WWW

Paczka startowa do dalszego rozwoju formularza WWW na **własnych kopiach** arkusza i własnych gałęziach (np. z pomocą AI). Wszystkie prywatne ID, linki oraz dane konta zostały zastąpione placeholderami.

---

## Szybki start na własnej kopii

1. **Zrób własną kopię arkusza** w Google Drive (`Plik -> Utwórz kopię`).
   - Z adresu URL swojej kopii `https://docs.google.com/spreadsheets/d/<TWOJE_ID_ARKUSZA>/edit` skopiuj `<TWOJE_ID_ARKUSZA>`.
2. **Podmień ID arkusza w kodzie**:
   - W pliku `outputs/forge-www/ForgeWWW.gs` w linii 1 ustaw:
     ```javascript
     const FORGE_WWW_ID = "<TWOJE_ID_ARKUSZA>";
     ```
3. **Wgraj do Apps Script swojej kopii**:
   - W swoim arkuszu otwórz `Rozszerzenia -> Apps Script`.
   - Dodaj plik `ForgeWWW.gs` i wklej zawartość `outputs/forge-www/ForgeWWW.gs` (nie zmieniaj `Kod.gs`, `Parametry.gs` ani `ArchiwumTygodniowe.gs`).
4. **Ustaw własny PIN testowy (opcjonalnie)**:
   - W Apps Script wejdź w `Ustawienia projektu -> Właściwości skryptu`.
   - Dodaj właściwość `FORGE_WWW_PIN` i wpisz swój PIN (np. `1234`). Puste pole wyłącza bramkę PIN.
5. **Wdróż jako Aplikacja internetowa**:
   - `Wdróż -> Nowe wdrożenie -> Aplikacja internetowa`.
   - `Wykonaj jako`: `Ja (twoj-email@gmail.com)` *(wpisz/wybierz własny adres Google)*.
   - `Kto ma dostęp`: do własnych testów ustaw `Tylko ja` (a po akceptacji dla szerszego grona `Każdy`).

---

## Architektura projektu

- `outputs/forge-www/DeathKing.html` — źródło interfejsu (ciemny motyw, 3 widoki: **Zasoby**, **Poziomy i bonusy**, **Cały klan** z odczytem `Panel lidera` oraz bramka PIN).
- `outputs/forge-www/ForgeWWW.gs` — backend Google Apps Script + osadzony HTML w `forgeWWWHtml_()`:
  - `doGet()` — zwraca interfejs HTML.
  - `forgeWWWLoguj(pin)` — weryfikuje PIN względem `ScriptProperties` (`FORGE_WWW_PIN`), pilnuje limitu 10 błędnych prób / 60 s (`CacheService`) i zwraca token `SHA-256`.
  - `forgeWWWStart(token)` — zwraca posortowaną listę nicków z `Zasoby graczy` (`A3:A52`).
  - `forgeWWWStan(nick, token)` — pobiera aktualne wartości gracza i datę ostatniego pełnego potwierdzenia (`AE`).
  - `forgeWWWKlan(token)` — pobiera tabelę całego klanu (`A3:AE52`) oraz potencjał punktowy z `Panel lidera!D5:G15`.
  - `forgeWWWZapis(dane)` — waliduje typy/granice, chroni formuły i konflikty `baseline`, zapisuje do `Zasoby graczy`, `Historia wpisów`, `Historia parametrów` i `Błędne aktualizacje`.
- `tmp/forge-web-pin-test.mjs` — testy lokalne w `node:vm` (bramka PIN, `SHA-256`, rate-limit, zapis zasobów/parametrów, `Panel lidera`, składnia HTML/JS).
- `tmp/forge-web-source.gs` — lokalna kopia zależności (`Kod.gs` + `Parametry.gs`) wyłącznie do uruchamiania testów w Node (nie wgrywaj tego pliku do Apps Script).
- `tmp/inspect-xlsx.mjs` — skrypt do kontroli wyeksportowanych plików `.xlsx` (0 błędów formuł, podgląd logów i arkuszy).

---

## Jak uruchomić testy lokalnie

Z katalogu głównego paczki (wymagany Node.js):
```bash
node tmp/forge-web-pin-test.mjs
```

Po każdej zmianie w `outputs/forge-www/DeathKing.html` osadź go ponownie w `outputs/forge-www/ForgeWWW.gs` (funkcja `forgeWWWHtml_()`) i uruchom test.

---

## Gotowy prompt do wklejenia w AI (ChatGPT / Gemini / Claude)

> Pracujemy na paczce startowej `Forge-Masters-clan-starter.zip` (przeczytaj `Forge-Masters-handover-klan.md`). Zanim zaczniesz cokolwiek zmieniać, uruchom `node tmp/forge-web-pin-test.mjs` i potwierdź, że testy przechodzą. Zmiany rób w `outputs/forge-www/DeathKing.html` i `outputs/forge-www/ForgeWWW.gs`, po każdej zmianie osadzaj HTML w `forgeWWWHtml_()` i uruchamiaj testy lokalne. Na końcu przygotuj gotowy plik `ForgeWWW.gs` do wklejenia na moją własną kopię arkusza (z placeholderem `TWOJE_ID_ARKUSZA` albo moim własnym ID kopii testowej). Nie wpisuj jawnego PIN-u do kodu HTML/GS.
