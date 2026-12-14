import type { Trace, TraceStep } from '../data/types.ts'
import { maskText, maskValue } from './mask.ts'

interface OcPart {
  type?: string
  text?: string
  tool?: string
  state?: {
    status?: string
    input?: unknown
    output?: unknown
    error?: unknown
    time?: { start?: number; end?: number }
  }
  files?: unknown[]
}

interface OcMessage {
  info?: { role?: string; time?: { created?: number; completed?: number } }
  parts?: OcPart[]
}

interface OcExport {
  info?: { title?: string; directory?: string }
  messages?: OcMessage[]
}

export function looksLikeOpencode(value: unknown): value is OcExport {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return Array.isArray(record.messages) && record.messages.length > 0 && !Array.isArray(record.steps)
}

function shortLabel(text: string, fallback: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  if (!line) return fallback
  const cut = line.slice(0, 64)
  return line.length > 64 ? cut.replace(/[,;:.!?-]+$/, '') + '...' : cut
}

function stepAt(part: OcPart): { start?: number; end?: number } {
  return part.state?.time ?? {}
}

/** Turn an OpenCode session export into a Rewindr trace. Nothing leaves the browser. */
export function importOpencode(raw: unknown): Trace {
  const data = raw as OcExport
  const steps: TraceStep[] = []
  const tools = new Set<string>()
  let index = 0

  const push = (step: Omit<TraceStep, 'id'>) => {
    index += 1
    steps.push({ id: 'oc' + String(index).padStart(3, '0'), ...step })
  }

  for (const message of data.messages ?? []) {
    const role = message.info?.role ?? 'assistant'
    const parts = message.parts ?? []

    for (const part of parts) {
      if (part.type === 'text' && part.text) {
        if (role === 'user') {
          push({
            type: 'thought',
            label: 'Operator prompt',
            input: maskText(part.text),
            output: '',
            durationMs: 0,
            tokens: 0,
            status: 'ok',
            note: 'Text of the request.',
          })
        } else {
          push({
            type: 'answer',
            label: shortLabel(part.text, 'Assistant reply'),
            input: '',
            output: maskText(part.text),
            durationMs: 0,
            tokens: 0,
            status: 'ok',
          })
        }
      } else if (part.type === 'reasoning' && part.text) {
        push({
          type: 'thought',
          label: shortLabel(part.text, 'Reasoning'),
          input: '',
          output: maskText(part.text),
          durationMs: 0,
          tokens: 0,
          status: 'ok',
        })
      } else if (part.type === 'tool' && part.tool) {
        const tool = part.tool
        tools.add(tool)
        const time = stepAt(part)
        const durationMs = time.start && time.end ? Math.max(0, time.end - time.start) : 0
        const failed = part.state?.status === 'error'
        const input = maskValue(part.state?.input)
        const output = failed ? maskValue(part.state?.error) : maskValue(part.state?.output)
        push({
          type: 'tool_call',
          label: (failed ? 'Failed call to ' : 'Call ') + tool,
          tool,
          input,
          output: '',
          durationMs,
          tokens: 0,
          status: failed ? 'failed' : 'ok',
          note: failed ? 'OpenCode returned an error for this call.' : undefined,
        })
        push({
          type: 'tool_result',
          label: failed ? 'Tool returned an error' : 'Result from ' + tool,
          tool,
          input: '',
          output,
          durationMs: 0,
          tokens: 0,
          status: 'ok',
        })
      } else if (part.type === 'patch') {
        const count = Array.isArray(part.files) ? part.files.length : 0
        push({
          type: 'tool_result',
          label: count > 0 ? 'Patch applied to ' + count + ' file(s)' : 'Patch applied',
          input: '',
          output: count > 0 ? String(count) + ' files changed' : 'files changed',
          durationMs: 0,
          tokens: 0,
          status: 'ok',
        })
      }
    }
  }

  // Detect the loop rule on the real call order: same tool, same input, three times.
  const seen = new Map<string, TraceStep[]>()
  for (const step of steps) {
    if (step.type !== 'tool_call' || !step.tool) continue
    const key = step.tool + '\u0000' + step.input
    const list = seen.get(key) ?? []
    list.push(step)
    seen.set(key, list)
    if (list.length >= 3 && list[2] === step) {
      step.status = 'failed'
      step.failure = 'loop'
      step.note = 'Same tool and same input reached three calls in this session.'
    }
  }

  const title = data.info?.title?.trim() || 'OpenCode session'
  return {
    name: title,
    allowedTools: [...tools].sort(),
    steps: steps.length > 0 ? steps : [
      {
        id: 'oc000',
        type: 'error',
        label: 'No steps in this export',
        input: '',
        output: 'unknown',
        durationMs: 0,
        tokens: 0,
        status: 'ok',
      },
    ],
  }
}
