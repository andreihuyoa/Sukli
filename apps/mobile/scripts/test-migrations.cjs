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
console.log(
  `Applied ${Object.keys(manifest).length} migrations; verified ${requiredTables.length} tables and ${requiredTriggers.length} immutability triggers.`
);
