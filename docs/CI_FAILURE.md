# Market Moves+ — CI publication status

- Current state: no blocked publication pending a fix; the fix for the failure below is in this commit. This source is not published yet: it still needs a successful Rebuild run. The last verified build is recorded in `docs/QA_STATUS.md`.
- Source: `835079000ba4b7e9d202ce199ef5229d1edc6b28`
- Run: `47907469852`
- Attempt 1 (2026-12-07): failed gate `browser_checks` (step "Validate Light/Dark and EVE login translations in Chromium"); 251 tests, 1 failure, 4 skipped.
  Cause: `browser_production205.ProductionNavMaterialsTests.test_long_figures_switch_every_card_together_and_nothing_is_cut`
  (subcase `(1440, 'Verdana')`, `AssertionError: ('row', [], [], True) != ('stack', [], [], True)`, `tests/browser_production205.py:1047`).
  Nothing was cut or overflowing; only the layout differed. The test required the stacked layout for a Windows system font.
  Likely cause (not checked on the runner): Verdana is not installed there, a narrower fallback renders and the figures fit in one row.
  The same assertion failure was reproduced locally with a family that does not exist.
  The bot recorded that failure in `b90e687`.
- Fix (this commit, tests only): the stacked layout is required only when the font under test really renders (measured against the `monospace` and `serif` fallbacks).
- No test or gate was skipped, and no check for cut or overflowing content was relaxed in any case. The only changed expectation: for a font that is not installed,
  a single row is also accepted. The test now also checks from the painted boxes that all nine cards share one layout.

This file is rewritten by the workflow if a future publication gate fails.
