import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AppState,
  Pressable,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { createLocalId } from "@/lib/db/id";
import { MoneyInput } from "@/components/companion/MoneyInput";
import { theme } from "@/components/companion/theme";
import {
  formatMoney,
  parseMoney,
  businessDate,
  type ServiceKind,
} from "@/lib/finance/calculations";
import {
  closeDay,
  dailySummary,
  listAccounts,
  listChecks,
  listCloses,
  listOperations,
  listTransactions,
  recordBalanceCheck,
  reverseService,
  transfer,
} from "@/lib/finance/repository";

type Props = { onChanged?: () => void };
export function Operations({ onChanged }: Props) {
  const [, setVersion] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setVersion((v) => v + 1);
    }, [])
  );
  const [mode, setMode] = useState<"transfer" | "check" | "close" | "history">(
    "check"
  );
  const [from, setFrom] = useState("services-cash"),
    [to, setTo] = useState("");
  const [amount, setAmount] = useState(""),
    [note, setNote] = useState("");
  const [observed, setObserved] = useState<Record<string, string>>({});
  const [adjust, setAdjust] = useState(false),
    [message, setMessage] = useState("");
  const [date, setDate] = useState(""),
    [filter, setFilter] = useState(""),
    [page, setPage] = useState(0);
  const [serviceType, setServiceType] = useState<ServiceKind | "">("");
  const accounts = listAccounts();
  const closes = listCloses();
  const [today, setToday] = useState(() => businessDate(Date.now()));
  useEffect(() => {
    const update = () => setToday(businessDate(Date.now()));
    const interval = setInterval(update, 30000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);
  const closed = closes.some((c) => c.business_date === today);
  const summary = dailySummary(today);
  let history: ReturnType<typeof listTransactions> = [];
  let historyError = "";
  try {
    history = listTransactions({
      from: date || undefined,
      to: date || undefined,
      accountId: filter || undefined,
      kind: serviceType || undefined,
      offset: page * 20,
      limit: 20,
    });
  } catch (e) {
    historyError = e instanceof Error ? e.message : "History could not load.";
  }
  function run(fn: () => void) {
    try {
      fn();
      setMessage("Saved on this device.");
      setVersion((v) => v + 1);
      onChanged?.();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save.");
    }
  }
  function confirm(title: string, body: string, fn: () => void) {
    Alert.alert(title, body, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", onPress: () => run(fn) },
    ]);
  }
  function accountChoices(
    value: string,
    onChoose: (id: string) => void,
    all = false
  ) {
    return (
      <View style={s.choices}>
        {all ? (
          <Button
            label="All accounts"
            selected={!value}
            onPress={() => onChoose("")}
          />
        ) : null}
        {accounts.map((a) => (
          <Button
            key={a.id}
            label={a.name}
            selected={value === a.id}
            onPress={() => onChoose(a.id)}
          />
        ))}
      </View>
    );
  }
  return (
    <View style={s.panel}>
      <Text style={s.title}>Check and manage money</Text>
      <View style={s.row}>
        <Text style={s.label}>Daily service summary · {today}</Text>
        <Text style={s.body}>
          All service accounts, net of corrections posted today. History filters
          below do not change these totals.
        </Text>
        {[
          [
            "Net service principal handled (not revenue)",
            formatMoney(summary.principal),
          ],
          ["Net store fees", formatMoney(summary.fees)],
          ["Net provider charges", formatMoney(summary.charges)],
          ["Net service earnings", formatMoney(summary.netFees)],
          ["Net service entry count", summary.count.toLocaleString("en-PH")],
        ].map(([label, value]) => (
          <View key={label} style={s.summaryRow}>
            <Text style={[s.body, s.summaryLabel]}>{label}</Text>
            <Text style={s.money}>{value}</Text>
          </View>
        ))}
        <Text style={s.body}>
          A correction to an older entry can make today’s net figures negative.
          Transfers and balance adjustments are excluded from service income.
        </Text>
      </View>
      <View style={s.choices}>
        {(["check", "transfer", "close", "history"] as const).map((m) => (
          <Button
            key={m}
            label={
              {
                check: "Check balance",
                transfer: "Move money",
                close: "Close day",
                history: "History",
              }[m]
            }
            selected={m === mode}
            onPress={() => {
              setMode(m);
              setMessage("");
            }}
          />
        ))}
      </View>
      {message ? (
        <Text accessibilityLiveRegion="polite" style={s.message}>
          {message}
        </Text>
      ) : null}
      {closed ? (
        <Text style={s.message}>
          Today is closed. Its counts are preserved. New money records can be
          posted on the next business day.
        </Text>
      ) : null}
      {mode === "transfer" ? (
        <>
          <Text style={s.label}>From account</Text>
          {accountChoices(from, setFrom)}
          <Text style={s.label}>To account</Text>
          {accountChoices(to, setTo)}
          <MoneyInput
            label="Amount moved (₱)"
            value={amount}
            onChangeText={setAmount}
          />
          <Input label="Transfer note" value={note} onChange={setNote} />
          <Text style={s.body}>
            Record a transfer you have already completed. Transfers are not
            sales or fees.
          </Text>
          <Button
            label="Record completed transfer"
            disabled={closed}
            onPress={() =>
              confirm(
                "Record this transfer?",
                "This only records money moved between your accounts. It does not transfer money in a provider app.",
                () => {
                  transfer({
                    id: createLocalId(),
                    from,
                    to,
                    amount: parseMoney(amount),
                    note,
                  });
                  setAmount("");
                  setNote("");
                }
              )
            }
          />
        </>
      ) : null}
      {mode === "check" ? (
        <>
          <Text style={s.label}>Account to check</Text>
          {accountChoices(from, setFrom)}
          <Text style={s.money}>
            Expected{" "}
            {formatMoney(
              accounts.find((a) => a.id === from)?.balance_centavos ?? 0
            )}
          </Text>
          <MoneyInput
            label="Observed balance (₱)"
            value={amount}
            onChangeText={setAmount}
          />
          <Input
            label="Check note / explanation of difference"
            value={note}
            onChange={setNote}
          />
          <Button
            label={
              adjust
                ? "✓ Carry observed amount forward"
                : "Keep expected balance unchanged"
            }
            selected={adjust}
            onPress={() => setAdjust(!adjust)}
          />
          <Text style={s.body}>
            {adjust
              ? "A difference creates a labelled reconciliation adjustment. The original expected and observed amounts remain in history."
              : "A check records the difference without changing your expected balance."}
          </Text>
          <Button
            label="Save balance check"
            disabled={closed}
            onPress={() =>
              confirm(
                "Save balance check?",
                adjust
                  ? "Any difference will be added as an explicit adjustment."
                  : "Expected balances will remain unchanged.",
                () => {
                  recordBalanceCheck({
                    id: createLocalId(),
                    accountId: from,
                    observed: parseMoney(amount),
                    adjust,
                    note,
                  });
                  setAmount("");
                  setNote("");
                  setAdjust(false);
                }
              )
            }
          />
          {listChecks()
            .slice(0, 5)
            .map((c) => (
              <View key={c.id} style={s.row}>
                <Text style={s.label}>
                  {accounts.find((a) => a.id === c.account_id)?.name} ·{" "}
                  {c.business_date}
                </Text>
                <Text style={s.body}>
                  Expected {formatMoney(c.expected_centavos)} · observed{" "}
                  {formatMoney(c.observed_centavos)}
                </Text>
                <Text style={s.body}>
                  Difference {formatMoney(c.difference_centavos)}
                  {c.adjusted ? " · carried forward" : " · not adjusted"}
                </Text>
                <Text style={s.body}>{c.note}</Text>
              </View>
            ))}
        </>
      ) : null}
      {mode === "close" ? (
        <>
          <Text style={s.body}>
            Count Services Cash and check every provider account. Closing locks
            new records for today, so finish recording all transactions first.
            Differences stay visible and are not automatically adjusted.
          </Text>
          {accounts.map((a) => (
            <View key={a.id}>
              <Text style={s.money}>
                {a.name} · expected {formatMoney(a.balance_centavos)}
              </Text>
              <MoneyInput
                label={`${a.name}: observed amount (₱)`}
                value={observed[a.id] ?? ""}
                onChangeText={(v) => setObserved((p) => ({ ...p, [a.id]: v }))}
              />
            </View>
          ))}
          <Input label="Closing note" value={note} onChange={setNote} />
          <Button
            label="Confirm and close today"
            disabled={closed}
            onPress={() =>
              confirm(
                "Close today?",
                "Check every amount. This preserves the counts and prevents more entries today. Differences will not be hidden or automatically corrected.",
                () =>
                  closeDay({
                    id: createLocalId(),
                    note,
                    checks: accounts.map((a) => ({
                      accountId: a.id,
                      observed: parseMoney(observed[a.id] ?? ""),
                      adjust: false,
                      note,
                    })),
                  })
              )
            }
          />
          {closes.slice(0, 5).map((c) => (
            <Text key={c.id} style={s.body}>
              Closed {c.business_date} · {c.note}
            </Text>
          ))}
        </>
      ) : null}
      {mode === "history" ? (
        <>
          <Input
            label="Posting date (YYYY-MM-DD; blank for all)"
            value={date}
            onChange={(v) => {
              setDate(v);
              setPage(0);
            }}
          />
          {accountChoices(
            filter,
            (id) => {
              setFilter(id);
              setPage(0);
            },
            true
          )}
          <Text style={s.label}>Service type</Text>
          <View style={s.choices}>
            {(
              [
                ["", "All services"],
                ["cash_in", "Cash in"],
                ["cash_out", "Cash out"],
                ["load", "Load"],
              ] as const
            ).map(([kind, label]) => (
              <Button
                key={kind}
                label={label}
                selected={serviceType === kind}
                onPress={() => {
                  setServiceType(kind);
                  setPage(0);
                }}
              />
            ))}
          </View>
          {historyError ? <Text style={s.message}>{historyError}</Text> : null}
          {!history.length && !historyError ? (
            <Text style={s.body}>No transactions in this view.</Text>
          ) : null}
          {history.map((e) => (
            <View key={e.id} style={s.row}>
              <Text style={s.label}>
                {e.kind.replace("_", " ")} · {formatMoney(e.principal_centavos)}
                {e.reversed ? " · corrected" : ""}
              </Text>
              <Text style={s.body}>
                {accounts.find((a) => a.id === e.account_id)?.name} ·{" "}
                {new Date(e.occurred_at).toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                })}
              </Text>
              <Text style={s.body}>
                Fee {formatMoney(e.fee_centavos)} · provider charge{" "}
                {formatMoney(e.charge_centavos)}
              </Text>
              <Text style={s.body}>
                Expected after entry: account{" "}
                {formatMoney(e.account_balance_after_centavos)} · services cash{" "}
                {formatMoney(e.cash_balance_after_centavos)}
              </Text>
              {e.reference_suffix ? (
                <Text style={s.body}>Reference …{e.reference_suffix}</Text>
              ) : null}
              {!e.reversed ? (
                <Button
                  label="Reverse a recording mistake"
                  disabled={closed}
                  onPress={() => {
                    if (!note.trim()) {
                      setMessage("Enter a correction reason below first.");
                      return;
                    }
                    confirm(
                      "Reverse this recorded entry?",
                      "This creates opposite ledger movements and preserves the original. It does not refund or reverse the actual provider transaction. Record the correct replacement separately.",
                      () =>
                        reverseService({
                          id: createLocalId(),
                          originalId: e.id,
                          note,
                        })
                    );
                  }}
                />
              ) : null}
            </View>
          ))}
          <Input label="Correction reason" value={note} onChange={setNote} />
          <View style={s.choices}>
            <Button
              label="Previous 20"
              disabled={page === 0}
              onPress={() => setPage((p) => Math.max(0, p - 1))}
            />
            <Text style={s.body}>Page {page + 1}</Text>
            <Button
              label="Next 20"
              disabled={history.length < 20}
              onPress={() => setPage((p) => p + 1)}
            />
          </View>
          <Text style={s.label}>Other money records</Text>
          {listOperations()
            .slice(0, 10)
            .map((o) => (
              <Text key={o.id} style={s.body}>
                {o.business_date} · {o.kind.replace("_", " ")} · {o.note}
              </Text>
            ))}
        </>
      ) : null}
    </View>
  );
}
function Button({
  label,
  onPress,
  selected = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.button, selected && s.selected, disabled && s.disabled]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Input({
  label,
  value,
  onChange,
  numeric = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  numeric?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? "decimal-pad" : "default"}
        style={s.input}
      />
    </View>
  );
}
const s = StyleSheet.create({
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "baseline",
  },
  summaryLabel: { flex: 1 },
  panel: {
    gap: 16,
    padding: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
  },
  title: { fontSize: 22, fontFamily: "NotoSans_600SemiBold", color: theme.ink },
  label: { fontSize: 15, fontFamily: "NotoSans_600SemiBold", color: theme.ink },
  body: { fontSize: 15, lineHeight: 22, color: theme.muted },
  money: { fontSize: 17, fontVariant: ["tabular-nums"], color: theme.ink },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    padding: 12,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
  },
  buttonText: { fontSize: 15, color: theme.ink },
  selected: { backgroundColor: theme.mint, borderColor: theme.green },
  disabled: { opacity: 0.5 },
  field: { gap: 8 },
  input: {
    minHeight: 48,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    fontSize: 17,
    color: theme.ink,
  },
  message: { fontSize: 15, lineHeight: 22, color: theme.danger },
  row: {
    gap: 8,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: "#e1e5df",
  },
});
