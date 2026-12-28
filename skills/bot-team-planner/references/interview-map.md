# Interview map

What must be settled before you can design a team, in an order that respects dependencies. `grilling`
sets the pace (whole frontier, one recommended answer per question, wait). This file only makes sure
nothing important is forgotten and nothing irrelevant is asked.

**Contents:** [Before the first round](#before-the-first-round) ·
[The opening question](#the-opening-question) · [Topics](#topics) ·
[Rounds](#rounds) · [Question bank](#question-bank) · [Summary gate](#summary-gate) ·
[Saving](#saving) · [Difficult answers](#difficult-answers) · [When to stop](#when-to-stop)

## Before the first round

Look these up; never ask the PO for them:

- `scripts/preflight.mjs`: OpenBot version and folder, bots that scripts can reach, Obsidian and its
  known vaults, today's date and time zone.
- Models with their IDs, quota left, bots and sections. Inside OpenBot: `list_models`, `read_usage`, `list_agents`,
  `list_sections`. From outside: `scripts/openbot-setup.mjs look`. `unavailable` means unknown, not zero. When it reaches
  no bot, it prints what the PO has to paste and switch on for the configurator: send that with round 1, not with the
  opening question. Until you have
  an answer, plan with levels ("economical", "strong") and fill the IDs in later.
- Files the PO pointed to: read them and turn them into "I found this, is it still right?" questions.
- An existing project folder in the vault. If there is one, this is a resume, not a new interview.

## The opening question

Before round 1, ask one thing, alone, and wait for the answer. The PO often has half the project in their head, and what they
write decides which questions are still worth asking. In their language, something like:

> Before I start asking: tell me, in your own words and any order, everything you already have in mind or decided. What it
> should do, technology, architecture, design, budget, deadlines, what you do not want, what already exists. You can also
> paste notes or point me to files. It is optional: if you have nothing yet, say "skip" and we start with the questions.

Ask it as an open question in the chat, not as a form with options. If their request already told a lot, say in two lines what
you took from it and ask only for the rest. "Skip" is a complete answer: go to round 1. Never insist, and leave the question out
when you resume a project or change something in it.

**1. Keep the text.** It is the first interview note (`LJ-Q01`), word for word, under "Questions and answers". Until the vault
exists, keep it in a temporary file outside the project and save it right after `init`. Take passwords and keys out first, write
"[removed]" there, and tell the PO. Files they pointed to stay where they are; the note links to them.

**2. Split it into items.** One item says one thing. Number them `B1`, `B2`… and say how sure the PO was, because an idea told
with enthusiasm is not a decision:

| Kind | How to recognise it | Where it goes after the PO confirms |
|---|---|---|
| Decision | "It will be", "we chose", "never" | Canon: the standing note it belongs to (C01 to C05), or a note of its own for a technical or architecture choice |
| Limit | Money, deadline, law, hosting, "it has to run on…" | Canon, C01 or C02 |
| Preference | "I would like", "maybe", "I was thinking of" | Nowhere yet. It becomes your recommended answer in the round that asks about it |
| Fact | What exists today: product, data, accounts, files | Look it up when you can. Work, `Documents`, when somebody will need it again |
| Later | "One day", "in the future", outside the smallest version | Out of scope in C01, and a proposal in Work if it is worth keeping |
| Work to do | "Somebody has to import the photos" | The plan. It becomes a task when the plan is approved |
| Term | A word they use with a meaning of its own | Canon glossary |
| Reference | Link, book, competitor, example | Corpus, `Sources`, when it supports a decision |
| Open or contradictory | "I don't know", or two things that cannot both hold | State note, and a question in the next round |

Each item goes to one place; elsewhere, link to it. Write only what they said. What you conclude from it is a question, never an
item, and so is a sentence that can be read in two ways ("they publish": people or bots?). An item that breaks one of this
skill's limits (a bot that spends or publishes alone, seven bots from the start) stays in `LJ-Q01` and in the state note as they
said it. It enters Canon only after you talked about it in its round, because bots obey Canon at once.

**3. Show the reading, together with round 1.** One table: item, what you understood, kind, and what it settles, in plain
words. Codes like `T06` are for you, not for the PO. The first question of the round is whether the table is right. Then come
only the questions that are still open. The text should make this round shorter: eight questions at most, and details of the
product wait for the next one.

```markdown
**What I understood from your text**

| # | You said | I read it as | Settles |
|---|---|---|---|
| B1 | "it has to be in Next.js, we already pay Vercel" | Decision: Next.js on Vercel | Technology |
| B2 | "maybe a loyalty program" | Idea, not decided | I will ask |
| B3 | "launch in March" and "no rush" | These two do not fit together | I will ask |

1. Is this table right? Tell me which line to correct.
2. …
```

Nothing from the text enters Canon before that yes. After it: `set --id LJ-Q01 --status confirmed`, write the decisions with
`--approval-ref "LJ-Q01"`, and add to `LJ-Q01` the table with one more column, the note where each item ended up. Edit that file
directly, then run `set --id LJ-Q01 --status confirmed --revision <the one you read>`. So no idea gets lost, and anybody can go
back from a rule to the PO's own words. If they correct a line, only the questions that depended on it change. A text of many
pages goes in groups (product, technology, operation), with the decisions first.

**4. Let it steer the interview.**

| The text shows | Do this |
|---|---|
| A topic is settled | Do not ask it again. It appears in the summary as "you already said" |
| A topic is half settled | Ask only for the missing half |
| Two things contradict each other | Ask that first: later answers depend on it |
| Technology or architecture is decided | Skip "which one", ask only what the decision leaves open (T23, T24), and use the words they used |
| Only the business side, no technology | Do not ask technical questions. Recommend the simplest and move on |
| What kind of project it is | Bring its questions from [project-types.md](project-types.md) into round 2, or round 1 when there is room |
| Bots, documents or tasks already exist | Read them first: [audit.md](audit.md), or [bring the project in](obsidian-vault.md#bringing-an-existing-project-in) |
| Almost everything is settled | One round with the gaps, then the final check of the project note |
| A big vision without a first step | Start with T06, the smallest useful version. Still foggy: `wayfinder` |

However complete the text is, these always get an explicit answer, because people rarely write them down: Obsidian (T02), what
a mistake costs (T09), the spending limit (T13), what needs a yes each time (T15) and access (T17).

## Topics

"Always" topics are asked in every project. The others open only when the condition is true. Skip a
topic when the PO already answered it in their request or in the opening text: show it in the summary as "you already said".

| ID | Settle this | Why it changes the design | When |
|---|---|---|---|
| T01 | Project name, short prefix (2 to 4 letters), language of notes and reports | Names everything; keeps projects apart | Always |
| T02 | **Obsidian vault: yes or no; new or existing** | Decides where every answer is kept | Always, round 1 |
| T03 | The outcome, in one sentence, and who benefits | The scope contract hangs on it | Always, round 1 |
| T04 | What kind of project it is and what starts the work (a person, a date, an event) | Chooses script, routine, workflow, bot or team | Always, round 1 |
| T05 | What already exists: files, code, accounts, brand, bots | Reuse before creating | Always, round 1 |
| T06 | The smallest version that would already be useful | First delivery; protects against growth | Always |
| T07 | What is out of scope, even if it looks useful | What bots must refuse | Always |
| T08 | How each objective will be accepted: what the PO will look at, one good and one bad example | What the validator checks | Always |
| T09 | What a mistake costs and who would notice it | Decides on an independent validator | Always |
| T10 | Which parts can really move at the same time | Decides on a coordinator | Always |
| T11 | Deadline, how often the PO wants to look, hours when bots may work, whether the computer stays on | Routines, batch size, hosting | Always |
| T12 | AI subscriptions and API access the PO has, by name and plan only; which are shared with other work; whether paid extra usage is allowed | Model choice and limits | Always |
| T13 | Spending limit and what happens when it is reached | Cost gates | Always |
| T14 | Decisions only the PO makes | Authority of every bot | Always |
| T15 | Actions outside the project: publish, deploy, send, post, buy, delete | Approval points | Always |
| T16 | Sensitive data or licensed material, and which providers may see it | Models, connectors, separate vault | Always |
| T17 | Access of the bots: Full access (default) or restricted | Applied to every bot | Always, once |
| T18 | Approved list of backup models | Work continues at a limit without asking | Always |
| T19 | Where tasks live | One home per task | Always |
| T20 | Vault backup | Nothing is copied or pushed without a yes | If T02 is yes |
| T21 | Report bot (PMO): yes or no, how often | Optional bot | Always |
| T22 | Personal use or for work | OpenBot license | Always, once per PO |
| T23 | Architecture and technology: what is fixed, what is free | Builder's rules | If something is built |
| T24 | Repository rules: branches, who merges, who deploys, co-author line in commits | Builder and validator rules | If there is code |
| T25 | Questions for this kind of project | See [project-types.md](project-types.md) | By type |
| T26 | Configurator: does one exist, and which model | One per computer; without it, nothing can be applied from outside | If none is recorded |
| T27 | Team that already runs: what to keep, what hurts | Use [audit.md](audit.md) first | If bots exist |

## Rounds

The frontier decides what each round holds. After the [opening question](#the-opening-question), this is the path it usually
takes. A good opening text makes it shorter:

1. **Frame**: T01 to T05, T22, and T26 when you work from outside and there is no configurator. Nothing else makes sense
   before these. Create the project folder as soon as they are answered.
2. **Contract**: T06 to T10. Ends with the outcome, objectives, limits and risk clear.
3. **Means**: T11 to T18, T23, T24. How the work runs and what it may cost.
4. **Type**: T25 and whatever the earlier answers opened.
5. **Operation**: T19 to T21, T26. Often fits in round 3 for small projects.

A small project usually closes in three rounds. A round that only polishes wording is a sign that you
should stop. If a round shows that several answers depend on facts nobody has yet, switch to
`wayfinder` for that part instead of guessing.

## Question bank

Word each question for this project; never paste this table at the PO. Each one goes out with your
recommendation, worded so that "yes" accepts it. Recommended starting points:

| ID | Ask something like | Recommend, unless their answers point elsewhere |
|---|---|---|
| T02 | "Do you want to keep all the knowledge of this project in an Obsidian vault? I create the folders, the notes and the dashboard; you only open the folder in Obsidian once." Options: yes, new vault · yes, in the vault I already have · no, plain folders | Yes. In the existing vault when the same people may see all of it; a new vault when clients or confidentiality differ |
| T03 | "When this is finished, what will be different, and for whom?" | A one-sentence draft of what you understood |
| T04 | "What should make the work start: you asking, a day or time, or something that happens (an e-mail, a new issue, a file)?" | The one their description implies |
| T06 | "If we could deliver only one thing in the first week, what would already be worth using?" | The thinnest slice that reaches a real user |
| T07 | "These things are tempting but I would leave out: … Agree?" | Name three concrete exclusions. AI teams grow scope by themselves; an empty list fails to stop them |
| T08 | "How will you check that it is right? Show me one example you like and one you do not." | A check the PO can do in under five minutes. Say that an example is an illustration, not the goal |
| T09 | "If a bot gets this wrong and nobody notices for a day, what happens?" | Validator only when the answer involves money, customers, data loss, legal exposure or publication |
| T10 | "Can these parts move at the same time without waiting for each other?" | No, for a first version |
| T11 | "Is this computer on all day?" | Work while it is on. Suggest a hosted OpenBot only if events must be handled at any hour |
| T12 | "Which AI subscriptions or API accounts do you already pay for? Only names and plans, never keys. Is any of them also used for something else?" | Use what they already pay for; paid extra usage off, which they switch in the provider's account |
| T13 | "What is the most you want to spend in a month? And how much of your subscription should stay free for yourself?" | Subscription: the bots warn below 20% left and stop at 10%. API account: a monthly limit at the provider itself, because nothing else really stops the spending |
| T14 | "I will always bring these decisions to you: scope, acceptance, money, publishing or sending, deleting, access, and models outside the approved list. Everything else the bots decide and report. Right?" | That list |
| T15 | "May the bots do any of this alone: publish, deploy, send messages, buy?" | Each one needs a yes at the time, until a pilot is accepted |
| T17 | "The bots work with Full access to this computer and follow the rules in the vault. Keep it like that, or limit writing to their own folders?" | Full access. Ask once, record, do not raise it again, also not as a reminder that a written rule is not a lock |
| T18 | "If a model reaches its limit, may bots continue on this list, in this order, without asking you?" | Yes, with models of equal or lower cost, automatic, and recorded when it happens |
| T19 | "Tasks live in the vault, with almost everything else. Is that fine, or do you prefer a tool you already use?" For code, also: "Do you want written specifications (OpenSpec) for large changes?" | The vault. Issues that people open on GitHub stay there, and the vault links to them without copying. One home per task, never two. Specifications only for large or risky changes |
| T20 | "The vault stays on this computer, and every change also goes to a private GitHub repository. Shall I create it, in which account, and with which name?" Without a GitHub account: only the local version history, a tool they already use, or nothing for now | Yes. Their answer is the yes to send the notes out of this computer, so the interview has to include it |
| T21 | "Do you want a cheap bot that writes a one-page report and handles small office tasks, or do you prefer to ask when you want to know?" | No for one bot; yes when three or more bots run or the PO will be away |
| T22 | "Is this personal or for work?" | Say once that OpenBot's free license covers noncommercial use and that work use needs a paid plan |
| T23 | "Is any technology already fixed? If not, I choose the simplest that does the job." | The PO decides constraints (cost, hosting, data location), not frameworks |
| T24 | "Who merges and who publishes?" and "OpenBot adds a co-author line to commits made by bots. Keep it or turn it off?" | PO merges until the pilot is accepted. Co-author line: their choice, applied by you |
| T26 | "One small bot will do all the configuring for you, in every project. I suggest the cheapest model that can use tools reliably. Which of these?" | One configurator per computer, model changeable at any time |

Money and model answers get out of date. Record them with the date.

## Summary gate

After every round, before the next one:

1. Save the raw answers (see below).
2. Show a table: what was asked, what they answered, what you will record. Mark open points.
3. Ask: **everything correct**, or **adjust an answer**.
4. If they adjust, reopen only what depends on that answer, then show the changed lines again.
5. After the yes, record the decisions and only then compute the next frontier.

```markdown
**Round 2: please check**

| # | I asked | You answered | I will record |
|---|---|---|---|
| 6 | Smallest useful version | Catalogue and order by WhatsApp | Objective OBJ-1 |
| 7 | Out of scope | Online payment, customer login | Out of scope in LJ-C01 |
| 8 | What a mistake costs | "not sure" | Open. Holds only the validator decision |

Is everything correct, or do you want to adjust an answer?
```

An adjusted answer is normal work, not a failure. Never argue for the old one.

## Saving

| Moment | Where | What |
|---|---|---|
| The opening text arrives | Work, interview folder, first note | The text word for word, then its items and where each one went |
| An answer arrives | Work, interview folder, one note per round | Question, answer in the PO's own words, your recommendation, date |
| The PO confirms the round | Same note | "Confirmed by … on …", with the words they used; then `set --id LJ-Q02 --status confirmed` |
| A decision is confirmed | Canon | In the standing note it belongs to, C01 to C05: `new --id C02` the first time, `revise` in a later round. Any other decision gets a note of its own. Always with `approved_by`, `approved_on` and a link to the round |
| A term is settled | Canon glossary | One line, with words to avoid |
| Something stays open | State note | The question, what it blocks, who can answer |
| An idea outside the scope | Work, proposals | Two lines. It does not enter the plan |

If a session ends early, the state note must be enough to continue without asking anything again.

## Difficult answers

- **"You decide."** That is a delegation, not silence. Take your recommendation and record "delegated by
  the PO". Do not accept it for money, publishing, deleting or access.
- **"I don't know."** Offer two or three concrete options with consequences. Still unknown: record it as
  open and say what it holds back. If another person knows, use `to-questionnaire`.
- **No answer, or a form that timed out.** Nothing was approved. Stop, save, and leave the topic open.
- **Contradiction with an earlier answer.** Show both and ask which one holds. Do not choose.
- **The PO asks for more than the objective needs.** Say in one sentence what it would add in bots, cost
  or time, and offer the smaller version. If they still want it, it is their call: record and do it.
- **The PO is in a hurry.** Use what the opening text settled, ask T02, T03, T06, T07, T09, T12, T13 and T15, recommend the rest in one
  block, and get one yes for that block.

## When to stop

Stop when no open question could change the bots, the scope, the cost or the risk. Details that a bot can
settle within its limits belong to the bot. Then show the project note (outcome, objectives,
acceptance, out of scope, limits) and ask the PO to confirm that you understood each other. Nothing is
created in OpenBot before that yes.
