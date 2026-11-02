import {
  ChevronRight,
  Store,
  Wallet,
  ShieldCheck,
  HardDriveUpload,
  ArchiveRestore,
} from "lucide-react-native";
import { MotionPressable, CompanionMark } from "@/components/companion/Motion";
import { theme as t } from "@/components/companion/theme";
import { router } from "expo-router";
import { useContext, useEffect, useState } from "react";
import {
  Alert,
  Text as NativeText,
  TextInput,
  View,
  type TextProps,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { ScreenShell } from "@/components/ui/ScreenShell";
import { authenticate, LOCK_SETTING } from "@/components/security/AccessGate";
import {
  exportBackup,
  recoveryKey,
  restoreBackup,
} from "@/lib/recovery/backup";
import { RecoveryContext } from "@/lib/recovery/context";

function Text({ style, ...props }: TextProps) {
  return (
    <NativeText
      {...props}
      style={[
        { color: t.ink, fontFamily: "NotoSans_400Regular", fontSize: 16 },
        style,
      ]}
    />
  );
}

export default function SettingsScreen() {
  const [section, setSection] = useState<
    "home" | "security" | "backup" | "restore"
  >("home");
  const reset = useContext(RecoveryContext);
  const [message, setMessage] = useState("");
  const [lockEnabled, setLockEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(LOCK_SETTING)
      .then((v) => {
        if (active) setLockEnabled(v === "true");
      })
      .catch(() => setMessage("Could not read device protection."));
    return () => {
      active = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);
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
  const icons: Record<string, typeof Store> = {
    "Store profile": Store,
    "Accounts & balances": Wallet,
    "Device protection": ShieldCheck,
    "Back up records": HardDriveUpload,
    "Restore a backup": ArchiveRestore,
  };
  const button = (label: string, task: () => void) => (
    <MotionPressable
      accessibilityRole="button"
      disabled={busy}
      onPress={task}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        padding: 14,
        borderWidth: 1,
        borderColor: t.line,
        borderRadius: 16,
        opacity: busy ? 0.6 : 1,
      }}
    >
      {icons[label]
        ? (() => {
            const Icon = icons[label];
            return <Icon size={20} color={t.muted} />;
          })()
        : null}
      <Text style={{ flex: 1, fontSize: 16, color: t.ink }}>{label}</Text>
      {icons[label] ? <ChevronRight size={18} color={t.muted} /> : null}
    </MotionPressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScreenShell withHeaderOffset={false} withTabBarInset={false}>
        <View style={{ gap: 16 }}>
          {button("Back", () => router.back())}
          <CompanionMark />
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 26,
              color: t.ink,
              fontFamily: "NotoSans_700Bold",
            }}
          >
            Settings
          </Text>
          {section === "home" ? (
            <>
              {button("Store profile", () =>
                router.push({
                  pathname: "/onboarding",
                  params: { mode: "edit" },
                })
              )}
              {button("Accounts & balances", () => router.push("/accounts"))}
              {button("Device protection", () => setSection("security"))}
              {button("Back up records", () => setSection("backup"))}
              {button("Restore a backup", () => setSection("restore"))}
            </>
          ) : (
            button("Back to settings", () => {
              setSection("home");
              setMessage("");
              setKey("");
            })
          )}
          {section !== "home" ? (
            <>
              {section === "backup" ? (
                <Text>
                  Records work offline on this device. Export an encrypted
                  backup every closing day. Sharing a file does not confirm it
                  reached off-phone storage.
                </Text>
              ) : null}
              {message ? (
                <Text accessibilityRole="alert">{message}</Text>
              ) : null}
              {section === "security" ? (
                <>
                  <Text style={{ fontSize: 20 }}>Device access protection</Text>
                  <Text>
                    Use your device passcode or biometrics. Short switches to
                    wallet apps remain unlocked; returning after five minutes
                    requires authentication.
                  </Text>
                  <Text>
                    {lockEnabled ? "Protection is on" : "Protection is off"}
                  </Text>
                  {button(
                    lockEnabled ? "Turn protection off" : "Turn protection on",
                    () =>
                      void run(async () => {
                        await authenticate();
                        if (lockEnabled)
                          await SecureStore.deleteItemAsync(LOCK_SETTING);
                        else
                          await SecureStore.setItemAsync(LOCK_SETTING, "true");
                        setLockEnabled(!lockEnabled);
                        reset();
                      })
                  )}
                </>
              ) : null}
              {section === "backup" ? (
                <>
                  <Text style={{ fontSize: 20 }}>Encrypted backup</Text>
                  <Text>
                    Save the recovery key separately from this phone and your
                    backup files. Losing it makes the encrypted backup
                    unrecoverable.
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
                </>
              ) : null}
              {section === "restore" ? (
                <>
                  <Text style={{ fontSize: 20 }}>Restore records</Text>
                  <Text>
                    Restore replaces all current store records, including
                    products and debts. It requires the matching app schema. An
                    encrypted safety copy of current records is kept locally
                    before replacement.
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
                      borderColor: t.line,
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
                </>
              ) : null}
            </>
          ) : null}
        </View>
      </ScreenShell>
    </View>
  );
}
