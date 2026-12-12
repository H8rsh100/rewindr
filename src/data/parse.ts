import { STEP_TYPES, type FailureKind, type StepStatus, type StepType, type Trace, type TraceStep } from './types.ts'

const FAILURES: FailureKind[] = ['loop', 'forbidden_tool']
const STATUSES: StepStatus[] = ['ok', 'failed']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

export type ParseResult = { ok: true; trace: Trace } | { ok: false; errors: string[] }

export function parseTrace(value: unknown): ParseResult {
  const errors: string[] = []

  if (!isRecord(value)) return { ok: false, errors: ['Trace must be a JSON object.'] }

  const name = asString(value.name)
  if (!name) errors.push('"name" must be a non-empty string.')

  const allowedTools = Array.isArray(value.allowedTools)
    ? value.allowedTools.filter((tool): tool is string => typeof tool === 'string')
    : null
  if (!allowedTools) errors.push('"allowedTools" must be an array of strings.')

  if (!Array.isArray(value.steps) || value.steps.length === 0) {
    return { ok: false, errors: [...errors, '"steps" must be a non-empty array.'] }
  }

  const steps: TraceStep[] = []

  value.steps.forEach((raw, index) => {
    const at = `steps[${index}]`
    if (!isRecord(raw)) {
      errors.push(`${at} must be an object.`)
      return
    }

    const id = asString(raw.id)
    if (!id) errors.push(`${at}.id must be a string.`)

    const type = asString(raw.type)
    if (!type || !STEP_TYPES.includes(type as StepType)) {
      errors.push(`${at}.type must be one of ${STEP_TYPES.join(', ')}.`)
    }

    const label = asString(raw.label)
    if (!label) errors.push(`${at}.label must be a string.`)

    const input = asString(raw.input)
    if (input === null) errors.push(`${at}.input must be a string.`)

    const output = asString(raw.output)
    if (output === null) errors.push(`${at}.output must be a string.`)

    const durationMs = asNumber(raw.durationMs)
    if (durationMs === null) errors.push(`${at}.durationMs must be a positive number.`)

    const tokens = asNumber(raw.tokens)
    if (tokens === null) errors.push(`${at}.tokens must be a positive number.`)

    const status = asString(raw.status)
    if (!status || !STATUSES.includes(status as StepStatus)) {
      errors.push(`${at}.status must be "ok" or "failed".`)
    }

    const failure = asString(raw.failure)
    if (failure && !FAILURES.includes(failure as FailureKind)) {
      errors.push(`${at}.failure must be "loop" or "forbidden_tool".`)
    }

    if (errors.length > 24) return

    steps.push({
      id: id ?? `step-${index}`,
      type: (type as StepType) ?? 'thought',
      label: label ?? '',
      tool: asString(raw.tool) ?? undefined,
      input: input ?? '',
      output: output ?? '',
      durationMs: durationMs ?? 0,
      tokens: tokens ?? 0,
      status: (status as StepStatus) ?? 'ok',
      failure: failure as FailureKind | undefined,
      note: asString(raw.note) ?? undefined,
    })
  })

  if (errors.length > 0) return { ok: false, errors: errors.slice(0, 8) }

  return {
    ok: true,
    trace: { name: name!, allowedTools: allowedTools!, steps },
  }
}

export function parseTraceJson(text: string): ParseResult {
  try {
    return parseTrace(JSON.parse(text))
  } catch {
    return { ok: false, errors: ['File is not valid JSON.'] }
  }
}

/** A step repeats a tool call when the same tool receives the same input. */
export function repeatsOf(trace: Trace, index: number): number {
  const step = trace.steps[index]
  if (!step || step.type !== 'tool_call' || !step.tool) return 0
  return trace.steps
    .slice(0, index + 1)
    .filter((s) => s.type === 'tool_call' && s.tool === step.tool && s.input === step.input).length
}

export function forbiddenToolOf(trace: Trace, index: number): string | null {
  const step = trace.steps[index]
  if (!step || step.type !== 'tool_call' || !step.tool) return null
  return trace.allowedTools.includes(step.tool) ? null : step.tool
}
