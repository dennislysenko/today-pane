/** One checklist line of the list file (by default ~/dev/tasks/today.md). */
export type TodayItem = {
  /** 1-based position among the file's checklist lines: what the pane and /today done number by. */
  n: number
  /** 0-based line in the file. */
  line: number
  /** The line's text after the checkbox, as written. */
  raw: string
  /** A leading time ("9:30", "2:15pm"), when the line starts with one. */
  time?: string
  /** The text shown: no time, no markdown bold. */
  text: string
  isDone: boolean
  isNested: boolean
  /** The `##` header it sits under. */
  section?: string
}

export type TodayList = {
  at: number
  /** Local day (YYYY-MM-DD) the list was read on. */
  day: string
  /** The file as last seen; all absent while there is no file. */
  mtimeMs?: number
  size?: number
  /** The `# ` line, when the file has one. */
  title?: string
  items: TodayItem[]
  error?: string
}

declare module 'claude-code' {
  interface PluginState {
    'today-pane': {
      list: Shaped<TodayList | null>
      /** Whether the pane hides done items; the file is never changed for it. */
      hideDone: Shaped<boolean>
    }
  }
}
