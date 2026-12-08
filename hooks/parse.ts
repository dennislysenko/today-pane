import type { TodayItem } from '../types'

// "- [ ] text", "* [x] text", indented or not.
const ITEM = /^(\s*)([-*+]\s+\[)([ xX])(\]\s+)(.*)$/
const TIME = /^(\d{1,2}:\d{2}\s?(?:[ap]m?\b)?)\s+(.+)$/i

/** Where the list lives unless the `listPath` option says otherwise. */
export const DEFAULT_PATH = '~/dev/tasks/today.md'

/** The option's value as a path: `~` is the home folder, and a relative path is taken from it too. */
export const expandPath = (shown: string, home: string) => {
  if (shown === '~') return home
  if (shown.startsWith('~/')) return `${home}/${shown.slice(2)}`
  if (shown.startsWith('/')) return shown
  return `${home}/${shown}`
}

const plain = (s: string) => s.replace(/\*\*|__/g, '').trim()

/** The checklist lines of a today.md, numbered in file order; every other line is left alone. */
export const parseToday = (text: string): { title?: string; items: TodayItem[] } => {
  let title: string | undefined
  let section: string | undefined
  const items: TodayItem[] = []
  text.split('\n').forEach((full, line) => {
    const head = /^(#{1,6})\s+(.*)$/.exec(full.trimEnd())
    if (head) {
      if (head[1] === '#' && title === undefined && items.length === 0) title = plain(head[2] ?? '')
      else section = plain(head[2] ?? '')
      return
    }
    const m = ITEM.exec(full.trimEnd())
    if (!m) return
    const raw = (m[5] ?? '').trim()
    if (raw === '') return
    const timed = TIME.exec(raw)
    items.push({
      n: items.length + 1,
      line,
      raw,
      time: timed ? (timed[1] ?? '').trim() : undefined,
      text: plain(timed ? (timed[2] ?? '') : raw),
      isDone: m[3] !== ' ',
      isNested: (m[1] ?? '').length > 0,
      section,
    })
  })
  return { title, items }
}

/** The file with that one line's box ticked or cleared; undefined when the line is no checklist line. */
export const setBox = (text: string, line: number, isDone: boolean): string | undefined => {
  const lines = text.split('\n')
  const full = lines[line]
  if (full === undefined) return undefined
  const cr = full.endsWith('\r') ? '\r' : ''
  const m = ITEM.exec(cr ? full.slice(0, -1) : full)
  if (!m) return undefined
  lines[line] = `${m[1]}${m[2]}${isDone ? 'x' : ' '}${m[4]}${m[5]}${cr}`
  return lines.join('\n')
}

export type Found = { item: TodayItem } | { error: string }

/** An item by its number, or by words in it (among the items not yet in the wanted state). */
export const findItem = (items: readonly TodayItem[], query: string, wantDone: boolean): Found => {
  const q = query.trim()
  if (q === '') return { error: 'Which item? Give its number or some of its words.' }
  if (/^\d+$/.test(q)) {
    const item = items.find(i => i.n === Number(q))
    return item ? { item } : { error: `No item ${q}: the list has ${items.length}.` }
  }
  const lower = q.toLowerCase()
  const hits = items.filter(i => i.raw.toLowerCase().includes(lower))
  const pending = hits.filter(i => i.isDone !== wantDone)
  if (pending.length === 1) return { item: pending[0]! }
  if (pending.length === 0) {
    if (hits.length > 0) return { error: `Already ${wantDone ? 'done' : 'open'}: ${hits[0]!.text}` }
    return { error: `No item matches "${q}".` }
  }
  const exact = pending.filter(i => i.text.toLowerCase() === lower || i.raw.toLowerCase() === lower)
  if (exact.length === 1) return { item: exact[0]! }
  return { error: `"${q}" matches ${pending.length} items: ${pending.map(i => `${i.n}: ${i.text}`).join('; ')}` }
}

/** The same item in a newer read of the file: same number and words, else the one line with those words. */
export const relocate = (items: readonly TodayItem[], was: { n: number; raw: string }): TodayItem | undefined => {
  const same = items.find(i => i.n === was.n && i.raw === was.raw)
  if (same) return same
  const byText = items.filter(i => i.raw === was.raw)
  return byText.length === 1 ? byText[0] : undefined
}

const two = (n: number) => String(n).padStart(2, '0')

/** Local YYYY-MM-DD. */
export const dayKey = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Mon 11-30". */
export const dayLabel = (ms: number) => {
  const d = new Date(ms)
  return `${DAYS[d.getDay()]} ${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export const countLine = (items: readonly TodayItem[]) =>
  `${items.filter(i => i.isDone).length}/${items.length} done`

/** The list as plain text, for the command's answer. */
export const asText = (items: readonly TodayItem[]) =>
  items.map(i => `${i.n}. [${i.isDone ? 'x' : ' '}] ${i.time ? `${i.time} ` : ''}${i.text}`).join('\n')
