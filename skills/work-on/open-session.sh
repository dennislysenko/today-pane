#!/bin/bash
# Opens a task's Claude Code session in a new terminal window or tab: resumes
# it when it exists, starts it under the given id when it does not.
#
#   open-session.sh --dir DIR --id UUID [--name NAME] [--prompt TEXT]
#                   [--rc] [--terminal auto|iterm|terminal|tmux|wezterm|print]
#
#   --dir       the project folder the session runs in
#   --id        the session's id (a UUID): resumed when a transcript for it
#               exists, otherwise the new session gets this id
#   --name      display name for a new session, and the Remote Control name
#   --prompt    first message of a new session (ignored on resume)
#   --rc        turn Remote Control on, so the session can be picked up from
#               the Claude app or claude.ai/code
#   --terminal  where to open it; `print` only prints the command. `auto`
#               (the default) picks from $TMUX and $TERM_PROGRAM, else prints.
#
# Prints the command it ran (or would run) on the first line of its output.
set -euo pipefail

dir="" id="" name="" prompt="" rc=0 term="auto"
while (($#)); do
  case "$1" in
    --dir) dir="$2"; shift 2 ;;
    --id) id="$2"; shift 2 ;;
    --name) name="$2"; shift 2 ;;
    --prompt) prompt="$2"; shift 2 ;;
    --rc) rc=1; shift ;;
    --terminal) term="$2"; shift 2 ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

[[ -n "$dir" && -n "$id" ]] || { echo "need --dir and --id" >&2; exit 2; }
dir="${dir/#\~/$HOME}"
[[ -d "$dir" ]] || { echo "no such folder: $dir" >&2; exit 1; }
[[ "$id" =~ ^[0-9a-fA-F-]{36}$ ]] || { echo "not a session id: $id" >&2; exit 2; }

# A session's transcript is ~/.claude/projects/<folder key>/<id>.jsonl; the
# folder key is derived from the path, so look in all of them.
config="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
exists=0
compgen -G "$config/projects/*/$id.jsonl" >/dev/null && exists=1

cmd="cd $(printf '%q' "$dir") && claude"
if ((exists)); then
  cmd+=" --resume $id"
else
  cmd+=" --session-id $id"
  [[ -n "$name" ]] && cmd+=" --name $(printf '%q' "$name")"
fi
if ((rc)); then
  # Always named: a bare --remote-control would take the prompt as its name.
  cmd+=" --remote-control $(printf '%q' "${name:-$(basename "$dir")}")"
fi
if ((!exists)) && [[ -n "$prompt" ]]; then
  cmd+=" $(printf '%q' "$prompt")"
fi

if [[ "$term" == auto ]]; then
  if [[ -n "${TMUX:-}" ]]; then term=tmux
  else
    case "${TERM_PROGRAM:-}" in
      iTerm.app) term=iterm ;;
      Apple_Terminal) term=terminal ;;
      WezTerm) term=wezterm ;;
      *) term=print ;;
    esac
  fi
fi

echo "$cmd"
((exists)) && echo "(resuming an existing session)" || echo "(starting a new session)"

case "$term" in
  print) ;;
  iterm)
    osascript - "$cmd" <<'OSA' >/dev/null
on run argv
  tell application "iTerm"
    set w to (create window with default profile)
    tell current session of w to write text (item 1 of argv)
  end tell
end run
OSA
    ;;
  terminal)
    osascript - "$cmd" <<'OSA' >/dev/null
on run argv
  tell application "Terminal" to do script (item 1 of argv)
end run
OSA
    ;;
  tmux) tmux new-window -n "${name:-claude}" -c "$dir" "$cmd; exec \$SHELL" ;;
  wezterm) wezterm cli spawn --cwd "$dir" -- "${SHELL:-/bin/bash}" -lc "$cmd; exec \$SHELL" >/dev/null ;;
  *) echo "unknown terminal: $term (use iterm, terminal, tmux, wezterm or print)" >&2; exit 2 ;;
esac
