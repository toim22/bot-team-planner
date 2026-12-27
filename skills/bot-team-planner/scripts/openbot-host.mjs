// openbot-host.mjs: finds OpenBot on this computer and calls its command line. Used by the other scripts.
// It never reads, prints or passes on the connection token: openbot-cli handles it.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const env = process.env;
const home = os.homedir();
const first = (list) => list.find((p) => p && fs.existsSync(p)) ?? null;

/** Version from package.json inside an Electron app.asar, or null. */
export function asarVersion(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const sizes = Buffer.alloc(16);
    fs.readSync(fd, sizes, 0, 16, 0);
    const header = Buffer.alloc(sizes.readUInt32LE(12));
    fs.readSync(fd, header, 0, header.length, 16);
    const entry = JSON.parse(header.toString("utf8")).files["package.json"];
    const body = Buffer.alloc(entry.size);
    fs.readSync(fd, body, 0, entry.size, 8 + sizes.readUInt32LE(4) + Number(entry.offset));
    return JSON.parse(body.toString("utf8")).version ?? null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export function findOpenBot() {
  const resources = env.OPENBOT_RESOURCES
    ? first([env.OPENBOT_RESOURCES])
    : first(
        process.platform === "win32"
          ? [
              env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs", "OpenBot", "resources"),
              env.ProgramFiles && path.join(env.ProgramFiles, "OpenBot", "resources"),
            ]
          : process.platform === "darwin"
            ? ["/Applications/OpenBot.app/Contents/Resources", path.join(home, "Applications/OpenBot.app/Contents/Resources")]
            : ["/opt/OpenBot/resources", "/usr/lib/openbot/resources", "/usr/lib/OpenBot/resources"],
      );
  const files = env.OPENBOT_FILES || path.join(home, "OpenBot");
  return {
    resources,
    version: resources ? asarVersion(path.join(resources, "app.asar")) : null,
    cli: first([env.OPENBOT_CLI, resources && path.join(resources, "cli", "openbot-cli.mjs")]),
    agentsDir: path.join(files, "Agents"),
  };
}

/** Runs openbot-cli and returns its JSON answer. Never throws for a refusal: look at ok and exitCode. */
export function openbotCli(args, { input = "", timeoutMs = 60_000 } = {}) {
  const { cli } = findOpenBot();
  if (!cli) return Promise.resolve({ ok: false, exitCode: 5, error: "openbot-cli was not found on this computer" });
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args, "--json"], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, exitCode: 5, error: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const data = JSON.parse(out);
        resolve({ ...data, ok: data.ok !== false && code === 0, exitCode: code ?? 4 });
      } catch {
        const error = (err || out).trim().slice(0, 500) || (code === null ? "no answer in time" : `openbot-cli ended with ${code}`);
        resolve({ ok: false, exitCode: code ?? 4, error });
      }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

export function findObsidian() {
  const app =
    process.platform === "win32"
      ? first([
          env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs", "Obsidian"),
          env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Obsidian"),
          env.ProgramFiles && path.join(env.ProgramFiles, "Obsidian"),
        ])
      : process.platform === "darwin"
        ? first(["/Applications/Obsidian.app/Contents", path.join(home, "Applications/Obsidian.app/Contents")])
        : first(["/opt/Obsidian", "/usr/lib/obsidian", "/snap/obsidian/current"]);
  const settings = first(
    process.platform === "win32"
      ? [env.APPDATA && path.join(env.APPDATA, "obsidian")]
      : process.platform === "darwin"
        ? [path.join(home, "Library/Application Support/obsidian")]
        : [
            path.join(env.XDG_CONFIG_HOME || path.join(home, ".config"), "obsidian"),
            path.join(home, ".var/app/md.obsidian.Obsidian/config/obsidian"),
          ],
  );
  let vaults = [];
  try {
    const list = JSON.parse(fs.readFileSync(path.join(env.OBSIDIAN_SETTINGS || settings, "obsidian.json"), "utf8"));
    vaults = Object.values(list.vaults ?? {}).map((v) => v.path).filter(Boolean);
  } catch {
    // No list yet: Obsidian was never opened, or has no vault.
  }
  const resources = app && first([path.join(app, "resources"), path.join(app, "Resources")]);
  return { installed: Boolean(app), version: resources ? asarVersion(path.join(resources, "app.asar")) : null, vaults };
}

/** Bot projects that a folder already holds, or null. */
export function readVaultConfig(folder) {
  try {
    return JSON.parse(fs.readFileSync(path.join(folder, ".bot-team", "config.json"), "utf8"));
  } catch {
    return null;
  }
}
