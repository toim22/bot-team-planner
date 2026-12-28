// A pretend OpenBot: the HTTP routes that openbot-cli uses, with bots in memory and workspaces in a temporary folder.
// The real openbot-cli talks to it through OPENBOT_AUTOMATION_DIR, so nothing reaches the real OpenBot.

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

export async function startFake(root, { configurator = true, mood = {}, onChange = () => {} } = {}) {
  const files = path.join(root, "OpenBot");
  const automation = path.join(root, "automation");
  fs.mkdirSync(path.join(files, "Agents"), { recursive: true });
  fs.mkdirSync(automation, { recursive: true });
  const agents = new Map();
  const deliveries = new Map();
  const receipts = new Map();
  const operations = new Map();
  const log = [];

  const add = (values) => {
    const agent = {
      id: `agent-${randomUUID()}`, title: "", description: "", provider: "claude", model: "cheap", reasoningEffort: "low",
      providerAccountId: null, localScripts: false, access: mood.access ?? "full", computerUse: true, backupModels: null,
      routines: [], section: null, ...values,
    };
    agents.set(agent.id, agent);
    if (!mood.noFolder) fs.mkdirSync(path.join(files, "Agents", agent.id), { recursive: true });
    return agent;
  };
  const boss = configurator ? add({ name: configurator === true ? "Configurator" : configurator, localScripts: true }) : null;

  // What a real bot does in its first turn: writes SETUP.md, and its own routine with a check script.
  const obey = (agent, text) => {
    const home = path.join(files, "Agents", agent.id);
    if (!fs.existsSync(home) || mood.silentBots) return;
    const own = "I own the result that my rules name, for this project only. Without the PO's yes I do not publish, spend or change the scope. The state note of the project tells me where the work stands. I wait for the first batch.";
    fs.writeFileSync(path.join(home, "SETUP.md"), `I am ${agent.name}.${mood.shortSetup ? "" : ` ${own}`}\n`);
    for (const line of text.split("\n").filter((l) => l.startsWith("{") && l.includes('"checkScript"'))) {
      const r = JSON.parse(line);
      agent.routines = [...agent.routines.filter((x) => x.name !== r.name), { id: randomUUID(), ...r }];
    }
  };

  // What the configurator does with an order: the JSON lines are tool calls.
  const carryOut = (text) => {
    if (text.startsWith("READ ONLY"))
      return JSON.stringify({
        providers: [
          { provider: "claude", account: "default", models: [
            { id: "claude-opus-5-6", name: "Opus 5.6", efforts: ["low", "medium", "high", "max"] },
            { id: "claude-sonnet-5-6", name: "Sonnet 5.6", efforts: ["low", "medium", "high"] },
            { id: "claude-haiku-5-5", name: "Haiku 5.5", efforts: ["low", "medium"] }], left: [{ window: "week", percent: 62, resets: "2026-12-30" }] },
          { provider: "codex", account: "default", models: [
            { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", efforts: ["low", "medium", "high"] },
            { id: "gpt-6.2-sol-mini", name: "GPT-6.2 Sol mini", efforts: ["low", "medium"] }], left: [{ window: "week", percent: null, resets: null }] }],
        bots: [...agents.values()].map((a) => ({ id: a.id, name: a.name, title: a.title, state: "ready" })), sections: [], notRead: [],
      });
    const touched = new Set();
    for (const line of text.split("\n").filter((l) => l.startsWith("{"))) {
      let call;
      try {
        call = JSON.parse(line);
      } catch {
        continue;
      }
      const agent = agents.get(call.agentId);
      if (!agent) continue;
      touched.add(agent);
      if ("reasoningEffort" in call) {
        const { agentId, ...values } = call;
        if (mood.modelDoesNotPersist) delete values.model;
        Object.assign(agent, values);
      } else if (call.schedule) {
        const { agentId, ...r } = call;
        agent.routines = [...agent.routines.filter((x) => x.name !== r.name), { id: randomUUID(), ...r }];
      }
    }
    for (const m of text.matchAll(/-----BEGIN message for ([\w-]+)-----\n([\s\S]*?)\n-----END message for \1-----/g)) {
      const name = /^Setup of (.+?) for project/.exec(m[2])?.[1];
      const agent = [...agents.values()].find((a) => a.name === name);
      if (agent) obey(agent, m[2]);
    }
    const section = /no section named "([^"]+)"/.exec(text)?.[1];
    if (section && !mood.noSection) for (const agent of touched) agent.section = section;
    const flows = [...text.matchAll(/^\d+\. Workflow "([^"]+)": build it with edit_workflow, (with the trigger|without any trigger)/gm)].map((m) => ({
      title: m[1], trigger: m[2] === "with the trigger" ? "issue labeled" : "none",
    }));
    if (!touched.size)
      return "[simulated bot] Message received. This simulation only carries out creations made with the command line and tool calls written as JSON lines.";
    const bots = [...touched].map((a) => ({
      id: a.id, name: a.name, title: a.title, provider: a.provider, model: a.model, reasoningEffort: a.reasoningEffort,
      access: a.access, computerUse: a.computerUse, backupModels: a.backupModels,
      routines: a.routines.map(({ name, active }) => ({ name, active })), pendingRuntime: null, section: a.section,
    }));
    return `Here it is:\n\`\`\`json\n${JSON.stringify({ bots, ...(flows.length ? { workflows: flows } : {}), notDone: mood.notDone ?? [] })}\n\`\`\``;
  };

  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const send = (status, data) => {
      onChange();
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (req.headers.authorization !== "Bearer test-token") return send(401, { error: "bad token" });
    const [, , , id, action, item] = req.url.split("/");
    log.push({ method: req.method, url: req.url, body });
    const visible = [...agents.values()].filter((a) => a.localScripts).map((a) => ({ id: a.id, name: a.name, status: "ready", turnStartedAt: null, queuedMessages: 0, ...mood.status }));
    if (!id) return send(200, visible);
    const agent = agents.get(id);
    if (!agent?.localScripts) return send(403, { error: "This agent does not allow local scripts." });
    if (action === "agents") {
      if (mood.refuseCreate) return send(409, { error: "The model is not available: sign in to the provider first." });
      const known = operations.get(body.operationId);
      if (known) return send(201, known);
      const { name, title, description, provider, model, reasoningEffort, initialMessage } = body;
      const made = add({ name, title, description, provider, model, reasoningEffort });
      operations.set(body.operationId, made);
      setTimeout(() => obey(made, initialMessage), 300);
      return send(201, made);
    }
    if (action === "messages") {
      const first = receipts.get(body.clientMessageId);
      if (first) return send(202, first);
      const delivery = { id: `delivery-${randomUUID()}`, status: "running", turnId: "turn-1", error: null, answer: null };
      deliveries.set(delivery.id, delivery);
      const receipt = { messageId: randomUUID(), deliveries: [{ id: delivery.id, recipientAgentId: id, status: "queued", position: 0 }] };
      receipts.set(body.clientMessageId, receipt);
      if (!mood.needsPerson)
        setTimeout(() => {
          delivery.status = mood.orderFails ? "failed" : "completed";
          delivery.error = mood.orderFails ? "Usage limit reached" : null;
          delivery.answer = mood.orderFails ? null : mood.chatty ? "All done, looks great!" : carryOut(body.text);
          // Since 0.96.9 OpenBot checks the answer and can continue the task: the JSON is then in an earlier answer.
          if (mood.continued && delivery.answer) Object.assign(delivery, { earlierAnswers: ["Starting.", delivery.answer], answer: "Checked: everything above is right." });
        }, mood.delay ?? 200);
      return send(202, receipt);
    }
    // The routes behind "agent profile", "agent set-model" and "routine list | update", as OpenBot 0.96.9 documents them.
    if (action === "profile") {
      Object.assign(agent, body);
      return send(200, { id, name: agent.name, title: agent.title, description: agent.description });
    }
    if (action === "settings") {
      if (mood.refuseSettings) return send(409, { error: mood.refuseSettings });
      const { model, ...rest } = body;
      Object.assign(agent, rest, mood.modelDoesNotPersist ? {} : { model });
      return send(200, { id, name: agent.name, provider: agent.provider, model: agent.model, reasoningEffort: agent.reasoningEffort, providerAccountId: null });
    }
    if (action === "routines") {
      const mask = (text) => text.replace(/[\w.]+@[\w.]+/g, "[redacted-email]");
      const shown = ({ schedule, ...r }) => ({
        ...r, trigger: { kind: "schedule", schedule }, instruction: mask(r.instruction),
        ...(mask(r.instruction) === r.instruction || mood.old ? {} : { hiddenFields: ["instruction"] }),
      });
      if (req.method === "GET") return send(200, agent.routines.map(shown));
      const routine = agent.routines.find((r) => r.id === item);
      if (!routine) return send(400, { error: "The routine is gone." });
      if (/\[redacted/.test(body.instruction ?? "")) return send(409, { error: "The text has a hidden value." });
      Object.assign(routine, body);
      return send(200, shown(routine));
    }
    if (action === "deliveries") return send(200, deliveries.get(item) ?? { error: "not found" });
    if (action === "pending")
      return send(200, { approvals: mood.needsPerson ? [{ id: "a1", title: "Add folder" }] : [], prompts: [], browserTakeovers: [] });
    if (action === "context") return mood.busy ? send(409, { error: "The agent is busy." }) : send(200, { ok: true });
    return send(404, { error: `no route ${req.url}` });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  server.unref();
  fs.writeFileSync(path.join(automation, "url"), `http://127.0.0.1:${server.address().port}\n`);
  fs.writeFileSync(path.join(automation, "token"), "test-token\n");
  return {
    agents, boss, log, mood, files,
    env: { OPENBOT_AUTOMATION_DIR: automation, OPENBOT_FILES: files },
    count: (method, end) => log.filter((l) => l.method === method && l.url.endsWith(end)).length,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
