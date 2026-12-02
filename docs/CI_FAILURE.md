# Market Moves+ — CI publication status

- Current state: no blocked publication. Version `1.0.236` is published.
- Source: `fe65877c8987afbf5c74e0b966ef3e85018b1b16`
- Run: `46307055968`
- Attempt 1 (2026-11-29): failed gate `browser_checks` (step "Validate Light/Dark and EVE login translations in Chromium").
  Cause: intermittent test `browser_global_brand.GlobalBrandTests.test_wordmark_survives_navigation_in_both_themes_and_languages`
  (subcase `width=630, language='en', light=False`, `AssertionError: False is not true : settings`, `tests/browser_global_brand.py:51`).
  The bot recorded that failure in `b4557fd`.
- Attempt 2 (single re-run of the same run, same source): success; publication commit `1517ed5`.
- Later run `46347916232` (source `285f56d`, docs only) also succeeded and republished `1.0.236` (`0618e6c`); see `docs/QA_STATUS.md`.
- No test or gate was skipped or relaxed; the wordmark test remains intermittent and unfixed.

This file is rewritten by the workflow if a future publication gate fails.
