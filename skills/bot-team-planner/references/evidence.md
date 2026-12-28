# Evidence

Where the rules come from, how strong each one is, and what nobody has proven yet. Read it when the PO asks "why?",
when you want to break a rule, or when OpenBot has changed. Collected on 2026-12-26, OpenBot 0.96.8 and 0.96.9 added on 2026-12-27.

**Contents:** [Strength](#strength) · [Rules and their source](#rules-and-their-source) · [Numbers](#numbers) ·
[Model examples](#model-examples-dated) · [Decisions where the sources disagreed](#decisions-where-the-sources-disagreed) ·
[Versions](#versions) · [Not proven](#not-proven) · [Sources and licences](#sources-and-licences)

## Strength

- **Measured**: numbers from a real project. Costs are list-price equivalents, not invoices.
- **Lived**: happened in a real project, without a controlled comparison.
- **Official**: OpenBot or Obsidian documentation or source code.
- **Decided**: chosen by the owner of this skill where the sources left room.
- **Suggested**: advice in a source that nobody there tried or measured.

## Rules and their source

| Rule | Source | Strength |
|---|---|---|
| Smallest team; one owner first | Multiple agents, Operations guide, Sousxs | Lived, decided |
| Coordination is the first place to look for savings | Operations guide: 66% of US$369.54 at first; 23% in a later week (US$23.71 of US$104.35, third place). Sousxs: US$274.87 of US$565, 48.6% | Measured |
| Economical coordinator, stronger only with proof | Operations guide; Sousxs suggests comparing by cost per accepted delivery | Decided |
| No micro-tasks; full suite once per batch | The owner's project: testing took longer than building | Lived, decided |
| Up to three related tasks, new chat per batch | Sousxs: about 1.05 billion tokens in 130 turns, 98% reread | Measured, decided |
| Work in direct chats, not in a channel | Sousxs: those 130 turns were in a channel. Newer versions send less there | Measured in 0.71 |
| About 30 turns or 5 million cached tokens per turn as an alarm | In practice | Lived; trial values |
| Resume point in five lines | In practice, Multiple agents | Lived |
| Short `AGENTS.md`, rules read on demand | Operations guide: 25,964 → 1,803 characters | Measured in characters; savings not measured |
| No model watchdog; states and script first; hold wins | Operations guide; 0.96.6–0.96.7 notes | Measured cost; the script version is not proven |
| Ask first, in free text, for everything the PO already decided; ideas and decisions kept apart | Request of the author; tried in simulated interviews on 2026-12-27 | Decided |
| Look why a bot waits before giving its task away | OpenBot changelog 0.96.8 | Official, decided |
| Evidence outside OpenBot; no "Delete history" to save tokens; no compacting by hand and no removed Claude account while work runs | OpenBot changelog 0.96.8 and 0.96.9 | Official, decided |
| Update only when every project on the computer is idle | The owner's installation | Decided |
| Hold does not expire; a timeout is not a yes | Operations guide | Lived |
| Three proofs after a change | Sousxs: `ok:true` that did not persist | Lived |
| Independence comes from context, version and evidence, not brand | Operations guide | Lived |
| Two failed attempts, then a person | Sousxs | Suggested |
| One bot, one function, one observable result; sample before costly production | Flyke | Lived |
| "Unavailable" is not zero; say the coverage | Flyke, Multiple agents | Lived |
| Three temperatures, one consolidator per state, approval outside the bot's reach | Obsidian and OpenBot | Lived, official for formats |
| Full access first, controlled by instructions kept in the vault | The owner's current project | Decided |
| Interview in rounds, one recommendation per question | Open source interview skills | Reused |
| Needs before roles, refused roles with a reason, triggers to add or remove | Human Team Planner | Reused |
| The script refuses a report that is too long or has IDs in its first lines | Tests of this skill with an economical model (Claude Haiku 5.5): the facts were right, but it noticed the length too late and saved two pages | Seen in a sample project |
| Tool names, limits, what only a person can do | OpenBot 0.96.5 to 0.96.9 source and docs | Official |

## Numbers

Do not add rows; periods and scopes overlap.

| What | Value |
|---|---|
| Watchdog every 5 minutes, one day | US$37.27 direct; the whole thread US$83.41, which includes it |
| Runs per day: every 5 min / 30 min / daily | 288 / 48 / 1 |
| Coordinator's share, two projects | 66% and 48.6%; 23% in a later week of the first |
| Reading old conversation | Over 90% of what was read in one project; 98% in another |

## Model examples, dated

What ran in real projects in December 2026. **Not presets**: names, prices and quotas change. Use them to understand the
levels, then look at `list_models` and at what the PO pays for.

| Work | Ran on |
|---|---|
| Coordination | GPT-6.3 Astra medium; DeepSeek V4 Pro high |
| Building, senior | Claude Opus 5.6 medium; high in another project |
| Building, junior | DeepSeek Flash, maximum effort |
| Review | Gemini 4 Carbon medium; Claude Sonnet 5.6 medium |
| Testing | GPT-6.2 Sol medium |
| Report bot | DeepSeek Flash high |
| Editing and animation | Opus medium, high for complex animation; Haiku for simple analysis |

## Decisions where the sources disagreed

| Question | Sources | Decided |
|---|---|---|
| Starting team | One owner; or three roles; or a global management layer | Ladder by need, starting with one |
| Coordinator's model | Economical; or strong | Economical, up with proof |
| Who delegates | Only the coordinator; or seniors too | Coordinator until the pilot is accepted, then seniors inside the batch |
| Batch size | Large; or at most three tasks | Up to three related tasks at first, growing; never micro-tasks |
| Scripts and automation | Keep Local scripts off; or automate | On for the configurator only, when working from outside |
| Access | Full; or workspace only | Ask once per project, Full access first |
| Backups | Ask; or automatic | Approved list, automatic inside it |
| Approving Canon | Item by item; or in groups | At the end of each round, after a summary the PO can adjust |
| Where tasks live | Vault; GitHub Issues; specifications | In the vault, with almost everything else. What others open on GitHub stays there and is linked (T19) |
| Copying the vault elsewhere | Daily Git; or nothing automatic | Vault on the computer, backup in a private GitHub repository, sent by the script (T20) |

## Versions

- Everything technical here was read in **OpenBot 0.96.5**. The command line, its documentation, the changelog and the
  tools that bots use to configure each other were compared up to **0.96.9**. Its command line has the same commands; new is
  that a task counts as done only after OpenBot's own check, with `earlierAnswers`. 0.96.6 broke PDF, spreadsheets and App
  Studio; prefer 0.96.9 or later. Some traps come from 0.71 and may be fixed: test before relying on either.
- 0.96 lets a bot continue about 10 minutes after an unanswered question, has native bot states in
  `openbot-cli list --json`, model and effort per thread and routine, and runs a routine with an unfinished plan up to three
  times.
- What 0.96.8 and 0.96.9 changed comes from the changelog, the documentation and the source. Nobody measured it in a project.
  Repeated answers after a wrong automatic check, repeated waiting messages and endless continuations were repaired in 0.96.6 to
  0.96.9, so part of the old spending was OpenBot's own. How much is not known. Less CPU is not fewer tokens.
- Obsidian: dashboards need the Bases core plugin; the command line needs a recent installer and has to be turned on.
- When a tool, setting or limit here does not match what you see, believe what you see, tell the PO, and write it in the
  delivery note.

## Not proven

Say these plainly when they matter:

- **This skill has only been tested in simulation.** The scripts ran against the real `openbot-cli` with a simulated
  OpenBot, and temporary vaults; only the search for missed issues ran against GitHub itself. The first real setup is a
  pilot: check each bot before the next step.
- Direct changes without a model (`send` after a small change) were never made in a real OpenBot. Their addresses and
  answers in the simulation follow the documentation of 0.96.7.
- The configuration order depends on the configurator's model following it. That is why the read-back exists.
- The effect of each cost rule alone was never isolated. Measure in the PO's own project.
- A script that wakes a stopped team safely, with the hold state checked, has not been shown to work over days. The states are
  more reliable since 0.96.9, but the command line does not say why a bot waits, nor whether the PO still wants the work.
- Workspace-only access as real isolation on Windows.
- The dashboard file, and the template folder set before the vault is opened the first time, were never seen in a real
  Obsidian.

## Sources and licences

| Source | What it gave | Licence or note |
|---|---|---|
| Guia Operacional OpenBot | Roles, authority, hold and resume, cost diagnosis, ready texts | Written by the author of this skill |
| OpenBot 0.96.6–0.96.9, operational lessons | States, deterministic checks, precedence of hold, what destroys work | Written by the author of this skill |
| [OpenBot changelog](https://github.com/openbot-hub/openbot/blob/main/CHANGELOG.md) | What each version changed | Official |
| [Como uso o OpenBot na prática](https://vinniciusgomes.dev/articles/como-uso-o-openbot-na-pratica), by Vinnicius Gomes | Project structure, resume point, approvals tied to a version | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); adapted |
| OpenBot Flyke, guide and instructions | One function per bot, sampling, honest coverage | Field report |
| Lessons from [openbot-equipes-agentes](https://github.com/Sousxs/openbot-equipes-agentes), by Sousxs | Costs, persistence failures, batch size | Field report, OpenBot 0.71 |
| OpenBot, multiple agents (text and mind map) | When to split, contracts, review, routines | Compiled guide with its own sources |
| Obsidian and OpenBot | Temperatures, tree, properties, validator | Compiled guide with its own sources |
| Human Team Planner 1.0.0 | Interview engine, coverage, refused roles | Written by the author of this skill |
| Open source interview skills | The methods in `interview/` | MIT; see [notices](../THIRD-PARTY-NOTICES.md) |
| [knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins), [pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills), [agnostic-planning-skills](https://github.com/igmarin/agnostic-planning-skills) | Ideas for the report | Apache 2.0, MIT, MIT; rewritten, no text copied |
| [Atlassian on status reports](https://www.atlassian.com/blog/teamwork/how-to-write-a-project-status-report) | Structure of a report | Read as reference |
| [OpenBot docs](https://github.com/openbot-hub/openbot), [Obsidian help](https://obsidian.md/help) | Tools, limits, formats | Official. OpenBot is PolyForm Noncommercial 1.0.0: work use needs a paid plan |
