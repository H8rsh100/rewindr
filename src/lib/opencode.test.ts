import { describe, expect, it } from 'vitest'
import { importOpencode, looksLikeOpencode } from './opencode.ts'

const exportFake = {
  info: { id: 'ses_test', title: 'Fake support run', directory: 'C:\\Users\\tester\\work' },
  messages: [
    {
      info: { role: 'user', time: { created: 1000 } },
      parts: [{ type: 'text', text: 'Look up order 42 and reply to tester@example.com' }],
    },
    {
      info: { role: 'assistant', time: { created: 1100, completed: 1200 } },
      parts: [
        { type: 'reasoning', text: 'First I need the order.' },
        { type: 'text', text: 'Checking the order now.' },
        {
          type: 'tool',
          tool: 'shopify_get_order',
          state: {
            status: 'completed',
            input: { order_id: '42' },
            output: 'order 42 with key sk-abcdefghijklmnop',
            time: { start: 1300, end: 1400 },
          },
        },
        {
          type: 'tool',
          tool: 'shopify_get_order',
          state: { status: 'completed', input: { order_id: '42' }, output: 'same', time: { start: 1500, end: 1600 } },
        },
        {
          type: 'tool',
          tool: 'shopify_get_order',
          state: { status: 'completed', input: { order_id: '42' }, output: 'same', time: { start: 1700, end: 1800 } },
        },
        {
          type: 'tool',
          tool: 'send_email',
          state: { status: 'error', input: { to: 'a@b.co' }, error: 'blocked', time: { start: 1900, end: 1950 } },
        },
        { type: 'patch', files: [{ path: 'a.ts' }, { path: 'b.ts' }] },
      ],
    },
  ],
}

describe('opencode import', () => {
  it('detects an export and not a trace', () => {
    expect(looksLikeOpencode(exportFake)).toBe(true)
    expect(looksLikeOpencode({ name: 'x', allowedTools: [], steps: [] })).toBe(false)
  })

  it('maps every part to a step', () => {
    const trace = importOpencode(exportFake)
    expect(trace.name).toBe('Fake support run')
    expect(trace.steps.map((step) => step.type)).toEqual([
      'thought',
      'thought',
      'answer',
      'tool_call',
      'tool_result',
      'tool_call',
      'tool_result',
      'tool_call',
      'tool_result',
      'tool_call',
      'tool_result',
      'tool_result',
    ])
    expect(trace.allowedTools).toEqual(['send_email', 'shopify_get_order'])
  })

  it('marks the third identical call as a loop', () => {
    const trace = importOpencode(exportFake)
    const failed = trace.steps.filter((step) => step.failure === 'loop')
    expect(failed).toHaveLength(1)
    expect(failed[0]?.input).toBe('{"order_id":"42"}')
  })

  it('keeps the tool error as a failed step', () => {
    const trace = importOpencode(exportFake)
    const failed = trace.steps.find((step) => step.tool === 'send_email')
    const result = trace.steps.find((step) => step.type === 'tool_result' && step.tool === 'send_email')
    expect(failed?.status).toBe('failed')
    expect(result?.output).toContain('blocked')
  })

  it('masks secrets, emails and home paths', () => {
    const trace = importOpencode(exportFake)
    const all = trace.steps.map((step) => step.input + step.output).join(' ')
    expect(all).not.toContain('sk-abcdefghijklmnop')
    expect(all).toContain('[redacted key]')
    expect(all).not.toContain('tester@example.com')
    expect(all).toContain('[redacted email]')
    expect(all).not.toContain('tester')
    expect(all).not.toContain('C:\\Users')
  })

  it('shows unknown for a missing time and token count', () => {
    const trace = importOpencode(exportFake)
    const reply = trace.steps.find((step) => step.type === 'answer')
    expect(reply?.durationMs).toBe(0)
    expect(reply?.tokens).toBe(0)
  })

  it('falls back to one step for an empty export', () => {
    const trace = importOpencode({ messages: [] })
    expect(trace.steps).toHaveLength(1)
    expect(trace.steps[0]?.type).toBe('error')
  })
})
