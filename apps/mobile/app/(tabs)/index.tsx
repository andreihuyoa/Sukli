import { Operations } from "@/components/finance/Operations";
import { createLocalId } from "@/lib/db/id";
import {
  calculateService,
  formatMoney,
  parseMoney,
} from "@/lib/finance/calculations";
import {
  clearDraft,
  completeService,
  createAccount,
  hasCashOpeningBalance,
  listAccounts,
  listTransactions,
  loadDraft,
  saveDraft,
  setCashOpeningBalance,
} from "@/lib/finance/repository";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Kind = "cash_in" | "cash_out" | "load";
type Account = ReturnType<typeof listAccounts>[number];
type Entry = ReturnType<typeof listTransactions>[number];
type Draft = {
  id: string;
  kind: Kind;
  accountId: string;
  principal: string;
  fee: string;
  charge: string;
  feeMode: "extra" | "withheld";
  referenceSuffix: string;
};
const kinds: { kind: Kind; label: string }[] = [
  { kind: "cash_in", label: "Cash in" },
  { kind: "cash_out", label: "Cash out" },
  { kind: "load", label: "Load" },
];
const kindLabel = (kind: string) =>
  kinds.find((item) => item.kind === kind)?.label ?? kind;
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

function emptyDraft(accountId = ""): Draft {
  return {
    id: createLocalId(),
    kind: "cash_in",
    accountId,
    principal: "",
    fee: "0",
    charge: "0",
    feeMode: "extra",
    referenceSuffix: "",
  };
}

function readDraft(raw: string): Draft {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object")
    throw new Error("Invalid saved draft.");
  const draft = value as Record<string, unknown>;
  if (
    typeof draft.id !== "string" ||
    !draft.id ||
    !kinds.some((item) => item.kind === draft.kind) ||
    !["extra", "withheld"].includes(String(draft.feeMode)) ||
    !["accountId", "principal", "fee", "charge", "referenceSuffix"].every(
      (key) => typeof draft[key] === "string"
    )
  )
    throw new Error(
      "The saved draft could not be opened. Your saved transactions have not been changed."
    );
  return draft as Draft;
}

function initialState() {
  try {
    const accounts = listAccounts();
    const entries = listTransactions();
    const cashReady = hasCashOpeningBalance();
    const saved = loadDraft();
    return {
      accounts,
      entries,
      cashReady,
      draft: saved
        ? readDraft(saved)
        : emptyDraft(
            accounts.find(
              (account) =>
                account.id !== "services-cash" && account.id !== "products-cash"
            )?.id
          ),
      error: null as string | null,
      notice: saved
        ? "Your unfinished entry is ready. Confirm the provider result before saving."
        : null,
    };
  } catch (cause) {
    return {
      accounts: [] as Account[],
      entries: [] as Entry[],
      cashReady: false,
      draft: emptyDraft(),
      error: errorMessage(cause),
      notice: null,
    };
  }
}

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor="#686e67"
        style={[styles.input, props.style]}
      />
    </View>
  );
}

function AmountRow({ label, amount }: { label: string; amount: number }) {
  return (
    <View style={styles.amountRow}>
      <Text style={styles.body}>{label}</Text>
      <Text style={styles.money}>{formatMoney(amount)}</Text>
    </View>
  );
}

function Check({
  checked,
  onPress,
  label,
}: {
  checked: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.confirmation}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        <Text style={styles.checkmark}>{checked ? "✓" : ""}</Text>
      </View>
      <Text style={styles.confirmationText}>{label}</Text>
    </Pressable>
  );
}

export default function FinancialLedgerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [initial] = useState(initialState);
  const [accounts, setAccounts] = useState<Account[]>(initial.accounts);
  const [entries, setEntries] = useState<Entry[]>(initial.entries);
  const [draft, setDraft] = useState<Draft>(initial.draft);
  const draftRef = useRef(initial.draft);
  const [ready, setReady] = useState(!initial.error);
  const [cashReady, setCashReady] = useState(initial.cashReady);
  const [cashOpening, setCashOpening] = useState("0");
  const [confirmed, setConfirmed] = useState(false);
  const [shortfallConfirmed, setShortfallConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(initial.error);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initial.notice);
  const [addingAccount, setAddingAccount] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [showAll, setShowAll] = useState(false);

  const refresh = useCallback(() => {
    const nextAccounts = listAccounts();
    const nextEntries = listTransactions();
    const openingReady = hasCashOpeningBalance();
    setAccounts(nextAccounts);
    setEntries(nextEntries);
    setCashReady(openingReady);
    return nextAccounts;
  }, []);

  function initialize() {
    setError(null);
    try {
      const initialAccounts = refresh();
      const saved = loadDraft();
      if (saved) {
        const restored = readDraft(saved);
        draftRef.current = restored;
        setDraft(restored);
        setNotice(
          "Your unfinished entry is ready. Confirm the provider result before saving."
        );
      } else {
        const next = emptyDraft(
          initialAccounts.find(
            (account) =>
              account.id !== "services-cash" && account.id !== "products-cash"
          )?.id
        );
        draftRef.current = next;
        setDraft(next);
      }
      setReady(true);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        try {
          refresh();
        } catch (cause) {
          setError(errorMessage(cause));
        }
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const providers = accounts.filter(
    (account) =>
      account.id !== "services-cash" && account.id !== "products-cash"
  );
  const selectedAccount = providers.find(
    (account) => account.id === draft.accountId
  );
  const servicesCash = accounts.find(
    (account) => account.id === "services-cash"
  );
  let preview: ReturnType<typeof calculateService> | null = null;
  let validationError: string | null = null;
  if (draft.principal.trim()) {
    try {
      const principal = parseMoney(draft.principal);
      if (principal <= 0) throw new Error("Enter an amount greater than zero.");
      preview = calculateService(
        draft.kind,
        principal,
        parseMoney(draft.fee),
        parseMoney(draft.charge),
        draft.feeMode
      );
    } catch (cause) {
      validationError = errorMessage(cause);
    }
  }
  const accountAfter =
    selectedAccount && preview
      ? selectedAccount.balance_centavos + preview.walletDelta
      : null;
  const cashAfter =
    servicesCash && preview
      ? servicesCash.balance_centavos + preview.cashIn - preview.cashOut
      : null;
  const shortfall =
    (accountAfter !== null && accountAfter < 0) ||
    (cashAfter !== null && cashAfter < 0);
  const canSave =
    ready &&
    cashReady &&
    confirmed &&
    !!preview &&
    !!selectedAccount &&
    !saving &&
    (!shortfall || shortfallConfirmed);

  function changeDraft(patch: Partial<Draft>) {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    try {
      saveDraft(JSON.stringify(next));
      setDraftError(null);
    } catch (cause) {
      setDraftError(
        `Draft could not be saved on this device. ${errorMessage(cause)}`
      );
    }
    setConfirmed(false);
    setShortfallConfirmed(false);
    setNotice(null);
    setError(null);
  }

  function addAccount() {
    setError(null);
    try {
      const knownIds = new Set(accounts.map((account) => account.id));
      createAccount(accountName.trim(), parseMoney(openingBalance));
      const nextAccounts = refresh();
      const added = nextAccounts.find((account) => !knownIds.has(account.id));
      if (added) changeDraft({ accountId: added.id });
      setAccountName("");
      setOpeningBalance("0");
      setAddingAccount(false);
      setNotice(
        "Account added. Its balance starts from the amount you entered."
      );
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function confirmCashOpening() {
    setError(null);
    try {
      setCashOpeningBalance(parseMoney(cashOpening));
      refresh();
      setNotice("Opening services cash saved.");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function saveEntry() {
    if (savingRef.current || !canSave || !selectedAccount) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    let committed = false;
    try {
      completeService({
        id: draft.id,
        kind: draft.kind,
        accountId: selectedAccount.id,
        principal: parseMoney(draft.principal),
        fee: parseMoney(draft.fee),
        charge: parseMoney(draft.charge),
        feeMode: draft.feeMode,
        referenceSuffix: draft.referenceSuffix.trim(),
      });
      committed = true;
      setConfirmed(false);
      setShortfallConfirmed(false);
      clearDraft();
      const next = emptyDraft(selectedAccount.id);
      draftRef.current = next;
      setDraft(next);
      setDraftError(null);
      refresh();
      setNotice("Transaction saved on this device.");
    } catch (cause) {
      setError(
        committed
          ? `Transaction was saved, but the screen or draft could not be updated. ${errorMessage(cause)}`
          : `Transaction was not saved. ${errorMessage(cause)}`
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const visibleEntries = showAll ? entries : entries.slice(0, 8);
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 112,
          paddingHorizontal: 20,
        }}
      >
        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text style={styles.brand}>Sukli</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/settings")}
              style={styles.textButton}
            >
              <Text style={styles.link}>Settings</Text>
            </Pressable>
          </View>
          <View style={styles.headingGroup}>
            <Text accessibilityRole="header" style={styles.title}>
              Record a transaction
            </Text>
            <Text style={styles.secondary}>
              Cash, account balances and service fees stay separate.
            </Text>
            <Text style={styles.meta}>
              Local records · check balances and export an encrypted backup at
              closing.
            </Text>
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {draftError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {draftError}
            </Text>
          ) : null}
          {notice ? (
            <Text accessibilityLiveRegion="polite" style={styles.notice}>
              {notice}
            </Text>
          ) : null}
          {!ready ? (
            <Pressable
              accessibilityRole="button"
              onPress={initialize}
              style={styles.secondaryButton}
            >
              <Text style={styles.choiceText}>Retry opening records</Text>
            </Pressable>
          ) : (
            <>
              {!cashReady ? (
                <View style={styles.panel}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    Start with your services cash
                  </Text>
                  <Text style={styles.secondary}>
                    Count the cash reserved for cash in, cash out and load.
                    Enter zero if there is none.
                  </Text>
                  <Field
                    label="Opening services cash (₱)"
                    value={cashOpening}
                    onChangeText={setCashOpening}
                    keyboardType="decimal-pad"
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={confirmCashOpening}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.choiceText}>Confirm opening cash</Text>
                  </Pressable>
                </View>
              ) : null}
              <View style={styles.panel}>
                <Text style={styles.label}>Service</Text>
                <View style={styles.choices}>
                  {kinds.map(({ kind, label }) => (
                    <Pressable
                      key={kind}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: draft.kind === kind }}
                      onPress={() => changeDraft({ kind, feeMode: "extra" })}
                      style={[
                        styles.choice,
                        draft.kind === kind && styles.selectedChoice,
                      ]}
                    >
                      <Text style={styles.choiceText}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.sectionLabel}>
                  <Text style={styles.label}>Provider account</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setAddingAccount((current) => !current)}
                    style={styles.textButton}
                  >
                    <Text style={styles.link}>
                      {addingAccount ? "Close setup" : "Add account"}
                    </Text>
                  </Pressable>
                </View>
                {providers.length ? (
                  <View style={styles.choices}>
                    {providers.map((account) => (
                      <Pressable
                        key={account.id}
                        accessibilityRole="radio"
                        accessibilityLabel={`${account.name}, expected balance ${formatMoney(account.balance_centavos)}`}
                        accessibilityState={{
                          selected: account.id === draft.accountId,
                        }}
                        onPress={() => changeDraft({ accountId: account.id })}
                        style={[
                          styles.accountChoice,
                          account.id === draft.accountId &&
                            styles.selectedChoice,
                        ]}
                      >
                        <Text style={styles.choiceText}>{account.name}</Text>
                        <Text style={styles.accountAmount}>
                          {formatMoney(account.balance_centavos)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.secondary}>
                    Add the account you use for GCash, Maya, MariBank or load.
                  </Text>
                )}
                {addingAccount || !providers.length ? (
                  <View style={styles.setup}>
                    <Field
                      label="Account name"
                      value={accountName}
                      onChangeText={setAccountName}
                      placeholder="For example, GCash Mom"
                      autoCapitalize="words"
                    />
                    <Field
                      label="Current account balance (₱)"
                      value={openingBalance}
                      onChangeText={setOpeningBalance}
                      keyboardType="decimal-pad"
                    />
                    <Pressable
                      accessibilityRole="button"
                      onPress={addAccount}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.choiceText}>Add this account</Text>
                    </Pressable>
                  </View>
                ) : null}
                <Field
                  label={
                    draft.kind === "load"
                      ? "Load amount (₱)"
                      : "Transaction amount (₱)"
                  }
                  value={draft.principal}
                  onChangeText={(principal) => changeDraft({ principal })}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                />
                <View style={styles.fieldColumns}>
                  <View style={styles.flexField}>
                    <Field
                      label="Store service fee (₱)"
                      value={draft.fee}
                      onChangeText={(fee) => changeDraft({ fee })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.flexField}>
                    <Field
                      label="Provider charge (₱)"
                      value={draft.charge}
                      onChangeText={(charge) => changeDraft({ charge })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
                {draft.kind === "cash_out" ? (
                  <View style={styles.field}>
                    <Text style={styles.label}>
                      How is the service fee collected?
                    </Text>
                    <View style={styles.choices}>
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{
                          selected: draft.feeMode === "extra",
                        }}
                        onPress={() => changeDraft({ feeMode: "extra" })}
                        style={[
                          styles.choice,
                          draft.feeMode === "extra" && styles.selectedChoice,
                        ]}
                      >
                        <Text style={styles.choiceText}>
                          Customer pays extra
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{
                          selected: draft.feeMode === "withheld",
                        }}
                        onPress={() => changeDraft({ feeMode: "withheld" })}
                        style={[
                          styles.choice,
                          draft.feeMode === "withheld" && styles.selectedChoice,
                        ]}
                      >
                        <Text style={styles.choiceText}>
                          Deduct from payout
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
                <Field
                  label="Last 4 reference digits (optional)"
                  value={draft.referenceSuffix}
                  onChangeText={(referenceSuffix) =>
                    changeDraft({ referenceSuffix })
                  }
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="0000"
                />
                {validationError ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {validationError}
                  </Text>
                ) : null}
                {preview ? (
                  <View style={styles.preview}>
                    <Text style={styles.panelTitle}>Money to record</Text>
                    {preview.cashIn > 0 ? (
                      <AmountRow
                        label="Cash received"
                        amount={preview.cashIn}
                      />
                    ) : null}
                    {preview.cashOut > 0 ? (
                      <AmountRow
                        label="Cash paid out"
                        amount={preview.cashOut}
                      />
                    ) : null}
                    <AmountRow
                      label={`${selectedAccount?.name ?? "Account"} change`}
                      amount={preview.walletDelta}
                    />
                    {accountAfter !== null ? (
                      <AmountRow
                        label="Expected account balance"
                        amount={accountAfter}
                      />
                    ) : null}
                    {cashAfter !== null && cashReady ? (
                      <AmountRow
                        label="Expected services cash"
                        amount={cashAfter}
                      />
                    ) : null}
                    <AmountRow
                      label="Store service fee earned"
                      amount={parseMoney(draft.fee)}
                    />
                  </View>
                ) : null}
                {shortfall ? (
                  <View style={styles.warning}>
                    <Text style={styles.warningText}>
                      This entry takes an expected balance below zero. A missing
                      entry or opening amount may need investigation.
                    </Text>
                    <Check
                      checked={shortfallConfirmed}
                      onPress={() =>
                        setShortfallConfirmed((current) => !current)
                      }
                      label="Record the completed transaction despite this balance warning."
                    />
                  </View>
                ) : null}
                <Check
                  checked={confirmed}
                  onPress={() => setConfirmed((current) => !current)}
                  label="I checked that the provider transaction succeeded."
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canSave }}
                  disabled={!canSave}
                  onPress={saveEntry}
                  style={[
                    styles.primaryButton,
                    !canSave && styles.disabledButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.primaryButtonText,
                      !canSave && styles.disabledButtonText,
                    ]}
                  >
                    {saving ? "Saving…" : "Save completed transaction"}
                  </Text>
                </Pressable>
                {!cashReady ? (
                  <Text style={styles.secondary}>
                    Confirm your opening services cash before saving.
                  </Text>
                ) : null}
                <Text style={styles.meta}>
                  Recording saves a local entry. It does not send money or check
                  the provider app.
                </Text>
              </View>
              <View style={styles.section}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Expected balances
                </Text>
                <Text style={styles.secondary}>
                  From your opening amounts and saved entries. Check against the
                  cash and provider apps.
                </Text>
                <View style={styles.panel}>
                  {accounts.map((account) => (
                    <AmountRow
                      key={account.id}
                      label={account.name}
                      amount={account.balance_centavos}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.section}>
                <View style={styles.sectionLabel}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    Recent transactions
                  </Text>
                  <Text style={styles.meta}>
                    {entries.length >= 100
                      ? "Latest 100"
                      : `${entries.length} saved`}
                  </Text>
                </View>
                <View style={styles.panel}>
                  {!entries.length ? (
                    <Text style={styles.secondary}>
                      No completed transactions yet.
                    </Text>
                  ) : (
                    visibleEntries.map((entry) => (
                      <View key={entry.id} style={styles.historyRow}>
                        <View style={styles.historyHeading}>
                          <Text style={styles.label}>
                            {kindLabel(entry.kind)} ·{" "}
                            {accounts.find(
                              (account) => account.id === entry.account_id
                            )?.name ?? "Account"}
                          </Text>
                          <Text style={styles.money}>
                            {formatMoney(entry.principal_centavos)}
                          </Text>
                        </View>
                        <Text style={styles.meta}>
                          {new Date(entry.created_at).toLocaleString("en-PH", {
                            timeZone: "Asia/Manila",
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                          {entry.reference_suffix
                            ? ` · Ref …${entry.reference_suffix}`
                            : ""}
                        </Text>
                        <Text style={styles.secondary}>
                          {entry.reversed ? "Corrected · " : ""}Fee{" "}
                          {formatMoney(entry.fee_centavos)} · Cash in{" "}
                          {formatMoney(entry.cash_in_centavos)} · Cash out{" "}
                          {formatMoney(entry.cash_out_centavos)}
                        </Text>
                      </View>
                    ))
                  )}
                  {entries.length > 8 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShowAll((current) => !current)}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.choiceText}>
                        {showAll
                          ? "Show recent 8"
                          : `Show latest ${entries.length} transactions`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </>
          )}
          {ready ? <Operations onChanged={refresh} /> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f3ede2" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", gap: 20 },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  brand: { fontFamily: "Vollkorn_700Bold", color: "#31463a", fontSize: 28 },
  title: { fontFamily: "NotoSans_600SemiBold", fontSize: 24, color: "#2f332f" },
  headingGroup: { gap: 6 },
  body: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 16,
    lineHeight: 24,
    color: "#2f332f",
    flexShrink: 1,
  },
  secondary: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: "#585e57",
  },
  meta: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 12,
    lineHeight: 18,
    color: "#585e57",
    flexShrink: 1,
  },
  label: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 14,
    lineHeight: 21,
    color: "#2f332f",
    flexShrink: 1,
  },
  panel: { backgroundColor: "#fffaf2", borderRadius: 10, padding: 16, gap: 16 },
  panelTitle: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 16,
    color: "#2f332f",
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: "center",
    backgroundColor: "#fffaf2",
    borderWidth: 1,
    borderColor: "#bcc2ba",
    borderRadius: 6,
  },
  selectedChoice: {
    backgroundColor: "#e5eae2",
    borderColor: "#31463a",
    borderWidth: 2,
  },
  choiceText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 14,
    color: "#2f332f",
  },
  accountChoice: {
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
    backgroundColor: "#fffaf2",
    borderWidth: 1,
    borderColor: "#bcc2ba",
    borderRadius: 6,
  },
  accountAmount: {
    fontFamily: "NotoSans_400Regular",
    fontSize: 13,
    color: "#585e57",
    fontVariant: ["tabular-nums"],
  },
  sectionLabel: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  textButton: { minHeight: 48, justifyContent: "center", paddingLeft: 8 },
  link: { fontFamily: "NotoSans_600SemiBold", fontSize: 14, color: "#31463a" },
  field: { gap: 8 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: "#b3b9b0",
    borderRadius: 6,
    backgroundColor: "#ffffff",
    color: "#2f332f",
    fontFamily: "NotoSans_400Regular",
    fontSize: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontVariant: ["tabular-nums"],
  },
  fieldColumns: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  flexField: { flexGrow: 1, flexBasis: 180 },
  setup: { padding: 12, gap: 16, backgroundColor: "#f0f1eb", borderRadius: 6 },
  secondaryButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#b3b9b0",
    borderRadius: 6,
  },
  preview: {
    gap: 12,
    padding: 14,
    backgroundColor: "#edf0e8",
    borderRadius: 6,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 16,
  },
  money: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 16,
    color: "#2f332f",
    fontVariant: ["tabular-nums"],
    textAlign: "right",
  },
  confirmation: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  checkbox: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: "#5d685b",
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#31463a", borderColor: "#31463a" },
  checkmark: { color: "#ffffff", fontSize: 20 },
  confirmationText: {
    flex: 1,
    fontFamily: "NotoSans_500Medium",
    fontSize: 14,
    lineHeight: 21,
    color: "#2f332f",
  },
  primaryButton: {
    minHeight: 56,
    borderRadius: 6,
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#31463a",
  },
  disabledButton: { backgroundColor: "#dce1d8" },
  primaryButtonText: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 16,
    textAlign: "center",
    color: "#fffaf2",
  },
  disabledButtonText: { color: "#414a3d" },
  warning: { padding: 12, gap: 8, backgroundColor: "#fff3d7", borderRadius: 6 },
  warningText: {
    fontFamily: "NotoSans_500Medium",
    fontSize: 14,
    lineHeight: 21,
    color: "#6b4c12",
  },
  error: {
    fontFamily: "NotoSans_500Medium",
    fontSize: 14,
    lineHeight: 21,
    color: "#8d2622",
    backgroundColor: "#ffedea",
    padding: 12,
    borderRadius: 6,
  },
  notice: {
    fontFamily: "NotoSans_500Medium",
    fontSize: 14,
    lineHeight: 21,
    color: "#253e2c",
    backgroundColor: "#e5eae2",
    padding: 12,
    borderRadius: 6,
  },
  section: { gap: 12 },
  sectionTitle: {
    fontFamily: "NotoSans_600SemiBold",
    fontSize: 20,
    color: "#2f332f",
    flexShrink: 1,
  },
  historyRow: {
    gap: 6,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e8e5db",
  },
  historyHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "baseline",
  },
});
