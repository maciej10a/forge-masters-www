# Roadmapa Forge Masters WWW

## Później: archiwizacja starszej historii

- Rozważ wydzielenie starszych wpisów według daty, nie przez usunięcie określonej części wierszy. Punkt startowy do testu: osiem pełnych tygodni w bieżącym arkuszu, w tym zapas na późne korekty.
- Przed migracją sprawdź zależności: Trendy, serie i rekordy aktywności, odznaki, daty ostatniego wpisu poszczególnych zasobów, rankingi i gotowość. Jeśli coś wymaga dłuższej historii, uwzględnij archiwum lub zachowaj sprawdzony stan zbiorczy.
- Na identycznych fikcyjnych danych porównaj wyniki przed i po, w tym korektę starszego wpisu oraz przesunięcie okna 7 dni. Zmierz liczbę odczytanych komórek i czasy przy 1 000 i 20 000 wierszy.
- Kryterium: brak różnic merytorycznych i potwierdzony spadek kosztu odczytu. Punkt roadmapy, nie zgoda na przeniesienie danych ani zmianę produkcji.

## Do ponownego pomiaru: krótszy odczyt Trendów

- **Status: odłożone, bez wdrożenia.** W pomiarze z 21.12.2026 na 3 616 fikcyjnych wpisach zgodność wyników udało się zachować przez doczytanie starszego stanu. W pięciu próbach na wariant mediana odczytu Google Sheets wyniosła 1,19 s dla pełnej historii, 1,24 s dla krótszego odczytu ze znaną granicą i 1,30 s po dodaniu wyszukania granicy. O ok. 26% mniej komórek nie dało krótszego odczytu. Nie mierzono całego otwarcia wykresu w Apps Script.
- Wróć do tego przy większej historii lub gdy Trendy zaczną zauważalnie zwalniać. Na fikcyjnych danych porównaj pełny i krótszy odczyt w Apps Script, z kosztem doczytania starszych wartości. Wymagaj identycznych wyników także po korekcie starszego wpisu i powtarzalnego zysku w czasie otwarcia wykresu.
