import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { motion } from "./Motion";
import { theme as t } from "./theme";
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const cell = width / options.length;
  useEffect(() => {
    x.set(withSpring(index * cell, motion.spring));
  }, [index, cell, x]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 8)}
      style={{
        padding: 4,
        backgroundColor: t.mint,
        borderRadius: 16,
        flexDirection: "row",
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: 4,
            top: 4,
            bottom: 4,
            width: cell,
            backgroundColor: t.surface,
            borderRadius: 12,
          },
          style,
        ]}
      />
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === o.value }}
          onPress={() => onChange(o.value)}
          style={{
            flex: 1,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontFamily:
                value === o.value
                  ? "NotoSans_600SemiBold"
                  : "NotoSans_400Regular",
              color: t.ink,
              fontSize: 14,
            }}
          >
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
