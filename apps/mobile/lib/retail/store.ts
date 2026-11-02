import { assertMoney, businessDate } from "../finance/calculations";
export type Unit = "piece" | "gram" | "cup";
export interface SqlStore {
  runSync(sql: string, ...params: (string | number | null)[]): unknown;
  getAllSync<T>(sql: string, ...params: (string | number | null)[]): T[];
  getFirstSync<T>(sql: string, ...params: (string | number | null)[]): T | null;
  withTransactionSync(task: () => void): void;
}
export interface Product {
  id: string;
  name: string;
  unit: Unit;
  price_centavos: number;
  cost_centavos: number | null;
  stock_base: number;
  threshold_base: number;
  track_stock: number;
  favorite: number;
  catalog_id?: string | null;
  sale_unit?: string;
  stock_count_confirmed?: number;
}
export interface Customer {
  id: string;
  name: string;
  balance_centavos: number;
}
export interface ProductInput {
  id: string;
  name: string;
  unit: Unit;
  price: number;
  cost: number | null;
  openingStock: number;
  threshold: number;
  trackStock: boolean;
  favorite: boolean;
  catalogId?: string | null;
  saleUnit?: string;
}
export interface CustomerProfileEntry {
  id: number;
  eventId: string;
  kind: "opening" | "credit" | "repayment";
  amount_centavos: number;
  signed_centavos: number;
  reason: string;
  created_at: number;
  balance_centavos: number;
  total_centavos: number | null;
  paid_centavos: number | null;
  lines: {
    name: string;
    unit: Unit;
    sale_unit: string;
    quantity_base: number;
    price_centavos: number;
    total_centavos: number;
  }[];
}
export interface CustomerProfile {
  customer: Customer;
  openingBalance: number;
  entries: CustomerProfileEntry[];
  remainingBalance: number;
  status: "open" | "partial" | "settled";
}
export interface CheckoutInput {
  id: string;
  lines: { productId: string; quantity: number }[];
  paid: number;
  accountId: string;
  customerId: string | null;
  allowNegativeStock: boolean;
}
export interface Summary {
  sales_centavos: number;
  collected_sales_centavos: number;
  repayments_centavos: number;
  debt_centavos: number;
  estimated_margin_centavos: number;
  known_cost_sales_centavos: number;
  unknown_cost_sales_centavos: number;
}
export function quantityTotal(
  price: number,
  quantity: number,
  unit: Unit
): number {
  assertMoney(price);
  assertQuantity(quantity);
  const denominator = unit === "gram" ? 1000n : 1n;
  const result = Number(
    (BigInt(price) * BigInt(quantity) + denominator / 2n) / denominator
  );
  assertMoney(result);
  return result;
}
export function assertQuantity(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1000000000)
    throw new Error("Quantity must be a whole base-unit amount within range.");
}
export function parseQuantity(value: string, unit: Unit): number {
  if (unit !== "gram") {
    if (!/^\d+$/.test(value.trim()))
      throw new Error("Enter a whole number of pieces or cups.");
    const result = Number(value);
    assertQuantity(result);
    return result;
  }
  if (!/^\d+(\.\d{1,3})?$/.test(value.trim()))
    throw new Error("Enter kilograms with at most three decimal places.");
  const [whole, fraction = ""] = value.trim().split(".");
  const result = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  assertQuantity(result);
  return result;
}
export const displayQuantity = (base: number, unit: Unit) =>
  unit === "gram"
    ? `${base / 1000} kg`
    : `${base} ${unit}${base === 1 ? "" : "s"}`;
export class RetailStore {
  constructor(private sql: SqlStore) {}
  products(): Product[] {
    return this.sql.getAllSync<Product>(
      "SELECT * FROM retail_products ORDER BY favorite DESC,name,id"
    );
  }
  customers(): Customer[] {
    return this.sql.getAllSync<Customer>(
      `SELECT c.*,COALESCE(SUM(r.amount_centavos),0) balance_centavos FROM retail_customers c LEFT JOIN retail_receivables r ON r.customer_id=c.id GROUP BY c.id ORDER BY c.name`
    );
  }
  private event(
    id: string,
    kind: string,
    payload: unknown,
    work: (now: number) => void
  ) {
    if (!id.trim()) throw new Error("Missing operation ID.");
    const serialized = JSON.stringify(payload);
    this.sql.withTransactionSync(() => {
      const prior = this.sql.getFirstSync<{ kind: string; payload: string }>(
        "SELECT kind,payload FROM retail_events WHERE id=?",
        id
      );
      if (prior) {
        if (prior.kind !== kind || prior.payload !== serialized)
          throw new Error(
            "This operation was already recorded with different values."
          );
        return;
      }
      const now = Date.now();
      if (
        ["sale", "repayment"].includes(kind) &&
        this.sql.getFirstSync(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='day_closes'"
        ) &&
        this.sql.getFirstSync(
          "SELECT business_date FROM day_closes WHERE business_date=?",
          businessDate(now)
        )
      )
        throw new Error(
          "This business day is closed. Record on the next open day."
        );
      this.sql.runSync(
        "INSERT INTO retail_events VALUES(?,?,?,?)",
        id,
        kind,
        serialized,
        now
      );
      work(now);
    });
  }
  createProduct(input: ProductInput) {
    if (!input.name.trim() || input.name.trim().length > 80)
      throw new Error("Enter a product name up to 80 characters.");
    if (!["piece", "gram", "cup"].includes(input.unit))
      throw new Error("Choose a unit.");
    assertMoney(input.price);
    if (!input.price) throw new Error("Price must be greater than zero.");
    if (input.cost !== null) assertMoney(input.cost);
    const saleUnit =
      input.saleUnit === undefined
        ? input.unit === "gram"
          ? "kg"
          : input.unit
        : input.saleUnit.trim();
    if (!saleUnit || saleUnit.length > 40)
      throw new Error("Enter a sale unit up to 40 characters.");
    assertQuantity(input.openingStock);
    assertQuantity(input.threshold);
    this.event(input.id, "product", input, (now) => {
      if (input.catalogId) {
        const duplicate = this.sql.getFirstSync<{ id: string }>(
          "SELECT id FROM retail_products WHERE catalog_id IS NULL AND lower(trim(name))=lower(trim(?)) AND unit=? LIMIT 1",
          input.name,
          input.unit
        );
        if (duplicate)
          throw new Error(
            "A matching inventory item already exists. Use that item instead."
          );
      }
      if (input.catalogId) {
        const catalogItem = this.sql.getFirstSync<{ base_unit: string }>(
          "SELECT base_unit FROM retail_catalog_items WHERE id=?",
          input.catalogId
        );
        if (!catalogItem) throw new Error("Catalog item not found.");
        if (catalogItem.base_unit !== input.unit)
          throw new Error("Choose the catalog item's matching base unit.");
      }
      this.sql.runSync(
        "INSERT INTO retail_products(id,name,unit,price_centavos,cost_centavos,stock_base,threshold_base,track_stock,favorite,catalog_id,sale_unit) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        input.id,
        input.name.trim(),
        input.unit,
        input.price,
        input.cost,
        input.trackStock ? input.openingStock : 0,
        input.threshold,
        input.trackStock ? 1 : 0,
        input.favorite ? 1 : 0,
        input.catalogId ?? null,
        saleUnit
      );
      if (input.trackStock && input.openingStock)
        this.sql.runSync(
          "INSERT INTO retail_stock_movements(event_id,product_id,delta_base,reason,created_at) VALUES(?,?,?,?,?)",
          input.id,
          input.id,
          input.openingStock,
          "Opening stock",
          now
        );
    });
  }
  createCustomer(id: string, name: string, opening: number) {
    assertMoney(opening);
    if (!name.trim() || name.trim().length > 80)
      throw new Error("Enter a customer name up to 80 characters.");
    this.event(id, "customer", { name: name.trim(), opening }, (now) => {
      this.sql.runSync(
        "INSERT INTO retail_customers VALUES(?,?)",
        id,
        name.trim()
      );
      if (opening)
        this.sql.runSync(
          "INSERT INTO retail_receivables(event_id,customer_id,amount_centavos,reason,created_at) VALUES(?,?,?,?,?)",
          id,
          id,
          opening,
          "Opening debt",
          now
        );
    });
  }
  updateProductPrice(id: string, productId: string, price: number) {
    assertMoney(price);
    if (!price) throw new Error("Price must be greater than zero.");
    this.event(id, "price", { productId, price }, () => {
      const result = this.sql.getFirstSync<{ id: string }>(
        "SELECT id FROM retail_products WHERE id=?",
        productId
      );
      if (!result) throw new Error("Product not found.");
      this.sql.runSync(
        "UPDATE retail_products SET price_centavos=? WHERE id=?",
        price,
        productId
      );
    });
  }
  stock(input: {
    id: string;
    productId: string;
    mode: "receive" | "count";
    quantity: number;
    reason: string;
    cost: number | null;
  }) {
    assertQuantity(input.quantity);
    if (!["receive", "count"].includes(input.mode))
      throw new Error("Choose a stock action.");
    if (!input.reason.trim()) throw new Error("Explain the stock change.");
    if (input.cost !== null) assertMoney(input.cost);
    this.event(input.id, "stock", input, (now) => {
      const p = this.sql.getFirstSync<Product>(
        "SELECT * FROM retail_products WHERE id=?",
        input.productId
      );
      if (!p) throw new Error("Product not found.");
      if (
        p.id === "ice-piece" &&
        !p.stock_count_confirmed &&
        input.mode === "receive"
      )
        throw new Error("Count the physical Ice stock before receiving more.");
      const delta =
        input.mode === "receive"
          ? input.quantity
          : input.quantity - p.stock_base;
      const next = p.stock_base + delta;
      assertQuantity(next);
      this.sql.runSync(
        "UPDATE retail_products SET track_stock=1,stock_base=?,stock_count_confirmed=CASE WHEN ?='count' THEN 1 ELSE stock_count_confirmed END,cost_centavos=COALESCE(?,cost_centavos) WHERE id=?",
        next,
        input.mode,
        input.cost,
        input.productId
      );
      this.sql.runSync(
        "INSERT INTO retail_stock_movements(event_id,product_id,delta_base,reason,created_at) VALUES(?,?,?,?,?)",
        input.id,
        input.productId,
        delta,
        `${input.mode}: ${input.reason.trim()}`,
        now
      );
    });
  }
  checkout(input: CheckoutInput) {
    assertMoney(input.paid);
    if (!input.lines.length) throw new Error("Add a product to the sale.");
    const ids = new Set<string>();
    for (const l of input.lines) {
      assertQuantity(l.quantity);
      if (!l.quantity || ids.has(l.productId))
        throw new Error(
          "Cart quantities must be positive with one line per product."
        );
      ids.add(l.productId);
    }
    this.event(input.id, "sale", input, (now) => {
      if (
        !this.sql.getFirstSync(
          "SELECT id FROM ledger_drafts WHERE id='products-cash-opening-confirmed'"
        )
      )
        throw new Error(
          "Confirm starting Products Cash before the first sale."
        );
      const lines = input.lines.map((line) => {
        const p = this.sql.getFirstSync<Product>(
          "SELECT * FROM retail_products WHERE id=?",
          line.productId
        );
        if (!p) throw new Error("Product not found.");
        if (p.id === "ice-piece" && !p.stock_count_confirmed)
          throw new Error("Count the physical Ice stock before selling it.");
        if (
          p.track_stock &&
          p.stock_base < line.quantity &&
          !input.allowNegativeStock
        )
          throw new Error(
            `Not enough recorded stock for ${p.name}. Confirm a stock warning if the sale really occurred.`
          );
        return {
          p,
          quantity: line.quantity,
          total: quantityTotal(p.price_centavos, line.quantity, p.unit),
          cost:
            p.cost_centavos === null
              ? null
              : quantityTotal(p.cost_centavos, line.quantity, p.unit),
        };
      });
      const total = lines.reduce((sum, l) => sum + l.total, 0);
      assertMoney(total);
      if (input.paid > total)
        throw new Error(
          "Amount paid cannot exceed the sale total. Enter the amount retained, excluding change."
        );
      const debt = total - input.paid;
      if (debt && !input.customerId)
        throw new Error("Choose a customer for unpaid sales.");
      if (
        input.customerId &&
        !this.sql.getFirstSync(
          "SELECT id FROM retail_customers WHERE id=?",
          input.customerId
        )
      )
        throw new Error("Customer not found.");
      if (
        input.paid &&
        (input.accountId === "services-cash" ||
          !this.sql.getFirstSync(
            "SELECT id FROM money_accounts WHERE id=?",
            input.accountId
          ))
      )
        throw new Error("Choose Products Cash or a digital payment account.");
      this.sql.runSync(
        "INSERT INTO retail_sales VALUES(?,?,?,?,?,?,?)",
        input.id,
        total,
        input.paid,
        input.customerId,
        input.paid ? input.accountId : null,
        now,
        businessDate(now)
      );
      for (const line of lines) {
        this.sql.runSync(
          "INSERT INTO retail_sale_lines(sale_id,product_id,name,unit,sale_unit,quantity_base,price_centavos,cost_centavos,total_centavos,cost_total_centavos) VALUES(?,?,?,?,?,?,?,?,?,?)",
          input.id,
          line.p.id,
          line.p.name,
          line.p.unit,
          line.p.sale_unit || (line.p.unit === "gram" ? "kg" : line.p.unit),
          line.quantity,
          line.p.price_centavos,
          line.p.cost_centavos,
          line.total,
          line.cost
        );
        if (line.p.track_stock) {
          this.sql.runSync(
            "UPDATE retail_products SET stock_base=stock_base-? WHERE id=?",
            line.quantity,
            line.p.id
          );
          this.sql.runSync(
            "INSERT INTO retail_stock_movements(event_id,product_id,delta_base,reason,created_at) VALUES(?,?,?,?,?)",
            input.id,
            line.p.id,
            -line.quantity,
            "Sale",
            now
          );
        }
      }
      if (input.paid)
        this.money(input.id, input.accountId, input.paid, "product_sale", now);
      if (debt)
        this.sql.runSync(
          "INSERT INTO retail_receivables(event_id,customer_id,amount_centavos,reason,created_at) VALUES(?,?,?,?,?)",
          input.id,
          input.customerId,
          debt,
          "Credit sale",
          now
        );
      this.sql.runSync("DELETE FROM retail_drafts WHERE id='sale'");
    });
  }
  repay(input: {
    id: string;
    customerId: string;
    amount: number;
    accountId: string;
  }) {
    assertMoney(input.amount);
    if (!input.amount) throw new Error("Repayment must be greater than zero.");
    this.event(input.id, "repayment", input, (now) => {
      if (
        !this.sql.getFirstSync(
          "SELECT id FROM ledger_drafts WHERE id='products-cash-opening-confirmed'"
        )
      )
        throw new Error("Confirm starting Products Cash before repayments.");
      const customer = this.customers().find((c) => c.id === input.customerId);
      if (!customer) throw new Error("Customer not found.");
      if (input.amount > customer.balance_centavos)
        throw new Error("Repayment exceeds the outstanding debt.");
      if (
        input.accountId === "services-cash" ||
        !this.sql.getFirstSync(
          "SELECT id FROM money_accounts WHERE id=?",
          input.accountId
        )
      )
        throw new Error("Choose the account that received payment.");
      this.money(
        input.id,
        input.accountId,
        input.amount,
        "utang_repayment",
        now
      );
      this.sql.runSync(
        "INSERT INTO retail_receivables(event_id,customer_id,amount_centavos,reason,created_at) VALUES(?,?,?,?,?)",
        input.id,
        input.customerId,
        -input.amount,
        "Repayment",
        now
      );
    });
  }
  saveSaleDraft(value: string) {
    this.sql.runSync(
      "INSERT INTO retail_drafts(id,value) VALUES('sale',?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
      value
    );
  }
  loadSaleDraft(): string | null {
    return (
      this.sql.getFirstSync<{ value: string }>(
        "SELECT value FROM retail_drafts WHERE id='sale'"
      )?.value ?? null
    );
  }
  private money(
    id: string,
    account: string,
    amount: number,
    reason: string,
    now: number
  ) {
    this.sql.runSync(
      "INSERT INTO money_movements(event_id,account_id,amount_centavos,reason,created_at) VALUES(?,?,?,?,?)",
      `retail:${id}`,
      account,
      amount,
      reason,
      now
    );
  }
  summary(day: string): Summary {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
      throw new Error("Choose a business date.");
    const sale = this.sql.getFirstSync<{ sales: number; paid: number }>(
      "SELECT COALESCE(SUM(total_centavos),0) sales,COALESCE(SUM(paid_centavos),0) paid FROM retail_sales WHERE business_date=?",
      day
    )!;
    const costs = this.sql.getFirstSync<{
      known: number;
      unknown: number;
      margin: number;
    }>(
      `SELECT COALESCE(SUM(CASE WHEN l.cost_total_centavos IS NOT NULL THEN l.total_centavos ELSE 0 END),0) known,COALESCE(SUM(CASE WHEN l.cost_total_centavos IS NULL THEN l.total_centavos ELSE 0 END),0) unknown,COALESCE(SUM(CASE WHEN l.cost_total_centavos IS NOT NULL THEN l.total_centavos-l.cost_total_centavos ELSE 0 END),0) margin FROM retail_sale_lines l JOIN retail_sales s ON s.id=l.sale_id WHERE s.business_date=?`,
      day
    )!;
    const repayments = this.sql
      .getAllSync<{ amount_centavos: number; created_at: number }>(
        "SELECT amount_centavos,created_at FROM money_movements WHERE reason='utang_repayment'"
      )
      .filter((m) => businessDate(m.created_at) === day)
      .reduce((s, m) => s + m.amount_centavos, 0);
    const debt = this.customers().reduce((s, c) => s + c.balance_centavos, 0);
    return {
      sales_centavos: sale.sales,
      collected_sales_centavos: sale.paid,
      repayments_centavos: repayments,
      debt_centavos: debt,
      estimated_margin_centavos: costs.margin,
      known_cost_sales_centavos: costs.known,
      unknown_cost_sales_centavos: costs.unknown,
    };
  }
  productReport(day: string) {
    return this.sql.getAllSync<{
      name: string;
      unit: Unit;
      quantity_base: number;
      revenue_centavos: number;
    }>(
      `SELECT l.product_id,l.name,l.unit,SUM(l.quantity_base) quantity_base,SUM(l.total_centavos) revenue_centavos FROM retail_sale_lines l JOIN retail_sales s ON s.id=l.sale_id WHERE s.business_date=? GROUP BY l.product_id,l.name,l.unit ORDER BY revenue_centavos DESC`,
      day
    );
  }
  paymentReport(day: string) {
    return this.sql.getAllSync<{ name: string; paid_centavos: number }>(
      `SELECT COALESCE(a.name,'Unpaid') name,SUM(s.paid_centavos) paid_centavos FROM retail_sales s LEFT JOIN money_accounts a ON a.id=s.account_id WHERE s.business_date=? GROUP BY s.account_id ORDER BY name`,
      day
    );
  }
  saleHistory() {
    return this.sql.getAllSync<{
      id: string;
      total_centavos: number;
      paid_centavos: number;
      created_at: number;
    }>(
      "SELECT id,total_centavos,paid_centavos,created_at FROM retail_sales ORDER BY created_at DESC,id DESC LIMIT 50"
    );
  }
  stockHistory() {
    return this.sql.getAllSync<{
      name: string;
      delta_base: number;
      reason: string;
      created_at: number;
      unit: Unit;
    }>(
      "SELECT p.name,p.unit,m.delta_base,m.reason,m.created_at FROM retail_stock_movements m JOIN retail_products p ON p.id=m.product_id ORDER BY m.id DESC LIMIT 30"
    );
  }
  customerHistory(id: string) {
    return this.sql.getAllSync<{
      amount_centavos: number;
      reason: string;
      created_at: number;
    }>(
      "SELECT amount_centavos,reason,created_at FROM retail_receivables WHERE customer_id=? ORDER BY id DESC LIMIT 30",
      id
    );
  }
  customerProfile(id: string): CustomerProfile | null {
    const customer = this.sql.getFirstSync<Customer>(
      `SELECT c.id,c.name,COALESCE(SUM(r.amount_centavos),0) balance_centavos
       FROM retail_customers c LEFT JOIN retail_receivables r ON r.customer_id=c.id
       WHERE c.id=? GROUP BY c.id`,
      id
    );
    if (!customer) return null;
    const events = this.sql.getAllSync<{
      id: number;
      event_id: string;
      amount_centavos: number;
      reason: string;
      created_at: number;
      total_centavos: number | null;
      paid_centavos: number | null;
    }>(
      `SELECT r.id,r.event_id,r.amount_centavos,r.reason,r.created_at,s.total_centavos,s.paid_centavos
       FROM retail_receivables r LEFT JOIN retail_sales s ON s.id=r.event_id
       WHERE r.customer_id=? ORDER BY r.id`,
      id
    );
    const saleLines = this.sql.getAllSync<{
      sale_id: string;
      name: string;
      unit: Unit;
      sale_unit: string;
      quantity_base: number;
      price_centavos: number;
      total_centavos: number;
    }>(
      `SELECT l.sale_id,l.name,l.unit,l.sale_unit,l.quantity_base,l.price_centavos,l.total_centavos
       FROM retail_sale_lines l
       JOIN retail_sales s ON s.id=l.sale_id
       JOIN retail_receivables r ON r.event_id=s.id AND r.customer_id=? AND r.reason='Credit sale'
       ORDER BY l.id`,
      id
    );
    const linesBySale = new Map<string, CustomerProfileEntry["lines"]>();
    for (const line of saleLines) {
      const { sale_id: saleId, ...snapshot } = line;
      const lines = linesBySale.get(saleId) ?? [];
      lines.push(snapshot);
      linesBySale.set(saleId, lines);
    }
    let balance = 0;
    const entries: CustomerProfileEntry[] = events.map((event) => {
      balance += event.amount_centavos;
      const kind: CustomerProfileEntry["kind"] =
        event.reason === "Opening debt"
          ? "opening"
          : event.reason === "Repayment"
            ? "repayment"
            : "credit";
      return {
        id: event.id,
        eventId: event.event_id,
        kind,
        amount_centavos: Math.abs(event.amount_centavos),
        signed_centavos: event.amount_centavos,
        reason: event.reason,
        created_at: event.created_at,
        balance_centavos: balance,
        total_centavos: event.total_centavos,
        paid_centavos: event.paid_centavos,
        lines: linesBySale.get(event.event_id) ?? [],
      };
    });
    return {
      customer,
      openingBalance:
        entries.find((entry) => entry.kind === "opening")?.amount_centavos ?? 0,
      entries,
      remainingBalance: balance,
      status:
        balance === 0
          ? "settled"
          : entries.some(
                (entry) =>
                  entry.kind === "repayment" || (entry.paid_centavos ?? 0) > 0
              )
            ? "partial"
            : "open",
    };
  }
}
