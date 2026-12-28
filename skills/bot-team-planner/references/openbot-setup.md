# Setting up OpenBot

The PO approved a plan. Now apply it with as few clicks for them as possible, and prove it.

Names of tools, commands and limits were read in OpenBot 0.96.5 and compared up to 0.96.9 (documentation and source). OpenBot changes
often: if a tool answers differently, trust the tool, and tell the PO.

**Contents:** [Who applies what](#who-applies-what) · [What only the PO can click](#what-only-the-po-can-click) ·
[The configurator](#the-configurator) · [plan.json](#planjson) · [From outside](#from-outside) ·
[One change later](#one-change-later) · [Inside OpenBot](#inside-openbot) · [Advice only](#advice-only) · [Baseline settings](#baseline-settings) ·
[Proof](#proof) · [Known traps](#known-traps) · [When something fails](#when-something-fails)

## Who applies what

From outside, scripts reach only bots with Local scripts on. **Reachable** below means that; for the others, and for
everything marked "order", the configurator does it. `send` picks the way by itself.

| Change | Inside OpenBot (tool) | From outside |
|---|---|---|
| Create a bot | `create_agent` | `openbot-cli agent create`, as a teammate of the configurator |
| Name, title, description, model, effort | `update_profile`, `update_agents` | Reachable: `openbot-cli agent profile`, `agent set-model`. Otherwise an order |
| Backup models | `update_profile` with `backupModels` | Order to the configurator |
| Limit writing to the workspace, turn Computer Use off | `update_profile` | Order to the configurator |
| Standing instructions | Write `AGENTS.md` in the bot's workspace | The script writes the file |
| Skills | Copy to `.agents/skills/<name>` in the bot's workspace, or `create_skill` + `install_local_skill` | The script copies the folder |
| Sidebar section | `list_sections`, `create_section`, `assign_agent_section` | Order to the configurator |
| New routine, without a model of its own | `create_routine` | Order to the configurator. `openbot-cli routine create` cannot say what happens at a usage limit: such a routine waits, and the plan says skip |
| Text, schedule, on or paused of a routine that exists | `update_routine` | Reachable: `openbot-cli routine update`. Otherwise an order |
| Routine with a check script | Only the bot that owns it can attach the script | In that bot's setup message; the script writes the file |
| Workflow | `edit_workflow`; needs a message from a person in that chat. A new one starts **on**, so build it without a trigger and add the trigger after the pilot | Order to the configurator (a message from a local script counts as the user's) |
| New chat | `start_new_chat` with `agentId` | Reachable: `openbot-cli agent new-chat`. Otherwise an order |
| Vault and notes | `vault.mjs` | `vault.mjs` |

## What only the PO can click

Collect these in one short list, once, with the exact path. Inside OpenBot, `show_setting` puts a card in the
chat that opens the right row; send the card instead of the path.

| Click | Where | When it is needed |
|---|---|---|
| Local scripts on | The configurator's settings › Permissions › Local scripts | Only when you work from outside. One bot, once |
| Provider sign-in, API key | Settings › Providers | A model the plan uses is not signed in |
| Wider access, or Ask first | The bot's settings › Permissions | The PO chose something other than what the configurator has |
| Computer Use on | The bot's settings › Permissions › Computer Use | The work needs desktop programs |
| Model of one routine | Open the routine › Model | The plan gives a routine another model than its bot. A routine on a bot that already runs an economical model needs no click |
| Monthly spending limit | The API provider's own billing page | The plan uses an API account. OpenBot does not stop at an amount |
| Paid extra usage off | The provider's account; for Claude, claude.ai › Settings › Usage | The PO did not approve extra spending. With it on, OpenBot goes on with credits instead of the backup model |
| Owner cards | They appear in the chat | Folders outside the workspace, co-author line in commits, deleting a bot, browser profile |
| Proactivity off | Settings › Proactivity | Once per computer, if they agree |
| Open the folder as a vault | Obsidian | New vault |

Never accept an approval card for the PO, not even through Local scripts, which could.

## The configurator

One small bot that does the configuring for every project on this computer. It creates and adjusts bots exactly
as approved, reads the result back, and does nothing else: no routine, no project work, no choices.

- **Look first.** `preflight.mjs` and the C04 notes show if one exists. Never create a second one.
- **Model:** the cheapest that uses tools reliably, effort low. Ask `list_models` or the PO's subscriptions; never
  assume. When a cheaper one appears, offer the change in one line and apply it.
- New bots inherit its model, account and limits when the plan does not say otherwise, so give the plan's values
  every time. It cannot give a bot more access than it has.
- **To create it from outside:** run `openbot-setup.mjs look`, best during the first round of the interview. When no script
  can reach a bot, it prints one text for the PO to paste in any bot's chat (made from
  [configurator.md](../assets/agent-files/configurator.md)) and the one switch to turn on. Save the text as a file in the
  project folder too, so that the PO can copy it whole later. The bot that receives it picks the cheapest suitable model. If
  the PO has no bot yet, the first one they create in OpenBot can be the configurator: its first message is the text of that
  file. Run `look` again when it is done: now you have the model IDs.
- Each order opens a new chat with it, so its conversation never grows.

## plan.json

Write it next to the plan note (Work, `Deliveries`) or in a working folder. It holds what the PO approved and
nothing else. No secrets.

```json
{
  "project": {
    "name": "Loja da Ana", "prefix": "LJ", "language": "pt-BR", "timezone": "America/Sao_Paulo",
    "vault": "C:/Users/ana/Documents/Vault", "map": "Projetos/Loja da Ana/LJ-MAPA.md"
  },
  "approval": { "by": "Ana", "on": "2026-12-26", "ref": "LJ-C04" },
  "configurator": { "name": "Configurator", "provider": "claude", "model": "<id from list_models>", "effort": "low" },
  "access": "full",
  "bots": [
    {
      "key": "builder", "name": "LJ Builder", "role": "owner",
      "title": "Builds and keeps the shop",
      "description": "Owns the shop of project Loja da Ana, from plan to evidence. Asks Ana about scope, money and publishing.",
      "owns": "A shop where customers find a product and order by WhatsApp",
      "why": "LJ-C01: one front, accepted by the PO",
      "removeWhen": "The shop is delivered and no batch was opened for 30 days",
      "provider": "claude", "model": "<id from list_models>", "effort": "medium",
      "backups": [{ "provider": "codex", "model": "<id>", "effort": "medium", "cost": "lower" }],
      "instructions": "C:/Users/ana/Documents/Vault/Projetos/Loja da Ana/10-Canon/Instrucoes/LJ-I01-builder.md",
      "skills": [], "routines": []
    }
  ],
  "refusedRoles": [{ "role": "Validator", "reason": "A mistake costs an hour; Ana checks each delivery" }]
}
```

- **`instructions`**: the path of the approved text, a vault note made from
  [bot-rules.md](../assets/agent-files/bot-rules.md). The script removes the properties and copies the rest.
- **`configurator`**: when it already exists, its name or ID as plain text is enough.
- **`skills`**: a bundled name (`pmo-report`) or the path of a folder with `SKILL.md`.
- **Optional per bot:** `effortReason` (required when effort is above medium), `backupSwitchAt` (percent left, 1 to 50),
  `access`, `computerUse`, `folders`, `providerAccountId`.
- **Optional for the project:** `workflows` (`title`, `spec` in plain words, with what should start it, and `approvalRef`),
  `coAuthorLine` (`keep` or `off`; it applies to every bot on that server).

A routine: `{ "name", "instruction", "schedule", "approvalRef" }`. Schedules look like `{"kind":"weekdays","time":"08:30"}`;
kinds are `hourly`, `daily`, `weekdays`, `weekly`, `monthly`, `interval`, `advanced`, `custom` (cron) and `once`. With
`model` and `effort`, the script lists the click that gives the routine a model of its own.

Routines start **paused** and workflows without a trigger. [After the pilot](operations.md#after-the-pilot), set
`"active": true` on the approved ones and send the plan again. `check` points out every field it does not know, so nothing
the PO approved is dropped in silence.

### Check scripts

A routine with `checkScript` calls no model when there is nothing to do. Two are ready, and both stay quiet on hold:

- `"vault-changed"`, for a report: wakes the bot only when notes changed since the last report. Before that it sends to
  the [backup](obsidian-vault.md#backup) what the PO wrote by hand.
- `"missed-issues owner/name label"`, for a repository: wakes the bot only when an open issue with that label has no pull
  request. A pull request counts when its text says `Fixes #12`. For an issue that the bot gives back or gives up, it adds
  a line with the number to `XX-ISSUES.txt`, next to the state note.

Both were tested, the second one against GitHub itself. Run the script once with the real values before its routine goes on;
do not build tests of your own for it.

For anything else, `{ "file": "changed.cmd", "content": "…" }`, a script that ends with `{"wakeAgent": false}` when there is
nothing to do. The bot never sees what the script printed, so the instruction of the routine starts by looking again. For
issues: `node "<vault>/.bot-team/missed-issues.mjs" --vault "<vault>" --project LP --repo owner/name --label bot-fix`.

## From outside

```
node scripts/openbot-setup.mjs look                  # read-only: model IDs, quota, bots, sections. One short turn.
                                                     # With no bot in reach: what the PO pastes and switches on
node scripts/openbot-setup.mjs check  plan.json      # finds mistakes before OpenBot does
node scripts/openbot-setup.mjs order  plan.json      # shows the exact order, for you to read
node scripts/openbot-setup.mjs send   plan.json      # dry run: says what it would do
node scripts/openbot-setup.mjs send   plan.json --yes    # waits up to 8 minutes; --timeout 2m for less
node scripts/openbot-setup.mjs verify plan.json
```

`send --yes` does this:

1. Gives the configurator its [standard rules](../assets/agent-files/configurator.md) if it has none. Rules that
   somebody wrote are left alone.
2. Creates the bots that do not exist yet, through the configurator. The first message of each one is
   configuration only: save the rules, read the map, write `SETUP.md` with its understanding, wait.
3. Writes `AGENTS.md`, skills and check scripts in each bot's workspace (`files` does only this part). An `AGENTS.md` that
   somebody else wrote is kept beside it under another name.
4. Sends the configurator one order with the remaining settings and asks for a read-back in JSON.
5. Saves the read-back in `plan.readback.json` and runs `verify`.

**Repeating is safe.** IDs and the last order are saved in `plan.ids.json` as it goes. The same bot is never created
twice, and an order that is still running is collected, not sent again. After a change in the plan or in a bot's
instructions, run `send` again: it sends only that plan, and bots whose rules changed get a new chat and the new text.

**Small changes need no model.** When only names, model, effort or existing routines changed since the last order, and
scripts reach those bots, `send` makes the change with `openbot-cli`, reads it back and sends no order. The dry run says
which way it will take. This helps after the pilot, when routines go on. It is a convenience, not a reason to ask the PO
for more switches: with Local scripts on, a script could also answer that bot's approvals. If OpenBot refuses, `send`
stops with its message and tries nothing else.

If it says that a bot waits for a person, tell the PO which card is open in which chat. Keep `plan.json` and its two side
files together; they hold no secrets.

## One change later

For a bot that has no `plan.json`, such as one of a team that already ran before. The PO's yes comes first, as always.
`openbot-cli` stands for `node "<path>"`, with the path that `preflight.mjs` prints.

1. **Look:** `openbot-cli routine list <bot> --json` or `openbot-cli agent instructions <bot> --json`. Keep the old text in
   the vault, because both commands replace it.
2. **Change** only what was approved. A long text goes through standard input:
   `openbot-cli routine update <bot> <routineId> --instruction - < new.txt`. On Windows run it in Git Bash or cmd:
   Windows PowerShell has no `<`, and its pipe damages accents.
3. **Read it back** and compare with the approved text. A routine that was paused stays paused, and one that was on stays on.

If scripts do not reach the bot, give the configurator an order with the same three steps. Without a configurator, the PO
does it on the screen: the bot's settings › Routines › the routine, paste, **Save**. The same button is called **Test run**
when nothing is left to save, and that starts the routine: click once.

`routine list` and `agent instructions` show `[redacted]` or `[redacted-email]` in place of secrets and e-mail addresses.
Never send such a text back: write the real value, or change it on the screen. Since
0.96.7 OpenBot refuses it; 0.96.5 saved the mask in a routine without a word.

## Inside OpenBot

Run `check` and `order`; the order is written for whoever has the `openbot.*` tools, so follow it yourself. It
includes creating the bots. Then:

1. Save their IDs in `plan.ids.json`: `{ "builder": "agent-…" }`.
2. Run `files`, or write the files with your own tools.
3. Save the JSON that the order asks for in `plan.readback.json`, and run `verify`.

Without Node, do the same by hand: [Proof](#proof) says what to compare.

## Advice only

Write the vault files as documents for the PO to save, and give one message to paste in a bot's chat: the
output of `order`, or the same content by hand. Say clearly that nothing was applied and that nothing was verified.

## Baseline settings

| Setting | Start with | Why |
|---|---|---|
| Access | What the PO chose once; Full access by default | One question, one answer |
| Computer Use | Off, unless the work needs desktop programs | More risk and more tokens per step |
| Check in on its own | Off. It is a routine named "Check-in": pause it | Wakes a model without a reason |
| Proactivity, suggested next message | Off, if the PO agrees (server-wide: ask) | Same |
| Routines | None, or one per project | Each one costs money every day |
| Agent starts new chats | On, as it comes | The new chat for each batch depends on it |
| Automatic cleanup (Server settings › Storage) | Off, as it comes | When on, it deletes old chats, memories and run history by itself. Off does not keep everything: see [Do not lose work](operations.md#do-not-lose-work) |
| Local scripts | Off, except the configurator while you work from outside | Scripts could answer approvals |
| Skills | Only those the bot uses. Planning skills off after the setup | Each one is read again and again |
| Browser and MCP servers | Only what the task uses | Same |
| Logins in OpenBot's Vault | Check who receives each one: every bot comes selected | Least access without extra work |
| Bots limited to their workspace on Windows | Test one before using it for all | See known traps |
| Commit co-author line | Ask when there is code; `set_commit_co_author` | OpenBot adds one by default |

## Proof

"ok" from a tool is not proof. Collect three things per bot and record them in a delivery note:

1. **The answer** of the command or tool.
2. **The read-back**: `read_agent` shows what was saved. Compare name, provider, model, effort, access, Computer
   Use, backups, skills, sidebar section, routines (paused) and workflows (no trigger).
3. **One real turn**: `SETUP.md` exists in the bot's workspace and describes the right role, limits and state note;
   `AGENTS.md` there is identical to the approved text.

`verify` does the comparison, lists every difference and shows each `SETUP.md`. One with only a few words counts as a
difference. Read the others yourself: only you can tell whether the bot understood its role. A requested model with a
different effective model is a difference. `pendingRuntime` means the change is waiting for the next turn: read again after
it.

## Known traps

| Trap | What to do |
|---|---|
| A model change answered `ok` and did not persist (0.71) | Always read back |
| Workspace only stopped eight Claude bots on Windows (0.71), and it skips backups of some providers | Test on one bot first; tell the PO before applying to all |
| Changed instructions were only seen in a new chat | Start a new chat after changing `AGENTS.md` |
| `CLAUDE.md` importing a file outside the workspace failed silently | One `AGENTS.md`, plain text, no imports |
| OpenBot reads `CLAUDE.md` only when `AGENTS.md` does not exist | Do not keep both |
| Managed skills undo manual edits | Change the source and install again |
| A new environment variable is not seen | Restart OpenBot, with the PO's yes |
| Workspace only limits writing, not reading or network | For real isolation use another account or computer |
| A new workflow starts switched on | Build it without a trigger; add the trigger after the pilot |
| All runs of a routine share one session that grows | Instructions must stand alone, never "as before" |
| 0.96.6 broke PDF, spreadsheets and App Studio | Prefer 0.96.9 or later; ask first, and update only when [no project is working](operations.md#do-not-lose-work) |
| In 0.96.5, `routine create --pause` and `routine update --paused` were ignored, and the routine stayed on | `--paused` creates, `--pause` updates; read back. Later versions accept both |
| A run marked failed may have done its work before the error | Look at what it produced before you run it again |
| Before 0.96.6, a script that woke a waiting bot started two turns | Update before relying on it |
| Before 0.96.7, a bot could switch again and again to a backup that was at its limit | Same |
| Before 0.96.8, a bot whose workflow step waited for a usage limit looked free, and the work could start twice | Same. Now `list_agents` and the run give the reason |
| Before 0.96.9, `run --wait` and `list --json` could say "done" while the bot still worked | Same |
| Since 0.96.9, the last answer of a task can be one short line, because OpenBot checked it and let the bot go on | Read `earlierAnswers` too (`--json`). `openbot-setup.mjs` does |
| Before 0.96.9, a routine or workflow step that reported "incomplete" could show "Succeeded" | Do not trust old run lists; open the result |
| Limit of messages, runs and creations per bot per hour from scripts: 30, unless Server settings › Agent defaults › Local scripts says otherwise. Changes of profile, model and routines do not count | One order, not many small ones |

## When something fails

- **Result unknown** (timeout, connection lost): run `send` again with the same plan; it continues. Do not create the
  bot another way, or there will be two. To replace a bot that was deleted, give it a new `key` in the plan.
- **Exit codes** of `openbot-cli`: 0 done, 1 refused or failed, 2 wrong command, 3 waits for a person, 4 time ran out but
  the work continues, 5 OpenBot closed or Local scripts off.
- **A bot cannot be created or changed twice in a row**: stop, show the exact message to the PO, and do not try another
  route around a refusal.
- **Going back:** pause the routines, move the bots to an "Archived" section, restore the previous values from the last
  read-back. Deleting is the PO's decision.
