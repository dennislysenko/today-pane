import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { expandPath, findItem, parseToday, setBox } from '../hooks/parse'

const HOME = '/Users/me'
const PATH = `${HOME}/dev/tasks/today.md`
// Tue 2026-12-01, 10:00 local.
const NOW = new Date(2026, 11, 1, 10, 0, 0).getTime()

const LIST = [
  '# Tue 12-01',
  '',
  'A note the pane ignores.',
  '',
  '## Work',
  '- [ ] 9:30 Acme: standup',
  '- [x] **Send the invoice**',
  '- [ ] Review the map PR',
  '',
  '## Personal',
  '- [ ] Call the vet',
  '- [ ] 6:15pm Gym',
].join('\n')

const PANE = {
  plugin: 'today-pane',
  component: 'Pane',
  requestId: 'today',
  props: {
    title: 'Today',
    isFocused: false,
    bodyColumns: 46,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 60 },
    view: {},
  },
} as const

type Disk = { text: string | undefined; mtimeMs: number; version: number; writes: string[]; reads: string[]; toasts: string[] }

/** Stands in for the engine and the one file. */
function engine(on: On, text: string | undefined = LIST, mtimeMs = NOW, path = PATH): Disk {
  const disk: Disk = { text, mtimeMs, version: 1, writes: [], reads: [], toasts: [] }
  const open = new Set<string>()
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? HOME : undefined }))
  on('fs.stat', (_, e) => {
    if (e.path !== path || disk.text === undefined) throw new Error('ENOENT')
    return { value: { kind: 'file', size: disk.text.length, mtimeMs: disk.mtimeMs, isLink: false, version: disk.version } }
  })
  on('fs.read', (_, e) => {
    disk.reads.push(e.path)
    if (e.path !== path || disk.text === undefined) throw new Error('ENOENT')
    return { value: disk.text }
  })
  on('fs.write', (_, e) => {
    disk.writes.push(e.path)
    const want = (e as { ifVersion?: number }).ifVersion
    if (want !== undefined && want !== disk.version) return { value: { isSet: false, version: disk.version } }
    disk.text = (e as unknown as { text: string }).text
    disk.version += 1
    disk.mtimeMs += 1000
    return { value: { isSet: true, version: disk.version } }
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', (_, e) => (open.add(e.id), { value: { isPlaced: true } }))
  on('ui.close', (_, e) => (open.delete(e.id), { value: undefined }))
  on('ui.panes', () => ({
    value: [...open].map(id => ({ id, title: 'Today', isShown: true, isFocused: false, isPlaced: true })),
  }))
  on('ui.toast', (_, e) => (disk.toasts.push((e as { text: string }).text), { value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return disk
}

const run = ($: unknown, command: string, args: string) =>
  ($ as { command: { run: (e: never) => Promise<{ text?: string }> } }).command.run({
    command,
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 188 },
  } as never)

type Ui = { find: (q: { type: 'Text'; text: RegExp }) => Promise<{ text?: string } | undefined> }
const textOf = async (ui: Ui, re: RegExp) => (await ui.find({ type: 'Text', text: re }))?.text

test('the parser numbers checklist lines and leaves the rest', () => {
  const { title, items } = parseToday(LIST)
  expect(title).toBe('Tue 12-01')
  expect(items.map(i => [i.n, i.section, i.time, i.text, i.isDone])).toEqual([
    [1, 'Work', '9:30', 'Acme: standup', false],
    [2, 'Work', undefined, 'Send the invoice', true],
    [3, 'Work', undefined, 'Review the map PR', false],
    [4, 'Personal', undefined, 'Call the vet', false],
    [5, 'Personal', '6:15pm', 'Gym', false],
  ])
  // Only the box changes; a line that is no checklist line is refused.
  expect(setBox(LIST, 7, true)).toBe(LIST.replace('- [ ] Review', '- [x] Review'))
  expect(setBox(LIST, 2, true)).toBeUndefined()
  expect(findItem(items, 'vet', true)).toEqual({ item: items[3] })
  expect(findItem(items, '9', true)).toEqual({ error: 'No item 9: the list has 5.' })
  expect(findItem(items, 'invoice', true)).toEqual({ error: 'Already done: Send the invoice' })
  expect((findItem(items, 'the', true) as { error: string }).error).toMatch(/matches 2 items/)
})

test('the pane shows the list, on every surface', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  // Nothing is read until the pane is asked for.
  expect(disk.reads).toEqual([])
  expect((await run($, 'today', '')).text).toBe('Today pane opened.')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await textOf(ui, /^Tue 12-01$/)).toBeDefined()
    expect(await textOf(ui, /done$/)).toMatch(/1\/5 done/)
    expect(await textOf(ui, /^Work$/)).toBeDefined()
    expect(await textOf(ui, /^Personal$/)).toBeDefined()
    expect(await textOf(ui, /standup/)).toBe('Acme: standup')
    expect(await textOf(ui, /^9:30/)).toBeDefined()
    expect(await textOf(ui, /invoice/)).toBe('Send the invoice')
    expect(await textOf(ui, /ignores|Not updated/)).toBeUndefined()
    await ui.unmount()
  }
})

test('pressing an item ticks it in the file, and again reopens it', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', 'open')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  await ui.press({ key: 'item-4' })
  expect(disk.text).toBe(LIST.replace('- [ ] Call the vet', '- [x] Call the vet'))
  expect(await textOf(ui, /done$/)).toMatch(/2\/5 done/)

  await ui.press({ key: 'item-4' })
  expect(disk.text).toBe(LIST)
  expect(await textOf(ui, /done$/)).toMatch(/1\/5 done/)
  // The one file, nothing else.
  expect([...new Set(disk.writes)]).toEqual([PATH])
  await ui.unmount()
})

test('a press on a list rewritten since the draw follows the item by its words', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', 'open')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  // Another session adds a line above; the pane has not polled yet.
  disk.text = LIST.replace('## Work\n', '## Work\n- [ ] New first thing\n')
  disk.version += 1
  await ui.press({ key: 'item-4' })
  expect(disk.text).toContain('- [x] Call the vet')
  expect(disk.text).toContain('- [ ] New first thing')
  expect(disk.text).toContain('- [ ] Review the map PR')

  // An item that was removed: nothing is written, the person is told.
  const before = disk.text
  disk.text = before!.replace('- [ ] 6:15pm Gym', '- [ ] 7pm Climbing')
  disk.version += 1
  const writes = disk.writes.length
  await ui.press({ key: 'item-6' })
  expect(disk.writes.length).toBe(writes)
  expect(disk.toasts).toEqual(['The list changed; that item is no longer there.'])
  await ui.unmount()
})

test('/today done and /today undo edit the file by number or words', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })

  expect((await run($, 'today', 'done 3')).text).toBe('Done: Review the map PR (2/5 done)')
  expect((await run($, 'today', 'done gym')).text).toBe('Done: Gym (3/5 done)')
  expect(disk.text).toContain('- [x] Review the map PR')
  expect(disk.text).toContain('- [x] 6:15pm Gym')
  expect((await run($, 'today', 'undo 3')).text).toBe('Reopened: Review the map PR (2/5 done)')
  expect(disk.text).toContain('- [ ] Review the map PR')

  const text = disk.text
  expect((await run($, 'today', 'done nothing like it')).text).toBe('No item matches "nothing like it".')
  expect((await run($, 'today', 'done 12')).text).toBe('No item 12: the list has 5.')
  expect((await run($, 'today', 'done')).text).toMatch(/^Usage: \/today/)
  expect(disk.text).toBe(text)
  expect((await run($, 'today', 'list')).text).toContain('3. [ ] Review the map PR')
  expect((await run($, 'today', 'bogus')).text).toMatch(/^Usage: \/today/)
})

test('the pane follows the file while open, and stops when closed', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', '')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const reads = disk.reads.length

  // Unchanged file: stat only, no read.
  await clock.advance(10_000)
  expect(disk.reads.length).toBe(reads)

  disk.text = LIST.replace('- [ ] Call the vet', '- [x] Call the vet')
  disk.mtimeMs += 5000
  await clock.advance(2000)
  expect(await textOf(ui, /done$/)).toMatch(/2\/5 done/)

  expect((await run($, 'today', '')).text).toBe('Today pane closed.')
  const after = disk.reads.length
  disk.mtimeMs += 5000
  await clock.advance(60_000)
  expect(disk.reads.length).toBe(after)
  await ui.unmount()
})

test("yesterday's list is flagged, a missing file explained", async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on, LIST, NOW - 20 * 3600 * 1000)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', 'open')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await textOf(ui, /Not updated today/)).toBe('Not updated today (last change Mon 11-30)')

  disk.text = undefined
  expect((await run($, 'today', 'refresh')).text).toBe('Today refreshed (0/0 done).')
  expect(await textOf(ui, /No list yet/)).toBeDefined()
  expect((await run($, 'today', 'done 1')).text).toBe('No list yet: ~/dev/tasks/today.md does not exist.')
  expect(disk.writes).toEqual([])
  await ui.unmount()
})

test('the listPath option moves the list; ~ and relative paths are from home', async () => {
  expect(expandPath('~/dev/tasks/today.md', HOME)).toBe(PATH)
  expect(expandPath('~', HOME)).toBe(HOME)
  expect(expandPath('/srv/lists/today.md', HOME)).toBe('/srv/lists/today.md')
  expect(expandPath('notes/today.md', HOME)).toBe(`${HOME}/notes/today.md`)
})

test('a configured list file is the one read and ticked', { options: { listPath: '~/notes/today.md' } }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const elsewhere = `${HOME}/notes/today.md`
  const disk = engine(on, LIST, NOW, elsewhere)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  expect((await run($, 'today', 'path')).text).toBe(`The list is ~/notes/today.md (${elsewhere}). Change it with /config, under today-pane.`)
  expect((await run($, 'today', 'done vet')).text).toBe('Done: Call the vet (2/5 done)')
  expect([...new Set(disk.writes)]).toEqual([elsewhere])
  expect((await run($, 'today', 'list')).text).toContain('4. [x] Call the vet')
})

test('with no option set, the list is ~/dev/tasks/today.md', async ($, on) => {
  mock.clock(on, { now: NOW })
  engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  expect((await run($, 'today', 'path')).text).toBe(`The list is ~/dev/tasks/today.md (${PATH}). Change it with /config, under today-pane.`)
})

test('the header toggle hides done items, keeps every number, and writes nothing', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', 'open')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const toggle = async () => (await ui.find({ type: 'Button', key: 'hide-done' }))?.props
    expect((await toggle())?.label).toBe('hide done')
    expect((await toggle())?.hotkey).toBe('h')
    expect(await textOf(ui, /invoice/)).toBe('Send the invoice')

    await ui.press({ key: 'hide-done' })
    expect(await textOf(ui, /invoice/)).toBeUndefined()
    expect((await toggle())?.label).toBe('show done (1)')
    // The count still counts every item.
    expect(await textOf(ui, /done$/)).toMatch(/1\/5 done/)
    // Items keep their file-order numbers and hotkeys: item 2 is hidden, 3 is still 3.
    const item3 = await ui.find({ type: 'Button', key: 'item-3' })
    expect(item3?.props.hotkey).toBe('3')
    expect(await ui.find({ type: 'Button', key: 'item-2' })).toBeUndefined()

    await ui.press({ key: 'hide-done' })
    expect(await textOf(ui, /invoice/)).toBe('Send the invoice')
    expect((await toggle())?.label).toBe('hide done')
    await ui.unmount()
  }
  expect(disk.writes).toEqual([])
})

test('while hiding, ticking an item hides it; numbers and /done still follow the file', async ($, on) => {
  mock.clock(on, { now: NOW })
  const disk = engine(on)
  await $.session.start({ cwd: HOME, surface: 'terminal', isInteractive: true })
  await run($, 'today', 'open')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'hide-done' })

  await ui.press({ key: 'item-4' })
  expect(disk.text).toContain('- [x] Call the vet')
  expect(await textOf(ui, /vet/)).toBeUndefined()
  expect(await textOf(ui, /done$/)).toMatch(/2\/5 done/)
  expect((await ui.find({ type: 'Button', key: 'hide-done' }))?.props.label).toBe('show done (2)')

  // /done takes the file-order number, hidden items counted.
  expect((await run($, 'done', '5')).text).toBe('Done: Gym (3/5 done)')
  expect((await run($, 'done', '')).text).toBe('Usage: /done <n or words>')
  expect((await run($, 'today', 'undo 2')).text).toBe('Reopened: Send the invoice (2/5 done)')
  expect(await textOf(ui, /invoice/)).toBe('Send the invoice')

  // Every item done and hidden: the pane says so.
  await run($, 'done', '1')
  await run($, 'done', '2')
  await run($, 'done', '3')
  expect(await textOf(ui, /All done/)).toBe('All done (5 hidden).')
  // Only box characters changed, in the one file.
  expect([...new Set(disk.writes)]).toEqual([PATH])
  expect(disk.text!.replace(/\[x\]/g, '[ ]')).toBe(LIST.replace(/\[x\]/g, '[ ]'))
  await ui.unmount()
})
