// Regenerates the TypeScript client from the compiled contract.
// Run `stellar contract build` in contracts/circlepot first.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const wasm = "../contracts/circlepot/target/wasm32v1-none/release/circlepot.wasm";
const out = "packages/circlepot";
execSync(
  `stellar contract bindings typescript --wasm ${wasm} --output-dir ${out} --overwrite`,
  { stdio: "inherit" },
);
// Generated code does not follow this app's strict lint settings.
const file = `${out}/src/index.ts`;
const src = readFileSync(file, "utf8");
if (!src.startsWith("// @ts-nocheck")) writeFileSync(file, "// @ts-nocheck\n" + src);
