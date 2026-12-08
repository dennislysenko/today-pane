---
name: work-on
description: Give each task its own long-lived Claude Code session and come back to it. Starts or resumes the session tied to a task (a Jira issue, a Trello card, an item on today's list) in that project's folder, in a new terminal window or tab, with or without Remote Control. Also links the current session to a task and lists the task sessions. Use for "work on 3", "start ABC-142", "resume the export bug", "pick up where I left off on X", "open X with remote control", "link this session to ABC-142", or "which tasks have sessions".
---

# Work on a task in its own session

Each task gets **one session that lives as long as the task**. You come back to it the next day with all its context, instead of starting cold or piling every task into one chat. This skill keeps the links between tasks and sessions, and opens the right session in the right folder.

Files (all under `~/.claude/today-pane/`):

- `sources.md`: from setup. Its `## Sessions` section holds the preferences (terminal, Remote Control) and maps projects to code folders.
- `sessions.md`: the links, one row per task. You create it on first use.

The launcher is `open-session.sh` in this skill's base directory. Run `<base dir>/open-session.sh --help` for its flags.

## sessions.md

```markdown
# Task sessions

| Task | Title | Folder | Session | Started |
|---|---|---|---|---|
| ABC-142 | Fix the export timeout | ~/code/portal | 0b6c1f0e-4f7a-4c8e-9a51-2d0f6a7b9e11 | 2026-12-08 |
| Trello 5f2a9c | Draft the onboarding email | ~/docs/marketing | 8d2e… | 2026-12-03 |
| Personal: Renew the car registration | Renew the car registration | ~ | 41a7… | 2026-12-08 |
```

**Task** is the task's key: the Jira key, `Trello <short id>`, or `<Area>: <item text>` for a markdown item with no id. Match tasks by key first, then by title words. Edit rows in place; never rewrite the whole file from an old copy.

## Resolve which task

The person may name the task:

- **by today's list number** (`work on 3`): read the list file (path in `sources.md`, or the `listPath` option, default `~/dev/tasks/today.md`). Number its checklist lines from 1 in file order, done ones included, the way the pane does. Take the key from the item's text, for example `ABC-142`.
- **by key or words** (`ABC-142`, `the export bug`): look in `sessions.md` first, then today's list, then the sources.
- If it's ambiguous, show the matches and ask.

## Start or resume

1. **Find its row** in `sessions.md`.
2. **Folder:**
   - If the row has one, use it.
   - Otherwise use the folder `sources.md` maps the task's project to (Jira project key, Trello board, or markdown area).
   - Otherwise ask the person, and offer to save the answer as a mapping.
   - A task that isn't about code (an errand, an email) can run in `~` or any folder they like.
3. **Remote Control:** the `Remote Control` preference in `sources.md` is `always`, `never` or `ask`. The person's words win either way: "with remote control" turns it on and "without" turns it off. When the preference is `ask` and they didn't say, ask with a yes/no question. Remote Control lets them continue the session from the Claude mobile app or claude.ai/code, and it needs Claude Code signed in with a claude.ai account.
4. **If the row's session is this session** (compare with `echo $CLAUDE_CODE_SESSION_ID`), just say so and carry on with the task here.
5. **Otherwise run the launcher:**

   ```sh
   <base dir>/open-session.sh --dir <folder> --id <uuid> --name "<KEY> <short title>" [--rc] [--terminal <pref>] [--prompt "<first message>"]
   ```

   - **Existing row:** pass its session id. The launcher resumes it if its transcript exists. If the transcript is gone (deleted, or made on another machine), the launcher starts a fresh session under the same id and says "starting a new session". Pass `--prompt` so it has the context again.
   - **New task:** make a new id with `uuidgen | tr A-Z a-z`, add the row to `sessions.md` **before** launching, and pass `--prompt` with the starting context, kept to a few sentences:
     > I'm starting work on ABC-142, "Fix the export timeout" (In Progress, high priority). <one-line description or acceptance criteria if you have them from Jira or Trello>. This session is linked to the task in ~/.claude/today-pane/sessions.md. Read the issue for details, then help me plan and do it.
   - **Name:** keep `--name` under about 40 characters, key first, so the session is easy to find in `claude --resume` and the Claude app.
   - **Terminal:** use the `Terminal` preference from `sources.md`: `auto` (the default; it detects iTerm, Terminal, tmux or WezTerm), a specific one, or `print`. `print` opens nothing and gives the person the command to paste. That's the only option that works everywhere, including the IDE extensions and the desktop app.
6. **Report** in one or two lines: which session, which folder, Remote Control on or off, and that it opened in a new window or tab, or the command to paste.

Never open a session on a task without the person asking, and never close or kill a session.

## Link this session to a task

"Link this session to ABC-142", or the person started a task in a session that has no row yet:

1. Get this session's id: `echo $CLAUDE_CODE_SESSION_ID`.
2. Add or update the task's row with that id, this session's folder (`pwd`) and today's date. If the row already pointed at another session, mention the old id in your reply, so they can still reach it with `claude --resume <old id>`.
3. Suggest `/rename <KEY> <short title>` so the session is easy to recognize.

## List task sessions

"Which tasks have sessions": show `sessions.md` as a short list (key, title, folder, started date). Mark the ones whose task is on today's list, and those whose task is done or closed in its source if you can check cheaply. Offer to remove the rows for finished tasks. Only remove rows; the sessions themselves stay resumable with `claude --resume`.
