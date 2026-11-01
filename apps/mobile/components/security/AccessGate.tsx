import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Pressable, Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
export const LOCK_SETTING = "sukli-device-lock";
export async function authenticate(): Promise<void> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock Sukli",
    disableDeviceFallback: false,
  });
  if (!result.success)
    throw new Error("Device authentication was not completed.");
}
export function AccessGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(true);
  const [error, setError] = useState("");
  const hiddenAt = useRef<number | null>(null);
  const enabled = useRef(false);
  const unlocked = useRef(false);
  const unlock = useCallback(async () => {
    try {
      enabled.current =
        (await SecureStore.getItemAsync(LOCK_SETTING)) === "true";
      if (enabled.current) await authenticate();
      unlocked.current = true;
      setError("");
      setLocked(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to unlock.");
    }
  }, []);
  useEffect(() => {
    // SecureStore hydration and OS authentication are asynchronous external operations.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void unlock();
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        if (hiddenAt.current === null) hiddenAt.current = Date.now();
        if (enabled.current) setLocked(true);
      } else {
        const elapsed =
          hiddenAt.current === null ? 0 : Date.now() - hiddenAt.current;
        hiddenAt.current = null;
        if (unlocked.current && elapsed < 5 * 60 * 1000) setLocked(false);
        else {
          unlocked.current = false;
          setLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, [unlock]);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} pointerEvents={locked ? "none" : "auto"}>
        {children}
      </View>
      {locked ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            justifyContent: "center",
            padding: 24,
            gap: 20,
            backgroundColor: "#fff",
          }}
        >
          <Text style={{ fontSize: 26 }}>Sukli is locked</Text>
          {error ? <Text>{error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => void unlock()}
            style={{ padding: 18, backgroundColor: "#e5e7eb" }}
          >
            <Text>Unlock with device security</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
