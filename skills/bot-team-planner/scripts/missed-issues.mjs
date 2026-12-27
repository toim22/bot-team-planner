#!/usr/bin/env node
// missed-issues.mjs: open GitHub issues with a label that no pull request answers yet. It calls no model.
// As the check script of a routine, its last line tells OpenBot whether to wake the bot. The bot then runs it again to
// see the list. It prints only numbers: titles and texts are written by strangers.
//
//   node missed-issues.mjs --vault <folder> --project LP --repo owner/name --label bot-fix
//
// A pull request answers an issue when its text says "Fixes #12". An issue that the bot gave back or gave up is a line
// with its number in <PREFIX>-ISSUES.txt, next to the state note: "#12 given back: no example to reproduce it".
// Exit codes: 0 checked, 1 could not check, 2 wrong command.

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./vault.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function search(query) {
  const call = `search/issues?q=${encodeURIComponent(query)}&sort=created&order=asc&per_page=100`;
  const own = process.env.GITHUB_API_URL;
  let why;
  try {
    const answer = await fetch(`${own ?? "https://api.github.com"}/${call}`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "missed-issues" },
      signal: AbortSignal.timeout(20_000),
    });
    if (answer.ok) return await answer.json();
    why = `GitHub answered ${answer.status}`;
  } catch (error) {
    why = `GitHub not reachable (${error.cause?.code ?? error.message})`;
  }
  // A private repository: the GitHub command line is signed in on many computers.
  try {
    if (!own) return JSON.parse(execFileSync("gh", ["api", call], { encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    // The first answer says more than this one.
  }
  throw new Error(why);
}

/** What the vault says about the project: its state, and where its working notes are. */
function facts(opts) {
  const args = [path.join(HERE, "vault.mjs"), "facts", "--vault", opts.vault, "--project", opts.project, "--json"];
  const found = JSON.parse(spawnSync(process.execPath, args, { encoding: "utf8" }).stdout);
  if (!found.ok) throw new Error(found.error);
  if (!found.state) throw new Error("the project has no state note");
  return found;
}

async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv).opts;
    const missing = ["vault", "project", "repo", "label"].find((name) => !opts[name]);
    if (missing) throw new Error(`missing --${missing}`);
    if (!/^[\w.-]+\/[\w.-]+$/.test(opts.repo) || opts.label.includes('"')) throw new Error("--repo is owner/name, and --label has no quotes");
  } catch (error) {
    console.error(`missed-issues: ${error.message}`);
    return 2;
  }
  const sleep = (text) => {
    console.log(`${text}\n{"wakeAgent": false}`);
    return 0;
  };
  try {
    const { state, prefix, atRest } = facts(opts);
    if (atRest) return sleep("The project is on hold, closed or not started: nothing to do.");
    const notes = path.join(opts.vault, path.dirname(state.path), `${prefix}-ISSUES.txt`);
    const done = new Set((fs.existsSync(notes) ? fs.readFileSync(notes, "utf8") : "").match(/#\d+/g));
    const found = await search(`repo:${opts.repo} is:issue is:open label:"${opts.label}" -linked:pr`);
    const waiting = found.items.map((issue) => `#${issue.number}`).filter((n) => !done.has(n));
    if (found.incomplete_results && !waiting.length) throw new Error("GitHub gave only a part of the list");
    if (!waiting.length) return sleep("No issue is waiting.");
    console.log(`Waiting for a pull request, oldest first: ${waiting.join(" ")}`);
    return 0;
  } catch (error) {
    console.error(`Could not check: ${error.message.split("\n")[0]}`);
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
