import { CompletionGlyph } from "./CompletionGlyph";
import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type PressableProps,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { X } from "lucide-react-native";
import { theme as t } from "./theme";
export const motion = {
  quick: 140,
  state: 220,
  spring: {
    damping: 24,
    stiffness: 270,
    mass: 0.8,
    reduceMotion: ReduceMotion.System,
  },
};
export function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduced(v);
    });
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
export function MotionPressable({
  children,
  onPressIn,
  onPressOut,
  ...props
}: PressableProps) {
  const y = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }],
  }));
  return (
    <Animated.View style={animated}>
      <Pressable
        accessibilityRole="button"
        {...props}
        onPressIn={(e) => {
          y.set(
            withTiming(2, {
              duration: motion.quick,
              reduceMotion: ReduceMotion.System,
            })
          );
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          y.set(withSpring(0, motion.spring));
          onPressOut?.(e);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
export function Sheet({
  visible,
  title,
  error,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  error?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const reduced = useSystemReducedMotion();
  return (
    <Modal
      visible={visible}
      presentationStyle="pageSheet"
      animationType={reduced ? "none" : "slide"}
      onRequestClose={onClose}
      allowSwipeDismissal
      onDismiss={onClose}
    >
      <KeyboardAvoidingView
        accessibilityViewIsModal
        style={{ flex: 1, backgroundColor: t.bg }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={{
            padding: 20,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: "NotoSans_700Bold",
              fontSize: 22,
              color: t.ink,
              flex: 1,
            }}
          >
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={8}
            style={{ padding: 12 }}
          >
            <X size={22} color={t.ink} />
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, paddingBottom: 48, gap: 18 }}
        >
          {error ? (
            <Text
              accessibilityRole="alert"
              style={{ color: t.danger, fontSize: 16 }}
            >
              {error}
            </Text>
          ) : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Notice({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return message ? (
    <View
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: t.mint,
        padding: 14,
        borderRadius: 14,
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
      }}
    >
      <CompletionGlyph key={message} />
      <Text style={{ flex: 1, color: t.ink, fontSize: 14 }}>{message}</Text>
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          accessibilityLabel="Dismiss message"
          hitSlop={12}
        >
          <X size={18} color={t.ink} />
        </Pressable>
      ) : null}
    </View>
  ) : null;
}
export function CompanionMark() {
  return (
    <View
      accessible
      accessibilityLabel="Sukli companion"
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: t.mint,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View style={{ flexDirection: "row", gap: 9 }}>
        <View
          style={{
            width: 4,
            height: 5,
            borderRadius: 2,
            backgroundColor: t.ink,
          }}
        />
        <View
          style={{
            width: 4,
            height: 5,
            borderRadius: 2,
            backgroundColor: t.ink,
          }}
        />
      </View>
      <View
        style={{
          width: 13,
          height: 6,
          borderBottomWidth: 2,
          borderColor: t.ink,
          borderRadius: 8,
          marginTop: 3,
        }}
      />
    </View>
  );
}
