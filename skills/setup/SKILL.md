---
name: setup
description: Set up where today's to-do list comes from. Asks how the person manages their work (Jira, Trello, plain markdown task files, or something else), connects and tests each source, and writes the sources file that the plan-day skill reads every morning. Use on first install of today-pane, or when the person says "set up my task sources", "add Jira/Trello to my daily list", or "change where my today list comes from".
---

# today-pane setup

You are setting up the daily-list workflow for the person in front of you. At the end of setup they have:

1. **A sources file** at `~/.claude/today-pane/sources.md`. It says where their work lives and how to pull it, one section per source. The `plan-day` skill reads it every morning.
2. **Every source connected and tested.** For each source you have pulled their real items once, and they have confirmed the result looks right.
3. **Task sessions, on by default.** Each task can have its own long-lived Claude Code session in the project's folder, which they resume with `/today-pane:work-on`, with or without Remote Control. Setup records which folder each project's code is in, plus their terminal and Remote Control preferences.
4. **A setup checklist** for anything you could not finish in this session, such as connecting an MCP server that needs a restart.

Keep it conversational and short. Ask one thing at a time and offer sensible defaults. Never write secrets (API keys, tokens, passwords) into the sources file or any other file you create.

## 1. Find the list file

The pane shows one markdown file. By default it is `~/dev/tasks/today.md`. To find the path in use:

- Read `~/.claude/settings.json` and look under `pluginConfigs` for the key that starts with `today-pane`. Its `options.listPath` is the path. If there is no such key, the path is the default.
- The person can also run `/today path` to see it.

Ask whether that location suits them. If they want a different one, they change it in `/config` (the today-pane "List file" row), or you set `pluginConfigs["<that key>"].options.listPath` in `~/.claude/settings.json` if they ask you to. Create the folder if it doesn't exist. Don't create the list file itself yet; `plan-day` writes it.

## 2. Ask how they manage their work

Use AskUserQuestion with multiSelect. Ask: "Where does your work live today? Pick all that apply." Options:

- **Jira**: issues assigned to you, in progress, waiting on feedback or QA
- **Trello**: cards on your boards or assigned to you
- **Markdown task files**: for a project or a personal area with no tool (you'll create one file per area)
- **Something else**: Linear, GitHub Issues, Asana, email follow-ups

Then ask whether they also want a **Personal** section, for errands and appointments. If they do, that's a markdown area too.

**Always set up their calendar as well** (step 3, Calendar), whatever they picked: meetings and fixed appointments are the backbone of the day's list.

Make one setup task per method they picked, with TaskCreate if you have it or a checklist in your reply. Work through the tasks one at a time.

## 3. Set up each source

### Jira (Atlassian MCP)

1. **Check for the tools.** Look for Atlassian MCP tools in your tool list: names containing `atlassian` or `jira`, such as `searchJiraIssuesUsingJql` or `getAccessibleAtlassianResources`. They may be deferred, so search for them with ToolSearch before you conclude they're missing.
2. **If the tools are missing**, add a setup task: "Connect the Atlassian MCP server". Tell the person the two usual ways to do it:
   - In claude.ai, go to Settings → Connectors and add Atlassian. Claude Code sessions signed in with that account pick it up.
   - Or run `claude mcp add` with the server URL from Atlassian's Rovo MCP documentation, then run `/mcp` to sign in.

   Either way, it takes effect in a new session. Finish the rest of setup, record Jira in the sources file with `Status: not connected yet`, and tell them to run `/today-pane:setup` again after connecting.
3. **If the tools are there**, find the site: call `getAccessibleAtlassianResources` (or its equivalent) and pick the cloud id. If there are several sites, ask which one.
4. **Agree on what counts as their work.** Offer these queries as a starting point and let them edit:
   - Assigned and open: `assignee = currentUser() AND statusCategory != Done ORDER BY priority DESC, updated DESC`
   - In progress: `assignee = currentUser() AND status = "In Progress"`
   - Waiting on them: issues in their review or feedback statuses, for example `status in ("Needs Feedback", "In Review", "QA") AND (assignee = currentUser() OR reporter = currentUser())`. Status names vary by project, so list the project's real statuses and ask which ones mean "needs me".
   - Optional: limit to certain projects (`project in (ABC, XYZ)`) or the current sprint (`sprint in openSprints()`).
5. **Test it.** Run each query once and show a compact result: key, summary, status, and priority, at most 15 rows. Ask: "Is this your work? Anything missing or extra?" Adjust the queries until they say yes.
6. **Folders:** for each Jira project that shows up (the `ABC` in `ABC-142`), ask which folder its code lives in, for example `ABC → ~/code/portal`. This is where task sessions for its issues start. Skip projects that aren't code.
7. Record the site, the queries, what each query means, and the folders in the sources file.

### Trello

1. **Check for a Trello MCP server** in your tool list, using ToolSearch as above. If one is there, use it for the rest of this section.
2. **If there isn't one, use Trello's REST API.** The person needs an API key and a token. They get the key from Trello's Power-Up admin page (https://trello.com/power-ups/admin) and generate the token from the link on that page. **They store both themselves.** On macOS, use the Keychain:

   ```sh
   security add-generic-password -s trello-api-key -a "$USER" -w
   security add-generic-password -s trello-token -a "$USER" -w
   ```

   (`-w` with no value prompts for it, so it never lands in shell history.) Anywhere else, they can export `TRELLO_API_KEY` and `TRELLO_TOKEN` in their shell profile. Never ask them to paste a key or token into the chat. If they can't do this now, add a setup task for it and come back to it.
3. **Agree on scope:**
   - Cards assigned to them: `GET https://api.trello.com/1/members/me/cards?filter=open`
   - Or specific boards and lists. List their boards (`/1/members/me/boards?filter=open&fields=name,url`), ask which boards and which lists count (for example "Doing", "This week", "Blocked"), and note the board and list ids.
4. **Test it.** Read the key and token from the Keychain or the environment inside the command, so they never appear in the output: for example `key=$(security find-generic-password -s trello-api-key -w)`. Pass them as `key=` and `token=` query parameters. Show card name, list, and due date, then confirm with the person as for Jira.
5. Ask which folder each board's work happens in, if any, for task sessions.
6. Record the boards, lists, filter, folders, and where the credentials live (for example "Keychain: trello-api-key, trello-token"), never the values.

### Markdown task files

Use these for any project or personal area that has no tool.

1. Ask which areas need one, for example "Side project", "House", "Personal", "Team admin".
2. Ask where the files should live. Default to the list file's folder (next to `today.md`), one file per area: `<folder>/<area-slug>.md`.
3. Create each file if it doesn't exist:

   ```markdown
   # <Area>

   ## Next
   - [ ] First thing to do

   ## Waiting
   - [ ] Something you're waiting on, and who from

   ## Someday
   ```

   Ask for the first few items for each area and fill them in. `- [ ]` lines are open tasks and `- [x]` lines are done. A date like `(due 12-15)` at the end of an item is picked up when planning.
4. If an area is a code project, ask for its folder, for task sessions.
5. Record each file's path, and folder if any, in the sources file.

### Calendar (always)

Meetings and fixed appointments go on the list as timed items, so the day is planned around them.

1. **Ask where their meetings and appointments live.** Ask about work and personal separately if they keep them apart. Common answers:
   - **Google Calendar** or **Microsoft 365 / Outlook**: look for a calendar MCP server or claude.ai connector in your tool list, using ToolSearch, for example tools that list or search events. If none is connected, add a setup task: "Connect your calendar: in claude.ai, Settings → Connectors (Google Calendar or Microsoft 365), then start a new session". Record it with `Status: not connected yet`.
   - **macOS Calendar app** (it can sync Google, Exchange and iCloud calendars): read it with `icalBuddy` (`brew install ical-buddy`), for example `icalBuddy -nc -iep "title,datetime" -df "%Y-%m-%d" -tf "%H:%M" eventsToday`. For another day, use `eventsFrom:YYYY-MM-DD to:YYYY-MM-DD` in place of `eventsToday`. The first run asks for calendar access. If a flag is refused, check `icalBuddy -h`.
   - **Appointments kept in a markdown file**, or **none**: plan-day asks each morning for anything fixed that day.
2. **Pick the calendars.** List their calendars and ask which ones count. Usually that's their own work calendar plus a personal one, not shared team calendars, holidays or birthdays.
3. **Test it.** Pull today's events and show them as time and title, with declined events left out. Confirm with the person.
4. **Record** the tool, the calendars, and any rules they give, for example "skip focus-time blocks" or "include all-day events only if they say OOO or travel".

### Something else

Linear, GitHub Issues, Asana, Notion, a calendar, email: for each one, find the way to read it. That's usually an MCP server in your tool list (search with ToolSearch) or a CLI, such as `gh issue list --assignee @me --state open` or `gh pr list --search "review-requested:@me"`. Agree with the person on what counts as their work and test it once, the same way as for Jira. If it needs a connection they don't have yet, add a setup task. Record the tool or command and the filter.


## 4. Task sessions (on by default)

Explain this in two sentences: "Each task can get its own Claude Code session that lives as long as the task, in that project's folder. `/today-pane:work-on 3` or `/today-pane:work-on ABC-142` opens it in a new terminal window and resumes it the next day with all its context." Then ask, with one AskUserQuestion holding both questions:

- **Remote Control:** "Start task sessions with Remote Control, so you can pick them up from the Claude app on your phone or claude.ai/code?"
  - *Ask each time* (recommended)
  - *Always*
  - *Never*

  Remote Control needs Claude Code signed in with a claude.ai account. If they sign in with an API key, record `never` and say why.
- **Where sessions open:** detect it first. `$TMUX` set means tmux. Otherwise `$TERM_PROGRAM` is `iTerm.app`, `Apple_Terminal` or `WezTerm`. Offer:
  - *A new window or tab in <detected terminal>* (recommended)
  - *Just give me the command to paste*: the only option that works in IDE extensions and the desktop app, and on terminals the launcher doesn't know.

  Record the choice as `auto`, `iterm`, `terminal`, `tmux`, `wezterm` or `print`.

Also check `uuidgen` exists (`command -v uuidgen`); the work-on skill uses it to make session ids. It ships with macOS and most Linux systems. Where it's missing, note `python3 -c 'import uuid; print(uuid.uuid4())'` in the Sessions section as the way to make one.

If the person says they don't want task sessions, record `Task sessions: off` and skip the rest of this step.

## 5. Write the sources file

Write `~/.claude/today-pane/sources.md` (create the folder). Use this shape, with only the sections that apply:

```markdown
# today-pane sources

List file: ~/dev/tasks/today.md
Sections in today's list: Work, Personal
Planning notes: <anything they said about how they like to plan, e.g. "max 6 items", "meetings first", "no work items on Fridays after 3">

## Jira
Status: connected
Site: <site name> (cloud id <id>)
- Assigned and open: `<JQL>`
- In progress: `<JQL>`
- Needs me (feedback / QA): `<JQL>`
Folders: ABC → ~/code/portal, XYZ → ~/code/api
Goes under: Work

## Trello
Status: connected
How: Trello MCP | REST API (credentials: Keychain trello-api-key, trello-token)
- Board "<name>" (<id>): lists "Doing", "This week"
- Or: cards assigned to me
Folders: "<board name>" → ~/docs/marketing
Goes under: Work

## Markdown: <Area>
File: ~/dev/tasks/<area>.md
Goes under: Personal

## Calendar
Status: connected
How: <tool name, or icalBuddy>
Calendars: <work calendar>, <personal calendar>
Rules: skip declined events and focus blocks; all-day events only if OOO or travel
Goes under: Work for work calendar events, Personal for personal ones, as timed items

## Sessions
Task sessions: on
Remote Control: ask | always | never
Terminal: auto | iterm | terminal | tmux | wezterm | print
Links: ~/.claude/today-pane/sessions.md
Other folders: <any task area → folder not listed above>

## Setup still to do
- [ ] Connect the Atlassian MCP server, then run /today-pane:setup again
```

If the file already exists, update it in place and keep sections the person didn't ask to change.

## 6. Finish

- Show the person the sources file in a few lines and confirm it.
- If anything is still under "Setup still to do", ask whether to put those steps on today's list. If they agree, add them under a `## Setup` section in the list file. Create the file with today's heading if it doesn't exist, and keep the rest of the file as it is.
- Tell them the daily routine: open the pane with `/today`, and each morning run `/today-pane:plan-day`. It pulls from these sources, plans the day with them, and writes the list. To start on an item, run `/today-pane:work-on <number or key>`. That opens or resumes the task's own session. In a session already working on a task, "link this session to ABC-142" ties it to that task.
- Offer to run plan-day now.
