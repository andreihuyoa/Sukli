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
  const { retailSchemaSql, retailUpgradeSql } = require(
    path.join(out, "retail/schema.js")
  );
  const { financeSchemaSql } = require(path.join(out, "finance/schema.js"));
  const { businessDate } = require(path.join(out, "finance/calculations.js"));
  let db = new DatabaseSync(path.join(out, "retail.db"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(financeSchemaSql);
  db.exec(retailSchemaSql);
  db.exec(retailUpgradeSql);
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
  assert.throws(
    () =>
      store.checkout({
        id: "ice-before-count",
        lines: [{ productId: "ice-piece", quantity: 1 }],
        paid: 500,
        accountId: "products-cash",
        customerId: null,
        allowNegativeStock: false,
      }),
    /Count the physical Ice stock/
  );
  assert.throws(
    () =>
      store.stock({
        id: "ice-receive-before-count",
        productId: "ice-piece",
        mode: "receive",
        quantity: 10,
        reason: "delivery",
        cost: null,
      }),
    /Count the physical Ice stock/
  );
  store.stock({
    id: "ice-count",
    productId: "ice-piece",
    mode: "count",
    quantity: 12,
    reason: "Initial physical count",
    cost: null,
  });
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
  store.createProduct(product); // Same operation ID and payload is idempotent.
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM retail_products WHERE id='rice'").get()
      .n,
    1
  );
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
  assert.equal(
    store.products().find((p) => p.id === "ice-piece").stock_base,
    9
  );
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
  db.prepare(
    "UPDATE retail_products SET sale_unit='sack' WHERE id='rice'"
  ).run();
  assert.equal(
    db
      .prepare(
        "SELECT sale_unit FROM retail_sale_lines WHERE sale_id='rice-sale'"
      )
      .get().sale_unit,
    "kg"
  );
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
  db.prepare(
    "INSERT INTO retail_catalog_categories(id,name) VALUES('pantry','Pantry')"
  ).run();
  db.prepare(
    "INSERT INTO retail_catalog_items(id,name,brand,category_id,variant,package_size,sale_unit,base_unit,barcode,image_url,source_url) VALUES('catalog-rice','Rice','Brand','pantry','White','1kg','bag','gram',NULL,NULL,NULL)"
  ).run();
  assert.throws(
    () =>
      store.createProduct({
        ...product,
        id: "rice-catalog",
        catalogId: "catalog-rice",
        name: "Rice",
      }),
    /matching inventory item already exists/
  );
  assert.throws(
    () =>
      store.createProduct({
        ...product,
        id: "bad-catalog-unit",
        catalogId: "catalog-rice",
        unit: "piece",
        name: "Rice Bag",
      }),
    /matching base unit/
  );
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) n FROM retail_events WHERE id='bad-catalog-unit'"
      )
      .get().n,
    0
  );
  assert.throws(
    () =>
      store.createProduct({
        ...product,
        id: "missing-catalog",
        catalogId: "missing",
        name: "Missing",
      }),
    /Catalog item not found/
  );
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) n FROM retail_events WHERE id='missing-catalog'"
      )
      .get().n,
    0
  );
  assert.throws(
    () =>
      store.createProduct({
        ...product,
        id: "blank-sale-unit",
        saleUnit: "   ",
      }),
    /sale unit/
  );
  store.createProduct({
    ...product,
    id: "linked-rice",
    name: "Retail Rice",
    catalogId: "catalog-rice",
    saleUnit: "bag",
  });
  assert.throws(
    () =>
      store.createProduct({
        ...product,
        id: "linked-rice-duplicate",
        name: "Other Rice",
        catalogId: "catalog-rice",
      }),
    /UNIQUE/
  );
  store.checkout({
    ...sale,
    id: "credit",
    lines: [{ productId: "snacks", quantity: 1 }],
    paid: 0,
    customerId: "mom",
  });
  assert.equal(store.customers()[0].balance_centavos, 10000);
  const profileBefore = store.customerProfile("mom");
  assert.equal(profileBefore.entries[0].kind, "credit");
  assert.equal(profileBefore.entries[0].lines[0].name, "Snacks");
  assert.equal(profileBefore.entries[0].lines[0].sale_unit, "piece");
  assert.equal(profileBefore.entries[0].balance_centavos, 10000);
  assert.equal(profileBefore.entries[0].total_centavos, 10000);
  assert.equal(profileBefore.entries[0].paid_centavos, 0);
  assert.equal(profileBefore.status, "open");
  const repayment = {
    id: "repay",
    customerId: "mom",
    amount: 6000,
    accountId: "products-cash",
  };
  store.repay(repayment);
  store.repay(repayment);
  assert.equal(store.customers()[0].balance_centavos, 4000);
  const profileAfter = store.customerProfile("mom");
  assert.equal(profileAfter.entries.length, 2);
  assert.equal(profileAfter.entries[1].kind, "repayment");
  assert.equal(profileAfter.entries[1].balance_centavos, 4000);
  assert.equal(profileAfter.remainingBalance, 4000);
  assert.equal(profileAfter.status, "partial");
  assert.equal(profileAfter.entries[1].total_centavos, null);
  assert.equal(profileAfter.entries[1].paid_centavos, null);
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
  store.updateProductPrice("rice-price-change", "rice", 7000);
  assert.equal(
    store.products().find((p) => p.id === "rice").price_centavos,
    7000
  );
  assert.equal(
    db
      .prepare(
        "SELECT price_centavos FROM retail_sale_lines WHERE sale_id='rice-sale'"
      )
      .get().price_centavos,
    6000
  );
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
        paid: 7000,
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

  // Multiple credit purchases and repayments remain one chronological customer ledger.
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(financeSchemaSql);
  db.exec(retailSchemaSql);
  db.exec(retailUpgradeSql);
  db.prepare(
    "INSERT INTO ledger_drafts(id,value) VALUES('products-cash-opening-confirmed','true')"
  ).run();
  const creditStore = new RetailStore(adapter);
  creditStore.stock({
    id: "ice-count",
    productId: "ice-piece",
    mode: "count",
    quantity: 10,
    reason: "Ice physical count",
    cost: null,
  });
  creditStore.createCustomer("credit-customer", "Mara", 0);
  const creditSale = {
    id: "credit-one",
    lines: [{ productId: "ice-piece", quantity: 2 }],
    paid: 200,
    accountId: "products-cash",
    customerId: "credit-customer",
    allowNegativeStock: false,
  };
  creditStore.checkout(creditSale);
  creditStore.checkout({
    ...creditSale,
    id: "credit-two",
    lines: [{ productId: "ice-piece", quantity: 1 }],
    paid: 0,
  });
  creditStore.repay({
    id: "repay-one",
    customerId: "credit-customer",
    amount: 300,
    accountId: "products-cash",
  });
  assert.equal(
    creditStore.customerProfile("credit-customer").status,
    "partial"
  );
  const failedRepayment = new RetailStore({
    ...adapter,
    runSync(sql, ...args) {
      if (sql.startsWith("INSERT INTO money_movements"))
        throw new Error("repayment storage failure");
      return adapter.runSync(sql, ...args);
    },
  });
  assert.throws(
    () =>
      failedRepayment.repay({
        id: "failed-repay",
        customerId: "credit-customer",
        amount: 100,
        accountId: "products-cash",
      }),
    /storage failure/
  );
  assert.equal(
    creditStore.customerProfile("credit-customer").remainingBalance,
    1000
  );
  assert.equal(
    db
      .prepare("SELECT COUNT(*) n FROM retail_events WHERE id='failed-repay'")
      .get().n,
    0
  );
  creditStore.repay({
    id: "repay-two",
    customerId: "credit-customer",
    amount: 1000,
    accountId: "products-cash",
  });
  creditStore.updateProductPrice("ice-price-change", "ice-piece", 700);
  const settled = creditStore.customerProfile("credit-customer");
  assert.equal(settled.status, "settled");
  assert.equal(settled.remainingBalance, 0);
  assert.deepEqual(
    settled.entries.map((e) => e.balance_centavos),
    [800, 1300, 1000, 0]
  );
  assert.equal(settled.entries[0].total_centavos, 1000);
  assert.equal(settled.entries[0].paid_centavos, 200);
  assert.equal(settled.entries[0].lines[0].price_centavos, 500);
  assert.equal(
    creditStore.products().find((p) => p.id === "ice-piece").stock_base,
    7
  );
  assert.equal(creditStore.summary(today).sales_centavos, 1500);
  assert.equal(creditStore.summary(today).repayments_centavos, 1300);
  db.close();
  console.log(
    "Retail integration checks passed: checkout, quantities, utang, repayments, cost snapshots, stock, rollback, retries, closing and persistence."
  );
} finally {
  rmSync(out, { recursive: true, force: true });
}
