# BriefReady

**Live demo:** [briefready-self.vercel.app](https://briefready-self.vercel.app) · **Source:** [github.com/Vickyy-Ft/briefready](https://github.com/Vickyy-Ft/briefready)

Turn one vague client request into an editable draft brief, a delivery checklist and a prioritised set of clarification questions. The rules engine runs entirely in the browser. Optional AI assist is off by default and never required.

BriefReady is deliberately small: no accounts, no database, no analytics and no third-party runtime assets. Pasted text is treated as data, every quote is verified against the source, and the brief only fills fields with words the client actually wrote.

## Screenshots

Captured from the running product; the AI assist shot comes from a local live-provider test. No mockups.

### Decision coverage

![Decision coverage panel showing 0 of 10 decisions settled, 2 needing detail and 8 missing, with the next question](docs/screenshots/round2-coverage-light.png)

The coverage panel turns ten tracked decisions into a single readiness view. Each status is derived from verified items: only a Confirmed item can settle a decision.

### Review, light theme

![Review tab showing 1 Confirmed, 2 Unclear and 8 Missing items with source highlights](docs/screenshots/review-light.png)

### Brief, light theme

![Brief tab with the editable draft Markdown and unresolved fields reading To be confirmed](docs/screenshots/brief-light.png)

| Questions, dark theme                                                                     | Review, mobile                                                                                 |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![Questions tab with prioritised editable questions](docs/screenshots/questions-dark.png) | ![Mobile layout with the source text above the Review tab](docs/screenshots/review-mobile.png) |

### Fully covered, dark theme

![All ten decisions settled for a detailed request, so no client questions are needed](docs/screenshots/round2-coverage-complete-dark.png)

### Example gallery

![Example request gallery with the vague website loaded plus bakery store, fitness app and detailed brief alternatives](docs/screenshots/round2-examples.png)

### Optional AI assist

![AI assist adding a verified, AI-suggested constraint while the rules items remain visible](docs/screenshots/ai-assist-dark.png)

Captured from a live Groq test through the OpenAI-compatible adapter. The added constraint is marked **AI-suggested**; the rules result remains authoritative.

## What it does

1. Paste a client request (up to 6,000 characters) or load one of four examples, then select **Analyse**.
2. Review every item as **Confirmed**, **Unclear** or **Missing**, with the exact quote highlighted in the original text.
3. Check the **Decision coverage** panel: ten decisions, each marked as settled, needing detail or missing, with the next question.
4. Edit the generated brief, checklist and questions. Copy them, download Markdown or plain text, or print the draft.
5. Paste the client's reply to fold new confirmations into the brief. Reply-origin items are marked and resolved questions disappear.

The default example is `Build a modern website quickly`: it produces **1 Confirmed, 2 Unclear, 8 Missing**, with "modern" and "quickly" quoted as unclear wording. The **Detailed brief** example settles all ten decisions and removes every question, which makes the difference between a vague request and a ready brief easy to demonstrate.

## Quick start

Requires Node.js 18 or newer (Node 20 recommended).

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. No environment variables are needed for the rules-only product.

## Scripts

| Script                  | Purpose                                                |
| ----------------------- | ------------------------------------------------------ |
| `npm run dev`           | Start the Vite development server.                     |
| `npm run build`         | Type-check and build the production app into `dist/`.  |
| `npm run preview`       | Preview the production build locally.                  |
| `npm run lint`          | Run ESLint over the repository.                        |
| `npm run typecheck`     | Run TypeScript with `--noEmit`.                        |
| `npm test`              | Run the Vitest unit, property and component suites.    |
| `npm run test:watch`    | Run Vitest in watch mode.                              |
| `npm run test:coverage` | Run Vitest with V8 coverage for `src/engine`.          |
| `npm run test:e2e`      | Run the Playwright smoke and axe accessibility checks. |
| `npm run format`        | Format the repository with Prettier.                   |
| `npm run format:check`  | Check formatting without writing.                      |

## Environment variables

AI assist is optional. These values are read only by the serverless function in `api/analyze.ts`; no secret is exposed to the browser.

| Variable       | Required | Description                                                            |
| -------------- | -------- | ---------------------------------------------------------------------- |
| `LLM_PROVIDER` | No       | `anthropic` or `openai`.                                               |
| `LLM_API_KEY`  | No       | Provider API key. Keep it in the deployment environment, never in Git. |
| `LLM_MODEL`    | No       | Provider model ID. There is no hardcoded default.                      |
| `LLM_BASE_URL` | No       | Optional custom endpoint, for example an OpenAI-compatible gateway.    |

Groq works through the OpenAI-compatible adapter: set `LLM_PROVIDER=openai`, `LLM_BASE_URL=https://api.groq.com/openai/v1`, a Groq model ID in `LLM_MODEL`, and your key in `LLM_API_KEY`. The key stays in the server environment and is never sent to the browser.

Copy `.env.example` to `.env` for local server work. `.env*` files are ignored except the example.

If the variables are absent, AI assist returns a configuration error; the app keeps the rules result and shows a non-blocking message.

## Deployment

The production deployment is [https://briefready-self.vercel.app](https://briefready-self.vercel.app). It is public and does not require a Vercel account. Vercel builds `master` from [the public repository](https://github.com/Vickyy-Ft/briefready).

On Vercel:

1. Import the repository.
2. Keep the detected build command (`npm run build`) and output directory (`dist`).
3. Optionally add the `LLM_*` environment variables for AI assist.
4. Deploy. `vercel.json` supplies the CSP and security headers, and allows 30 seconds for `api/analyze`.
5. Keep Deployment Protection disabled for the production domain so reviewers can open the link in a private window.

Local `vite` development does not serve `/api/analyze`. Use `vercel dev` if you want to exercise the serverless AI path locally; otherwise the AI toggle fails gracefully and the rules result remains available.

The serverless entry point is deliberately self-contained: Vercel runs it as ESM, so it imports only the `zod` package and does not rely on extensionless imports outside `api/`.

## Architecture

```mermaid
flowchart LR
  R[Pasted request] --> E[Rules engine]
  subgraph PURE[Pure TypeScript engine]
    E --> X[Extractors and vague terms]
    X --> C[Conflict detection]
    C --> D[Decision resolution]
    D --> V[Exact quote verification]
    V --> O[Questions, brief and checklist]
  end
  O --> UI[Review / Brief / Checklist / Questions tabs]
  UI --> A[Copy, export and print]
  UI --> AI[Optional AI assist]
  AI --> M[Merge suggestions and re-finalize]
  M --> UI
  UI --> CR[Client reply]
  CR --> E
```

The engine is synchronous and has no React, browser storage or network imports. The optional AI layer sends one same-origin POST to `/api/analyze`; failures always leave the rules result intact. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full data flow.

## Project structure

```text
api/                  Vercel serverless AI endpoint
e2e/                  Playwright smoke and axe checks
src/engine/           Pure rules engine, fixtures and engine tests
src/ai/               Optional AI client, schema and merge policy
src/components/       UI components
src/lib/              Clipboard and export helpers
src/test/             Vitest setup
docs/                 Architecture, testing, design and delivery notes
```

## Key technical decisions

- **Rules first.** The product works with AI off and with no network. AI is an optional enhancement.
- **Exact quotes only.** Confirmed and Unclear items carry a `start`/`end` range. Every quote is re-verified with `input.slice(start, end) === quote.text` before display. Missing items have no quote.
- **No invention.** The brief and checklist use Confirmed items only. Unresolved fields read exactly `To be confirmed`, and Unclear items appear only in the brief's "Needs clarification" section.
- **Cautious AI merge.** AI suggestions may add items but never remove or relabel a rules item. If a quote partially overlaps rules evidence, only the uncovered part is kept, after trimming connectors and generic fragments; rules always win on the overlap. The policy is recorded in [docs/DECISIONS.md](docs/DECISIONS.md).
- **Privacy by default.** No request storage, no logging, no analytics and no third-party browser assets. The only outbound request is the opt-in AI call.
- **Human review.** Every output is editable, copyable and printable. The brief is a draft, not a contract.

## Libraries and services

- **Runtime:** React 18, React DOM, Zod.
- **Build and styling:** Vite 5, TypeScript (strict), Tailwind CSS, PostCSS, Autoprefixer.
- **Testing:** Vitest, React Testing Library, user-event, jest-dom, Playwright, axe-core/playwright, V8 coverage.
- **Quality:** ESLint, typescript-eslint, Prettier.
- **Hosting:** Vercel for static hosting and the optional serverless endpoint.
- **AI:** Groq through the OpenAI-compatible adapter in production; Anthropic and other OpenAI-compatible providers are supported when configured. No model name is hardcoded.

See [docs/DISCLOSURES.md](docs/DISCLOSURES.md) for the full disclosure list.

## Limitations

- English is the only supported language. The extractor is heuristic, so rules extraction can misread words out of context; phrasing outside its dictionaries may be missed or labelled incorrectly.
- No request text is persisted; refreshing the page loses the current work.
- Client-reply updates use the current original request plus the current reply box. A second reply replaces the first rather than accumulating history.
- Manual edits and checklist ticks are preserved across AI, reply and source-quote regeneration. The trade-off is that new confirmations do not appear in an edited draft until the user chooses **Reset to generated**; a fresh Analyse starts clean.
- AI assist requires deployment configuration and may be unavailable. It is not part of the offline guarantee.
- The in-memory rate limit is best-effort and resets when a serverless instance is recycled.
- Automated axe checks are one part of accessibility assurance; a manual audit is still recommended.
- The brief is a drafting aid, not legal or commercial advice.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Testing](docs/TESTING.md)
- [Responsible design](docs/RESPONSIBLE_DESIGN.md)
- [Disclosures](docs/DISCLOSURES.md)
- [Decisions](docs/DECISIONS.md)
- [Contributions](docs/CONTRIBUTIONS.md)
- [Roadmap](docs/ROADMAP.md)

## Status

All five build phases and the Round 2 additions are implemented. As of the final verification run on 8 December 2026:

- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm test` reports **512 passing tests** across 22 files.
- `npm run test:e2e` reports **4 passing Playwright tests** (full flow, example gallery and coverage, keyboard-only flow, and axe WCAG 2.2 A/AA checks).
- `npm run build` succeeds.
- Engine coverage is **97.91% statements / 91.61% branches / 100% functions / 97.91% lines** (`npm run test:coverage`).

See [docs/TESTING.md](docs/TESTING.md) for the fixture list and test scope.

## Licence

Released under the [MIT License](LICENSE).
