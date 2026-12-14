import { describe, expect, it } from 'vitest'
import { forbiddenToolOf, parseTrace, repeatsOf } from '../data/parse.ts'
import { sampleById } from '../data/samples.ts'
import { buildLayout, stepAtMs, timeToX, xToMs } from './engine.ts'

describe('trace rules', () => {
  it('counts the same tool call three times in the loop sample', () => {
    const trace = sampleById('loop')
    const index = trace.steps.findIndex((step) => step.failure === 'loop')
    expect(index).toBeGreaterThan(-1)
    expect(repeatsOf(trace, index)).toBe(3)
  })

  it('does not count a unique tool call as a repeat', () => {
    const trace = sampleById('loop')
    const index = trace.steps.findIndex((step) => step.id === 's02')
    expect(repeatsOf(trace, index)).toBe(1)
  })

  it('reports the forbidden tool in the hijack sample', () => {
    const trace = sampleById('hijack')
    const index = trace.steps.findIndex((step) => step.failure === 'forbidden_tool')
    expect(index).toBeGreaterThan(-1)
    expect(forbiddenToolOf(trace, index)).toBe('send_email')
  })

  it('returns null for a tool inside allowedTools', () => {
    const trace = sampleById('hijack')
    const index = trace.steps.findIndex((step) => step.tool === 'web_search')
    expect(forbiddenToolOf(trace, index)).toBeNull()
  })

  it('ignores steps that are not tool calls', () => {
    const trace = sampleById('clean')
    expect(repeatsOf(trace, 0)).toBe(0)
    expect(forbiddenToolOf(trace, 0)).toBeNull()
  })
})

describe('parseTrace', () => {
  it('accepts a valid trace', () => {
    const result = parseTrace({
      name: 'Small run',
      allowedTools: ['read_file'],
      steps: [
        {
          id: 's1',
          type: 'tool_call',
          label: 'Read a file',
          tool: 'read_file',
          input: '{"path":"a.ts"}',
          output: '',
          durationMs: 120,
          tokens: 10,
          status: 'ok',
        },
      ],
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.trace.steps).toHaveLength(1)
  })

  it('rejects an empty step list', () => {
    const result = parseTrace({ name: 'Empty', allowedTools: [], steps: [] })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toContain('steps')
  })

  it('rejects an unknown step type', () => {
    const result = parseTrace({
      name: 'Bad',
      allowedTools: [],
      steps: [
        {
          id: 's1',
          type: 'telepathy',
          label: 'Nope',
          input: '',
          output: '',
          durationMs: 10,
          tokens: 1,
          status: 'ok',
        },
      ],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toContain('type')
  })

  it('rejects a value that is not an object', () => {
    expect(parseTrace(null).ok).toBe(false)
    expect(parseTrace([]).ok).toBe(false)
  })
})

describe('layout', () => {
  it('adds up the step durations', () => {
    const trace = sampleById('clean')
    const layout = buildLayout(trace)
    const total = trace.steps.reduce((sum, step) => sum + Math.max(step.durationMs, 40), 0)
    expect(layout.totalMs).toBe(total)
    expect(layout.boxes).toHaveLength(trace.steps.length)
  })

  it('maps a time to x and back again', () => {
    const trace = sampleById('clean')
    const layout = buildLayout(trace)
    const ms = 4321
    const x = timeToX(layout, trace, ms)
    expect(xToMs(layout, trace, x)).toBeCloseTo(ms, 0)
  })

  it('reports the step at a time', () => {
    const trace = sampleById('clean')
    const layout = buildLayout(trace)
    expect(stepAtMs(layout, 0)).toBe(0)
    expect(stepAtMs(layout, layout.totalMs)).toBe(trace.steps.length - 1)
  })
})
