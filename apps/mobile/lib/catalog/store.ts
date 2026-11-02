import type { SqlStore } from "../retail/store";
import { catalogCategories, starterCatalog } from "./starter";
export interface CatalogItem {
  id: string;
  name: string;
  brand: string;
  category_id: string;
  variant: string;
  package_size: string;
  sale_unit: string;
  base_unit: "piece" | "gram";
  barcode: string | null;
  image_url: string | null;
  source_url: string;
  inventory_id: string | null;
}
const SEED = "starter-catalog-2026-11-02-v2";
export class CatalogStore {
  constructor(private sql: SqlStore) {}
  ensureSeed() {
    if (this.sql.getFirstSync("SELECT id FROM retail_drafts WHERE id=?", SEED))
      return;
    this.sql.withTransactionSync(() => {
      for (const c of catalogCategories)
        this.sql.runSync(
          "INSERT INTO retail_catalog_categories(id,name) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
          c.id,
          c.name
        );
      for (const p of starterCatalog)
        this.sql.runSync(
          `INSERT INTO retail_catalog_items(id,name,brand,category_id,variant,package_size,sale_unit,base_unit,barcode,image_url,source_url) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,brand=excluded.brand,category_id=excluded.category_id,variant=excluded.variant,package_size=excluded.package_size,sale_unit=excluded.sale_unit,base_unit=excluded.base_unit,barcode=excluded.barcode,image_url=excluded.image_url,source_url=excluded.source_url`,
          p.id,
          p.name,
          p.brand,
          p.categoryId,
          p.variant,
          p.packageSize,
          p.saleUnit,
          p.baseUnit,
          p.barcode,
          p.imageUrl,
          p.sourceUrl
        );
      this.sql.runSync(
        "INSERT INTO retail_drafts(id,value) VALUES(?,?)",
        SEED,
        "Reference products only; no prices or inventory"
      );
    });
  }
  categories() {
    this.ensureSeed();
    return this.sql.getAllSync<{ id: string; name: string }>(
      "SELECT id,name FROM retail_catalog_categories ORDER BY rowid"
    );
  }
  search(query = "", categoryId = "", limit = 24, offset = 0) {
    this.ensureSeed();
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    )
      throw new Error("Choose a valid catalog page.");
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (categoryId) {
      conditions.push("c.category_id=?");
      params.push(categoryId);
    }
    for (const term of query
      .trim()
      .slice(0, 160)
      .split(/\s+/)
      .filter(Boolean)) {
      conditions.push(
        "replace(replace(c.name || ' ' || c.brand || ' ' || c.variant,'é','e'),'É','e') LIKE ? ESCAPE '\\'"
      );
      params.push(
        "%" +
          term
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[\\%_]/g, "\\$&") +
          "%"
      );
    }
    return this.sql.getAllSync<CatalogItem>(
      `SELECT c.*,(SELECT p.id FROM retail_products p WHERE p.catalog_id=c.id OR (c.id='store-ice' AND p.id='ice-piece') OR (lower(trim(p.name))=lower(trim(c.name)) AND p.unit=c.base_unit) ORDER BY p.id LIMIT 1) inventory_id FROM retail_catalog_items c ${conditions.length ? "WHERE " + conditions.join(" AND ") : ""} ORDER BY c.name,c.id LIMIT ? OFFSET ?`,
      ...params,
      limit,
      offset
    );
  }
}
