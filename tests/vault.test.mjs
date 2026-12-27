// Tests for scripts/vault.mjs in temporary folders. Run: node --test vault.test.mjs
// or a part of them: SHARD=1/4 (run-all.sh runs the parts at the same time).
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test as nodeTest } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const [part, parts] = (process.env.SHARD ?? "1/1").split("/").map(Number);
let turn = 0;
const test = (...args) => {
  turn += 1;
  if (turn % parts === part % parts) nodeTest(...args);
};
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, "../skills/bot-team-planner/scripts/vault.mjs");
const I18N = path.resolve(HERE, "../skills/bot-team-planner/assets/i18n");
const DAY = "2026-12-26";

const run = (args, { input, day = DAY, script = SCRIPT, env = {} } = {}) => {
  const r = spawnSync(process.execPath, [script, ...args, "--json"], {
    encoding: "utf8", input, env: { ...process.env, BOT_TEAM_TODAY: day, ...env },
  });
  let data = null;
  try { data = JSON.parse(r.stdout); } catch { /* not JSON */ }
  return { code: r.status, data, out: r.stdout, err: r.stderr };
};
const ok = (args, o) => { const r = run(args, o); assert.equal(r.code, 0, r.out + r.err); return r.data; };
const YES = ["--approved-by", "Ana", "--approval-ref", "chat, 2026-12-26"];
const refused = (args, pattern, code = 1, o) => {
  const r = run(args, o);
  assert.equal(r.code, code, r.out + r.err);
  assert.match(r.data.error, pattern);
  return r.data;
};
const made = [];
const folder = () => {
  made.push(fs.mkdtempSync(path.join(os.tmpdir(), "btp vault é ")));
  return made.at(-1);
};
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })));
const SCOPE = "# Projeto\n\nClientes pedem pelo WhatsApp.\n\n- OBJ-1: cliente encontra um produto\n- OBJ-2: cliente envia o pedido\n\nFora: pagamento online.\n";

function project(lang = "pt-BR", extra = [], o = {}) {
  const vault = path.join(folder(), "Cofre da Ana");
  const base = ["--vault", vault, "--project", "LJ"];
  ok(["init", "--vault", vault, "--project", "Loja da Ana", "--prefix", "lj", "--lang", lang, "--po", "Ana", ...extra], o);
  const t = JSON.parse(fs.readFileSync(path.join(I18N, `${lang}.json`), "utf8"));
  return { vault, base, t, read: (rel) => fs.readFileSync(path.join(vault, rel), "utf8"), write: (rel, s) => fs.writeFileSync(path.join(vault, rel), s) };
}
function approved(lang, extra) {
  const v = project(lang, extra);
  ok(["new", ...v.base, "--type", "interview", "--title", "Rodada 1", "--body", "-"], { input: "# Rodada 1\n\n1. Meta? \"Vender mais\"\n" });
  ok(["set", ...v.base, "--id", "LJ-Q01", "--status", "confirmed"]);
  v.scope = ok(["new", ...v.base, "--type", "decision", "--id", "C01", "--title", "Projeto", "--approved-by", "Ana", "--approval-ref", "LJ-Q01", "--body", "-"], { input: SCOPE });
  return v;
}
const problems = (v, o) => {
  const r = run(["check", ...v.base], o);
  assert.ok(r.data, r.out + r.err);
  return { code: r.code, errors: r.data.results[0].errors, warnings: r.data.results[0].warnings, all: r.out };
};

for (const lang of ["en", "pt-BR", "es", "de", "it", "fr"]) {
  test(`${lang}: whole life of a project`, () => {
    const v = approved(lang);
    const map = Object.keys(JSON.parse(v.read(".bot-team/config.json")).projects);
    assert.deepEqual(map, ["LJ"]);
    const mapRel = `${v.t.files.projects}/Loja da Ana/LJ-${v.t.files.map}.md`;
    assert.match(v.read(mapRel), /LJ-C01 Projeto/);
    v.write(mapRel, v.read(mapRel).replace(v.t.map.goalPending, "Vender pelo WhatsApp."));
    const kinds = ["task", "delivery", "document", "proposal", "report", "source", "study", "synthesis"];
    assert.ok(v.read(mapRel).includes(`\`${v.t.files.projects}/Loja da Ana/20-Work/${v.t.files.document}/\``));
    for (const kind of kinds) {
      const extra = kind === "task" || kind === "delivery" ? ["--objective", "OBJ-1"] : kind === "source" || kind === "study" ? ["--origin", "https://example.org"] : [];
      const made = ok(["new", ...v.base, "--type", v.t.types[kind], "--title", `Título ção ${kind}`, ...extra]);
      assert.ok(made.path.includes(`/${v.t.files[kind]}/`), made.path);
      assert.match(v.read(made.path), /\{\{/);
      const before = problems(v);
      assert.ok(before.errors.some((e) => e.file === made.path && /template text/.test(e.message)));
      const done = v.read(made.path).replace(/\{\{[^}]*\}\}/g, "Texto com acentuação: ok.");
      v.write(made.path, done);
    }
    ok(["new", ...v.base, "--type", "instruction", "--title", "Builder", "--approved-by", "Ana", "--approval-ref", "chat, 2026-12-26", "--body", "-"], { input: "Você constrói a loja.\n" });
    const map2 = v.read(mapRel).split("\n").filter((l) => !/C0[2345] /.test(l) && !/C04/.test(l)).join("\n");
    v.write(mapRel, map2);
    const end = problems(v);
    assert.deepEqual(end.errors, []);
    assert.deepEqual(end.warnings, []);
    const facts = ok(["facts", ...v.base]);
    assert.equal(facts.objectives.length, 2);
    assert.equal(facts.waitingForPo.length, 2);
    ok(["set", ...v.base, "--id", "LJ-T01", "--status", v.t.statuses.done]);
    assert.match(v.read(`${v.t.files.projects}/Loja da Ana/20-Work/${v.t.files.task}/LJ-T01-titulo-cao-task.md`), new RegExp(`${v.t.props.status}: ${v.t.statuses.done}`));
  });
}

test("init never overwrites, adds a second project, keeps one language and unique prefixes", () => {
  const v = project();
  const map = "Projetos/Loja da Ana/LJ-MAPA.md";
  v.write(map, `${v.read(map)}\nminha linha\n`);
  v.write("LEIA-ME.md", "meu texto\n");
  const again = ok(["init", "--vault", v.vault, "--project", "Loja da Ana", "--prefix", "LJ", "--po", "Ana"]);
  assert.equal(again.created.length, 0);
  assert.match(v.read(map), /minha linha/);
  assert.equal(v.read("LEIA-ME.md"), "meu texto\n");
  const second = ok(["init", "--vault", v.vault, "--project", "Vídeos: canal?", "--prefix", "VC"]);
  assert.equal(second.project.folder, "Vídeos canal");
  assert.match(second.next, /opens it once in Obsidian/, "nobody opened it yet, although init made .obsidian");
  v.write(".obsidian/workspace.json", "{}");
  assert.match(ok(["init", "--vault", v.vault, "--project", "Loja da Ana", "--prefix", "LJ"]).next, /already an Obsidian vault/);
  refused(["init", "--vault", v.vault, "--project", "Outro", "--prefix", "VC"], /already belongs/);
  refused(["init", "--vault", v.vault, "--project", "Outro", "--prefix", "OU", "--lang", "en"], /One vault has one language/);
  refused(["init", "--vault", v.vault, "--project", "Outro", "--prefix", "9"], /2 to 6/, 2);
  refused(["new", "--vault", v.vault, "--type", "task", "--title", "x"], /more than one project/, 2);
  assert.equal(ok(["check", "--vault", v.vault]).results.length, 2);
});

test("init in an existing Obsidian vault does not touch its settings or notes", () => {
  const vault = path.join(folder(), "v");
  fs.mkdirSync(path.join(vault, ".obsidian"), { recursive: true });
  fs.writeFileSync(path.join(vault, ".obsidian", "app.json"), "{\"a\":1}");
  fs.writeFileSync(path.join(vault, "Diário.md"), "oi");
  const r = ok(["init", "--vault", vault, "--project", "P", "--prefix", "PP", "--lang", "pt"]);
  assert.match(r.next, /already an Obsidian vault/);
  assert.deepEqual(fs.readdirSync(path.join(vault, ".obsidian")), ["app.json"]);
  assert.equal(fs.readFileSync(path.join(vault, "Diário.md"), "utf8"), "oi");
});

test("plain mode: same tree, relative links that work, no Obsidian files", () => {
  const v = approved("pt-BR", ["--plain"]);
  assert.ok(!fs.existsSync(path.join(v.vault, ".obsidian")));
  assert.ok(!fs.existsSync(path.join(v.vault, "Painel.base")));
  assert.match(v.read("Projetos/Loja da Ana/LJ-MAPA.md"), /\]\(10-Canon\/LJ-C01-projeto\.md\)/);
  assert.deepEqual(problems(v).errors, []);
});

test("Canon needs a confirmed yes", () => {
  const v = project();
  const decision = ["new", ...v.base, "--type", "decision", "--id", "LJ-C01", "--title", "Projeto", "--body", "-"];
  refused(decision, /Canon needs the PO's yes/, 1, { input: SCOPE });
  refused([...decision, "--approved-by", "Ana", "--approval-ref", "LJ-Q07"], /does not exist/, 1, { input: SCOPE });
  ok(["new", ...v.base, "--type", "interview", "--title", "Rodada 1", "--body", "-"], { input: "x" });
  refused([...decision, "--approved-by", "Ana", "--approval-ref", "LJ-Q01"], /not confirmed yet/, 1, { input: SCOPE });
  refused(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-1"], /no approved LJ-C01/);
  ok(["set", ...v.base, "--id", "LJ-Q01", "--status", "confirmada"]);
  ok([...decision, "--approved-by", "Ana", "--approval-ref", "LJ-Q01"], { input: SCOPE });
  refused([...decision, "--approved-by", "Ana", "--approval-ref", "LJ-Q01"], /already holds/, 1, { input: SCOPE });
  refused(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-9"], /not in LJ-C01.*OBJ-1, OBJ-2.*proposal/);
  refused(["new", ...v.base, "--type", "task", "--title", "x"], /not in LJ-C01/);
  refused(["set", ...v.base, "--id", "LJ-C01", "--status", "revoked"], /Canon needs the PO's yes/);
});

test("secrets are refused and found", () => {
  const v = approved();
  const secret = `sk-${"a1B2".repeat(6)}`;
  const r = refused(["new", ...v.base, "--type", "proposal", "--title", "x", "--body", "-"], /API key/, 1, { input: `chave ${secret}` });
  assert.ok(!JSON.stringify(r).includes(secret));
  const rel = "Projetos/Loja da Ana/20-Work/LJ-ESTADO.md";
  v.write(rel, `${v.read(rel)}\nsenha: Abc12345\n`);
  const p = problems(v);
  assert.ok(p.errors.some((e) => /password or key/.test(e.message)));
  assert.ok(!p.all.includes("Abc12345"));
  v.write(rel, v.read(rel).replace("senha: Abc12345", "A senha: fica no Vault do OpenBot. Tokens: 5 milhões. PublicKeyToken=b03f5f7f11d50a3a"));
  assert.deepEqual(problems(v).errors, []);
});

test("revise keeps the ID and the links, and archives the old text", () => {
  const v = approved();
  ok(["new", ...v.base, "--type", "task", "--title", "Pedido", "--objective", "OBJ-2", "--body", "-"], { input: "Segue LJ-C01.\n" });
  const args = ["revise", ...v.base, "--id", "LJ-C01", "--approved-by", "Ana", "--approval-ref", "chat, 2027-01-10", "--body", "-"];
  const r = ok(args, { input: "# Projeto\n\n- OBJ-2: cliente envia o pedido\n- OBJ-3: loja em espanhol\n", day: "2027-01-10" });
  assert.equal(r.revision, 2);
  assert.equal(r.path, v.scope.path);
  assert.deepEqual(r.mentions.map((m) => path.basename(m)).sort(), ["LJ-MAPA.md", "LJ-T01-pedido.md"]);
  const now = v.read(r.path);
  assert.match(now, /revisao: 2/);
  assert.match(now, /aprovado_em: 2027-01-10/);
  assert.match(now, /OBJ-3/);
  assert.ok(!/OBJ-1/.test(now));
  const old = v.read(r.archived);
  assert.match(old, /id: LJ-C01-rev1/);
  assert.match(old, /status: substituida/);
  assert.match(old, /OBJ-1/);
  assert.match(old, /Substituída por \[\[Projetos\/Loja da Ana\/10-Canon\/LJ-C01-projeto\|LJ-C01 rev 2\]\]/);
  assert.deepEqual(problems(v, { day: "2027-01-10" }).errors, []);
  refused(["revise", ...v.base, "--id", "LJ-T01", "--approved-by", "Ana", "--approval-ref", "x", "--body", "-"], /not an approved Canon note/, 1, { input: "x" });
});

test("revoking moves the note, fixes links and leaves the map", () => {
  const v = approved();
  const d = ok(["new", ...v.base, "--type", "decision", "--id", "c02", "--title", "Prazo", "--approved-by", "Ana", "--approval-ref", "chat", "--body", "-"], { input: "Regra: sexta.\n" });
  ok(["new", ...v.base, "--type", "delivery", "--title", "E", "--body", "-"], { input: `Ver [[${d.path.replace(/\.md$/, "")}|prazo]] e [[LJ-C02-prazo]].\n` });
  const r = ok(["set", ...v.base, "--id", "LJ-C02", "--status", "revogada", "--approved-by", "Ana", "--approval-ref", "chat 2"]);
  assert.match(r.path, /90-Arquivo\/LJ-C02-prazo\.md$/);
  assert.ok(!v.read("Projetos/Loja da Ana/LJ-MAPA.md").includes("LJ-C02"));
  assert.ok(v.read("Projetos/Loja da Ana/LJ-MAPA.md").includes("LJ-C01"));
  assert.match(v.read("Projetos/Loja da Ana/20-Work/Entregas/LJ-E01-e.md"), /90-Arquivo\/LJ-C02-prazo\|prazo/);
  assert.deepEqual(problems(v).errors, []);
});

test("set notices that someone else wrote in between", () => {
  const v = approved();
  ok(["set", ...v.base, "--id", "state", "--status", "running", "--revision", "1", ...YES]);
  refused(["set", ...v.base, "--id", "state", "--status", "hold", "--revision", "1"], /at revision 2, you read 1/);
  ok(["set", ...v.base, "--id", "LJ-ESTADO", "--status", "hold"]);
  refused(["set", ...v.base, "--id", "state", "--status", "parado"], /Use: so-configuracao, ativo/, 2);
});

test("eight notes created at the same time get eight different numbers", async () => {
  const v = approved();
  const one = (i) => new Promise((resolve, reject) => {
    execFile(process.execPath, [SCRIPT, "new", ...v.base, "--type", "decision", "--title", `Regra ${i}`, "--approved-by", "Ana", "--approval-ref", "chat", "--json"],
      { encoding: "utf8" }, (e, out) => (e ? reject(new Error(out)) : resolve(JSON.parse(out).id)));
  });
  const ids = await Promise.all(Array.from({ length: 8 }, (_, i) => one(i)));
  assert.equal(new Set(ids).size, 8, ids.join());
  const map = v.read("Projetos/Loja da Ana/LJ-MAPA.md");
  for (const id of ids) assert.ok(map.includes(id), id);
  assert.ok(!fs.existsSync(path.join(v.vault, ".bot-team", "lock")));
});

test("the validator finds each problem it promises", () => {
  const v = approved();
  const root = "Projetos/Loja da Ana";
  const head = (o) => `---\n${Object.entries({ id: "LJ-T09", projeto: "loja-da-ana", camada: "work", tipo: "tarefa", status: "a-fazer", responsavel: "x", atualizado: DAY, revisao: 1, objetivo: "OBJ-1", ...o }).filter(([, x]) => x !== null).map(([k, x]) => `${k}: ${x}`).join("\n")}\n---\n`;
  const cases = [
    ["repeated property", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({}).replace("revisao: 1", "revisao: 1\nrevisao: 2") + "# a\n", "errors", /revisao is repeated/],
    ["value without quotes", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ responsavel: "Ana: chefe" }) + "# a\n", "errors", /quotes/],
    ["broken line", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({}).replace("revisao: 1", "revisao 1") + "# a\n", "errors", /not a property/],
    ["not closed", `${root}/20-Work/Tarefas/LJ-T09-a.md`, "---\nid: LJ-T09\n# a\n", "errors", /not closed/],
    ["no properties", `${root}/20-Work/Tarefas/LJ-T09-a.md`, "# a\n", "errors", /no properties/],
    ["revision as text", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ revisao: "dois" }) + "# a\n", "errors", /whole number/],
    ["impossible date", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ atualizado: "2026-02-31" }) + "# a\n", "errors", /not a date/],
    ["unknown status", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ status: "vigente" }) + "# a\n", "errors", /unknown status/],
    ["unknown type", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ tipo: "coisa" }) + "# a\n", "errors", /unknown tipo/],
    ["other project", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ projeto: "brisa" }) + "# a\n", "errors", /this folder is/],
    ["wrong layer", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ camada: "canon" }) + "# a\n", "errors", /should be "work"/],
    ["type in the wrong folder", `${root}/10-Canon/LJ-T09-a.md`, head({}) + "# a\n", "errors", /does not belong/],
    ["repeated ID", `${root}/20-Work/Tarefas/LJ-C01-a.md`, head({ id: "LJ-C01" }) + "# a\n", "errors", /is also in/],
    ["ID of another type", `${root}/20-Work/Tarefas/LJ-C09-a.md`, head({ id: "LJ-C09" }) + "# a\n", "errors", /does not fit/],
    ["broken link in Canon", `${root}/10-Canon/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null, aprovado_por: "Ana", aprovado_em: DAY, aprovacao_ref: "chat" }) + "# a\n[[nada]]\n", "errors", /broken link: nada/],
    ["broken link in Work", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({}) + "# a\n[x](nada.md) `[[code]]`\n", "warnings", /broken link: nada\.md/],
    ["Canon without approval", `${root}/10-Canon/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null }) + "# a\n", "errors", /without approval: aprovado_por, aprovado_em, aprovacao_ref/],
    ["approval ended", `${root}/10-Canon/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null, aprovado_por: "Ana", aprovado_em: DAY, aprovacao_ref: "chat", expira_em: "2026-12-25" }) + "# a\n", "errors", /approval ended/],
    ["same title twice", `${root}/10-Canon/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null, aprovado_por: "Ana", aprovado_em: DAY, aprovacao_ref: "chat" }) + "# Projeto\n", "errors", /also in force/],
    ["decision not in the map", `${root}/10-Canon/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null, aprovado_por: "Ana", aprovado_em: DAY, aprovacao_ref: "chat" }) + "# a\n", "warnings", /does not mention LJ-C09/],
    ["in force in the archive", `${root}/90-Arquivo/LJ-C09-a.md`, head({ id: "LJ-C09", camada: "canon", tipo: "decisao", status: "vigente", objetivo: null }) + "# a\n", "errors", /archive but still/],
    ["task without objective", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ objetivo: null }) + "# a\n", "errors", /without an objective/],
    ["objective outside the scope", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ objetivo: "OBJ-7" }) + "# a\n", "errors", /OBJ-7 is not in LJ-C01/],
    ["template left in", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({}) + "# a\n{{texto}}\n", "errors", /line 13: template text/],
    ["overdue review", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ revisar_em: "2026-12-01" }) + "# a\n", "warnings", /review was due/],
    ["standing still", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({ status: "bloqueada", atualizado: "2026-12-01" }) + "# a\n", "warnings", /standing still/],
    ["study without origin", `${root}/30-Corpus/Estudos/LJ-S09-a.md`, head({ id: "LJ-S09", camada: "corpus", tipo: "estudo", status: "atual", objetivo: null }) + "# a\n", "warnings", /without origem/],
    ["empty section", `${root}/20-Work/Tarefas/LJ-T09-a.md`, head({}) + "# a\n\n## Um\n\n## Dois\n\ntexto\n", "warnings", /empty sections: Um$/],
    ["long state", `${root}/20-Work/LJ-ESTADO.md`, null, "warnings", /words; the limit is 250/],
    ["map points to nothing", `${root}/LJ-MAPA.md`, null, "warnings", /points to C02, which does not exist/],
  ];
  for (const [name, rel, text, list, pattern] of cases) {
    const file = path.join(v.vault, rel);
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    if (text !== null) fs.writeFileSync(file, text);
    else if (/ESTADO/.test(rel)) fs.writeFileSync(file, `${before}\n${"palavra ".repeat(300)}\n`);
    const p = problems(v);
    assert.ok(p[list].some((e) => pattern.test(e.message)), `${name}: ${JSON.stringify({ e: p.errors, w: p.warnings }, null, 1)}`);
    if (list === "errors") assert.equal(p.code, 1);
    if (before === null) fs.rmSync(file); else fs.writeFileSync(file, before);
  }
  assert.deepEqual(problems(v).errors, []);
});

test("notes written by Obsidian or on Windows are read correctly", () => {
  const v = approved();
  const text = [
    "\uFEFF---", "id: LJ-P01", "projeto: \"loja-da-ana\"", "camada: work", "tipo: proposta", "status: em-revisao", "responsavel: 'Ana''s bot'",
    "atualizado: 2026-12-26T10:30:00", "revisar_em: 2027-01-05 # data", "revisao: 1", "tags:", "- busca", "  - \"a: b\"", "aliases: [um, dois]", "vazio:", "---",
    "# Proposta", "", "Texto [[LJ-C01-projeto#Projeto|escopo]] e ![[LJ-MAPA]].", "",
  ].join("\r\n");
  v.write("Projetos/Loja da Ana/20-Work/Propostas/LJ-P01-x.md", text);
  assert.deepEqual(problems(v).errors, []);
  ok(["set", ...v.base, "--id", "LJ-P01", "--status", "aceita", ...YES]);
  const after = v.read("Projetos/Loja da Ana/20-Work/Propostas/LJ-P01-x.md");
  assert.match(after, /status: aceita\r\n/);
  assert.match(after, /- busca\r\n {2}- "a: b"/);
  assert.match(after, /revisao: 2\r\n/);
  assert.deepEqual(problems(v).errors, []);
});

test("the copy inside the vault works without the skill", () => {
  const v = approved();
  const copy = path.join(v.vault, ".bot-team", "vault.mjs");
  const away = path.join(folder(), "elsewhere");
  fs.cpSync(v.vault, away, { recursive: true });
  const r = ok(["new", "--vault", away, "--project", "Loja da Ana", "--type", "tarefa", "--title", "Do bot", "--objective", "OBJ-1", "--owner", "LJ Builder"], { script: path.join(away, ".bot-team", "vault.mjs") });
  assert.equal(r.id, "LJ-T01");
  assert.ok(fs.existsSync(copy));
});

test("facts wakes the report bot only when something changed and the project runs", () => {
  const v = approved();
  const wake = () => {
    const r = spawnSync(process.execPath, [SCRIPT, "facts", ...v.base, "--wake"], { encoding: "utf8", env: { ...process.env, BOT_TEAM_TODAY: DAY } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim().split("\n").pop()).wakeAgent;
  };
  assert.equal(wake(), false, "configuration only");
  ok(["set", ...v.base, "--id", "state", "--status", "running", ...YES]);
  assert.equal(wake(), true, "no report yet");
  const report = ok(["new", ...v.base, "--type", "report", "--title", "Dia 1", "--body", "-"], { input: "ok\n" });
  const later = (rel, s) => fs.utimesSync(path.join(v.vault, rel), new Date(Date.now() + s * 1000), new Date(Date.now() + s * 1000));
  later(report.path, 5);
  assert.equal(wake(), false, "nothing new after the report");
  const d = ok(["new", ...v.base, "--type", "delivery", "--title", "Busca", "--objective", "OBJ-1", "--body", "-"], { input: "ok\n" });
  later(d.path, 10);
  assert.equal(wake(), true, "a delivery arrived");
  ok(["set", ...v.base, "--id", "state", "--status", "hold"]);
  assert.equal(wake(), false, "hold wins");
  const facts = ok(["facts", ...v.base]);
  assert.equal(facts.waitingForPo[0].id, "LJ-E01");
  assert.deepEqual(facts.acceptedSinceLastReport, [], "delivered is not accepted");
  ok(["set", ...v.base, "--id", "LJ-E01", "--status", "accepted", ...YES]);
  later(d.path, 15);
  assert.equal(ok(["facts", ...v.base]).acceptedSinceLastReport[0].id, "LJ-E01");
  assert.equal(facts.objectives[0].text, "OBJ-1: cliente encontra um produto");
});

test("a report longer than one page is refused before it is saved", () => {
  const v = approved();
  const page = (n) => `# Dia 1\n\n| --- | ${Array.from({ length: n - 2 }, (_, i) => `palavra${i}`).join(" ")} |\n`;
  const save = ["new", ...v.base, "--type", "report", "--title", "Dia 1", "--body", "-"];
  refused(save, /not saved: 251 words, and a report has at most 250/, 1, { input: page(251) });
  refused(save, /not saved: .*without LJ-E03, OBJ-1$/, 1, { input: "**Em risco.** Falta testar LJ-E03 (OBJ-1).\n\n## Problemas\n\n- Fotos (LJ-T02)\n" });
  assert.equal(ok(save, { input: page(250) }).id, "LJ-N01", "nothing was left behind, and table signs are not words");
  assert.equal(ok(save, { input: "**No caminho.** Tudo certo.\n\n## Problemas\n\n- Fotos (LJ-T02)\n" }).id, "LJ-N02", "IDs are fine further down");
});

test("the fixed notes keep their numbers, whatever the order of the answers", () => {
  const v = project();
  ok(["new", ...v.base, "--type", "interview", "--title", "Rodada 1", "--body", "-"], { input: "x" });
  ok(["set", ...v.base, "--id", "LJ-Q01", "--status", "confirmed"]);
  const decide = (title, ...more) => ["new", ...v.base, "--type", "decision", "--title", title, ...YES, "--body", "-", ...more];
  assert.equal(ok(decide("Autoridade", "--id", "C02"), { input: "Só a Ana publica.\n" }).id, "LJ-C02");
  assert.equal(ok(decide("Nada de pagamento online"), { input: "Fica para depois.\n" }).id, "LJ-C06");
  assert.equal(ok(decide("Projeto", "--id", "lj-c01"), { input: "Vender pelo WhatsApp.\n" }).id, "LJ-C01");
  let p = problems(v);
  assert.deepEqual(p.errors, [], "the scope may still grow during the interview");
  assert.ok(p.warnings.some((w) => /no OBJ-1/.test(w.message)));
  refused(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-1"], /not in LJ-C01/);
  ok(["revise", ...v.base, "--id", "LJ-C01", ...YES, "--body", "-"], { input: SCOPE });
  ok(["new", ...v.base, "--type", "instruction", "--title", "Bot", ...YES, "--body", "-"], { input: "Regras.\n" });
  p = problems(v);
  assert.deepEqual(p.errors, []);
  assert.ok(!p.warnings.some((w) => /no OBJ-1/.test(w.message)));
  assert.equal(ok(decide("Outra"), { input: "x\n" }).id, "LJ-C07");
  refused(decide("Repetida", "--id", "C02"), /LJ-C02 already exists.*revise --id LJ-C02/, 1, { input: "x\n" });
  refused(decide("Velha", "--id", "C01"), /already exists/, 1, { input: "x\n" });
  refused(decide("Letra errada", "--id", "T03"), /looks like LJ-C03/, 2, { input: "x\n" });
  refused(decide("Outro projeto", "--id", "XX-C03"), /looks like LJ-C03/, 2, { input: "x\n" });
  refused(decide("Zero", "--id", "C00"), /looks like LJ-C03/, 2, { input: "x\n" });
  assert.equal(ok(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-1", "--id", "T05"]).id, "LJ-T05");
  assert.equal(ok(["new", ...v.base, "--type", "task", "--title", "y", "--objective", "OBJ-1"]).id, "LJ-T06");
});

test("accepting, starting and lifting a hold are recorded with the PO's words", () => {
  const v = approved();
  const set = (id, status, ...more) => ["set", ...v.base, "--id", id, "--status", status, ...more];
  const e = ok(["new", ...v.base, "--type", "delivery", "--title", "Busca", "--objective", "OBJ-1", "--body", "-"], { input: "ok\n" });
  refused(set("LJ-E01", "accepted"), /Only the PO accepts or refuses/);
  ok(set("LJ-E01", "returned"));
  ok(set("LJ-E01", "accepted", ...YES));
  assert.match(v.read(e.path), /status: aceita\n[\s\S]*aprovado_por: Ana\naprovado_em: 2026-12-26\naprovacao_ref: "chat, 2026-12-26"/);
  refused(["new", ...v.base, "--type", "delivery", "--title", "Outra", "--status", "accepted", "--body", "-"], /Only the PO accepts/, 1, { input: "ok\n" });
  ok(["new", ...v.base, "--type", "proposal", "--title", "Espanhol", "--body", "-"], { input: "ok\n" });
  refused(set("LJ-P01", "recusada"), /Only the PO accepts or refuses/);
  ok(set("LJ-P01", "recusada", ...YES));
  refused(set("state", "running"), /Only the PO starts the work/);
  ok(set("state", "awaitingPo"));
  ok(set("state", "hold"));
  refused(set("state", "running"), /lifts a hold/);
  ok(["set", ...v.base, "--id", "state", "--owner", "LJ Coordenador"]);
  ok(set("state", "running", ...YES));
  assert.deepEqual(problems(v).errors, []);
  v.write(e.path, v.read(e.path).replace(/aprovacao_ref: .*\n/, ""));
  assert.ok(problems(v).errors.some((x) => /aceita, but nothing shows that the PO said so: aprovacao_ref/.test(x.message)));
});

test("many accepted deliveries without a document are pointed out", () => {
  const v = approved();
  const lacks = () => problems(v).warnings.some((w) => /no document says how the product works/.test(w.message));
  for (const n of [1, 2, 3]) {
    assert.equal(lacks(), false);
    ok(["new", ...v.base, "--type", "delivery", "--title", `E${n}`, "--status", "accepted", ...YES, "--body", "-"], { input: "ok\n" });
  }
  assert.equal(lacks(), true);
  ok(["new", ...v.base, "--type", "document", "--title", "Funcional", "--body", "-"], { input: "Como funciona hoje.\n" });
  assert.equal(lacks(), false);
});

const gitIn = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

test("history: one local version per change, with a neutral author, and never a secret", () => {
  const v = approved("pt-BR", ["--history"]);
  const log = () => gitIn(v.vault, "log", "--format=%an <%ae> %s%b").split("\n");
  assert.equal(log().length, 4);
  assert.ok(log().every((l) => l.startsWith("bot-team <bot-team@localhost> ")), log().join("\n"));
  assert.match(log()[0], /LJ-C01 created/);
  assert.equal(gitIn(v.vault, "status", "--porcelain"), "");
  assert.equal(gitIn(v.vault, "remote"), "");
  ok(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-1", "--dry-run"]);
  assert.equal(log().length, 4);
  ok(["init", "--vault", v.vault, "--project", "Loja da Ana", "--prefix", "LJ", "--history"]);
  assert.equal(log().length, 4, "nothing changed, nothing saved");
  // A note edited by hand goes along with the next change; one with a secret stays out and is named.
  const rel = "Projetos/Loja da Ana/20-Work/LJ-ESTADO.md";
  const clean = v.read(rel);
  v.write(rel, `${clean}\nsenha: Abc12345\n`);
  const r = ok(["new", ...v.base, "--type", "task", "--title", "x", "--objective", "OBJ-1"]);
  assert.match(r.history, /LJ-ESTADO\.md looks like it contains a password/);
  assert.ok(fs.existsSync(path.join(v.vault, r.path)), "the note is there anyway");
  assert.equal(log().length, 4);
  v.write(rel, clean);
  ok(["set", ...v.base, "--id", "LJ-T01", "--status", "inProgress"]);
  assert.equal(log().length, 5);
  assert.ok(!gitIn(v.vault, "log", "-p").includes("Abc12345"));
});

test("history can be added later, and a folder already in Git is left alone", () => {
  const v = approved();
  assert.ok(!fs.existsSync(path.join(v.vault, ".git")));
  const again = ok(["init", "--vault", v.vault, "--project", "Loja da Ana", "--prefix", "LJ", "--history"]);
  assert.equal(again.history, true);
  assert.equal(gitIn(v.vault, "log", "--format=%s"), "LJ: project folder");
  const repo = folder();
  gitIn(repo, "init", "-q");
  const inner = path.join(repo, "docs", "Cofre");
  const r = run(["init", "--vault", inner, "--project", "P", "--prefix", "PP", "--history"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.data.history, false);
  ok(["new", "--vault", inner, "--type", "interview", "--title", "R", "--body", "-"], { input: "x" });
  assert.ok(!fs.existsSync(path.join(inner, ".git")));
  assert.equal(spawnSync("git", ["-C", repo, "log"], { encoding: "utf8" }).status, 128, "no version was made in their repository");
});

const github = (repos = {}) => {
  const dir = folder();
  const file = path.join(dir, "gh.json");
  const set = (o) => fs.writeFileSync(file, JSON.stringify({ repos, ...JSON.parse(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "{}"), ...o }));
  set({});
  const env = { GH_PATH: process.execPath, FAKE_GH: file, NODE_OPTIONS: `--import=${pathToFileURL(path.join(HERE, "fake-gh.mjs"))}` };
  return { set, env, bare: (repo) => path.join(dir, `${repo.replace("/", "-")}.git`), calls: () => fs.readFileSync(`${file}.log`, "utf8") };
};

test("backup: a private repository is made, every version goes there, and a failure is told and made up for", () => {
  const hub = github();
  const o = { env: hub.env };
  const v = project("pt-BR", ["--backup", "ana/cofre"], o);
  const bare = hub.bare("ana/cofre");
  const both = () => [gitIn(v.vault, "rev-parse", "HEAD"), gitIn(bare, "rev-parse", "main")];
  const same = () => assert.equal(...both());
  assert.match(hub.calls(), /repo create ana\/cofre --private/);
  same();
  assert.equal(gitIn(bare, "log", "--format=%an <%ae>", "main"), "ana <123+ana@users.noreply.github.com>");
  const ask = (args, input) => ok(["new", ...v.base, "--type", "interview", ...args, "--body", "-"], { ...o, input });
  assert.equal(ask(["--title", "Rodada 1"], "Meta? Vender mais.\n").backup, undefined);
  same();
  ok(["new", ...v.base, "--type", "interview", "--title", "y", "--body", "-", "--dry-run"], { ...o, input: "x" });
  same();

  hub.set({ offline: true });
  assert.match(ask(["--title", "Rodada 2"], "Prazo? Março.\n").backup, /^Backup not sent: error connecting/);
  assert.notEqual(...both());
  assert.match(problems(v).all, /backup: 1 versions are only on this computer, the oldest of \d{4}/);
  assert.equal(run(["backup", "--vault", v.vault], o).code, 1);
  hub.set({ offline: false });
  // What the PO writes by hand goes too.
  const rel = "Projetos/Loja da Ana/20-Work/LJ-ESTADO.md";
  v.write(rel, `${v.read(rel)}\nAna escreveu aqui.\n`);
  assert.equal(ok(["backup", "--vault", v.vault], o).waiting, 0);
  same();
  assert.match(gitIn(bare, "show", `main:${rel}`), /Ana escreveu aqui/);
  assert.doesNotMatch(problems(v).all, /backup/);

  // A password never leaves: the version is not made, so there is nothing to send.
  v.write(rel, `${v.read(rel)}\nsenha: Abc12345\n`);
  assert.match(run(["backup", "--vault", v.vault], o).data.problem, /looks like it contains a password/);
  same();
});

test("backup never goes to a public or used repository, and stops when it turns public", () => {
  const hub = github({ "ana/site": "PUBLIC" });
  const o = { env: hub.env };
  const init = (vault, repo) => ok(["init", "--vault", vault, "--project", "Loja da Ana", "--prefix", "LJ", "--backup", repo], o);
  const v = project("pt-BR", ["--backup", "ana/site"], o);
  const no = init(v.vault, "ana/site");
  assert.deepEqual([no.history, no.backup], [true, null]);
  assert.match(no.notes.join("\n"), /No backup on GitHub: ana\/site is not private/);
  assert.equal(init(v.vault, "ana/cofre").backup, "ana/cofre", "a good name works later, on the same history");
  assert.match(init(path.join(folder(), "outro"), "ana/cofre").notes.join("\n"), /ana\/cofre already has something in it/);
  const before = gitIn(hub.bare("ana/cofre"), "rev-parse", "main");
  hub.set({ repos: { "ana/cofre": "PUBLIC" } });
  const r = ok(["new", ...v.base, "--type", "interview", "--title", "R", "--body", "-"], { ...o, input: "x" });
  assert.match(r.backup, /Backup stopped: ana\/cofre is not private any more/);
  assert.equal(gitIn(hub.bare("ana/cofre"), "rev-parse", "main"), before);
  refused(["init", "--vault", v.vault, "--project", "P", "--prefix", "PP", "--backup", "https://github.com/ana/cofre"], /owner\/name/, 2, o);
});

test("backup without the GitHub CLI or its sign-in: the history works, and the reason is told", () => {
  const hub = github();
  hub.set({ signedOut: true });
  const vault = path.join(folder(), "v");
  const init = (env) => spawnSync(process.execPath, [SCRIPT, "init", "--vault", vault, "--project", "P", "--prefix", "PP", "--backup", "ana/cofre"], { encoding: "utf8", env: { ...process.env, ...env } });
  assert.match(init(hub.env).stdout, /No backup on GitHub: GitHub CLI is not signed in: the PO runs gh auth login once/);
  assert.match(init({ GH_PATH: path.join(vault, "no-gh.exe") }).stdout, /No backup on GitHub: GitHub CLI \(gh\) is not installed/);
  assert.equal(gitIn(vault, "log", "--format=%an"), "bot-team");
  refused(["backup", "--vault", vault], /has no backup on GitHub/);
});

test("without Git the vault works the same and says that there is no history", () => {
  const vault = path.join(folder(), "v");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH"));
  const r = spawnSync(process.execPath, [SCRIPT, "init", "--vault", vault, "--project", "P", "--prefix", "PP", "--history"], { encoding: "utf8", env: { ...env, PATH: "" } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /No version history: Git is not installed/);
  assert.ok(fs.existsSync(path.join(vault, "Projects", "P", "PP-MAP.md")));
});

test("errors are clear and use the exit codes", () => {
  refused(["check", "--vault", path.join(os.tmpdir(), "does-not-exist-btp")], /vault not available/, 3);
  refused(["check", "--vault", folder()], /has no project yet/, 3);
  refused(["nada"], /unknown command/, 2);
  const v = project();
  refused(["new", ...v.base, "--type", "coisa", "--title", "x"], /cannot be created/, 2);
  refused(["new", ...v.base, "--type", "task", "--titulo", "x"], /unknown option --titulo/, 2);
  refused(["check", "--vault", v.vault, "--project", "ZZ"], /is not in this vault. Known: LJ/, 2);
  assert.match(execFileSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" }), /Exit codes/);
});
