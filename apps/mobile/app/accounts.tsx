import { useState } from "react";
import { Alert, Text, TextInput, View, ScrollView } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react-native";
import {
  listAccounts,
  createAccount,
  updateAccount,
} from "@/lib/finance/repository";
import { formatMoney, parseMoney } from "@/lib/finance/calculations";
import { createLocalId } from "@/lib/db/id";
import { MotionPressable, Sheet, Notice } from "@/components/companion/Motion";
import { MoneyInput } from "@/components/companion/MoneyInput";
import { theme as t } from "@/components/companion/theme";
export default function Accounts() {
  const inset = useSafeAreaInsets();
  const [accounts, setAccounts] = useState(listAccounts);
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [operationId, setOperationId] = useState(createLocalId);
  const account = accounts.find((a) => a.id === selected);
  const cash = selected === "services-cash" || selected === "products-cash";
  function open(id: string) {
    setSelected(id);
    const a = accounts.find((row) => row.id === id);
    setName(a?.name ?? "");
    setAmount(a ? (a.balance_centavos / 100).toFixed(2) : "");
    setReason("");
    setError("");
    setOperationId(createLocalId());
  }
  function save() {
    try {
      if (!cash && (!name.trim() || name.trim().length > 80))
        throw new Error("Account name must contain 1–80 characters.");
      if (selected === "new") {
        createAccount(name, parseMoney(amount));
      } else if (account) {
        const observed = parseMoney(amount);
        if (observed !== account.balance_centavos) {
          if (!reason.trim())
            throw new Error("Add a reason for this balance correction.");
          Alert.alert(
            "Record balance correction?",
            `Expected ${formatMoney(account.balance_centavos)}. Counted ${formatMoney(observed)}. The difference will be recorded in history.`,
            [
              { text: "Cancel", style: "cancel" },
              { text: "Record correction", onPress: () => commit(observed) },
            ]
          );
          return;
        }
        updateAccount({
          id: operationId,
          accountId: account.id,
          name,
          observed,
          note: reason,
        });
      }
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }
  function commit(observed: number) {
    try {
      updateAccount({
        id: operationId,
        accountId: account!.id,
        name,
        observed,
        note: reason,
      });
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }
  function finish() {
    setAccounts(listAccounts());
    setSelected(null);
    setNotice("Account saved.");
  }
  const field = {
    minHeight: 52,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: t.line,
    backgroundColor: t.surface,
    fontSize: 16,
    color: t.ink,
  };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{
        padding: 20,
        paddingTop: inset.top + 12,
        gap: 18,
        paddingBottom: 40,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <MotionPressable
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={{ padding: 10 }}
        >
          <ChevronLeft color={t.ink} />
        </MotionPressable>
        <Text
          accessibilityRole="header"
          style={{
            fontSize: 24,
            fontFamily: "NotoSans_700Bold",
            color: t.ink,
            flex: 1,
          }}
        >
          Accounts
        </Text>
        <MotionPressable
          accessibilityLabel="Add account"
          onPress={() => open("new")}
          style={{ padding: 12 }}
        >
          <Plus color={t.green} />
        </MotionPressable>
      </View>
      <Notice message={notice} onDismiss={() => setNotice("")} />
      {accounts.map((a) => (
        <MotionPressable
          key={a.id}
          onPress={() => open(a.id)}
          style={{
            backgroundColor: t.surface,
            padding: 20,
            borderRadius: 18,
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ flex: 1, fontSize: 16, color: t.ink }}>{a.name}</Text>
          <Text style={{ color: t.ink, fontVariant: ["tabular-nums"] }}>
            {formatMoney(a.balance_centavos)}
          </Text>
          <ChevronRight color={t.muted} size={18} />
        </MotionPressable>
      ))}
      <Sheet
        visible={selected !== null}
        title={selected === "new" ? "Add account" : "Account details"}
        onClose={() => setSelected(null)}
      >
        <Text style={{ color: t.ink }}>Account name</Text>
        <TextInput
          accessibilityLabel="Account name"
          value={name}
          onChangeText={setName}
          editable={!cash}
          autoFocus
          style={field}
        />
        <MoneyInput
          label={
            selected === "new" ? "Starting balance (₱)" : "Counted balance (₱)"
          }
          value={amount}
          onChangeText={setAmount}
        />
        {account ? (
          <>
            <Text style={{ color: t.muted }}>
              Expected {formatMoney(account.balance_centavos)}. Corrections are
              recorded in history.
            </Text>
            <TextInput
              accessibilityLabel="Reason for correction"
              placeholder="Reason for correction"
              value={reason}
              onChangeText={setReason}
              style={field}
            />
          </>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: t.danger }}>
            {error}
          </Text>
        ) : null}
        <MotionPressable
          onPress={save}
          style={{ padding: 18, borderRadius: 16, backgroundColor: t.green }}
        >
          <Text style={{ textAlign: "center", color: "white", fontSize: 16 }}>
            Save account
          </Text>
        </MotionPressable>
      </Sheet>
    </ScrollView>
  );
}
