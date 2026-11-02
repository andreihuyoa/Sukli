import { useEffect } from "react";
import Svg, { Path } from "react-native-svg";
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { theme } from "./theme";
const AnimatedPath = Animated.createAnimatedComponent(Path);
// A single completion stroke, no repeating animation or delayed interaction.
export function CompletionGlyph() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(
      withTiming(1, { duration: 280, reduceMotion: ReduceMotion.System })
    );
  }, [progress]);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: 24 * (1 - progress.get()),
  }));
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
      <AnimatedPath
        animatedProps={props}
        d="M5 12l4 4L19 6"
        stroke={theme.green}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={24}
      />
    </Svg>
  );
}
