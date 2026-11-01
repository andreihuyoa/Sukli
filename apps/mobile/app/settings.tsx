import { router } from "expo-router";
import { useContext, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { ScreenShell } from "@/components/ui/ScreenShell";
import { authenticate, LOCK_SETTING } from "@/components/security/AccessGate";
import {
  exportBackup,
  recoveryKey,
  restoreBackup,
} from "@/lib/recovery/backup";
import { RecoveryContext } from "@/lib/recovery/context";

export default function SettingsScreen() {
  const reset = useContext(RecoveryContext);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");
  const [restoreKey, setRestoreKey] = useState("");
  const [savedKey, setSavedKey] = useState(false);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  }
  const button = (label: string, task: () => void) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={task}
      style={{
        minHeight: 52,
        padding: 14,
        borderWidth: 1,
        borderColor: "#9ca3af",
        borderRadius: 8,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <Text style={{ fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
  return (
    <View className="flex-1 bg-background">
      <ScreenShell withHeaderOffset={false}>
        <View style={{ gap: 16 }}>
          {button("Back to record", () => router.back())}
          <Text style={{ fontSize: 24 }}>Settings and recovery</Text>
          <Text>
            Records work offline on this device. Export an encrypted backup
            every closing day. Sharing a file does not confirm it reached
            off-phone storage.
          </Text>
          {message ? <Text accessibilityRole="alert">{message}</Text> : null}
          <Text style={{ fontSize: 20 }}>Device access protection</Text>
          <Text>
            Use your device passcode or biometrics. Short switches to wallet
            apps remain unlocked; returning after five minutes requires
            authentication.
          </Text>
          {button(
            "Enable device lock",
            () =>
              void run(async () => {
                await authenticate();
                await SecureStore.setItemAsync(LOCK_SETTING, "true");
                reset();
              })
          )}
          {button(
            "Disable device lock",
            () =>
              void run(async () => {
                await authenticate();
                await SecureStore.deleteItemAsync(LOCK_SETTING);
                reset();
              })
          )}
          <Text style={{ fontSize: 20 }}>Encrypted backup</Text>
          <Text>
            Save the recovery key separately from this phone and your backup
            files. Losing it makes the encrypted backup unrecoverable.
          </Text>
          {button(
            "Show my recovery key",
            () =>
              void run(async () => {
                await authenticate();
                setKey(await recoveryKey());
              })
          )}
          {key ? (
            <>
              <Text
                selectable
                style={{ fontFamily: "monospace", fontSize: 16 }}
              >
                {key}
              </Text>
              {button(
                savedKey
                  ? "Recovery key saved separately ✓"
                  : "I saved this key off the phone",
                () => setSavedKey(true)
              )}
            </>
          ) : null}
          {button(
            "Export encrypted backup",
            () =>
              void run(async () => {
                if (!savedKey)
                  throw new Error(
                    "Show and save your recovery key off this phone first."
                  );
                await authenticate();
                await exportBackup();
                setMessage(
                  "Backup sharing finished. Verify the file is saved off this phone; cancellation does not create an off-phone backup."
                );
              })
          )}
          <Text style={{ fontSize: 20 }}>Restore records</Text>
          <Text>
            Restore replaces all current store records, including products and
            debts. It requires the matching app schema. An encrypted safety copy
            of current records is kept locally before replacement.
          </Text>
          <Text>Backup recovery key</Text>
          <TextInput
            accessibilityLabel="Backup recovery key"
            secureTextEntry
            value={restoreKey}
            onChangeText={setRestoreKey}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              minHeight: 52,
              padding: 12,
              borderWidth: 1,
              borderColor: "#9ca3af",
            }}
          />
          {button("Choose backup and replace records", () =>
            Alert.alert(
              "Replace all current records?",
              "Current records will be replaced by the selected backup. This cannot merge two devices.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Choose backup",
                  style: "destructive",
                  onPress: () =>
                    void run(async () => {
                      await authenticate();
                      if (await restoreBackup(restoreKey)) {
                        setKey("");
                        setRestoreKey("");
                        reset();
                        router.replace("/");
                      }
                    }),
                },
              ]
            )
          )}
          {button("Edit store profile", () =>
            router.push({ pathname: "/onboarding", params: { mode: "edit" } })
          )}
        </View>
      </ScreenShell>
    </View>
  );
}
