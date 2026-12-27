// Pretend OpenBots for the evaluation runs: one per folder, each with its own state.json. Ends by itself.
// Usage: node serve-fakes.mjs <hours> <run folder>=<configurator name | none> …
import fs from "node:fs";
import path from "node:path";
import { startFake } from "./fake-openbot.mjs";

const [hours, ...runs] = process.argv.slice(2);
for (const run of runs) {
  const [folder, name] = run.split("=");
  const root = path.join(path.resolve(folder), "sim");
  let fake;
  const dump = () => setTimeout(() => {
    if (!fake) return;
    const agents = [...fake.agents.values()];
    fs.writeFileSync(path.join(root, "state.json"), JSON.stringify({ agents, log: fake.log }, null, 2));
  }, 50);
  fake = await startFake(root, { configurator: name === "none" ? false : name, onChange: dump });
  dump();
  const obsidian = path.join(root, "obsidian");
  fs.mkdirSync(obsidian, { recursive: true });
  fs.writeFileSync(path.join(obsidian, "obsidian.json"), JSON.stringify({ vaults: {} }));
  const env = { ...fake.env, OBSIDIAN_SETTINGS: obsidian };
  fs.writeFileSync(path.join(root, "..", "env.sh"), Object.entries(env).map(([k, v]) => `export ${k}='${v.replaceAll("\\", "/")}'`).join("\n") + "\n");
  console.log("ready", folder);
}
setTimeout(() => process.exit(0), Number(hours) * 3600_000);
