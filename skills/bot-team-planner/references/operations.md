# Running the team

What happens after the setup: how work is asked for, stopped, resumed and reported, and what to do when money or
time goes up. The texts are starting points taken from projects that ran this way. Translate them to the PO's
language and fill the brackets.

**Contents:** [For the PO, on one page](#for-the-po-on-one-page) · [After the pilot](#after-the-pilot) ·
[Work contract](#work-contract) · [Messages between bots](#messages-between-bots) · [New chats](#new-chats) ·
[Project states](#project-states) · [Hold and resume](#hold-and-resume) ·
[Do not lose work](#do-not-lose-work) · [Blocks and questions](#blocks-and-questions) ·
[Changing the scope](#changing-the-scope) · [Routines](#routines) ·
[A bot that seems stuck](#a-bot-that-seems-stuck) · [When spending rises](#when-spending-rises) ·
[Reports](#reports) · [Ready texts](#ready-texts)

## For the PO, on one page

Hand this over at the end of the setup, in their language, with the real names:

- **To ask for work:** write to [bot], in its own chat, what you want to see at the end. It answers with the batch and
  what "done" means.
- **To accept or return:** "accepted" or what is wrong, in your words. Nothing new starts by itself after a delivery.
- **When the first batch was good:** "pilot accepted". Until then no routine and no trigger is on.
- **To change your mind:** "change the scope: …". You get the effect on cost and time before anything changes.
- **To stop everything:** write **HOLD** to [bot]. It lasts until you write **RESUME**, even after a restart. If something
  has to stop this second, press Stop in the chat of the bot that is working, then write HOLD.
- **What you decide is written down** with the date, in any chat. You never have to say it twice.
- **To know how things are:** the dashboard in the vault, or the report if you chose one.
- **What always comes to you:** scope, acceptance, money, publishing or sending, deleting, access.
- **Before you press them:** "Delete history" does not save tokens and cannot be undone. "Compact now", an update
  of OpenBot, or taking a Claude account out of the pool can stop work that is running. Ask the bot first whether something
  still runs.

## After the pilot

Nothing switches on by itself. When the PO says "pilot accepted", do all of it, then tell them in a few lines what now
runs alone and how to stop it:

1. Record the acceptance of the delivery and of the pilot, with the chat and the date.
2. Revise C05: how large a batch may be now, and that a senior may give work straight to a junior. Add that line to the
   senior's instructions.
3. In `plan.json`, set `"active": true` on the routines and workflows that were approved, and run
   `openbot-setup.mjs send` again. What was not approved stays off.
4. Check that the documents say how the product works today, and that nothing important lives only in a chat.
5. Write down what the pilot cost and how often the PO had to step in. The next batches are compared with it.

If the pilot was not accepted, change one thing (contract, model or role), and run one more batch. Do not add a bot to fix it.

## Work contract

Every delegated batch carries this and nothing more. Links instead of copies.

| Field | Content |
|---|---|
| ID and revision | `LJ-T07 rev 1` |
| Objective | The result, and the `OBJ-n` it serves |
| Starting point | Version, file or note, exact path |
| In scope / not in scope | What may change; what looks related but stays out |
| Done when | What will be checked, and with what evidence |
| Limits | Attempts, time or spending; what to do on reaching them |
| Next | Who receives the result |

**Objective first.** Every task names the `OBJ-n` it serves, also when it fixes a defect or removes a block. Without
one it is not created. If somebody thinks it is a good idea anyway, it becomes a proposal of a few lines and waits for
the PO.

**An example is not the objective.** "Enemies come from different sides, like in game X" asks for variety, not for a
copy of X nor for smoother walking. Write what the PO must be able to notice.

## Messages between bots

- Speak when something changed: delivery, decision needed, real block, material failure, or news that frees
  another bot. Never "received", "still working", "all good?" or a summary of a summary.
- Do not resend a task to a bot that is working. If a task is replaced, cancel the old one.
- Before you give a task to another bot, look why the first one has not finished: `list_agents` says `queuedBecause`,
  and a workflow run says it for each step, with `limitResetsAt`. A bot that waits for its limit goes on by itself, and then
  the work would be done twice.
- The reply goes to whoever asked, once, with version, evidence, what was not checked, and the next step.
- After a delivery that waits for the PO, stop. An idle team with finished work is correct behaviour.
- Work goes in direct chats, not in a channel. Each channel task also carries the channel's summary and recent messages, to
  every member that works there; one project measured 1.05 billion tokens in 130 turns that way. A channel is for people to
  follow.

## New chats

A chat that goes on after its batch is read again on every turn, so each batch gets a new one. Somebody has to open it:

- **Owner or coordinator:** for itself, with `start_new_chat`, after the state note is right and the PO has the summary.
- **A bot that receives work:** whoever sends the contract opens it first, with `start_new_chat` and the bot's `agentId`.
- **From outside:** `openbot-cli agent new-chat <id>`, for bots with Local scripts.

The bot's setting "Agent starts new chats" has to be on; it is on by default. The PO still sees the earlier messages.

## Project states

One of these is always the `status` of the state note. Only the PO moves it out of hold.

| State | Means |
|---|---|
| Configuration only | Bots exist and may be tested; no project work |
| Active | The approved batch is running |
| Partly blocked | One front waits; the others continue |
| Awaiting PO | Delivered, or a reserved decision is open; nothing new starts |
| Hold | Stopped by the PO. No end date. Restarts, routines and other bots do not lift it |
| Closed | Finished; bots paused or removed |

Configuration only ends when the PO starts the first batch. Whoever keeps the state note then sets it to active, with the
PO's words as the reference. Before that, and on hold, the ready check scripts wake nobody:

```
node "<vault>/.bot-team/vault.mjs" set --vault "<vault>" --project LJ --id state --status active --approved-by "Ana" --approval-ref "chat, 2027-01-10"
```

## Hold and resume

**On HOLD**, first set the state note to hold, because the other bots and the check scripts look there. Then stop giving
out work; let or make running work stop safely and keep what is partial; pause routines and check that none is already
running (pausing a schedule does not stop a run); write in the state note what was running, the last safe point and what
could not be stopped. A coordinator stops the bots that work for it with `interrupt_agent`; that does not reach work that
the PO, a routine or a channel started, so name what is left. No clean-up, backup, test or build "while we wait". Do not
say everything stopped if you could not check.

**On RESUME:** read the last order and the state note; check versions, open tasks and effects that already happened
(a message sent, a file published) before repeating anything; continue the first unfinished step; turn back on only
the routines named in the order. When in doubt about the authorisation, stay on hold.

**Rehearse both once** before the pilot, while the bots only wait. Check the state note and the routines afterwards. This
RESUME brings the project back to configuration only; the work starts with the first approved batch.

## Do not lose work

OpenBot carries out the work. It is not the place where proof is kept. These rules hold for the PO and for every bot:

| Rule | Why |
|---|---|
| Save evidence when it is produced, in the repository or the vault: result of the tests, screenshot, the lines of the log that show the result. No copy of whole chats. If the evidence is already gone, the check counts as not done: run it once more | Since 0.96.9 OpenBot deletes the full output of old tool calls of Gemini, Grok, OpenCode, Pi and custom agents. Only the messages stay |
| Never use "Delete history" to make a chat shorter or cheaper. A new chat does that | Since 0.96.8 it also deletes the chat at Claude Code, OpenCode and Pi, even one that went on in the provider's own app. Codex archives it |
| Do not compact by hand (`/compact`, "Compact now") while a command runs in the background | It stops the command: a build or a test is lost |
| Do not take a Claude account out of the pool while a bot works with it | Since 0.96.9 its background work stops at once. The bot goes on with another account and a list of what stopped |
| Work on the file in the project folder, not on a chat attachment. If the PO already edited one, they save it in the project folder and tell the bot the path | Since 0.96.9 **Open** gives the PO a copy. The bot still reads the original and does not see the changes |

**Updating OpenBot** restarts it for every project on that computer. Do it with the PO's yes, when no bot of any project
works, waits or has a command in the background. If the PO wants it sooner, say what would stop and let them
decide. Afterwards read back model, effort and routines, and check the state notes. An update lifts no HOLD and turns no routine on.

## Blocks and questions

| Situation | Do |
|---|---|
| Technical choice inside the scope | Decide. Record only if someone will need it |
| Doubt already answered in Canon | Read it. Do not ask again |
| Waiting for another bot | Do what does not depend on it |
| Provider failed | One retry, then the approved backup list; check what the failed attempt left behind |
| Usage limit reached | The approved backup takes over. Without one, the request waits and runs again after the reset. Do not give it to another bot |
| Decision reserved to the PO | Hold only that front and ask once |
| Two failed attempts | Stop. Report what was tried and what is known |
| Rules that contradict each other | Stop the affected action and show both |

A good question to the PO has five parts: the decision, why it is theirs, two or three options with your
recommendation, what waiting costs, and what continues meanwhile. A skipped form or a timeout is not an answer.

## Changing the scope

1. Restate the change in one sentence and show what it adds, removes and costs.
2. After the yes, revise C01 as described in [obsidian-vault.md](obsidian-vault.md#changing-a-rule).
3. Review open tasks: keep, change or cancel each one against the new objectives.
4. Tell the bots once, through the state note and the next contract.
5. Bots change only if the new scope needs it.

## Routines

- Each routine has a purpose the PO approved, one owner, and an end or a review date.
- It runs on the model of its bot. Give a simple one to a bot with an economical model. To run it on another model, the
  PO opens the routine › Model; no tool can do that.
- Prefer an event (workflow, webhook) to a schedule, and a check script to a model: if the script's last line is
  `{"wakeAgent": false}`, no model runs.
- A schedule that wakes a model runs at most every 30 minutes, and usually once a day or a week. The app allows 3
  minutes; that is where the money went before.
- Write the instruction for a reader with no chat: all runs share one session that grows.
- **Silence has a condition.** Nothing changed and the source was read → `routine_no_update`. Source unreachable →
  `routine_report_failure`. Never report "nothing new" for something that could not be read. The same for a job done only in
  part: save the part that is done, and say what is missing. Since 0.96.9 the run then shows "Failed" with the reason. Before, it could show "Succeeded".
- "Succeeded" says that the run ended well for OpenBot. It is not acceptance and does not replace the check against C03.
- Before turning one on: run it twice by hand. The manual test does not exercise the check script, so run the script itself.
- Skip missed runs unless the PO needs each one.

## A bot that seems stuck

There is **no watchdog by default**. One that woke a model every 5 minutes, 288 times a day, cost the equivalent of
US$37.27 in a day, on a thread that reached US$83.41, to look at work that was mostly fine. When the PO asks for one, show
them this sum with their own hours before you offer what does the job instead.

First, look without a model: `list_agents` inside OpenBot, or `openbot-cli list --json` outside for bots with Local
scripts. The states say `working`, `queued`, `needs-person` or `ready`. Since 0.96.9 a bot stays `working` while OpenBot checks
its last answer; before that it could look finished too early. Only `list_agents` gives the reason of a wait: the
command line does not.

| What you see | It is | Do |
|---|---|---|
| Project on hold, or not sure | Correct | Nothing |
| `needs-person` | Waits for an approval or answer | Tell the PO which one |
| `working` | Working, or its answer is being checked | Nothing |
| `queued` | A message waits: usage limit, sign-in, change of model, or the next turn | Read `queuedBecause`. It starts by itself; only a sign-in needs the PO |
| `ready`, with `waitingForAgents`, `openWaits` or messages waiting in a thread or channel | Waits for a teammate or an event | Nothing |
| `ready`, delivery waiting for the PO | Correct | Nothing |
| `ready`, but a workflow step or a thread of it waits for a limit | Before 0.96.8 no reason was shown | Nothing. Read the run, and do not start the work again |
| `ready`, approved batch unfinished, nobody waited for (seen in `list_agents`; from outside, ask the PO to look at the chat) | Really stopped | Send **one** message to the owner or coordinator: "Continue from the state note" |

If this really happens again and again, and the PO asks for something automatic, keep to these limits:

1. A script decides, not a model. It reads the state note and what changed last in the vault (`vault.mjs facts`), and ends
   with `{"wakeAgent": false}` unless an approved batch is open, nobody is waited for and nothing has changed for hours. It
   sees the state of a bot only if that bot has Local scripts on, and never why it waits or until when. It cannot tell a
   usage limit from a stop: be generous, and do nothing on `queued`.
2. Hold wins. If the script cannot read the hold state, it does nothing.
3. One routine per project, on the coordinator or owner, every 30 minutes or slower, missed runs skipped.
4. It wakes one bot, once per stop. If the same stop comes back, it tells the PO instead of trying again.
5. No new bot, service, token or database for it.
6. Count useful recoveries. Two weeks without one: remove it.

The weak point is known: a state says what a bot is doing, not whether the PO still wants the work done. That is why
the state note has to be right.

## When spending rises

First ask whether only the counting changed. OpenBot counts more completely with each version (since 0.96.9 the subagents of
OpenCode, under the model that did the work) and does not correct old records. Do not compare across an update as if nothing
had changed; note the version next to each number.

Then look in this order and stop at the first real cause. Change one thing, then compare the same kind of batch.

1. **Coordination:** many turns of the coordinator per delivery, confirmations, status rounds.
2. **Routines** that wake a model and find nothing.
3. **Long chats:** old conversation read again on every turn. New chat per batch.
4. **Batches too small,** or the full test suite running on every tweak.
5. **Repeated review** of the same version, or of cosmetic changes.
6. **Always-loaded text:** long `AGENTS.md`, unused skills and connectors, old automatic memories.
7. **Rework** because the contract did not say what the PO would look at.
8. Only then, **the model or the effort**.

Separate useful work from overhead before cutting: a senior that spends and delivers is not the problem. Do not add a
bot to watch the spending. Do not add numbers that overlap (a routine and the thread it runs in). Say whether a value is
a list-price estimate, a quota or an invoice.

## Reports

A report exists so that the PO does not have to ask. The method is in
[pmo-report](../assets/agent-skills/pmo-report/pmo-report.md): one page, plain words, status first, what changed, what the PO has to
decide. `vault.mjs facts` collects the numbers without a model. If nothing changed, there is no report.

Without a PMO, the owner or coordinator writes the same page at the end of each batch, or when asked.

## Ready texts

**Batch to one bot**

```text
[PROJECT] | [ID rev] | for [bot]
Objective: [result the PO will notice] (serves [OBJ-n]).
Start from: [version or path].
You may change: [what]. Leave alone: [what].
Done when: [check] with [evidence].
Limits: two attempts at the same problem, [time or spending]. On reaching one, save where you are and report.
Technical choices inside this scope are yours. Scope, money, publishing and deleting are the PO's.
While working, run only the checks of the part you change. Run the full suite once, on the final version.
Answer once at the end: version, evidence, what you did not check, next step. No progress messages.
```

**Whole batch to a coordinator**

```text
[PROJECT] | batch [n] approved by [PO] on [date]
Tasks: [up to three related tasks, with IDs]. Together they deliver: [what the PO will see].
Give each task to one owner with its contract. Keep dependent steps with the same bot.
Do not build, test or rewrite. Wait for replies; do not ask for status.
Close the batch when [validator or acceptance] has passed on one final version.
Then update the state note, give me one summary, and stop.
```

**Independent review**

```text
Review [artefact, exact version] against [C03 and the task's "done when"].
Work read-only, in this fresh chat. Reproduce the main case and one case that could prove it wrong.
For each criterion answer PASS, FAIL, BLOCKED, NOT VERIFIED or NOT APPLICABLE, with evidence.
For a failure, give the smallest example and its effect on the user. Do not fix anything.
Do not add requirements. If something outside the scope worries you, one line at the end.
```

**Routine**

```text
Each run stands alone; do not rely on earlier messages.
Read [source] since [last confirmed point, in this file]. If you cannot read it, report a failure and keep the point.
If the project is on hold, or nothing changed, end with routine_no_update.
If something changed: [what to produce], save it in [path], store the new point, and tell the PO only if [condition].
Send nothing outside the project.
```

**HOLD**

```text
HOLD for [PROJECT]. Give out no more work. Stop what is running safely and keep partial work.
Pause the routines and check that none is running. No tests, builds, backups or clean-up.
Write in the state note: what was running, last safe point, what you could not stop.
Answer with that list. HOLD stays, also after a restart, until I write RESUME.
```

**RESUME**

```text
RESUME [PROJECT], only [batch or scope]. Read the state note and the last deliveries.
Check what already took effect before repeating anything. Do not redo finished work or reopen decisions.
Continue the first unfinished step. Turn on only these routines: [names or none].
When the batch is done, deliver and wait.
```

**New chat after a batch**

```text
Continue [PROJECT] from [path of the map]. Do not use old chats.
Tell me in five lines: rule that applies, last accepted delivery, what is open, next step, what you will not touch.
Cite the note for each one. Then wait.
```

**Proposal outside the scope**

```text
Outside the scope, not done: [idea in one sentence].
Helps [objective] because [reason]. Costs about [effort]. If we do nothing: [consequence].
My recommendation: [do, later, or no]. Your decision, [PO].
```
