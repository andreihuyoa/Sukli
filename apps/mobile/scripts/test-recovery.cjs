// Contract tests with real AES-GCM and mocked native boundaries. Phone acceptance is separate.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const ts = require("typescript");
const fileMap = new Map(),
  secrets = new Map();
let shared,
  writes = 0;
const original = {
  tables: ["__drizzle_migrations", "money_accounts"],
  stamp: 1,
  records: [{ amount: 12345 }],
  integrity: "ok",
};
const clone = (v) => JSON.parse(JSON.stringify(v));
const db = (data) => ({
  data: clone(data),
  serializeSync() {
    return new Uint8Array(Buffer.from(JSON.stringify(this.data)));
  },
  execSync() {},
  closeSync() {},
  async closeAsync() {},
  getAllSync(sql) {
    return sql.includes("foreign_key_check")
      ? []
      : this.data.tables.map((name) => ({ name }));
  },
  getFirstSync(sql) {
    return sql.includes("integrity_check")
      ? { integrity_check: this.data.integrity }
      : { stamp: this.data.stamp };
  },
});
const current = db(original);
class File {
  constructor(...parts) {
    this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
  }
  get exists() {
    return fileMap.has(this.uri);
  }
  get size() {
    return Buffer.byteLength(fileMap.get(this.uri) ?? "");
  }
  create() {
    fileMap.set(this.uri, "");
  }
  async write(text) {
    await Promise.resolve();
    fileMap.set(this.uri, text);
  }
  async text() {
    return fileMap.get(this.uri);
  }
  delete() {
    fileMap.delete(this.uri);
  }
}
class Key {
  constructor(value) {
    this.value = Buffer.from(value, "hex");
  }
  static async generate() {
    return new Key(crypto.randomBytes(32).toString("hex"));
  }
  static async import(value) {
    return new Key(value);
  }
  async encoded() {
    return this.value.toString("hex");
  }
}
const nativeCrypto = {
  AESEncryptionKey: Key,
  AESSealedData: { fromCombined: (s) => Buffer.from(s, "base64") },
  async aesEncryptAsync(bytes, key) {
    const iv = crypto.randomBytes(12),
      cipher = crypto.createCipheriv("aes-256-gcm", key.value, iv);
    const sealed = Buffer.concat([
      iv,
      cipher.update(bytes),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    return {
      async combined() {
        return sealed.toString("base64");
      },
    };
  },
  async aesDecryptAsync(sealed, key) {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key.value,
      sealed.subarray(0, 12)
    );
    decipher.setAuthTag(sealed.subarray(-16));
    return new Uint8Array(
      Buffer.concat([
        decipher.update(sealed.subarray(12, -16)),
        decipher.final(),
      ])
    );
  },
};
const mocks = {
  "expo-crypto": nativeCrypto,
  "expo-secure-store": {
    async getItemAsync(k) {
      return secrets.get(k) ?? null;
    },
    async setItemAsync(k, v) {
      secrets.set(k, v);
    },
  },
  "expo-file-system": { File, Paths: { cache: "cache", document: "document" } },
  "expo-sharing": {
    async isAvailableAsync() {
      return true;
    },
    async shareAsync(uri) {
      shared = fileMap.get(uri);
    },
  },
  "expo-document-picker": {
    async getDocumentAsync() {
      return { canceled: false, assets: [{ uri: "restore" }] };
    },
  },
  "expo-sqlite": {
    openDatabaseSync: () => db(original),
    backupDatabaseSync({ sourceDatabase, destDatabase }) {
      if (destDatabase === current)
        assert(
          fileMap.get("document/sukli-before-restore.sukli"),
          "Safety copy must finish writing before database replacement"
        );
      destDatabase.data = clone(sourceDatabase.data);
      if (destDatabase === current) writes++;
    },
    async deserializeDatabaseAsync(bytes) {
      return db(JSON.parse(Buffer.from(bytes).toString()));
    },
  },
  "../db/client": { getDb: () => ({ $client: current }) },
};
const source = fs.readFileSync(
  path.resolve(__dirname, "../lib/recovery/backup.ts"),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const exportsObject = {};
vm.runInNewContext(compiled, {
  exports: exportsObject,
  require(name) {
    assert(name in mocks, `Unmocked native boundary ${name}`);
    return mocks[name];
  },
  Uint8Array,
  Date,
  JSON,
  Error,
});
(async () => {
  const api = exportsObject,
    key = await api.recoveryKey();
  assert.equal(key.length, 64);
  await api.exportBackup();
  assert(!shared.includes("12345"));
  assert.equal(fileMap.size, 0);
  fileMap.set("restore", shared);
  await assert.rejects(() => api.restoreBackup("a".repeat(64)));
  assert.equal(writes, 0);
  const envelope = JSON.parse(shared),
    sealed = Buffer.from(envelope.sealed, "base64");
  sealed[15] ^= 1;
  fileMap.set(
    "restore",
    JSON.stringify({ ...envelope, sealed: sealed.toString("base64") })
  );
  await assert.rejects(() => api.restoreBackup(key));
  assert.equal(writes, 0);
  const backup = shared;
  current.data.records = [];
  fileMap.set("restore", backup);
  assert.equal(await api.restoreBackup(key), true);
  assert.deepEqual(current.data.records, original.records);
  assert.equal(writes, 1);
  assert(fileMap.has("document/sukli-before-restore.sukli"));
  current.data.stamp = 2;
  fileMap.set("restore", backup);
  await assert.rejects(() => api.restoreBackup(key), /schema differs/);
  assert.equal(writes, 1);
  console.log(
    "Recovery contracts passed: encryption, wrong key, tamper detection, validated replacement, safety copy and schema rejection."
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
