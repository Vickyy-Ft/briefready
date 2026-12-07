# Architecture

BriefReady is a single-page React app with a pure TypeScript rules engine. The optional AI assist is a same-origin serverless function. The offline, rules-only path is the source of truth; AI can add suggestions but cannot weaken or remove a rules result.

## High-level flow

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant Engine as Rules engine
    participant Brief as Brief/checklist/questions
    participant API as /api/analyze
    participant LLM as Optional provider

    User->>UI: Paste request, Analyse
    UI->>Engine: analyze(input)
    Engine->>Engine: Extract, detect conflicts, resolve, verify
    Engine->>Brief: Build derived outputs
    Brief-->>UI: Items, stats, brief, checklist, questions
    UI-->>User: Review, brief, checklist, questions
    opt AI assist is enabled
        UI->>API: POST { request }
        API->>LLM: Provider request
        LLM-->>API: JSON items
        API-->>UI: Validated items
        UI->>Engine: Merge + finalize
        Engine-->>UI: Updated analysis
    end
    User->>UI: Paste client reply, Update brief
    UI->>Engine: analyzeWithReply(original, reply)
    Engine-->>UI: Updated analysis with reply-origin items
```

## Request lifecycle

1. **Input.** The textarea is capped at 6,000 characters. Empty input is rejected inline. The request is kept in React state only.
2. **Rules analysis.** `analyze(input)` runs synchronously with no network, storage or React dependencies. It returns an `Analysis` object.
3. **Immediate render.** The Review tab shows item cards, summary counts and a source panel with highlights. The Brief, Checklist and Questions tabs receive generated values.
4. **Optional AI.** If and only if the user enabled AI assist, the browser posts the same request to `/api/analyze`. The rules UI is already usable; AI updates it only if the request succeeds.
5. **Editing.** Brief, checklist and question text live in React state. Editing does not mutate the source request or the generated engine result.
6. **Reply update.** A second textarea accepts the client's reply. The engine re-runs on `original + separator + reply`, and the UI marks reply-origin/resolved items.

## Engine modules

`src/engine` is deliberately free of React, browser and network imports.

| Module          | Responsibility                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text.ts`       | Regex scanning, range trimming, overlap checks, quote construction. Default quotes are the matched phrase; clause mode is used for responsibilities, acceptance language and conflicts. Long quotes fall back to a sentence, then a clause, then a 120-character word-safe window. |
| `extract.ts`    | Confirmed extractors (deliverables, features, platform, dates, budget, quantity, responsibilities, definition of done, content ownership) and vague-term extraction. Emits exact `Quote` ranges.                                                                                   |
| `vagueTerms.ts` | Plain-data dictionary of 30+ vague words and phrases with reasons and priorities.                                                                                                                                                                                                  |
| `decisions.ts`  | Ten tracked decisions, their labels, question text, priority, decision order and settlement predicate.                                                                                                                                                                             |
| `resolve.ts`    | Adds Missing items for decisions never settled. If an Unclear item already links to a decision, that item represents the gap instead of creating a duplicate Missing item. Existing Missing items are removed when a later pass settles them.                                      |
| `conflicts.ts`  | Detects tensions such as urgency vs. scope, single page vs. page list, and login vs. no-login. Emits an Unclear conflict item with a primary quote, related quotes and a "which matters more" question.                                                                            |
| `verify.ts`     | The final gate. Removes Confirmed/Unclear items without exact in-range quotes, removes Missing items that carry a quote, and drops invalid related quotes.                                                                                                                         |
| `questions.ts`  | One question per Unclear/Missing item, deduplicated, sorted by priority then decision order. Injects `You wrote "…":` for Unclear items. Builds the ready-to-send message from included questions only.                                                                            |
| `brief.ts`      | Renders the Markdown brief. Filled sections use Confirmed quotes only; empty fields read `To be confirmed`; Unclear items appear only under Needs clarification.                                                                                                                   |
| `checklist.ts`  | Confirmed deliverable/feature rows plus `<Decision>: To be confirmed` rows for unresolved decisions.                                                                                                                                                                               |
| `analyze.ts`    | Public orchestration: `analyze`, `analyzeWithReply`, `finalizeAnalysis`. Re-runs verification and resolution after any item-set change.                                                                                                                                            |

The public API is exported from `src/engine/index.ts`. `finalizeAnalysis` is the only place that derives questions, brief, checklist and stats, so AI merges and reply updates cannot drift from the rules pipeline.

## Quote verification

Every item carries the original quote text plus `start` and `end` offsets. The invariant is:

```ts
input.slice(quote.start, quote.end) === quote.text;
```

`verifyQuote` also checks that offsets are integers, in range and non-empty. `verifyItems` applies the invariant to every primary and related quote before display.

Missing items have `quote: null`. They are the only items allowed to have no quote. If a Missing item somehow receives a quote, verification removes it.

This invariant is tested directly and with a property test that slices fixtures at random points and re-verifies all quotes. The UI renders highlight ranges from the same offsets rather than searching for quote text again.

## Decision resolution

The engine tracks ten decisions:

1. Pages and screens
2. Features
3. Content ownership
4. Design and branding
5. Platform and technology
6. Deadline
7. Budget
8. Revisions
9. Definition of done
10. Hosting and maintenance

A Confirmed item settles a decision only if the decision's predicate accepts it. For example, a confirmed page list settles pages/screens; a generic constraint does not settle hosting. Settlement and linkage are recalculated after verification, after AI merge, and after a client reply.

Unclear items linked to a decision suppress the corresponding Missing item. This keeps the question list to one question per gap instead of asking both "What is the deadline?" and "You wrote 'quickly': what is the exact deadline?".

## Decision coverage

The Review screen also renders a read-only coverage panel derived from the verified item set. `src/lib/coverage.ts` asks, for each of the ten decisions, whether any Confirmed item satisfies the decision's settlement predicate. If not, a linked Unclear item marks the decision as needing detail; otherwise it is missing. A decision is never marked settled by an Unclear, Missing or AI-suggested item alone. The panel shows the next included question and a shortcut to the Questions tab; it never changes the analysis.

## Questions and brief

Questions are generated from Unclear and Missing items only. Sorting is stable: high priority first, then DECISION_ORDER, then quote position and item id. Duplicate question text is removed case-insensitively. The UI shows the first eight and a "Show N more" control; the ready-to-send message uses only questions whose `include` flag is true.

The brief template is fixed:

```text
# Project brief (draft)
Status: Draft. Built only from details stated in the client's request. Items marked "To be confirmed" need the client's answer.

## Overview
## Deliverables
## Features
## Platform and constraints
## Timeline
## Responsibilities
## Budget
## Definition of done
## Needs clarification
```

The Overview uses deliverable quotes. Deliverables, features, platform/constraints, timeline, responsibilities, budget and definition-of-done sections use Confirmed quotes. If a section has no Confirmed item, it reads exactly `To be confirmed`. Unclear and Missing items appear only under Needs clarification, with their reason and question.

`showSourceQuotes` adds `(from request: "…")` inline references. Toggling it regenerates the brief; manual brief, checklist and question edits and checklist tick states are preserved, the output is marked as edited, and **Reset to generated** restores the regenerated version. A fresh Analyse or loading another example starts clean.

## Client-reply update

`analyzeWithReply(original, reply)` joins the two texts with `REPLY_SEPARATOR`:

```text
<original>

[Client reply]

<reply>
```

Offsets remain valid in the combined string. The function analyses the original alone as a baseline and the combined text as the updated result. A reply-origin Confirmed item that settles an earlier Unclear/Missing item is marked `resolvedByReply: true`, gets `origin: 'reply'`, and the stale unresolved item is removed. This also removes its duplicate question. Every item whose quote starts at or after `replyStart` is marked `origin: 'reply'`; everything earlier is `origin: 'request'`.

The UI shows an "Updated from client reply" badge. The brief is regenerated from the updated item set, so a newly confirmed budget or deadline moves into the brief.

The second reply box is not an accumulating conversation log. A later update starts again from the current original request and the current reply text.

## AI assist path

### Browser client

`src/ai/client.ts` is used only when the user enables AI assist. It:

- posts JSON `{ request }` to `/api/analyze` with a 20-second client timeout;
- parses the response with Zod (`src/ai/schema.ts`);
- finds every returned quote with exact `indexOf` on the original request;
- drops any quote that cannot be located;
- tags survivors `source: 'ai'` and gives them a category, decision key and suggested question where possible.

No AI item is trusted because the model says so; the same `verifyItems` gate runs after merge.

### Serverless function

`api/analyze.ts` is a Vercel function that:

- accepts POST only;
- rejects requests without a matching same-origin `Origin`/`Host`;
- requires JSON and a non-empty request of at most 6,000 characters;
- applies a best-effort in-memory limit of 10 requests per minute per IP;
- selects Anthropic or OpenAI from `LLM_PROVIDER`, with `LLM_API_KEY`, `LLM_MODEL` and optional `LLM_BASE_URL`; an OpenAI-compatible endpoint such as Groq works with `LLM_PROVIDER=openai` and its base URL;
- sends the exact system prompt specified by the build brief, placing the request in `<request>` tags;
- applies a 20-second provider timeout;
- validates provider output with Zod;
- never logs the request body or provider payload;
- returns a generic error on any failure.

The handler is self-contained so Vercel can run it as ESM. It imports only `zod`; the response schema is defined inside `api/analyze.ts` rather than through an extensionless relative import. An earlier deployment returned 500 because the compiled ESM entry could not resolve `../src/ai/schema`; the deployment log and fix are documented in the Round 2 submission.

Provider model names are never hardcoded. Missing configuration returns a 503, which the UI treats as a non-blocking AI failure.

### Merge policy

`src/ai/merge.ts` keeps the rules result authoritative:

1. Locate every returned quote exactly; drop any quote that is not found.
2. If an AI item is wholly covered by rules ranges, drop the AI item.
3. If an AI item partially overlaps rules ranges, subtract the rules ranges and keep the longest meaningful remainder after trimming edge punctuation and connectors and rejecting generic fragments such as "Build a". If no meaningful remainder survives, drop the item.
4. Deduplicate by label/category/quote and add the item.
5. Re-run `finalizeAnalysis`, which re-verifies quotes and re-resolves decisions.

This means AI can add a detail the rules missed, or settle a Missing decision if the confirmed quote satisfies the decision predicate. It cannot remove, relabel or overwrite a rules item; the rules item keeps its span and label. The build brief also says "the more cautious label wins" on overlap. The implementation chooses "rules item is never relabelled" and retains only the uncovered AI detail; the ambiguity and rationale are documented in [DECISIONS.md](DECISIONS.md).

## UI state

`App.tsx` owns:

- `input`, `analysis`, `brief`, `checklist`, `questions`;
- manual-edit flags for the brief, checklist and questions, plus checklist tick states;
- the active tab, review filter and selected item;
- the selected example and derived decision coverage;
- AI toggle/status and request token;
- client reply text and status;
- copy/status messages local to their components.

The source panel uses verified quote offsets to build non-overlapping highlight segments. Selecting a quote selects the item, clears the filter and switches to Review; selecting a card scrolls back to the quote. The layout is two columns on desktop and stacked on mobile. The source panel is sticky on large screens.

Request text can be rendered only as React text nodes. There is no `dangerouslySetInnerHTML`, no inline style attribute and no inline script. Export/download helpers create a temporary object URL and anchor, then revoke it.

## Performance

The engine is synchronous. The performance suite runs 15 timed samples after warm-up on a 6,000-character request (including a dense variant) and asserts the median is under 50 ms. No network or storage is involved in the rules path.

## Security boundaries

- Browser: same-origin only; no third-party assets, analytics or storage.
- Serverless: secrets stay in environment variables; request bodies are never logged; CORS is effectively same-origin via the Origin/Host check.
- Deployment: `vercel.json` sets a strict CSP (`default-src 'self'`, no inline scripts/styles), HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and a restrictive permissions policy.
- Content: pasted text is data. It is never interpolated into HTML or executed.

See [RESPONSIBLE_DESIGN.md](RESPONSIBLE_DESIGN.md) for the privacy, oversight and accessibility position.
