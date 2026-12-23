// Makes the key pair that lock-screen alerts need (VAPID) and saves it into one Doppler config, for the owner to run.
//   node tools/vapid-keys.mjs dev     (the testing project, and this computer)
//   node tools/vapid-keys.mjs stg     (previews)
//   node tools/vapid-keys.mjs prd     (the live site)
// It never prints the private half: the private key goes to Doppler through its standard input, not on a command line.
// A config that already has keys is left alone (phones already turned on would stop getting alerts if the keys changed);
// add --replace to make new ones anyway. Uses the Doppler sign-in already on this computer; no other secret is needed.

import { spawnSync } from "node:child_process";
import { newVapidKeys } from "../server/webpush.js";

const [config, flag] = process.argv.slice(2);
if (!["dev", "stg", "prd"].includes(config)) {
  console.error("Say which Doppler config: dev, stg or prd. For example: node tools/vapid-keys.mjs dev");
  process.exit(1);
}
const where = ["--project", "skate-lodge", "--config", config];
const doppler = (args, input) => spawnSync("doppler", [...args, ...where], { input, encoding: "utf8" });

/* Every name in the config, so "Doppler didn't answer" is never taken for "there are no keys yet". */
const names = doppler(["secrets", "--only-names", "--json"]);
if (names.status !== 0) {
  console.error(`Doppler didn't answer for ${config}, so nothing changed: ${(names.stderr || "").trim().split("\n")[0]}`);
  process.exit(1);
}
if (Object.hasOwn(JSON.parse(names.stdout), "VAPID_PUBLIC_KEY") && flag !== "--replace") {
  console.log(`${config} already has push keys. Nothing changed. (Add --replace to make new ones; every device would need to turn alerts on again.)`);
  process.exit(0);
}

const keys = newVapidKeys();
for (const [name, value] of [["VAPID_PRIVATE_KEY", keys.privateKey], ["VAPID_PUBLIC_KEY", keys.publicKey]]) {
  const r = doppler(["secrets", "set", name, "--silent"], value);
  if (r.status !== 0) {
    console.error(`Doppler didn't save ${name} in ${config}: ${(r.stderr || "").trim().split("\n")[0]}`);
    process.exit(1);
  }
}
const check = doppler(["secrets", "get", "VAPID_PUBLIC_KEY", "--plain"]);
if (check.status !== 0 || check.stdout.trim() !== keys.publicKey) {
  console.error(`Saved, but reading ${config} back didn't match. Look in Doppler before going on.`);
  process.exit(1);
}
console.log(`Done: ${config} has new push keys (VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY). The private one was not shown.`);
