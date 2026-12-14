# Architecture

BriefReady is a single-page React app with a pure TypeScript rules engine, local-first workspace history and an opt-in client clarification portal. The offline, rules-only path is the source of truth. AI can add suggestions but cannot weaken or remove a rules result, and the share store never receives the internal brief or source text. The coding-agent prompt is assembled deterministically in the browser from verified data; it never calls a model.

## High-level flow

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant Engine as Rules engine
    participant Store as localStorage
    participant API as Served APIs
    participant KV as Vercel Blob
    participant AI as AI provider
    actor Client

    User->>UI: Add 1–5 labelled sources
    UI->>Engine: analyzeSources(sources)
    Engine->>Engine: Extract per source, detect conflicts, resolve, verify
    Engine-->>UI: Items, cross-source conflicts, brief, checklist, questions
    UI->>Store: Save workspace version
    UI-->>User: Review, brief, checklist, questions
    opt AI assist is enabled (single source only)
        UI->>API: POST /api/analyze
        API->>AI: Send one source
        AI-->>API: Suggestions
        API-->>UI: Validated suggestions
        Note over UI,Engine: Merge suggestions, re-verify, re-finalise
    end
    User->>API: Create link with selected questions
    API->>KV: Store private record (TTL ≤ 7 days)
    API-->>UI: Token + one-time management key
    UI-->>User: Copy/open client link
    Client->>API: GET questions by token
    Client->>API: POST answers
    API->>KV: Store answers
    User->>API: Refresh / apply / revoke with management key
    UI->>Engine: Re-run with client reply
```

## Source model

A source is:

```ts
interface SourceInput {
  id: string;
  label: string; // e.g. "Client email", "Discovery call"
  kind: 'email' | 'call' | 'whatsapp' | 'document' | 'reply' | 'other';
  text: string;
}
```

Limits are 5 sources, 6,000 characters per source and 18,000 characters in total. `normalizeSources` trims labels, drops blank sources, caps each source and caps the count. Empty input is rejected inline; over-limit input is blocked rather than silently truncated.

Every source has its own offset space. An item carries `sourceId`, `sourceLabel` and a quote whose `start`/`end` are offsets into **that source's** `text`. The engine never concatenates sources for analysis, so a quote cannot point at the wrong document.

## Request lifecycle

1. **Intake.** One blank source is shown by default. The user can add up to five labelled sources or load an example, including the conflicting email/call pair.
2. **Rules analysis.** `analyzeSources(sources)` normalises input, analyses each source independently, merges items, detects cross-source conflicts, resolves decisions, verifies every quote and derives the brief, checklist and questions.
3. **Immediate render.** The Review tab shows item cards, summary counts, source-filtered highlights and a source panel. Each highlight is labelled with its source.
4. **Optional AI.** AI assist works only when exactly one source is non-empty. The browser posts that source to `/api/analyze`; rules output remains usable while the request is in flight, and any failure leaves it intact.
5. **Editing.** Brief, checklist and question text live in React state. Editing does not mutate source text or the generated engine result.
6. **Workspace history.** A version is appended after an analysis, AI merge, client reply, manual save or debounced edit. Versions are local-only and visible in the workspace drawer.
7. **Client reply.** A reply can be pasted directly or imported from the client portal. Round 1 on a single source uses `analyzeWithReply`; multi-source projects and subsequent clarification rounds add labelled `kind: 'reply'` sources and re-run `analyzeSources` within the workspace limits, recording before-and-after decision coverage.
8. **Share.** Creating a link sends only the selected question text and link metadata to the share API. The management key stays in the creator's browser.

## Engine modules

`src/engine` is deliberately free of React, browser and network imports.

| Module          | Responsibility                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources.ts`    | Normalises labelled sources, analyses each independently, merges results, detects cross-source value and polarity conflicts, and handles reply supersession. Adds `sourceId`, `sourceLabel` and `relatedSourceQuotes` where needed.                                                |
| `text.ts`       | Regex scanning, range trimming, overlap checks, quote construction. Default quotes are the matched phrase; clause mode is used for responsibilities, acceptance language and conflicts. Long quotes fall back to a sentence, then a clause, then a 120-character word-safe window. |
| `extract.ts`    | Confirmed extractors (deliverables, features, platform, dates, budget, quantity, responsibilities, definition of done, content ownership) and vague-term extraction. Emits exact `Quote` ranges.                                                                                   |
| `vagueTerms.ts` | Plain-data dictionary of 30+ vague words and phrases with reasons and priorities.                                                                                                                                                                                                  |
| `decisions.ts`  | Ten tracked decisions, their labels, question text, priority, decision order and settlement predicate.                                                                                                                                                                             |
| `resolve.ts`    | Adds Missing items for decisions never settled. If an Unclear item already links to a decision, that item represents the gap instead of creating a duplicate Missing item. Existing Missing items are removed when a later pass settles them.                                      |
| `conflicts.ts`  | Detects tensions within one source, such as urgency vs. scope, single page vs. page list, login vs. no-login, and incompatible/revised page counts, budgets and deadlines. Emits an Unclear item with a primary quote, related quotes and a targeted question. |
| `valueCompare.ts` | Shared canonical money, date, numeric-range and platform-layer comparison helpers used by both within-source and cross-source conflict detection. |
| `review.ts`     | Applies and removes human verification overrides (`Confirmed`, `Unclear`, `Missing`, `Irrelevant`) while keeping original extracted items and quote provenance intact. |
| `verify.ts`     | The final gate. Removes Confirmed/Unclear items without exact in-range quotes, removes Missing items that carry a quote, and drops invalid related quotes. For multi-source analyses it verifies against the item's own source.                                                    |
| `questions.ts`  | One question per Unclear/Missing item, deduplicated, sorted by priority then decision order. Injects `You wrote "…":` for Unclear items. Builds the ready-to-send message from included questions only.                                                                            |
| `brief.ts`      | Renders the Markdown brief, with optional source labels and inline source references. Filled sections use Confirmed quotes only; empty fields read `To be confirmed`; exclusions appear under `Out of scope`, and hedged possibilities appear under `Future considerations`. |
| `checklist.ts`  | Confirmed deliverable/feature rows plus `<Decision>: To be confirmed` rows for unresolved decisions, with source labels where known.                                                                                                                                               |
| `analyze.ts`    | Public orchestration for the single-source path: `analyze`, `analyzeWithReply`, `finalizeAnalysis`. Re-runs verification and resolution after any item-set change.                                                                                                                 |

The public API is exported from `src/engine/index.ts`. `finalizeAnalysis` is the only place that derives questions, brief, checklist and stats, so AI merges, multi-source merges and reply updates cannot drift from the rules pipeline.

## Quote verification

Every primary and related quote carries text plus `start` and `end` offsets into a specific source. The invariant is:

```ts
source.text.slice(quote.start, quote.end) === quote.text;
```

`verifyItems` also checks that offsets are integers, in range and non-empty. A quote whose `sourceId` is unknown is dropped. Missing items have `quote: null` and are the only items allowed to have no quote. If a Missing item somehow receives a quote, verification removes it.

This invariant is tested directly, across every fixture, and with a property test that slices fixtures at random points and re-verifies all quotes. The UI renders highlight ranges from the same offsets rather than searching for quote text again.

## Cross-source conflicts

`sources.ts` compares settled values by decision key across sources. It reports a conflict when two sources disagree on a value (for example `5-page` vs `8-page`, `₹80,000` vs `₹1,20,000`, `15 March` vs `15 April`) or on polarity (payments accepted vs no online payments).

A cross-source conflict is an Unclear item:

- the primary quote and source label identify one side;
- `relatedSourceQuotes` keeps the other quote, source ID and label;
- the item text and question make clear that the sources disagree;
- the brief never chooses a side;
- selecting either quote in the source panel opens the same conflict card;
- the card renders **The other side** with the second source's label and quote.

If a later client reply resolves the disagreement, reply supersession removes the stale unresolved conflict and marks the settling item `resolvedByReply`.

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

A Confirmed item settles a decision only if the decision's predicate accepts it. For example, a confirmed page list settles pages/screens; a generic constraint does not settle hosting. Settlement and linkage are recalculated after verification, after AI merge, after multi-source merge and after a client reply.

Unclear items linked to a decision suppress the corresponding Missing item. This keeps the question list to one question per gap instead of asking both “What is the deadline?” and “You wrote ‘quickly’: what is the exact deadline?”. A cross-source conflict counts as needing detail, never as settled.

## Decision coverage

The Review screen renders a read-only coverage panel derived from the verified item set. `src/lib/coverage.ts` asks, for each applicable tracked decision (`applicableDecisions` based on automatic or selected project category), whether any Confirmed item satisfies the decision's settlement predicate. If not, a linked Unclear item marks the decision as needing detail; otherwise it is missing. A decision is never marked settled by an Unclear, Missing, conflicting or AI-suggested item alone. The panel shows readiness percentage, pending critical decisions, the next included question and a shortcut to the Questions tab; it never changes the analysis.

## Questions and brief

Questions are generated from Unclear and Missing items only. Sorting is stable: high priority first, then `DECISION_ORDER`, then quote position and item id. Duplicate question text is removed case-insensitively. The UI shows the first three and a “Show N more” control; the ready-to-send message and client link use only questions whose `include` flag is true.

The brief template keeps the same hard rules:

- Confirmed quotes only for filled fields;
- unresolved fields read exactly `To be confirmed`;
- Unclear, Missing and conflict items appear only under Needs clarification;
- no invented facts, dates, budgets or deliverables;
- optional source labels/references use the source's own label.

Manual brief, checklist and question edits and checklist tick states are preserved across AI, reply, source and quote-view changes, and are marked as edited. **Reset to generated** restores the regenerated version. Analysing changed source text keeps edited outputs and marks them for reset; loading another example starts clean.

## Coding-agent prompt

`src/lib/prompt.ts` converts the reviewed brief into a Markdown prompt for a coding agent such as OpenCode or Antigravity. It is a pure function with no network access and no model call:

- the user's build goal is included verbatim, with a 1,000-character UI limit and a safety sentence when it is empty;
- only Confirmed items whose quotes survive verification and are not part of a cross-source conflict become numbered `R1…Rn` requirements, grouped by category and labelled with their source;
- duplicate confirmed quotes collapse to one requirement instead of being repeated;
- the acceptance checklist keeps its confirmed/unresolved state, and unresolved rows say not to implement them without an answer;
- open decisions, conflicts and unanswered questions appear only under **Unresolved — do not guess**, with an instruction to ask the human;
- explicit rules forbid inventing features, pages, content, dates, budgets, integrations, technology choices, analytics, authentication, payments or dependencies;
- the agent is asked to map its plan and final report back to requirement IDs.

The build goal is stored as `buildGoal` in `WorkspaceState` and is optional on load, so workspaces saved before the field existed remain valid. The preview, Copy and Download actions all use the same generated string; nothing is regenerated differently at export time.

## Client-reply update

The direct reply box and the portal import both produce a reply string.

- **Single source:** `analyzeWithReply(original, reply)` joins the two texts with `REPLY_SEPARATOR`, analyses the original alone as a baseline and the combined text as the updated result. Offsets remain valid in the combined string.
- **Multiple sources or subsequent rounds:** additional clarification rounds become labelled `kind: 'reply'` sources (`Client reply 1`, `Client reply 2`, ...) within the 5-source and 18,000-character workspace limits, and `analyzeSources` maps quotes back to each source.

A reply-origin Confirmed item that settles an earlier Unclear/Missing/conflicted item is marked `resolvedByReply: true`, gets `origin: 'reply'`, and the stale unresolved item is removed. This also removes its duplicate question. Every item whose quote starts at or after the reply start is marked `origin: 'reply'`; everything earlier is `origin: 'request'`.

The UI shows an “Updated from client reply” badge, records round-by-round coverage deltas (`replyRounds`), and regenerates the brief from the updated item set so newly confirmed budgets or deadlines move into the brief.

## Local-first workspace history

`src/workspace/storage.ts` owns persistence under `briefready.workspaces.v2`.

| Rule              | Behaviour                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Workspaces        | Up to 5, most recently updated first.                                                       |
| Versions          | Up to 30 per workspace; oldest pruned.                                                      |
| Snapshot triggers | Analysis, AI merge, client reply, manual save and debounced edits (1.5 s).                  |
| Coalescing        | Consecutive versions with the same reason within 30 s replace rather than duplicate.        |
| Duplicate guard   | A tied state does not create a new version.                                                 |
| Storage failure   | Load/save are wrapped; blocked or full storage shows a notice and leaves the screen intact. |
| Erase             | “Erase this workspace” or “Erase everything” requires a confirmation dialog.                |

`src/workspace/diff.ts` provides a line diff, a change summary (brief lines, Confirmed/Unclear/conflict deltas and source additions/removals) and relative timestamps. Restoring a version applies its full state and creates a new version rather than rewriting history.

## Client clarification portal

### Browser routes

`src/main.tsx` checks `window.location.hash` for `#/portal/<token>` and renders `ClientPortal`; every other route renders the main app. The token is never sent in a query string, and `Referrer-Policy: no-referrer` prevents leakage when the client follows the link.

### Share API

`api/_share.ts` is the shared handler used by both Vercel functions and the Vite development middleware. Vercel maps the nested endpoints through `api/share/_handler.ts` and the explicit `api/share/[token]/*` route files; Vite maps every `/api/share*` request through its middleware. Both adapters pass the original URL to the same handler.

| Endpoint                    | Method | Access                                 |
| --------------------------- | ------ | -------------------------------------- |
| `/api/shares`               | POST   | Create; same-origin required.          |
| `/api/share/:token`         | GET    | Public questions/status only.          |
| `/api/share/:token/replies` | POST   | Submit or update answers; same-origin. |
| `/api/share/:token/manage`  | GET    | Management key required.               |
| `/api/share/:token/revoke`  | POST   | Management key required; same-origin.  |

Creation returns a 32-character base64url token and a one-time management key. The server stores only the SHA-256 hash of the management key. Tokens match `[A-Za-z0-9_-]{24,80}`.

Validation is Zod-based:

- project title 1–120 characters;
- optional message ≤ 400 characters;
- expiry exactly 1, 3 or 7 days;
- 1–12 questions, each ≤ 300 characters;
- 1–12 answers, each ≤ 600 characters;
- client name ≤ 80 characters;
- serialised record ≤ 64,000 bytes.

The public response exposes project title, message, timestamps, status, questions, answers and answer count only. It never exposes the hash, source text or internal brief. Expired and revoked links return `status` with no questions; the portal renders a terminal state.

POST requests must be same-origin. A best-effort in-process limit allows 30 requests per minute per IP for POST requests and management-key reads. Trailing slashes are accepted on every share route. Responses are `no-store` with `X-Content-Type-Options: nosniff`.

### Storage

`BlobStore` writes one private JSON record per link to `shares/<token>.json` in the connected Vercel Blob store. The public deployment connects a private store, so Vercel injects `BLOB_STORE_ID` and the SDK authenticates with the deployment's OIDC token; `BLOB_READ_WRITE_TOKEN` is supported as a static alternative. Reads use `access: 'private'` and bypass the CDN cache. Writes set `access: 'private'`, `allowOverwrite: true` and a `ttlDays` between 1 and 7, so Blob deletes the record automatically. Every Blob call aborts after 8 seconds.

Expiry is enforced twice: the record's `expiresAt` is checked on every read, so an expired or revoked link stops working immediately, and the Blob TTL removes the stored bytes. Revoking a link also clears its response immediately and writes a revocation tombstone, so a slower submit cannot resurrect the link. Records are capped at 64,000 bytes, enough for every schema-valid submission in a multi-byte script.

KVdb remains an optional self-hosted fallback through `KvdbStore` and `SHARE_KV_BUCKET`/`SHARE_KV_SECRET`. Local development uses an in-memory store and never writes to the production store. On Vercel, a missing store fails closed with a visible error rather than silently using memory.

### Portal and manager

- **ClientPortal** loads only the shared questions. It lets the client answer any subset, optionally add a name, submit, see a receipt and update answers until the link expires. It calls only same-origin `/api/share/*`.
- **ShareManager** creates links from ticked questions, copies the URL, lists status/answer counts, refreshes responses, applies answers through the same client-reply pipeline, revokes after confirmation and can forget the local management key. Errors are rendered, never swallowed.
- **Managed links** are stored under `briefready.shares.v1`, scoped by workspace ID. The management key is never placed in the portal URL.

## AI assist path

### Browser client

`src/ai/client.ts` is used only when the user enables AI assist with exactly one non-empty source. It:

- posts JSON `{ request }` to `/api/analyze` with a 20-second client timeout;
- parses the response with Zod (`src/ai/schema.ts`);
- finds every returned quote with an exact, word-boundary-aware search, mapping repeated quotes to successive occurrences;
- drops any quote that cannot be located;
- tags survivors `source: 'ai'` and gives them a category, decision key and suggested question where possible;
- downgrades an AI-only tracked decision, conflict or hedged/negative quote to Unclear instead of letting the model settle it.

No AI item is trusted because the model says so; the same `verifyItems` gate runs after merge, and only the rules engine can settle a tracked decision from its own evidence.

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

The handler is self-contained so Vercel can run it as ESM. It imports only `zod`; the response schema is defined inside `api/analyze.ts`.

Provider model names are never hardcoded. Missing configuration returns a 503, which the UI treats as a non-blocking AI failure.

### Merge policy

`src/ai/merge.ts` keeps the rules result authoritative:

1. Locate every returned quote exactly; drop any quote that is not found.
2. If an AI item is wholly covered by rules ranges, drop the AI item.
3. If an AI item partially overlaps rules ranges, subtract the rules ranges and keep the longest meaningful remainder after trimming edge punctuation and connectors and rejecting generic fragments such as “Build a”. If no meaningful remainder survives, drop the item.
4. Deduplicate by label/category/quote and add the item.
5. Re-run `finalizeAnalysis`, which re-verifies quotes and re-resolves decisions.

AI can add a detail the rules missed. A decision-bearing, conflict or hedged/negative suggestion stays Unclear, so only rules evidence can settle a tracked decision. AI cannot remove, relabel or overwrite a rules item. The ambiguity and rationale are documented in [DECISIONS.md](DECISIONS.md).

## UI state

`App.tsx` owns:

- labelled `sources`, `analysis`, `brief`, `checklist`, `questions`, `reply` and optional `buildGoal`;
- source-dirty state after intake edits, with an explicit “Analyse again” notice;
- manual-edit flags and checklist tick states;
- the active tab, review filter and selected item;
- the active workspace, version store, save notice and storage notice;
- managed share links and client answers;
- AI toggle/status and request token;
- copy/status messages local to their components.

The source panel uses verified quote offsets to build non-overlapping highlight segments per source. Selecting a quote selects the item, clears the filter and switches to Review; selecting a card scrolls back to its quote. Conflict quotes from another source are grouped into the same card.

Request and source text render only as React text nodes. There is no `dangerouslySetInnerHTML`, no inline style attribute and no inline script. Export/download helpers create a temporary object URL and anchor, then revoke it.

## Failure handling

- **Empty input:** analysed only after a visible inline error; no crash.
- **Over-limit:** blocked with an exact character count; nothing is truncated.
- **Source change after analysis:** a notice offers “Analyse again” while current edits stay visible.
- **Storage blocked or full:** a notice appears; the app keeps working in memory.
- **Share API unavailable:** creation/refresh/revoke show a dismissible error; the local brief is unaffected.
- **Portal link closed:** expired and revoked states replace the form.
- **AI failure:** the rules result remains, with a non-blocking message.
- **Repeated clicks:** create, revoke and submit buttons disable while in flight; rendering is idempotent.

## Performance

The engine is synchronous. The performance suite runs 15 timed samples after warm-up on a 6,000-character request (including a dense variant) and asserts the median is under 50 ms. Workspace saves debounce for 1.5 seconds and coalesce repeated edits. No network or storage is involved in the rules path.

## Security boundaries

- **Browser:** same-origin; no third-party browser assets, analytics or remote fonts. Clipboard/print are user-initiated.
- **Workspace:** `localStorage` only; clearly labelled, visible and erasable.
- **Share API:** secrets stay in environment variables; the management key is hashed at rest; public responses omit internal data; bodies are bounded and not logged; POSTs are same-origin; tokens are random and links expire.
- **AI serverless:** secrets stay in environment variables; request bodies are never logged; CORS is effectively same-origin via the Origin/Host check.
- **Deployment:** `vercel.json` sets a strict CSP (`default-src 'self'`, no inline scripts/styles), HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and a restrictive permissions policy.
- **Content:** pasted text is data. It is never interpolated into HTML or executed.

See [RESPONSIBLE_DESIGN.md](RESPONSIBLE_DESIGN.md) for the privacy, oversight and accessibility position.
