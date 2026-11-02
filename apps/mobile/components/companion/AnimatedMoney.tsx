import Animated, {
  FadeInDown,
  FadeOutUp,
  ReduceMotion,
} from "react-native-reanimated";
import { View, type TextStyle, type StyleProp } from "react-native";
import { formatMoney } from "@/lib/finance/calculations";
// Cross through the slot only when committed data changes; never count through false balances.
export function AnimatedMoney({
  value,
  style,
}: {
  value: number;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <View
      style={{ overflow: "hidden" }}
      accessible
      accessibilityLabel={formatMoney(value)}
    >
      <Animated.Text
        key={value}
        entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
        exiting={FadeOutUp.duration(140).reduceMotion(ReduceMotion.System)}
        style={style}
      >
        {formatMoney(value)}
      </Animated.Text>
    </View>
  );
}
