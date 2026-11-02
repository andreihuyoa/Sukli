/**
 * Regenerates .expo/types/router.d.ts for expo-router typed routes.
 * expo-router debounces writes; exit after a short delay so the file flushes.
 */
const path = require("path");
const fs = require("fs");

process.env.EXPO_ROUTER_APP_ROOT = path.join(__dirname, "..", "app");

// SDK 58 moved the generator into Expo CLI's router-server dependency.
const expoRoot = path.dirname(require.resolve("expo/package.json"));
const cliRoot = path.dirname(
  require.resolve("@expo/cli/package.json", { paths: [expoRoot] })
);
const generator = require.resolve("@expo/router-server/build/typed-routes", {
  paths: [cliRoot],
});
const { regenerateDeclarations } = require(generator);
const outDir = path.join(__dirname, "..", ".expo", "types");
fs.mkdirSync(outDir, { recursive: true });
regenerateDeclarations(outDir);

setTimeout(() => {
  console.log("Wrote", path.join(outDir, "router.d.ts"));
  process.exit(0);
}, 1500);
