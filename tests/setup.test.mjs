// Tests for scripts/openbot-setup.mjs and preflight.mjs: real openbot-cli, pretend OpenBot, temporary folders.
// Run: node --test setup.test.mjs

import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { startFake } from "./fake-openbot.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPTS = path.resolve(HERE, "../skills/bot-team-planner/scripts");
const { scheduleGap } = await import(`file://${path.join(SCRIPTS, "openbot-setup.mjs").replaceAll("\\", "/")}`);

// Never touches the real OpenBot: without a pretend one, the connection folder is an empty path.
const OFF = { OPENBOT_AUTOMATION_DIR: path.join(os.tmpdir(), "btp-no-openbot"), OPENBOT_FILES: path.join(os.tmpdir(), "btp-no-openbot") };
const node = (script, args, env = OFF) =>
  new Promise((resolve) => {
    execFile(process.execPath, [path.join(SCRIPTS, script), ...args], { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1e7 }, (error, out, err) =>
      resolve({ code: error ? error.code : 0, out, err }));
  });

// Temporary folders of this run, removed at the end.
const made = [];
const temp = (prefix) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(folder);
  return folder;
};
after(() => made.forEach((folder) => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 })));

// One vault is made with the real script; each test gets a copy, so nothing blocks the pretend server.
const TEMPLATE = temp("btp template ");
{
  const v = (...args) => {
    const r = spawnSync(process.execPath, [path.join(SCRIPTS, "vault.mjs"), ...args, "--vault", path.join(TEMPLATE, "v")], { encoding: "utf8", input: "" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  };
  v("init", "--project", "Loja da Ana", "--prefix", "LJ", "--lang", "pt-BR", "--po", "Ana");
  const rules = path.join(TEMPLATE, "rules.md");
  fs.writeFileSync(rules, "# LJ Builder\n\nVocê trabalha só na Loja da Ana. Ação só com o sim da Ana.\n");
  v("new", "--project", "LJ", "--type", "instruction", "--title", "Builder", "--approved-by", "Ana", "--approval-ref", "chat", "--body", rules);
}

async function makePlan(change = () => {}) {
  const root = temp("btp setup é ");
  const vault = path.join(root, "Cofre da Ana");
  fs.cpSync(path.join(TEMPLATE, "v"), vault, { recursive: true });
  const plan = {
    project: { name: "Loja da Ana", prefix: "LJ", language: "pt-BR", timezone: "America/Sao_Paulo", vault, map: "Projetos/Loja da Ana/LJ-MAPA.md" },
    approval: { by: "Ana", on: "2026-12-26", ref: "LJ-C04" },
    configurator: { name: "Configurator", provider: "claude", model: "cheap-1", effort: "low" },
    access: "full",
    bots: [
      {
        key: "builder", name: "LJ Builder", role: "owner", title: "Builds and keeps the shop", description: "Owns the shop of Loja da Ana.",
        owns: "A shop where customers order", why: "LJ-C01", removeWhen: "30 days without a batch",
        provider: "claude", model: "strong-1", effort: "medium", backups: [{ provider: "codex", model: "other-1", effort: "medium", cost: "lower" }],
        instructions: "Projetos/Loja da Ana/10-Canon/Instrucoes/LJ-I01-builder.md", skills: [], routines: [],
      },
    ],
    refusedRoles: [{ role: "Validator", reason: "Ana checks each delivery" }],
  };
  change(plan, root);
  const file = path.join(root, "plan.json");
  fs.writeFileSync(file, JSON.stringify(plan, null, 2));
  return { root, vault, plan, file, save: () => fs.writeFileSync(file, JSON.stringify(plan, null, 2)), read: (name) => JSON.parse(fs.readFileSync(path.join(root, name), "utf8")) };
}
const pmo = {
  key: "pmo", name: "LJ PMO", role: "pmo", title: "One-page report", description: "Writes the report of Loja da Ana.", owns: "The report", why: "LJ-C04",
  removeWhen: "Ana stops reading it", provider: "claude", model: "cheap-1", effort: "low", backups: [],
  instructions: "Projetos/Loja da Ana/10-Canon/Instrucoes/LJ-I01-builder.md", skills: ["pmo-report"],
  routines: [{ name: "Report", instruction: "Follow the skill pmo-report.", schedule: { kind: "weekdays", time: "08:30" }, approvalRef: "LJ-C04", checkScript: "vault-changed" }],
};
const setup = (command, plan, env, ...extra) => node("openbot-setup.mjs", [command, plan.file, ...extra], env);

describe("openbot-setup", { concurrency: 6 }, () => {
  test("check: a good plan passes, and each mistake is named", async () => {
    const good = await makePlan();
    const r = await setup("check", good);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /0 errors, 0 warnings/);
    const cases = [
      [(p) => { p.approval = {}; }, /approval needs by, on/],
      [(p) => { p.project.timezone = "Brasilia"; }, /timezone/],
      [(p) => { p.project.map = "nada.md"; }, /map was not found/],
      [(p) => { p.bots[0].name = "Builder"; }, /must start with "LJ "/],
      [(p) => { p.bots[0].title = "x".repeat(121); }, /title is longer than 120/],
      [(p) => { delete p.bots[0].why; }, /why is missing/],
      [(p) => { p.bots[0].effort = "high"; }, /needs effortReason/],
      [(p) => { p.bots[0].effort = "alto"; }, /effort must be one of/],
      [(p) => { p.bots[0].model = "<id from list_models>"; }, /placeholder/],
      [(p) => { p.bots[0].backups[0].cost = "higher"; }, /cost must be "lower" or "equal"/],
      [(p) => { p.bots[0].backups = Array(9).fill(p.bots[0].backups[0]); }, /accepts 8 backup/],
      [(p) => { p.bots[0].instructions = "nada.md"; }, /instructions not found/],
      [(p) => { p.bots[0].skills = ["nada"]; }, /skill nada not found/],
      [(p) => { p.bots.push({ ...p.bots[0] }); }, /key builder is used twice/],
      [(p) => { p.bots[0].role = "configurator"; }, /serves all projects/],
      [(p) => { p.bots[0].title = "Watchdog of the bots"; }, /warn.*watches other bots/],
      [(p) => { p.refusedRoles = []; }, /warn.*refusedRoles is empty/],
      [(p) => { p.bots[0].description = "{{texto}}"; }, /template text/],
      [(p) => { p.bots[0].owns = `usa a chave sk-${"a1B2".repeat(6)}`; }, /looks like a API key/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], checkScript: undefined, schedule: { kind: "interval", amount: 5, unit: "minutes", anchorAt: "2026-12-26T00:00:00Z" } }]; }, /wakes a model every 5 minutes/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], schedule: { kind: "interval", amount: 1, unit: "minutes", anchorAt: "2026-12-26T00:00:00Z" } }]; }, /every 3 minutes/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], approvalRef: undefined }]; }, /approvalRef is missing/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], active: true }]; }, /starts paused/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], schedule: { kind: "daily", time: "8h" } }]; }, /needs time/],
      [(p) => { p.workflows = [{ title: "x", spec: "y" }]; }, /approvalRef is missing/],
      [(p) => { delete p.bots[0].model; }, /The IDs come from openbot-setup\.mjs look/],
      [(p) => { p.bots[0].budget = "US$ 20"; }, /warn.*budget is not a field of plan\.json/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], condition: "x" }]; }, /warn.*routine Report: condition is not a field/],
      [(p) => { p.bots[0].routines = [{ ...pmo.routines[0], effort: "low" }]; }, /effort needs a model beside it/],
      [(p) => { p.bots = ["a", "b", "c", "d", "e"].map((k) => ({ ...p.bots[0], key: k, name: `LJ ${k}` })); }, /warn.*5 bots\. Each one needs its own proof/],
    ];
    const plans = await Promise.all(cases.map(([change]) => makePlan(change)));
    for (let i = 0; i < cases.length; i += 8)
      await Promise.all(cases.slice(i, i + 8).map(async ([, pattern], k) => {
        const res = await setup("check", plans[i + k]);
        assert.match(res.out, pattern);
        assert.equal(res.code, String(pattern).includes("warn") ? 0 : 1, res.out);
      }));
  });

  test("schedules: shortest gap between runs", () => {
    const cron = (expression) => scheduleGap({ kind: "custom", expression });
    assert.equal(cron("*/5 * * * *"), 5);
    assert.equal(cron("0,50 * * * *"), 10);
    assert.equal(cron("0 9 * * 1-5"), 1440);
    assert.equal(cron("15 9-17/2 * * *"), 120);
    assert.equal(cron("0 0,23 * * *"), 60);
    assert.match(cron("todo dia"), /five fields/);
    assert.match(cron("61 * * * *"), /five fields/);
    assert.equal(scheduleGap({ kind: "hourly", minute: 5 }), 60);
    assert.equal(scheduleGap({ kind: "once", date: "2027-01-01", time: "08:00" }), Infinity);
    assert.equal(scheduleGap({ kind: "advanced", months: [1], days: { kind: "every-day" }, time: { kind: "every", amount: 2, unit: "hours" } }), 120);
    assert.match(scheduleGap({ kind: "sempre" }), /unknown kind/);
    assert.match(scheduleGap(undefined), /unknown kind/);
  });

  test("send without --yes changes nothing and says what it would do", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => { p.bots[0].computerUse = true; });
    const r = await setup("send", plan, fake.env);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /Dry run: nothing was changed[\s\S]*creates LJ Builder[\s\S]*Only the PO can click: LJ Builder: settings › Permissions › Computer Use[\s\S]*Configurator is reachable/);
    assert.ok(fake.log.every((l) => l.method === "GET"));
    assert.ok(!fs.existsSync(path.join(plan.root, "plan.ids.json")));
    await fake.stop();
  });

  test("send --yes: creates, writes files, configures, reads back, and everything equals the plan", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => { p.bots.push(structuredClone(pmo)); });
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /Everything equals the plan/);
    const ids = plan.read("plan.ids.json");
    const builder = fake.agents.get(ids.builder.id);
    assert.equal(builder.model, "strong-1");
    assert.deepEqual(builder.backupModels, { automatic: true, order: [{ provider: "codex", model: "other-1", reasoningEffort: "medium" }] });
    assert.equal(builder.computerUse, false);
    const home = path.join(fake.files, "Agents", ids.pmo.id);
    assert.match(fs.readFileSync(path.join(home, "AGENTS.md"), "utf8"), /^# LJ Builder\n\nVocê trabalha[\s\S]*<!-- LJ-I01 rev 1: approved text/);
    for (const f of [".agents", ".claude"]) assert.match(fs.readFileSync(path.join(home, f, "skills/pmo-report/SKILL.md"), "utf8"), /name: pmo-report/);
    assert.equal(fake.agents.get(ids.pmo.id).routines[0].active, false);
    assert.equal(fake.agents.get(ids.pmo.id).routines[0].checkScript, process.platform === "win32" ? "vault-changed.cmd" : "vault-changed.sh");
    assert.equal(JSON.parse(fs.readFileSync(path.join(plan.vault, ".bot-team/config.json"), "utf8")).configurator.id, fake.boss.id);
    assert.equal(fake.count("POST", "/context/clear"), 1);
    // The token never appears in what the PO or a model sees.
    assert.ok(!(r.out + r.err + JSON.stringify(ids)).includes("test-token"));

    // Again: nothing is created or sent twice.
    const again = await setup("send", plan, fake.env, "--yes");
    assert.equal(again.code, 0, again.out + again.err);
    assert.match(again.out, /already carried out/);
    assert.equal(fake.count("POST", "/agents"), 2);
    assert.equal(fake.count("POST", "/messages"), 1);

    // The PO approves the routine after the pilot, and the rules of the builder change.
    plan.plan.bots[1].routines[0].active = true;
    plan.save();
    const note = path.join(plan.vault, "Projetos/Loja da Ana/10-Canon/Instrucoes/LJ-I01-builder.md");
    fs.writeFileSync(note, fs.readFileSync(note, "utf8").replace("só na Loja da Ana", "só na Loja da Ana, em lotes"));
    const order = await setup("order", plan, fake.env);
    assert.match(order.out, /The rules of LJ Builder changed\. Call start_new_chat/);
    const later = await setup("send", plan, fake.env, "--yes");
    assert.equal(later.code, 0, later.out + later.err);
    assert.match(fs.readFileSync(path.join(fake.files, "Agents", ids.builder.id, "AGENTS.md"), "utf8"), /em lotes/);
    assert.equal(fake.agents.get(ids.pmo.id).routines.length, 1);
    assert.equal(fake.agents.get(ids.pmo.id).routines[0].active, true);
    assert.equal(fake.agents.size, 3);
    assert.ok(!/rules of/.test((await setup("order", plan, fake.env)).out), "the new rules are sent only once");
    await fake.stop();
  });

  test("verify reports a model that did not persist, narrower access and refused steps", async () => {
    const fake = await startFake(temp("btp fake "), {
      mood: { modelDoesNotPersist: true, access: "workspace", notDone: [{ what: "backups", message: "codex is not signed in" }] },
    });
    const plan = await makePlan();
    const first = await setup("send", plan, fake.env, "--yes");
    assert.equal(first.code, 1);
    // The creation set the right model; now the plan changes and the change does not stick.
    plan.plan.bots[0].model = "strong-2";
    plan.save();
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 1);
    assert.match(r.out, /DIFFERENT model: wanted strong-2, found strong-1/);
    assert.match(r.out, /DIFFERENT access: wanted full, found workspace/);
    assert.match(r.out, /only be widened by the PO/);
    assert.match(r.out, /NOT DONE {2}backups: codex is not signed in/);
    assert.match(r.out, /do not call this done/);
    await fake.stop();
  });

  test("a new approval date alone restarts nobody; a routine model is a click for the PO", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => { p.bots.push(structuredClone(pmo)); });
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    plan.plan.approval = { by: "Ana", on: "2027-01-15", ref: "chat, 2027-01-15" };
    plan.plan.bots[1].routines[0].model = "tiny-1";
    plan.plan.bots[1].routines[0].effort = "minimal";
    plan.save();
    const order = await setup("order", plan, fake.env);
    assert.match(order.out, /approved by Ana on 2027-01-15/);
    assert.ok(!/start_new_chat/.test(order.out), order.out);
    assert.ok(!/tiny-1/.test(order.out), "no tool can set it, so the order does not ask for it");
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /Only the PO can click: LJ PMO, routine Report: open the routine › Model, choose tiny-1 minimal/);
    await fake.stop();
  });

  test("a small later change goes directly, without a model, when scripts reach the bot", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => {
      p.bots.push(structuredClone(pmo));
      p.bots[0].routines = [{ name: "Weekly look", instruction: "Look at the shop and write to ana@example.com.", schedule: { kind: "weekly", weekday: 1, time: "09:00" }, approvalRef: "LJ-C04" }];
    });
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    const ids = plan.read("plan.ids.json");
    const [builder, report] = [fake.agents.get(ids.builder.id), fake.agents.get(ids.pmo.id)];

    // Not in reach: the configurator does it, as before.
    plan.plan.bots[0].effort = "low";
    plan.save();
    assert.match((await setup("send", plan, fake.env)).out, /sends Configurator one order/);
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    assert.equal(fake.count("POST", "/messages"), 2);

    // The PO switched Local scripts on for both bots, and the pilot was accepted.
    builder.localScripts = report.localScripts = true;
    plan.plan.approval = { by: "Ana", on: "2027-01-15", ref: "pilot accepted" };
    Object.assign(plan.plan.bots[0], { title: "Keeps the shop — ação", model: "strong-2", effort: "medium" });
    Object.assign(plan.plan.bots[0].routines[0], { active: true, instruction: "Look at the shop.\nSay it in 3 lines, à Ana.", schedule: { kind: "weekly", weekday: 2, time: "10:00" } });
    plan.plan.bots[1].routines[0].active = true;
    plan.save();
    const changes = fake.log.length;
    const dry = await setup("send", plan, fake.env);
    assert.match(dry.out, /changes directly, without a model: LJ Builder: name, title and description; claude strong-2, medium; routine Weekly look \(on\)/);
    assert.match(dry.out, /changes directly, without a model: LJ PMO: routine Report \(on\)/);
    assert.ok(!/one order/.test(dry.out), dry.out);
    assert.ok(fake.log.slice(changes).every((l) => l.method === "GET"));
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /Changed directly, without a model: LJ Builder[\s\S]*Everything equals the plan/);
    assert.equal(fake.count("POST", "/messages"), 2, "no turn of any model");
    assert.deepEqual([builder.title, builder.model, builder.reasoningEffort], ["Keeps the shop — ação", "strong-2", "medium"]);
    const { id, ...weekly } = builder.routines[0];
    assert.deepEqual(weekly, { name: "Weekly look", instruction: "Look at the shop.\nSay it in 3 lines, à Ana.", schedule: { kind: "weekly", weekday: 2, time: "10:00" }, active: true, timezone: "America/Sao_Paulo", limitPolicy: "skip", missedPolicy: "skip" });
    assert.equal(report.routines[0].active, true);
    assert.match(report.routines[0].checkScript, /^vault-changed/);
    assert.ok(!/rules of/.test((await setup("order", plan, fake.env)).out), "a routine switched on does not restart its bot");

    // Again: nothing to do, not even for the configurator. A masked address in a text is no reason to stop.
    assert.match((await setup("send", plan, fake.env, "--yes")).out, /already carried out/);
    plan.plan.bots[0].routines[0].instruction = "Write to ana@example.com.";
    plan.save();
    const mail = await setup("send", plan, fake.env, "--yes");
    assert.equal(mail.code, 0, mail.out + mail.err);
    assert.equal(builder.routines[0].instruction, "Write to ana@example.com.");
    fake.mood.old = true; // 0.96.5 masks without naming the field
    plan.plan.bots[0].routines[0].instruction = "Write to bia@example.com.";
    plan.save();
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    assert.equal(fake.count("POST", "/messages"), 2);
    await fake.stop();
  });

  test("what the command line cannot do goes to the configurator, and a refusal is not worked around", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => {
      p.bots[0].routines = [{ name: "Weekly look", instruction: "Look.", schedule: { kind: "weekly", weekday: 1, time: "09:00" }, approvalRef: "LJ-C04" }];
    });
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    const builder = fake.agents.get(plan.read("plan.ids.json").builder.id);
    builder.localScripts = true;
    let orders = 1;
    const change = async (what, edit) => {
      edit(plan.plan.bots[0]);
      plan.save();
      const r = await setup("send", plan, fake.env, "--yes");
      assert.equal(r.code, 0, what + r.out + r.err);
      assert.equal(fake.count("POST", "/messages"), (orders += 1), what);
    };
    await change("a new routine", (b) => b.routines.push({ ...b.routines[0], name: "Second look" }));
    await change("another limit policy", (b) => { b.routines[0].limitPolicy = "wait"; });
    await change("another backup", (b) => { b.backups[0].model = "other-2"; });
    await change("back to an earlier plan is a new order", (b) => { b.backups[0].model = "other-1"; });
    assert.equal(builder.backupModels.order[0].model, "other-1");
    // Somebody changed the policy by hand: the live routine decides, not the last order.
    builder.routines[0].missedPolicy = "run-once";
    await change("a policy changed by hand", (b) => { b.routines[0].active = true; });

    fake.mood.refuseSettings = "The agent is working. Try again when it is idle.";
    plan.plan.bots[0].model = "strong-3";
    plan.save();
    const no = await setup("send", plan, fake.env, "--yes");
    assert.equal(no.code, 1);
    assert.match(no.out, /OpenBot refused\. LJ Builder, model: The agent is working[\s\S]*Nothing else was tried/);
    assert.equal(fake.count("POST", "/messages"), orders);
    fake.mood.refuseSettings = null;
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    assert.equal(builder.model, "strong-3");
    assert.equal(fake.count("POST", "/messages"), orders);

    // The model answered yes and kept the old value: that is a difference, not a success.
    fake.mood.modelDoesNotPersist = true;
    plan.plan.bots[0].model = "strong-4";
    plan.save();
    const kept = await setup("send", plan, fake.env, "--yes");
    assert.equal(kept.code, 1);
    assert.match(kept.out, /DIFFERENT model: wanted strong-4, found strong-3/);

    // Without the configurator, a direct change still works.
    fake.mood.modelDoesNotPersist = false;
    fake.boss.localScripts = false;
    plan.plan.bots[0].model = "strong-5";
    plan.save();
    assert.match((await setup("send", plan, fake.env)).out, /this change does not need it/);
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    plan.plan.bots[0].backups = [];
    plan.save();
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 5);
    await fake.stop();
  });

  test("workflows are read back, and their trigger comes only after the pilot", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan((p) => { p.workflows = [{ title: "New issue", spec: "When an issue gets the label bot, LJ Builder fixes it.", approvalRef: "LJ-C04" }]; });
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /Workflows\n {2}OK {8}New issue: built, without a trigger/);
    plan.plan.workflows[0].active = true;
    plan.save();
    const wrong = await setup("verify", plan, fake.env);
    assert.equal(wrong.code, 1);
    assert.match(wrong.out, /DIFFERENT New issue: wanted starts by itself, found built, without a trigger/);
    const later = await setup("send", plan, fake.env, "--yes");
    assert.equal(later.code, 0, later.out + later.err);
    assert.match(later.out, /New issue: starts with issue labeled/);
    await fake.stop();
  });

  test("verify: a bot outside its section, or one that wrote almost nothing, is a difference", async () => {
    const fake = await startFake(temp("btp fake "), { mood: { noSection: true, shortSetup: true } });
    const plan = await makePlan();
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 1);
    assert.match(r.out, /MISSING {3}section: wanted Loja da Ana, found nothing/);
    assert.match(r.out, /DIFFERENT SETUP\.md: .*found only 4 words/);
    assert.match(r.out, /Ask it again before the pilot/);
    await fake.stop();
  });

  test("no configurator: one text to paste and one switch, exit 5", async () => {
    const fake = await startFake(temp("btp fake "), { configurator: false });
    const plan = await makePlan();
    for (const env of [fake.env, OFF]) {
      const r = await setup("send", plan, env, "--yes");
      assert.equal(r.code, 5, r.out + r.err);
      assert.match(r.out, /turn on Local scripts/);
      assert.match(r.out, /"name":"Configurator","title":"Creates and adjusts bots exactly as approved"[^\n]*"model":"cheap-1","reasoningEffort":"low"/);
      assert.match(r.out, /-----BEGIN AGENTS\.md-----\n# Configurator/);
      // Nobody has chosen a model yet: the text says how to choose one, and holds no placeholder.
      const look = await node("openbot-setup.mjs", ["look"], env);
      assert.match(look.out, /First call list_models\.[^\n]*cheapest model/);
      assert.match(look.out, /exactly these other values:\n\{"name":"Configurator"[^\n]*"reasoningEffort":"low"\}/);
    }
    assert.ok(!fs.existsSync(path.join(plan.root, "plan.ids.json")));
    await fake.stop();
  });

  test("a card for the PO: exit 3, and the same command collects the result later", async () => {
    const fake = await startFake(temp("btp fake "), { mood: { needsPerson: true } });
    const plan = await makePlan();
    const r = await setup("send", plan, fake.env, "--yes", "--timeout", "20s");
    assert.equal(r.code, 3, r.out + r.err);
    assert.match(r.out, /waits for the PO: open its chat/);
    assert.equal(plan.read("plan.ids.json").$order.state, "open");
    await fake.stop();
  });

  test("time ran out: exit 4, and repeating collects the same order", async () => {
    const fake = await startFake(temp("btp fake "), { mood: { delay: 5000 } });
    const plan = await makePlan();
    const r = await setup("send", plan, fake.env, "--yes", "--timeout", "1s");
    assert.equal(r.code, 4, r.out + r.err);
    assert.match(r.out, /still working/);
    const next = await setup("send", plan, fake.env, "--yes", "--timeout", "30s");
    assert.equal(next.code, 0, next.out + next.err);
    const keys = fake.log.filter((l) => l.url.endsWith("/messages")).map((l) => l.body.clientMessageId);
    assert.equal(new Set(keys).size, 1);
    assert.equal(fake.agents.size, 2);
    assert.equal(fake.count("POST", "/context/clear"), 1, "a running order must not lose its chat");
    await fake.stop();
  });

  test("a failed order can be sent again; an answer that is not JSON is shown", async () => {
    const fake = await startFake(temp("btp fake "), { mood: { orderFails: true, busy: true } });
    const plan = await makePlan();
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 1);
    assert.match(r.out, /ended as failed: Usage limit reached/);
    fake.mood.orderFails = false;
    fake.mood.chatty = true;
    const chatty = await setup("send", plan, fake.env, "--yes");
    assert.equal(chatty.code, 1);
    assert.match(chatty.out, /did not answer with the JSON. It said: All done, looks great!/);
    fake.mood.chatty = false;
    const last = await setup("send", plan, fake.env, "--yes");
    assert.equal(last.code, 0, last.out + last.err);
    assert.equal(fake.agents.size, 2);
    await fake.stop();
  });

  test("OpenBot continued the task: the read-back is taken from an earlier answer", async () => {
    const plan = await makePlan();
    const fake = await startFake(plan.root, { mood: { continued: true } });
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 0, r.out + r.err);
    assert.equal(plan.read("plan.readback.json").bots[0].name, "LJ Builder");
    const look = await node("openbot-setup.mjs", ["look"], fake.env);
    assert.match(look.out, /claude-opus-5-6/, look.out + look.err);
    fake.mood.chatty = true;
    assert.match((await setup("send", plan, fake.env, "--yes", "--again")).out, /It said: Starting\.[\s\S]*All done, looks great!/);
    await fake.stop();
  });

  test("a refused creation stops with the exact message and leaves nothing half recorded", async () => {
    const fake = await startFake(temp("btp fake "), { mood: { refuseCreate: true } });
    const plan = await makePlan();
    const r = await setup("send", plan, fake.env, "--yes");
    assert.equal(r.code, 1);
    assert.match(r.out, /LJ Builder was not created: The model is not available: sign in/);
    assert.equal(fake.count("POST", "/messages"), 0);
    // The ID file was lost after a creation: the same bot comes back, not a second one.
    fake.mood.refuseCreate = false;
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    fs.rmSync(path.join(plan.root, "plan.ids.json"));
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    assert.equal(fake.agents.size, 2);
    await fake.stop();
  });

  test("files keeps an AGENTS.md that somebody else wrote; IDs may be plain text", async () => {
    const plan = await makePlan();
    const files = path.join(plan.root, "OpenBot");
    const home = path.join(files, "Agents", "agent-1");
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(home, "AGENTS.md"), "regras antigas da Ana\n");
    fs.writeFileSync(path.join(plan.root, "plan.ids.json"), JSON.stringify({ builder: "agent-1" }));
    const env = { ...OFF, OPENBOT_FILES: files };
    const r = await setup("files", plan, env);
    assert.equal(r.code, 0, r.out + r.err);
    const kept = fs.readdirSync(home).find((f) => f.startsWith("AGENTS.before-"));
    assert.equal(fs.readFileSync(path.join(home, kept), "utf8"), "regras antigas da Ana\n");
    assert.match((await setup("files", plan, env)).out, /up to date/);
    assert.equal(fs.readdirSync(home).filter((f) => f.startsWith("AGENTS")).length, 2);
    // An ID that tries to leave the folder is not followed.
    fs.writeFileSync(path.join(plan.root, "plan.ids.json"), JSON.stringify({ builder: "../../x" }));
    assert.equal((await setup("files", plan, env)).code, 1);
  });

  test("order inside OpenBot creates the bots and holds no check-script routine for the configurator", async () => {
    const plan = await makePlan((p) => {
      p.bots.push(structuredClone(pmo));
      p.workflows = [{ title: "New issue", spec: "When an issue gets the label bot, LJ Builder fixes it.", approvalRef: "LJ-C04" }];
      p.coAuthorLine = "off";
    });
    const { out, code } = await setup("order", plan);
    assert.equal(code, 0);
    assert.match(out, /^CONFIGURATION ORDER \| Loja da Ana \(LJ\) \| approved by Ana on 2026-12-26, LJ-C04/);
    assert.match(out, /Create these bots with create_agent/);
    assert.match(out, /"agentId":"<id of builder>"/);
    assert.match(out, /without any trigger/);
    assert.match(out, /set_commit_co_author with \{"enabled": false\}/);
    assert.match(out, /answer "vault not available"/);
    assert.match(out, /Write to Ana and in the vault in Brazilian Portuguese/);
    assert.ok(!/Routines: for each line/.test(out));
    assert.match(out, /BEGIN scripts\/vault-changed/);
  });

  test("the ready check script runs for real, also in a folder with accents and spaces", async () => {
    const plan = await makePlan((p) => { p.bots.push(structuredClone(pmo)); });
    const files = path.join(plan.root, "OpenBot");
    for (const id of ["agent-1", "agent-2"]) fs.mkdirSync(path.join(files, "Agents", id), { recursive: true });
    fs.writeFileSync(path.join(plan.root, "plan.ids.json"), JSON.stringify({ builder: "agent-1", pmo: "agent-2" }));
    assert.equal((await setup("files", plan, { ...OFF, OPENBOT_FILES: files })).code, 0);
    const folder = path.join(files, "Agents", "agent-2", "scripts");
    const [name] = fs.readdirSync(folder);
    const run = () => {
      const file = path.join(folder, name);
      const r = process.platform === "win32" ? spawnSync("cmd.exe", ["/d", "/s", "/c", `""${file}""`], { encoding: "utf8", windowsVerbatimArguments: true }) : spawnSync(file, { encoding: "utf8" });
      return { status: r.status, last: r.stdout.trim().split(/\r?\n/).pop(), all: r.stdout + r.stderr };
    };
    let r = run();
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(JSON.parse(r.last), { wakeAgent: false });
    assert.equal(spawnSync(process.execPath, [path.join(SCRIPTS, "vault.mjs"), "set", "--vault", plan.vault, "--project", "LJ", "--id", "state", "--status", "running", "--approved-by", "Ana", "--approval-ref", "chat"]).status, 0);
    r = run();
    assert.deepEqual(JSON.parse(r.last), { wakeAgent: true });
    fs.renameSync(plan.vault, `${plan.vault} 2`);
    assert.notEqual(run().status, 0, "a missing vault must wake the bot, not look like silence");
  });

  test("preflight only reads, and finds the configurator through the vault", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan();
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    const before = fake.log.length;
    const r = await node("preflight.mjs", ["--json", "--vault", plan.vault], fake.env);
    const data = JSON.parse(r.out);
    assert.equal(data.openbot.configurator.name, "Configurator");
    assert.equal(data.openbot.botFolders, 2);
    assert.deepEqual(data.vaults.find((x) => x.folder === plan.vault).projects, ["LJ Loja da Ana"]);
    assert.ok(fake.log.slice(before).every((l) => l.method === "GET"));
    assert.ok(!r.out.includes("test-token"));
    fake.mood.status = { status: "queued", queuedMessages: 2 };
    assert.match((await node("preflight.mjs", [], fake.env)).out, /Configurator \([^)]*, queued, 2 waiting\)[\s\S]*Do not update or restart OpenBot now/);
    fake.mood.status = { status: "working", turnStartedAt: "2026-12-27T12:00:00.000Z" };
    assert.match((await node("preflight.mjs", [], fake.env)).out, /working since 2026-12-27T12:00:00.000Z/);
    await fake.stop();
  });

  test("look: models, quota and bots from the configurator, without a plan", async () => {
    const fake = await startFake(temp("btp fake "));
    const r = await node("openbot-setup.mjs", ["look"], fake.env);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /claude \(default\) \| week: 62% left, resets 2026-12-30/);
    assert.match(r.out, /claude-haiku-5-5 \(Haiku 5\.5\): low, medium/);
    assert.match(r.out, /codex \(default\) \| week: not known/);
    const data = JSON.parse((await node("openbot-setup.mjs", ["look", "--json", "--configurator", "configurator"], fake.env)).out);
    assert.equal(data.providers[0].models[0].id, "claude-opus-5-6");
    assert.equal(data.configurator.id, fake.boss.id);
    assert.equal(fake.agents.size, 1);
    const none = await node("openbot-setup.mjs", ["look"]);
    assert.equal(none.code, 5);
    assert.match(none.out, /do not guess them/);
    assert.match(none.out, /turn on Local scripts[\s\S]*"name":"Configurator"[\s\S]*BEGIN AGENTS\.md/, "ready to paste before any plan exists");
    assert.match((await node("openbot-setup.mjs", ["look", "--configurator", "Outro"], fake.env)).out, /Scripts reach: Configurator\. Name one/);
    fake.mood.chatty = true;
    assert.equal((await node("openbot-setup.mjs", ["look"], fake.env)).code, 1);
    await fake.stop();
  });

  test("the configurator gets its rules only when it has none", async () => {
    const fake = await startFake(temp("btp fake "));
    const plan = await makePlan();
    const file = path.join(fake.files, "Agents", fake.boss.id, "AGENTS.md");
    assert.match((await setup("send", plan, fake.env)).out, /- gives Configurator the standard rules/);
    assert.ok(!fs.existsSync(file));
    assert.equal((await setup("send", plan, fake.env, "--yes")).code, 0);
    assert.match(fs.readFileSync(file, "utf8"), /^# Configurator\n[\s\S]*Never write keys/);
    assert.ok(!/standard rules/.test((await setup("send", plan, fake.env)).out));
    fs.writeFileSync(file, "minhas regras\n");
    assert.match((await setup("send", plan, fake.env, "--yes")).out, /has its own AGENTS\.md, which was left alone/);
    assert.equal(fs.readFileSync(file, "utf8"), "minhas regras\n");
    await fake.stop();
  });

  test("wrong use: clear message and exit 2", async () => {
    const plan = await makePlan();
    for (const [args, pattern] of [
      [["send", path.join(plan.root, "nada.json")], /there is no file/],
      [["apagar", plan.file], /unknown command/],
      [["send", plan.file, "--sim"], /needs a value|unknown option/],
      [["send", plan.file, "--timeout", "logo"], /--timeout looks like/],
    ]) {
      const r = await node("openbot-setup.mjs", args);
      assert.equal(r.code, 2, r.out + r.err);
      assert.match(r.err, pattern);
    }
  });
});
