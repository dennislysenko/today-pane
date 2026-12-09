import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { TodayItem, TodayList } from '../types'
import { DEFAULT_PATH, asText, countLine, dayKey, dayLabel, expandPath, findItem, parseToday, relocate, setBox } from './parse'

const PANE = 'today'
const TITLE = 'Today'
const COMMAND = 'today'
// Shorthand for `/today done`.
const DONE = 'done'
// Pane key that hides or shows the done items, beside the 1-9 item keys.
const HIDE_KEY = 'h'
const COLUMNS = 46
const POLL_MS = 2000

// Bump the shape tag when TodayList's fields change: it declines what an
// earlier version stored, which outlives a reload.
const list = atom({ plugin: 'today-pane', key: 'list' } as const, null, { shape: 'list-1' })
// Whether the pane hides done items. The pane's own state: today.md is never touched for it.
const hideDone = atom({ plugin: 'today-pane', key: 'hideDone' } as const, false, { shape: 'hide-1' })

// Module state; starts over on a reload (what $.state holds stays).
let ticker: { cancel: () => void } | undefined
let loading = false
// The list file as the person wrote it in the `listPath` option, `~` and all:
// what the pane and the commands show. Set by `register`, which a change to
// the option runs again.
let shownPath = DEFAULT_PATH

// ---------- $ helpers (top-level declarations, as the validator asks) ----------

async function filePath($: EngineInterface) {
  return expandPath(shownPath, (await $.env.get('HOME')) ?? '')
}

/** Reads the file into the snapshot. The one file this mod touches. */
async function load($: EngineInterface): Promise<TodayList> {
  const path = await filePath($)
  const at = await $.clock.now()
  let snap: TodayList = { at, day: dayKey(at), items: [] }
  let stat: { mtimeMs: number; size: number } | undefined
  try {
    stat = await $.fs.stat(path)
  } catch {
    // No file yet: the empty snapshot says so.
  }
  if (stat !== undefined) {
    try {
      const parsed = parseToday(await $.fs.read(path))
      snap = { ...snap, mtimeMs: stat.mtimeMs, size: stat.size, title: parsed.title, items: parsed.items }
    } catch (err) {
      snap = { ...snap, mtimeMs: stat.mtimeMs, size: stat.size, error: `could not read ${shownPath}: ${String(err).slice(0, 100)}` }
    }
  }
  await update($, list, () => snap)
  return snap
}

/** Reads the file again when it changed on disk, or the day turned. */
async function poll($: EngineInterface) {
  if (loading) return
  loading = true
  try {
    const snap = await read($, list)
    const at = await $.clock.now()
    let stat: { mtimeMs: number; size: number } | undefined
    try {
      stat = await $.fs.stat(await filePath($))
    } catch {
      // gone, or not there yet
    }
    if (snap === null || snap.day !== dayKey(at) || snap.mtimeMs !== stat?.mtimeMs || snap.size !== stat?.size) await load($)
  } finally {
    loading = false
  }
}

function startTicker($: EngineInterface) {
  if (ticker !== undefined) return
  ticker = $.clock.every(POLL_MS, () => poll($))
}

function stopTicker() {
  ticker?.cancel()
  ticker = undefined
}

async function isOpen($: EngineInterface) {
  return (await $.ui.panes()).some(p => p.id === PANE)
}

async function openPane($: EngineInterface) {
  await $.ui.open({ id: PANE, title: TITLE, columns: COLUMNS })
  startTicker($)
  await load($)
}

/**
 * Ticks or clears one item in the file: only its box character changes.
 * `isDone` undefined flips it. Reads the file fresh, so a list rewritten
 * by another session since the pane drew is not overwritten with an old copy.
 */
async function mark(
  $: EngineInterface,
  pick: (items: readonly TodayItem[]) => TodayItem | { error: string } | undefined,
  isDone: boolean | undefined,
): Promise<{ item: TodayItem; isDone: boolean } | { error: string }> {
  const path = await filePath($)
  for (let attempt = 0; attempt < 3; attempt++) {
    let version: number | undefined
    let text: string
    try {
      version = (await $.fs.stat(path)).version
      text = await $.fs.read(path)
    } catch {
      return { error: `No list yet: ${shownPath} does not exist.` }
    }
    const picked = pick(parseToday(text).items)
    if (picked === undefined) return { error: 'The list changed; that item is no longer there.' }
    if ('error' in picked) return picked
    const want = isDone ?? !picked.isDone
    if (picked.isDone !== want) {
      const next = setBox(text, picked.line, want)
      if (next === undefined) return { error: 'The list changed; that item is no longer there.' }
      if (version === undefined) await $.fs.write(path, next)
      else if (!(await $.fs.write(path, next, { ifVersion: version })).isSet) continue // changed under us: read again
    }
    await load($)
    return { item: picked, isDone: want }
  }
  return { error: `${shownPath} keeps changing; try again.` }
}

async function press($: EngineInterface, was: { n: number; raw: string }) {
  const ran = await mark($, items => relocate(items, was), undefined)
  if ('error' in ran) {
    $.ui.toast(ran.error)
    await load($)
  }
}

async function toggleHideDone($: EngineInterface) {
  await update($, hideDone, was => !was)
}

async function markByQuery($: EngineInterface, query: string, isDone: boolean) {
  const ran = await mark($, items => {
    const found = findItem(items, query, isDone)
    return 'error' in found ? found : found.item
  }, isDone)
  if ('error' in ran) return ran.error
  const snap = await read($, list)
  return `${isDone ? 'Done' : 'Reopened'}: ${ran.item.text} (${countLine(snap?.items ?? [])})`
}

const USAGE = `Usage: /${COMMAND} [open|close|refresh|list|path|done <n or words>|undo <n or words>]`

// ---------- hooks ----------

export const register: Register = (on, options) => {
  const configured = options.listPath
  shownPath = typeof configured === 'string' && configured.trim() !== '' ? configured.trim() : DEFAULT_PATH

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: "Toggle the pane with today's to-do list (args: open, close, refresh, list, path, done <n or words>, undo <n or words>)",
    })
    await $.command.register({
      name: DONE,
      description: "Tick an item on today's to-do list: /done <its number, or some of its words>",
    })
    const ran = await next(e)
    // After a reload the pane may already be open: keep it fresh.
    if (await isOpen($)) {
      startTicker($)
      await load($)
    }
    return ran
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const args = e.args.trim()
    const [verb = '', ...rest] = args.split(/\s+/)
    const arg = verb.toLowerCase()
    if (arg === 'done' || arg === 'undo') {
      if (rest.length === 0) return { text: USAGE }
      return { text: await markByQuery($, rest.join(' '), arg === 'done') }
    }
    if (rest.length > 0) return { text: USAGE }
    if (arg === 'path') {
      const path = await filePath($)
      return { text: `The list is ${shownPath}${path === shownPath ? '' : ` (${path})`}. Change it with /config, under today-pane.` }
    }
    if (arg === 'refresh') {
      const snap = await load($)
      return { text: `Today refreshed (${countLine(snap.items)}).` }
    }
    if (arg === 'list') {
      const snap = await load($)
      if (snap.mtimeMs === undefined) return { text: `No list yet: ${shownPath} does not exist.` }
      return { text: `${snap.title ?? TITLE}: ${countLine(snap.items)}\n${asText(snap.items)}` }
    }
    const open = await isOpen($)
    if (arg === 'open' || (arg === '' && !open)) {
      await openPane($)
      return { text: 'Today pane opened.' }
    }
    if (arg === 'close' || arg === '') {
      await $.ui.close({ id: PANE })
      stopTicker()
      return { text: 'Today pane closed.' }
    }
    return { text: USAGE }
  })

  on('command.run', { command: DONE }, async ($, e) => {
    if (e.args.trim() === '') return { text: `Usage: /${DONE} <n or words>` }
    return { text: await markByQuery($, e.args, true) }
  })

  // The person's close mark stops the polling too.
  on('ui.close', async ($, e, next) => {
    const ran = await next(e)
    if (e.id === PANE) stopTicker()
    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const snap = await read($, list)
    const isHiding = (await read($, hideDone)) === true

    if (snap === null) return <Text dimColor>Loading today's list…</Text>
    if (snap.error !== undefined) return <Text color="warning">{snap.error}</Text>
    if (snap.mtimeMs === undefined) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No list yet.</Text>
          <Text dimColor>Write {shownPath} each morning (/today-pane:plan-day does it with you).</Text>
        </Box>
      )
    }

    const isStale = dayKey(snap.mtimeMs) !== snap.day
    const doneCount = snap.items.filter(i => i.isDone).length
    // Hiding drops rows only: every item keeps its file-order number and hotkey.
    const shown = isHiding ? snap.items.filter(i => !i.isDone) : snap.items
    // Sections in file order; items before any header go first, unnamed.
    const groups: { name?: string; items: TodayItem[] }[] = []
    for (const item of shown) {
      const last = groups[groups.length - 1]
      if (last !== undefined && last.name === item.section) last.items.push(item)
      else groups.push({ name: item.section, items: [item] })
    }

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Box flexGrow={1} flexShrink={1}>
            <Text bold wrap="truncate-end">
              {snap.title ?? dayLabel(snap.at)}
            </Text>
          </Box>
          <Text color={snap.items.length > 0 && snap.items.every(i => i.isDone) ? 'success' : undefined} dimColor>
            {' '}
            {countLine(snap.items)}
          </Text>
          <Box marginLeft={1} flexShrink={0}>
            <Button
              key="hide-done"
              label={isHiding ? `show done${doneCount > 0 ? ` (${doneCount})` : ''}` : 'hide done'}
              plain
              dimColor
              hotkey={HIDE_KEY}
              onPress={() => toggleHideDone($)}
            />
          </Box>
        </Box>
        {isStale && <Text color="warning">Not updated today (last change {dayLabel(snap.mtimeMs)})</Text>}
        {snap.items.length === 0 && <Text dimColor>Nothing on the list.</Text>}
        {snap.items.length > 0 && shown.length === 0 && (
          <Text color="success">All done ({doneCount} hidden).</Text>
        )}
        {groups.map(g => (
          <Box flexDirection="column" marginTop={1}>
            {g.name !== undefined && (
              <Text bold dimColor wrap="truncate-end">
                {g.name}
              </Text>
            )}
            {g.items.map(i => {
              const was = { n: i.n, raw: i.raw }
              const lead = `${i.n > 9 ? `${i.n}: ` : ''}${i.isNested ? '  ' : ''}`
              return (
                <Button
                  key={`item-${i.n}`}
                  label={`${i.isDone ? 'Reopen' : 'Tick'}: ${i.text}`}
                  plain
                  {...(i.n <= 9 ? { hotkey: String(i.n) } : {})}
                  onPress={() => press($, was)}
                >
                  {lead}
                  <Text color={i.isDone ? 'success' : undefined}>{i.isDone ? '✓' : '☐'}</Text>{' '}
                  {i.time !== undefined && <Text dimColor>{i.time} </Text>}
                  <Text dimColor={i.isDone} strikethrough={i.isDone}>
                    {i.text}
                  </Text>
                </Button>
              )
            })}
          </Box>
        ))}
        {snap.items.length > 0 && (
          <Box marginTop={1}>
            <Text dimColor>click an item or /today done &lt;n&gt;</Text>
          </Box>
        )}
      </Box>
    )
  })
}
