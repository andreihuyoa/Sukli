const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const path = require("node:path");
const out = mkdtempSync(
  path.join(require("node:os").tmpdir(), "sukli-catalog-")
);
const root = path.resolve(__dirname, "../lib");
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
    root,
    "--outDir",
    out,
    ...[
      "catalog/store",
      "catalog/starter",
      "retail/store",
      "retail/schema",
      "finance/schema",
      "finance/calculations",
    ].map((p) => path.join(root, p + ".ts")),
  ]);
  const { CatalogStore } = require(path.join(out, "catalog/store.js"));
  const { starterCatalog, catalogCategories } = require(
    path.join(out, "catalog/starter.js")
  );
  const { RetailStore } = require(path.join(out, "retail/store.js"));
  const { retailSchemaSql, retailUpgradeSql } = require(
    path.join(out, "retail/schema.js")
  );
  const { financeSchemaSql } = require(path.join(out, "finance/schema.js"));
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(financeSchemaSql);
  db.exec(retailSchemaSql);
  db.exec(retailUpgradeSql);
  const adapter = {
    runSync: (q, ...p) => db.prepare(q).run(...p),
    getAllSync: (q, ...p) => db.prepare(q).all(...p),
    getFirstSync: (q, ...p) => db.prepare(q).get(...p) || null,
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
  const catalog = new CatalogStore(adapter);
  const retail = new RetailStore(adapter);
  assert(starterCatalog.length >= 50);
  assert.equal(
    new Set(starterCatalog.map((p) => p.id)).size,
    starterCatalog.length
  );
  assert.equal(
    new Set(
      starterCatalog.map((p) =>
        [p.brand, p.variant, p.packageSize, p.name].join("|").toLowerCase()
      )
    ).size,
    starterCatalog.length
  );
  for (const c of catalogCategories)
    assert(
      starterCatalog.some((p) => p.categoryId === c.id),
      `Empty category ${c.id}`
    );
  for (const p of starterCatalog) {
    assert(p.sourceUrl);
    assert(!("price" in p));
    assert(!("stock" in p));
    assert.equal(p.barcode, null);
    assert.equal(p.imageUrl, null);
  }
  catalog.ensureSeed();
  catalog.ensureSeed();
  assert.equal(catalog.search("", "", 100).length, starterCatalog.length);
  assert.equal(retail.products().length, 1);
  assert.equal(
    catalog.search("Ice").find((p) => p.id === "store-ice").inventory_id,
    "ice-piece"
  );
  const first = catalog.search("", "", 24, 0),
    second = catalog.search("", "", 24, 24);
  assert.equal(
    new Set([...first, ...second].map((p) => p.id)).size,
    first.length + second.length
  );
  assert(catalog.search("nescafe").length > 0);
  assert(catalog.search("nestle").length > 0);
  const candidate = catalog.search("Lucky Me", "instant-noodles")[0];
  assert(candidate);
  assert.equal(candidate.inventory_id, null);
  const input = {
    id: "my-noodles",
    name: candidate.name,
    unit: candidate.base_unit,
    price: 1600,
    cost: null,
    openingStock: 8,
    threshold: 2,
    trackStock: true,
    favorite: false,
    catalogId: candidate.id,
    saleUnit: candidate.sale_unit,
  };
  retail.createProduct(input);
  retail.createProduct(input);
  assert.equal(catalog.search(candidate.name)[0].inventory_id, input.id);
  assert.equal(retail.products().find((p) => p.id === input.id).stock_base, 8);
  assert.throws(() => retail.createProduct({ ...input, id: "duplicate" }));
  assert.equal(retail.products().length, 2);
  assert.equal(
    db
      .prepare("SELECT COUNT(*) n FROM retail_events WHERE id='duplicate'")
      .get().n,
    0
  );
  assert.equal(catalog.search("%").length, 0);
  assert.equal(catalog.search("_").length, 0);
  assert.throws(() => catalog.search("", "", 101));
  db.prepare(
    "DELETE FROM retail_drafts WHERE id LIKE 'starter-catalog-%'"
  ).run();
  const failing = new CatalogStore({
    ...adapter,
    runSync(q, ...p) {
      if (q.startsWith("INSERT INTO retail_catalog_items"))
        throw new Error("disk failed");
      return adapter.runSync(q, ...p);
    },
  });
  assert.throws(() => failing.ensureSeed(), /disk failed/);
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) n FROM retail_drafts WHERE id LIKE 'starter-catalog-%'"
      )
      .get().n,
    0
  );
  catalog.ensureSeed();
  db.close();
  console.log(
    `Catalog checks passed: ${starterCatalog.length} researched reference items, ${catalogCategories.length} categories, seed atomicity, search, pagination and duplicate activation.`
  );
} finally {
  rmSync(out, { recursive: true, force: true });
}
