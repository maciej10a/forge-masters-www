# Historia projektu · DeathKing / Forge Masters WWW

Chronologiczny, zanonimizowany zapis prac wykonanych od startu formularza WWW aż do **PRD Wersja 22**.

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
- Przeanalizowano historyczne pomyłki przy wpisywaniu zasobów (m.in. wpisanie `15000` zamiast `1500` wierzchowców psujące trendy) i oczyszczono wskazane przypadki; dyskusję o *soft-warningu* odłożono do zebrania większej próbki z kolejnych tygodni.
- Rozszerzono okno gotowości przed wojną do **wtorku 03:00 CET** oraz zaktualizowano logikę tak, aby gracz mający pełne potwierdzenie **lub aktualizację co najmniej 5 z 8 zasobów w oknie** (także w kilku osobnych zapisach) liczył się do gotowości i potencjału klanu.
- Zaktualizowano opis zasad w UI, popup dla klanu oraz logikę formularza i arkusza.

## Etap 4 — Profil gracza, 24 osiągnięcia i luki w rankingu
- Rozbudowano profil gracza (`forgeWWWJa`): miejsca w rankingach z informacją **ile dokładnie brakuje do miejsca oczko wyżej** (oraz przewaga nad miejscem niżej), stan 8 zasobów i wykres/tabela historii zmian z ostatnich 6 tygodni.
- Dodano system **24 osiągnięć** z podniesionymi przez użytkownika progami, kolejnością rang **`Epik > Złoto > Srebro > Brąz`**, serią tygodniową, paskiem **⚡ Seria dzienna** (`1/3/7/14/21` dni) oraz jednorazowym osiągnięciem **🔁 Ręka na pulsie** (`2/3/4/5` zapisów w 1 dzień), a cały blok osiągnięć przeniesiono na sam dół profilu pod historię zmian.

## Etap 5 — Trendy klanu, Hall of Fame i optymalizacja testów (do PRD Wersja 22)
- W **Trendy klanu** dodano kolumny **Liczba zasobu** oraz **Zmiana zasobu** obok zmiany punktowej, sekcję **🚀 Największe przyrosty (ostatnie 7 dni) · Top 5** oraz **📉 Największe spadki (ostatnie 7 dni) · Top 5** wraz z poprawną polską odmianą `wpis / wpisy / wpisów`.
- W zakładce **Rankingi** wydzielono dwa podwidoki: **🏆 Rankingi tygodnia** i **🏛️ Hall of Fame** (podium Top 3, tabela wszech czasów i historia tygodni z arkusza `Hall of Fame`).
- Przeanalizowano możliwości podglądu „live” w trakcie tygodnia przed cotygodniowym archiwum.
- Rozbito monolityczny skrypt testowy na modułową suitę (`tmp/run-tests.mjs` + 4 pliki `tmp/tests/*.test.mjs`) jako nowy standard weryfikacji przed każdym wdrożeniem.

## Etap 6 — Integracja Discord (próby i powitanie) + prywatny draft sezonowy (poza tym repo)
- Przygotowano komunikację przez Discord Webhook (testy połączenia, symulacje przypomnień poniedziałkowych, eksport i mapowanie nicków z wykluczeniem botów oraz alt-konta) i opublikowano oficjalną wiadomość powitalną na kanale klanowym z bieżącym pulsem klanu.
- Równolegle na prywatnej kopii rozpoczęto prace nad sezonową skórką świąteczną z przełącznikiem motywów w `Konfiguracja formularza` — **celowo nie jest ona jeszcze częścią produkcyjnego repozytorium `forge-masters-www`**.
