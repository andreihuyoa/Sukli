import { Operations } from "@/components/finance/Operations";
import { ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme as t } from "@/components/companion/theme";
export default function Activity() {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{
        padding: 20,
        paddingTop: inset.top + 16,
        paddingBottom: 40,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: "NotoSans_700Bold",
          fontSize: 26,
          color: t.ink,
          marginBottom: 16,
        }}
      >
        Activity & closing
      </Text>
      <Operations />
    </ScrollView>
  );
}
