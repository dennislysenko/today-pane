# today-pane

A Claude Code mod that adds a pane beside the chat in the terminal with today's to-do list. The list is one markdown file (`~/dev/tasks/today.md` unless you change it). The pane shows open and done items (done ones dimmed and struck through), a count like `4/11 done`, and follows the file as it changes.

It comes with three skills:

- **`/today-pane:setup`**: run once. It asks how you manage your work (Jira, Trello, plain markdown task files, or something else) and connects your calendar (the claude.ai Google Calendar connector is the easy route), connects and tests each source, and saves where everything lives in `~/.claude/today-pane/sources.md`.
- **`/today-pane:plan-day`**: run each morning. It pulls the day's meetings and appointments, your open work from those sources and yesterday's unfinished items, proposes a short prioritized list (in work blocks if you ask), settles it with you, and writes today's file. At the end of a day, ask it to plan tomorrow instead.
- **`/today-pane:work-on`**: gives each task its own long-lived Claude Code session in the project's folder. `/today-pane:work-on 3` or `/today-pane:work-on ABC-142` opens that task's session in a new terminal window or tab (iTerm, Terminal, tmux or WezTerm), or prints the command to paste. It resumes the session if the task already has one, so you pick up the next day with all its context. Remote Control is optional: always, never, or ask each time. You can also link the session you're in to a task. The links are kept in `~/.claude/today-pane/sessions.md`.

The pane reads that one file, and the only thing it ever writes is one checkbox character in it when you tick an item. No server, no network. Nothing runs until the pane is open; then it checks the file every 2 seconds and reads it again only when it changed.

## Install

At the prompt of a terminal session:

```
/plugin install today-pane --marketplace dennislysenko/today-pane
```

Answer `y` to add the marketplace, then pick a scope (user is the usual one). From a shell:

```
claude plugin install today-pane --marketplace dennislysenko/today-pane
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `dennislysenko/today-pane`, then Add plugin.

Then run `/today-pane:setup`, and `/today` to open the pane.

## Settings

| Option | Default | What it is |
| --- | --- | --- |
| List file (`listPath`) | `~/dev/tasks/today.md` | The checklist the pane shows. `~` is your home folder; a relative path is taken from it too. |

Change it in `/config` (the today-pane rows). `/today path` shows the file in use.

## Commands

- `/today`: open or close the pane
- `/today open`, `/today close`, `/today refresh`
- `/today list`: the list as text in the transcript
- `/today path`: which file the pane reads
- `/today done <n or words>`: tick an item by its number, or by some of its words (`/today done 3`, `/today done vet`)
- `/done <n or words>`: the same, shorter (`/done 3`)
- `/today undo <n or words>`: reopen an item

`/today done` and `/done` work whether or not the pane is open.

## Ticking from the pane

Each item is a button: click it to tick it, click again to reopen it. With the keyboard: `ctrl+x tab` moves the keys to the pane, then `1`–`9` toggle the first nine items, the arrows and Enter reach the rest, and Esc returns to the prompt.

A tick reads the file fresh and changes only that line's box, so a list another session rewrote a moment ago is never overwritten with an older copy. If the item is gone by then, nothing is written and a toast says so.

## Hiding done items

`hide done` in the header hides the items you've ticked; it reads `show done (3)` while they're hidden, and brings them back. Click it, or press `h` once `ctrl+x tab` has moved the keys to the pane. Hiding changes only what the pane draws:

- The count in the header (`4/11 done`) still counts every item.
- Items keep their numbers. With item 2 hidden, item 3 is still `3`, for its `3` key and for `/done 3`.
- Ticking an item while hiding hides it right away.
- Nothing is written to the file for it. The choice lasts for the session, through reloads.

## File format

A plain markdown checklist, written and updated with ordinary file edits (`/today-pane:plan-day` writes it in this shape):

```markdown
# Tue 12-01

## Work
- [ ] 9:30 Acme: standup
- [x] Send the invoice
- [ ] Review the map PR

## Personal
- [ ] Call the vet
- [ ] 6:15pm Gym
```

- An item is a line `- [ ] text` (open) or `- [x] text` (done). `*` or `+` work as the bullet; an indented item is drawn indented.
- A time at the start of an item (`9:30`, `14:00`, `6:15pm`) is drawn dim before the text.
- `## Name` starts a section. Sections are optional; items before any header are drawn first.
- The first `# ` line is the heading (the date is a good one). Without it the pane shows today's date.
- Every other line (notes, blank lines) is ignored by the pane and left untouched.
- Items are numbered in file order, counting every checklist line, done or not. Ticking never renumbers; adding or removing lines does.
- Keep items to one line. `**bold**` markers are dropped in the pane.

Overwrite the file each morning with the new day's list. If the file was last changed on an earlier day, the pane says `Not updated today (last change Mon 11-30)`.

## Developing

`claude plugin test .` runs the tests in `tests/`; `claude plugin validate .` checks the mod as the engine will load it. `claude --plugin-dir .` starts a session with this checkout loaded.
