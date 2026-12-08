---
name: plan-day
description: Plan the day with the person and write the list the today-pane shows. Pulls meetings and fixed appointments from their calendar and open work from the sources set up by today-pane:setup (Jira, Trello, markdown task files, and others), plus unfinished items from the last list. Proposes a prioritized short list, agrees it with the person, then writes today.md. Plans today, or tomorrow when asked at the end of the day. Use for "plan my day", "what's on my list today", "what should I do today", "plan tomorrow", "make today's list", "replan", or the first session of a morning.
---

# Plan the day

You pull everything that might need doing today, work out with the person what actually gets done, and write it to the list file the today-pane shows. **The person decides what's on the list.** You do the gathering, sorting, and writing.

## 0. Which day

Plan **today** unless the person asks for tomorrow ("plan tomorrow", "set up tomorrow's list"), or it's evening and they say "my list" meaning the next workday. Ask if you can't tell. Everything below uses the **planned day**: its calendar, its due dates, and its date in the heading.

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
- **Calendar (always):** every meeting and fixed appointment on the planned day, from the calendars in `sources.md`. Each one gets **its own timed item**, `- [ ] 9:30 Standup`, never several events packed into one line. Skip declined events and follow the person's calendar rules. Put each event under the section it belongs to (work or personal calendar). If no calendar is connected, ask: "Any meetings or appointments at fixed times that day?"
- **Appointments in task files:** items in markdown area files with a time or date on the planned day ("dentist 12/09 2:30pm") are fixed appointments too, so treat them like calendar events.
- **Other sources:** as recorded.
- **Task sessions:** read `~/.claude/today-pane/sessions.md` if it exists. A task with a session is work in progress. Mark it in the proposal ("has a session since 12-03"), since finishing it usually beats starting something new.

If a source fails (auth expired, tool missing), note it in one line and carry on with the rest.

## 3. Propose

Show **the day's fixed schedule first** (meetings and appointments by time), then **one compact candidate list** of everything else, grouped by section, with a suggested order and a short reason where it isn't obvious. Rank roughly like this:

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

**Work blocks, only when asked.** If they ask to organize the day into blocks, fit the tasks into the gaps between fixed events. Put deep work in the longest gap, and batch small things (reviews, replies, errands) into one block. Write each block as a timed item at its start (`- [ ] 10:00 Focus: ABC-142 export timeout`), with its tasks as indented items under it, or as one-line items if they prefer.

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

- The first line is `# <Ddd MM-DD>`, the planned day's date (tomorrow's when planning tomorrow).
- Each section is a `## Name` line, in the order from the sources file.
- Each item is a single line `- [ ] text`. Keep it short enough to read in a narrow pane, about 40 characters or fewer.
- A start time goes first in the text, always with minutes (`9:30`, `14:00`, `6:15pm`; `9am` isn't recognized), and the pane draws it dimmed. Order the timed items by time within their section.
- Put a Jira key or similar id in the text so the item can be traced back. Leave URLs out; the pane can't open them.
- Order the items within each section by the agreed priority.
- Other lines (notes, blank lines) are fine; the pane ignores them.

**Planning tomorrow:** overwrite the file with tomorrow's list as usual. The pane will say "Not updated today" until the first tick of the morning; that's expected, so mention it.

**Replanning later the same day:** if the file's heading is already the planned day's date, don't wipe it. Keep every existing line, including ticked `- [x]` items, and add, remove, or reorder only what the person asked for. The pane numbers items in file order, so tell them when the numbers shift.

## 6. Wrap up

- Tell them it's written and to run `/today` if the pane isn't open. They tick items by clicking, with `/today done <n or words>`, or with the number keys after `ctrl+x tab`.
- If task sessions are on (the `## Sessions` section of `sources.md`), offer to open the first item's session: `/today-pane:work-on 1`. If they say yes, run the `today-pane:work-on` skill. Don't open sessions unasked.
- Don't update Jira, Trello, or task files unless the person asks. If they ask you to move a card or change an issue's status, confirm each change first.
- If a markdown area file has items they finished or dropped today, offer to tick or remove them there too.
