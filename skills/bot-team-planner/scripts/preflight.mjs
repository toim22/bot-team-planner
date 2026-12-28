#!/usr/bin/env node
// preflight.mjs: facts about this computer, so nobody asks the PO for them. Reads only.
// Usage: node preflight.mjs [--vault <folder>] [--json]

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findObsidian, findOpenBot, openbotCli, readVaultConfig } from "./openbot-host.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--vault");
const extra = at >= 0 && args[at + 1] ? [path.resolve(args[at + 1])] : [];

const now = new Date();
const two = (n) => String(n).padStart(2, "0");
const openbot = findOpenBot();
const obsidian = findObsidian();
const list = openbot.cli ? await openbotCli(["list"], { timeoutMs: 15_000 }) : { ok: false, exitCode: 5 };

const folders = (() => {
  try {
    return fs.readdirSync(openbot.agentsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).length;
  } catch {
    return 0;
  }
})();
const vaults = [...new Set([...obsidian.vaults, ...extra])].map((folder) => {
  const config = readVaultConfig(folder);
  return {
    folder,
    exists: fs.existsSync(folder),
    language: config?.language ?? null,
    projects: Object.entries(config?.projects ?? {}).map(([prefix, p]) => `${prefix} ${p.name}`),
    configurator: config?.configurator ?? null,
  };
});

const reachable = list.ok ? (list.agents ?? []).map((a) => ({ id: a.id, name: a.name, status: a.status ?? null, since: a.turnStartedAt ?? null, waiting: a.queuedMessages ?? null })) : [];
const configurator = vaults.find((v) => v.configurator)?.configurator ?? reachable.find((a) => /[ck]onfigura/i.test(a.name)) ?? null;
const [major, minor, patch] = (openbot.version ?? "").split(".").map(Number);
const older = openbot.version && (major < 0 || (major === 0 && (minor < 96 || (minor === 96 && patch < 9))));

const notes = [];
if (!openbot.resources) notes.push("OpenBot was not found in the usual places. If it runs on another computer or is hosted, scripts here cannot reach it.");
else if (openbot.version === "0.96.6") notes.push("OpenBot 0.96.6 broke PDF, spreadsheets and App Studio. Offer the update to 0.96.9 or later, when no bot of any project is working.");
else if (older) notes.push("OpenBot 0.96.9 or later is preferred: before it, a bot could look finished or free while it still worked. Offer the update, for a moment when no bot of any project is working; do not do it unasked.");
if (reachable.some((a) => a.status && a.status !== "ready")) notes.push("A bot is busy or waits. Do not update or restart OpenBot now.");
if (openbot.resources && !reachable.length)
  notes.push("Scripts reach no bot: OpenBot is closed, or no bot has Local scripts on. Run openbot-setup.mjs look: it prints the text and the one switch that the PO needs for the configurator.");
if (!obsidian.installed) notes.push("Obsidian was not found. The vault works as plain files until the PO installs it.");

const data = {
  computer: {
    system: `${os.type()} ${os.release()} (${process.platform})`,
    node: process.versions.node,
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
  },
  openbot: {
    installed: Boolean(openbot.resources),
    version: openbot.version,
    commandLine: openbot.cli ?? null,
    botFolders: folders,
    reachable,
    configurator,
  },
  obsidian: { installed: obsidian.installed, version: obsidian.version },
  vaults,
  notes,
};

if (args.includes("--json")) console.log(JSON.stringify(data, null, 2));
else {
  const c = data.computer;
  console.log(
    [
      `Computer: ${c.system}, Node ${c.node}, ${c.date}, ${c.timezone}, ${c.locale}`,
      `OpenBot: ${data.openbot.installed ? `installed ${openbot.version ?? "(version unknown)"}` : "not found"}, ${folders} bot folders`,
      `  Command line: ${openbot.cli ?? "not found"}`,
      `  Reachable by scripts: ${reachable.length ? reachable.map((a) => `${a.name} (${a.id}${a.status ? `, ${a.status}` : ""}${a.since ? ` since ${a.since}` : ""}${a.waiting ? `, ${a.waiting} waiting` : ""})`).join("; ") : "none"}`,
      `  Configurator: ${configurator ? `${configurator.name} (${configurator.id})` : "none known"}`,
      `Obsidian: ${obsidian.installed ? `installed ${obsidian.version ?? ""}`.trim() : "not found"}`,
      ...(vaults.length
        ? vaults.map((v) => `  Vault: ${v.folder}${v.exists ? "" : " (missing)"}${v.projects.length ? `, ${v.language}, projects: ${v.projects.join("; ")}` : ""}`)
        : ["  Vaults: none known"]),
      ...notes.map((n) => `Note: ${n}`),
    ].join("\n"),
  );
}
