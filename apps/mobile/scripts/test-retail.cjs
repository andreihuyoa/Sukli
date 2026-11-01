const { DatabaseSync } = require("node:sqlite");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const root = path.resolve(__dirname, "../../..");
const out = mkdtempSync(path.join(tmpdir(), "sukli-retail-"));
try {
  execFileSync(process.execPath, [
    require.resolve("typescript/bin/tsc"),
    "--ignoreConfig",
    "--target",
    "es2022",
    "--module",
    "commonjs",
    "--skipLibCheck",
    "--rootDir",
    path.join(root, "apps/mobile/lib"),
    "--outDir",
    out,
    ...[
      "retail/schema",
      "retail/store",
      "finance/schema",
      "finance/calculations",
    ].map((f) => path.join(root, `apps/mobile/lib/${f}.ts`)),
  ]);
  const { RetailStore, parseQuantity } = require(
    path.join(out, "retail/store.js")
  );
  const { retailSchemaSql } = require(path.join(out, "retail/schema.js"));
  const { financeSchemaSql } = require(path.join(out, "finance/schema.js"));
  const { businessDate } = require(path.join(out, "finance/calculations.js"));
  let db = new DatabaseSync(path.join(out, "retail.db"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(financeSchemaSql);
  db.exec(retailSchemaSql);
  const adapter = {
    runSync(sql, ...args) {
      return db.prepare(sql).run(...args);
    },
    getAllSync(sql, ...args) {
      return db.prepare(sql).all(...args);
    },
    getFirstSync(sql, ...args) {
      return db.prepare(sql).get(...args) || null;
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
  const store = new RetailStore(adapter);
  assert.throws(
    () =>
      store.checkout({
        id: "before-cash-opening",
        lines: [{ productId: "ice-piece", quantity: 1 }],
        paid: 500,
        accountId: "products-cash",
        customerId: null,
      }),
    /starting Products Cash/
  );
  db.prepare(
    "INSERT INTO ledger_drafts(id,value) VALUES('products-cash-opening-confirmed','true')"
  ).run();
  const product = {
    id: "rice",
    name: "Rice",
    unit: "gram",
    price: 6000,
    cost: 4500,
    openingStock: 50000,
    threshold: 5000,
    trackStock: true,
    favorite: true,
  };
  store.createProduct(product);
  assert.equal(parseQuantity("0.5", "gram"), 500);
  assert.throws(() => parseQuantity("0.0005", "gram"));
  assert.throws(() => parseQuantity("1.2", "piece"));
  const sale = {
    id: "ice-sale",
    lines: [{ productId: "ice-piece", quantity: 3 }],
    paid: 1500,
    accountId: "products-cash",
    customerId: null,
    allowNegativeStock: false,
  };
  store.saveSaleDraft('{"cart":"pending"}');
  store.checkout(sale);
  assert.equal(store.loadSaleDraft(), null);
  store.checkout(sale);
  assert.equal(store.saleHistory().length, 1);
  assert.throws(() => store.checkout({ ...sale, paid: 1000 }), /different/);
  store.checkout({
    ...sale,
    id: "rice-sale",
    lines: [{ productId: "rice", quantity: 500 }],
    paid: 3000,
  });
  assert.equal(store.products().find((p) => p.id === "rice").stock_base, 49500);
  store.createCustomer("mom", "Neighbor", 0);
  store.createProduct({
    ...product,
    id: "snacks",
    name: "Snacks",
    unit: "piece",
    price: 10000,
    cost: null,
    openingStock: 10,
  });
  store.checkout({
    ...sale,
    id: "credit",
    lines: [{ productId: "snacks", quantity: 1 }],
    paid: 0,
    customerId: "mom",
  });
  assert.equal(store.customers()[0].balance_centavos, 10000);
  const repayment = {
    id: "repay",
    customerId: "mom",
    amount: 6000,
    accountId: "products-cash",
  };
  store.repay(repayment);
  store.repay(repayment);
  assert.equal(store.customers()[0].balance_centavos, 4000);
  assert.throws(
    () => store.repay({ ...repayment, id: "too-much", amount: 5000 }),
    /exceeds/
  );
  const today = businessDate(Date.now());
  let summary = store.summary(today);
  assert.equal(summary.sales_centavos, 14500);
  assert.equal(summary.repayments_centavos, 6000);
  assert.equal(summary.collected_sales_centavos, 4500);
  assert.equal(summary.estimated_margin_centavos, 750);
  assert.equal(summary.unknown_cost_sales_centavos, 11500);
  assert.equal(summary.debt_centavos, 4000);
  const cash = db
    .prepare(
      "SELECT SUM(amount_centavos) total FROM money_movements WHERE account_id='products-cash'"
    )
    .get().total;
  assert.equal(cash, 10500);
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) n FROM money_movements WHERE account_id='services-cash'"
      )
      .get().n,
    0
  );
  store.stock({
    id: "delivery",
    productId: "rice",
    mode: "receive",
    quantity: 1000,
    reason: "Delivery",
    cost: 4700,
  });
  assert.equal(store.products().find((p) => p.id === "rice").stock_base, 50500);
  assert.equal(store.summary(today).estimated_margin_centavos, 750);
  store.stock({
    id: "count",
    productId: "rice",
    mode: "count",
    quantity: 49000,
    reason: "Actual count",
    cost: null,
  });
  assert.equal(store.products().find((p) => p.id === "rice").stock_base, 49000);
  assert.throws(() =>
    store.stock({
      id: "bad-count",
      productId: "rice",
      mode: "count",
      quantity: 1,
      reason: "",
      cost: null,
    })
  );
  store.createCustomer("old", "Existing customer", 50000);
  assert.equal(store.summary(today).sales_centavos, 14500);
  assert.equal(
    store.customers().find((c) => c.id === "old").balance_centavos,
    50000
  );
  store.saveSaleDraft("pending failed sale");
  const failing = new RetailStore({
    ...adapter,
    runSync(sql, ...args) {
      if (sql.startsWith("INSERT INTO money_movements"))
        throw new Error("storage failure");
      return adapter.runSync(sql, ...args);
    },
  });
  assert.throws(
    () =>
      failing.checkout({
        ...sale,
        id: "failed",
        lines: [{ productId: "rice", quantity: 1000 }],
        paid: 6000,
      }),
    /storage failure/
  );
  assert.equal(store.products().find((p) => p.id === "rice").stock_base, 49000);
  assert.equal(store.saleHistory().length, 3);
  assert.equal(store.loadSaleDraft(), "pending failed sale");
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM retail_events WHERE id='failed'").get()
      .n,
    0
  );
  assert.throws(
    () =>
      store.checkout({
        ...sale,
        id: "insufficient",
        lines: [{ productId: "snacks", quantity: 100 }],
        paid: 1000000,
      }),
    /Not enough/
  );
  db.exec("CREATE TABLE day_closes(business_date TEXT PRIMARY KEY)");
  db.prepare("INSERT INTO day_closes VALUES(?)").run(today);
  assert.throws(() => store.checkout({ ...sale, id: "closed" }), /closed/);
  assert.throws(
    () => store.repay({ ...repayment, id: "closed-repay", amount: 1000 }),
    /closed/
  );
  store.checkout(sale);
  db.close();
  db = new DatabaseSync(path.join(out, "retail.db"));
  assert.equal(
    store.customers().find((c) => c.id === "mom").balance_centavos,
    4000
  );
  assert.equal(store.saleHistory().length, 3);
  assert.equal(store.loadSaleDraft(), "pending failed sale");
  db.close();
  console.log(
    "Retail integration checks passed: checkout, quantities, utang, repayments, cost snapshots, stock, rollback, retries, closing and persistence."
  );
} finally {
  rmSync(out, { recursive: true, force: true });
}
