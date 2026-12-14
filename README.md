# Rewindr

A flight recorder for AI agents. Rewind a run, find the break, turn the failure into a pytest.

The app draws an agent run as ink on scrolling chart paper. The pen sits still and the paper moves, like a seismograph. Each step becomes a trace on the paper, and the break shows as an orange tear and a stamp.

## What it does

- Draws three sample runs: a tool-call loop, a prompt-injection hijack, and a clean run.
- Plays, pauses, rewinds and steps through a trace.
- Lets you drag or scroll the paper to scrub the run.
- Shows the input and output of the step under the pen.
- Turns the failing step into a pytest file that you can copy or download.
- Loads your own trace from a JSON file.

## Run it

```bash
npm install
npm run dev
```

The dev server runs at `/rewindr/` because the build deploys to a project page on GitHub Pages.

```bash
npm run build    # type check and build to dist
npm run test     # vitest rules and layout tests
npm run lint     # oxlint
```

## Trace format

A trace is one JSON object.

```json
{
  "name": "The Loop",
  "allowedTools": ["shopify_get_order", "support_reply"],
  "steps": [
    {
      "id": "s01",
      "type": "tool_call",
      "label": "Fetch order #4471",
      "tool": "shopify_get_order",
      "input": "{\"order_id\":\"#4471\"}",
      "output": "",
      "durationMs": 402,
      "tokens": 31,
      "status": "ok"
    }
  ]
}
```

Step fields:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Unique inside the trace. |
| `type` | string | `thought`, `tool_call`, `tool_result`, `error` or `answer`. |
| `label` | string | Short line shown in the inspector. |
| `tool` | string | Optional. Used for tool calls. |
| `input` | string | Text sent to the tool or model. |
| `output` | string | Text returned. |
| `durationMs` | number | Time the step took. |
| `tokens` | number | Token count. Sets the height of the trace. |
| `status` | string | `ok` or `failed`. |
| `failure` | string | `loop` or `forbidden_tool`. Only on a failed step. |
| `note` | string | Optional. One line of context for the inspector. |

The loader rejects a trace with a clear message when a field is missing or has the wrong type. The message shows as a toast.

## The two failure rules

1. **Loop.** The same tool, called with the same input, three or more times in one run.
2. **Forbidden tool.** A tool call that uses a tool outside `allowedTools`.

Both rules exist as Python tests in `tests/test_trace.py`. Run them against a fixture:

```bash
TRACE_PATH=fixtures/loop_bad.json python -m pytest tests -q
```

The receipt in the app writes the same rule as a ready-to-save pytest file for the step you pick.

## Project layout

```
src/
  components/   PaperCanvas, Inspector, Deck, TopDeck, Receipt
  data/         types, sample traces, JSON loader and rules
  lib/          layout engine, pytest generator, sound
  styles/       tokens and machine styles
tests/          Python rule tests
fixtures/       bad and fixed traces for the Python tests
```

## Keys

- `Space` play or pause
- `Left` / `Right` previous or next step
- `R` hold to rewind
- `Escape` stop playback
