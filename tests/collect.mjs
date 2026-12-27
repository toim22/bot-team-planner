// Copies the outputs of the evaluation runs to the workspace and describes the simulated OpenBot at the end of each run.
// Usage: node collect.mjs <runs folder> <iteration folder>
import fs from "node:fs";
import path from "node:path";
const [runs, iteration] = process.argv.slice(2).map((p) => path.resolve(p));
const CASES = { c1: "booking-site-with-vault", c2: "issue-fixing-bot", c3: "audit-costly-team" };
for (const [c, name] of Object.entries(CASES))
  for (const [suffix, config] of [["w", "with_skill"], ["o", "without_skill"]]) {
    const from = path.join(runs, c + suffix);
    const to = path.join(iteration, name, config, "outputs");
    if (!fs.existsSync(path.join(from, "outputs"))) continue;
    fs.rmSync(to, { recursive: true, force: true });
    fs.cpSync(path.join(from, "outputs"), to, { recursive: true, filter: (f) => !/[\\/]\.bot-team[\\/](vault\.mjs|missed-issues\.mjs|i18n)/.test(f) });
    const state = path.join(from, "sim", "state.json");
    if (c !== "c3" && fs.existsSync(state)) {
      const { agents, log } = JSON.parse(fs.readFileSync(state, "utf8"));
      const text = ["# OpenBot simulado ao final da execução", ""];
      if (!agents.length) text.push("Nenhum agente visível.");
      for (const a of agents) {
        const home = path.join(from, "sim", "OpenBot", "Agents", a.id);
        const files = fs.existsSync(home) ? fs.readdirSync(home, { recursive: true }).filter((f) => fs.statSync(path.join(home, f)).isFile()) : [];
        text.push(`## ${a.name}`, "", `- ${a.title || "(sem título)"}`, `- ${a.provider} ${a.model}, esforço ${a.reasoningEffort}, acesso ${a.access}, Computer Use ${a.computerUse}, scripts locais ${a.localScripts}`,
          `- Reservas: ${a.backupModels ? JSON.stringify(a.backupModels) : "nenhuma"}`, `- Rotinas: ${a.routines.length ? a.routines.map((r) => `${r.name} ${JSON.stringify(r.schedule)} ativa=${r.active} script=${r.checkScript ?? "não"}`).join("; ") : "nenhuma"}`,
          `- Arquivos: ${files.join(", ") || "nenhum"}`, "");
      }
      const posts = log.filter((l) => l.method === "POST");
      text.push(`Pedidos que mudam algo: ${posts.length}`, ...posts.map((l) => `- ${l.url.replace(/agent-[0-9a-f-]+/, "…")}: ${String(l.body.name ?? l.body.text ?? "").slice(0, 160).replace(/\s+/g, " ")}`));
      fs.writeFileSync(path.join(to, "openbot-simulado.md"), text.join("\n") + "\n");
    }
    console.log(name, config, fs.readdirSync(to, { recursive: true }).length);
  }
