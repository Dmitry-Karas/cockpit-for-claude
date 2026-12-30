import { expect, test } from 'claude-code/testing'

import { agentsText, createTracker, describe, kindOfGroup, phaseText } from './live'

const call = (id: string, isRunning: boolean) => ({ tool_use_id: id, tool: 'Bash', input: { command: 'npm test' }, isRunning })

test('a call is described by what it is about', () => {
  expect(describe('Bash', { command: 'npm test\nmore', description: 'Run' })).toBe('running npm test')
  expect(describe('Read', { file_path: '/a/b/app.ts' })).toBe('reading app.ts')
  expect(describe('mcp__github__list', {})).toBe('running github · list')
  expect(describe('Agent', null)).toBe('agent')
  expect([...describe('Bash', { command: 'x'.repeat(99) })]).toHaveLength('running '.length + 44)
})

test('the tracker counts the turn’s calls and times the finished ones', () => {
  const t = createTracker()
  // A row drawn as running outside a turn is not this turn's.
  t.note([call('old', true)], 0)
  t.begin(1000)
  t.note([call('a', true)], 2000)
  t.note([call('a', true), call('b', true)], 3000)
  expect(t.now()).toEqual({ turnAt: 1000, count: 2, running: ['running npm test', 'running npm test'] })
  t.note([call('a', false)], 9000)
  t.note([call('a', false)], 20000)
  expect(t.tookOf(['a'])).toBe(7000)
  expect(t.tookOf(['a', 'b'])).toBeUndefined()
  expect(t.now().running).toHaveLength(1)
  // Side by side: 2000 to 10000, not the sum.
  t.note([call('b', false)], 10000)
  expect(t.tookOf(['a', 'b'])).toBe(8000)
  t.end()
  expect(t.now().turnAt).toBeNull()
})

test('the running subagents in words', () => {
  expect(agentsText([])).toBe('')
  expect(agentsText(['fix tests'])).toBe('1 agent: fix tests')
  expect(agentsText(['fix tests', 'review'])).toBe('2 agents: fix tests, review')
})

test('the phase in words', () => {
  expect(phaseText('thinking', ['reading a'])).toBe('thinking')
  expect(phaseText('tool-use', ['reading a', 'reading b'])).toBe('reading b +1')
  expect(phaseText('tool-use', [])).toBe('running tool')
})

test('a folded run takes the kind its calls share', () => {
  expect(kindOfGroup(['Read', 'Read']).name).toBe('read')
  expect(kindOfGroup(['Grep', 'Glob']).name).toBe('search')
  expect(kindOfGroup(['Read', 'Bash']).name).toBe('tools')
})
