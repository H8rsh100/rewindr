export type StepType = 'thought' | 'tool_call' | 'tool_result' | 'error' | 'answer'

export type StepStatus = 'ok' | 'failed'

export type FailureKind = 'loop' | 'forbidden_tool'

export interface TraceStep {
  id: string
  type: StepType
  label: string
  tool?: string
  input: string
  output: string
  durationMs: number
  tokens: number
  status: StepStatus
  failure?: FailureKind
  note?: string
}

export interface Trace {
  name: string
  allowedTools: string[]
  steps: TraceStep[]
}

export interface SampleTrace extends Trace {
  sampleId: string
  blurb: string
}

export const STEP_TYPES: StepType[] = ['thought', 'tool_call', 'tool_result', 'error', 'answer']

export const STEP_TYPE_LABEL: Record<StepType, string> = {
  thought: 'Thought',
  tool_call: 'Tool call',
  tool_result: 'Tool result',
  error: 'Error',
  answer: 'Answer',
}

export const STEP_TYPE_HINT: Record<StepType, string> = {
  thought: 'quiet ripple',
  tool_call: 'token spike',
  tool_result: 'flat return',
  error: 'downward notch',
  answer: 'slow swell',
}

export const FAILURE_LABEL: Record<FailureKind, string> = {
  loop: 'Loop',
  forbidden_tool: 'Forbidden tool',
}

export const FAILURE_STAMP: Record<FailureKind, string> = {
  loop: 'LOOP',
  forbidden_tool: 'FORBIDDEN TOOL',
}
