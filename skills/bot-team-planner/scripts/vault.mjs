#!/usr/bin/env node
// vault.mjs: creates, extends and checks a project vault (plain Markdown that Obsidian can open).
// No dependencies, Node 18+. Runs from the skill folder and from the copy in <vault>/.bot-team/.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const HERE = path.dirname(SELF);
const LANGS = ["en", "pt-BR", "es", "de", "it", "fr"];
const LAYERS = { canon: "10-Canon", work: "20-Work", corpus: "30-Corpus" };
const WAYFINDER = "Wayfinder";
const STALE_DAYS = 14;
const RESERVED = 5; // C01 to C05 have a fixed meaning; other decisions start at C06.

// Per type: ID letter, layer, allowed statuses (the first is the default), days until the review.
const TYPES = {
  map: { layer: null, statuses: ["current"], review: 90 },
  index: { layer: "corpus", statuses: ["current"], review: 90 },
  glossary: { layer: "canon", statuses: ["current"], review: 90 },
  state: {
    layer: "work",
    statuses: ["configurationOnly", "running", "partlyBlocked", "awaitingPo", "hold", "closed"],
    review: 7,
  },
  decision: { letter: "C", layer: "canon", statuses: ["active", "superseded", "revoked"], review: 90 },
  instruction: { letter: "I", layer: "canon", statuses: ["active", "superseded", "revoked"], review: 90 },
  interview: { letter: "Q", layer: "work", statuses: ["open", "confirmed"], review: 7 },
  task: {
    letter: "T",
    layer: "work",
    statuses: ["toDo", "inProgress", "blocked", "awaitingValidation", "done", "cancelled"],
    review: 7,
  },
  delivery: { letter: "E", layer: "work", statuses: ["awaitingAcceptance", "accepted", "returned"], review: 7 },
  document: { letter: "D", layer: "work", statuses: ["current", "outdated"], review: 90 },
  proposal: { letter: "P", layer: "work", statuses: ["inReview", "accepted", "rejected"], review: 14 },
  report: { letter: "N", layer: "work", statuses: ["current"], review: null },
  source: { letter: "F", layer: "corpus", statuses: ["current", "outdated"], review: 30 },
  study: { letter: "S", layer: "corpus", statuses: ["current", "inProgress", "outdated"], review: 30 },
  synthesis: { letter: "R", layer: "corpus", statuses: ["current", "outdated"], review: 30 },
};
const FIXED = ["map", "state", "index", "glossary"];
const APPROVED_TYPES = ["decision", "instruction"];
const FINISHED = [
  "superseded", "revoked", "accepted", "rejected", "done", "cancelled", "outdated", "closed", "confirmed", "returned",
];
const PROP_ORDER = [
  "id", "project", "layer", "type", "status", "owner", "updated", "reviewOn", "revision", "objective", "origin",
  "approvedBy", "approvedOn", "approvalRef", "expiresOn", "tags",
];
const WORD_LIMITS = { map: 200, project: 300, state: 250, report: 250 };

export const SECRETS = [
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["API key", /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["AWS key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google key", /\bAIza[0-9A-Za-z_-]{30,}/],
  ["signed token", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/],
  [
    "password or key",
    /(?:password|passwd|senha|contrase[nñ]a|passwort|mot de passe|api[ _-]?key|chave|clave|secret|(?<!PublicKey)token)["'`*]*\s*[:=]\s*["'`]?(?=[^\s"'`]*\d)(?=[^\s"'`]*[A-Za-z])[^\s"'`<>{}[\]()]{6,}/i,
  ],
];

const HELP = `Project vault. Commands:
  init   --vault <folder> --project "<name>" --prefix XX [--lang ${LANGS.join("|")}] [--po "<name>"] [--plain]
         [--history]  keeps a local version of every change with Git. Can be added later by running init again
         [--backup owner/name]  also sends every version to that private GitHub repository, which it creates if needed.
                      The notes leave this computer, so ask the PO first
  new    --vault <folder> --project XX --type <type> --title "<title>" [--body <file|->] [--owner "<who>"]
         [--objective OBJ-1] [--origin "<where>"] [--status <status>] [--review-on YYYY-MM-DD] [--tags a,b]
         [--id C03]  for the fixed notes C01 to C05; without it the script picks the next free number
         decisions and instructions also need --approved-by "<PO>" --approval-ref "<round, or chat and date>"
  revise --vault <folder> --project XX --id XX-C03 --body <file|-> --approved-by "<PO>" --approval-ref "<where>"
         new text for an approved note: same ID, old version goes to the archive
  set    --vault <folder> --project XX --id <ID|state> [--status <status>] [--owner|--review-on|--objective|--origin]
         [--revision <the one you read>]
         accepting or refusing, starting the work and lifting a hold need --approved-by and --approval-ref too
  check  --vault <folder> [--project XX]        reads only; exit code 1 when there are errors
  facts  --vault <folder> --project XX [--wake]  numbers for a report, without a model
  backup --vault <folder>                       sends now what is not on GitHub yet, also what somebody edited by hand
Types: ${Object.keys(TYPES).filter((t) => TYPES[t].letter).join(", ")}
All commands accept --json. init, new, revise and set accept --dry-run.
Exit codes: 0 done, 1 refused or errors found, 2 wrong command, 3 vault not available.`;

export class Stop extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

// ---------------------------------------------------------------- small helpers

const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => process.env.BOT_TEAM_TODAY || isoDay(new Date());
const addDays = (day, n) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
const isDay = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(String(v ?? ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const posix = (p) => p.split(path.sep).join("/");
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (key in values ? values[key] : all));
const noExt = (rel) => rel.replace(/\.md$/i, "");
const slugify = (text, max = 40) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "") || "note";
const folderName = (name) =>
  name.replace(/[<>:"/\\|?*#^[\]\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function parseArgs(argv, flags = ["dry-run", "json", "plain", "wake", "history", "help"]) {
  const opts = {};
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      rest.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const key = arg.slice(2, eq > 0 ? eq : undefined);
    if (flags.includes(key)) opts[key] = true;
    else {
      const value = eq > 0 ? arg.slice(eq + 1) : argv[(i += 1)];
      if (value === undefined) throw new Stop(`--${key} needs a value`, 2);
      opts[key] = value;
    }
  }
  return { command: rest[0], extra: rest.slice(1), opts };
}

function allow(opts, names) {
  const known = [...names, "vault", "project", "json", "dry-run"];
  const wrong = Object.keys(opts).filter((k) => !known.includes(k));
  if (wrong.length) throw new Stop(`unknown option --${wrong[0]}. Known here: ${known.map((k) => `--${k}`).join(" ")}`, 2);
}

function need(opts, ...names) {
  for (const name of names) if (!String(opts[name] ?? "").trim()) throw new Stop(`missing --${name}`, 2);
}

function readBody(source) {
  try {
    return fs.readFileSync(source === "-" ? 0 : source, "utf8");
  } catch (error) {
    throw new Stop(`cannot read the text for the note (${source}): ${error.message}`, 2);
  }
}

// ---------------------------------------------------------------- languages and configuration

function loadLang(code) {
  const wanted = LANGS.find((l) => l.toLowerCase() === code.toLowerCase().replace("_", "-"));
  const found = wanted ?? LANGS.find((l) => l.toLowerCase().split("-")[0] === code.toLowerCase().split(/[-_]/)[0]);
  if (!found) throw new Stop(`language ${code} is not available. Use ${LANGS.join(", ")}`, 2);
  for (const dir of [path.join(HERE, "..", "assets", "i18n"), path.join(HERE, "i18n")]) {
    const file = path.join(dir, `${found}.json`);
    if (fs.existsSync(file)) return { lang: JSON.parse(fs.readFileSync(file, "utf8")), file };
  }
  throw new Stop(`language file ${found}.json not found next to the script`, 2);
}

const configFile = (vault) => path.join(vault, ".bot-team", "config.json");

function readConfig(vault) {
  if (!fs.existsSync(vault) || !fs.statSync(vault).isDirectory()) throw new Stop(`vault not available: ${vault}`, 3);
  if (!fs.existsSync(configFile(vault))) return null;
  try {
    return JSON.parse(fs.readFileSync(configFile(vault), "utf8"));
  } catch (error) {
    throw new Stop(`cannot read ${configFile(vault)}: ${error.message}`, 3);
  }
}

function context(vault, config, lang, prefix) {
  const project = { prefix, ...config.projects[prefix] };
  const rootRel = `${lang.files.projects}/${project.folder}`;
  const f = lang.files;
  const at = (...parts) => [rootRel, ...parts].join("/");
  const fixed = {
    map: at(`${prefix}-${f.map}.md`),
    state: at(LAYERS.work, `${prefix}-${f.state}.md`),
    index: at(LAYERS.corpus, `${prefix}-${f.index}.md`),
    glossary: at(LAYERS.canon, `${prefix}-${f.glossary}.md`),
  };
  const folderOf = (type) => {
    if (type === "decision") return at(LAYERS.canon);
    return at(LAYERS[TYPES[type].layer], f[type]);
  };
  return { vault, config, lang, project, rootRel, fixed, folderOf, archive: at(f.archive), abs: (rel) => path.join(vault, rel) };
}

function openProject(opts, { all = false } = {}) {
  need(opts, "vault");
  const vault = path.resolve(opts.vault);
  const config = readConfig(vault);
  if (!config) throw new Stop(`${vault} has no project yet. Run: vault.mjs init`, 3);
  const { lang } = loadLang(config.language);
  const wanted = opts.project?.toLowerCase();
  const prefixes = Object.keys(config.projects).filter((prefix) => {
    const p = config.projects[prefix];
    return !wanted || [prefix, p.name, p.slug, p.folder].some((x) => x.toLowerCase() === wanted);
  });
  if (!prefixes.length) {
    const known = Object.entries(config.projects).map(([p, v]) => `${p} (${v.name})`).join(", ");
    throw new Stop(`project ${opts.project} is not in this vault. Known: ${known || "none"}`, 2);
  }
  if (all) return prefixes.map((prefix) => context(vault, config, lang, prefix));
  if (prefixes.length > 1) throw new Stop(`this vault has more than one project. Add --project ${prefixes.join("|")}`, 2);
  return context(vault, config, lang, prefixes[0]);
}

function withLock(vault, work) {
  const lock = path.join(vault, ".bot-team", "lock");
  const until = Date.now() + 8000;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (error) {
      if (!["EEXIST", "EPERM", "EACCES"].includes(error.code)) throw error;
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 30000) fs.rmdirSync(lock);
      } catch {
        // Released in the meantime.
      }
      if (Date.now() > until) throw new Stop("someone else is writing to this vault. Try again in a few seconds");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
    }
  }
  try {
    return work();
  } finally {
    try {
      fs.rmdirSync(lock);
    } catch {
      // Nothing to release.
    }
  }
}

// ---------------------------------------------------------------- version history

const runGit = (vault, args, timeout) =>
  spawnSync(
    "git",
    ["-C", vault, "-c", "user.name=bot-team", "-c", "user.email=bot-team@localhost", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout,
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
        GIT_TERMINAL_PROMPT: "0",
        GCM_INTERACTIVE: "never",
      },
    },
  );
const git = (vault, ...args) => runGit(vault, args, 20_000);
const firstLine = (r, otherwise) =>
  (r.stderr || r.stdout || r.error?.message || otherwise).split("\n").map((l) => l.trim()).find(Boolean) ?? otherwise;

/** Turns the history on. A folder that somebody already keeps in Git is left alone. Returns the reason when it stays off. */
function startHistory(vault) {
  if (git(vault, "--version").status !== 0) return "Git is not installed on this computer";
  const top = git(vault, "rev-parse", "--show-toplevel");
  if (top.status === 0 || fs.existsSync(path.join(vault, ".git")))
    return `this folder is already kept in Git (${top.stdout?.trim() || vault}), which was left alone`;
  const ignore = path.join(vault, ".gitignore");
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, ".obsidian/\n.trash/\n.env*\n*.log\n*.tmp\n");
  const made = git(vault, "init", "-q", "--template=");
  return made.status === 0 ? null : made.stderr.trim();
}

/** One local version per change, where the PO asked for it. A failure is told, but never undoes the note. */
function saveHistory(vault, message) {
  if (!readConfig(vault)?.history) return null;
  const failed = (why) => `Not in the history: ${why}`;
  const added = git(vault, "add", "-A");
  if (added.status !== 0) return failed((added.stderr || added.error?.message || "git add failed").trim().split("\n")[0]);
  const files = git(vault, "diff", "--cached", "--name-only", "-z").stdout.split("\0").filter(Boolean);
  if (!files.length) return null;
  const leak = files.find((rel) => {
    const file = path.join(vault, rel);
    if (rel.startsWith(".bot-team/") || !/\.(?:md|txt|json|csv|ya?ml|html?)$/i.test(rel) || !fs.existsSync(file)) return false;
    return SECRETS.some(([, pattern]) => pattern.test(fs.readFileSync(file, "utf8")));
  });
  if (leak) {
    git(vault, "reset", "-q");
    return failed(`${leak} looks like it contains a password or key. Remove it, and replace the real one`);
  }
  const { author } = readConfig(vault).backup ?? {};
  const as = author ? ["-c", `user.name=${author.name}`, "-c", `user.email=${author.email}`] : [];
  const done = git(vault, ...as, "commit", "-q", "-m", message);
  return done.status === 0 ? null : failed(firstLine(done, "git commit failed"));
}

// ---------------------------------------------------------------- backup on GitHub

const REMOTE = "backup";
const SENT = `refs/remotes/${REMOTE}/main`;

const gh = (...args) =>
  spawnSync(process.env.GH_PATH || "gh", args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
    env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1" },
  });

/** What GitHub knows about the repository, or null when there is none that this account can see. */
function repository(repo) {
  const r = gh("repo", "view", repo, "--json", "url,visibility,isEmpty");
  if (r.status === 0) return JSON.parse(r.stdout);
  if (r.error?.code === "ENOENT") throw new Stop("GitHub CLI (gh) is not installed on this computer");
  if (r.status === 4 || /gh auth login/.test(r.stderr)) throw new Stop("GitHub CLI is not signed in: the PO runs gh auth login once");
  if (/could not resolve to a repository|not found/i.test(r.stderr)) return null;
  throw new Stop(firstLine(r, "GitHub did not answer"));
}

/** Links the vault to a private repository, creating it when there is none. Returns the reason when it stays off. */
function startBackup(config, repo) {
  if (config.backup) return config.backup.repo === repo ? null : `it already goes to ${config.backup.repo}`;
  if (!config.history) return "it needs the version history";
  try {
    let found = repository(repo);
    if (found && found.visibility !== "PRIVATE") return `${repo} is not private`;
    if (found && !found.isEmpty) return `${repo} already has something in it. Use a new name`;
    if (!found) {
      const made = gh("repo", "create", repo, "--private", "--disable-issues", "--disable-wiki", "--description", "Backup of the project vault");
      if (made.status !== 0) return firstLine(made, "GitHub refused to create the repository");
      found = repository(repo);
      if (found?.visibility !== "PRIVATE") return `${repo} was created, but GitHub does not show it as private`;
    }
    // The versions carry the owner's GitHub name, so the repository shows nobody else. The address is GitHub's own, not theirs.
    const who = gh("api", "user", "--jq", '"\\(.id) \\(.login)"');
    const [, id, login] = /^(\d+) (\S+)$/.exec(who.stdout?.trim() ?? "") ?? [];
    config.backup = { repo, since: today(), ...(login && { author: { name: login, email: `${id}+${login}@users.noreply.github.com` } }) };
    return null;
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return error.message;
  }
}

/** Sends the versions, outside the lock because it takes seconds. Never forces, never to a repository that is not private. */
function sendBackup(vault) {
  const { backup } = readConfig(vault) ?? {};
  if (!backup) return null;
  const late = (why) => `Backup not sent: ${why}. The versions are kept here, and the next change sends them too`;
  try {
    const found = repository(backup.repo);
    if (!found) return late(`this account does not find ${backup.repo} on GitHub`);
    if (found.visibility !== "PRIVATE") return `Backup stopped: ${backup.repo} is not private any more. Tell the PO now`;
    if (git(vault, "remote", "get-url", REMOTE).status !== 0) git(vault, "remote", "add", REMOTE, `${found.url}.git`);
    const signIn = `!${process.env.GH_PATH ? `'${posix(process.env.GH_PATH)}'` : "gh"} auth git-credential`;
    let sent;
    // Two bots may send at the same time. The slower one is refused, and then finds that everything is already there.
    for (let turn = 0; turn < 3; turn += 1) {
      if (turn) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500 * turn);
      sent = runGit(vault, ["-c", "credential.helper=", "-c", `credential.helper=${signIn}`, "-c", "http.postBuffer=209715200", "push", "-q", REMOTE, "HEAD:refs/heads/main"], 120_000);
      if (sent.status === 0) return null;
    }
    return late(
      /fetch first|non-fast-forward/.test(sent.stderr)
        ? `${backup.repo} has changes that this computer does not have. Nothing was overwritten; the PO decides which side holds`
        : firstLine(sent, "git push failed"),
    );
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return late(error.message);
  }
}

/** Versions that are only on this computer, without asking the network. */
function unsent(vault) {
  if (!readConfig(vault)?.backup) return [];
  const known = git(vault, "rev-parse", "-q", "--verify", SENT).status === 0;
  return git(vault, "log", "--format=%cs", known ? `${SENT}..HEAD` : "HEAD").stdout.split("\n").filter(Boolean);
}

function cmdBackup(opts) {
  allow(opts, []);
  need(opts, "vault");
  const vault = path.resolve(opts.vault);
  const config = readConfig(vault);
  if (!config?.backup) throw new Stop("this vault has no backup on GitHub. With the PO's yes: vault.mjs init … --backup owner/name");
  const { repo } = config.backup;
  if (opts["dry-run"]) return { ok: true, repo, waiting: unsent(vault).length, text: `${unsent(vault).length} versions wait to be sent to ${repo}` };
  const problem = [withLock(vault, () => saveHistory(vault, "Edited by hand")), sendBackup(vault)].filter(Boolean).join("\n");
  return { ok: !problem, repo, waiting: unsent(vault).length, problem: problem || null, exit: problem ? 1 : 0, text: problem || `Everything is on GitHub: ${repo}` };
}

/** Runs a change under the lock, keeps a version of it and sends it to the backup. A dry run does nothing of this. */
function change(ctx, opts, work) {
  if (opts["dry-run"]) return work();
  const result = withLock(ctx.vault, () => {
    const done = work();
    const problem = saveHistory(ctx.vault, done.text.split("\n")[0]);
    return problem ? { ...done, history: problem, text: `${done.text}\n${problem}` } : done;
  });
  const late = sendBackup(ctx.vault);
  return late ? { ...result, backup: late, text: `${result.text}\n${late}` } : result;
}

// ---------------------------------------------------------------- front matter

function scalar(raw, problems, line) {
  const text = raw.trim();
  if (text.startsWith("{{")) return text;
  if (/^"/.test(text)) {
    const m = /^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/.exec(text);
    if (!m) {
      problems.push(`line ${line}: quote not closed`);
      return text;
    }
    try {
      return JSON.parse(`"${m[1]}"`);
    } catch {
      return m[1];
    }
  }
  if (/^'/.test(text)) {
    const m = /^'((?:[^']|'')*)'\s*(?:#.*)?$/.exec(text);
    if (!m) {
      problems.push(`line ${line}: quote not closed`);
      return text;
    }
    return m[1].replace(/''/g, "'");
  }
  const plain = text.replace(/\s+#.*$/, "");
  if (plain === "" || plain === "~" || plain === "null") return null;
  if (plain.startsWith("[")) {
    if (!plain.endsWith("]")) problems.push(`line ${line}: list not closed`);
    const inner = plain.replace(/^\[|\]$/g, "").trim();
    return inner ? inner.split(",").map((v) => scalar(v, problems, line)) : [];
  }
  if (/^[@`%&*!|>]/.test(plain) || /:(?:\s|$)/.test(plain)) problems.push(`line ${line}: put the value in quotes`);
  if (plain === "true" || plain === "false") return plain === "true";
  if (/^-?\d+(?:\.\d+)?$/.test(plain)) return Number(plain);
  return plain;
}

/** Splits a note into properties and body. `props` is null when the note has no properties. */
export function parseNote(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  if (lines[0].trimEnd() !== "---") return { props: null, body: text, bodyLine: 1, problems: [] };
  const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---");
  if (end < 0) return { props: null, body: text, bodyLine: 1, problems: ["properties not closed with ---"] };
  const props = {};
  const problems = [];
  for (let i = 1; i < end; i += 1) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^\t/.test(line)) problems.push(`line ${i + 1}: starts with a tab`);
    const m = /^([^\s:#"'-][^:]*):(?:\s+(.*)|\s*)$/.exec(line);
    if (!m) {
      problems.push(`line ${i + 1}: not a property`);
      continue;
    }
    const key = m[1].trim();
    const raw = m[2] ?? "";
    if (Object.hasOwn(props, key)) problems.push(`line ${i + 1}: property ${key} is repeated`);
    const block = [];
    while (i + 1 < end && (/^\s+\S/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]))) block.push(lines[(i += 1)]);
    if (raw.trim() && !/^[|>][-+]?\s*$/.test(raw)) props[key] = scalar(raw, problems, i + 1);
    else if (block.length && block.every((l) => /^\s*-(\s|$)/.test(l)))
      props[key] = block.map((l) => scalar(l.replace(/^\s*-\s*/, ""), problems, i + 1));
    else props[key] = block.length ? block.map((l) => l.trim()).join(" ") : null;
  }
  return { props, body: lines.slice(end + 1).join("\n"), bodyLine: end + 2, problems };
}

function yamlValue(value) {
  if (Array.isArray(value)) return value.length ? `\n${value.map((v) => `  - ${yamlValue(v)}`).join("\n")}` : "[]";
  if (typeof value === "number") return String(value);
  const text = String(value);
  if (isDay(text) && text.length === 10) return text;
  const simple = /^[\p{L}][\p{L}\p{N} ._/()-]*$/u.test(text) && !/^(?:true|false|null|yes|no|on|off|y|n)$/i.test(text);
  return simple && text.trim() === text ? text : JSON.stringify(text);
}

function renderProps(lang, values) {
  const lines = PROP_ORDER.filter((key) => values[key] !== undefined && values[key] !== null).map((key) => {
    const value = yamlValue(values[key]);
    return `${lang.props[key]}:${value.startsWith("\n") ? "" : " "}${value}`;
  });
  return `---\n${lines.join("\n")}\n---\n`;
}

/** Changes only the given properties and keeps everything else in the note as it is. */
function changeProps(source, lang, changes) {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  let end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---");
  for (const [key, value] of Object.entries(changes)) {
    const name = lang.props[key];
    const text = yamlValue(value);
    const fresh = `${name}:${text.startsWith("\n") ? "" : " "}${text}`.split("\n");
    const at = lines.findIndex((l, i) => i > 0 && i < end && l.startsWith(`${name}:`));
    if (at < 0) lines.splice(end, 0, ...fresh);
    else {
      let last = at + 1;
      while (last < end && (/^\s+\S/.test(lines[last]) || /^-\s/.test(lines[last]))) last += 1;
      lines.splice(at, last - at, ...fresh);
    }
    end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---");
  }
  return lines.join(eol);
}

// ---------------------------------------------------------------- links

const hideCode = (text) =>
  text
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (m) => m.replace(/[^\n]/g, " "))
    .replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length));

function linksIn(text) {
  const visible = hideCode(text);
  const found = [];
  for (const m of visible.matchAll(/\[\[([^\]|#^\n]*)([#^][^\]|\n]*)?(\\?\|[^\]\n]*)?\]\]/g))
    found.push({ wiki: true, target: m[1].trim().replace(/\\$/, ""), start: m.index + 2, length: m[1].length });
  for (const m of visible.matchAll(/\]\((<[^>\n]+>|[^)\s]+)(?:\s+"[^"\n]*")?\)/g)) {
    const raw = m[1].replace(/^<|>$/g, "");
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(raw)) continue;
    let target = raw.replace(/#.*$/, "");
    try {
      target = decodeURIComponent(target);
    } catch {
      // Keep the text as written.
    }
    found.push({ wiki: false, target, start: m.index + 2, length: m[1].length });
  }
  return found;
}

function fileIndex(vault) {
  const rels = walk(vault).map((f) => posix(path.relative(vault, f)));
  return { rels, lower: new Set(rels.map((r) => r.toLowerCase())) };
}

function resolveLink(link, fromRel, index) {
  if (!link.target) return true;
  const target = posix(link.target).replace(/^\//, "").toLowerCase();
  const options = [target, `${target}.md`];
  if (!link.wiki) {
    const near = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), link.target)).toLowerCase();
    if (index.lower.has(near) || index.lower.has(`${near}.md`)) return true;
    if (index.rels.some((r) => r.toLowerCase().startsWith(`${near.replace(/\/$/, "")}/`))) return true;
  }
  if (options.some((o) => index.lower.has(o))) return true;
  return link.wiki && index.rels.some((r) => options.some((o) => r.toLowerCase().endsWith(`/${o}`)));
}

function makeLink(ctx, fromRel, toRel, label) {
  const text = label.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();
  if (!ctx.config.plain) return `[[${noExt(toRel)}|${text}]]`;
  const near = path.posix.relative(path.posix.dirname(fromRel), toRel);
  return `[${text}](${near.split("/").map(encodeURIComponent).join("/")})`;
}

// ---------------------------------------------------------------- notes

function readNote(ctx, rel) {
  const source = fs.readFileSync(ctx.abs(rel), "utf8");
  const parsed = parseNote(source);
  const p = {};
  for (const [key, name] of Object.entries(ctx.lang.props)) if (parsed.props) p[key] = parsed.props[name];
  const keyOf = (group, value) => Object.keys(ctx.lang[group]).find((k) => ctx.lang[group][k] === value);
  const type = keyOf("types", p.type);
  // One word can name two statuses in some languages, so look among those of the type first.
  const status = (TYPES[type]?.statuses ?? []).find((s) => ctx.lang.statuses[s] === p.status) ?? keyOf("statuses", p.status);
  const heading = /^#\s+(.+)$/m.exec(hideCode(parsed.body));
  const title = heading ? parsed.body.slice(heading.index).split("\n")[0].replace(/^#\s+/, "").trim() : "";
  return { rel, source, ...parsed, p, type, status, title };
}

const inside = (rel, folder) => rel.startsWith(`${folder}/`);
const inWayfinder = (ctx, rel) => inside(rel, `${ctx.rootRel}/${LAYERS.work}/${WAYFINDER}`);

function allNotes(ctx) {
  if (!fs.existsSync(ctx.abs(ctx.rootRel))) throw new Stop(`project folder not available: ${ctx.rootRel}`, 3);
  return walk(ctx.abs(ctx.rootRel))
    .filter((f) => /\.md$/i.test(f))
    .map((f) => readNote(ctx, posix(path.relative(ctx.vault, f))))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

function findNote(ctx, notes, id) {
  const wanted = String(id).trim();
  const key = FIXED.find((k) => k === wanted.toLowerCase());
  const hit = key
    ? notes.find((n) => n.rel === ctx.fixed[key])
    : notes.find((n) => String(n.p.id).toLowerCase() === wanted.toLowerCase());
  if (!hit) throw new Stop(`there is no note with ID ${wanted} in ${ctx.project.name}`);
  return hit;
}

const scopeNote = (ctx, notes) => notes.find((n) => n.p.id === `${ctx.project.prefix}-C01` && n.type === "decision");
const objectivesOf = (note) => [...new Set(note ? [...note.body.matchAll(/\bOBJ-\d+\b/g)].map((m) => m[0]) : [])];
const listOf = (value) =>
  (Array.isArray(value) ? value : String(value ?? "").split(",")).map((v) => String(v ?? "").trim()).filter(Boolean);

function statusKey(ctx, type, given) {
  const key = TYPES[type].statuses.find((s) => s === given || ctx.lang.statuses[s] === given);
  if (key) return key;
  const options = TYPES[type].statuses.map((s) => ctx.lang.statuses[s]).join(", ");
  throw new Stop(`status "${given}" does not exist for ${type}. Use: ${options}`, 2);
}

function typeKey(ctx, given) {
  const key = Object.keys(TYPES).find((t) => t === given || ctx.lang.types[t] === given);
  if (key && TYPES[key].letter) return key;
  const options = Object.keys(TYPES).filter((t) => TYPES[t].letter);
  throw new Stop(`type "${given}" cannot be created. Use: ${options.join(", ")}`, 2);
}

/** What only the PO's words can do: Canon, accepting or refusing, starting the work, lifting a hold. */
function needsYes(type, to, from) {
  if (APPROVED_TYPES.includes(type)) return true;
  if (type === "delivery" || type === "proposal") return ["accepted", "rejected"].includes(to);
  if (type !== "state" || !to || !from || to === from) return false;
  return ["hold", "closed"].includes(from) || (from === "configurationOnly" && ["running", "partlyBlocked"].includes(to));
}

function checkApproval(ctx, notes, opts, type = "decision") {
  if (!opts["approved-by"]?.trim() || !opts["approval-ref"]?.trim())
    throw new Stop(
      APPROVED_TYPES.includes(type)
        ? "Canon needs the PO's yes: add --approved-by and --approval-ref (the interview round, or the chat and date). " +
          "Without it, save the text as a proposal: --type proposal"
        : `Only the PO ${type === "state" ? "starts the work or lifts a hold" : "accepts or refuses"}: add --approved-by and ` +
          "--approval-ref (the chat and date where they said it)",
    );
  const problem = approvalProblem(ctx, notes, opts["approval-ref"].trim());
  if (problem) throw new Stop(problem);
  const on = opts["approved-on"] ?? today();
  if (!isDay(on)) throw new Stop("--approved-on must be a date like 2026-12-26", 2);
  return { approvedBy: opts["approved-by"].trim(), approvedOn: on, approvalRef: opts["approval-ref"].trim() };
}

function approvalProblem(ctx, notes, ref) {
  const id = new RegExp(`\\b${ctx.project.prefix}-[A-Z]\\d{2,}\\b`).exec(ref)?.[0];
  if (!id) return null;
  const note = notes.find((n) => n.p.id === id);
  if (!note) return `approval reference ${id} does not exist in this project`;
  if (note.type === "interview" && note.status !== "confirmed")
    return `${id} is not confirmed yet. Show the PO the summary of the round; after the yes: set --id ${id} --status confirmed`;
  return null;
}

function checkObjective(ctx, notes, value) {
  const scope = scopeNote(ctx, notes);
  if (!scope)
    throw new Stop(`there is no approved ${ctx.project.prefix}-C01 yet, so there are no objectives to serve. Create it with --type decision --id C01`);
  const known = objectivesOf(scope);
  const wrong = listOf(value).filter((o) => !known.includes(o));
  if (wrong.length || !listOf(value).length)
    throw new Stop(
      `${wrong.join(", ") || "the objective"} is not in ${scope.p.id}. Objectives: ${known.join(", ") || "none"}. ` +
        "Work outside them is a proposal for the PO: --type proposal",
    );
  return listOf(value).length > 1 ? listOf(value) : listOf(value)[0];
}

function refuseSecrets(text) {
  const hit = SECRETS.find(([, pattern]) => pattern.test(text));
  if (hit) throw new Stop(`the text contains something that looks like a ${hit[0]}. Never store it in the vault`);
}

function sectionsBody(ctx, type, title) {
  const parts = ctx.lang.sections[type].map(([heading, hint]) => `## ${heading}\n\n{{${hint}}}\n`);
  return `# ${title}\n\n${parts.join("\n")}`;
}

function cleanBody(raw, title) {
  const body = parseNote(raw).body.replace(/^\s*\n/, "").trimEnd();
  return `${/^#\s/.test(body) ? "" : `# ${title}\n\n`}${body}\n`;
}

function touch(ctx, rel, change) {
  const note = readNote(ctx, rel);
  const next = change(note.source);
  if (next === note.source) return false;
  const revision = Number.isInteger(note.p.revision) ? note.p.revision + 1 : 1;
  fs.writeFileSync(ctx.abs(rel), changeProps(next, ctx.lang, { updated: today(), revision }));
  return true;
}

function addToMap(ctx, line) {
  if (!fs.existsSync(ctx.abs(ctx.fixed.map))) return false;
  return touch(ctx, ctx.fixed.map, (source) => {
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    const lines = source.trimEnd().split(/\r?\n/);
    const heading = `## ${ctx.lang.map.inForce}`;
    let at = lines.findIndex((l) => l.trim() === heading);
    if (at < 0) at = lines.push("", heading) - 1;
    let end = lines.findIndex((l, i) => i > at && /^#{1,2}\s/.test(l));
    if (end < 0) end = lines.length;
    while (end > at + 1 && !lines[end - 1].trim()) end -= 1;
    lines.splice(end, 0, ...(end === at + 1 ? ["", line] : [line]));
    return `${lines.join(eol)}${eol}`;
  });
}

const addToIndex = (ctx, line) =>
  fs.existsSync(ctx.abs(ctx.fixed.index)) &&
  touch(ctx, ctx.fixed.index, (source) => `${source.trimEnd()}\n${/^- /m.test(source) ? "" : "\n"}${line}\n`);

// ---------------------------------------------------------------- init

function dashboard(lang) {
  const { props: p, statuses: s, types: t, views: v } = lang;
  const is = (prop, value) => `'${p[prop]} == "${value}"'`;
  const pair = (type, status) => ["and", [is("type", t[type]), is("status", s[status])]];
  const lines = ["filters:", "  and:", `    - 'file.inFolder("${lang.files.projects}")'`, "views:"];
  const filter = (node, depth) => {
    const space = "  ".repeat(depth);
    if (typeof node === "string") return [`${space}- ${node}`];
    return [`${space}- ${node[0]}:`, ...node[1].flatMap((child) => filter(child, depth + 2))];
  };
  const view = (name, [joint, children], columns) => {
    lines.push("  - type: table", `    name: ${JSON.stringify(name)}`, "    filters:", `      ${joint}:`);
    lines.push(...children.flatMap((child) => filter(child, 4)));
    lines.push("    groupBy:", `      property: note.${p.project}`, "      direction: ASC", "    order:", "      - file.name");
    lines.push(...columns.map((c) => `      - note.${p[c]}`));
  };
  view(
    v.waiting,
    [
      "or",
      [
        pair("interview", "open"),
        pair("proposal", "inReview"),
        pair("delivery", "awaitingAcceptance"),
        pair("state", "awaitingPo"),
      ],
    ],
    ["type", "owner", "updated"],
  );
  view(
    v.tasks,
    ["and", [is("type", t.task), ["not", [is("status", s.done), is("status", s.cancelled)]]]],
    ["status", "owner", "objective", "updated"],
  );
  view(v.decisions, ["and", [is("type", t.decision), is("status", s.active)]], ["approvedBy", "approvedOn", "reviewOn"]);
  view(v.deliveries, ["and", [is("type", t.delivery)]], ["status", "objective", "owner", "updated"]);
  view(v.documents, ["and", [is("type", t.document), is("status", s.current)]], ["owner", "updated", "reviewOn"]);
  view(
    v.overdue,
    [
      "and",
      [
        `'file.hasProperty("${p.reviewOn}")'`,
        `'${p.reviewOn} < today()'`,
        ["not", [...new Set(FINISHED.map((k) => s[k]))].map((value) => is("status", value))],
      ],
    ],
    ["type", "status", "reviewOn", "owner"],
  );
  return `${lines.join("\n")}\n`;
}

function templateNote(lang, type) {
  const spec = TYPES[type];
  const ask = (key) => `"{{${lang.props[key]}}}"`;
  const p = lang.props;
  const lines = [
    `${p.id}: XX-${spec.letter}00`,
    `${p.project}: ${ask("project")}`,
    `${p.layer}: ${spec.layer}`,
    `${p.type}: ${lang.types[type]}`,
    `${p.status}: ${lang.statuses[spec.statuses[0]]}`,
    `${p.owner}: ${ask("owner")}`,
    `${p.updated}: {{date:YYYY-MM-DD}}`,
    `${p.revision}: 1`,
  ];
  if (type === "task" || type === "delivery") lines.push(`${p.objective}: ${ask("objective")}`);
  if (type === "source" || type === "study") lines.push(`${p.origin}: ${ask("origin")}`);
  if (APPROVED_TYPES.includes(type))
    lines.push(`${p.approvedBy}: ${ask("approvedBy")}`, `${p.approvedOn}: ${ask("approvedOn")}`, `${p.approvalRef}: ${ask("approvalRef")}`);
  lines.push(`${p.tags}: []`);
  return `---\n${lines.join("\n")}\n---\n${sectionsBody({ lang }, type, "{{title}}")}`;
}

function firstNotes(ctx, po) {
  const { lang, project, fixed, rootRel } = ctx;
  const now = today();
  const head = (type) =>
    renderProps(lang, {
      id: path.posix.basename(noExt(fixed[type])),
      project: project.slug,
      layer: TYPES[type].layer ?? undefined,
      type: lang.types[type],
      status: lang.statuses[TYPES[type].statuses[0]],
      owner: po,
      updated: now,
      reviewOn: addDays(now, TYPES[type].review),
      revision: 1,
      tags: [],
    });
  const names = { name: project.name, po, date: now };
  const jump = (type) => ({ link: makeLink(ctx, fixed.map, fixed[type], path.posix.basename(noExt(fixed[type]))) });
  const m = lang.map;
  const colon = lang.code === "fr" ? " :" : ":";
  const map = [
    `# ${fill(m.title, names)}`,
    "",
    `**${m.goal}${colon}** ${m.goalPending}`,
    `**${m.root}${colon}** \`${rootRel}/\``,
    "",
    m.always,
    "",
    `- ${m.authority}`,
    `- ${m.acceptance}`,
    `- ${m.team}`,
    `- ${fill(m.state, jump("state"))}`,
    `- ${fill(m.index, jump("index"))}`,
    `- ${fill(m.glossary, jump("glossary"))}`,
    `- ${fill(m.documents, { folder: ctx.folderOf("document") })}`,
    "",
    m.missing,
    "",
    `## ${m.inForce}`,
    "",
  ].join("\n");
  const s = lang.state;
  const state = [
    `# ${fill(s.title, names)}`,
    ...["goal", "last", "next", "blocked", "waiting"].flatMap((k) => ["", `## ${s[k][0]}`, "", fill(s[k][1], names)]),
    "",
  ].join("\n");
  const simple = (part) => `# ${fill(lang[part].title, names)}\n\n${lang[part].intro}\n`;
  return {
    [fixed.map]: head("map") + map,
    [fixed.state]: head("state") + state,
    [fixed.index]: head("index") + simple("index"),
    [fixed.glossary]: head("glossary") + simple("glossary"),
  };
}

function cmdInit(opts) {
  allow(opts, ["prefix", "lang", "po", "plain", "history", "backup"]);
  need(opts, "vault", "project", "prefix");
  if (opts.backup && !/^[\w.-]+\/[\w.-]+$/.test(opts.backup)) throw new Stop("--backup is owner/name of a private GitHub repository", 2);
  const vault = path.resolve(opts.vault);
  const prefix = opts.prefix.toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(prefix)) throw new Stop("--prefix must have 2 to 6 letters or digits, like LJ", 2);
  const exists = fs.existsSync(vault);
  if (exists && !fs.statSync(vault).isDirectory()) throw new Stop(`${vault} is a file, not a folder`, 2);
  const config = (exists && readConfig(vault)) || { version: 1, language: null, plain: Boolean(opts.plain), projects: {} };
  const { lang, file: langFile } = loadLang(opts.lang ?? config.language ?? "en");
  if (config.language && config.language !== lang.code)
    throw new Stop(`this vault is in ${config.language}. One vault has one language; use it, or another vault`);
  config.language = lang.code;

  const name = opts.project.trim();
  const folder = folderName(name);
  if (!folder) throw new Stop("--project needs a name with letters or digits", 2);
  const known = config.projects[prefix];
  if (known && known.name !== name) throw new Stop(`prefix ${prefix} already belongs to "${known.name}". Choose another one`);
  const twin = Object.entries(config.projects).find(([p, v]) => p !== prefix && v.folder.toLowerCase() === folder.toLowerCase());
  if (twin) throw new Stop(`project folder "${folder}" already belongs to prefix ${twin[0]}`);
  config.projects[prefix] = known ?? { name, folder, slug: slugify(name), po: opts.po ?? "PO", createdAt: today() };

  const isNew = !exists || fs.readdirSync(vault).length === 0;
  const ctx = context(vault, config, lang, prefix);
  const f = lang.files;
  const lettered = Object.keys(TYPES).filter((t) => TYPES[t].letter);
  const folders = [
    `${ctx.rootRel}/${LAYERS.canon}`,
    ...lettered.filter((t) => t !== "decision").map((t) => ctx.folderOf(t)),
    `${ctx.rootRel}/${LAYERS.work}/${WAYFINDER}`,
    ctx.archive,
  ];
  const files = firstNotes(ctx, config.projects[prefix].po);
  const readme = config.plain ? lang.readme.filter((l) => !l.includes("{dashboard}")) : lang.readme;
  files[f.readme] = `${fill(readme.join("\n").trimEnd(), f)}\n`;
  if (!config.plain) {
    files[f.dashboard] = dashboard(lang);
    for (const type of lettered) files[`${f.templates}/${lang.types[type]}.md`] = templateNote(lang, type);
    // Only for a brand-new vault: an existing one keeps its own settings.
    if (isNew) files[".obsidian/templates.json"] = `${JSON.stringify({ folder: f.templates }, null, 2)}\n`;
  }

  const created = [];
  const kept = [];
  const history = [];
  for (const rel of Object.keys(files)) (fs.existsSync(path.join(vault, rel)) ? kept : created).push(rel);
  if (!opts["dry-run"]) {
    for (const dir of [...folders, ".bot-team/i18n"]) fs.mkdirSync(path.join(vault, dir), { recursive: true });
    withLock(vault, () => {
      for (const rel of created) {
        fs.mkdirSync(path.dirname(path.join(vault, rel)), { recursive: true });
        fs.writeFileSync(path.join(vault, rel), files[rel], { flag: "wx" });
      }
      const copies = [
        [SELF, path.join(vault, ".bot-team", "vault.mjs")],
        [path.join(HERE, "missed-issues.mjs"), path.join(vault, ".bot-team", "missed-issues.mjs")],
        [langFile, path.join(vault, ".bot-team", "i18n", `${lang.code}.json`)],
      ];
      for (const [from, to] of copies) if (path.resolve(from) !== path.resolve(to)) fs.copyFileSync(from, to);
      if ((opts.history || opts.backup) && !config.history) {
        const problem = startHistory(vault);
        if (problem) history.push(`No version history: ${problem}.`);
        else config.history = true;
      }
      if (opts.backup) {
        const problem = startBackup(config, opts.backup);
        if (problem) history.push(`No backup on GitHub: ${problem}.`);
      }
      fs.writeFileSync(configFile(vault), `${JSON.stringify(config, null, 2)}\n`);
      const problem = saveHistory(vault, `${prefix}: project folder`);
      if (problem) history.push(problem);
      else if (config.history) history.push("Version history is on: every change through this script keeps a local version.");
    });
    const late = sendBackup(vault);
    if (late) history.push(late);
    else if (config.backup) history.push(`Backup is on: every version goes to the private repository ${config.backup.repo}.`);
  }
  // Obsidian writes these when it first opens a folder. The .obsidian folder alone may be the one init made.
  const isVault = ["app.json", "workspace.json"].some((f) => fs.existsSync(path.join(vault, ".obsidian", f)));
  const next = config.plain
    ? "Plain Markdown: nothing to open."
    : isVault
      ? "This folder is already an Obsidian vault: nothing to click."
      : `The PO opens it once in Obsidian: obsidian://choose-vault, Open folder as vault, ${vault}`;
  return {
    ok: true,
    dryRun: Boolean(opts["dry-run"]),
    vault,
    project: { prefix, ...config.projects[prefix] },
    language: lang.code,
    map: ctx.fixed.map,
    state: ctx.fixed.state,
    created,
    kept,
    history: Boolean(config.history),
    backup: config.backup?.repo ?? null,
    notes: history,
    next,
    text: [
      `${opts["dry-run"] ? "Would create" : "Created"} ${created.length} files, kept ${kept.length} that already existed.`,
      ...created.map((c) => `  + ${c}`),
      ...kept.map((c) => `  = ${c}`),
      ...history,
      next,
    ].join("\n"),
  };
}

// ---------------------------------------------------------------- new, revise, set

/** A bot notices too late that its page is wrong, and then saves a second one. So it is told before anything is saved. */
function checkReport(ctx, body) {
  const count = words(body);
  if (count > WORD_LIMITS.report)
    throw new Stop(
      `not saved: ${count} words, and a report has at most ${WORD_LIMITS.report}. Cut what is said twice, what the PO already knows and what changes nothing for them`,
    );
  const ids = body.split(/^## /m)[0].match(new RegExp(`\\b(?:${ctx.project.prefix}-[A-Z]\\d+|OBJ-\\d+)\\b`, "g"));
  if (ids)
    throw new Stop(`not saved: the PO reads the lines above the first section in the chat, without the page. Say it in words there, without ${ids.join(", ")}`);
}

function cmdNew(opts) {
  allow(opts, [
    "type", "title", "body", "owner", "objective", "origin", "status", "review-on", "tags", "approved-by", "approved-on",
    "approval-ref", "expires-on", "id",
  ]);
  const ctx = openProject(opts);
  need(opts, "type", "title");
  const type = typeKey(ctx, opts.type);
  const spec = TYPES[type];
  const title = opts.title.replace(/\s+/g, " ").trim();
  for (const name of ["review-on", "expires-on"])
    if (opts[name] && !isDay(opts[name])) throw new Stop(`--${name} must be a date like 2026-12-26`, 2);
  const raw = opts.body ? readBody(opts.body) : null;

  const stem = `${ctx.project.prefix}-${spec.letter}`;
  const asked = opts.id && new RegExp(`^(?:${ctx.project.prefix}-)?${spec.letter}(\\d{2,})$`, "i").exec(opts.id.trim())?.[1];
  if (opts.id && !Number(asked)) throw new Stop(`--id of a ${type} looks like ${stem}03`, 2);

  const work = () => {
    const notes = allNotes(ctx);
    const status = opts.status ? statusKey(ctx, type, opts.status) : spec.statuses[0];
    const values = {
      project: ctx.project.slug,
      layer: spec.layer,
      type: ctx.lang.types[type],
      status: ctx.lang.statuses[status],
      owner: opts.owner ?? (APPROVED_TYPES.includes(type) ? opts["approved-by"] : ctx.project.po),
      updated: today(),
      reviewOn: opts["review-on"] ?? (spec.review ? addDays(today(), spec.review) : undefined),
      revision: 1,
      expiresOn: opts["expires-on"],
      origin: opts.origin,
      tags: listOf(opts.tags),
    };
    if (needsYes(type, status)) Object.assign(values, checkApproval(ctx, notes, opts, type));
    if (type === "task" || opts.objective) values.objective = checkObjective(ctx, notes, opts.objective);
    const twin = notes.find(
      (n) => type === "decision" && n.type === type && n.status === "active" && slugify(n.title) === slugify(title),
    );
    if (twin) throw new Stop(`${twin.p.id} already holds "${twin.title}". To change it, use: revise --id ${twin.p.id}`);

    const body = raw === null ? sectionsBody(ctx, type, title) : cleanBody(raw, title);
    refuseSecrets(`${title}\n${body}`);
    if (type === "report") checkReport(ctx, body);
    const used = notes.flatMap((n) => [n.p.id, path.posix.basename(n.rel)]);
    const numbers = used.map((u) => Number(new RegExp(`^${stem}(\\d+)`).exec(String(u))?.[1] ?? 0));
    const id = `${stem}${pad(asked ? Number(asked) : Math.max(type === "decision" ? RESERVED : 0, ...numbers) + 1)}`;
    if (asked && numbers.includes(Number(asked)))
      throw new Stop(`${id} already exists. IDs are never used twice. To change that note, use: ${APPROVED_TYPES.includes(type) ? "revise" : "set"} --id ${id}`);
    const rel = `${ctx.folderOf(type)}/${id}-${slugify(title)}.md`;
    const text = renderProps(ctx.lang, { id, ...values }) + body;
    const changed = [];
    if (!opts["dry-run"]) {
      fs.mkdirSync(path.dirname(ctx.abs(rel)), { recursive: true });
      fs.writeFileSync(ctx.abs(rel), text, { flag: "wx" });
      const label = `${id} ${title}`;
      if (type === "decision" && addToMap(ctx, `- ${makeLink(ctx, ctx.fixed.map, rel, label)}`)) changed.push(ctx.fixed.map);
      if (spec.layer === "corpus" && addToIndex(ctx, `- ${makeLink(ctx, ctx.fixed.index, rel, label)}`))
        changed.push(ctx.fixed.index);
    }
    const open = raw === null ? " Complete the {{…}} parts." : "";
    return {
      ok: true,
      dryRun: Boolean(opts["dry-run"]),
      id,
      path: rel,
      changed,
      text: opts["dry-run"]
        ? `Would create ${rel}\n\n${text}`
        : `${id} created: ${rel}${changed.length ? `\nLinked in: ${changed.join(", ")}` : ""}${open}`,
    };
  };
  return change(ctx, opts, work);
}

function cmdRevise(opts) {
  allow(opts, ["id", "body", "title", "approved-by", "approved-on", "approval-ref", "expires-on", "review-on"]);
  const ctx = openProject(opts);
  need(opts, "id", "body");
  const raw = readBody(opts.body);
  const work = () => {
    const notes = allNotes(ctx);
    const old = findNote(ctx, notes, opts.id);
    if (!APPROVED_TYPES.includes(old.type))
      throw new Stop(`${old.p.id} is not an approved Canon note. Edit it directly, then use: set --id ${old.p.id}`);
    if (old.status !== "active") throw new Stop(`${old.p.id} is not in force, so there is nothing to revise`);
    const approval = checkApproval(ctx, notes, opts);
    const title = opts.title ?? old.title;
    const body = cleanBody(raw, title);
    refuseSecrets(body);
    const revision = Number.isInteger(old.p.revision) ? old.p.revision : 1;
    const file = path.posix.basename(old.rel);
    const oldId = `${old.p.id}-rev${revision}`;
    const archived = `${ctx.archive}/${file.startsWith(old.p.id) ? oldId + file.slice(old.p.id.length) : `${oldId}.md`}`;
    if (fs.existsSync(ctx.abs(archived))) throw new Stop(`${archived} already exists. Look at it before going on`);
    const next = {
      ...approval,
      status: ctx.lang.statuses.active,
      updated: today(),
      reviewOn: opts["review-on"] ?? addDays(today(), TYPES[old.type].review),
      revision: revision + 1,
    };
    if (opts["expires-on"]) next.expiresOn = opts["expires-on"];
    const head = changeProps(old.source, ctx.lang, next).replace(/\r\n/g, "\n");
    const fresh = head.slice(0, head.indexOf("\n---", 3) + 5) + body;
    const replaced = `> ${ctx.lang.replaced} ${makeLink(ctx, archived, old.rel, `${old.p.id} rev ${revision + 1}`)} (${today()})`;
    const past = changeProps(old.source, ctx.lang, { id: oldId, status: ctx.lang.statuses.superseded, updated: today() });
    const mentions = notes
      .filter((n) => n !== old && !inside(n.rel, ctx.archive) && n.type !== "interview")
      .filter((n) => new RegExp(`\\b(?:${ctx.project.prefix}-)?${old.p.id.split("-").pop()}\\b`).test(n.body))
      .map((n) => n.rel);
    if (!opts["dry-run"]) {
      fs.mkdirSync(ctx.abs(ctx.archive), { recursive: true });
      const withNote = /^#\s.*$/m.test(past) ? past.replace(/^(#\s.*)$/m, (h) => `${h}\n\n${replaced}`) : `${past}\n${replaced}\n`;
      fs.writeFileSync(ctx.abs(archived), withNote, { flag: "wx" });
      fs.writeFileSync(ctx.abs(old.rel), fresh);
    }
    return {
      ok: true,
      dryRun: Boolean(opts["dry-run"]),
      id: old.p.id,
      path: old.rel,
      revision: revision + 1,
      archived,
      mentions,
      text: [
        `${old.p.id} ${opts["dry-run"] ? "would be" : "is now"} at revision ${revision + 1}. Previous text: ${archived}`,
        mentions.length ? `These notes mention it. Check that none still carries the old rule:\n${mentions.map((m) => `  ${m}`).join("\n")}` : "",
        "Then update the bots that carried the old rule and start a new chat with them.",
      ].filter(Boolean).join("\n"),
    };
  };
  return change(ctx, opts, work);
}

function moveNote(ctx, notes, note, newRel) {
  const changed = [];
  const oldTarget = noExt(note.rel).toLowerCase();
  for (const other of notes) {
    let text = other.source;
    for (const link of linksIn(text).sort((a, b) => b.start - a.start)) {
      const target = link.wiki
        ? posix(link.target)
        : path.posix.normalize(path.posix.join(path.posix.dirname(other.rel), link.target));
      if (noExt(target).toLowerCase() !== oldTarget) continue;
      const near = path.posix.relative(path.posix.dirname(other.rel), newRel);
      const fresh = link.wiki ? noExt(newRel) : near.split("/").map(encodeURIComponent).join("/");
      text = text.slice(0, link.start) + fresh + text.slice(link.start + link.length);
    }
    if (text !== other.source && other !== note) {
      fs.writeFileSync(ctx.abs(other.rel), text);
      changed.push(other.rel);
    }
  }
  fs.mkdirSync(path.dirname(ctx.abs(newRel)), { recursive: true });
  fs.renameSync(ctx.abs(note.rel), ctx.abs(newRel));
  return changed;
}

function cmdSet(opts) {
  allow(opts, [
    "id", "status", "owner", "review-on", "objective", "origin", "revision", "approved-by", "approved-on", "approval-ref",
  ]);
  const ctx = openProject(opts);
  need(opts, "id");
  const work = () => {
    const notes = allNotes(ctx);
    const note = findNote(ctx, notes, opts.id);
    if (!note.type) throw new Stop(`${note.rel} has no valid type`);
    if (opts.revision !== undefined && Number(opts.revision) !== note.p.revision)
      throw new Stop(
        `${note.p.id} is at revision ${note.p.revision}, you read ${opts.revision}. Read it again and add your part without losing the other`,
      );
    const changes = {};
    const status = opts.status && statusKey(ctx, note.type, opts.status);
    if (status) changes.status = ctx.lang.statuses[status];
    if (opts.owner) changes.owner = opts.owner;
    if (opts.origin) changes.origin = opts.origin;
    if (opts.objective) changes.objective = checkObjective(ctx, notes, opts.objective);
    if (opts["review-on"]) {
      if (!isDay(opts["review-on"])) throw new Stop("--review-on must be a date like 2026-12-26", 2);
      changes.reviewOn = opts["review-on"];
    }
    if (!Object.keys(changes).length) throw new Stop("nothing to change. Add --status, --owner, --review-on, --objective or --origin", 2);
    const canon = APPROVED_TYPES.includes(note.type);
    if (needsYes(note.type, status, note.status)) Object.assign(changes, checkApproval(ctx, notes, opts, note.type));
    if (changes.status && changes.status !== note.p.status && !changes.reviewOn && TYPES[note.type].review)
      changes.reviewOn = addDays(today(), TYPES[note.type].review);
    changes.updated = today();
    changes.revision = (Number.isInteger(note.p.revision) ? note.p.revision : 0) + 1;
    const retire = canon && [ctx.lang.statuses.revoked, ctx.lang.statuses.superseded].includes(changes.status);
    const target = retire && !inside(note.rel, ctx.archive) ? `${ctx.archive}/${path.posix.basename(note.rel)}` : note.rel;
    if (!opts["dry-run"]) {
      fs.writeFileSync(ctx.abs(note.rel), changeProps(note.source, ctx.lang, changes));
      if (target !== note.rel) {
        const map = notes.find((n) => n.rel === ctx.fixed.map);
        if (map) {
          const kept = map.source.split(/\r?\n/).filter((l) => !(/^- /.test(l) && l.includes(path.posix.basename(noExt(note.rel)))));
          map.source = kept.join("\n");
          fs.writeFileSync(ctx.abs(map.rel), map.source);
        }
        moveNote(ctx, notes, note, target);
      }
    }
    const what = Object.entries(changes).map(([k, v]) => `${ctx.lang.props[k]}: ${v}`).join(", ");
    return {
      ok: true,
      dryRun: Boolean(opts["dry-run"]),
      id: note.p.id,
      path: target,
      revision: changes.revision,
      text: `${note.p.id} ${opts["dry-run"] ? "would change" : "changed"} (${what})${target !== note.rel ? `\nMoved to ${target}` : ""}`,
    };
  };
  return change(ctx, opts, work);
}

// ---------------------------------------------------------------- check

const words = (body) =>
  body
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

function emptySections(body) {
  const lines = hideCode(body).split("\n");
  const raw = body.split("\n");
  const heads = lines.flatMap((l, i) => (/^#{2,6}\s/.test(l) ? [{ i, level: l.indexOf(" "), text: l.replace(/^#+\s+/, "") }] : []));
  return heads
    .filter((h, k) => {
      const next = heads[k + 1];
      return !raw.slice(h.i + 1, next?.i).some((l) => l.trim()) && (!next || next.level <= h.level);
    })
    .map((h) => h.text);
}

function checkProject(ctx) {
  const errors = [];
  const warnings = [];
  const { lang, project, rootRel, fixed } = ctx;
  const notes = allNotes(ctx);
  const index = fileIndex(ctx.vault);
  const now = today();
  const ids = new Map();
  const say = (list, note, message) => list.push({ file: note.rel ?? note, message });

  for (const key of ["map", "state"]) if (!notes.some((n) => n.rel === fixed[key])) say(errors, fixed[key], `the ${key} note is missing`);
  const scope = scopeNote(ctx, notes);
  const objectives = objectivesOf(scope);
  const map = notes.find((n) => n.rel === fixed.map);
  // During the interview the scope note is still growing; from the first task or bot on, it has to be complete.
  const planned = notes.some((n) => ["task", "delivery", "instruction"].includes(n.type));
  if (!scope && planned) say(errors, rootRel, `there is no approved ${project.prefix}-C01 with the scope`);
  if (scope && !objectives.length) say(planned ? errors : warnings, scope, "no OBJ-1, OBJ-2… objectives in the scope note");
  const accepted = notes.filter((n) => n.type === "delivery" && n.status === "accepted").length;
  if (accepted >= 3 && !notes.some((n) => n.type === "document" && n.status === "current"))
    say(warnings, rootRel, `${accepted} accepted deliveries, and no document says how the product works today`);

  for (const note of notes) {
    const { p, type, status, body } = note;
    const archived = inside(note.rel, ctx.archive);
    const free = inWayfinder(ctx, note.rel);
    const visible = hideCode(body);
    const lineOf = (offset) => note.bodyLine + visible.slice(0, offset).split("\n").length - 1;

    const secret = SECRETS.find(([, pattern]) => pattern.test(note.source));
    if (secret) say(errors, note, `looks like it contains a ${secret[0]}. Remove it, and replace the real one`);
    const left = /\{\{[^}\n]*\}\}/.exec(visible);
    if (left && !free) say(errors, note, `line ${lineOf(left.index)}: template text left in: ${left[0].slice(0, 60)}`);
    const strict = !free && (type === "map" || type === "state" || inside(note.rel, `${rootRel}/${LAYERS.canon}`));
    for (const link of linksIn(note.source))
      if (!resolveLink(link, note.rel, index)) say(strict ? errors : warnings, note, `broken link: ${link.target}`);
    if (free) continue;

    for (const problem of note.problems) say(errors, note, `properties: ${problem}`);
    if (!note.props) {
      say(errors, note, "no properties at the top of the note");
      continue;
    }
    const required = ["id", "project", "type", "status", "updated", "revision", ...(type === "map" ? [] : ["layer"])];
    const missing = required.filter((k) => p[k] === undefined || p[k] === null || p[k] === "");
    if (missing.length) say(errors, note, `missing properties: ${missing.map((k) => lang.props[k]).join(", ")}`);
    const holes = Object.entries(note.props).filter(([, v]) => /\{\{/.test(String(v)));
    if (holes.length) say(errors, note, `template text left in: ${holes.map(([k]) => k).join(", ")}`);
    if (p.project && p.project !== project.slug) say(errors, note, `${lang.props.project} is "${p.project}", this folder is "${project.slug}"`);
    if (p.type && !type) say(errors, note, `unknown ${lang.props.type}: ${p.type}`);
    if (type && p.status && !TYPES[type].statuses.includes(status))
      say(errors, note, `unknown ${lang.props.status} for ${lang.types[type]}: ${p.status}`);

    const folderLayer = Object.keys(LAYERS).find((l) => inside(note.rel, `${rootRel}/${LAYERS[l]}`));
    const atRoot = path.posix.dirname(note.rel) === rootRel;
    if (type && !archived) {
      const layer = TYPES[type].layer;
      if (layer ? folderLayer !== layer : !atRoot) say(errors, note, `a ${lang.types[type]} does not belong in this folder`);
      if (layer && p.layer && p.layer !== layer) say(errors, note, `${lang.props.layer} is "${p.layer}", should be "${layer}"`);
    }
    if (!folderLayer && !atRoot && !archived) say(warnings, note, "outside the numbered folders");

    const id = String(p.id ?? "");
    if (id) {
      if (ids.has(id)) say(errors, note, `ID ${id} is also in ${ids.get(id)}`);
      else ids.set(id, note.rel);
      const letter = TYPES[type]?.letter;
      const shape = letter ? new RegExp(`^${project.prefix}-${letter}\\d{2,}(?:-rev\\d+)?$`) : new RegExp(`^${project.prefix}-`);
      if (type && !shape.test(id)) say(errors, note, `ID ${id} does not fit a ${lang.types[type]} of ${project.prefix}`);
      else if (!path.posix.basename(note.rel).startsWith(id)) say(warnings, note, `the file name does not start with ${id}`);
    }
    for (const key of ["updated", "reviewOn", "approvedOn", "expiresOn"])
      if (p[key] && !/\{\{/.test(String(p[key])) && !isDay(p[key])) say(errors, note, `${lang.props[key]} is not a date: ${p[key]}`);
    if (p.revision != null && !(Number.isInteger(p.revision) && p.revision > 0))
      say(errors, note, `${lang.props.revision} must be a whole number: ${p.revision}`);

    if (APPROVED_TYPES.includes(type)) {
      if (status === "active" && archived) say(errors, note, "in the archive but still marked as in force");
      if (status !== "active" && !archived) say(warnings, note, "no longer in force: move it to the archive");
      if (status === "active" && !archived) {
        const gaps = ["approvedBy", "approvedOn", "approvalRef"].filter((k) => !p[k]);
        if (gaps.length) say(errors, note, `in force without approval: ${gaps.map((k) => lang.props[k]).join(", ")}`);
        const problem = p.approvalRef && approvalProblem(ctx, notes, String(p.approvalRef));
        if (problem) say(errors, note, problem);
        if (isDay(p.expiresOn) && String(p.expiresOn).slice(0, 10) < now) say(errors, note, `the approval ended on ${p.expiresOn}`);
      }
    }
    if (!APPROVED_TYPES.includes(type) && needsYes(type, status) && !archived) {
      const gaps = ["approvedBy", "approvedOn", "approvalRef"].filter((k) => !p[k]);
      if (gaps.length) say(errors, note, `${p.status}, but nothing shows that the PO said so: ${gaps.map((k) => lang.props[k]).join(", ")}`);
    }
    if (["task", "delivery"].includes(type) && !archived) {
      const goals = listOf(p.objective);
      if (type === "task" && !goals.length) say(errors, note, "task without an objective");
      const wrong = goals.filter((g) => !objectives.includes(g) && !/\{\{/.test(g));
      if (scope && wrong.length) say(errors, note, `${wrong.join(", ")} is not in ${scope.p.id}`);
    }
    if (["source", "study"].includes(type) && !p.origin) say(warnings, note, `without ${lang.props.origin}: where does it come from?`);
    if (!archived && !FINISHED.includes(status)) {
      if (isDay(p.reviewOn) && String(p.reviewOn).slice(0, 10) < now) say(warnings, note, `review was due on ${p.reviewOn}`);
      const moving = ["inProgress", "blocked", "awaitingValidation", "inReview", "awaitingAcceptance"].includes(status);
      if (moving && isDay(p.updated) && String(p.updated).slice(0, 10) < addDays(now, -STALE_DAYS))
        say(warnings, note, `standing still since ${p.updated} (${p.status})`);
    }
    if (!FIXED.includes(type) && !archived) {
      const empty = emptySections(body);
      if (empty.length) say(warnings, note, `empty sections: ${empty.join(", ")}`);
    }
    const limit = note === scope ? WORD_LIMITS.project : WORD_LIMITS[type];
    if (limit && !archived && words(body) > limit) say(warnings, note, `${words(body)} words; the limit is ${limit}`);
  }

  const live = notes.filter((n) => n.type === "decision" && n.status === "active" && !inside(n.rel, ctx.archive));
  const titles = new Map();
  for (const note of live) {
    const key = slugify(note.title);
    if (titles.has(key)) say(errors, note, `"${note.title}" is also in force in ${titles.get(key).p.id}`);
    else titles.set(key, note);
    if (map && !map.source.includes(String(note.p.id))) say(warnings, map, `does not mention ${note.p.id} ${note.title}`);
  }
  if (map && scope) {
    if (map.body.includes(lang.map.goalPending)) say(warnings, map, "the goal line still says that it is being defined");
    const short = [...map.body.matchAll(/(?<![\w-])C\d{2}\b/g)].map((m) => m[0]);
    for (const c of new Set(short))
      if (!live.some((n) => n.p.id === `${project.prefix}-${c}`)) say(warnings, map, `points to ${c}, which does not exist`);
  }
  const here = unsent(ctx.vault);
  if (here.length) say(warnings, ".bot-team", `backup: ${here.length} versions are only on this computer, the oldest of ${here.at(-1)}. Run vault.mjs backup to see why`);
  return { project: project.prefix, name: project.name, notes: notes.length, errors, warnings };
}

function cmdCheck(opts) {
  allow(opts, []);
  const results = openProject(opts, { all: true }).map(checkProject);
  const errors = results.reduce((n, r) => n + r.errors.length, 0);
  const warnings = results.reduce((n, r) => n + r.warnings.length, 0);
  const lines = results.flatMap((r) => [
    ...r.errors.map((e) => `ERROR ${e.file}: ${e.message}`),
    ...r.warnings.map((w) => `warn  ${w.file}: ${w.message}`),
    `${r.project} ${r.name}: ${r.errors.length} errors, ${r.warnings.length} warnings in ${r.notes} notes`,
  ]);
  return { ok: errors === 0, errors, warnings, results, exit: errors ? 1 : 0, text: lines.join("\n") };
}

// ---------------------------------------------------------------- facts

function cmdFacts(opts) {
  allow(opts, ["wake"]);
  const ctx = openProject(opts);
  const notes = allNotes(ctx).filter((n) => !inWayfinder(ctx, n.rel));
  const mtime = (n) => fs.statSync(ctx.abs(n.rel)).mtimeMs;
  const live = notes.filter((n) => !inside(n.rel, ctx.archive));
  const brief = (n) => ({ id: n.p.id, type: n.type, title: n.title, status: n.p.status, since: n.p.updated, owner: n.p.owner, path: n.rel });
  const count = (type) => {
    const out = {};
    for (const n of live.filter((x) => x.type === type)) out[n.p.status] = (out[n.p.status] ?? 0) + 1;
    return out;
  };
  const reports = live.filter((n) => n.type === "report").sort((a, b) => mtime(b) - mtime(a));
  const last = reports[0];
  const changed = live
    .filter((n) => n.type !== "report" && (!last || mtime(n) > mtime(last)))
    .sort((a, b) => mtime(b) - mtime(a));
  const state = notes.find((n) => n.rel === ctx.fixed.state);
  const scope = scopeNote(ctx, notes);
  const waiting = live.filter(
    (n) =>
      (n.type === "proposal" && n.status === "inReview") ||
      (n.type === "delivery" && n.status === "awaitingAcceptance") ||
      (n.type === "interview" && n.status === "open") ||
      (n.type === "state" && n.status === "awaitingPo"),
  );
  const checked = checkProject(ctx);
  const atRest = ["hold", "closed", "configurationOnly"].includes(state?.status);
  const wakeAgent = changed.length > 0 && !atRest;
  const data = {
    ok: true,
    project: ctx.project.name,
    prefix: ctx.project.prefix,
    today: today(),
    state: state ? { status: state.p.status, updated: state.p.updated, path: state.rel } : null,
    atRest,
    lastReport: last ? { id: last.p.id, date: last.p.updated, path: last.rel } : null,
    objectives: objectivesOf(scope).map((o) => ({
      id: o,
      text: (scope.body.split("\n").find((l) => new RegExp(`\\b${o}\\b`).test(l)) ?? "").replace(/^[-*|\s]+|[|\s]+$/g, ""),
      accepted: live.filter((n) => n.type === "delivery" && n.status === "accepted" && listOf(n.p.objective).includes(o)).length,
      openTasks: live.filter((n) => n.type === "task" && !["done", "cancelled"].includes(n.status) && listOf(n.p.objective).includes(o)).length,
    })),
    tasks: count("task"),
    deliveries: count("delivery"),
    proposals: count("proposal"),
    acceptedSinceLastReport: changed.filter((n) => n.type === "delivery" && n.status === "accepted").map(brief),
    changedSinceLastReport: changed.slice(0, 40).map(brief),
    waitingForPo: waiting.map(brief),
    blocked: live.filter((n) => n.status === "blocked" || n.status === "partlyBlocked").map(brief),
    overdueReviews: live.filter((n) => !FINISHED.includes(n.status) && isDay(n.p.reviewOn) && String(n.p.reviewOn) < today()).map(brief),
    validator: { errors: checked.errors.length, warnings: checked.warnings.length },
  };
  return { ...data, text: JSON.stringify(data, null, 2), last: opts.wake ? JSON.stringify({ wakeAgent }) : null };
}

// ---------------------------------------------------------------- main

const COMMANDS = { init: cmdInit, new: cmdNew, revise: cmdRevise, set: cmdSet, check: cmdCheck, facts: cmdFacts, backup: cmdBackup };

function main(argv) {
  let json = argv.includes("--json");
  try {
    const { command, extra, opts } = parseArgs(argv);
    json = Boolean(opts.json);
    if (!command || opts.help) {
      console.log(HELP);
      return command || opts.help ? 0 : 2;
    }
    if (!COMMANDS[command]) throw new Stop(`unknown command ${command}. Use: ${Object.keys(COMMANDS).join(", ")}`, 2);
    if (extra.length) throw new Stop(`unexpected "${extra[0]}". Put values with spaces in quotes`, 2);
    const { text, exit = 0, last, ...data } = COMMANDS[command](opts);
    console.log(json ? JSON.stringify(data, null, 2) : text);
    if (last) console.log(last);
    return exit;
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    if (json) console.log(JSON.stringify({ ok: false, exitCode: error.code, error: error.message }));
    else console.error(`vault: ${error.message}`);
    return error.code;
  }
}

/** True when this file was started as the program, and not imported by another script. */
export function isMain(file, meta) {
  if (typeof meta.main === "boolean") return meta.main;
  const real = (p) => (process.platform === "win32" ? fs.realpathSync(p).toLowerCase() : fs.realpathSync(p));
  return Boolean(process.argv[1]) && real(process.argv[1]) === real(file);
}

if (isMain(SELF, import.meta)) process.exitCode = main(process.argv.slice(2));
