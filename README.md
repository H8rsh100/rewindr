# Rewindr

A flight recorder for AI agents. Rewind the run, find the break, turn the failure into a pytest.

Live site: https://h8rsh100.github.io/rewindr/

![Rewindr at desktop width, paused on the loop](docs/screenshot.png)

## What it is

An agent run is hard to read as a chat log. Rewindr draws it as ink on moving chart paper. Each step is a line on the paper. The pen stands still and the paper scrolls past it, like a seismograph. A broken step becomes an orange rip in the sheet and a stamp.

The app has three sample runs. They are written by hand, not recorded from a real agent.

## Why it exists

A failed run is often a loop or a tool that should not have been called. Both are easy to miss in a long text log and easy to show on a plot. The app turns the failing step into a pytest file, so one bad run becomes one lasting test.

## How to run it

```bash
npm install
npm run dev
```

The dev server serves the app at `/rewindr/`, the same path as the deployed site.

```bash
npm run build    # type check and build to dist
npm run test     # vitest rules, layout and import tests
npm run lint     # oxlint
```

## How to import a log

Use **Load trace** in the top deck and pick a file. Two formats are accepted.

1. A Rewindr trace file. See the format below.
2. An OpenCode session export. The importer reads the real export shape: session info plus messages, and inside each message the text, reasoning, tool and patch parts. No file is uploaded. The conversion runs in the browser.

The importer masks keys, bearer tokens, emails and home folder paths before anything is drawn or tested. A tool call with the same input three times becomes a loop and is marked as the break.

A missing time or token count shows as `unknown`. The importer never makes a number up.

### Trace format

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

## How it works

- `src/lib/engine.ts` lays the steps on a time axis and builds the waveform for each step type.
- `src/components/PaperCanvas.tsx` draws the paper grid, the ink, the rip, the ghosts of earlier calls and the pen.
- `src/lib/opencode.ts` reads an OpenCode export and maps it to steps. `src/lib/mask.ts` hides secrets.
- `src/lib/generateTest.ts` writes the pytest file. The saved test redacts keys, emails and home paths before it prints a failure message.
- `tests/test_trace.py` holds the two rules as Python tests. Run them with a fixture:

```bash
TRACE_PATH=fixtures/loop_bad.json python -m pytest tests -q
```

## Keys

- `Space` play or pause
- `Left` / `Right` previous or next step
- `R` hold to rewind
- `Escape` stop playback

## Honest limits

- The OpenCode importer maps text, reasoning, tool and patch parts only. Subtitles, attachments and nested sub-agent sessions are skipped.
- A loop is detected from identical tool name and identical input text. A loop with a changing input is not found.
- The importer does not know the tool allow list of a real run, so it treats the tools that were used as allowed. The forbidden tool rule only fires on sample traces or on a hand written trace.
- Token counts stay unknown for imported logs. The waveform then uses the smallest height.
- The pytest template checks one rule per file: loop or forbidden tool.
- Reduced motion turns the animations off through one global CSS rule. The paper still redraws while the run plays.
- The screenshots in this repo come from a local dev server, not from the deployed site.

## License

MIT. See [LICENSE](LICENSE).
