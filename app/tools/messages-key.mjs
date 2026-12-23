// Makes the key that locks messages (server/messages.js) and saves it into one Doppler config, for the owner to run.
//   node tools/messages-key.mjs dev     (the testing project, and this computer)
//   node tools/messages-key.mjs stg     (previews)
//   node tools/messages-key.mjs prd     (the live site)
// It never prints the key: it goes to Doppler through its standard input. A config that already has one is left alone,
// because losing a key loses every message locked with it. Add --add to put a new key in front and keep the old ones.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { messageKeys } from "../server/messages.js";

const [config, flag] = process.argv.slice(2);
if (!["dev", "stg", "prd"].includes(config)) {
  console.error("Say which Doppler config: dev, stg or prd. For example: node tools/messages-key.mjs dev");
  process.exit(1);
}
const doppler = (args, input) => spawnSync("doppler", [...args, "--project", "skate-lodge", "--config", config], { input, encoding: "utf8" });

/* Every name in the config, so "Doppler didn't answer" is never taken for "there is no key yet". */
const names = doppler(["secrets", "--only-names", "--json"]);
if (names.status !== 0) {
  console.error(`Doppler didn't answer for ${config}: ${(names.stderr || "").trim().split("\n")[0]}`);
  process.exit(1);
}
let old = "";
if (Object.hasOwn(JSON.parse(names.stdout), "MESSAGES_KEY")) {
  const have = doppler(["secrets", "get", "MESSAGES_KEY", "--plain"]);
  if (have.status !== 0) {
    console.error(`${config} has a messages key, but Doppler didn't hand it over. Nothing changed.`);
    process.exit(1);
  }
  old = have.stdout.trim();
}
if (old && flag !== "--add") {
  console.log(`${config} already has a messages key. Nothing changed.`);
  process.exit(0);
}
const next = old ? Math.max(...[...messageKeys({ MESSAGES_KEY: old }).keys()].map(Number)) + 1 : 1;
const value = `${next}:${randomBytes(32).toString("base64url")}${old ? `,${old}` : ""}`;
const r = doppler(["secrets", "set", "MESSAGES_KEY", "--silent"], value);
if (r.status !== 0) {
  console.error(`Doppler didn't save the key in ${config}: ${(r.stderr || "").trim().split("\n")[0]}`);
  process.exit(1);
}
if (doppler(["secrets", "get", "MESSAGES_KEY", "--plain"]).stdout.trim() !== value) {
  console.error(`Saved, but reading ${config} back didn't match. Look in Doppler before going on.`);
  process.exit(1);
}
console.log(`Done: ${config} has messages key number ${next}. It was not shown. Never delete it: messages can't be opened without it.`);
