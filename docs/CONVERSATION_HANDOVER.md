# Handover dla kolejnego czatu · DeathKing WWW (PRD Wersja 22)

Ten dokument zbiera najważniejszy kontekst z dotychczasowej współpracy, aby kolejna sesja AI od razu znała stan produkcji, ustalone zasady klanowe oraz tematy czekające w kolejce.

---

## 1. Gdzie jesteśmy teraz (stan produkcyjny: PRD Wersja 22)

Repozytorium odzwierciedla **aktualną produkcję PRD (Wersja 22)** działającą na formularzu klanowym DeathKing · DKG:
- Kompletny formularz 4-zakładkowy (`Zasoby`, `Poziomy i bonusy`, `Cały klan`, `Rankingi`) + profil gracza (`👤`).
- Bramka PIN (token w `localStorage`), automatyczne wczytywanie ostatniego nicku w `Zasoby`, modal potwierdzenia przy wpisie częściowym (`1–7/8` zasobów) i auto-potwierdzenie przy `8/8`.
- Dynamiczny popup `Co nowego w DeathKing?` z `Konfiguracja formularza!A15` (bez potrzeby nowego wdrożenia, do 500 znaków, pogrubienia przed ` — `).
- Rozbudowane **Trendy klanu**: wykres i tabela tydzień po tygodniu z **liczbą zasobu i zmianą zasobu**, przekrój Tech, **Top 5 przyrostów** oraz **Top 5 spadków** z ostatnich 7 dni (poprawna polska odmiana `wpis / wpisy / wpisów`).
- **Hall of Fame** w zakładce `Rankingi` (podium Top 3, tabela wszech czasów, historia tygodni z zakładki `Hall of Fame`).
- **Profil gracza**: pozycje we wszystkich kategoriach + **strata/przewaga do sąsiada oczko wyżej/niżej**, wykres i tabela historii między wpisami (6 tygodni), seria tygodniowa, **⚡ Seria dzienna** oraz **24 osiągnięcia** poniżej wykresu, sortowane wg rangi `Epik > Złoto > Srebro > Brąz`.
- Zmodułowana suita testowa `node tmp/run-tests.mjs` (`auth-save`, `profile-achievements`, `trends-hof`, `html-hygiene`).

---

## 2. Ustalone zasady biznesowe i UX (nie zmieniać bez zgody)

1. **Okno gotowości przed wojną**:
   - Okno trwa **od poniedziałku 01:00 do wtorku 03:00 CET**.
   - Kwalifikację gotowości daje **pełne potwierdzenie całego stanu** ALBO aktualizacja co najmniej **5 z 8 zasobów** w oknie (liczą się również osobne, pojedyncze wpisy w trakcie okna).
   - Uwaga implementacyjna dla dat: `daysSince()` porównuje lokalną datę kalendarzową (`new Date()`), aby uniknąć przesunięć strefowych nad ranem.
2. **Bezpieczeństwo danych w arkuszu i DOM**:
   - Nigdy nie używaj `innerHTML` do renderowania treści z arkusza (`Konfiguracja formularza!A15`, nicków, historii, osiągnięć, HoF, trendów).
   - `forgeWWWZapis` pilnuje `baseline` (wykrywanie konfliktów edycji) i nie nadpisuje komórek z formułami.
3. **Osiągnięcia (24 odznaki)**:
   - Użytkownik świadomie podniósł progi (m.in. uzupełnienia `7 / 15 / 30 / 60`, seria dzienna `1 / 3 / 7 / 14 / 21`, rekord jednodniowy `2 / 3 / 4 / 5` jako osiągnięcie jednorazowe pamiętające najlepszy wynik, Hall of Fame `1 / 3 / 5 / 10` razy w Top 5).
   - Sekcja osiągnięć ma znajdować się **na samym dole profilu gracza** (pod historią zmian między wpisami).
4. **Komunikaty Discord**:
   - Oficjalna wiadomość powitalna bota (`DeathKing · DKG`) na kanale klanowym została już wysłana (z oznaczeniem `@everyone` i dziennym pulsem klanu).
   - Lista graczy została zmapowana między arkuszem a Discordem (z wykluczeniem botów oraz dublera/multikonta `B4LON` / `demon545` = `demonek545`).
5. **Standard testów i izolacji**:
   - Wszystkie zmiany najpierw na kopii testowej; produkcję aktualizujemy pod tym samym linkiem `/exec` i dokumentujemy w `Zmiany w arkuszu`.
   - Zero prawdziwych ID arkuszy, URL-i wdrożeń, webhooków Discord i PIN-ów w repozytorium Git.

---

## 3. Tematy w trakcie / odłożone na później (NIE ma ich jeszcze w tym repo)

1. **Sezonowe motywy graficzne (np. skórka świąteczna / sylwestrowa)**:
   - Skórka świąteczna była rozwijana osobno na **prywatnej kopii** (celowo wyłączona z tego repozytorium, dopóki nie będzie gotowa na produkcję).
   - W planach jest przełącznik motywów w `Konfiguracja formularza` (np. `domyslny` / motyw sezonowy) bez ponownego wdrożenia kodu oraz kolejne motywy okolicznościowe (np. Sylwester).
2. **Automatyczne poniedziałkowe przypomnienia na Discordzie**:
   - Webhook i mapowanie nicków są przetestowane na kanale testowym; docelowo przypomnienia przed końcem okna wojennego (poniedziałek / przed wtorkiem 03:00 CET) mają wskazywać graczy bez gotowości (z podziałem wiadomości, jeśli przekroczą limit znaków).
3. **Ochrona przed literówkami (soft-warning przy dużych skokach)**:
   - Po incydencie z błędnym wpisem (`15000` zamiast `1500` wierzchowców) przeanalizowano typowe skoki w historii; temat **soft-warningu** (oraz ewentualnych wyjątków przy zerowaniu w dół przed wojną) został świadomie odłożony do czasu zebrania kolejnych 1–2 tygodni czystych danych.
4. **Trendy „na żywo” w trakcie tygodnia**:
   - Omówiono wariant pokazywania bieżącego tygodnia jako niepełnego (np. z liczbą zgłoszeń i czasem aktualizacji) obok zatwierdzonego archiwum tygodniowego — na razie bez zmian w kodzie poza wdrożonymi wcześniej kolumnami liczby/zmiany zasobów i Top 5 przyrostów/spadków.

---

## 4. Checklista na start nowej rozmowy

1. Sprawdź repozytorium i uruchom testy lokalne:
   ```bash
   node tmp/run-tests.mjs
   ```
2. Przeczytaj `AGENTS.md`, jeśli planujesz edycję `DeathKing.html` lub `ForgeWWW.gs`.
3. Zanim wdrożysz cokolwiek do arkusza PRD, zapytaj użytkownika o potwierdzenie zakresu i zachowaj kopię przed wdrożeniem.
