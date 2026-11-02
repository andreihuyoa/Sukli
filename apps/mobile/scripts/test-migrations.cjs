// Apply the actual Expo SQLite migration manifest to a fresh SQLite database.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");

const root = path.resolve(__dirname, "..");
function loadTs(file) {
  const source = fs.readFileSync(file, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  const localRequire = (specifier) => {
    const resolved = path.resolve(path.dirname(file), specifier);
    return loadTs(resolved.endsWith(".ts") ? resolved : `${resolved}.ts`);
  };
  vm.runInNewContext(
    `(function(require, exports) { ${js}\n})`,
    { exports: {} },
    {
      filename: file,
    }
  )(localRequire, exports);
  return exports;
}

const manifest = loadTs(path.join(root, "lib/db/migrations/index.ts"))
  .migrations.migrations;
const db = new DatabaseSync(":memory:");
const requiredTables = [
  "money_accounts",
  "financial_transactions",
  "money_movements",
  "ledger_operations",
  "balance_checks",
  "day_closes",
  "retail_products",
  "retail_sales",
  "retail_stock_movements",
  "retail_receivables",
  "retail_catalog_categories",
  "retail_catalog_items",
];
const requiredTriggers = [
  "financial_transactions_no_update",
  "financial_transactions_no_delete",
  "money_movements_no_update",
  "money_movements_no_delete",
];

for (const [version, sql] of Object.entries(manifest)) {
  db.exec("BEGIN");
  try {
    for (const statement of sql.split("--> statement-breakpoint")) {
      if (!statement.trim()) continue;
      db.prepare(statement).run();
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw new Error(`${version} migration failed: ${error.message}`, {
      cause: error,
    });
  }
}

const tables = new Set(
  db
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all()
    .map((r) => r.name)
);
const triggers = new Set(
  db
    .prepare("SELECT name FROM sqlite_master WHERE type='trigger'")
    .all()
    .map((r) => r.name)
);
for (const name of requiredTables)
  assert(tables.has(name), `Missing required table: ${name}`);
for (const name of requiredTriggers)
  assert(triggers.has(name), `Missing required trigger: ${name}`);
for (const column of ["catalog_id", "sale_unit", "stock_count_confirmed"])
  assert(
    db
      .prepare("PRAGMA table_info(retail_products)")
      .all()
      .some((r) => r.name === column),
    `Missing retail_products.${column}`
  );
assert(
  db
    .prepare("PRAGMA table_info(retail_sale_lines)")
    .all()
    .some((r) => r.name === "sale_unit"),
  "Missing retail_sale_lines.sale_unit"
);
assert(
  db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='index' AND name='retail_products_catalog_id'"
    )
    .get()
);

db.prepare(
  "INSERT INTO financial_transactions (id,kind,account_id,principal_centavos,fee_centavos,charge_centavos,fee_mode,cash_in_centavos,cash_out_centavos,wallet_delta_centavos,created_at,business_date) VALUES ('tx','cash_in','services-cash',100,0,0,'extra',100,0,-100,1,'2026-11-01')"
).run();
assert.throws(
  () =>
    db
      .prepare(
        "UPDATE financial_transactions SET principal_centavos=200 WHERE id='tx'"
      )
      .run(),
  /immutable/
);
assert.throws(
  () => db.prepare("DELETE FROM financial_transactions WHERE id='tx'").run(),
  /immutable/
);
db.close();

// Upgrade a populated pre-catalog database and preserve known inventory and receivables.
const populated = new DatabaseSync(":memory:");
for (const version of ["m0000", "m0001", "m0002", "m0003"]) {
  populated.exec("BEGIN");
  try {
    for (const statement of manifest[version].split("--> statement-breakpoint"))
      if (statement.trim()) populated.prepare(statement).run();
    populated.exec("COMMIT");
  } catch (error) {
    populated.exec("ROLLBACK");
    throw error;
  }
}
populated
  .prepare(
    "UPDATE retail_products SET track_stock=1,stock_base=37 WHERE id='ice-piece'"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_products(id,name,unit,price_centavos,cost_centavos,stock_base,threshold_base,track_stock,favorite) VALUES('legacy-rice','Rice','gram',6000,4500,10000,0,1,0)"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_customers(id,name) VALUES('legacy-customer','Legacy')"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_events(id,kind,payload,created_at) VALUES('legacy-credit','customer','{}',1)"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_receivables(event_id,customer_id,amount_centavos,reason,created_at) VALUES('legacy-credit','legacy-customer',250,'Opening debt',1)"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_events(id,kind,payload,created_at) VALUES('legacy-sale','sale','{}',2)"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_sales(id,total_centavos,paid_centavos,customer_id,account_id,created_at,business_date) VALUES('legacy-sale',100,100,NULL,'products-cash',2,'2026-11-01')"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_sale_lines(sale_id,product_id,name,unit,quantity_base,price_centavos,cost_centavos,total_centavos,cost_total_centavos) VALUES('legacy-sale','legacy-rice','Rice','gram',1000,6000,4500,60,45)"
  )
  .run();
populated.exec("BEGIN");
try {
  for (const statement of manifest.m0004.split("--> statement-breakpoint"))
    if (statement.trim()) populated.prepare(statement).run();
  populated.exec("COMMIT");
} catch (error) {
  populated.exec("ROLLBACK");
  throw error;
}
assert.equal(
  populated
    .prepare("SELECT stock_base FROM retail_products WHERE id='ice-piece'")
    .get().stock_base,
  37
);
assert.equal(
  populated
    .prepare("SELECT track_stock FROM retail_products WHERE id='ice-piece'")
    .get().track_stock,
  1
);
assert.equal(
  populated
    .prepare(
      "SELECT stock_count_confirmed FROM retail_products WHERE id='ice-piece'"
    )
    .get().stock_count_confirmed,
  1
);
assert.equal(
  populated
    .prepare(
      "SELECT amount_centavos FROM retail_receivables WHERE event_id='legacy-credit'"
    )
    .get().amount_centavos,
  250
);
assert.equal(
  populated
    .prepare("SELECT sale_unit FROM retail_products WHERE id='legacy-rice'")
    .get().sale_unit,
  "kg"
);
assert.equal(
  populated
    .prepare(
      "SELECT sale_unit FROM retail_sale_lines WHERE sale_id='legacy-sale'"
    )
    .get().sale_unit,
  "kg"
);
populated
  .prepare(
    "INSERT INTO retail_catalog_categories(id,name) VALUES('cat','Pantry')"
  )
  .run();
populated
  .prepare(
    "INSERT INTO retail_catalog_items(id,name,brand,category_id,variant,package_size,sale_unit,base_unit,barcode,image_url,source_url) VALUES('item','Rice','Brand','cat','White','1kg','bag','gram',NULL,NULL,NULL)"
  )
  .run();
populated
  .prepare("UPDATE retail_products SET catalog_id='item' WHERE id='ice-piece'")
  .run();
populated
  .prepare(
    "INSERT INTO retail_products(id,name,unit,price_centavos,cost_centavos,stock_base,threshold_base,track_stock,favorite) VALUES('other','Rice','gram',1,NULL,0,0,0,0)"
  )
  .run();
assert.throws(
  () =>
    populated
      .prepare("UPDATE retail_products SET catalog_id='item' WHERE id='other'")
      .run(),
  /UNIQUE/
);
populated.close();
console.log(
  `Applied ${Object.keys(manifest).length} migrations; verified fresh and populated retail upgrades, catalog constraints, ${requiredTables.length} tables and ${requiredTriggers.length} immutability triggers.`
);
