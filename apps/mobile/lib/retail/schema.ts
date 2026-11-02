// Independent integer-money retail records; legacy prototype tables are retained.
export const retailSchemaSql = `
CREATE TABLE IF NOT EXISTS retail_products (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL CHECK(unit IN ('piece','gram','cup')),
 price_centavos INTEGER NOT NULL CHECK(price_centavos >= 0), cost_centavos INTEGER CHECK(cost_centavos >= 0),
 stock_base INTEGER NOT NULL DEFAULT 0, threshold_base INTEGER NOT NULL DEFAULT 0 CHECK(threshold_base >= 0),
 track_stock INTEGER NOT NULL CHECK(track_stock IN (0,1)), favorite INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS retail_drafts (id TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS retail_events (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS retail_stock_movements (
 id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES retail_events(id), product_id TEXT NOT NULL REFERENCES retail_products(id),
 delta_base INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS retail_customers (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL COLLATE NOCASE UNIQUE);
CREATE TABLE IF NOT EXISTS retail_sales (
 id TEXT PRIMARY KEY NOT NULL REFERENCES retail_events(id), total_centavos INTEGER NOT NULL, paid_centavos INTEGER NOT NULL,
 customer_id TEXT REFERENCES retail_customers(id), account_id TEXT REFERENCES money_accounts(id), created_at INTEGER NOT NULL, business_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS retail_sales_date ON retail_sales(business_date);
CREATE TABLE IF NOT EXISTS retail_sale_lines (
 id INTEGER PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES retail_sales(id), product_id TEXT NOT NULL REFERENCES retail_products(id),
 name TEXT NOT NULL, unit TEXT NOT NULL, quantity_base INTEGER NOT NULL CHECK(quantity_base>0), price_centavos INTEGER NOT NULL,
 cost_centavos INTEGER, total_centavos INTEGER NOT NULL, cost_total_centavos INTEGER
);
CREATE TABLE IF NOT EXISTS retail_receivables (
 id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES retail_events(id), customer_id TEXT NOT NULL REFERENCES retail_customers(id),
 amount_centavos INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS retail_receivables_customer ON retail_receivables(customer_id);
INSERT OR IGNORE INTO money_accounts(id,name,opening_centavos,created_at) VALUES('products-cash','Products Cash',0,1);
INSERT OR IGNORE INTO retail_products(id,name,unit,price_centavos,cost_centavos,stock_base,threshold_base,track_stock,favorite)
 VALUES('ice-piece','Ice','piece',500,NULL,0,0,0,1);
`;

// Applied after the original retail migration so existing stores retain their
// inventory and receivables. New installs run the same upgrade after m0003.
export const retailUpgradeSql = `
CREATE TABLE IF NOT EXISTS retail_catalog_categories (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS retail_catalog_items (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL,
 category_id TEXT NOT NULL REFERENCES retail_catalog_categories(id),
 variant TEXT NOT NULL, package_size TEXT NOT NULL, sale_unit TEXT NOT NULL,
 base_unit TEXT NOT NULL CHECK(base_unit IN ('piece','gram')),
 barcode TEXT, image_url TEXT, source_url TEXT
);
ALTER TABLE retail_products ADD COLUMN catalog_id TEXT REFERENCES retail_catalog_items(id);
ALTER TABLE retail_products ADD COLUMN sale_unit TEXT NOT NULL DEFAULT 'piece';
ALTER TABLE retail_products ADD COLUMN stock_count_confirmed INTEGER NOT NULL DEFAULT 1 CHECK(stock_count_confirmed IN (0,1));
ALTER TABLE retail_sale_lines ADD COLUMN sale_unit TEXT NOT NULL DEFAULT 'piece';
CREATE UNIQUE INDEX IF NOT EXISTS retail_products_catalog_id ON retail_products(catalog_id);
UPDATE retail_products SET sale_unit=CASE unit WHEN 'gram' THEN 'kg' WHEN 'cup' THEN 'cup' ELSE 'piece' END;
UPDATE retail_sale_lines SET sale_unit=CASE unit WHEN 'gram' THEN 'kg' WHEN 'cup' THEN 'cup' ELSE 'piece' END;
UPDATE retail_products SET stock_count_confirmed=CASE WHEN track_stock=1 THEN 1 ELSE 0 END;
UPDATE retail_products SET track_stock=1 WHERE id='ice-piece';
`;
