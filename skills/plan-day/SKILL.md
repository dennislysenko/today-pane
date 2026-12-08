---
name: plan-day
description: Plan today with the person and write the list the today-pane shows. Pulls open work from the sources set up by today-pane:setup (Jira, Trello, markdown task files, calendar, and others) plus yesterday's unfinished items, proposes a prioritized short list, agrees it with the person, then writes today.md. Use for "plan my day", "what should I do today", "make today's list", "replan", or the first session of a morning.
---

# Plan the day

You pull everything that might need doing today, work out with the person what actually gets done, and write it to the list file the today-pane shows. **The person decides what's on the list.** You do the gathering, sorting, and writing.

## 1. Read the setup

Read `~/.claude/today-pane/sources.md`. If it doesn't exist, say so and run the `today-pane:setup` skill first (or offer to do a quick one-off plan from what the person tells you).

It gives you:

- the **list file** (default `~/dev/tasks/today.md`). If `~/.claude/settings.json` has a `pluginConfigs` entry starting with `today-pane` with an `options.listPath`, that path wins, because it's what the pane reads.
- the **sections** for today's list,
- the person's **planning notes**,
- **one section per source**, saying how to pull it.

If a source's status says "not connected yet", check whether its tools are available now. If they are, mention that the person can run setup again to finish connecting it. Otherwise skip it and say it was skipped.

## 2. Gather (in parallel where you can)

Pull from every source as its section says. Read only; change nothing in the tools.

- **Carry-over:** read the current list file. Unchecked `- [ ]` items from an earlier day are candidates. Checked ones are done, so leave them out.
- **Jira:** run each recorded query. Keep the key, summary, status, priority, due date, and sprint.
- **Trello:** cards from the recorded boards and lists, or assigned cards. Keep the name, list, due date, and labels.
- **Markdown task files:** open `- [ ]` items, mainly under `## Next`. Also include anything with a due date today or earlier, and `## Waiting` items worth a nudge.
- **Calendar:** today's events, as timed items.
- **Other sources:** as recorded.
- **Task sessions:** read `~/.claude/today-pane/sessions.md` if it exists. A task with a session is work in progress. Mark it in the proposal ("has a session since 12-03"), since finishing it usually beats starting something new.

If a source fails (auth expired, tool missing), note it in one line and carry on with the rest.

## 3. Propose

Show **one compact candidate list**, grouped by section, with a suggested order and a short reason where it isn't obvious. Rank roughly like this:

1. Fixed-time things today: meetings, calls, deadlines.
2. Things other people are blocked on: reviews, "Needs Feedback" or QA items, questions waiting for an answer.
3. Overdue or due-today items.
4. In-progress work, to finish before starting something new.
5. The most important next item per project or area.
6. Everything else: listed below a line as "not today unless you say so".

Aim for a list that fits the day. Usually that's 5–9 items, since the pane gives the first nine items number keys. Respect the planning notes (for example "max 6 items" or "meetings first").

## 4. Agree it with the person

Ask, in one message:

- what they must get done today that's not in the tools,
- how much time they have (meetings, half day, focus block),
- whether to add, drop, or reorder anything.

Revise and show the list again. Repeat until they say it's good. Keep each round short, and don't re-explain items they've already seen.

## 5. Write the list

Overwrite the list file with today's list in this format:

```markdown
# Tue 12-08

## Work
- [ ] 9:30 Standup
- [ ] ABC-142 Fix the export timeout (In Progress)
- [ ] Review ABC-139 for QA: waiting on you
- [ ] Trello: Draft the onboarding email

## Personal
- [ ] 12:30 Dentist
- [ ] Renew the car registration
```

Rules the pane depends on:

- The first line is `# <Ddd MM-DD>`, today's date.
- Each section is a `## Name` line, in the order from the sources file.
- Each item is a single line `- [ ] text`. Keep it short enough to read in a narrow pane, about 40 characters or fewer.
- A start time goes first in the text (`9:30`, `14:00`, `6:15pm`); the pane draws it dimmed.
- Put a Jira key or similar id in the text so the item can be traced back. Leave URLs out; the pane can't open them.
- Order the items within each section by the agreed priority.
- Other lines (notes, blank lines) are fine; the pane ignores them.

**Replanning later the same day:** if the file's heading is already today's date, don't wipe it. Keep every existing line, including ticked `- [x]` items, and add, remove, or reorder only what the person asked for. The pane numbers items in file order, so tell them when the numbers shift.

## 6. Wrap up

- Tell them it's written and to run `/today` if the pane isn't open. They tick items by clicking, with `/today done <n or words>`, or with the number keys after `ctrl+x tab`.
- If task sessions are on (the `## Sessions` section of `sources.md`), offer to open the first item's session: `/today-pane:work-on 1`. If they say yes, run the `today-pane:work-on` skill. Don't open sessions unasked.
- Don't update Jira, Trello, or task files unless the person asks. If they ask you to move a card or change an issue's status, confirm each change first.
- If a markdown area file has items they finished or dropped today, offer to tick or remove them there too.
