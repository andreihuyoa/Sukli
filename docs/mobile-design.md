# Sukli Companion mobile direction

Selected direction: Option C, 2 November 2026. Taste app sheet: Pastel consumer, seed 1867925340. The existing green identity replaces the dealt cobalt; native React Native controls replace web examples. The 21st.dev skill was read, but its MCP catalog tools were unavailable; public mobile sheet/menu examples informed the interaction choices. No catalog code or new animation dependencies were installed.

## Screen jobs

- Today: see product sales, service fees and separate account balances; start a sale or close the day.
- Sell: build a cart; stock, utang and daily product reports remain related segmented views. Checkout and focused setup tasks use sheets.
- Services: record a completed cash-in, cash-out or load with explicit money movements. Account creation is a sheet.
- Activity: inspect history, move float, check balances and close the day.
- Accounts: create or rename an account and record a counted balance. A correction and name change commit atomically with an operation ID; the original ledger remains intact.
- Settings: concise destinations for profile, accounts, protection, backup and restore. Detailed safety instructions appear in their relevant area.

The companion is a small coin-face mark drawn with native views, used on Today and Settings. It does not interrupt customer service. Lucide remains the icon set. Mint, white and dark green define surfaces, with red reserved for errors or negative expected balances.

## Motion contract

- Control travel: 2 points on press, 140 ms to settle into a press; release uses damping 24, stiffness 270 and mass 0.8. No generic scale pulse.
- Segmented controls: one shared selection track moves with that spring; selection remains immediate and interruptible.
- Committed money changes: outgoing and incoming values travel through one clipped slot (140/220 ms), without counting through invented intermediate balances.
- Successful action feedback: one 280 ms check stroke; no loop or delayed next action.
- Sheets: native page sheets, interactive dismissal and keyboard avoidance. Navigation uses native stack transitions and tab shifts.
- Reanimated shared values use compiler-compatible get/set APIs; worklets animate transforms or SVG drawing, without React state updates per animation frame.
- ReduceMotion.System governs Reanimated effects; a live OS accessibility subscription disables sheet and stack/tab travel. Local SQLite operations have no artificial waiting animation.
- No bulk stagger on history or catalog. Product rendering is batched; searches and load-more retain access to the catalog.

## Currency contract

Inputs accept ungrouped digits or correctly grouped comma separators with up to two decimals. Formatting occurs outside active typing; focus preserves displayed characters and native selection. Invalid comma placement, exponent notation, negative counts and excessive precision are rejected. Parsing commits safe integer centavos. Display values use the shared PHP formatter. Existing balance edits produce an explicit observation/adjustment with a reason and confirmation when the counted amount differs.

## Validation limits

Finance regression checks cover formatted parsing, decimal preservation, invalid grouping, account-edit rollback and idempotency. Migration and retail regressions remain required. UI checks use the installed iPhone 18 Pro iOS 27.2 simulator development client. No Android hardware or measured FPS/battery benchmark is available; 60 FPS is a target, not a verified performance claim. Native export/restore authentication still requires device acceptance.

## Simulator acceptance, 2 November 2026

On iPhone 18 Pro / iOS 27.2, Today, Sell, Services and Activity rendered and navigation worked. A new Maya E2E account accepted 10,000.25 and displayed ₱10,000.25. A counted-balance correction to 10,000.75 with the reason “E2E audit correction” showed the expected/count confirmation, saved, and updated both Accounts and Today. Settings home, device-protection information and restore information opened and Back navigation worked. No authentication, backup selection or replacement was submitted. The correction history list and mid-string caret placement were not independently verified in this UI run; SQLite regression tests verify the correction observation and atomic rollback.

Phone screenshots of Today, Accounts and the account sheet were visually reviewed. Web-only taste inspector measurements were not used for native React Native views. There is no measured FPS or Android-device performance result.

OS Reduce Motion toggling could not be completed reliably through the simulator UI and remains an acceptance check. The implementation honors the OS setting through native accessibility events and Reanimated configuration; this is not a measured accessibility animation test.
