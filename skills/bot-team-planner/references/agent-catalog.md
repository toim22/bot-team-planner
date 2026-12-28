# Bot catalogue

How many bots, which ones, on which model, with how much work at a time.

**Contents:** [Team ladder](#team-ladder) · [Role cards](#role-cards) ·
[Define each bot](#define-each-bot) · [Who may delegate](#who-may-delegate) ·
[Models and effort](#models-and-effort) · [Batches](#batches) · [Cost gates](#cost-gates) ·
[Where each kind of text goes](#where-each-kind-of-text-goes) · [Roles to refuse](#roles-to-refuse) ·
[Removing a bot](#removing-a-bot)

## Team ladder

Start on the first rung. Climb only for a reason you can point to in an answer or a measured result.

| Rung | Bots | Take it when |
|---|---|---|
| 0 | None: script, skill, routine or workflow | [project-types.md](project-types.md) says so |
| **1** | **One owner** | Default for every new project. It plans, does the work and checks itself against the acceptance list; the PO accepts |
| 1½ | One owner, plus a review in a fresh thread (`start_task`) | You want a second look now and then. No new bot |
| **2** | **Coordinator + executor + validator** | Fronts really run in parallel, **or** a mistake is expensive, **or** the review must be independent |
| 3 | Rung 2 plus a specialist or a junior | A front needs another skill, access or a much cheaper model, and has steady work for it |

Not reasons to climb: the project is important, the project is long, a human company would have the
role, or the bot was slow once. Every bot beyond rung 2 needs a proof of its own.

**When an independent review is the only reason** and there is a single front, show the PO two versions of rung 2 with
what each one costs: the three bots, which is the default, or owner + validator, where the owner sends the fixed version
and nobody coordinates. They choose.

Before adding any bot, pass the **delegation test**: can you write in a few lines what goes in, what
comes out and how it is checked? If not, the work is not separable yet and a second bot will cost more
than it returns. Dependent steps belong in the same conversation.

## Role cards

"Level" is explained in [Models and effort](#models-and-effort).

| Role | Owns | Never does | Woken by | Level, effort |
|---|---|---|---|---|
| **Owner** (rung 1) | The delivery, from plan to evidence | Changes scope, publishes, spends without a yes | The PO | Strong, medium |
| **Coordinator** | The batch: order, contracts, state note, questions to the PO | Builds, tests, or rewrites what others deliver; asks "how is it going?" | The PO, a delivery, a block | Economical that can plan and delegate, medium |
| **Executor** (senior) | The result of a front, integrated and working | Accepts its own high-risk work; changes the contract | A contract from the coordinator | Strong, medium |
| **Junior** | Small, exact, repetitive parts with a clear check | Decides how things should work | The coordinator; later the senior | Economical, low or medium |
| **Validator** | The verdict on a fixed version, with evidence | Fixes what it reviews; reviews a moving target; asks for "nice to have" | A finished delivery | Balanced, medium; high only for real risk |
| **Analyst or researcher** | One answered question, with sources and limits | Turns a finding into a rule | A question that blocks a decision | Balanced, medium |
| **Specialist** (design, video, data, security…) | One kind of result that needs other tools or skill | Stays on after its part is done | The front that needs it | By task |
| **PMO** (optional) | A one-page report and office errands | Coordinates, decides, changes scope or rules, builds | One routine, or the PO | Cheapest that writes clearly, low or medium |
| **Configurator** (one per computer) | Creating and adjusting bots exactly as approved | Chooses models or roles; runs on a timer; does project work | An approved order | Cheapest that uses tools reliably, low |

Notes that change results:

- **Validator verdicts** are PASS, FAIL, BLOCKED, NOT VERIFIED or NOT APPLICABLE, each with evidence, on a
  version that cannot change during the review (commit, file hash, dated copy). "Looks good" is not a
  verdict. Independence comes from a fresh context, a separate responsibility and own evidence, not from
  using another brand of model.
- **Coordinator** is where money leaks. It works on events: a delivery arrived, something is blocked, the
  batch ended. No status rounds, no thank-you messages, no summaries of summaries.
- **One owner per delivery, one writer per file.** If two bots must touch the same thing, agree the
  contract between the parts first, or do it in sequence.
- **PMO** is an intern, not a manager: report, tidy indexes, run the validator, list what is overdue,
  collect usage. It never gives orders to other bots.
- **Configurator** already exists if the vault or the preflight shows one. Reuse it. Its model can change
  whenever a cheaper suitable one appears; that is one line to the PO, not an interview.

## Define each bot

For each bot, write these in the plan note and in `plan.json`:

1. **Result it owns**, in one sentence with a verb and a finished thing.
2. **Why it exists**: the decision or measurement (`LJ-C01`, `LJ-Q02`).
3. **What it must not do**: two or three lines, specific to this project.
4. **What wakes it**: a person, a contract, an event, one routine.
5. **Model, effort, backups**, by the rules below.
6. **Access**: what the PO chose once for the project. Folders outside its workspace, if any.
7. **Remove it when**: the condition.

Names are `<PREFIX> <Role>` ("LJ Builder"), so that two projects never mix, and all bots of a project sit in
one sidebar section with the project's name. Limits: name 80 characters, title 120, description 2,000.
Keep the description under 300 characters: that is what teammates see in the list.

Also list the **roles you considered and refused**, each with one reason. It shows the PO what they are
not paying for, and it stops the next session from adding them back.

## Who may delegate

- **During the pilot:** only the coordinator gives work to other bots.
- **After the PO accepts the pilot:** a senior may give work straight to a junior inside the approved
  batch, without passing through the coordinator. It tells the coordinator once, at delivery.
- Nobody delegates scope, acceptance or anything reserved to the PO.
- A bot that receives work can refuse a contract that has no objective or no check.

## Models and effort

Never write a model name from memory. Call `list_models`, cross it with what the PO said they pay for, and
sort the candidates into three levels:

| Level | Meaning |
|---|---|
| Economical | Follows a procedure and uses tools reliably; cheapest that passes a small real test |
| Balanced | Judges and writes well; moderate price |
| Strong | Best at building in this project's field, among what the PO already pays for |

- **Effort starts at medium.** High is for a problem that failed at medium for lack of reasoning, or for a
  high-risk review. Maximum is never a default.
- **Move a model up only with proof**: two failures of the same kind that a better instruction did not fix.
  Change one thing, compare the next batch, and go back if cost per accepted delivery did not improve.
- Prefer included subscription use over paid API, and check who else shares the same quota. A quota
  shared with another project can stop both.
- Record the **effective** model, read back after the first real turn, not the requested one.
- Change a model only when the bot is idle; the change applies from its next turn.

**Backup models.** Put the approved list in `backups` in `plan.json`, first to last, each of equal or lower cost than
the main model. The setup switches it on as automatic. OpenBot accepts up to 8. A switch inside the list needs no
question and is written in the state note. With an empty list, OpenBot shows the PO a card in the chat instead of switching. If
nobody answers it, the request waits for the reset and then goes on. That is a good choice when work can wait: do not add a backup only to have one. When the
list is exhausted, the bot stops and tells the PO. Backups can spend a quota that was being saved for something else, so check
the list again when the PO adds a project.

## Batches

A batch is what one bot receives, finishes and proves before anyone looks. Its size decides more of the cost
than the model does.

**Not too small.** Every batch must leave something the PO could notice: a screen that works, a finished
article, a report that answers its question. Tiny changes (a colour, a label, a typo) wait in a list and
travel together, or ride along with the next batch. This rule was paid for: with micro-tasks, each small
edit ran the whole test suite, and testing took longer than building.

**Not too big.** During the pilot, up to **three related tasks** per batch. When two batches in a row are
accepted without rework, the next one may grow. When a batch comes back, the next one shrinks.

**Tests follow the batch.** While working, run only the checks of the part being changed. Run the complete
suite **once, at the end of the batch**, on the version that will be delivered. Run it again only if that
version changes.

**New chat for each batch.** Before closing, save the resume point in the state note: scope, current state,
version, evidence, next step. Then start a new chat ([who opens it](operations.md#new-chats)). Rereading old conversation
was over 90% of what was read in one measured project.

| Bad batch | Why | Better |
|---|---|---|
| "Change the button to blue" | Costs a full cycle for nothing visible | "Checkout page: fix the seven visual points on the list" |
| "Build the whole shop" | Cannot be judged or resumed | "A customer can find a product and send the order by WhatsApp" |
| "Improve quality" | No end | "The three failures from LJ-E04 no longer happen; evidence attached" |

## Cost gates

Set these in the plan. The numbers are starting points to adjust with the project's own data:

- **Subscription:** whoever starts batches calls `read_usage` before each one. Below 20% left, tell the PO before starting;
  at the part the PO keeps for themselves (10%), do not start. "Unavailable" is unknown, not zero.
- **API account:** the monthly limit is set at the provider, by the PO. Bots that work without a person asking get no
  amounts from `read_usage`, so a limit that exists only in a note stops nothing.
- **Paid extra usage** stays off in the provider's account unless the PO approved it. With it on, OpenBot goes on with
  credits instead of changing to the backup model.
- **Two failed attempts** at the same problem → stop and take it to a person with what was tried.
- About **30 turns** in one chat, or a turn that rereads about **5 million** cached tokens → save the resume
  point and open a new chat.
- A bot that worked for a whole batch without producing evidence → stop the batch, not just the bot.
- Judge by **cost per accepted delivery**, not by price per token: a cheap model that needs three rounds is
  not cheap.

Dollar figures shown by tools are usually estimates from list prices, not the invoice. Say so.

## Where each kind of text goes

| Text | Place | Size |
|---|---|---|
| Who this bot is, for its teammates | Description | Under 300 characters |
| Standing rules of the bot | `AGENTS.md` in its workspace | About 2,500 characters; it is reread in every session |
| Decisions, scope, acceptance | Vault, Canon | One note per rule |
| Where things stand | Vault, state note | 250 words |
| A repeatable method | Skill | As long as needed; loads only when used |
| A personal preference of the PO | Memory | One line, 500 characters at most |
| This task | The message that delegates it | Contract, with links instead of copies |
| Passwords and keys | OpenBot's Vault or the provider's sign-in | Never in any of the above |

`AGENTS.md` points to the vault instead of repeating it. One coordinator went from 25,964 characters of
instructions to 1,803 without losing a rule, because the rules moved to where they are read on demand.

## Roles to refuse

Refuse these unless an interview answer gives a concrete reason:

| Suggestion | Why not |
|---|---|
| A bot that watches other bots | Costs money to learn that nothing happened. OpenBot shows states; see [operations.md](operations.md#a-bot-that-seems-stuck) |
| Chief of staff, or a knowledge bot above all projects | Another layer that reads everything. The map and one consolidator per project do it |
| Project manager **and** PMO | One coordinates, the other reports. Small teams need neither |
| Separate planner, architect and builder | They need the same context; one bot does the three in order |
| Separate documentation bot | Whoever does the work records it |
| Two builders on the same part | Conflicts cost more than the time saved |
| A permanent specialist for a task that happens once | Use a thread, or add it and remove it after |
| A bot to approve on behalf of the PO | Authority is not delegated |

## Removing a bot

Remove or pause a bot when its front ended, when it had no real task in two weeks, when its work is always
redone by another one, or when a script now does it. Before that: its deliveries are in the vault, its
routines are paused, nobody waits for it. Deleting a bot also deletes its chats and files and cannot be undone,
so it always needs the PO's yes; moving it to an "Archived" section keeps it for a while.
