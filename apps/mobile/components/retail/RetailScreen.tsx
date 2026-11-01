import { createLocalId } from "@/lib/db/id";
import {
  businessDate,
  formatMoney,
  parseMoney,
} from "@/lib/finance/calculations";
import {
  hasProductsCashOpeningBalance,
  listAccounts,
  setProductsCashOpeningBalance,
} from "@/lib/finance/repository";
import { retailStore } from "@/lib/retail/repository";
import {
  displayQuantity,
  parseQuantity,
  quantityTotal,
  type Unit,
} from "@/lib/retail/store";
import { useState, useRef, useEffect } from "react";
import {
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
const money = (v: number) => formatMoney(v);
function Field({
  label,
  value,
  onChangeText,
  decimal = false,
}: {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  decimal?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={decimal ? "decimal-pad" : "default"}
        style={s.input}
      />
    </View>
  );
}
function Button({
  label,
  onPress,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.button, selected && s.selected]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Check({
  label,
  value,
  onPress,
}: {
  label: string;
  value: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={onPress}
      style={s.check}
    >
      <Text style={s.body}>
        {value ? "☑" : "☐"} {label}
      </Text>
    </Pressable>
  );
}
function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={[s.body, s.flex]}>{label}</Text>
      <Text style={s.amount}>{value}</Text>
    </View>
  );
}
function snapshot() {
  const store = retailStore();
  return {
    day: businessDate(Date.now()),
    products: store.products(),
    customers: store.customers(),
    accounts: listAccounts(),
    productsCashOpeningConfirmed: hasProductsCashOpeningBalance(),
    summary: store.summary(businessDate(Date.now())),
    sales: store.saleHistory(),
    stocks: store.stockHistory(),
    byProduct: store.productReport(businessDate(Date.now())),
    byPayment: store.paymentReport(businessDate(Date.now())),
  };
}

function initialCart() {
  const fallback = {
    id: createLocalId(),
    cart: {} as Record<string, string>,
    paid: "",
    account: "products-cash",
    customer: "",
    error: "",
  };
  try {
    const raw = retailStore().loadSaleDraft();
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    if (
      !saved ||
      typeof saved.id !== "string" ||
      !saved.id ||
      !saved.cart ||
      typeof saved.cart !== "object" ||
      Array.isArray(saved.cart) ||
      !Object.values(saved.cart).every((v) => typeof v === "string") ||
      !["paid", "account", "customer"].every(
        (key) => typeof saved[key] === "string"
      )
    )
      throw new Error("Invalid cart");
    return { ...fallback, ...saved, error: "" } as typeof fallback;
  } catch {
    return {
      ...fallback,
      error:
        "The saved cart could not be restored. Completed sales are unchanged.",
    };
  }
}
export default function RetailScreen() {
  const inset = useSafeAreaInsets();
  const [data, setData] = useState(snapshot);
  const [tab, setTab] = useState("Sell");
  const [savedCart] = useState(initialCart);
  const [error, setError] = useState(savedCart.error);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, string>>(savedCart.cart);
  const [saleId, setSaleId] = useState(savedCart.id);
  const [paid, setPaid] = useState(savedCart.paid);
  const [account, setAccount] = useState(savedCart.account);
  const [customer, setCustomer] = useState(savedCart.customer);
  const [stockOverride, setStockOverride] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<Unit>("piece");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [opening, setOpening] = useState("0");
  const [productsCashOpening, setProductsCashOpening] = useState("");
  const [threshold, setThreshold] = useState("0");
  const [tracking, setTracking] = useState(true);
  const [favorite, setFavorite] = useState(false);
  const productId = useRef(createLocalId());
  const [stockProduct, setStockProduct] = useState("");
  const [stockMode, setStockMode] = useState<"receive" | "count">("receive");
  const [stockQty, setStockQty] = useState("");
  const [stockReason, setStockReason] = useState("");
  const [stockCost, setStockCost] = useState("");
  const stockId = useRef(createLocalId());
  const [customerName, setCustomerName] = useState("");
  const [openingDebt, setOpeningDebt] = useState("0");
  const customerId = useRef(createLocalId());
  const [repayment, setRepayment] = useState("");
  const repayId = useRef(createLocalId());
  const [debtHistory, setDebtHistory] = useState<
    ReturnType<ReturnType<typeof retailStore>["customerHistory"]>
  >([]);
  function refresh() {
    setData(snapshot());
  }
  useEffect(() => {
    try {
      retailStore().saveSaleDraft(
        JSON.stringify({ id: saleId, cart, paid, account, customer })
      );
    } catch {
      Alert.alert(
        "Cart draft not saved",
        "Your completed records are unchanged. Keep this sale on paper if you need to leave the app."
      );
    }
  }, [saleId, cart, paid, account, customer]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        try {
          setData(snapshot());
        } catch {
          setError(
            "Could not refresh products. Return to this screen to try again."
          );
        }
      }
    });
    return () => sub.remove();
  }, []);
  function run(action: () => void, after: () => void) {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setNotice("");
    let committed = false;
    try {
      action();
      committed = true;
      after();
      refresh();
      setNotice("Saved on this device.");
    } catch (e) {
      setError(
        `${committed ? "Saved, but refresh failed. Do not repeat the entry. " : ""}${e instanceof Error ? e.message : "Could not save."}`
      );
    } finally {
      busy.current = false;
    }
  }
  function editCart(id: string, value: string) {
    setCart((old) => ({ ...old, [id]: value }));
    setSaleId(createLocalId());
    setPaymentConfirmed(false);
    setStockOverride(false);
  }
  const lines = Object.entries(cart)
    .map(([id, raw]) => ({
      product: data.products.find((p) => p.id === id)!,
      raw,
    }))
    .filter((l) => l.product);
  let total = 0;
  let cartValid = true;
  for (const l of lines) {
    try {
      const q = parseQuantity(l.raw, l.product.unit);
      if (!q) cartValid = false;
      total += quantityTotal(l.product.price_centavos, q, l.product.unit);
    } catch {
      cartValid = false;
    }
  }
  const stockSelection = data.products.find((p) => p.id === stockProduct);
  const borrower = data.customers.find((c) => c.id === customer);
  const paymentAccounts = data.accounts.filter((a) => a.id !== "services-cash");
  function complete() {
    run(
      () => {
        if (!lines.length || !cartValid)
          throw new Error("Enter valid quantities in your cart.");
        const amountPaid = paid.trim() ? parseMoney(paid) : total;
        if (amountPaid && !paymentConfirmed)
          throw new Error("Confirm that payment has actually been received.");
        retailStore().checkout({
          id: saleId,
          lines: lines.map((l) => ({
            productId: l.product.id,
            quantity: parseQuantity(l.raw, l.product.unit),
          })),
          paid: amountPaid,
          accountId: account,
          customerId: customer || null,
          allowNegativeStock: stockOverride,
        });
      },
      () => {
        setCart({});
        setPaid("");
        setCustomer("");
        setPaymentConfirmed(false);
        setStockOverride(false);
        setSaleId(createLocalId());
      }
    );
  }
  function pickCustomer(id: string) {
    setCustomer(id);
    try {
      setDebtHistory(retailStore().customerHistory(id));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not open customer history."
      );
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={s.screen}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: inset.top + 16,
        paddingBottom: inset.bottom + 120,
      }}
    >
      <View style={s.content}>
        <Text style={s.brand}>Sukli · Products</Text>
        <Text style={s.title}>Sales, stock and utang</Text>
        <Text style={s.secondary}>
          Local pilot. Validate prices, units and stock with the store before
          live use.
        </Text>
        {!data.productsCashOpeningConfirmed ? (
          <View style={s.field}>
            <Text style={s.label}>
              Count Products Cash before the first sale
            </Text>
            <Field
              label="Starting Products Cash (₱)"
              value={productsCashOpening}
              onChangeText={setProductsCashOpening}
              decimal
            />
            <Button
              label="Confirm starting cash"
              onPress={() =>
                run(
                  () =>
                    setProductsCashOpeningBalance(
                      parseMoney(productsCashOpening)
                    ),
                  () => setProductsCashOpening("")
                )
              }
            />
          </View>
        ) : null}
        <View style={s.wrap}>
          {["Sell", "Stock", "Utang", "Today"].map((t) => (
            <Button
              key={t}
              label={t}
              selected={tab === t}
              onPress={() => {
                setTab(t);
                setError("");
                setNotice("");
              }}
            />
          ))}
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={s.notice}>
            {notice}
          </Text>
        ) : null}
        {tab === "Sell" ? (
          <>
            <Field
              label="Search products"
              value={query}
              onChangeText={setQuery}
            />
            <View style={s.wrap}>
              {data.products
                .filter((p) =>
                  p.name.toLowerCase().includes(query.toLowerCase())
                )
                .map((p) => (
                  <Button
                    key={p.id}
                    label={`${p.favorite ? "★ " : ""}${p.name} · ${money(p.price_centavos)}${p.unit === "gram" ? "/kg" : `/${p.unit}`}`}
                    onPress={() => {
                      let current = 0;
                      try {
                        current = parseQuantity(cart[p.id] || "0", p.unit);
                      } catch {}
                      const next = current + (p.unit === "gram" ? 1000 : 1);
                      editCart(
                        p.id,
                        String(p.unit === "gram" ? next / 1000 : next)
                      );
                    }}
                  />
                ))}
            </View>
            <View style={s.panel}>
              <Text style={s.heading}>Current sale</Text>
              {!lines.length ? (
                <Text style={s.secondary}>Choose products to begin.</Text>
              ) : (
                lines.map(({ product: p, raw }) => (
                  <View key={p.id} style={s.line}>
                    <Text style={s.label}>
                      {p.name} · {money(p.price_centavos)} per{" "}
                      {p.unit === "gram" ? "kg" : p.unit}
                    </Text>
                    <Field
                      label={`Quantity (${p.unit === "gram" ? "kg" : p.unit})`}
                      value={raw}
                      onChangeText={(v) => editCart(p.id, v)}
                      decimal
                    />
                    <Button
                      label={`Remove ${p.name}`}
                      onPress={() => {
                        setCart((old) => {
                          const next = { ...old };
                          delete next[p.id];
                          return next;
                        });
                        setSaleId(createLocalId());
                        setPaymentConfirmed(false);
                      }}
                    />
                  </View>
                ))
              )}
              <Row
                label="Sale total"
                value={cartValid ? money(total) : "Check quantities"}
              />
              <Field
                label="Amount paid now, excluding change (blank = full total; 0 = utang)"
                value={paid}
                onChangeText={(v) => {
                  setPaid(v);
                  setSaleId(createLocalId());
                  setPaymentConfirmed(false);
                }}
                decimal
              />
              <Text style={s.label}>Payment goes to</Text>
              <View style={s.wrap}>
                {paymentAccounts.map((a) => (
                  <Button
                    key={a.id}
                    selected={a.id === account}
                    label={a.name}
                    onPress={() => {
                      setAccount(a.id);
                      setSaleId(createLocalId());
                      setPaymentConfirmed(false);
                    }}
                  />
                ))}
              </View>
              <Text style={s.label}>Customer for unpaid amount</Text>
              <View style={s.wrap}>
                <Button
                  label="None / paid sale"
                  selected={!customer}
                  onPress={() => {
                    setCustomer("");
                    setSaleId(createLocalId());
                  }}
                />
                {data.customers.map((c) => (
                  <Button
                    key={c.id}
                    label={c.name}
                    selected={customer === c.id}
                    onPress={() => {
                      setCustomer(c.id);
                      setSaleId(createLocalId());
                    }}
                  />
                ))}
              </View>
              <Check
                label="Payment shown above has been received (skip for fully unpaid sale)."
                value={paymentConfirmed}
                onPress={() => setPaymentConfirmed(!paymentConfirmed)}
              />
              <Check
                label="The sale really occurred; record it even if stock is below zero."
                value={stockOverride}
                onPress={() => {
                  setStockOverride(!stockOverride);
                  setSaleId(createLocalId());
                }}
              />
              <Button label="Complete recorded sale" onPress={complete} />
            </View>
          </>
        ) : null}
        {tab === "Stock" ? (
          <>
            <Button
              label={showCreate ? "Close product setup" : "Add product"}
              onPress={() => setShowCreate(!showCreate)}
            />
            {showCreate ? (
              <View style={s.panel}>
                <Text style={s.heading}>New product</Text>
                <Field
                  label="Product name"
                  value={name}
                  onChangeText={setName}
                />
                <View style={s.wrap}>
                  {(["piece", "gram", "cup"] as const).map((u) => (
                    <Button
                      key={u}
                      label={u === "gram" ? "Kilograms (stored as grams)" : u}
                      selected={unit === u}
                      onPress={() => setUnit(u)}
                    />
                  ))}
                </View>
                <Text style={s.secondary}>
                  Cup means one consistent store-defined cup. No automatic pack
                  or cup-to-weight conversion.
                </Text>
                <Field
                  label={`Selling price per ${unit === "gram" ? "kg" : unit} (₱)`}
                  value={price}
                  onChangeText={setPrice}
                  decimal
                />
                <Field
                  label="Cost per selling unit (₱; blank = unknown)"
                  value={cost}
                  onChangeText={setCost}
                  decimal
                />
                <Check
                  label="Track stock"
                  value={tracking}
                  onPress={() => setTracking(!tracking)}
                />
                {tracking ? (
                  <>
                    <Field
                      label={`Opening stock (${unit === "gram" ? "kg" : unit})`}
                      value={opening}
                      onChangeText={setOpening}
                      decimal
                    />
                    <Field
                      label={`Low stock threshold (${unit === "gram" ? "kg" : unit})`}
                      value={threshold}
                      onChangeText={setThreshold}
                      decimal
                    />
                  </>
                ) : null}
                <Check
                  label="Favorite"
                  value={favorite}
                  onPress={() => setFavorite(!favorite)}
                />
                <Button
                  label="Save product"
                  onPress={() =>
                    run(
                      () =>
                        retailStore().createProduct({
                          id: productId.current,
                          name,
                          unit,
                          price: parseMoney(price),
                          cost: cost.trim() ? parseMoney(cost) : null,
                          openingStock: parseQuantity(opening, unit),
                          threshold: parseQuantity(threshold, unit),
                          trackStock: tracking,
                          favorite,
                        }),
                      () => {
                        setName("");
                        setPrice("");
                        setCost("");
                        setOpening("0");
                        setThreshold("0");
                        setShowCreate(false);
                        productId.current = createLocalId();
                      }
                    )
                  }
                />
              </View>
            ) : null}
            <View style={s.panel}>
              <Text style={s.heading}>Current stock</Text>
              <Text style={s.secondary}>
                Stock receipts and counts change inventory only. Record any
                supplier cash payment separately in the money ledger.
              </Text>
              {data.products.map((p) => (
                <View key={p.id} style={s.line}>
                  <Row
                    label={p.name}
                    value={
                      p.track_stock
                        ? displayQuantity(p.stock_base, p.unit)
                        : "Not tracked"
                    }
                  />
                  {p.track_stock && p.stock_base <= p.threshold_base ? (
                    <Text style={s.error}>
                      Low stock · threshold{" "}
                      {displayQuantity(p.threshold_base, p.unit)}
                    </Text>
                  ) : null}
                  <Button
                    label={`Adjust ${p.name}`}
                    selected={stockProduct === p.id}
                    onPress={() => {
                      setStockProduct(p.id);
                      setStockQty("");
                      setStockReason("");
                      stockId.current = createLocalId();
                    }}
                  />
                </View>
              ))}
            </View>
            {stockSelection ? (
              <View style={s.panel}>
                <Text style={s.heading}>{stockSelection.name}</Text>
                <View style={s.wrap}>
                  <Button
                    label="Receive stock"
                    selected={stockMode === "receive"}
                    onPress={() => setStockMode("receive")}
                  />
                  <Button
                    label="Count / correct stock"
                    selected={stockMode === "count"}
                    onPress={() => setStockMode("count")}
                  />
                </View>
                <Field
                  label={`${stockMode === "receive" ? "Quantity received" : "Actual total count"} (${stockSelection.unit === "gram" ? "kg" : stockSelection.unit})`}
                  value={stockQty}
                  onChangeText={setStockQty}
                  decimal
                />
                <Field
                  label="Reason / delivery note"
                  value={stockReason}
                  onChangeText={setStockReason}
                />
                <Field
                  label="New cost per selling unit (₱; blank = unchanged)"
                  value={stockCost}
                  onChangeText={setStockCost}
                  decimal
                />
                <Button
                  label="Save stock movement"
                  onPress={() =>
                    run(
                      () =>
                        retailStore().stock({
                          id: stockId.current,
                          productId: stockSelection.id,
                          mode: stockMode,
                          quantity: parseQuantity(
                            stockQty,
                            stockSelection.unit
                          ),
                          reason: stockReason,
                          cost: stockCost.trim() ? parseMoney(stockCost) : null,
                        }),
                      () => {
                        setStockQty("");
                        setStockReason("");
                        setStockCost("");
                        stockId.current = createLocalId();
                      }
                    )
                  }
                />
              </View>
            ) : null}
            <View style={s.panel}>
              <Text style={s.heading}>Latest stock movements</Text>
              {data.stocks.length ? (
                data.stocks.map((m, i) => (
                  <View style={s.line} key={i}>
                    <Row
                      label={m.name}
                      value={`${m.delta_base >= 0 ? "+" : ""}${displayQuantity(m.delta_base, m.unit)}`}
                    />
                    <Text style={s.secondary}>{m.reason}</Text>
                  </View>
                ))
              ) : (
                <Text style={s.secondary}>No stock movements recorded.</Text>
              )}
            </View>
          </>
        ) : null}
        {tab === "Utang" ? (
          <>
            <View style={s.panel}>
              <Text style={s.heading}>Add customer</Text>
              <Field
                label="Customer name"
                value={customerName}
                onChangeText={setCustomerName}
              />
              <Field
                label="Existing debt (₱; not a new sale)"
                value={openingDebt}
                onChangeText={setOpeningDebt}
                decimal
              />
              <Button
                label="Save customer"
                onPress={() =>
                  run(
                    () =>
                      retailStore().createCustomer(
                        customerId.current,
                        customerName,
                        parseMoney(openingDebt)
                      ),
                    () => {
                      setCustomerName("");
                      setOpeningDebt("0");
                      customerId.current = createLocalId();
                    }
                  )
                }
              />
            </View>
            <View style={s.panel}>
              <Text style={s.heading}>Outstanding debts</Text>
              {data.customers.length ? (
                data.customers.map((c) => (
                  <View key={c.id} style={s.line}>
                    <Row label={c.name} value={money(c.balance_centavos)} />
                    <Button
                      label={`Open ${c.name}`}
                      selected={customer === c.id}
                      onPress={() => pickCustomer(c.id)}
                    />
                  </View>
                ))
              ) : (
                <Text style={s.secondary}>No customers added.</Text>
              )}
            </View>
            {borrower ? (
              <View style={s.panel}>
                <Text style={s.heading}>{borrower.name} · repayment</Text>
                <Text style={s.secondary}>
                  A repayment reduces debt; it does not create another sale.
                </Text>
                <Field
                  label="Amount received (₱)"
                  value={repayment}
                  onChangeText={setRepayment}
                  decimal
                />
                <Text style={s.label}>Received into</Text>
                <View style={s.wrap}>
                  {paymentAccounts.map((a) => (
                    <Button
                      key={a.id}
                      label={a.name}
                      selected={account === a.id}
                      onPress={() => setAccount(a.id)}
                    />
                  ))}
                </View>
                <Button
                  label="Record money received"
                  onPress={() =>
                    run(
                      () =>
                        retailStore().repay({
                          id: repayId.current,
                          customerId: borrower.id,
                          amount: parseMoney(repayment),
                          accountId: account,
                        }),
                      () => {
                        setRepayment("");
                        repayId.current = createLocalId();
                        setDebtHistory(
                          retailStore().customerHistory(borrower.id)
                        );
                      }
                    )
                  }
                />
                <Text style={s.heading}>Latest debt entries</Text>
                {debtHistory.map((e, i) => (
                  <View key={i} style={s.line}>
                    <Row
                      label={e.reason}
                      value={`${e.amount_centavos >= 0 ? "+" : ""}${money(e.amount_centavos)}`}
                    />
                    <Text style={s.secondary}>
                      {new Date(e.created_at).toLocaleString("en-PH", {
                        timeZone: "Asia/Manila",
                      })}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
        {tab === "Today" ? (
          <>
            <View style={s.panel}>
              <Text style={s.heading}>Product summary · {data.day}</Text>
              <Row
                label="Product sales"
                value={money(data.summary.sales_centavos)}
              />
              <Row
                label="Payments collected at sale"
                value={money(data.summary.collected_sales_centavos)}
              />
              <Row
                label="Utang repayments received"
                value={money(data.summary.repayments_centavos)}
              />
              <Row
                label="Outstanding debt (all dates)"
                value={money(data.summary.debt_centavos)}
              />
              <Row
                label="Estimated gross profit, known costs only"
                value={
                  data.summary.known_cost_sales_centavos
                    ? money(data.summary.estimated_margin_centavos)
                    : "—"
                }
              />
              <Row
                label="Sales with known cost"
                value={money(data.summary.known_cost_sales_centavos)}
              />
              <Row
                label="Sales with unknown cost"
                value={money(data.summary.unknown_cost_sales_centavos)}
              />
              <Text style={s.secondary}>
                Cost is the last entered cost snapshot. This is not net profit.
                Repayments and financial-service principal are excluded from
                product sales.
              </Text>
            </View>
            <View style={s.panel}>
              <Text style={s.heading}>Sales by product</Text>
              {data.byProduct.map((p, i) => (
                <View key={i}>
                  <Row label={p.name} value={money(p.revenue_centavos)} />
                  <Text style={s.secondary}>
                    {displayQuantity(p.quantity_base, p.unit)}
                  </Text>
                </View>
              ))}
              <Text style={s.heading}>Payments collected by account</Text>
              {data.byPayment.map((p, i) => (
                <Row key={i} label={p.name} value={money(p.paid_centavos)} />
              ))}
            </View>
            <View style={s.panel}>
              <Text style={s.heading}>Latest 50 product sales</Text>
              {data.sales.length ? (
                data.sales.map((sale) => (
                  <View style={s.line} key={sale.id}>
                    <Row
                      label={new Date(sale.created_at).toLocaleString("en-PH", {
                        timeZone: "Asia/Manila",
                      })}
                      value={money(sale.total_centavos)}
                    />
                    <Text style={s.secondary}>
                      Paid {money(sale.paid_centavos)} · Utang{" "}
                      {money(sale.total_centavos - sale.paid_centavos)}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={s.secondary}>No product sales recorded.</Text>
              )}
            </View>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f6f7f5" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", gap: 16 },
  brand: { fontFamily: "NotoSans_600SemiBold", fontSize: 16, color: "#24513c" },
  title: { fontFamily: "NotoSans_600SemiBold", fontSize: 24, color: "#15271d" },
  heading: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 18,
    color: "#15271d",
  },
  body: { fontFamily: "NotoSans_400Regular", fontSize: 16, color: "#15271d" },
  secondary: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: "#586258",
  },
  label: { fontFamily: "NotoSans_600SemiBold", fontSize: 14, color: "#28392d" },
  amount: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 16,
    color: "#15271d",
    fontVariant: ["tabular-nums"],
    textAlign: "right",
  },
  field: { gap: 8 },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#aeb8af",
    borderRadius: 8,
    fontFamily: "NotoSans_400Regular",
    fontSize: 16,
    backgroundColor: "#fff",
    color: "#15271d",
  },
  button: {
    minHeight: 48,
    padding: 12,
    borderWidth: 1,
    borderColor: "#aeb8af",
    borderRadius: 8,
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  buttonText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 14,
    color: "#1a3e2b",
  },
  selected: { backgroundColor: "#e3eae4", borderColor: "#385943" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  panel: {
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: "#d8dfd8",
    borderRadius: 8,
    backgroundColor: "#fff",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
  },
  line: {
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e4e9e4",
  },
  check: { minHeight: 48, justifyContent: "center", paddingVertical: 8 },
  flex: { flex: 1 },
  error: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 15,
    lineHeight: 22,
    color: "#9d2925",
  },
  notice: { fontFamily: "NotoSans_400Regular", fontSize: 15, color: "#24513c" },
});
