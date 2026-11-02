import { useFocusEffect } from "expo-router";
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
import { useState, useRef, useEffect, useCallback } from "react";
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
import {
  CalendarDays,
  Heart,
  Plus,
  Search,
  ShoppingBasket,
} from "lucide-react-native";
import { MotionPressable, Notice, Sheet } from "@/components/companion/Motion";
import { MoneyInput } from "@/components/companion/MoneyInput";
import { theme } from "@/components/companion/theme";
import { SegmentedControl } from "@/components/companion/SegmentedControl";
import { AnimatedMoney } from "@/components/companion/AnimatedMoney";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  catalogCategories,
  searchCatalog,
  type CatalogItem,
} from "@/lib/catalog/repository";
const money = (v: number) => formatMoney(v);
const saleUnitLabel = (unit: Unit, label?: string | null) =>
  label || (unit === "gram" ? "kg" : unit);
type RetailTab = "Sell" | "Stock" | "Utang" | "Today";
const retailTabs: readonly { value: RetailTab; label: string }[] = [
  { value: "Sell", label: "Sell" },
  { value: "Stock", label: "Stock" },
  { value: "Utang", label: "Utang" },
  { value: "Today", label: "Today" },
];
function Field({
  label,
  value,
  onChangeText,
  decimal = false,
  currency = false,
}: {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  decimal?: boolean;
  currency?: boolean;
}) {
  if (currency)
    return (
      <MoneyInput label={label} value={value} onChangeText={onChangeText} />
    );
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
  icon,
  compact = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  icon?: React.ReactNode;
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        compact && s.compactButton,
        selected && s.selected,
        disabled && s.disabled,
      ]}
    >
      {icon}
      <Text style={s.buttonText}>{label}</Text>
    </MotionPressable>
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
function Row({
  label,
  value,
  animatedValue,
}: {
  label: string;
  value: string;
  animatedValue?: number;
}) {
  return (
    <View style={s.row}>
      <Text style={[s.body, s.flex]}>{label}</Text>
      {animatedValue === undefined ? (
        <Text style={s.amount}>{value}</Text>
      ) : (
        <AnimatedMoney value={animatedValue} style={s.amount} />
      )}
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
  const [tab, setTab] = useState<RetailTab>("Sell");
  const [savedCart] = useState(initialCart);
  const [error, setError] = useState(savedCart.error);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [productLimit, setProductLimit] = useState(24);
  const [paymentSheet, setPaymentSheet] = useState(false);
  const [customerSheet, setCustomerSheet] = useState(false);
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
  const [opening, setOpening] = useState("");
  const [productsCashOpening, setProductsCashOpening] = useState("");
  const [threshold, setThreshold] = useState("0");
  const [tracking, setTracking] = useState(true);
  const [favorite, setFavorite] = useState(false);
  const [catalogId, setCatalogId] = useState<string | null>(null);
  const [saleUnit, setSaleUnit] = useState("piece");
  const productId = useRef(createLocalId());
  const [stockProduct, setStockProduct] = useState("");
  const [catalogSheet, setCatalogSheet] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogCategory, setCatalogCategory] = useState<string | null>(null);
  const [catalogOffset, setCatalogOffset] = useState(0);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [catalogCategoryOptions, setCatalogCategoryOptions] = useState<
    { id: string; name: string }[]
  >([]);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [stockQty, setStockQty] = useState("");
  const [stockMode, setStockMode] = useState<"receive" | "count">("receive");
  const [stockReason, setStockReason] = useState("");
  const [stockCost, setStockCost] = useState("");
  const stockId = useRef(createLocalId());
  const [customerName, setCustomerName] = useState("");
  const [openingDebt, setOpeningDebt] = useState("0");
  const customerId = useRef(createLocalId());
  const [repayment, setRepayment] = useState("");
  const [visibleCustomerEntryCount, setVisibleCustomerEntryCount] =
    useState(20);
  const repayId = useRef(createLocalId());
  const [customerProfile, setCustomerProfile] = useState<ReturnType<
    ReturnType<typeof retailStore>["customerProfile"]
  > | null>(null);
  useFocusEffect(
    useCallback(() => {
      try {
        setData(snapshot());
        setPaymentConfirmed(false);
      } catch {
        setError("Could not refresh products.");
      }
    }, [])
  );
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
  const visibleCustomerEntries =
    customerProfile?.entries.slice(-visibleCustomerEntryCount) ?? [];
  const paymentAccounts = data.accounts.filter((a) => a.id !== "services-cash");
  const saleProducts = data.products
    .filter((p) => !favoritesOnly || p.favorite)
    .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const visibleSaleProducts = saleProducts.slice(0, productLimit);
  function loadCatalog(
    query: string,
    categoryId: string | null,
    offset: number
  ) {
    try {
      setError("");
      setCatalogCategoryOptions(catalogCategories());
      const page = searchCatalog(query, categoryId ?? "", 25, offset);
      setCatalogItems(page.slice(0, 24));
      setCatalogHasMore(page.length > 24);
      return true;
    } catch (e) {
      setCatalogItems([]);
      setCatalogHasMore(false);
      setError(
        e instanceof Error ? e.message : "Could not load the starter catalog."
      );
      return false;
    }
  }
  function resetProductForm() {
    setError("");
    setNotice("");
    setName("");
    setUnit("piece");
    setSaleUnit("piece");
    setPrice("");
    setCost("");
    setOpening("");
    setThreshold("0");
    setTracking(true);
    setFavorite(false);
    setCatalogId(null);
    productId.current = createLocalId();
  }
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
        setPaymentSheet(false);
      }
    );
  }
  function pickCustomer(id: string) {
    setCustomer(id);
    setVisibleCustomerEntryCount(20);
    try {
      setCustomerProfile(retailStore().customerProfile(id));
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
        <View style={s.topline}>
          <View>
            <Text style={s.brand}>SUKLI · TINDAHAN</Text>
            <Text style={s.title}>Products</Text>
          </View>
          <View style={s.dayPill}>
            <CalendarDays size={15} color={theme.green} />
            <Text style={s.dayText}>{data.day}</Text>
          </View>
        </View>
        {!data.productsCashOpeningConfirmed ? (
          <View style={s.field}>
            <Text style={s.label}>Starting cash · count before first sale</Text>
            <Field
              label="Starting Products Cash (₱)"
              value={productsCashOpening}
              onChangeText={setProductsCashOpening}
              decimal
              currency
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
        <SegmentedControl
          options={retailTabs}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setError("");
            setNotice("");
          }}
        />
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Notice message={notice} onDismiss={() => setNotice("")} />
        ) : null}
        {tab === "Sell" ? (
          <>
            <View style={s.searchBox}>
              <Search size={18} color={theme.muted} />
              <TextInput
                accessibilityLabel="Search products"
                placeholder="Find an item"
                placeholderTextColor={theme.muted}
                value={query}
                onChangeText={(value) => {
                  setQuery(value);
                  setProductLimit(24);
                }}
                style={s.searchInput}
              />
            </View>
            <View style={s.productHeader}>
              <View>
                <Text style={s.heading}>Quick sale</Text>
                <Text style={s.secondary}>
                  {Math.min(productLimit, saleProducts.length)} of{" "}
                  {saleProducts.length} items
                </Text>
              </View>
              <Button
                compact
                icon={
                  <Heart
                    size={16}
                    color={favoritesOnly ? theme.green : theme.muted}
                  />
                }
                label={favoritesOnly ? "Favorites" : "All items"}
                selected={favoritesOnly}
                onPress={() => {
                  setFavoritesOnly(!favoritesOnly);
                  setProductLimit(24);
                }}
              />
            </View>
            <View style={s.productList}>
              {visibleSaleProducts.map((p) => (
                <MotionPressable
                  key={p.id}
                  accessibilityRole="button"
                  style={s.productCard}
                  onPress={() => {
                    if (p.id === "ice-piece" && !p.stock_count_confirmed) {
                      Alert.alert(
                        "Count Ice stock first",
                        "Enter the quantity you have before adding Ice to a sale.",
                        [
                          { text: "Later", style: "cancel" },
                          {
                            text: "Count now",
                            onPress: () => {
                              setTab("Stock");
                              setError("");
                              setStockProduct(p.id);
                              setStockQty("");
                              setStockMode("count");
                              stockId.current = createLocalId();
                            },
                          },
                        ]
                      );
                      return;
                    }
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
                >
                  <View style={s.productInfo}>
                    <View style={s.productNameLine}>
                      <Text style={s.productName}>{p.name}</Text>
                      {p.favorite ? (
                        <Heart
                          size={14}
                          fill={theme.green}
                          color={theme.green}
                        />
                      ) : null}
                    </View>
                    <Text style={s.productMeta}>
                      {money(p.price_centavos)} /{" "}
                      {saleUnitLabel(p.unit, p.sale_unit)}
                      {p.track_stock
                        ? p.id === "ice-piece" && !p.stock_count_confirmed
                          ? " · Count needed before sale"
                          : ` · ${displayQuantity(p.stock_base, p.unit)} in stock`
                        : ""}
                    </Text>
                  </View>
                  <View style={s.addCircle}>
                    <Plus size={20} color={theme.green} />
                  </View>
                </MotionPressable>
              ))}
            </View>
            {productLimit < saleProducts.length ? (
              <Button
                label={`Load more (${saleProducts.length - productLimit} remaining)`}
                onPress={() =>
                  setProductLimit((limit) =>
                    Math.min(limit + 24, saleProducts.length)
                  )
                }
              />
            ) : null}
            <View style={s.panel}>
              <View style={s.cartTop}>
                <View>
                  <Text style={s.heading}>Current sale</Text>
                  <Text style={s.secondary}>
                    {lines.length} {lines.length === 1 ? "item" : "items"}
                  </Text>
                </View>
                <Text style={s.cartTotal}>
                  {cartValid ? money(total) : "Check quantities"}
                </Text>
              </View>
              {!lines.length ? (
                <Text style={s.secondary}>Choose products to begin.</Text>
              ) : (
                lines.map(({ product: p, raw }) => (
                  <View key={p.id} style={s.line}>
                    <Text style={s.label}>
                      {p.name} · {money(p.price_centavos)} per{" "}
                      {saleUnitLabel(p.unit, p.sale_unit)}
                    </Text>
                    <Field
                      label={`Quantity (${saleUnitLabel(p.unit, p.sale_unit)})`}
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
              <Button
                label={
                  lines.length ? "Payment & checkout" : "Add items to start"
                }
                icon={<ShoppingBasket size={17} color={theme.green} />}
                onPress={() => setPaymentSheet(true)}
              />
            </View>
            <Sheet
              error={error}
              visible={paymentSheet}
              title="Payment & checkout"
              onClose={() => setPaymentSheet(false)}
            >
              <View style={s.panel}>
                <Row
                  label="Sale total"
                  value={cartValid ? money(total) : "Check quantities"}
                />
                <Field
                  label="Amount received now · blank means full total, 0 means utang"
                  value={paid}
                  onChangeText={(v) => {
                    setPaid(v);
                    setSaleId(createLocalId());
                    setPaymentConfirmed(false);
                  }}
                  decimal
                  currency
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
            </Sheet>
          </>
        ) : null}
        {tab === "Stock" ? (
          <>
            <View style={s.panel}>
              <Text style={s.heading}>Inventory</Text>
              <Text style={s.secondary}>
                {data.products.length} products · receive stock or correct
                counts
              </Text>
              <Button
                icon={<Plus size={18} color={theme.green} />}
                label="Add product"
                onPress={() => {
                  resetProductForm();
                  setShowCreate(true);
                }}
              />
              <Button
                label="Browse starter catalog"
                onPress={() => {
                  setCatalogQuery("");
                  setCatalogCategory(null);
                  setCatalogOffset(0);
                  if (loadCatalog("", null, 0)) setCatalogSheet(true);
                }}
              />
            </View>
            <Sheet
              error={error}
              visible={catalogSheet}
              title="Starter catalog"
              onClose={() => setCatalogSheet(false)}
            >
              <View style={s.panel}>
                <Text style={s.secondary}>
                  Choose a catalog item, then enter your own selling price,
                  cost, and opening stock.
                </Text>
                <View style={s.searchBox}>
                  <Search size={18} color={theme.muted} />
                  <TextInput
                    accessibilityLabel="Search starter catalog"
                    placeholder="Search items"
                    placeholderTextColor={theme.muted}
                    value={catalogQuery}
                    onChangeText={(value) => {
                      setCatalogQuery(value);
                      setCatalogOffset(0);
                      loadCatalog(value, catalogCategory, 0);
                    }}
                    style={s.searchInput}
                  />
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.categoryStrip}
                >
                  <Button
                    label="All categories"
                    selected={!catalogCategory}
                    onPress={() => {
                      setCatalogCategory(null);
                      setCatalogOffset(0);
                      loadCatalog(catalogQuery, null, 0);
                    }}
                  />
                  {catalogCategoryOptions.map((category) => (
                    <Button
                      key={category.id}
                      label={category.name}
                      selected={catalogCategory === category.id}
                      onPress={() => {
                        setCatalogCategory(category.id);
                        setCatalogOffset(0);
                        loadCatalog(catalogQuery, category.id, 0);
                      }}
                    />
                  ))}
                </ScrollView>
                {catalogItems.length === 0 ? (
                  <Text style={s.secondary}>No matching catalog items.</Text>
                ) : null}
                {catalogItems.map((item) => (
                  <View key={item.id} style={s.line}>
                    <Row
                      label={item.name}
                      value={
                        item.inventory_id
                          ? "Already stocked"
                          : [item.brand, item.variant, item.package_size]
                              .filter(Boolean)
                              .join(" · ")
                      }
                    />
                    <Text style={s.secondary}>
                      {catalogCategoryOptions.find(
                        (category) => category.id === item.category_id
                      )?.name ?? ""}
                    </Text>
                    <Button
                      label={
                        item.inventory_id ? "Already added" : "Use this item"
                      }
                      selected={!!item.inventory_id}
                      disabled={!!item.inventory_id}
                      onPress={() => {
                        if (item.inventory_id) return;
                        resetProductForm();
                        setName(item.name);
                        setUnit(item.base_unit as Unit);
                        setCatalogId(item.id);
                        setSaleUnit(item.sale_unit);
                        setCatalogSheet(false);
                        setShowCreate(true);
                      }}
                    />
                  </View>
                ))}
                <View style={s.wrap}>
                  <Button
                    label="Previous"
                    disabled={catalogOffset === 0}
                    onPress={() => {
                      const next = Math.max(0, catalogOffset - 24);
                      setCatalogOffset(next);
                      loadCatalog(catalogQuery, catalogCategory, next);
                    }}
                  />
                  <Button
                    label="Next"
                    disabled={!catalogHasMore}
                    onPress={() => {
                      const next = catalogOffset + 24;
                      setCatalogOffset(next);
                      loadCatalog(catalogQuery, catalogCategory, next);
                    }}
                  />
                </View>
              </View>
            </Sheet>
            {showCreate ? (
              <Sheet
                error={error}
                visible={showCreate}
                title="New product"
                onClose={() => setShowCreate(false)}
              >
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
                        onPress={() => {
                          setUnit(u);
                          setSaleUnit(u === "gram" ? "kg" : u);
                        }}
                      />
                    ))}
                  </View>
                  <Field
                    label="Selling unit label (e.g. pack, bottle)"
                    value={saleUnit}
                    onChangeText={setSaleUnit}
                  />
                  <Text style={s.secondary}>
                    Cup means one consistent store-defined cup. No automatic
                    pack or cup-to-weight conversion.
                  </Text>
                  <Field
                    label={`Selling price per ${saleUnit || saleUnitLabel(unit)} (₱)`}
                    value={price}
                    onChangeText={setPrice}
                    decimal
                    currency
                  />
                  <Field
                    label="Cost per selling unit (₱; blank = unknown)"
                    value={cost}
                    onChangeText={setCost}
                    decimal
                    currency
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
                            openingStock: tracking
                              ? parseQuantity(opening, unit)
                              : 0,
                            threshold: parseQuantity(threshold, unit),
                            trackStock: tracking,
                            favorite,
                            catalogId,
                            saleUnit,
                          }),
                        () => {
                          setName("");
                          setPrice("");
                          setCost("");
                          setOpening("");
                          setThreshold("0");
                          setCatalogId(null);
                          setSaleUnit("piece");
                          setShowCreate(false);
                          productId.current = createLocalId();
                        }
                      )
                    }
                  />
                </View>
              </Sheet>
            ) : null}
            <View style={s.panel}>
              <Text style={s.heading}>Current stock</Text>
              <Text style={s.secondary}>
                Stock counts and goods receipts change inventory only. Record
                supplier cash payments separately in the money ledger.
              </Text>
              {data.products.map((p) => (
                <View key={p.id} style={s.line}>
                  <Row
                    label={p.name}
                    value={
                      p.id === "ice-piece" && !p.stock_count_confirmed
                        ? "Count needed"
                        : p.track_stock
                          ? displayQuantity(p.stock_base, p.unit)
                          : "Not tracked"
                    }
                  />
                  {p.track_stock &&
                  !(p.id === "ice-piece" && !p.stock_count_confirmed) &&
                  p.stock_base <= p.threshold_base ? (
                    <Text style={s.error}>
                      Low stock · threshold{" "}
                      {displayQuantity(p.threshold_base, p.unit)}
                    </Text>
                  ) : null}
                  <Button
                    label={
                      p.id === "ice-piece"
                        ? "Count Ice stock"
                        : `Adjust ${p.name}`
                    }
                    selected={stockProduct === p.id}
                    onPress={() => {
                      setError("");
                      setStockProduct(p.id);
                      setStockQty("");
                      setStockMode(p.id === "ice-piece" ? "count" : "receive");
                      setStockReason("");
                      setStockCost("");
                      stockId.current = createLocalId();
                    }}
                  />
                </View>
              ))}
            </View>
            {stockSelection ? (
              <Sheet
                error={error}
                visible={!!stockSelection}
                title={
                  stockSelection.id === "ice-piece"
                    ? "Count Ice stock"
                    : `Adjust ${stockSelection.name}`
                }
                onClose={() => setStockProduct("")}
              >
                <View style={s.panel}>
                  <Text style={s.heading}>{stockSelection.name}</Text>
                  <Row
                    label="Available now"
                    value={
                      stockSelection.id === "ice-piece" &&
                      !stockSelection.stock_count_confirmed
                        ? "Count needed"
                        : displayQuantity(
                            stockSelection.stock_base,
                            stockSelection.unit
                          )
                    }
                  />
                  {stockSelection.id !== "ice-piece" ? (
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
                  ) : null}
                  <Field
                    label={
                      stockSelection.id === "ice-piece" || stockMode === "count"
                        ? `Count available (${stockSelection.unit === "gram" ? "kg" : stockSelection.unit})`
                        : `Quantity received (${stockSelection.unit === "gram" ? "kg" : stockSelection.unit})`
                    }
                    value={stockQty}
                    onChangeText={setStockQty}
                    decimal
                  />
                  {stockSelection.id !== "ice-piece" ? (
                    <>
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
                        currency
                      />
                    </>
                  ) : null}
                  <Button
                    label={
                      stockSelection.id === "ice-piece" || stockMode === "count"
                        ? "Save count"
                        : "Save stock receipt"
                    }
                    onPress={() =>
                      run(
                        () =>
                          retailStore().stock({
                            id: stockId.current,
                            productId: stockSelection.id,
                            mode:
                              stockSelection.id === "ice-piece"
                                ? "count"
                                : stockMode,
                            quantity: parseQuantity(
                              stockQty,
                              stockSelection.unit
                            ),
                            reason:
                              stockSelection.id === "ice-piece"
                                ? "Ice physical count"
                                : stockReason,
                            cost:
                              stockSelection.id !== "ice-piece" &&
                              stockCost.trim()
                                ? parseMoney(stockCost)
                                : null,
                          }),
                        () => {
                          setStockProduct("");
                          setStockQty("");
                          setStockReason("");
                          setStockCost("");
                          stockId.current = createLocalId();
                        }
                      )
                    }
                  />
                </View>
              </Sheet>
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
              <View style={s.cartTop}>
                <View>
                  <Text style={s.heading}>Customer accounts</Text>
                  <Text style={s.secondary}>
                    {data.customers.length} customers
                  </Text>
                </View>
                <Text style={s.cartTotal}>
                  {money(data.summary.debt_centavos)}
                </Text>
              </View>
              <Button
                icon={<Plus size={18} color={theme.green} />}
                label="Add customer"
                onPress={() => setCustomerSheet(true)}
              />
            </View>
            <Sheet
              error={error}
              visible={customerSheet}
              title="Add customer"
              onClose={() => setCustomerSheet(false)}
            >
              <View style={s.panel}>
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
                  currency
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
                        setCustomerSheet(false);
                      }
                    )
                  }
                />
              </View>
            </Sheet>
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
              <Sheet
                error={error}
                visible={!!borrower}
                title={`${borrower.name} · repayment`}
                onClose={() => setCustomer("")}
              >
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
                    currency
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
                          setCustomerProfile(
                            retailStore().customerProfile(borrower.id)
                          );
                        }
                      )
                    }
                  />
                  {customerProfile ? (
                    <>
                      <Text style={s.heading}>
                        Account status ·{" "}
                        {customerProfile.status === "settled"
                          ? "Paid"
                          : customerProfile.status === "partial"
                            ? "Partially paid"
                            : "Unpaid"}
                      </Text>
                      <Row
                        label="Remaining balance"
                        value={money(customerProfile.remainingBalance)}
                      />
                      <Text style={s.heading}>
                        Purchase and repayment history
                      </Text>
                      {visibleCustomerEntries.map((entry) => (
                        <View key={entry.id} style={s.line}>
                          <Row
                            label={entry.reason}
                            value={
                              entry.kind === "repayment"
                                ? `−${money(entry.amount_centavos)}`
                                : entry.kind === "credit"
                                  ? money(entry.total_centavos ?? 0)
                                  : `+${money(entry.amount_centavos)}`
                            }
                          />
                          <Text style={s.secondary}>
                            {new Date(entry.created_at).toLocaleString(
                              "en-PH",
                              { timeZone: "Asia/Manila" }
                            )}{" "}
                            · Remaining after entry{" "}
                            {money(entry.balance_centavos)}
                          </Text>
                          {entry.lines.map((line, index) => (
                            <Text
                              key={`${entry.id}-${index}`}
                              style={s.secondary}
                            >
                              {line.name} ·{" "}
                              {line.unit === "gram"
                                ? displayQuantity(line.quantity_base, line.unit)
                                : `${line.quantity_base} ${line.sale_unit}`}{" "}
                              × {money(line.price_centavos)} / {line.sale_unit}{" "}
                              = {money(line.total_centavos)}
                            </Text>
                          ))}
                          {entry.kind === "credit" ? (
                            <>
                              <Text style={s.secondary}>
                                Paid at purchase ·{" "}
                                {money(entry.paid_centavos ?? 0)}
                              </Text>
                              <Text style={s.secondary}>
                                Debt from this purchase ·{" "}
                                {money(entry.amount_centavos)}
                              </Text>
                              <Text style={s.label}>
                                Transaction total ·{" "}
                                {money(entry.total_centavos ?? 0)}
                              </Text>
                            </>
                          ) : null}
                        </View>
                      ))}
                      {visibleCustomerEntryCount <
                      customerProfile.entries.length ? (
                        <Button
                          label={`Load older history (${customerProfile.entries.length - visibleCustomerEntryCount} more)`}
                          onPress={() =>
                            setVisibleCustomerEntryCount((count) =>
                              Math.min(
                                count + 20,
                                customerProfile.entries.length
                              )
                            )
                          }
                        />
                      ) : null}
                    </>
                  ) : null}
                </View>
              </Sheet>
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
                animatedValue={data.summary.sales_centavos}
              />
              <Row
                label="Payments collected at sale"
                value={money(data.summary.collected_sales_centavos)}
                animatedValue={data.summary.collected_sales_centavos}
              />
              <Row
                label="Utang repayments received"
                value={money(data.summary.repayments_centavos)}
                animatedValue={data.summary.repayments_centavos}
              />
              <Row
                label="Outstanding debt (all dates)"
                value={money(data.summary.debt_centavos)}
                animatedValue={data.summary.debt_centavos}
              />
              <Row
                label="Estimated gross profit, known costs only"
                value={
                  data.summary.known_cost_sales_centavos
                    ? money(data.summary.estimated_margin_centavos)
                    : "—"
                }
                animatedValue={
                  data.summary.known_cost_sales_centavos
                    ? data.summary.estimated_margin_centavos
                    : undefined
                }
              />
              <Row
                label="Sales with known cost"
                value={money(data.summary.known_cost_sales_centavos)}
                animatedValue={data.summary.known_cost_sales_centavos}
              />
              <Row
                label="Sales with unknown cost"
                value={money(data.summary.unknown_cost_sales_centavos)}
                animatedValue={data.summary.unknown_cost_sales_centavos}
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
                  <Row
                    label={p.name}
                    value={money(p.revenue_centavos)}
                    animatedValue={p.revenue_centavos}
                  />
                  <Text style={s.secondary}>
                    {displayQuantity(p.quantity_base, p.unit)}
                  </Text>
                </View>
              ))}
              <Text style={s.heading}>Payments collected by account</Text>
              {data.byPayment.map((p, i) => (
                <Row
                  key={i}
                  label={p.name}
                  value={money(p.paid_centavos)}
                  animatedValue={p.paid_centavos}
                />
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
                      animatedValue={sale.total_centavos}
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
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", gap: 16 },
  topline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 18,
    backgroundColor: theme.mint,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dayText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 12,
    color: theme.green,
  },
  brand: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    color: theme.green,
  },
  title: { fontFamily: "Vollkorn_700Bold", fontSize: 30, color: theme.ink },
  heading: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 18,
    color: theme.ink,
  },
  body: { fontFamily: "NotoSans_400Regular", fontSize: 16, color: theme.ink },
  secondary: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: theme.muted,
  },
  label: { fontFamily: "NotoSans_600SemiBold", fontSize: 14, color: theme.ink },
  amount: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 16,
    color: theme.ink,
    fontVariant: ["tabular-nums"],
    textAlign: "right",
  },
  field: { gap: 8 },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    fontFamily: "NotoSans_400Regular",
    fontSize: 16,
    backgroundColor: "#fff",
    color: theme.ink,
  },
  button: {
    minHeight: 48,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    justifyContent: "center",
    backgroundColor: theme.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  buttonText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 14,
    color: theme.green,
  },
  selected: { backgroundColor: theme.mint, borderColor: theme.green },
  disabled: { opacity: 0.55 },
  compactButton: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryStrip: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  panel: {
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 20,
    backgroundColor: theme.surface,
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
    borderBottomColor: theme.line,
  },
  check: { minHeight: 48, justifyContent: "center", paddingVertical: 8 },
  flex: { flex: 1 },
  error: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 15,
    lineHeight: 22,
    color: theme.danger,
  },
  segmented: {
    flexDirection: "row",
    gap: 4,
    backgroundColor: "#EAF1EC",
    padding: 5,
    borderRadius: 18,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 5,
    borderRadius: 14,
  },
  segmentActive: { backgroundColor: theme.green },
  segmentText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 12,
    color: theme.muted,
  },
  segmentTextActive: { color: "#fff" },
  productHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  productList: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  searchBox: {
    minHeight: 52,
    backgroundColor: theme.surface,
    borderColor: theme.line,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: "NotoSans_400Regular",
    fontSize: 16,
    color: theme.ink,
    paddingVertical: 12,
  },
  productCard: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 88,
    backgroundColor: theme.surface,
    borderColor: theme.line,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  productInfo: { flex: 1, gap: 5 },
  productNameLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  productName: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 15,
    color: theme.ink,
    flexShrink: 1,
  },
  productMeta: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 12,
    color: theme.muted,
  },
  addCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  cartTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cartTotal: {
    fontFamily: "Vollkorn_700Bold",
    fontSize: 24,
    color: theme.green,
  },
});
