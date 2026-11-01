# Sukli replanning: a small, reliable store ledger

**Decision date:** 29 October 2026, Asia/Manila.  
**Status:** Approved direction and planned specification. This document does not claim that the proposed functionality, security controls, backups, or pilot are completed. Feature observations below describe the repository at the assessment, before implementation of this plan.

The first useful release replaces the paper record for cash-in, cash-out, and load. Product checkout comes next, together with the credit ledger it needs. The goal is a system the owner's mother can use while serving customers, rather than a general commercial POS platform.

## 1. Current project assessment

The repository contains an Expo/React Native mobile app and an Express/MySQL backend workspace. The installed mobile manifest uses Expo SDK 57, React Native 0.86, TypeScript, Expo Router, Drizzle, and SQLite. Retain this mobile stack; a framework rewrite does not solve the missing daily workflow.

| Area                        | Assessment at replanning                                                                                                                        | Decision                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Local catalog and inventory | Products, inventory records, and related local repositories persist data.                                                                       | Retain useful storage and product work for Phase 2.                                                                    |
| Checkout                    | The visible success flow clears the cart without persisting a completed sale and its stock effects.                                             | Treat as incomplete; do not rely on it for store records.                                                              |
| Reports and restocking      | Reports and restock views are empty or placeholders.                                                                                            | Replace promises with the smaller, correct daily ledger first.                                                         |
| Suppliers                   | The add-supplier action is a no-op.                                                                                                             | Postpone until a real replenishment workflow requires it.                                                              |
| Financial services          | No complete cash-in/cash-out/load ledger or account reconciliation.                                                                             | Make this Phase 1.                                                                                                     |
| Sync                        | Outbox rows are written, but there is no complete upload/download engine.                                                                       | Remove sync from the first-release path.                                                                               |
| Backend                     | Express/MySQL workspace offers health-check scaffolding, rather than an operational store backend.                                              | Park it; do not add hosting, auth, or sync for Phase 1.                                                                |
| Data integrity              | Money uses floating-point storage; nullable stock uniqueness can admit duplicates; base schema SQL is duplicated without a proper upgrade path. | Introduce integer money, explicit invariants, and versioned migrations for the ledger.                                 |
| Reset                       | A reset path can drop all tables.                                                                                                               | Remove destructive reset from normal operations; replacement/recovery must be deliberate and protected.                |
| Documentation               | README mixes implemented code with multi-device, auth, price-intelligence, and commercial-platform proposals.                                   | Use this smaller plan as the delivery direction and update misleading setup/status descriptions during implementation. |

Both workspace TypeScript checks passed against the installed dependency tree during the read-only assessment. That verifies type consistency, not financial correctness, persistence, offline recovery, or physical-phone usability.

There is no real store data to migrate under the approved starting assumption. Preserve the four pre-existing source modifications in the mobile root layout, onboarding, Tailwind configuration, and generated router types; do not overwrite or attribute them to this implementation. Source preservation and a clean ledger database are separate concerns.

## 2. Business workflow analysis

### Operating facts and boundaries

- The store handles roughly **20–60 financial-service transactions daily**.
- The first device is the **same Android phone used for the official wallet applications**.
- Product cash and financial-service cash are **separate physical pools**. Reconcile them independently; never assume one shared drawer.
- Tracked GCash, Maya, MariBank, and load accounts are **business-only accounts**. Identify the specific account, not just its provider; one provider can have more than one account.
- Use **simple English**. Do not make the cashier navigate accounting terms to record a customer transaction.
- Record after success in the official provider app. Sukli records the transaction; it does not initiate it or retrieve balances.

### Money movements

`A` is the **actual principal transferred through the provider**, and `F` is the store's service fee. Principal is not store revenue. Supported first-release fee arrangements are cash-in/load with a fee collected above the principal, and cash-out with the fee either withheld from the cash payout or collected separately.

| Completed operation                       | Service cash movement                       | Relevant provider/account movement  | Store fee earned                                 |
| ----------------------------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------------------------ |
| Cash-in, fee extra                        | `+(A + F)`                                  | `−A`                                | `F`                                              |
| Cash-out, fee withheld                    | `−(A − F)`                                  | `+A`                                | `F`                                              |
| Cash-out, fee collected separately        | Payout `−A`, fee receipt `+F`; net `−A + F` | `+A`                                | `F`                                              |
| Load, fee above face value                | `+(A + F)`                                  | `−A` from the account actually used | `F`                                              |
| Move money between tracked accounts       | Debit source and credit destination         | Corresponding signed movements      | Zero unless a separately recorded charge applies |
| Add/remove business cash or account float | Signed movement with reason                 | As applicable                       | Zero                                             |

For load, do not invent a provider discount or commission. If observation finds actual provider debits that differ from face value, establish that workflow before supporting it. Withheld cash-in and other exceptional fee arrangements are not part of the first slice.

**Required worked example:** Start with service cash **₱2,000** and wallet **₱5,000**. Cash-in ₱1,000 with ₱20 extra fee leaves cash ₱3,020 and wallet ₱4,000. Cash-out ₱500 with ₱10 withheld leaves cash ₱2,530 and wallet ₱4,500. Load ₱100 with ₱5 extra fee leaves cash **₱2,635**, wallet **₱4,400**, and fees **₱35**. The combined cash/account increase is ₱35; the handled principal is not sales revenue.

### Serving customers and switching apps

1. Complete the money transfer or load in the provider's official application.
2. Return to Sukli, select transaction type and account, enter principal and fee, and optionally the last four reference digits.
3. Show the actual cash to receive/pay and the expected account movement before saving.
4. Save once, timestamp automatically, then return to a clean entry state with a brief success indication.

A durable draft must survive switching apps, backgrounding, and process restart. A draft has no financial effect. Never label an entry completed because the user merely opened the provider app. A forgotten transaction can be entered later with its actual occurrence time; retain its separate recording time.

### Closing and reconciliation

Expected balance = opening balance + signed completed movements. At night, count service cash and read each tracked account's balance in its official app. Save the observed balances and calculate **discrepancy = observed − expected**. Keep discrepancies visible for investigation; a balance check never silently replaces the ledger balance. An explained correction requires its own reasoned movement or linked reversal.

Report principal handled by transaction type/account, service fees, service-cash receipts/payments, expected and observed account balances, and discrepancies as separate figures. Do not present cash-in/cash-out throughput as product sales or profit. Offline ledger entry works without internet; the provider's service still depends on that provider and connectivity.

In Phase 2, product sales, returns, stock changes, and utang receive their own records. Debt repayment is a cash receipt against an existing receivable, not another product sale. Product revenue and estimated product gross profit remain distinct from service fees and from wallet principal.

## 3. Competitor comparison

Public research uses the requested reverse-engineer-anything skill. The comparisons concern published capabilities and visible public workflows, not proprietary source, schemas, or backend architecture.

| Product                     | Relevant published behavior                                                                                                                                                                                                                                                           | Useful patterns                                                                                             | Excess for this store's initial release                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **UTAK**                    | Tablet checkout, inventory/low-stock reporting, audit trail, expenses, parked orders, offline recording with later synchronization; Android/iOS and multiple hardware options. Its help recommends 8–10-inch screens over phones and offers English/Taglish manuals and brief guides. | Park/resume interrupted work; explicit cash movements; a simple cashier surface; brief task-based training. | Attendance selfies, kitchen/customer displays, online storefront, multiple branches.          |
| **KwikPOS Mobile / Retail** | Mobile advertises Wi-Fi/4G, QR/e-wallet acceptance, 1,500 products, unlimited transactions, and sales reports. Broader retail pages document barcode scanning, keyword search, category/page organization, inventory, and daily/profit reports.                                       | Barcode or favorite → visible cart → payment; stable categories; physical peripherals when justified.       | Forecasting, multi-location inventory, table/kitchen functions, attendance, mall connections. |
| **Orderna**                 | Public demo describes industry selection, product taps, cart quantity changes, and Accept Payment. Search uses name/SKU. Site advertises inventory alerts, analytics, roles, loyalty, and several payment methods.                                                                    | Visible cart, obvious quantity controls, search/categories, one prominent payment action.                   | Loyalty, customer profiles, automated purchasing, multiple branches.                          |

Sources: [UTAK features](https://www.utak.io/), [UTAK help](https://www.utak.io/help), [KwikPOS Mobile](https://www.kwikpos.ph/pages/mobile-pos), [KwikPOS Retail](https://www.kwikpos.ph/pages/kwikpos-retail), [KwikPOS offline claim](https://www.kwikpos.ph/pages/about-us), [Orderna public demo/features](https://orderna.io/en).

REA observed rendered UTAK pricing and help pages. Retained evidence IDs are `ev_9c65eb6a5a0435e41c318b9e282091d3fe3af5baf688910feb1a6203a061050d` and `ev_98e9a4747947d91c9db5daf569072cb58f865d5ca5f78188056ffaa00491628a`. Orderna's runtime attempt returned “Bot detected” (`ev_20c10df7d3edf9c0c02d979040c27772b30f9e107324829a72cd6f25004f51f3`); its checkout was not exercised. All owned browser processes were cleaned up.

Limitations: marketed payment acceptance does not establish cash-in/cash-out float accounting or access to personal wallet balances. Broader KwikPOS Retail features are not guaranteed in the Mobile package. Orderna offline behavior was not verified. None of the reviewed public evidence establishes the exact separate-principal/fee/cash/float workflow Sukli needs.

## 4. Device and interaction recommendation

Start on the existing Android wallet phone to validate the ledger without a hardware purchase. Use a stable counter stand, large controls, a numeric keypad, recent/favorite account choices, and durable drafts. The extra app switch is a real cost: measure whether recording is faster and more reliable than paper at the busiest time. The phone decision is a pilot choice, not a permanent requirement.

| Alternative                           | Ease and speed                                                                   | Initial/recurring cost                                                      | Reliability and support tradeoff                                                                          |
| ------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Existing Android phone                | Familiar; smallest setup, but app switching and a small screen can slow service. | Existing device; no POS subscription for custom app.                        | Battery helps during outages; one device loss affects both ledger and wallet access.                      |
| Dedicated Android tablet              | Larger fixed controls; wallet phone stays available separately.                  | Hardware purchase; standalone local app still needs no backend.             | Extra charging/device to maintain; avoids repeated wallet/POS switching.                                  |
| Existing laptop/desktop               | Keyboard/scanner can be fast at a fixed counter; more counter space.             | Cheap if already owned, otherwise a separate purchase.                      | Desktop runtime/packaging would be additional work; laptop battery helps, desktop needs power protection. |
| Touchscreen POS terminal              | Stable integrated checkout with optional printer/scanner/drawer.                 | Highest initial cost among these choices; commercial software may add fees. | Convenient peripherals, but vendor-specific hardware and repair can increase support burden.              |
| Hybrid digital plus physical controls | Favorite keys, a scanner, or a numeric keypad reduce taps.                       | Add only the inexpensive control that a timed trial proves useful.          | Mapping, focus, connectivity, and accidental keypresses must be tested on the actual device.              |

Phase 2 should make **Ice ₱5** a prominent favorite: quantity → payment → one durable sale. Do not buy a barcode scanner for unbarcoded goods such as loose rice and ice. A scanner is useful for packaged goods; a keyboard/keypad can help quantities and amounts. Programmable buttons require deliberate software mappings and must not silently finalize money movements. Receipt printing adds pairing, paper, formatting, and recovery work; postpone unless customers or an established operational requirement need it.

## 5. Cost comparison

Prices below were checked on official public pages during replanning. Published prices can change; taxes, delivery, eligibility, renewal, and support terms need a written quote before buying. Figures marked **estimate** are planning allowances, not verified sale prices.

| Option                                | Initial or published price                                                                                                                          | Recurring / total comparison                                                                                                                                              |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Custom Phase 1, existing phone        | **₱0 new device**; stand/backup accessories optional.                                                                                               | **₱0 hosting, database, and domain** for the local-only release. Existing internet and backup storage can be reused. Development/support time remains a substantial cost. |
| Optional replacement/dedicated device | **Estimate:** budget separately rather than buying before the phone pilot.                                                                          | Orderna's own hardware estimates provide a benchmark below, not a required setup.                                                                                         |
| UTAK software-only                    | **₱14,000 VAT-exclusive for six months**.                                                                                                           | Homepage also says “as low as ₱1,500/month.” Renewal/eligibility were not established; do not extrapolate a firm three-year total.                                        |
| UTAK bundles                          | Tablet **₱35,999**; full tablet/printer/drawer **₱49,999**; handheld/printer **₱29,999**, VAT-exclusive, each with six months of software.          | Later subscription/support costs need confirmation.                                                                                                                       |
| KwikPOS Mobile subscription bundle    | **₱25,000 upfront + ₱1,100/month**.                                                                                                                 | Arithmetic: **₱38,200 year one**, **₱64,600 over three years**, before optional charges/tax/future support.                                                               |
| KwikPOS Mobile one-time               | Dedicated Mobile page: **₱45,000**.                                                                                                                 | About page separately says ₱42,000: resolve this conflict by quote. One-time payment does not establish lifetime free support or cloud reporting.                         |
| KwikPOS software-only / extras        | **₱1,350/month with a 24-month lock-in**, or **₱30,000 one-time**; cloud reports from **₱400/month**, drawer **₱3,000**, BIR assistance **₱2,500**. | Mobile page lists one-year hardware warranty and one-year helpdesk support for the one-time-payment package.                                                              |
| Orderna Basic                         | **₱1,000/month/store**, hardware separate.                                                                                                          | **₱12,000/year; ₱36,000 over three years** on monthly billing. Enterprise custom; three-day trial.                                                                        |
| Orderna hardware estimates            | Tablet/terminal **₱8,000–15,000**, thermal printer **₱4,000–8,000**, drawer **₱1,500–3,000**, optional USB/Bluetooth scanner **₱1,500–4,000**.      | Vendor estimates, not purchase quotes; advertised full setup estimate **₱15,000–30,000**.                                                                                 |

Sources: [UTAK pricing](https://www.utak.io/pricing), [UTAK advertised starting rate](https://www.utak.io/), [KwikPOS Mobile pricing](https://www.kwikpos.ph/pages/mobile-pos), [KwikPOS conflicting About-page price](https://www.kwikpos.ph/pages/about-us), [Orderna pricing and estimated hardware](https://orderna.io/en/pricing).

**Time-based TCO:** Phase 1 is **80–120 development hours**. At an illustrative **₱500/hour**, plus an assumed **36 support hours across three years**, the time cost is **₱58,000–78,000**, before hardware or exceptional incidents. These are estimates, not a wage quote or promise. Compare commercial software using the same required workflow, training/support coverage, and hardware: a cheaper subscription may still leave the financial-services paper ledger unresolved. Conversely, avoiding a subscription does not make custom software free.

Use no domain, hosted database, VPS, always-running home server, or paid payment API for Phase 1. Nightly encrypted exports can use existing off-phone storage; add its actual charge only if existing storage is insufficient. Include a replacement-device and restore exercise in operational budgeting.

## 6. Recommended architecture

**One Android app, one local SQLite database, one active writer, nightly encrypted off-phone exports.** Keep Expo/React Native/TypeScript, Drizzle and SQLite. Park the Express/MySQL workspace. No server canonical state, outbox synchronization, online login, or cloud infrastructure is needed for this first release.

UI calls a small ledger service/repository boundary. A completed financial operation validates input and writes its transaction and all signed account movements in **one SQLite transaction**. A client-generated operation ID makes retries and double taps idempotent. Reports derive from the posted ledger, not independently editable totals. Explicit versioned migrations provide the database upgrade path.

Store all money as **integer centavos**. Accounts represent actual separate service cash and business account balances. Store timestamps for occurrence and recording; group operational days using **Asia/Manila**, including midnight/backdated-entry cases. Use one immutable correction record linked to the original transaction; never silently edit or delete completed financial facts.

Use the phone's device lock and a local app unlock/control boundary for sensitive operations. Keep provider passwords, OTPs, and full customer identities out of Sukli. No bank/e-wallet credentials or integrations are required. Protect correction, restore/replacement, and sensitive settings paths without putting repeated authentication in every ordinary transaction.

**Backup is part of Phase 1, not an optional later feature.** Nightly export must be encrypted and copied off the phone, with a visible last-export indicator and a practical reminder/check during closing. Local export creation alone is not proof of off-phone protection. Recovery must work on a replacement device using recoverable key/passphrase material; do not make the lost phone the only decryption key. Use maintained, reviewed cryptographic components rather than inventing encryption. Restore validates version/integrity before replacing live data, protects existing data until validation succeeds, and is tested with a fresh device/database. Scheduled automatic backup can follow in Phase 3 after the manual nightly routine works.

The single-device tradeoff is deliberate: losing the phone can lose records since the last successful export, and reports are not remotely live. Avoiding multi-device conflicts and backend operations substantially reduces the developer's support burden. Revisit only after measured use requires a second active terminal or remote management.

## 7. MVP specification

### Phase 1 screens

| Screen        | Essential behavior                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Record**    | Cash-in, cash-out, load; account; principal; fee; cash-out fee arrangement; optional reference last four; movement preview; one save action; durable draft.        |
| **History**   | Chronological records; type/account/date filters; principal and fees clearly labeled; transaction details; linked reversal/correction; no destructive edit/delete. |
| **Close day** | Separate service totals, expected cash/account balances, observed nightly balances, discrepancies, close record, and encrypted-export check.                       |
| **Settings**  | Business accounts/opening balances, protected correction/recovery controls, local security, backup/export/restore, and essential configuration only.               |

Visual design uses the explicitly opted-in taste-skill, within simple English, legible money, large targets, stable placement, and fast physical-phone operation. No decorative treatment should make transaction state ambiguous.

### Core data and interfaces

| Model                       | Minimum role                                                                                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Account**                 | Specific provider/business account or service-cash pool, display name, type, opening balance, active state.                                                                                         |
| **FinancialTransaction**    | Immutable operation ID, type, account, principal and fee in centavos, supported fee arrangement, optional last-four string, occurrence/recording timestamps, correction link/reason where relevant. |
| **AccountMovement**         | Signed centavo delta, account, source transaction/operation and reason; preserves the effects on cash and provider balance.                                                                         |
| **BalanceCheck / DayClose** | Manila business day, expected balance at check, observed balance, discrepancy, timestamps and investigation/closing notes.                                                                          |
| **Draft**                   | Durable incomplete input without posted account effects.                                                                                                                                            |
| **Backup metadata**         | Export version/time and information needed to show backup/recovery state without implying off-phone upload was verified automatically.                                                              |

Expose a narrow ledger interface for record, reverse/correct, list/filter, calculate balance, check/close day, save/resume draft, and export/restore. No public network API is added. Backend API, supplier purchasing, inventory checkout, and shared sync DTOs are outside Phase 1.

### Critical business rules

- Principal is the **actual provider transfer**, never gross customer cash or revenue. Display physical cash and fee arrangement explicitly.
- Cash-in/load collect the fee above principal. Cash-out supports withheld fee or a full payout plus a separately collected fee. Observe unusual flows before expanding this rule.
- A completed operation and all account movements commit together or none commit; repeat submissions with the same operation ID cannot duplicate effects.
- Positive amounts and allowed fees must be validated before posting. Retain reference suffixes as strings so `0007` survives; four digits are **not unique identifiers**.
- The calculated wallet balance is an estimate from the ledger, not a balance fetched from GCash/Maya/MariBank. Nightly observed checks make this distinction visible.
- Failed/canceled provider activity is not posted as successful. A draft, app switch, or notification is not confirmation.
- Reversals and replacement corrections remain linked and inspectable. Day-close discrepancies are not silently “fixed.”
- Durable drafts and recorded history survive backgrounding, process death and restart. Backup/recovery must preserve IDs, balances, history and correction links.
- No product-sales revenue, gross-profit number, or inventory accuracy claim is shown until the underlying Phase 2 records exist.

## 8. Prioritized development roadmap

### Phase 1 — financial-services MVP: 80–120 hours

| Milestone                                     | Planned effort | Dependencies and acceptance criteria                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **M0: Observe and validate**                  | **8–12 h**     | Observe ordinary and busy service periods, fee handling, app switching and nightly paper reconciliation. Validate the supported cash flows against real examples, account separation, and whether the phone is practical. Establish a timed paper baseline and no-customer-data training examples.                                                                                                           |
| **M1: Reliable ledger**                       | **20–28 h**    | Depends on agreed observed money flows. Integer-centavo schema/migrations, accounts, atomic/idempotent posting, movements and linked corrections. The worked example ends at cash ₱2,635 / wallet ₱4,400 / fees ₱35; retries cannot duplicate records, rollback leaves no partial effects, and filters/suffixes preserve meaning.                                                                            |
| **M2: Phone workflow**                        | **16–24 h**    | Depends on M1. Implement Record and History with durable drafts, movement previews and simple English. On the actual Android wallet phone, switching provider apps and restarting Sukli preserve drafts/history; successful saves give unambiguous feedback without repeat posting. Compare speed and errors against paper, including interruptions and busy use.                                            |
| **M3: Closing, security, backup and restore** | **16–24 h**    | Depends on M1–M2. Close-day expected/observed balances, discrepancies, protected operations, encrypted export and restore. Test Manila midnight, late entries, wrong passphrase/corrupt/unsupported backups, interrupted writes, and recovery to a fresh database/device. Confirm a nightly encrypted copy exists off the phone.                                                                             |
| **M4: Seven-day store pilot**                 | **12–20 h**    | Depends on passing money/persistence/recovery checks. Compare Sukli with the existing record over seven operating days; investigate every difference, observe queue/app-switching friction, practice corrections and a restore, and review the nightly export habit. Advance when the ledger reconciles, the mother can complete routine work independently, and recording does not make busy service worse. |
| **Contingency**                               | **8–12 h**     | Reserve for problems found by real-phone testing and the pilot; do not spend it on new feature scope.                                                                                                                                                                                                                                                                                                        |

Meaningful verification includes money-flow examples for every supported transaction/fee arrangement; account transfers and opening/adjustment movements; duplicate saves/retries; atomic rollback; linked reversal/correction; reference `0007`; restart/background recovery; nightly discrepancies; Manila day boundaries; and encrypted restore failures/success. Typechecks complement these tests; they do not replace them. Do not run unplanned destructive database resets on a device holding store data.

Highest-risk assumptions are whether the same-phone app switch works during queues, whether all supported fees match actual practice, whether every financial movement is recorded, and whether nightly backup/reconciliation remains manageable. Revisit the device or simplify entry based on observation; do not compensate with automatic wallet access or a larger backend.

### Phase 2 — product operations and utang: provisional 60–100 hours

Depends on a successful Phase 1 pilot. This estimate is provisional because product count, rice/cup selling practice and credit handling still require observation.

- Add favorites, including **Ice ₱5**, and a real persisted checkout. Sale, payment/receivable and stock changes commit atomically; clearing a cart is never the only effect.
- Track pieces and necessary weight units using grams; use an explicit store-defined cup unit where needed. Avoid pack-conversion machinery. Validate actual rice/cup practice before promising mass-based inventory accuracy.
- Add simple stock receiving and corrections with reasons, current inventory and low-stock views. Opening stock and observed corrections must remain explainable.
- Snapshot nullable item costs at sale time. Show **estimated gross profit** only where costs are known; identify incomplete cost coverage rather than treating unknown cost as zero. Do not call it net profit.
- **Utang is essential to the first product-sales release**, not an optional later enhancement: customer balances, opening debts, credit sales, partial payments and repayments. Repayments reduce receivables and increase the correct cash/account balance without creating new sales.
- Acceptance: an ice sale persists and reduces stock, fractional rice quantities use the chosen unit correctly, stock corrections are traceable, partial debt payments leave the correct remaining balance, and reports do not double-count repayments or mix service principal with product sales.

Postpone supplier orders, costing engines, automated replenishment, promotions and receipts unless the observed product workflow requires them.

### Phase 3 — optional enhancements, justified individually

Measure need before adding a dedicated tablet, barcode scanner, physical keypad/buttons, printer, scheduled automatic off-phone backups, remote reports or payment integrations. Each proposal must identify a repeated operational problem, a measured improvement, purchase/maintenance cost, and an actual-device acceptance test. Multi-device writes and payment automation require a separate architecture decision; they are not automatic extensions of the MVP.

## 9. Scope reduction list

**Remove from the active Phase 1 delivery path:** custom cloud sync/outbox workers and conflict resolution; online auth/tenant infrastructure; Express/MySQL hosting; server-derived dashboards; incomplete product checkout/reports presented as operational; destructive reset controls; floating-point money; and speculative generic abstractions without a second real use.

**Postpone:** product checkout/inventory/utang until Phase 2; supplier purchasing, pack conversions, advanced costing/accounting, multi-store/multi-device operation, price intelligence, regional aggregation/crowdsourcing, AI restocking, voice entry, loyalty/CRM, staff attendance, public storefronts, marketplaces, monetization, financing, data products, kitchen/customer screens, automatic report messaging, and physical peripherals without demonstrated benefit.

**Do not assume integrations:** GCash, Maya, MariBank and QR Ph availability, commercial eligibility, credentials, supported operations and cost need separate official verification. A QR payment-acceptance API does not imply cash-in/cash-out automation or balance access. Keep manual recording and any future assisted/integrated service distinct.

**Keep:** the useful Expo/TypeScript/SQLite foundation, existing product/inventory source for later reuse, the owner's pre-existing edits, clear financial movement records, operational reversals, device-based usability validation, and an off-phone recovery path. These directly support the smallest reliable system for this store.
