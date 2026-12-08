# Market Moves+ — CI publication status

- Current state: no blocked publication pending a fix; the fix for the failure below is in this commit. This source is not published yet: it still needs a successful Rebuild run. The last verified build is recorded in `docs/QA_STATUS.md`.
- Source: `58d64c7af556f13a9ab6562fd8421bf74e75f9de`
- Run: `47993897586`
- Attempt 1 (2026-12-08): failed gate `browser_checks` (step "Validate Light/Dark and EVE login translations in Chromium"); 251 tests, 1 failure, 4 skipped.
  Cause: `browser_ledger173.Ledger173Tests.test_paging_removal_and_sort_preserve_the_four_details`
  (`AssertionError: 23 != 22`, `tests/browser_ledger173.py:72`).
  The new smart paste made `syncFromPaste` asynchronous (it asks ESI `/universe/ids/` before applying the text), so removing an item with ✕
  only took effect after that lookup; the test read the list before it finished. It passed on the faster local machine.
  The bot recorded that failure in `2ef2960`.
- Fix (this commit): ✕ now removes the item from the list at once; the text version (`pasteSeq`) rises on every user edit or removal, so a late
  ESI reply for an older text is discarded, and items removed with ✕ cannot be revived by a later read of the same text (`pasteGone`).
  The test waits (bounded) for the background re-read to finish and then checks that exactly the removed item is gone.
  A new browser test holds the ESI replies and releases them out of order to check that a late reply neither revives a removed item nor overwrites an edited quantity.
- No test or gate was skipped, and no check was relaxed: the expected count is still 22.

This file is rewritten by the workflow if a future publication gate fails.
