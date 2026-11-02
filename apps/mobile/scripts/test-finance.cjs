// Integration checks use the shipped SQL against an isolated in-memory SQLite database.
const { DatabaseSync } = require("node:sqlite");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const root = path.resolve(__dirname, "../../..");
const out = mkdtempSync(path.join(tmpdir(), "sukli-finance-"));
try {
  execFileSync(process.execPath, [
    require.resolve("typescript/bin/tsc"),
    "--ignoreConfig",
    "--target",
    "es2022",
    "--module",
    "commonjs",
    "--skipLibCheck",
    "--outDir",
    out,
    ...["calculations", "schema", "store"].map((n) =>
      path.join(root, `apps/mobile/lib/finance/${n}.ts`)
    ),
  ]);
  const { financeSchemaSql, financeOperationsSql } = require(
    path.join(out, "schema.js")
  );
  const { LedgerStore } = require(path.join(out, "store.js"));
  const {
    parseMoney,
    formatMoneyInput,
    calculateService,
    businessDate,
  } = require(path.join(out, "calculations.js"));
  let db = new DatabaseSync(path.join(out, "ledger.db"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(financeSchemaSql);
  db.exec(financeOperationsSql);
  const adapter = {
    runSync(sql, ...args) {
      return db.prepare(sql).run(...args);
    },
    getAllSync(sql, ...args) {
      return db.prepare(sql).all(...args);
    },
    getFirstSync(sql, ...args) {
      return db.prepare(sql).get(...args) ?? null;
    },
    withTransactionSync(fn) {
      db.exec("BEGIN");
      try {
        fn();
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const ledger = new LedgerStore(adapter);
  const input = {
    id: "one",
    kind: "cash_in",
    accountId: "gcash",
    principal: 100000,
    fee: 2000,
    charge: 0,
    feeMode: "extra",
    referenceSuffix: "0012",
  };
  ledger.createAccount("gcash", "GCash", 500000);
  const edit = {
    id: "account-edit",
    accountId: "gcash",
    name: "GCash Renamed",
    observed: 500000,
    note: "",
  };
  assert.throws(
    () => ledger.updateAccount({ ...edit, observed: 500100 }),
    /Explain/
  );
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").name,
    "GCash"
  );
  assert.equal(
    ledger.listOperations().some((o) => o.id === edit.id),
    false
  );
  ledger.updateAccount(edit);
  ledger.updateAccount(edit);
  ledger.updateAccount({
    ...edit,
    id: "account-count",
    observed: 500050,
    note: "Counted cash",
  });
  const correction = ledger.listChecks().find((c) => c.id === "account-count");
  assert.equal(correction.difference_centavos, 50);
  assert.equal(correction.note, "Counted cash");
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").balance_centavos,
    500050
  );
  ledger.updateAccount({
    ...edit,
    id: "account-count-reset",
    observed: 500000,
    note: "Restore test float",
  });

  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").name,
    "GCash Renamed"
  );
  assert.throws(
    () => ledger.updateAccount({ ...edit, observed: 500001 }),
    /different/
  );

  assert.throws(() => ledger.completeService(input), /opening/);
  ledger.setCashOpeningBalance(200000);
  ledger.saveDraft('{"amount":"1000"}');
  ledger.completeService(input);
  ledger.completeService(input);
  assert.equal(ledger.listTransactions().length, 1);
  assert.equal(ledger.loadDraft(), null);
  assert.throws(
    () => ledger.completeService({ ...input, fee: 3000 }),
    /different/
  );
  assert.throws(() => ledger.setCashOpeningBalance(0), /cannot change/);
  ledger.completeService({
    ...input,
    id: "two",
    kind: "cash_out",
    principal: 50000,
    fee: 1000,
    feeMode: "withheld",
  });
  ledger.completeService({
    ...input,
    id: "three",
    kind: "load",
    principal: 10000,
    fee: 500,
  });
  const accounts = ledger.listAccounts();
  assert.equal(
    accounts.find((a) => a.id === "services-cash").balance_centavos,
    263500
  );
  assert.equal(accounts.find((a) => a.id === "gcash").balance_centavos, 440000);
  assert.equal(
    ledger.listTransactions().reduce((s, t) => s + t.fee_centavos, 0),
    3500
  );
  assert.equal(
    ledger.listTransactions().find((t) => t.id === "one").reference_suffix,
    "0012"
  );
  assert.deepEqual(calculateService("cash_out", 50000, 1000, 500, "extra"), {
    cashIn: 1000,
    cashOut: 50000,
    walletDelta: 49500,
  });
  for (const bad of ["1.001", "-1", "1e3", "", "NaN"])
    assert.throws(() => parseMoney(bad));
  assert.equal(parseMoney("0.29"), 29);
  for (const value of ["10000", "10,000", "10,000.00"])
    assert.equal(parseMoney(value), 1000000);
  assert.equal(parseMoney("1,234.56"), 123456);
  assert.equal(formatMoneyInput("10000.10"), "10,000.10");
  assert.equal(formatMoneyInput("10000"), "10,000");
  assert.equal(formatMoneyInput(""), "");
  for (const bad of ["1,00", "10,,000", "1,000.001", "1.000,00"])
    assert.throws(() => parseMoney(bad));
  ledger.renameAccount("gcash", "GCash Store");
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").name,
    "GCash Store"
  );
  assert.throws(() => ledger.renameAccount("services-cash", "Other"));
  assert.equal(businessDate(Date.UTC(2026, 9, 29, 16)), "2026-10-30");
  assert.throws(() => calculateService("load", 100, 101, 0, "withheld"));
  assert.throws(() =>
    ledger.completeService({ ...input, id: "bad", referenceSuffix: "123" })
  );
  // A failure after transaction insertion must roll back its header, movements and draft deletion.
  ledger.saveDraft("keep me");
  const failing = new LedgerStore({
    ...adapter,
    runSync(sql, ...args) {
      if (sql.startsWith("INSERT INTO money_movements"))
        throw new Error("simulated storage failure");
      return adapter.runSync(sql, ...args);
    },
  });
  assert.throws(
    () => failing.completeService({ ...input, id: "failed" }),
    /storage failure/
  );
  assert.equal(ledger.listTransactions().length, 3);
  assert.equal(ledger.loadDraft(), "keep me");
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM money_movements WHERE event_id='failed'"
      )
      .get().n,
    0
  );
  db.close();
  db = new DatabaseSync(path.join(out, "ledger.db"));
  assert.equal(ledger.listTransactions().length, 3);
  assert.equal(ledger.loadDraft(), "keep me");
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "services-cash")
      .balance_centavos,
    263500
  );
  assert.equal(
    ledger.listTransactions().find((t) => t.id === "one")
      .account_balance_after_centavos,
    400000
  );
  assert.equal(
    ledger.listTransactions().find((t) => t.id === "one")
      .cash_balance_after_centavos,
    302000
  );
  // Transfers conserve total balances and never add service fee income.
  ledger.transfer({
    id: "move",
    from: "gcash",
    to: "services-cash",
    amount: 1000,
    note: "float",
  });
  ledger.transfer({
    id: "move",
    from: "gcash",
    to: "services-cash",
    amount: 1000,
    note: "float",
  });
  assert.equal(ledger.dailySummary().fees, 3500);
  assert.equal(
    ledger.listAccounts().reduce((sum, a) => sum + a.balance_centavos, 0),
    703500
  );
  assert.throws(
    () =>
      ledger.transfer({
        id: "move",
        from: "gcash",
        to: "services-cash",
        amount: 2000,
        note: "float",
      }),
    /different/
  );
  const beforeCheck = ledger
    .listAccounts()
    .find((a) => a.id === "gcash").balance_centavos;
  ledger.recordBalanceCheck({
    id: "check",
    accountId: "gcash",
    observed: beforeCheck - 200,
    adjust: false,
    note: "Investigate",
  });
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").balance_centavos,
    beforeCheck
  );
  assert.equal(ledger.listChecks()[0].difference_centavos, -200);
  assert.throws(
    () =>
      ledger.recordBalanceCheck({
        id: "adjust-bad",
        accountId: "gcash",
        observed: beforeCheck - 200,
        adjust: true,
        note: "",
      }),
    /Explain/
  );
  assert.equal(
    ledger.listOperations().some((o) => o.id === "adjust-bad"),
    false
  );
  ledger.recordBalanceCheck({
    id: "adjust",
    accountId: "gcash",
    observed: beforeCheck - 200,
    adjust: true,
    note: "Unexplained difference, carry forward",
  });
  assert.equal(
    ledger.listAccounts().find((a) => a.id === "gcash").balance_centavos,
    beforeCheck - 200
  );
  ledger.reverseService({
    id: "reverse",
    originalId: "three",
    note: "Wrong load entry",
  });
  ledger.reverseService({
    id: "reverse",
    originalId: "three",
    note: "Wrong load entry",
  });
  assert.equal(
    ledger.listTransactions().find((t) => t.id === "three").reversed,
    1
  );
  assert.equal(ledger.dailySummary().fees, 3000);
  assert.throws(() =>
    ledger.reverseService({
      id: "reverse-again",
      originalId: "three",
      note: "repeat",
    })
  );
  assert.equal(ledger.listTransactions({ kind: "cash_out" }).length, 1);
  assert.equal(ledger.listTransactions({ limit: 1, offset: 1 }).length, 1);
  assert.throws(() => ledger.listTransactions({ from: "not-a-date" }));
  assert.throws(
    () => db.exec("UPDATE financial_transactions SET fee_centavos=0"),
    /immutable/
  );
  assert.throws(
    () => ledger.closeDay({ id: "close-bad", note: "", checks: [] }),
    /every account/
  );
  assert.equal(ledger.listCloses().length, 0);
  const close = {
    id: "close",
    note: "End of day",
    checks: ledger.listAccounts().map((a) => ({
      accountId: a.id,
      observed: a.balance_centavos - 100,
      adjust: false,
      note: "Needs investigation",
    })),
  };
  const checkCountBefore = ledger.listChecks().length;
  assert.throws(
    () =>
      ledger.closeDay({
        ...close,
        id: "close-partial",
        checks: close.checks.map((c, i) => ({
          ...c,
          observed: i === 1 ? -1 : c.observed,
        })),
      }),
    /range/
  );
  assert.equal(ledger.listCloses().length, 0);
  assert.equal(ledger.listChecks().length, checkCountBefore);
  assert.equal(
    ledger.listOperations().some((o) => o.id === "close-partial"),
    false
  );
  ledger.closeDay(close);
  ledger.closeDay(close);
  assert.equal(ledger.listCloses().length, 1);
  assert.equal(
    ledger.listChecks().filter((c) => c.close_id === "close").length,
    2
  );
  assert.throws(
    () => ledger.completeService({ ...input, id: "after-close" }),
    /closed/
  );
  // Replaying an already successful request after closing remains safe.
  ledger.completeService(input);
  db.close();
  console.log("Financial ledger integration checks passed.");
} finally {
  rmSync(out, { recursive: true, force: true });
}
