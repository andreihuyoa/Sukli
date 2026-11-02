import { useState } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { formatMoneyInput } from "@/lib/finance/calculations";
import { theme as t } from "./theme";
// Keep selection under native TextInput control while editing. Group on blur.
export function MoneyInput({
  label,
  value,
  onChangeText,
  ...props
}: TextInputProps & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{ fontSize: 14, fontFamily: "NotoSans_500Medium", color: t.ink }}
      >
        {label}
      </Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        keyboardType="decimal-pad"
        value={focused ? value : formatMoneyInput(value)}
        onChangeText={onChangeText}
        onFocus={(e) => {
          // Preserve the displayed characters on focus so a tapped caret does not shift.
          onChangeText(formatMoneyInput(value));
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          onChangeText(formatMoneyInput(value));
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            minHeight: 52,
            padding: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: focused ? t.green : t.line,
            backgroundColor: t.surface,
            fontSize: 18,
            color: t.ink,
            fontVariant: ["tabular-nums"],
          },
          props.style,
        ]}
      />
    </View>
  );
}
