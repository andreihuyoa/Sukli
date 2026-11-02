# Delivery progress

Updated 1 November 2026. Approved scope: [replanning.md](replanning.md).

## Phase 1 — implemented in source, device acceptance pending

- Integer-centavo cash-in/out/load ledger with separate service cash and named digital accounts.
- Atomic, idempotent saves; durable draft recovery; leading-zero reference suffixes.
- Transfers between accounts and linked reversals that preserve original records.
- Balance observations retain expected/observed/difference amounts; adjustments require explicit intent and a reason.
- All-account daily closing, closed-day posting guards, filtered/paginated history, historical expected balances, correction-aware net daily summaries.
- Encrypted snapshot export and validated replacement restore, with a local encrypted safety copy. Recovery keys must be stored off phone separately. Current restore deliberately requires the same schema/app version.
- Optional OS device authentication at launch/after five minutes away, with a privacy overlay that preserves the mounted app during switching.
- Destructive reset and unfinished legacy prototype navigation removed.

Expo SDK 58 and the required recovery/security packages are installed through pnpm. The combined app passes TypeScript and Expo lint checks. An iOS simulator pilot passed; physical store-device acceptance remains open.

## Companion redesign — 2 November 2026

Option C now provides Today, Sell, Services and Activity tabs, focused account/checkout/stock sheets, a smaller Settings entry screen, and a reusable motion system with OS reduced-motion support. Currency parsing accepts grouped amounts and stores integer centavos; existing account corrections are explicit, atomic, auditable operations. See [mobile-design.md](mobile-design.md) for motion rules, simulator coverage and limitations. No dependencies were added. The implementation is committed locally on the current branch.

## Phase 2 — implemented product pilot

- Separate integer-money retail tables preserve the legacy prototype database.
- Product setup, Ice ₱5 favorite, piece/cup/gram quantities (kilograms in weight entry).
- Receiving stock and count corrections with reasons.
- Atomic checkout/payment/stock/receivable updates, partial payment and essential utang, opening debts and repayments.
- Cost snapshots and gross-margin estimates with known-cost coverage; product/payment/day summaries.
- Durable carts and closed-day guards. Products Cash is separate from Services Cash.
- Initial active catalogue is Ice plus explicitly entered products; no unvalidated migration of legacy costs or units.

## Ice, Utang and starter catalog — 2 November 2026

Ice now has current-count-only stock controls, count confirmation and automatic sale deductions. Customer credit profiles expose immutable purchased products/prices/units and a chronological running balance with repayments. A researched 74-item reference catalog is browsable separately from actual inventory, with owner-entered price/cost/count and duplicate activation prevention. Migration and transaction checks pass. See [catalog research and validation](starter-catalog.md) and [review CSV](starter-catalog.csv) for sources, migration behavior and the final simulator UI limitation.

## Phase 3 — conditional, deferred

Dedicated counter hardware, scanners, keypads, printers, automatic cloud backups and provider integrations remain deferred until real usage validates a need. No purchases, paid services, provider integrations or deployments have been made.

## Validation

- `pnpm --filter @sukli/mobile test:migrations`: applies all four actual Expo/Drizzle migration strings statement by statement to fresh SQLite and verifies finance/retail tables and immutable-record triggers. This was added after simulator launch exposed missing statement breakpoints.
- `node apps/mobile/scripts/test-finance.cjs`: actual isolated SQLite tests for transactions, transfer conservation, reversals, reconciliation, atomic close, history, retries, rollback and persisted records.
- `node apps/mobile/scripts/test-retail.cjs`: actual isolated SQLite tests for quantities, prices/costs, utang and repayment accounting, stock, checkout rollback, retries, closing and draft persistence.
- `node apps/mobile/scripts/test-recovery.cjs`: real AES-GCM with mocked native file/secure-store/SQLite boundaries; checks wrong keys, tampering, replacement, safety copies and incompatible-schema rejection. These are contract tests, not proof of native export/restore behavior.
- `pnpm --filter @sukli/mobile typecheck` and `pnpm --filter @sukli/mobile lint` pass after the SDK 58 upgrade.
- Expo exported both iOS and Android bundles and their assets successfully. This verifies bundling, not device operation.
- The Expo dependency check reported no package-version mismatches. Online Expo Doctor checks for `exp.host` and the React Native Directory could not complete in the agent's environment.

### iPhone 18 Pro simulator, iOS 27.2

With disposable test records, the app completed onboarding; opening service and product cash; cash-in, cash-out and load; Ice stock receipt and sale; utang and partial repayment; balance observations and an explicit adjustment; transfer; linked reversal; and all-account daily close. The close blocked another service posting. Force-quit and relaunch retained balances, history and closed-day state. A reversal left expected Services Cash negative; closing recorded the resulting discrepancy against a nonnegative observed cash count.

Encrypted export, restore and optional device lock were stopped at iOS passcode authentication. No recovery key was exposed, and those native flows remain unverified. The existing ignored `apps/mobile/ios` tree was generated before SDK 58; a clean Expo prebuild was needed for the simulator build. The original native tree and local environment file were restored after testing.

Still required before replacing paper: observe busy-period entry and closing with the owner; test physical phone Expo Go/release behavior, provider switching/process termination, OS authentication, off-phone sharing and restoration on another installation; validate catalogue units and opening debts; complete the seven-day pilot. Keep paper records through these acceptance gates.

Existing onboarding, layout, styling and generated-router edits are preserved as uncommitted changes. Implementation commits are kept on the local `refactor/sukli-phased-reimplementation` branch; no push has been made.
