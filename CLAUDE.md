# CLAUDE.md

Ten plik kieruje narzędzia AI pracujące w tym repozytorium do wspólnego źródła prawdy:

1. Przeczytaj najpierw [`AGENTS.md`](AGENTS.md) — zawiera zasady bezpieczeństwa (brak sekretów i prywatnych ID w Git), standard budowania (`DeathKing.html` → `ForgeWWW.gs`), architekturę (**PRD Wersja 33**) oraz reguły testowania (`node tmp/run-tests.mjs`).
2. Przed rozpoczęciem nowej funkcji lub dyskusji o backlogu przeczytaj [`docs/CONVERSATION_HANDOVER.md`](docs/CONVERSATION_HANDOVER.md) — podsumowuje stan produkcji (**PRD Wersja 33**), ustalone zasady biznesowe/UX oraz otwarte tematy odłożone na później.
3. Pełna chronologia zmian i decyzji znajduje się w [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md).

**Panel Lidera** (`outputs/leader-www`) to osobna aplikacja: testy `node tmp/run-leader-tests.mjs` (3/3, na plikach z LF), stan w sekcji 3 handoveru.

**Pierwszy krok przed jakąkolwiek zmianą kodu:** uruchom `node tmp/run-tests.mjs` i potwierdź `5/5 modules PASSED`.
