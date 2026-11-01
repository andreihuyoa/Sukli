import {
  AESEncryptionKey,
  AESSealedData,
  aesEncryptAsync,
  aesDecryptAsync,
} from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import {
  backupDatabaseSync,
  deserializeDatabaseAsync,
  openDatabaseSync,
} from "expo-sqlite";
import { getDb } from "../db/client";

function snapshot(): Uint8Array {
  const target = openDatabaseSync(":memory:");
  try {
    backupDatabaseSync({
      sourceDatabase: getDb().$client,
      destDatabase: target,
    });
    target.execSync("PRAGMA journal_mode=DELETE");
    return target.serializeSync();
  } finally {
    target.closeSync();
  }
}
const KEY = "sukli-backup-key-v1";
const STAMP = "sukli-backup-exported-at";
export async function recoveryKey(): Promise<string> {
  let key = await SecureStore.getItemAsync(KEY);
  if (!key) {
    key = await (await AESEncryptionKey.generate()).encoded("hex");
    await SecureStore.setItemAsync(KEY, key);
  }
  return key;
}
export const lastExport = () => SecureStore.getItemAsync(STAMP);
export async function exportBackup(): Promise<void> {
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("File sharing is not available on this device.");
  const key = await AESEncryptionKey.import(await recoveryKey(), "hex");
  const bytes = snapshot();
  const sealed = await aesEncryptAsync(bytes, key);
  const file = new File(Paths.cache, `sukli-${Date.now()}.sukli`);
  try {
    file.create();
    await file.write(
      JSON.stringify({
        format: "sukli-backup",
        version: 1,
        sealed: await sealed.combined("base64"),
      })
    );
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/octet-stream",
      dialogTitle: "Save encrypted backup off this phone",
    });
    await SecureStore.setItemAsync(STAMP, new Date().toISOString());
  } finally {
    if (file.exists) file.delete();
  }
}
export async function restoreBackup(hexKey: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/i.test(hexKey.trim()))
    throw new Error(
      "Enter the 64-character recovery key saved with this backup."
    );
  const picked = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
    type: "*/*",
  });
  if (picked.canceled) return false;
  const file = new File(picked.assets[0].uri);
  try {
    if (file.size > 50 * 1024 * 1024)
      throw new Error("Backup is too large (maximum 50 MB).");
    const envelope = JSON.parse(await file.text());
    if (
      envelope.format !== "sukli-backup" ||
      envelope.version !== 1 ||
      typeof envelope.sealed !== "string"
    )
      throw new Error("Unsupported backup format.");
    const key = await AESEncryptionKey.import(hexKey.trim(), "hex");
    const data = await aesDecryptAsync(
      AESSealedData.fromCombined(envelope.sealed),
      key,
      { output: "bytes" }
    );
    if (!(data instanceof Uint8Array))
      throw new Error("Invalid decrypted backup.");
    const source = await deserializeDatabaseAsync(data);
    try {
      const check = source.getFirstSync<{ integrity_check: string }>(
        "PRAGMA integrity_check"
      );
      if (
        check?.integrity_check !== "ok" ||
        source.getAllSync("PRAGMA foreign_key_check").length
      )
        throw new Error("Backup database failed its integrity checks.");
      const current = getDb().$client;
      const tables = (db: typeof source) =>
        db
          .getAllSync<{ name: string }>(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
          )
          .map((r) => r.name)
          .join("|");
      const migration = (db: typeof source) =>
        db.getFirstSync<{ stamp: number }>(
          "SELECT MAX(created_at) AS stamp FROM __drizzle_migrations"
        )?.stamp;
      if (
        tables(current) !== tables(source) ||
        migration(current) !== migration(source)
      )
        throw new Error(
          "Backup schema differs from this app. Restore using the matching app version first."
        );
      // Preserve a local recovery point before replacing the current database.
      const rollback = await aesEncryptAsync(
        snapshot(),
        await AESEncryptionKey.import(await recoveryKey(), "hex")
      );
      const safety = new File(Paths.document, "sukli-before-restore.sukli");
      safety.create({ overwrite: true });
      await safety.write(
        JSON.stringify({
          format: "sukli-backup",
          version: 1,
          sealed: await rollback.combined("base64"),
        })
      );
      // Synchronous SQLite backup prevents JS-side writes from interleaving with replacement.
      backupDatabaseSync({ sourceDatabase: source, destDatabase: current });
    } finally {
      await source.closeAsync();
    }
    return true;
  } finally {
    if (file.exists) file.delete();
  }
}
