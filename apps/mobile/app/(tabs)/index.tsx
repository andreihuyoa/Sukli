import { AnimatedMoney } from "@/components/companion/AnimatedMoney";
import { useCallback, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { Settings, ChevronRight, ArrowRight } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CompanionMark, MotionPressable } from "@/components/companion/Motion";
import { theme as t } from "@/components/companion/theme";
import {
  dailySummary,
  listAccounts,
  listCloses,
} from "@/lib/finance/repository";
import { businessDate, formatMoney } from "@/lib/finance/calculations";
import { retailStore } from "@/lib/retail/repository";
function snapshot() {
  const day = businessDate(Date.now());
  return {
    accounts: listAccounts(),
    services: dailySummary(day),
    retail: retailStore().summary(day),
    closed: listCloses().some((c) => c.business_date === day),
  };
}
export default function Today() {
  const inset = useSafeAreaInsets();
  const [data, setData] = useState(snapshot);
  useFocusEffect(
    useCallback(() => {
      setData(snapshot());
    }, [])
  );
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{
        padding: 20,
        paddingTop: inset.top + 16,
        gap: 24,
        paddingBottom: 32,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <CompanionMark />
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: "NotoSans_700Bold",
              fontSize: 24,
              color: t.ink,
            }}
          >
            Sukli
          </Text>
          <Text style={{ color: t.muted }}>
            {data.closed ? "Day closed" : "Ready for the day"}
          </Text>
        </View>
        <MotionPressable
          accessibilityLabel="Settings"
          accessibilityRole="button"
          onPress={() => router.push("/settings")}
          style={{ padding: 12 }}
        >
          <Settings color={t.ink} />
        </MotionPressable>
      </View>
      <View
        style={{
          padding: 22,
          borderRadius: 24,
          backgroundColor: t.mint,
          gap: 18,
        }}
      >
        <Text style={{ fontSize: 16, color: t.ink }}>Product sales today</Text>
        <AnimatedMoney
          value={data.retail.sales_centavos}
          style={{
            fontFamily: "NotoSans_700Bold",
            fontSize: 34,
            color: t.ink,
            fontVariant: ["tabular-nums"],
          }}
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ color: t.muted }}>Service fees earned</Text>
          <Text style={{ color: t.ink, fontWeight: "600" }}>
            {formatMoney(data.services.fees)}
          </Text>
        </View>
      </View>
      <MotionPressable
        onPress={() => router.navigate("/sales")}
        style={{
          backgroundColor: t.green,
          padding: 18,
          borderRadius: 18,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Text
          style={{
            color: "white",
            fontSize: 18,
            fontFamily: "NotoSans_600SemiBold",
          }}
        >
          Start a sale
        </Text>
        <ArrowRight color="white" />
      </MotionPressable>
      <View style={{ gap: 12 }}>
        <Text
          accessibilityRole="header"
          style={{
            fontSize: 20,
            fontFamily: "NotoSans_600SemiBold",
            color: t.ink,
          }}
        >
          Store balances
        </Text>
        {data.accounts.map((a) => (
          <MotionPressable
            key={a.id}
            onPress={() => router.push("/accounts")}
            style={{
              backgroundColor: t.surface,
              padding: 18,
              borderRadius: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text style={{ flex: 1, color: t.ink, fontSize: 16 }}>
              {a.name}
            </Text>
            <Text
              style={{
                fontFamily: "NotoSans_600SemiBold",
                color: a.balance_centavos < 0 ? t.danger : t.ink,
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatMoney(a.balance_centavos)}
            </Text>
            <ChevronRight color={t.muted} size={18} />
          </MotionPressable>
        ))}
      </View>
      <MotionPressable
        onPress={() => router.navigate("/activity")}
        style={{ padding: 18, backgroundColor: t.surface, borderRadius: 16 }}
      >
        <Text
          style={{
            color: t.green,
            fontSize: 16,
            fontFamily: "NotoSans_600SemiBold",
          }}
        >
          {data.closed ? "Review closing" : "Check balances & close day"}
        </Text>
      </MotionPressable>
    </ScrollView>
  );
}
