<p>
  <img src="public/briefready-logo.jpg" alt="BriefReady logo" width="72" height="72" />
</p>

# BriefReady

**Live app:** [briefready-self.vercel.app](https://briefready-self.vercel.app) · **Demo video:** [youtu.be/pPnwKe4AUFU](https://youtu.be/pPnwKe4AUFU) · **Source:** [github.com/Vickyy-Ft/briefready](https://github.com/Vickyy-Ft/briefready)

BriefReady turns messy client intake into an editable draft brief, a delivery checklist and a prioritised set of clarification questions. Paste an email, call notes and a requirements document together, and every conclusion stays tied to the source it came from. The rules engine runs in the browser and never invents a missing fact. Optional AI assist is off by default and never required.

**Team F12** · CodeAstra India 2026 · Round 3.

## What it does

1. **Collect up to five sources.** Label each email, call note, message or document. Sources have their own exact offset space, so every highlight points back to the right text.
2. **Analyse the evidence.** Confirmed, Unclear and Missing items are derived by deterministic rules. Contradictions between sources are shown as Unclear items with **both sides**, attributed to their source; BriefReady never silently picks a winner.
3. **See decision coverage.** Ten tracked decisions show what is settled, what needs detail and what is missing, with the next question to ask.
4. **Work locally with history.** Brief, checklist and question edits are saved as local-first workspace versions. Browse a line diff, restore an earlier version, rename the workspace, or erase everything from the browser.
5. **Ask the client without sharing the brief.** Create an expiring, unguessable client link that contains only selected questions. The client answers without an account; the manager refreshes, imports the answers as a reply, and re-runs the exact-quote rules pipeline. Links can be withdrawn at any time.
6. **Edit and take it away.** Copy, download Markdown or plain text, or print a formatted draft. Unresolved fields always read exactly `To be confirmed`.
7. **Hand it to a coding agent.** Enter what you want to build and BriefReady turns the reviewed brief into a deterministic prompt for OpenCode, Antigravity or another assistant. The prompt contains only Confirmed requirements, lists conflicts and open questions as things to ask about, and explicitly forbids inventing missing decisions. It is built in the browser; no AI service or API key is used.

The default example is `Build a modern website quickly`: it produces **1 Confirmed, 2 Unclear, 8 Missing**, with “modern” and “quickly” quoted as unclear wording. **Conflicting sources** loads a client email and a discovery call that disagree about pages, budget, deadline, platform and payments. **Detailed brief** settles all ten decisions and removes every question.

## Demo video

Watch the live walkthrough of BriefReady on YouTube: [youtu.be/pPnwKe4AUFU](https://youtu.be/pPnwKe4AUFU)

- `0:00` — Intro and multi-source intake
- `0:16` — Vague request analysis, live quote verification (`Brief verification`), and 10-point decision coverage
- `0:30` — Cross-source contradiction review (`Budget conflict` and exact source quotes)
- `0:41` — Editable draft brief (`To be confirmed`), `Requirement provenance`, and exports (`.docx`, PDF, `.md`, `.txt`)
- `0:54` — Scope change detection (`Preview scope changes`, `Apply scope changes`, and `Undo scope update`)
- `1:03` — Private question-only Client Clarification Portal
- `1:13` — Deterministic coding-agent prompt, light/dark theme switch, and local-first workspace history

## Screenshots

Captured from the running product in the Sentinel light and dark themes. No mockups.

### Intake and evidence

![Multi-source intake with labelled client email and discovery call](docs/screenshots/intake-light.png)

![Review showing both sides of a cross-source budget contradiction](docs/screenshots/conflict-review-light.png)

### Local workspace history

![Workspace history with a saved version and line diff](docs/screenshots/workspace-history-dark.png)

### Coding-agent handoff

![Build goal and generated coding-agent prompt with confirmed requirements only](docs/screenshots/coding-agent-prompt-light.png)

### Client clarification portal

![Client portal containing only selected questions and answers](docs/screenshots/client-portal.png)

### Themes and mobile

| Brief, light theme                                                                             | Questions, dark theme                                                                     |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Editable brief with unresolved fields reading To be confirmed](docs/screenshots/brief-light.png) | ![Prioritised clarification questions in the dark theme](docs/screenshots/questions-dark.png) |

![Narrow mobile layout with the source panel above the review](docs/screenshots/mobile-layout.png)

## Quick start

Requires **Node.js 18 or newer** (Node 20 recommended).

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The rules engine, workspace history and client-link UI need no environment variables. In development, client links use an in-process store for the life of the Vite server.

To exercise the optional AI endpoint locally, use `vercel dev` and the `LLM_*` variables below. `npm run dev` serves the share API through Vite middleware but not `/api/analyze`; the AI toggle falls back to the rules result with a non-blocking message.

## Scripts

| Script                  | Purpose                                                     |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | Start the Vite development server.                          |
| `npm run build`         | Type-check and build the production app into `dist/`.       |
| `npm run preview`       | Preview the production build locally.                       |
| `npm run lint`          | Run ESLint over the repository.                             |
| `npm run typecheck`     | Run TypeScript with `--noEmit`.                             |
| `npm test`              | Run the Vitest engine, workspace, share, API and UI suites. |
| `npm run test:watch`    | Run Vitest in watch mode.                                   |
| `npm run test:coverage` | Run Vitest with V8 coverage for the rules engine.           |
| `npm run test:e2e`      | Run the Playwright journeys and axe accessibility checks.   |
| `npm run format`        | Format the repository with Prettier.                        |
| `npm run format:check`  | Check formatting without writing.                           |

Playwright needs Chromium once: `npx playwright install chromium`.

## Environment variables

All variables are server-side only. None is exposed to the browser.

| Variable                | Required    | Description                                                                                     |
| ----------------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| `BLOB_STORE_ID`         | Production  | Injected by connecting a private Vercel Blob store. Holds client-link records only.             |
| `BLOB_READ_WRITE_TOKEN` | Alternative | Static Blob credential. Prefer the OIDC connection; use this only when OIDC is not available.   |
| `SHARE_KV_BUCKET`       | No          | Optional KVdb bucket ID for self-hosted client links.                                           |
| `SHARE_KV_SECRET`       | No          | Optional KVdb bucket secret. Records expire in ≤ 7 days and never contain the brief or sources. |
| `LLM_PROVIDER`          | No          | `anthropic` or `openai`.                                                                        |
| `LLM_API_KEY`           | No          | Provider API key. Keep it in the deployment environment, never in Git.                          |
| `LLM_MODEL`             | No          | Provider model ID. There is no hardcoded default.                                               |
| `LLM_BASE_URL`          | No          | Optional custom endpoint, for example an OpenAI-compatible gateway.                             |

Groq works through the OpenAI-compatible adapter: set `LLM_PROVIDER=openai`, `LLM_BASE_URL=https://api.groq.com/openai/v1`, a Groq model ID in `LLM_MODEL`, and the key in `LLM_API_KEY`. If AI variables are absent, AI assist returns a controlled configuration error and the rules result remains usable.

For durable client links, connect a private Vercel Blob store to the project (`vercel storage connect <store> --yes`). Vercel injects `BLOB_STORE_ID` and the SDK authenticates with the deployment's OIDC token, so no share secret is required. `BLOB_READ_WRITE_TOKEN` is a static alternative. KVdb remains supported as an optional self-hosted fallback. Local development uses an in-memory store so tests and `npm run dev` never write to the production store.

Copy `.env.example` to `.env.local` for local server work. `.env*` files are ignored except the example.

## Deployment

The production deployment is [https://briefready-self.vercel.app](https://briefready-self.vercel.app). Vercel builds `master` from [the public repository](https://github.com/Vickyy-Ft/briefready).

1. Import the repository.
2. Keep the detected build command (`npm run build`) and output directory (`dist`).
3. Connect a private Vercel Blob store for client links. Add the optional `LLM_*` variables.
4. Deploy. `vercel.json` supplies the CSP and security headers and allows 30 seconds for `api/analyze`.
5. Keep Deployment Protection disabled for the public domain so reviewers can open it in a private window.

The share API is served by `api/shares.ts` and `api/share/[token]/*`. It validates with Zod, enforces same-origin requests, bounds every payload, rate-limits per IP and stores only the selected questions, answers and link metadata. The internal brief and source text never enter the share store.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    S[Up to 5 labelled sources] --> E[Pure rules engine]
    E --> X[Extract, verify and resolve]
    X --> C[Cross-source conflicts]
    C --> O[Brief, checklist, questions]
    O --> W[Local-first workspace versions]
    O --> U[Review / Brief / Checklist / Questions / Prompt]
    U --> A[Copy, export, print and prompt download]
    U --> AI[Optional AI assist]
    AI --> M[Merge suggestions and re-finalise]
    M --> U
    W --> U
  end
  subgraph Share
    U -->|create link| API[Same-origin share API]
    API --> KV[(Vercel Blob, private TTL)]
    KV --> P[Client portal]
    P -->|answers only| API
    API --> R[Client reply]
    R --> E
  end
```

The engine is synchronous and has no React, storage or network imports. Workspace versions live in `localStorage`. The coding-agent prompt is assembled deterministically from Confirmed items, the checklist, unresolved decisions and the user's build goal; it never calls a model. The optional AI layer sends one same-origin POST to `/api/analyze`; failures always leave the rules result intact. Client links are opt-in and contain no internal brief or source text. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```text
api/                  Vercel serverless AI and share endpoints
e2e/                  Playwright journeys and axe checks
src/engine/           Pure rules engine, fixtures and engine tests
src/workspace/        Local-first workspace storage, pruning and diffing
src/share/            Browser share API client and managed-link storage
src/ai/               Optional AI client, schema and merge policy
src/components/       UI components, including ClientPortal and WorkspaceBar
src/lib/              Clipboard, coverage and export helpers
src/test/             Vitest setup
docs/                 Architecture, testing, design and delivery notes
submission/           Round 3 form answers, project PDF and generators
```

## Hard rules

- **Rules first.** The product works with AI off and with no network. AI is an optional enhancement.
- **Exact quotes only.** Confirmed and Unclear items carry a source ID plus `start`/`end` offsets. Every quote is re-verified with `source.text.slice(start, end) === quote.text` before display. Missing items have no quote.
- **Both sides of a contradiction.** A cross-source conflict is Unclear, never resolved automatically, and keeps the primary and related quotes with their own source labels.
- **No invention.** The brief and checklist use Confirmed items only. Unresolved fields read exactly `To be confirmed`; Unclear items appear only under Needs clarification.
- **Cautious AI merge.** AI suggestions may add detail but never remove, relabel or overwrite a rules item. Rules evidence wins on overlap.
- **Prompt, not invention.** The coding-agent prompt is deterministic and contains only Confirmed requirements. Conflicts and open questions are listed separately as things to ask about, never as requirements to implement.
- **Privacy by default.** No accounts, analytics or third-party browser assets. Source text stays in the browser unless AI assist is enabled. Workspace data is visible, local and erasable. Client links share selected questions only.
- **Human review.** Every output is editable, copyable and printable. The brief is a draft, not a contract.

## Data and privacy

- **Local-first workspaces.** The latest workspace and up to 30 versions per workspace (five workspaces) are stored in `localStorage`. The optional build goal is saved with the workspace. No silent save: the workspace bar shows the version count and save time, and **Erase everything** clears workspaces and saved link keys after confirmation.
- **Client links.** Creating a link stores the project title, optional message, selected question text, answers and link metadata in a private Vercel Blob record. It never stores the internal brief, source text or review items. Public links expire in 1, 3 or 7 days; the application checks the expiry on every read and Blob deletes the record automatically after its TTL. The management key stays in the creator's browser, not in the URL.
- **AI assist.** When enabled, one source is sent to the configured provider through `/api/analyze`. Request bodies are not logged. Turning AI off keeps everything in the browser.

## Testing and status

Final verification on **14 December 2026**:

| Check                   | Result                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `npm run lint`          | Passed                                                                                    |
| `npm run typecheck`     | Passed                                                                                    |
| `npm test`              | **724 tests passed** across 32 files                                                      |
| `npm run test:e2e`      | **9 Playwright journeys passed** in Microsoft Edge (Chromium)                             |
| `npm run test:coverage` | **95.88% statements / 86.11% branches / 97.76% functions / 95.88% lines** on `src/engine` |
| `npm run build`         | Passed; production bundle built into `dist/`                                              |
| Production journey      | Create link, portal answer, refresh, apply, revoke and terminal state passed              |
| Production AI assist    | Live Groq call returned 200 and merged AI-suggested items; forced failure kept rules-only |

The E2E suite covers the full paste-to-copy flow, examples and decision coverage, cross-source contradictions, workspace persistence and erase, the complete client-link/portal/import/revoke journey, creative brief verification with multi-round replies, the coding-agent prompt copy/download/persistence flow, keyboard-only navigation and axe WCAG 2.2 A/AA scans. The Vitest suite covers the engine, single-source and multi-source analysis, workspace storage and diffing, share client, share API, client portal, ShareManager, the deterministic prompt builder and the full app. See [docs/TESTING.md](docs/TESTING.md).

## Limitations

- English is the only supported language. The extractor is heuristic, so phrasing outside its dictionaries may be missed or labelled incorrectly.
- Workspace history is browser-local. Clearing site data or using another browser loses it; there is no account sync.
- Client links depend on Vercel Blob (or the optional KVdb fallback). If the store is unavailable or no store is connected, link creation fails with a visible error while the local brief keeps working.
- The share rate limit is best-effort per serverless instance. At most 12 questions, 600 characters per answer and 64,000 bytes per record are accepted.
- Client answers are untrusted text and still pass through the exact-quote rules engine. They can remain Unclear or Missing; BriefReady does not force them into the brief.
- Additional clarification rounds share the five-source and total character limits.
- AI assist requires deployment configuration and may be unavailable. It is not part of the offline guarantee.
- Automated axe checks are one part of accessibility assurance; a manual screen-reader and cross-browser audit is still recommended.
- No structured external user testing was collected. Do not infer feedback that was not gathered.
- The brief is a drafting aid, not legal or commercial advice.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Testing](docs/TESTING.md)
- [Responsible design](docs/RESPONSIBLE_DESIGN.md)
- [Disclosures](docs/DISCLOSURES.md)
- [Decisions](docs/DECISIONS.md)
- [Contributions](docs/CONTRIBUTIONS.md)
- [Roadmap](docs/ROADMAP.md)
- [Round 3 submission pack](submission/ROUND3_FORM_ANSWERS.md)

## Libraries and services

- **Runtime:** React 18, React DOM, Zod, `@vercel/blob`, plus `docx` and `jsPDF` (loaded on demand for brief exports).
- **Build and styling:** Vite 5, TypeScript (strict), Tailwind CSS, PostCSS, Autoprefixer. Inter, IBM Plex Mono and Source Serif 4 are self-hosted.
- **Testing:** Vitest, React Testing Library, user-event, jest-dom, Playwright, axe-core/playwright, V8 coverage.
- **Quality:** ESLint, typescript-eslint, Prettier.
- **Hosting:** Vercel for static hosting and serverless functions.
- **Client links:** Vercel Blob for private, expiring share records (KVdb optional).
- **Optional AI:** Groq through the OpenAI-compatible adapter; Anthropic and other OpenAI-compatible providers are supported when configured. No model name is hardcoded.

## Licence

Released under the [MIT License](LICENSE).

## Reviewing a brief before quoting

Choose a project category or leave detection on Automatic. The coverage percentage is the number of settled applicable decisions divided by the number tracked for that project. Critical open decisions remain visible. Review cards support user verification and undo. The first three clarification questions are shown initially.

Try “Build a logo for my bakery” and compare its questions with the website preset. Try “Need 5 pages. Actually, make it 8 pages.” to see an unresolved revision. Client replies record the before and after coverage and changed decisions. Additional rounds share the workspace's five-source and total character limits. The Export menu downloads the current brief as Word, PDF, Markdown or text. Browser print remains available.

The [usability study worksheet](docs/USER_TESTING.md) records the protocol for collecting genuine participant feedback.

## Recent improvements

1. **Scope change detection:** Compares an updated client reply against the agreed brief (`detectScopeChanges` in `src/engine/scope.ts`, rendered in `src/components/ScopeChangePanel.tsx`) to flag already agreed, new, conflicting, removed, and answered requirements with preview-before-apply and undo.
2. **Requirement provenance:** Tags every brief entry as `Client said`, `You added`, `To be confirmed`, or `Edited by you` in the Brief editor and in Markdown, text, Word, and PDF exports while keeping `To be confirmed` verbatim.
3. **Trust evidence:** Displays live `Brief verification` counts in the Review summary bar showing how many exact quotes were re-checked against source text, confirming missing items carry no quote, and reporting any blocked AI suggestions.

## Contributors

Built by **Team F12** for CodeAstra India 2026:

- **Vignesh K** — Team Leader (product scope, rules-engine architecture, integration, deterministic prompt exporter, QA and release)
- **Sivadharshan M** — Frontend / UI (responsive design, Sentinel themes, accessibility, client portal, prompt UI and export)
- **Vishnu Priya R** — Testing / QA (rules edge cases, quote verification, multi-source fixtures, prompt tests and docs)
- **Harish S** — Backend (same-origin APIs, share store, validation, security headers and deployment)

See [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) for ownership details.
