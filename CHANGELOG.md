# Changelog

## 1.4.1 (2026-12-27)

- The README now says plainly that the skill works with the AI you already use, and how to install it in Codex, Gemini CLI,
  Cursor, Claude Code and others. The skill itself works as before.

## 1.4.0 (2026-12-27)

- New optional opening question, before the interview: tell in free text everything you already decided or have in mind.
  The text is kept word for word and split into numbered items, such as decision, limit, idea, fact and open point. Once you
  confirm the table, each one goes to its place in the vault.
- The interview follows from that text. It skips what is settled, asks first about what does not fit together, and gets
  shorter the more you already know.

## 1.3.0 (2026-12-27)

Brings in what OpenBot 0.96.8 and 0.96.9 changed.

- New rules against losing work: evidence is saved outside OpenBot, "Delete history" is not a way to save tokens, and nobody
  compacts by hand, removes a Claude account or updates OpenBot while work runs.
- A bot that waits for its usage limit is no longer taken for a free or stopped one, so its task is not done twice.
- Routines: work done only in part is reported as a failure, and "Succeeded" is not acceptance.
- Costs: a rise after an update can be more complete counting.
- Fixed: with OpenBot 0.96.9, `openbot-setup.mjs` could miss the configurator's answer when OpenBot let it continue the task.
- `preflight.mjs` shows since when a bot works and how many messages wait, and prefers OpenBot 0.96.9.

## 1.2.0 (2026-12-27)

First public version.

- Interview, team design, OpenBot setup and an optional Obsidian vault, in six languages.
- Small later changes (names, model, effort, existing routines) go straight through `openbot-cli`, without a model, when
  scripts reach the bot.
- Read in OpenBot 0.96.5 and compared up to 0.96.8.
