#!/usr/bin/env node
// openbot-setup.mjs: applies an approved plan.json to OpenBot and compares the result with the plan.
// No dependencies, Node 18+. Only `send --yes` and `files` change anything.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findOpenBot, openbotCli, readVaultConfig } from "./openbot-host.mjs";
import { isMain, parseArgs, parseNote, SECRETS, Stop } from "./vault.mjs";

const SELF = fileURLToPath(import.meta.url);
const ASSETS = path.join(path.dirname(SELF), "..", "assets");

const HELP = `Applies an approved plan.json to OpenBot. Commands:
  look                        asks the configurator, without changing anything: models with their IDs, quota left, bots,
                              sections. Costs one short turn. --configurator <name> when more than one bot is reachable.
                              When scripts reach no bot, it prints what the PO needs to create the configurator
  check  plan.json            finds mistakes before OpenBot does
  order  plan.json            shows the exact order for whoever has the openbot tools
  send   plan.json [--yes]    creates the bots, writes their files, sends the order, reads back, compares
                              without --yes it only says what it would do. Safe to repeat. A later change of only
                              names, model, effort or existing routines needs no order and no model, when scripts
                              reach those bots
         --timeout 8m         how long to wait for the configurator; the work continues after that
         --again              sends the same order once more
  files  plan.json            writes only AGENTS.md, skills and check scripts of bots that have an ID
  verify plan.json            compares plan.readback.json and the files with the plan
All accept --json. Exit codes: 0 done and equal to the plan, 1 refused or different, 2 wrong command or file,
3 a bot waits for a person, 4 time ran out but the work continues, 5 OpenBot or the configurator not reachable.`;

const PROVIDERS = [
  "codex", "claude", "grok", "opencode", "antigravity", "cursor", "cline", "pi", "muse", "inception", "deepseek",
  "openrouter", "hermes", "acp", "kimi", "devin", "copilot", "mistral",
];
const EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
const LANGUAGES = {
  en: "English", "pt-BR": "Brazilian Portuguese", es: "Spanish", de: "German", it: "Italian", fr: "French",
};
const MAX = { name: 80, title: 120, description: 2000, rules: 32_000, routine: 100_000, order: 100_000, backups: 8 };
const GOOD = { description: 300, rules: 3000, bots: 4, gap: 30, setupWords: 25 };
// Everything plan.json may hold. Anything else is pointed out, so that nothing the PO approved is dropped in silence.
const FIELDS = {
  plan: ["project", "approval", "configurator", "access", "bots", "refusedRoles", "workflows", "coAuthorLine"],
  bot: [
    "key", "name", "role", "title", "description", "owns", "why", "removeWhen", "provider", "model", "effort", "effortReason", "backups",
    "backupSwitchAt", "access", "computerUse", "folders", "providerAccountId", "instructions", "skills", "routines",
  ],
  routine: [
    "name", "instruction", "schedule", "approvalRef", "active", "timezone", "limitPolicy", "missedPolicy", "checkScript", "provider", "model", "effort",
  ],
  workflow: ["title", "spec", "approvalRef", "active"],
};
const SKILL_FOLDERS = [".agents/skills", ".claude/skills"];
const MARK = "approved text. Change the note, not this file.";

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const clean = (text) => text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const list = (value) => (Array.isArray(value) ? value : []);
const secretIn = (text) => SECRETS.find(([, pattern]) => pattern.test(text))?.[0];

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Stop(`cannot read ${file}: ${error.message}`, 2);
  }
}
const writeJson = (file, data) => fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

// ---------------------------------------------------------------- the plan

/**
 * Ready-made check scripts. "vault-changed" wakes the bot only if notes changed since the last report, and first sends
 * to the backup what the PO edited by hand, if there is a backup;
 * "missed-issues owner/name label" only if an open issue with that label has no pull request yet.
 */
function readyCheck(wanted, vault, prefix) {
  const [, repo, label] = /^missed-issues ([\w.-]+\/[\w.-]+) ([^"%\r\n]+)$/.exec(wanted) ?? [];
  if (!vault || (wanted !== "vault-changed" && !repo)) return wanted;
  const [script, before, after] = repo ? ["missed-issues.mjs", [], ["--repo", repo, "--label", label]] : ["vault.mjs", ["facts"], ["--wake"]];
  const runs = path.join(vault, ".bot-team", script);
  const line = (q) => ["node", q(runs), ...before, "--vault", q(vault), "--project", prefix, ...after.map((a) => (/^[\w./-]+$/.test(a) ? a : q(a)))].join(" ");
  const name = repo ? "missed-issues" : "vault-changed";
  const send = (q, quiet) => (repo ? [] : [`node ${q(runs)} backup --vault ${q(vault)} ${quiet}`]);
  if (process.platform !== "win32") {
    const q = (p) => `'${p.replace(/'/g, "'\\''")}'`;
    return { runs, file: `${name}.sh`, content: ["#!/bin/sh", ...send(q, ">/dev/null 2>&1"), `exec ${line(q)}`, ""].join("\n") };
  }
  const q = (p) => `"${p.replace(/%/g, "%%")}"`;
  return { runs, file: `${name}.cmd`, content: ["@echo off", "chcp 65001 >nul", ...send(q, ">nul 2>&1"), line(q), ""].join("\r\n") };
}

function skillSource(name, folder) {
  const bundled = path.join(ASSETS, "agent-skills", name);
  if (/^[a-z0-9-]+$/.test(name) && fs.existsSync(path.join(bundled, `${name}.md`))) return { name, from: bundled, main: `${name}.md` };
  const own = path.resolve(folder, name);
  if (fs.existsSync(path.join(own, "SKILL.md"))) return { name: path.basename(own), from: own, main: "SKILL.md" };
  return { name, from: null };
}

function loadPlan(file) {
  const full = path.resolve(file);
  if (!fs.existsSync(full)) throw new Stop(`there is no file ${full}`, 2);
  const plan = readJson(full);
  const folder = path.dirname(full);
  const base = full.replace(/\.json$/i, "");
  const saved = readJson(`${base}.ids.json`, {});
  const project = plan.project ?? {};
  const vault = project.vault ? path.resolve(folder, project.vault) : null;
  const bots = list(plan.bots).map((bot) => {
    const known = saved[bot.key];
    let rules = null;
    if (bot.instructions) {
      const source = [path.resolve(folder, bot.instructions), vault && path.resolve(vault, bot.instructions)].find(
        (p) => p && fs.existsSync(p) && fs.statSync(p).isFile(),
      );
      if (source) {
        const note = parseNote(fs.readFileSync(source, "utf8"));
        const id = /^([A-Z][A-Z0-9]*-I\d+)/.exec(path.basename(source))?.[1] ?? path.basename(source);
        const revision = Object.entries(note.props ?? {}).find(([key, v]) => /^revis/i.test(key) && Number.isInteger(v))?.[1];
        const body = clean(note.body);
        if (body) rules = `${body}\n\n<!-- ${id}${revision ? ` rev ${revision}` : ""}: ${MARK} -->\n`;
      }
    }
    return {
      ...bot,
      id: typeof known === "string" ? known : (known?.id ?? null),
      told: typeof known === "string" ? null : (known?.message ?? null),
      applied: known?.applied ?? null,
      access: bot.access ?? plan.access ?? "full",
      backups: list(bot.backups),
      rules,
      skills: list(bot.skills).map((s) => skillSource(s, folder)),
      routines: list(bot.routines).map((r) => ({
        ...r,
        timezone: r.timezone ?? project.timezone,
        checkScript: readyCheck(r.checkScript, vault, project.prefix),
      })),
    };
  });
  const configurator = typeof plan.configurator === "string" ? { name: plan.configurator } : (plan.configurator ?? {});
  return { plan, project, vault, map: vault && project.map ? path.resolve(vault, project.map) : null, base, saved, bots, configurator };
}

function saveIds(ctx) {
  for (const bot of ctx.bots) if (bot.id) ctx.saved[bot.key] = { id: bot.id, message: bot.told, ...(bot.applied ? { applied: bot.applied } : {}) };
  writeJson(`${ctx.base}.ids.json`, ctx.saved);
}

// ---------------------------------------------------------------- check

const between = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? "");
const UNIT = { minutes: 1, hours: 60, days: 1440 };

function cronValues(field, min, max) {
  const out = new Set();
  for (const part of field.split(",")) {
    const m = /^(?:(\*)|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(part);
    if (!m) return null;
    const from = m[1] ? min : Number(m[2]);
    const to = m[1] ? max : m[3] ? Number(m[3]) : m[4] ? max : from;
    const step = Number(m[4] ?? 1);
    if (from < min || to > max || from > to || step < 1) return null;
    for (let v = from; v <= to; v += step) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}

/** Shortest time between two runs in minutes, or a text that says what is wrong. */
export function scheduleGap(s) {
  const wrong = (text) => `schedule ${s?.kind ?? ""}: ${text}`;
  switch (s?.kind) {
    case "hourly":
      return between(s.minute, 0, 59) ? 60 : wrong("needs minute, 0 to 59");
    case "daily":
    case "weekdays":
      return isTime(s.time) ? 1440 : wrong('needs time, like "08:30"');
    case "weekly":
      return isTime(s.time) && between(s.weekday, 0, 6) ? 10_080 : wrong("needs weekday (0 is Sunday) and time");
    case "monthly":
      return isTime(s.time) && between(s.day, 1, 31) ? 40_320 : wrong("needs day and time");
    case "once":
      return isTime(s.time) && /^\d{4}-\d{2}-\d{2}$/.test(s.date ?? "") ? Infinity : wrong("needs date and time");
    case "interval":
      return UNIT[s.unit] && between(s.amount, 1, 100_000) && !Number.isNaN(Date.parse(s.anchorAt))
        ? s.amount * UNIT[s.unit]
        : wrong("needs amount, unit (minutes, hours, days) and anchorAt (date and time)");
    case "advanced": {
      const days = ["every-day", "days-of-week", "days-of-month"].includes(s.days?.kind);
      if (!list(s.months).length || !days) return wrong("needs months and days");
      if (s.time?.kind === "at-time" && isTime(s.time.time)) return 1440;
      if (s.time?.kind === "every" && UNIT[s.time.unit] && between(s.time.amount, 1, 100_000)) return s.time.amount * UNIT[s.time.unit];
      return wrong('needs time as {"kind":"at-time","time":"08:30"} or {"kind":"every","amount":2,"unit":"hours"}');
    }
    case "custom": {
      const fields = String(s.expression ?? "").trim().split(/\s+/);
      const minutes = fields.length === 5 && cronValues(fields[0], 0, 59);
      const hours = fields.length === 5 && cronValues(fields[1], 0, 23);
      if (!minutes || !hours) return wrong("needs expression, a cron line with five fields");
      const starts = hours.flatMap((h) => minutes.map((m) => h * 60 + m));
      return Math.min(...starts.map((t, i) => (i + 1 < starts.length ? starts[i + 1] : starts[0] + 1440) - t));
    }
    default:
      return wrong("unknown kind. Use hourly, daily, weekdays, weekly, monthly, interval, advanced, custom or once");
  }
}

function checkPlan(ctx) {
  const errors = [];
  const warnings = [];
  const { plan, project, bots } = ctx;
  const no = (condition, text) => condition || errors.push(text);
  const hint = (condition, text) => condition || warnings.push(text);
  const strange = (kind, object, at) => {
    for (const key of Object.keys(object ?? {})) hint(FIELDS[kind].includes(key), at(`${key} is not a field of plan.json, so nothing happens with it`));
  };
  strange("plan", plan, (t) => t);

  no(project.name, "project.name is missing");
  no(/^[A-Z][A-Z0-9]{1,5}$/.test(project.prefix ?? ""), "project.prefix must have 2 to 6 capital letters or digits");
  no(LANGUAGES[project.language], `project.language must be one of ${Object.keys(LANGUAGES).join(", ")}`);
  try {
    new Intl.DateTimeFormat("en", { timeZone: project.timezone ?? "?" });
  } catch {
    errors.push("project.timezone must be a zone like America/Sao_Paulo");
  }
  no(ctx.vault && ctx.map, "project.vault and project.map are needed: they are the first thing each bot reads");
  if (ctx.map) no(fs.existsSync(ctx.map), `the map was not found: ${ctx.map}. Run vault.mjs init first`);
  const a = plan.approval ?? {};
  no(a.by && a.ref && /^\d{4}-\d{2}-\d{2}$/.test(a.on ?? ""), "approval needs by, on (date) and ref: without the PO's yes nothing is sent");
  no(ctx.configurator.name || ctx.configurator.id, "configurator is missing (its name, or name and model to create it)");
  no(["full", "workspace"].includes(plan.access ?? "full"), "access must be full or workspace");
  no(bots.length, "there are no bots in the plan. A script, a skill or a routine needs no plan.json");

  const text = JSON.stringify(plan);
  no(!secretIn(text), `the plan contains something that looks like a ${secretIn(text)}. Remove it`);
  no(!/\{\{/.test(text), "template text {{…}} was left in the plan");
  no(!/"<[^">]+>"/.test(text), "a placeholder like <id> was left in the plan. Use the values from list_models");
  no(plan.coAuthorLine === undefined || ["keep", "off"].includes(plan.coAuthorLine), "coAuthorLine must be keep or off");

  const seen = new Set();
  for (const [i, bot] of bots.entries()) {
    const at = (t) => `${bot.key ?? bot.name ?? "bot"}: ${t}`;
    strange("bot", plan.bots[i], at);
    no(/^[a-z0-9][a-z0-9-]{0,39}$/.test(bot.key ?? ""), at("key must be short, lowercase and without spaces"));
    for (const unique of [`key ${bot.key}`, `name ${String(bot.name).toLowerCase()}`]) {
      no(!seen.has(unique), at(`${unique} is used twice`));
      seen.add(unique);
    }
    no(String(bot.name ?? "").startsWith(`${project.prefix} `), at(`name must start with "${project.prefix} ", so that projects never mix`));
    for (const field of ["name", "title", "description"]) {
      no(String(bot[field] ?? "").trim(), at(`${field} is missing`));
      no(String(bot[field] ?? "").length <= MAX[field], at(`${field} is longer than ${MAX[field]} characters`));
    }
    hint(String(bot.description ?? "").length <= GOOD.description, at(`description has ${String(bot.description).length} characters; teammates see the first ${GOOD.description}`));
    for (const field of ["owns", "why", "removeWhen"]) no(bot[field], at(`${field} is missing: a bot without it has no reason to exist`));
    no(bot.provider && bot.model, at("provider and model are missing. The IDs come from openbot-setup.mjs look (inside OpenBot: list_models)"));
    hint(!bot.provider || PROVIDERS.includes(bot.provider), at(`provider ${bot.provider} is new to this script; list_models decides`));
    no(EFFORTS.includes(bot.effort), at(`effort must be one of ${EFFORTS.join(", ")}`));
    no(EFFORTS.indexOf(bot.effort) <= EFFORTS.indexOf("medium") || bot.effortReason, at(`effort ${bot.effort} needs effortReason: start at medium`));
    no(["full", "workspace"].includes(bot.access), at("access must be full or workspace"));
    no(bot.role !== "configurator", at("the configurator serves all projects and does not belong in a project plan"));
    hint(!/watch ?dog|\bvigia\b|sentinel|\bw[äa]chter\b|vigilante/i.test(`${bot.role} ${bot.name} ${bot.title}`), at("looks like a bot that watches other bots. See 'A bot that seems stuck' in operations.md"));

    no(bot.backups.length <= MAX.backups, at(`OpenBot accepts ${MAX.backups} backup models`));
    for (const b of bot.backups) {
      no(b.provider && b.model, at("each backup needs provider and model"));
      no(["lower", "equal"].includes(b.cost), at(`backup ${b.model}: cost must be "lower" or "equal". A dearer one needs a new decision of the PO`));
      no(b.effort === undefined || EFFORTS.includes(b.effort), at(`backup ${b.model}: unknown effort ${b.effort}`));
    }
    no(bot.backupSwitchAt === undefined || between(bot.backupSwitchAt, 1, 50), at("backupSwitchAt is the percent left, 1 to 50"));

    if (!bot.instructions) errors.push(at("instructions is missing: the path of the approved text"));
    else if (!bot.rules) errors.push(at(`instructions not found or empty: ${bot.instructions}`));
    else {
      no(bot.rules.length <= MAX.rules, at(`instructions have ${bot.rules.length} characters; OpenBot accepts ${MAX.rules}`));
      hint(bot.rules.length <= GOOD.rules, at(`instructions have ${bot.rules.length} characters and are read in every session; aim for 2,500`));
      no(!/\{\{/.test(bot.rules), at("template text {{…}} was left in the instructions"));
      no(!secretIn(bot.rules), at(`the instructions contain something that looks like a ${secretIn(bot.rules)}`));
    }
    for (const s of bot.skills) no(s.from, at(`skill ${s.name} not found: use a bundled name or a folder with SKILL.md`));

    const names = new Set();
    for (const r of bot.routines) {
      const of = (t) => at(`routine ${r.name ?? "?"}: ${t}`);
      no(r.name && r.name.length <= MAX.name, of(`name is missing or longer than ${MAX.name} characters`));
      no(!names.has(r.name), of("name is used twice"));
      names.add(r.name);
      strange("routine", r, of);
      no(r.effort === undefined || (r.model && EFFORTS.includes(r.effort)), of(`effort needs a model beside it and must be one of ${EFFORTS.join(", ")}`));
      no(r.instruction && r.instruction.length <= MAX.routine, of("instruction is missing or too long"));
      no(r.approvalRef, of("approvalRef is missing: each routine is a yes of its own, because it spends every time"));
      no(!r.active || bot.id, of("starts paused. Set active to true only after the pilot"));
      const gap = scheduleGap(r.schedule);
      if (typeof gap === "string") errors.push(of(gap));
      else {
        no(gap >= 3, of("OpenBot does not run a routine more often than every 3 minutes"));
        no(gap >= GOOD.gap || r.checkScript, of(`wakes a model every ${gap} minutes. Use ${GOOD.gap} or more, or a check script`));
      }
      if (r.checkScript) {
        const { file, content, runs } = r.checkScript;
        no(/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(file ?? "") && content, of('checkScript needs file (a plain name) and content, or is "vault-changed" or "missed-issues owner/name label"'));
        no(process.platform !== "win32" || /\.(cmd|bat|ps1|exe)$/i.test(file ?? ""), of("on Windows a check script ends in .cmd, .bat or .ps1"));
        no(!secretIn(content ?? ""), of("the check script contains something that looks like a secret"));
        no(!runs || fs.existsSync(runs), of(`${runs} does not exist yet: run vault.mjs init for this project again, it only adds what is missing`));
      }
    }
  }
  hint(bots.length <= GOOD.bots, `${bots.length} bots. Each one needs its own proof: read why and removeWhen again, and ask if a script, a skill or a routine would do`);
  hint(bots.length !== 2 || !bots.some((b) => b.role === "coordinator"), "a coordinator with one bot to coordinate: one owner does the same for less");
  hint(list(plan.refusedRoles).length, "refusedRoles is empty: write which roles you considered and why they are not needed");
  for (const w of list(plan.workflows)) {
    strange("workflow", w, (t) => `workflow ${w.title}: ${t}`);
    no(w.title && w.spec, "each workflow needs title and spec");
    no(w.approvalRef, `workflow ${w.title}: approvalRef is missing`);
  }
  return { errors, warnings };
}

// ---------------------------------------------------------------- the order

const block = (name, text) => `-----BEGIN ${name}-----\n${text.trimEnd()}\n-----END ${name}-----`;

function routineArgs(bot, r, own) {
  return {
    ...(own ? {} : { agentId: bot.id ?? `<id of ${bot.key}>` }),
    name: r.name,
    instruction: r.instruction,
    schedule: r.schedule,
    active: r.active === true,
    timezone: r.timezone,
    ...(r.schedule.kind === "once" ? {} : { limitPolicy: r.limitPolicy ?? "skip", missedPolicy: r.missedPolicy ?? "skip" }),
    ...(own ? { checkScript: r.checkScript.file } : {}),
  };
}

/** What a bot reads about its own setup: when it is created, and again when its rules or scripts change. */
function setupMessage(ctx, bot, isNew) {
  const { project } = ctx;
  const steps = [
    `Your standing rules are the text between the two lines. OpenBot loads them from AGENTS.md in your workspace. If that file does not hold exactly this text, save it there unchanged.\n${block("AGENTS.md", bot.rules)}`,
    `Read the project map, ${ctx.map}, and the note C01 that it names. Nothing else. If you cannot open them, answer "vault not available" and stop.`,
    "Write SETUP.md in your workspace, in your own words and at most 120 words: your role, the result you own, three things you must not do, the path of the state note, and what you are waiting for.",
  ];
  for (const r of bot.routines.filter((x) => x.checkScript))
    steps.push(
      `Create one routine. Only you can do it, because it has a check script. First make sure that scripts/${r.checkScript.file} in your workspace holds exactly the text between the two lines. Then call create_routine with the values below, or update_routine if you already have a routine with this name.\n${block(`scripts/${r.checkScript.file}`, r.checkScript.content.replace(/\r\n/g, "\n"))}\n${JSON.stringify(routineArgs(bot, r, true))}`,
    );
  steps.push(`Answer with one line: ${isNew ? '"Ready, waiting for the first batch."' : "what changed for you."}`);
  return [
    `Setup of ${bot.name} for project ${project.name}, approved by ${ctx.plan.approval?.by} on ${ctx.plan.approval?.on}.`,
    "This message is configuration only. Do no project work, make no plans and write to no other bot because of it.",
    `Write to ${ctx.plan.approval?.by} and in the vault in ${LANGUAGES[project.language]}.`,
    "",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n");
}

function profileArgs(bot) {
  return {
    agentId: bot.id ?? `<id of ${bot.key}>`,
    name: bot.name,
    title: bot.title,
    description: bot.description,
    provider: bot.provider,
    model: bot.model,
    reasoningEffort: bot.effort,
    ...(bot.providerAccountId ? { providerAccountId: bot.providerAccountId } : {}),
    backupModels: bot.backups.length
      ? {
          automatic: true,
          order: bot.backups.map((b) => ({ provider: b.provider, model: b.model, ...(b.effort ? { reasoningEffort: b.effort } : {}) })),
          ...(bot.backupSwitchAt ? { switchAtPercentLeft: bot.backupSwitchAt } : {}),
        }
      : null,
    ...(bot.access === "workspace" ? { access: "workspace" } : {}),
    ...(bot.computerUse ? {} : { computerUse: false }),
  };
}

/** Recognises what a bot was told. Who approved and when is left out: a new date alone must not restart every bot. */
const told = (ctx, bot) => hash(setupMessage({ ...ctx, plan: { ...ctx.plan, approval: {} } }, bot, true));
const stale = (ctx) => ctx.bots.filter((b) => b.id && b.told && b.told !== told(ctx, b));

function buildOrder(ctx) {
  const { plan, project, bots } = ctx;
  const steps = [];
  const missing = bots.filter((b) => !b.id);
  steps.push(
    "Call list_models and list_agents once. If a model below is not listed, or another bot already uses one of these names, change nothing there and write it in notDone.",
  );
  if (missing.length)
    steps.push(
      `Create these bots with create_agent, one call each, and note their ids:\n${missing
        .map((b) =>
          [
            JSON.stringify({ name: b.name, title: b.title, description: b.description, provider: b.provider, model: b.model, reasoningEffort: b.effort }),
            `with this initialMessage:\n${block(`message for ${b.key}`, setupMessage(ctx, b, true))}`,
          ].join("\n"),
        )
        .join("\n")}`,
    );
  steps.push(
    `Sidebar: use list_sections. If there is no section named "${project.name}", make it with create_section. Put ${bots.map((b) => b.name).join(", ")} in it with assign_agent_section.`,
    `Call update_profile once for each bot, with exactly these values:\n${bots.map((b) => JSON.stringify(profileArgs(b))).join("\n")}`,
    `Call list_routines for each of these bots. If one is named "Check-in" and is active, pause it with update_routine.`,
  );
  const plain = bots.flatMap((b) => b.routines.filter((r) => !r.checkScript).map((r) => JSON.stringify(routineArgs(b, r, false))));
  if (plain.length)
    steps.push(`Routines: for each line, use create_routine, or update_routine if that bot already has one with this name. Do not test them.\n${plain.join("\n")}`);
  for (const b of bots.filter((x) => list(x.folders).length && x.access === "workspace"))
    steps.push(`Call add_agent_folders with ${JSON.stringify({ agentId: b.id ?? `<id of ${b.key}>`, folders: b.folders })}. The PO gets a card.`);
  if (plan.coAuthorLine === "off") steps.push('Call set_commit_co_author with {"enabled": false}. The PO gets a card.');
  const workflows = list(plan.workflows);
  for (const w of workflows)
    steps.push(
      `Workflow "${w.title}": build it with edit_workflow, ${w.active ? "with the trigger that the text names" : "without any trigger, so that nothing starts by itself"}. If it exists, change that one.\n${block("workflow", w.spec)}`,
    );
  for (const b of stale(ctx))
    steps.push(
      `The rules of ${b.name} changed. Call start_new_chat with {"agentId":"${b.id}"}, then send it this with send_message:\n${block(`message for ${b.key}`, setupMessage(ctx, b, false))}`,
    );
  const shape = {
    bots: [
      {
        key: "", id: "", name: "", title: "", provider: "", model: "", reasoningEffort: "", access: "", computerUse: false,
        backupModels: null, routines: [{ name: "", active: false }], pendingRuntime: null, section: "",
      },
    ],
    ...(workflows.length ? { workflows: [{ title: "", trigger: "" }] } : {}),
    notDone: [{ what: "", message: "" }],
  };
  steps.push(
    `Call read_agent for each of these bots (keys: ${bots.map((b) => `${b.key} = ${b.id ?? b.name}`).join(", ")}) and list_sections once${workflows.length ? ", and read_workflow for each workflow" : ""}. Answer with only this JSON, filled with what these tools returned, not with what this order asked for. section is the name of the section that holds the bot.${workflows.length ? ' trigger is "none", or what starts the workflow.' : ""} notDone is an empty list when nothing was refused.\n${JSON.stringify(shape)}`,
  );
  return [
    `CONFIGURATION ORDER | ${project.name} (${project.prefix}) | approved by ${plan.approval?.by} on ${plan.approval?.on}, ${plan.approval?.ref}`,
    "Apply exactly this and nothing else: no extra bots, no better model, no project work. Touch no bot that is not named here.",
    "If a tool refuses, do not look for another way: write the exact message in notDone and go on with the next step.",
    "",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n");
}

// ---------------------------------------------------------------- without a model

/** The settings that openbot-cli can change in a bot that exists, as short marks. */
const settingsOf = (bot) => ({
  profile: hash(JSON.stringify([bot.name, bot.title, bot.description])),
  model: hash(JSON.stringify([bot.provider, bot.model, bot.effort])),
  routines: Object.fromEntries(bot.routines.map((r) => [r.name, hash(JSON.stringify([r.instruction, r.schedule, r.active === true]))])),
});

/** Everything else in the plan. While this stays equal, openbot-cli can do the whole change. */
function restOf(ctx) {
  const bots = ctx.bots.map((b) => ({
    ...b, told: null, name: b.key, title: "", description: "", provider: "", model: "", effort: "",
    routines: b.routines.map((r) => ({ ...r, instruction: "", schedule: { kind: r.schedule.kind === "once" ? "once" : "" }, active: false })),
  }));
  const plain = { ...ctx, bots, plan: { ...ctx.plan, approval: {} } };
  return hash([buildOrder(plain), ...bots.map((b) => setupMessage(plain, b, true))].join("\n"));
}

function remember(ctx) {
  for (const b of ctx.bots) b.applied = settingsOf(b);
  ctx.saved.$rest = restOf(ctx);
}

const sorted = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const equalJson = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/**
 * What changed since the last order, if openbot-cli can do all of it; null when the configurator is needed. Only reads.
 * The command line cannot create a routine with a limit policy, nor change policies, time zone or check script.
 */
async function withoutModel(ctx, agents) {
  if (ctx.saved.$order?.state !== "completed" || ctx.saved.$rest !== restOf(ctx)) return null;
  const work = [];
  for (const bot of ctx.bots) {
    if (!bot.id || !bot.applied) return null;
    const wanted = settingsOf(bot);
    const routines = bot.routines.filter((r) => wanted.routines[r.name] !== bot.applied.routines?.[r.name]);
    const job = { bot, profile: wanted.profile !== bot.applied.profile, model: wanted.model !== bot.applied.model, routines: [] };
    if (!job.profile && !job.model && !routines.length) continue;
    if (!agents.some((a) => a.id === bot.id)) return null;
    const now = routines.length ? await openbotCli(["routine", "list", bot.id], { timeoutMs: 20_000 }) : null;
    if (now && !now.ok) return null;
    for (const r of routines) {
      const found = list(now.routines).filter((x) => same(x.name, r.name));
      const is = found[0];
      // A routine that says nothing about a limit waits; one that says nothing about a missed run skips it.
      const fits =
        found.length === 1 && is.trigger?.schedule && is.timezone === r.timezone && (is.checkScript ?? null) === (r.checkScript?.file ?? null) &&
        (r.schedule.kind === "once" || ((is.limitPolicy ?? "wait") === (r.limitPolicy ?? "skip") && (is.missedPolicy ?? "skip") === (r.missedPolicy ?? "skip")));
      if (!fits) return null;
      job.routines.push({ ...r, id: is.id });
    }
    work.push(job);
  }
  return work;
}

const describeWork = (work) =>
  work.map(({ bot, profile, model, routines }) =>
    [`${bot.name}:`, [profile && "name, title and description", model && `${bot.provider} ${bot.model}, ${bot.effort}`, ...routines.map((r) => `routine ${r.name} (${r.active ? "on" : "paused"})`)].filter(Boolean).join("; ")].join(" "));

/** Does that work and puts what OpenBot answered in the read-back. A refusal stops it: no other way is tried. */
async function applyWithoutModel(ctx, work) {
  const file = `${ctx.base}.readback.json`;
  const back = readJson(file, { bots: [] });
  for (const { bot, profile, model, routines } of work) {
    const is = list(back.bots).find((b) => b.id === bot.id) ?? {};
    const run = async (what, args, input) => {
      const answer = await openbotCli(args, { input, timeoutMs: 60_000 });
      if (!answer.ok) throw new Refused(`${bot.name}, ${what}: ${answer.error ?? "no reason given"}`, answer.exitCode || 1);
      return answer;
    };
    if (profile) {
      const { agent } = await run("name, title and description", ["agent", "profile", bot.id, "--name", bot.name, "--title", bot.title, "--description", bot.description]);
      Object.assign(is, { name: agent.name, title: agent.title });
    }
    if (model) {
      const { agent } = await run("model", ["agent", "set-model", bot.id, bot.model, "--provider", bot.provider, "--effort", bot.effort]);
      Object.assign(is, { provider: agent.provider, model: agent.model, reasoningEffort: agent.reasoningEffort });
    }
    for (const r of routines)
      await run(`routine ${r.name}`, ["routine", "update", bot.id, r.id, "--instruction", "-", "--schedule", JSON.stringify(r.schedule), r.active ? "--resume" : "--pause"], r.instruction);
    if (routines.length) {
      const now = list((await run("routines", ["routine", "list", bot.id])).routines);
      for (const r of routines) {
        const saved = now.find((x) => x.id === r.id);
        // OpenBot masks e-mail addresses and secrets in what it returns, so such a text cannot be compared. 0.96.5 did not say so.
        const text = list(saved?.hiddenFields).includes("instruction") || /\[redacted(-[a-z]+)?\]/.test(saved?.instruction ?? "") || clean(saved?.instruction ?? "") === clean(r.instruction);
        if (!text || !equalJson(saved.trigger?.schedule, r.schedule)) throw new Refused(`${bot.name}, routine ${r.name}: OpenBot said yes, but the text or the schedule it saved is another`, 1);
      }
      is.routines = now.map(({ name, active }) => ({ name, active }));
    }
  }
  writeJson(file, { ...back, readOn: new Date().toISOString() });
}

class Refused extends Stop {}

/** What only a person can do for this plan. */
function clicks(ctx) {
  const out = [];
  for (const b of ctx.bots) {
    if (b.computerUse) out.push(`${b.name}: settings › Permissions › Computer Use, on`);
    if (list(b.folders).length && b.access === "workspace") out.push(`${b.name}: accept the card for the folders ${b.folders.join(", ")}`);
    for (const r of b.routines.filter((x) => x.model && !(same(x.model, b.model) && same(x.effort ?? b.effort, b.effort))))
      out.push(`${b.name}, routine ${r.name}: open the routine › Model, choose ${[r.provider, r.model, r.effort].filter(Boolean).join(" ")} (no tool can set it)`);
  }
  if (ctx.plan.coAuthorLine === "off") out.push("accept the card that turns off the co-author line in commits (it applies to all bots on this server)");
  return out;
}

// ---------------------------------------------------------------- files in each bot's workspace

function workspaceOf(bot) {
  if (!/^[\w-]+$/.test(bot.id ?? "")) return null;
  const { agentsDir } = findOpenBot();
  return [path.join(agentsDir, bot.id), path.join(path.dirname(agentsDir), "Bots", bot.id)].find((p) => fs.existsSync(p)) ?? null;
}

const targets = (home, skill) => SKILL_FOLDERS.map((f) => path.join(home, f, skill.name));

function writeFiles(ctx) {
  const done = [];
  const missing = [];
  for (const bot of ctx.bots) {
    const home = workspaceOf(bot);
    if (!home) {
      missing.push(bot.name);
      continue;
    }
    const rules = path.join(home, "AGENTS.md");
    const old = fs.existsSync(rules) ? fs.readFileSync(rules, "utf8") : "";
    if (clean(old) !== clean(bot.rules)) {
      if (clean(old) && !old.includes(MARK)) {
        const copy = path.join(home, `AGENTS.before-${Date.now()}.md`);
        fs.writeFileSync(copy, old, { flag: "wx" });
        done.push(`${bot.name}: earlier AGENTS.md kept as ${path.basename(copy)}`);
      }
      fs.writeFileSync(rules, bot.rules);
      done.push(`${bot.name}: AGENTS.md`);
    }
    for (const skill of bot.skills) {
      for (const target of targets(home, skill)) {
        fs.cpSync(skill.from, target, { recursive: true });
        if (skill.main !== "SKILL.md") fs.renameSync(path.join(target, skill.main), path.join(target, "SKILL.md"));
      }
      done.push(`${bot.name}: skill ${skill.name}`);
    }
    for (const { checkScript } of bot.routines.filter((r) => r.checkScript)) {
      fs.mkdirSync(path.join(home, "scripts"), { recursive: true });
      fs.writeFileSync(path.join(home, "scripts", checkScript.file), checkScript.content, { mode: 0o755 });
      done.push(`${bot.name}: scripts/${checkScript.file}`);
    }
  }
  return { done, missing };
}

// ---------------------------------------------------------------- verify

function compare(ctx) {
  const back = readJson(`${ctx.base}.readback.json`, null);
  const rows = [];
  const row = (bot, what, wanted, found, result) => rows.push({ bot: bot.name, what, wanted, found, result });
  const test = (bot, what, wanted, found) =>
    row(bot, what, wanted, found, found === undefined || found === null || found === "" ? "MISSING" : same(wanted, found) ? "OK" : "DIFFERENT");
  const chain = (order) => list(order).map((b) => `${b.provider} ${b.model}`).join(" > ") || "none";
  for (const bot of ctx.bots) {
    const is = list(back?.bots).find((b) => (bot.id && b.id === bot.id) || b.key === bot.key);
    if (!is) row(bot, "read-back", "read_agent", back ? "not in plan.readback.json" : "no plan.readback.json yet", "MISSING");
    else {
      if (bot.id) test(bot, "id", bot.id, is.id);
      test(bot, "name", bot.name, is.name);
      test(bot, "title", bot.title, is.title);
      test(bot, "provider", bot.provider, is.provider);
      test(bot, "model", bot.model, is.model);
      test(bot, "effort", bot.effort, is.reasoningEffort);
      test(bot, "access", bot.access, is.access);
      test(bot, "Computer Use", bot.computerUse ? "on" : "off", is.computerUse === undefined ? undefined : is.computerUse ? "on" : "off");
      const wanted = chain(bot.backups);
      const found = chain(is.backupModels?.order);
      const manual = bot.backups.length && is.backupModels && is.backupModels.automatic !== true;
      row(bot, "backups", wanted, manual ? `${found} (not automatic)` : found, same(wanted, found) && !manual ? "OK" : "DIFFERENT");
      for (const r of bot.routines) {
        const now = list(is.routines).find((x) => same(x.name, r.name));
        test(bot, `routine ${r.name}`, r.active ? "on" : "paused", now && (now.active ? "on" : "paused"));
      }
      for (const x of list(is.routines).filter((x) => x.active && !bot.routines.some((r) => same(r.name, x.name))))
        row(bot, `routine ${x.name}`, "not in the plan", "on", "DIFFERENT");
      if (is.pendingRuntime) row(bot, "model change", "applied", "waits for the next turn", "DIFFERENT");
      test(bot, "section", ctx.project.name, is.section);
    }
    const home = workspaceOf(bot);
    if (!home) {
      row(bot, "files", "workspace on this computer", bot.id ? "folder not found" : "bot has no ID yet", "MISSING");
      continue;
    }
    const read = (...parts) => {
      const file = path.join(home, ...parts);
      return fs.existsSync(file) ? clean(fs.readFileSync(file, "utf8")) : null;
    };
    const file = (what, wanted, found) =>
      row(bot, what, "approved text", found === null ? "no file" : found === clean(wanted) ? "equal" : "other text", found === null ? "MISSING" : found === clean(wanted) ? "OK" : "DIFFERENT");
    file("AGENTS.md", bot.rules, read("AGENTS.md"));
    for (const s of bot.skills)
      for (const folder of SKILL_FOLDERS) file(`${folder}/${s.name}`, fs.readFileSync(path.join(s.from, s.main), "utf8"), read(folder, s.name, "SKILL.md"));
    for (const r of bot.routines.filter((x) => x.checkScript)) file(`scripts/${r.checkScript.file}`, r.checkScript.content, read("scripts", r.checkScript.file));
    const understood = read("SETUP.md");
    const length = understood?.split(/\s+/).length ?? 0;
    const enough = length >= GOOD.setupWords;
    row(bot, "SETUP.md", "its role, limits and state note in its own words", !understood ? "not yet" : enough ? "written" : `only ${length} words`, !understood ? "MISSING" : enough ? "OK" : "DIFFERENT");
    if (understood) rows.at(-1).text = understood;
  }
  const flows = { name: "Workflows" };
  for (const w of list(ctx.plan.workflows)) {
    const is = list(back?.workflows).find((x) => same(x.title, w.title));
    const starts = is && !["", "none", "null"].includes(String(is.trigger ?? "").trim().toLowerCase());
    row(flows, w.title, w.active ? "starts by itself" : "built, without a trigger", !is ? "not in the read-back" : starts ? `starts with ${is.trigger}` : "built, without a trigger", !is ? "MISSING" : Boolean(w.active) === starts ? "OK" : "DIFFERENT");
  }
  const notDone = list(back?.notDone);
  const equal = notDone.length === 0 && rows.every((r) => r.result === "OK");
  const lines = [];
  for (const bot of [...ctx.bots, ...(rows.some((r) => r.bot === flows.name) ? [flows] : [])]) {
    lines.push(`${bot.name}${bot.id ? ` (${bot.id})` : ""}`);
    for (const r of rows.filter((x) => x.bot === bot.name))
      lines.push(`  ${r.result.padEnd(9)} ${r.what}: ${r.result === "OK" ? r.found : `wanted ${r.wanted}, found ${r.found ?? "nothing"}`}`);
    const text = rows.find((r) => r.bot === bot.name && r.text)?.text;
    if (text) lines.push(...text.split("\n").map((l) => `    | ${l}`));
  }
  if (rows.some((r) => r.what === "access" && r.result === "DIFFERENT" && r.wanted === "full"))
    lines.push("Access can only be widened by the PO: the bot's settings › Permissions.");
  if (rows.some((r) => r.what === "SETUP.md" && r.result === "MISSING"))
    lines.push("SETUP.md comes from the bot's first turn. If it is still working, run verify again in a minute.");
  if (rows.some((r) => r.what === "SETUP.md" && r.result === "DIFFERENT"))
    lines.push("A bot that writes almost nothing in SETUP.md has not shown that it understood its role. Ask it again before the pilot.");
  for (const n of notDone) lines.push(`NOT DONE  ${typeof n === "string" ? n : `${n.what}: ${n.message ?? ""}`}`);
  lines.push(equal ? "Everything equals the plan." : "There are differences. Report them as they are; do not call this done.");
  return { ok: equal, rows, notDone, text: lines.join("\n") };
}

// ---------------------------------------------------------------- send

function newConfigurator(c) {
  const file = path.join(ASSETS, "agent-files", "configurator.md");
  const note = parseNote(fs.readFileSync(file, "utf8"));
  const pick = (key, fallback) => c[key] ?? note.props?.[key] ?? fallback;
  const known = Boolean(c.provider && c.model);
  const values = {
    name: pick("name", "Configurator"), title: pick("title"), description: pick("description"),
    ...(known ? { provider: c.provider, model: c.model } : {}), reasoningEffort: c.effort ?? "low",
  };
  const choose = known ? "" : "First call list_models. For provider and model, take the cheapest model that uses tools reliably, only from providers that I already pay for and that are signed in here.\n";
  return `Create one agent with create_agent.\n${choose}Use exactly these ${known ? "" : "other "}values:\n${JSON.stringify(values)}\nIts initialMessage is the text between the two lines, unchanged:\n${block("message", clean(note.body))}`;
}

/** The only manual start: one text to paste and one switch, both once per computer. */
const bringConfigurator = (c, why) =>
  [
    `${c.name ?? c.id ?? "The configurator"} is not reachable by scripts. The PO does this once, for this bot only:`,
    "  a. OpenBot is open. If the bot does not exist yet, paste the text below in the chat of any bot.",
    "  b. In its settings › Permissions, turn on Local scripts.",
    "Then run the same command again.",
    ...(why ? [`OpenBot's command line said: ${why}`] : []),
    "",
    newConfigurator(c),
  ].join("\n");

// ---------------------------------------------------------------- look

const LOOK = `READ ONLY. A local script asks for facts for the PO. Change nothing, create nothing, write to nobody.
1. Call list_models. For a provider that is signed in and has omittedModels above 0, call it once more with that provider.
2. Call read_usage, list_agents and list_sections.
3. Answer with only this JSON. Copy IDs exactly. Leave out providers that are not signed in. List at most 15 models per
provider: the default, those in use, then the newest. What a tool calls unavailable or does not report is null, never 0.
{"providers":[{"provider":"","account":"","models":[{"id":"","name":"","efforts":[""]}],"left":[{"window":"","percent":0,"resets":""}]}],"bots":[{"id":"","name":"","title":"","state":""}],"sections":[""],"notRead":[{"what":"","message":""}]}`;

/** One read-only question to the configurator, before a plan exists: models, quota, bots, sections. */
async function look(opts) {
  const limit = minutes(opts.timeout ?? "4m");
  const answer = await openbotCli(["list"], { timeoutMs: 20_000 });
  const agents = list(answer.agents);
  const boss = opts.configurator
    ? agents.find((a) => a.id === opts.configurator || same(a.name, opts.configurator))
    : (agents.find((a) => /[ck]onfigura/i.test(a.name)) ?? (agents.length === 1 ? agents[0] : null));
  if (!boss) {
    const unknown = "Until then, model IDs and quotas are not known: do not guess them.";
    if (agents.length) return { ok: false, exit: 5, text: `Scripts reach: ${agents.map((a) => a.name).join(", ")}. Name one with --configurator. ${unknown}` };
    return { ok: false, exit: 5, text: `${unknown}\n${bringConfigurator({ name: opts.configurator }, answer.ok ? null : answer.error)}` };
  }
  const turn = await openbotCli(["run", boss.id, "-", "--wait", "--timeout", `${Math.ceil(limit / 1000)}s`], { input: LOOK, timeoutMs: limit + 60_000 });
  const facts = turn.ok ? readAnswer(turn, "providers") : null;
  if (!facts)
    return { ok: false, exit: turn.ok ? 1 : turn.exitCode, text: `${boss.name} gave no usable answer: ${(answersOf(turn).join("\n") || String(turn.error ?? turn.status)).slice(0, 800)}` };
  const text = [
    ...facts.providers.map((p) => {
      const left = list(p.left).map((w) => `${w.window}: ${w.percent === null || w.percent === undefined ? "not known" : `${w.percent}% left`}${w.resets ? `, resets ${w.resets}` : ""}`);
      const models = list(p.models).map((m) => `  ${m.id}${m.name && m.name !== m.id ? ` (${m.name})` : ""}${list(m.efforts).length ? `: ${m.efforts.join(", ")}` : ""}`);
      return [`${p.provider}${p.account ? ` (${p.account})` : ""} | ${left.join("; ") || "quota not known"}`, ...models].join("\n");
    }),
    `Bots: ${list(facts.bots).map((b) => `${b.name}${b.state ? ` (${b.state})` : ""}`).join(", ") || "none"}`,
    `Sections: ${list(facts.sections).join(", ") || "none"}`,
    ...list(facts.notRead).map((n) => `Not read: ${n.what}: ${n.message}`),
  ];
  return { ok: true, exit: 0, configurator: { id: boss.id, name: boss.name }, ...facts, text: text.join("\n") };
}

async function findConfigurator(ctx) {
  const answer = await openbotCli(["list"], { timeoutMs: 20_000 });
  const wanted = [ctx.configurator.id, ctx.configurator.name].filter(Boolean);
  const agents = list(answer.agents);
  const agent = agents.find((a) => wanted.some((w) => a.id === w || same(a.name, w)));
  return agent ? { agent, agents } : { agents, problem: bringConfigurator(ctx.configurator, answer.ok ? null : answer.error) };
}

const minutes = (text) => {
  const m = /^(\d+)(s|m|h)$/.exec(text);
  if (!m) throw new Stop("--timeout looks like 90s, 8m or 1h", 2);
  return Number(m[1]) * { s: 1000, m: 60_000, h: 3_600_000 }[m[2]];
};

/** All that a bot answered, oldest first. Since 0.96.9 OpenBot can continue a task, and the last answer is then only a short line. */
const answersOf = (turn) => [...list(turn.earlierAnswers), turn.answer].filter(Boolean).map(String);

/** The newest answer that holds the JSON. */
function readAnswer(turn, key = "bots") {
  for (const text of answersOf(turn).reverse()) {
    try {
      const data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      if (Array.isArray(data[key])) return data;
    } catch {
      // Not this one.
    }
  }
  return null;
}

/** A configurator without rules gets the standard ones. Rules that somebody wrote are left alone. */
function configuratorRules(boss, write) {
  const home = workspaceOf(boss);
  if (!home) return null;
  const file = path.join(home, "AGENTS.md");
  const text = `${/-----BEGIN AGENTS\.md-----\r?\n([\s\S]*?)\r?\n-----END/.exec(fs.readFileSync(path.join(ASSETS, "agent-files", "configurator.md"), "utf8"))[1]}\n`;
  const now = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (clean(now) === clean(text)) return null;
  if (now.trim()) return `${boss.name} has its own AGENTS.md, which was left alone. The order also works with it; if the bot misbehaves, compare it with assets/agent-files/configurator.md`;
  if (write) fs.writeFileSync(file, text);
  return `${write ? "Gave" : "- gives"} ${boss.name} the standard rules of a configurator (it has no AGENTS.md)`;
}

async function send(ctx, opts) {
  const toCreate = ctx.bots.filter((b) => !b.id);
  const limit = minutes(opts.timeout ?? "8m");
  const found = await findConfigurator(ctx);
  const work = opts.again ? null : await withoutModel(ctx, found.agents);
  if (!opts.yes) {
    const lines = [
      "Dry run: nothing was changed. With --yes this command:",
      ...(found.agent ? [configuratorRules(found.agent, false)].filter(Boolean) : []),
      ...(toCreate.length ? [`- creates ${toCreate.map((b) => `${b.name} (${b.provider} ${b.model}, ${b.effort})`).join("; ")}`] : ["- creates no bot: all have an ID"]),
      "- writes AGENTS.md, skills and check scripts in each bot's workspace",
      ...(work
        ? work.length
          ? describeWork(work).map((w) => `- changes directly, without a model: ${w}`)
          : ["- sends no order: nothing in it changed since the last one"]
        : [`- sends ${ctx.configurator.name ?? ctx.configurator.id} one order with the other settings (see: order) and reads the result back`]),
      "- compares everything with the plan",
      ...clicks(ctx).map((c) => `Only the PO can click: ${c}`),
      found.agent ? `${found.agent.name} is reachable (${found.agent.id}).` : work ? "The configurator is not reachable, and this change does not need it." : `\n${found.problem}`,
    ];
    return { ok: true, dryRun: true, toCreate: toCreate.map((b) => b.name), reachable: Boolean(found.agent), exit: 0, text: lines.join("\n") };
  }
  if (!found.agent && !work) return { ok: false, exit: 5, text: found.problem };

  const log = [];
  const boss = found.agent;
  if (boss && ctx.vault && readVaultConfig(ctx.vault)) {
    const file = path.join(ctx.vault, ".bot-team", "config.json");
    const config = readJson(file);
    if (config.configurator?.id !== boss.id) writeJson(file, { ...config, configurator: { id: boss.id, name: boss.name } });
  }

  const rules = boss && configuratorRules(boss, true);
  if (rules) log.push(rules);
  for (const bot of toCreate) {
    const message = setupMessage(ctx, bot, true);
    const answer = await openbotCli(
      [
        "agent", "create", boss.id, bot.name, "--title", bot.title, "--description", bot.description, "--provider", bot.provider,
        "--model", bot.model, "--effort", bot.effort, "--task", "-", "--id", `btp-${ctx.project.prefix}-${bot.key}`.toLowerCase(),
      ],
      { input: message, timeoutMs: 180_000 },
    );
    if (!answer.ok || !answer.agent?.id)
      return {
        ok: false,
        exit: answer.exitCode || 1,
        text: [...log, `${bot.name} was not created: ${answer.error ?? "no ID in the answer"}`, "Look at the message before repeating. Repeating is safe: the same bot is never created twice."].join("\n"),
      };
    bot.id = answer.agent.id;
    bot.told = told(ctx, bot);
    saveIds(ctx);
    log.push(`Created ${bot.name} (${bot.id}): ${answer.agent.provider} ${answer.agent.model}`);
  }

  // The folder of a new bot can take a moment to appear.
  for (let i = 0; i < 20 && ctx.bots.some((b) => !workspaceOf(b)); i += 1) await wait(500);
  const files = writeFiles(ctx);
  log.push(...files.done.map((d) => `Wrote ${d}`));
  if (files.missing.length) log.push(`No workspace on this computer for ${files.missing.join(", ")}: their files were not written`);

  if (work) {
    if (work.length) {
      try {
        await applyWithoutModel(ctx, work);
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        return { ok: false, exit: error.code, text: [...log, `OpenBot refused. ${error.message}`, "Nothing else was tried. When the reason is solved (a busy bot: when it is free), run the same command again; repeating is safe."].join("\n") };
      }
      log.push(...describeWork(work).map((w) => `Changed directly, without a model: ${w}`));
      ctx.saved.$order.hash = null; // the last order no longer says how the bots are
    } else log.push("This order was already carried out; it was not sent again (use --again to repeat it)");
    for (const b of ctx.bots) b.told = told(ctx, b);
    remember(ctx);
    saveIds(ctx);
    return finish(ctx, log, limit);
  }

  const order = buildOrder(ctx);
  if (order.length > MAX.order) throw new Stop(`the order has ${order.length} characters; OpenBot accepts ${MAX.order}. Shorten the instructions`);
  const mark = hash(order);
  const last = ctx.saved.$order;
  const repeat = last?.hash === mark;
  if (repeat && last.state === "completed" && !opts.again) log.push("This order was already carried out; it was not sent again (use --again to repeat it)");
  else {
    // Always a new number: OpenBot answers a key it saw in the last 24 hours with the old result, also for a plan that went
    // to something else and came back.
    const attempt = repeat && last.state === "open" ? last.attempt : (last?.attempt ?? 0) + 1;
    const key = `btp-${ctx.project.prefix}-order-${mark}-${attempt}`.toLowerCase();
    // A short chat keeps the configurator cheap. A busy one refuses, and the order simply waits its turn.
    if (!(repeat && last.state === "open")) await openbotCli(["agent", "new-chat", boss.id], { timeoutMs: 20_000 });
    ctx.saved.$order = { hash: mark, attempt, key, state: "open" };
    saveIds(ctx);
    console.error(`Order sent to ${boss.name}. Waiting up to ${opts.timeout ?? "8m"}; no tokens are spent by waiting.`);
    const answer = await openbotCli(["run", boss.id, "-", "--wait", "--timeout", `${Math.ceil(limit / 1000)}s`, "--id", key], {
      input: order,
      timeoutMs: limit + 60_000,
    });
    if (answer.deliveryId) ctx.saved.$order.deliveryId = answer.deliveryId;
    if ([3, 4, 5].includes(answer.exitCode)) {
      saveIds(ctx);
      const why = {
        3: `${boss.name} waits for the PO: open its chat in OpenBot and answer the card there.`,
        4: `${boss.name} is still working. Nothing is lost.`,
        5: `OpenBot stopped answering: ${answer.error}`,
      }[answer.exitCode];
      return { ok: false, exit: answer.exitCode, text: [...log, why, "Run the same command again to collect the result; the order is not repeated."].join("\n") };
    }
    ctx.saved.$order.state = answer.status ?? "failed";
    const back = answer.ok ? readAnswer(answer) : null;
    if (back) {
      const outdated = stale(ctx);
      for (const b of outdated) b.told = told(ctx, b);
      writeJson(`${ctx.base}.readback.json`, { readOn: new Date().toISOString(), ...back });
      // After a refusal the next change goes through the configurator again, with everything.
      if (list(back.notDone).length) delete ctx.saved.$rest;
      else remember(ctx);
      log.push(`${boss.name} finished; read-back saved in ${path.basename(ctx.base)}.readback.json`);
    } else if (answer.ok) ctx.saved.$order.state = "unreadable";
    saveIds(ctx);
    if (!back)
      return {
        ok: false,
        exit: 1,
        text: [...log, answer.ok ? `${boss.name} did not answer with the JSON. It said: ${answersOf(answer).join("\n").slice(0, 1500)}` : `The order ended as ${answer.status ?? "refused"}: ${answer.error ?? "no reason given"}`].join("\n"),
      };
  }
  return finish(ctx, log, limit);
}

async function finish(ctx, log, limit) {
  const until = Date.now() + Math.min(limit, 120_000);
  const ready = () => ctx.bots.every((b) => !workspaceOf(b) || fs.existsSync(path.join(workspaceOf(b), "SETUP.md")));
  while (!ready() && Date.now() < until) await wait(1000);
  const result = compare(ctx);
  return { ...result, exit: result.ok ? 0 : 1, text: [...log, "", result.text, ...clicks(ctx).map((c) => `Only the PO can click: ${c}`)].join("\n") };
}

// ---------------------------------------------------------------- main

async function main(argv) {
  let json = argv.includes("--json");
  try {
    const { command, extra, opts } = parseArgs(argv, ["yes", "again", "json", "help"]);
    json = Boolean(opts.json);
    if (!command || opts.help) {
      console.log(HELP);
      return opts.help ? 0 : 2;
    }
    if (!["look", "check", "order", "send", "files", "verify"].includes(command))
      throw new Stop(`unknown command ${command}. Use look, check, order, send, files or verify`, 2);
    const unknown = Object.keys(opts).find((o) => !["yes", "again", "json", "timeout", ...(command === "look" ? ["configurator"] : [])].includes(o));
    if (unknown) throw new Stop(`unknown option --${unknown}`, 2);
    if (command === "look") {
      const { exit, text, ...data } = await look(opts);
      console.log(json ? JSON.stringify(data.ok ? data : { ...data, error: text }, null, 2) : text);
      return exit;
    }
    if (extra.length !== 1) throw new Stop(`usage: openbot-setup.mjs ${command} plan.json`, 2);
    const ctx = loadPlan(extra[0]);
    const { errors, warnings } = checkPlan(ctx);
    const report = [...errors.map((e) => `ERROR ${e}`), ...warnings.map((w) => `warn  ${w}`)];
    let result;
    if (command === "check" || errors.length)
      result = {
        ok: errors.length === 0,
        exit: errors.length ? 1 : 0,
        text: [...report, `${errors.length} errors, ${warnings.length} warnings${errors.length && command !== "check" ? ". Nothing was done" : ""}`].join("\n"),
      };
    else if (command === "order") {
      const order = buildOrder(ctx);
      result = { ok: true, exit: 0, order, clicks: clicks(ctx), text: order };
    } else if (command === "files") {
      const { done, missing } = writeFiles(ctx);
      const text = [...done.map((d) => `Wrote ${d}`), ...missing.map((m) => `No workspace found for ${m}`), ...(done.length || missing.length ? [] : ["Nothing to write: all files are up to date"])];
      result = { ok: missing.length === 0, exit: missing.length ? 1 : 0, done, missing, text: text.join("\n") };
    } else if (command === "verify") {
      const compared = compare(ctx);
      result = { ...compared, exit: compared.ok ? 0 : 1 };
    } else result = await send(ctx, opts);
    const { exit, text, ...data } = result;
    if (json) console.log(JSON.stringify({ ...data, errors, warnings, ...(data.order || data.rows ? {} : { text }) }, null, 2));
    else {
      if (command === "send") for (const w of warnings) console.log(`warn  ${w}`);
      console.log(text);
    }
    return exit;
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    if (json) console.log(JSON.stringify({ ok: false, exitCode: error.code, error: error.message }));
    else console.error(`openbot-setup: ${error.message}`);
    return error.code;
  }
}

if (isMain(SELF, import.meta)) process.exitCode = await main(process.argv.slice(2));
