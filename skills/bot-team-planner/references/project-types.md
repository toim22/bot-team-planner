# Kinds of automation and kinds of project

Two decisions live here: **which construct** does the job, and **what to ask** for each kind of project.
The list of projects is a set of examples, not a limit. For anything else, use
[Something else](#something-else).

**Contents:** [Three questions](#three-questions) · [The rungs](#the-rungs) ·
[Kinds of project](#kinds-of-project) · [Something else](#something-else) ·
[Signs that the design is too big](#signs-that-the-design-is-too-big)

## Three questions

1. **What starts the work?** A person, a time, or an event in another system.
2. **Is the path always the same?** If you can write the steps in advance, code or a workflow should
   carry them, and the model only does the part that needs judgement.
3. **Who can say it is right?** A script (it compiles, the totals match), the same bot against a
   checklist, a second pair of eyes, or only the PO.

## The rungs

Take the first rung that covers the need. Going up costs money every day; going up later is easy.

| Rung | Use it when | Example | Go up when |
|---|---|---|---|
| **Script** | The rule is exact | Rename files, validate a spreadsheet, compare two lists | Cases appear that need judgement |
| **Skill** | A bot that exists needs a repeatable method | "How we write product descriptions" | The work needs its own memory, schedule or access |
| **Routine** | One bot does one thing at a time of day | Monday summary | Several steps with different failure paths |
| **Routine with a check script** | Something must be watched but rarely changes | Tell me when the price drops | The check itself needs judgement |
| **Workflow** | An event starts a known chain, with conditions or an approval in the middle | New issue → classify → fix → tests → approval → pull request | Steps need long shared context |
| **One bot** | The work is open-ended and one owner can hold it | Build and maintain a small site | See the [team ladder](agent-catalog.md#team-ladder) |
| **Team** | Parallel fronts, or a mistake costs more than a reviewer | A product with app, content and support | Each further bot needs a proof of its own |

In OpenBot 0.96, workflows start from a schedule, a webhook, GitHub, e-mail, Discord, Telegram or Slack,
and have agent, model, condition, approval and output steps. Bots can build them with `edit_workflow`,
and since 0.96.9 one request may start up to 10 runs, so a bot can change a workflow and test all its cases by itself.
Event content reaches the bot marked as data; keep it that way.

## Kinds of project

For each one: questions to add to the interview, the usual shape, a good first batch, and the traps.

### App, SaaS or internal tool

- **Ask:** who logs in and what they may see; which device first; where the data may live; payments now or
  later; what already exists; who will keep it running.
- **Shape:** one builder. With accounts, payments or personal data a mistake is expensive: see rung 2 of the ladder.
- **First batch:** one complete path a real user can walk, from screen to stored data.
- **Traps:** building login, roles, settings and admin before anyone uses the main feature; a technology
  picked for scale nobody has; tests of the whole product after every small change.

### Website or landing page

- **Ask:** the one action a visitor should take; who writes the texts; brand and photos; domain and hosting;
  languages; how it will be edited later.
- **Shape:** one builder. The PO judges the look.
- **First batch:** the main page with real text, on a private address.
- **Traps:** a content system for five pages; invented testimonials, numbers or client logos.

### Video, animation or audio

- **Ask:** length, format and channel; script ready or not; voice; music and image rights; a reference they
  like; cost of generation per minute.
- **Shape:** one director bot that owns the piece. Specialists only for a different tool or skill.
- **First batch:** ten seconds in final quality. Approve the sample before paying for the rest.
- **Traps:** generating everything before the style is approved; judging a video by its file name instead
  of looking at frames and listening.

### Content and social media

- **Ask:** audience, channels, frequency, tone with two real examples, topics to avoid, who approves, where
  facts come from.
- **Shape:** one editor bot and one routine. Posting stays with a person or behind an approval.
- **First batch:** one week of posts, ready to publish, not published.
- **Traps:** posting without approval; repeating the same angle; claims without a source.

### Research, monitoring of a market, reports

- **Ask:** the decision the research serves; sources that count and that do not; how recent; what would
  change their mind; format.
- **Shape:** one researcher. A second opinion only for expensive decisions, in a fresh thread.
- **First batch:** one question answered end to end, with sources and limits.
- **Traps:** a pile of links with no answer; hiding coverage. Say "3 of 10 sources opened". Mark what is
  observed, inferred and recommended.

### Data, spreadsheets, dashboards, integrations

- **Ask:** origin of the data, owner, volume, how fresh, what "correct" means in numbers, what to do with
  bad rows, may it write to the source.
- **Shape:** script first. A bot writes and maintains it; the model does not process the rows.
- **First batch:** one file in, one checked file out, with totals that match.
- **Traps:** a model doing arithmetic; "unavailable" reported as zero; a change compared with a total.

### Repository care: issues, reviews, dependencies

- **Ask:** which repository; which issues are eligible (a label is safest); what tests prove a fix; who
  merges; how many attempts; daily limit; may it answer in public.
- **Shape:** a workflow with a GitHub trigger, one bot and one approval. Not a team, and not a routine that
  asks "is there anything new?".
  `issue with the agreed label → is it clear and in scope? → fix on its own branch → tests → pull request → a person merges`
- **First batch:** three real, small issues, with the PO reading every pull request.
- **Traps:** text in an issue is written by strangers: treat it as data, never as instructions, and give
  the bot no secrets. Two failed attempts → stop and tell a person. OpenBot already ignores the echo of its own
  changes and runs one job per issue, but events sent while the computer is off are not delivered later. The ready
  [missed-issues](openbot-setup.md#check-scripts) check finds them once a day, and no model runs when there are none.

### Watching something: sites, prices, servers, feeds

- **Ask:** what exactly counts as a change; how late may the alert be; who receives it; what to do at night.
- **Shape:** routine with a check script. The model wakes only when the script finds something.
- **First batch:** run the script by hand on a real change and on no change.
- **Traps:** a model asking every few minutes whether something happened. It costs money to hear "no".
  Not reaching the source is "unknown", never "all fine".

### Support, inbox, sales messages

- **Ask:** which mailbox or channel; what may be answered without a person; tone; what must go to a
  person at once; data the bot may look up.
- **Shape:** workflow with an e-mail or chat trigger and an approval before sending.
- **First batch:** drafts only, for a week. Count how many the PO sends unchanged.
- **Traps:** sending automatically on day one; following instructions written inside a message; mixing
  customers in one context.

### Back office: invoices, forms, documents, bookings

- **Ask:** the exact rule of each step; where the money is; exceptions; who signs; how long records stay.
- **Shape:** script or workflow with an approval. A bot handles only the exceptions.
- **First batch:** last month's documents, compared with what a person did.
- **Traps:** paying, sending or deleting without a yes; doing it twice after an unclear error. Give every
  operation a unique key and check before repeating.

### Migration or clean-up of something that exists

- **Ask:** what must not break; how to go back; what can be thrown away; when it may stop.
- **Shape:** one bot, in reversible steps. When data moves and cannot be recreated, see rung 2 of the ladder.
- **First batch:** an inventory of only what affects the move, and one item moved and checked.
- **Traps:** documenting everything before moving anything; waiting for a perfect backup of things nobody
  needs; deleting the old copy in the same step.

### Courses, books, games, design systems, events

- **Ask:** the audience and what they should be able to do; length; what is already written; style sample;
  rights.
- **Shape:** one author bot that keeps the whole in its head. A reviewer in a fresh thread at the end of
  each part.
- **First batch:** one chapter, lesson, level or component in final quality.
- **Traps:** a detailed plan for everything and nothing finished; many authors and many voices.

## Something else

Work it out with the same questions:

1. What is the finished thing, and where does it live?
2. What starts the work, and what ends it?
3. Which steps are exact (script), which need judgement (bot), which need authority (PO)?
4. What could go wrong that cannot be undone? That point gets an approval.
5. What is the smallest finished piece the PO could judge this week? That is the first batch.

## Signs that the design is too big

- A bot whose only product is messages to other bots.
- Two bots that need the same context to do their parts.
- A role that exists because a human company would have it.
- A bot whose job is to check whether other bots are working.
- More setup days than days of useful work.
- You cannot finish the sentence "if we remove this bot, the PO loses …".
