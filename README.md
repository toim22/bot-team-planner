# bot-team-planner

*[Leia em português](README.pt-BR.md)*

An agent skill for your own AI Model that interviews you about a project, then designs, documents
and configures the **smallest** team of autonomous [OpenBot](https://openbot.run) agents that can deliver it.

You define what you want. The skill asks, writes the decisions down, sets the bots up and checks the result.

## Why

Teams of AI agents tend to fail in the same ways: too many bots, coordination that costs more than the work, a watchdog
that burns tokens all day, and a scope that keeps growing. The rules in this skill come from real projects, some with
measured costs. [evidence.md](skills/bot-team-planner/references/evidence.md) shows the source of each rule, how strong it
is and what nobody has proven yet.

## What it does

| Step | Result |
|---|---|
| Opening question (optional) | You write in your own words everything you already decided or have in mind. It becomes numbered items, and the interview asks only what is missing |
| Interview | Short rounds of questions on goal, scope, models, budget, risk and access, each one confirmed with you |
| Smallest design | A script, a skill, a routine, a workflow, one bot or a team, in that order of preference, with the roles it refused and why |
| Knowledge vault (optional) | An Obsidian vault with approved decisions, current work and reference material kept apart, one folder per project |
| Setup | Creates the bots, writes their instructions, sets models, backups and paused routines |
| Proof | Reads the settings back and compares them with the approved plan |
| Operation | A one-page guide: ask for work, accept it, change the scope, HOLD and RESUME |
| Audit | For a team that already runs: where the money goes and what to cut |

It works for software, sites, video, content, research, data, repository maintenance and other projects. It talks to you in
English, Brazilian Portuguese, Spanish, German, Italian or French.

## Install

### As a Claude Code plugin

```
/plugin marketplace add toim22/bot-team-planner
/plugin install bot-team-planner@bot-team-planner
```

### As a personal skill

Copy the folder `skills/bot-team-planner` into `~/.claude/skills/` (on Windows, `%USERPROFILE%\.claude\skills\`).

## Requirements

- OpenBot, 0.96.9 or later preferred.
- Node 18 or later, to let the scripts do the setup. They have no dependencies. Without Node, the skill writes the same
  files by hand.
- Obsidian is optional. For the backup of the vault, Git and the GitHub CLI.

## Use

Tell Claude Code something like:

- *"I want an app for my shop built by autonomous agents in OpenBot. Which bots do I need?"*
- *"My OpenBot agents burn too many tokens. Audit the team."*

or run the skill by its name.

## What it changes on your computer

- Nothing before you approve the plan. `openbot-setup.mjs send` without `--yes` only says what it would do.
- To configure OpenBot from outside, you turn on **Local scripts** for one small bot, the configurator. That setting also
  allows scripts to answer approvals of that bot. The skill is told never to do it, and never to widen access by itself.
- Bots get the access you choose. The suggested default is Full access, so read that question with care.
- The backup of the vault goes to a **private** repository of yours, and only if you say yes.

## Status

- **Tested in simulation, not yet in a complete real setup.** The scripts run against the real `openbot-cli` with a simulated
  OpenBot. Treat your first project as a pilot.
- Three evaluation cases, one run each with and without the skill: 97% of the checks passed with it, 63% without it. That is
  a small sample.
- OpenBot changes often. If something does not match your version, please open an issue.

## Layout

```
.claude-plugin/              plugin and marketplace files
skills/bot-team-planner/
├─ SKILL.md                  workflow and principles
├─ references/               interview, project types, bots, setup, vault, operation, audit, evidence
├─ scripts/                  preflight, OpenBot setup, vault
├─ assets/                   bot instructions, report skill, texts in six languages
├─ evals/                    evaluation cases with fictional projects
└─ interview/                interview methods
tests/                       script tests with a simulated OpenBot
```

Run the tests with `sh tests/run-all.sh`. The setup tests need OpenBot installed, because they use its real command line. They
never reach your real bots.

## Credits

- [Como uso o OpenBot na prática](https://vinniciusgomes.dev/articles/como-uso-o-openbot-na-pratica) by Vinnicius Gomes,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ideas on project structure, resuming and approvals were adapted.
- [openbot-equipes-agentes](https://github.com/Sousxs/openbot-equipes-agentes) by Sousxs: field report on costs and failures.
- The full list is in [evidence.md](skills/bot-team-planner/references/evidence.md#sources-and-licences).

This is an independent project, not affiliated with OpenBot, Obsidian or Anthropic. OpenBot has its own license: its free
version covers noncommercial use.

## License

[MIT](LICENSE). Parts from other open source projects: [notices](skills/bot-team-planner/THIRD-PARTY-NOTICES.md).
