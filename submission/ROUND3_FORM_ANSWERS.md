# BriefReady — Round 3 Submission Pack

Prepared for **Team F12** · CodeAstra India 2026 · 14 December 2026.

**Every member files their own Round 3 entry.** The official rule is one submission per participant per round, not one per team: each member files the same project, names the role they held and states the part they built in their own words. Vignesh K, the team leader, is responsible for checking that all four entries are filed before the deadline. Nobody submits on another member's behalf. The public product and repository links are final. The Google Drive link must be replaced with the uploaded `BriefReady-Round3-Project.pdf` before the entries are submitted.

> **Do not submit until the Google Drive link is filled in.** Everything else in this pack is ready to copy.

## 1. Final links

### Working project link

```text
https://briefready-self.vercel.app
```

### Source-code repository

```text
https://github.com/Vickyy-Ft/briefready
```

### Updated project PDF

Upload `submission/BriefReady-Round3-Project.pdf` to Google Drive, set sharing to **Anyone with the link → Viewer**, then paste it here:

```text
TODO: Google Drive link to BriefReady-Round3-Project.pdf
```

Open the Drive link in a private window before submitting.

---

## 2. Copy-paste form answers

Every member can reuse the shared project answers below (project name, description, links, features, technology, changes, testing, external services and AI disclosure). Each member must write their own role and contribution in the individual sections; do not submit identical personal answers for another person.

### Team name

```text
F12
```

### Project name

```text
BriefReady
```

### Short description

```text
BriefReady turns messy client intake into an evidence-backed draft brief, a delivery checklist and a prioritised clarification list before a freelancer quotes. It accepts up to five labelled sources — email, call notes, messages or documents — and keeps every Confirmed or Unclear item tied to an exact quote from the correct source. Cross-source contradictions are shown with both sides and never auto-resolved. Rules run privately in the browser; optional AI can add suggestions but cannot overrule the rules result. The freelancer can save local-first workspace versions, share only selected questions through an expiring client portal, import the answers and keep working without exposing the internal brief. A deterministic exporter then turns the reviewed brief and a stated build goal into a copyable or downloadable prompt for coding agents, with confirmed requirements separated from unresolved decisions and no external AI call.
```

### Working project link

```text
https://briefready-self.vercel.app
```

### Source-code repository link

```text
https://github.com/Vickyy-Ft/briefready
```

### Updated project PDF link

```text
TODO: Google Drive link to BriefReady-Round3-Project.pdf
```

### What features have you completed?

```text
The deployed product now covers the complete pre-quote journey.

1. Multi-source intake: up to five labelled sources (email, call, WhatsApp, document or other), 6,000 characters each and 18,000 in total. Each source has its own exact offset space, so every quote points back to the correct document.
2. Evidence review: Confirmed, Unclear and Missing items with source-labelled quotes. A final gate re-checks source.text.slice(start, end) === quote.text for every primary and related quote. Missing items never carry a quote.
3. Within-source & cross-source conflicts: value, revision and polarity disagreements (within one source or across sources, including page count, budget, deadline, platform and payments) become Unclear items that show both quotes, source labels and a targeted clarification question. Legitimate ranges and explicit numbered phases are kept distinct. BriefReady never silently picks a winner.
4. Decision coverage & brief readiness: up to ten tracked decisions adapt by project category (Automatic, Website, Mobile app, Logo design, Graphic design, Video editing, Content writing), showing readiness %, pending critical decisions and the next question to ask.
5. Editable outputs & human verification: Markdown brief (with Out of scope and Future considerations sections), checklist and prioritised questions (top 3 shown first with Copy top questions, plus 300-character link-length warnings); copy, Word (.docx), PDF (.pdf), Markdown or plain-text download and formatted print. Brief and checklist use Confirmed items only; unresolved fields read exactly "To be confirmed". Review cards support user verification and undo.
6. Local-first workspaces: up to five workspaces with 30 versions each, saved after analysis, AI merge, client reply, manual save and debounced edits. The drawer shows a line diff and change summary, supports restore and rename, and requires confirmation for erase-one or erase-everything.
7. Client clarification portal: an opt-in, unguessable link that contains only the selected questions and project title. The client answers without an account and never sees the internal brief, source text or review items. Links expire in 1, 3 or 7 days, can be refreshed, applied to the brief or withdrawn immediately. The management key stays in the creator's browser.
8. Optional AI assist: off by default, same-origin serverless call, provider key held server-side, exact-quote validation, conservative merge and a rules-only fallback on any failure.
9. Sentinel UI: warm paper/ink light theme, matching dark theme, yellow highlights, red unresolved marks, green confirmed states, self-hosted Inter, IBM Plex Mono and Source Serif 4, keyboard navigation and responsive layouts.
10. Coding-agent prompt exporter: enter what you want to build and BriefReady generates a deterministic Markdown prompt with only Confirmed requirements, numbered R1…Rn, source labels, checklist state, unresolved decisions, conflicts and open questions. Copy or download it for OpenCode, Antigravity or another assistant. It calls no AI service and never invents a missing client decision.
11. Reliability: empty, whitespace-only, over-limit, malformed, expired, revoked, duplicated and failed actions have visible states; in-flight controls disable; refresh restores the local workspace; failures never show a false success.
```

### Technology and implementation details

```text
React 18, TypeScript (strict), Vite 5 and Tailwind CSS for the interface. The core is a pure, synchronous TypeScript rules engine with no React, storage or network imports. It contains deterministic extractors, a 30+ term vague-word dictionary, ten tracked decisions, within-source and cross-source conflict detection, decision resolution and exact quote offsets across independent source spaces.

The hard invariants are enforced in code and tests: every Confirmed or Unclear quote is re-verified against its own source with source.text.slice(start, end) === quote.text; Missing items have no quote; brief and checklist fields use Confirmed evidence only; unresolved fields read exactly "To be confirmed"; conflicts retain both sides; AI cannot remove, relabel or overwrite a rules item, settle a tracked decision, create a trusted conflict or turn hedged/negative wording into a Confirmed fact. `finalizeAnalysis` is the single derivation point for questions, brief, checklist and counts, so AI merges, multi-source merges and reply updates cannot drift from the rules pipeline.

Workspace history is browser-local (`localStorage`): five workspaces, 30 versions each, coalesced identical states, bounded retries and explicit erase. The share service is same-origin Vercel serverless code. It validates with Zod, enforces same-origin POSTs, bounds every payload, hashes the management key, rate-limits per IP and writes one private JSON record per link to a connected Vercel Blob store with a 1–7 day TTL. Application-level expiry is checked on every read, so revoked and expired links stop immediately even if Blob deletion is delayed. Only questions, answers and link metadata enter that store; the brief and source text never do. Vercel maps the nested routes through explicit `api/share/[token]/*` files, and the deployment fails closed when no share store is configured.

Optional AI runs through a same-origin Vercel function using an Anthropic or OpenAI-compatible adapter. The public deployment uses Groq. The API validates JSON with Zod, applies a 20-second provider timeout and a best-effort IP limit, and the browser maps quotes with word-boundary-aware, successive occurrences, drops unlocatable quotes, keeps only the part of an AI quote not already covered by rules evidence and demotes AI-only decisions, conflicts and hedged/negative wording to Unclear. The model ID and key are environment variables, never hardcoded.

The coding-agent prompt exporter is a pure client-side function (`src/lib/prompt.ts`). It filters to Confirmed, verified, non-conflicted items, groups them by category, assigns stable R1…Rn IDs, keeps checklist state and lists unresolved decisions, conflicts and questions under a separate "do not guess" section. The user's build goal is capped at 1,000 characters and saved with the workspace. The preview, Copy and Download actions use the same generated string. It never calls a model or API and does not send the brief anywhere.

Testing uses Vitest, React Testing Library, Playwright, axe-core and V8 coverage. The final run has 724 unit/component/API tests across 32 files, 9 Playwright journeys, 95.88% statement / 86.11% branch / 97.76% function / 95.88% line coverage on the rules engine, and passing ESLint, strict typecheck and production build. The repository is MIT-licensed and deployed on Vercel with strict security headers.
```

### Changes since Round 2

```text
Round 2 delivered a single-source review with exact quotes, decision coverage, editable outputs and a client-reply update. Round 3 turns that into a complete pre-quote workspace.

1. Client clarification portal (new): opt-in expiring links, a public question-only page, answer submission, manager refresh/apply and immediate revoke. The internal brief and source text are never sent to the client or stored in the share record.
2. Versioned local-first workspace (new): saved versions, line diffs, change summaries, restore, rename and visible erase. Work survives refresh and remains local to the browser.
3. Multi-source intake and cross-source conflict detection (new): up to five labelled sources with independent offset spaces; contradictions remain Unclear with both sides visible.
4. Sentinel UI redesign (new): the product was re-skinned in the supplied palette with warm paper, ink, yellow highlights, red unresolved marks and green confirmed states, in both light and dark themes, using self-hosted typography. The supplied logo now appears in the app header and favicons.
5. Share infrastructure hardening: the production store is now a private Vercel Blob store with an application-level expiry check, explicit nested routes and a fail-closed configuration instead of a silent in-memory fallback.
6. Coding-agent handoff (new): a deterministic prompt exporter turns the reviewed brief and a stated build goal into a copyable/downloadable Markdown task for coding agents. Only Confirmed requirements are listed as requirements; conflicts and open questions are kept separate and must be asked about, not guessed.
7. Reliability and testing: 724 tests across 32 files, 9 Playwright journeys, production share API smoke coverage, and explicit empty/error/in-flight states for repeated actions.

Round 2's core hard rules are unchanged: exact quotes, Confirmed-only brief and checklist, unresolved fields exactly "To be confirmed", no invented facts and rules-first AI.
```

### Three major improvements for Round 3

```text
1. Client clarification portal: a client-facing page that receives only the questions the freelancer selected. It has no account, no brief, no source text and no review items. The link is unguessable, expires in 1/3/7 days and can be withdrawn. Imported answers still pass through the exact-quote reply pipeline.

2. Versioned local-first workspace: explicit saved versions with a line diff and change summary. The user can see what changed after a reply, restore an earlier state, rename the workspace or erase all local data. Nothing is synced or silently stored on a server.

3. Multi-source intake and contradiction handling: call notes, email and documents can be analysed together with a label on every quote. When sources disagree, the item stays Unclear and shows both sides, both source labels and a question; the product never auto-picks a winner.

Additional shipped feature: a deterministic coding-agent prompt exporter. It converts the reviewed brief and the user's build goal into a copyable/downloadable prompt that contains only Confirmed requirements and keeps every unresolved decision, conflict and question in a separate "do not guess" section. It uses no external AI service; the supplied logo is also integrated into the app header and favicons.
```

### Evidence and testing

```text
- 724 Vitest unit, component and API tests pass across 32 files.
- 9 Playwright Edge journeys pass, including a creative brief with human verification and two clarification rounds: full paste-to-copy flow; examples and decision coverage; cross-source contradiction evidence; workspace persistence and erase; complete client-link/portal/import/revoke journey; coding-agent prompt copy/download/persistence; keyboard-only navigation; axe WCAG 2.2 A/AA scan.
- Engine coverage: 95.88% statements, 86.11% branches, 97.76% functions, 95.88% lines.
- Prompt exporter tests cover Confirmed-only requirements, conflict/question separation, deterministic output, empty-goal safety, exact clipboard copy and Markdown download.
- Lint, strict typecheck and production build pass on the final code.
- Production share API smoke check against the deployed private Blob store: create 201, public read 200, answer submission 200, managed read 200, revoke 200, subsequent public read 410 with the terminal state. Only the selected questions and answers were stored.
- Production browser journey passed in a clean context: create a link, verify the portal contains only questions, submit an answer, refresh the manager, apply to the brief, revoke the link and confirm the withdrawn state. No console or page errors.
- Live production AI check: `/api/analyze` returned 200 with four exact-quote items, AI-suggested items appeared in Review, and a forced network failure kept the rules-only result with a non-blocking status.
- The production API uses explicit nested routes for /api/share/<token>, /manage, /replies and /revoke; these were deployed and verified after the Round 2 catch-all route produced 404s.
- GitHub Actions runs lint, typecheck, tests, build and the Playwright suite on the public repository.
- Manual light/dark and narrow-mobile checks were performed in Microsoft Edge (Chromium); the axe scan covers the initial screen, analysed review, expanded questions view and populated prompt view. Automated checks are not a substitute for a screen-reader or cross-browser audit.
- No structured external user testing was collected in Round 3. The team tested the deployed journeys internally; no feedback has been invented.
```

### Known limitations

```text
English is the only supported language. Extractors are heuristic, so unusual phrasing can be missed or labelled incorrectly. Multi-source conflict detection covers common value and polarity disagreements, not every possible contradiction. The coding-agent prompt is only as good as the reviewed brief and the user's build goal; it is a deterministic handoff, not an autonomous planner. Workspace history is browser-local: clearing site data or switching browsers loses it, and there is no account sync. Client links depend on the configured Vercel Blob store; if it is unavailable, link actions show an error while the local brief keeps working. The share rate limit is best-effort per serverless instance and is not a durable quota. Clarification rounds share the workspace source and character limits. Client answers are untrusted text and may still remain Unclear or Missing after re-analysis. AI assist is optional, requires deployment configuration and is not part of the offline guarantee. Automated accessibility checks are not a full screen-reader, zoom or cross-browser audit. The brief is a drafting aid, not legal or commercial advice.
```

### External services and accounts

```text
The submitted public deployment needs:
- GitHub: public source repository and CI.
- Vercel: static hosting, serverless functions and the private Blob store used for expiring client links.
- Groq (optional): OpenAI-compatible provider for AI assist, configured with a server-side API key. The product is fully usable without it.

No database, account system, email service, analytics service or paid design tool is required for the submitted flow. A custom domain is optional. A production team may choose paid Vercel or Groq capacity for higher limits, but the judging flow does not depend on a paid plan.
```

### AI tools and models used

```text
AI coding assistant: OpenCode, with the model reported by the environment as DeepSeek V4.1 Flash Free (provider ID "opencode"). It implemented and tested the engine changes, UI redesign, workspace history, share API, client portal, documentation and submission assets under the team's direction. The team leader reviewed the final claims, ran the deployed journeys and approved the submission. No other AI coding tools were used.

Optional runtime AI: Groq's OpenAI-compatible API, model "openai/gpt-oss-120b". It runs only when the user enables AI assist and the deployment has a server-side key. The request text is sent to Groq for that call; the app does not store or log it. AI output is advisory: it must contain an exact quote, it cannot remove or relabel a rules item, and any failure falls back to the rules-only result. No API key is included in the repository, client bundle, screenshots or this PDF.
```

### Individual contributions

The official form asks each participant to select one role — Backend, Frontend, AI / ML, Design / UI-UX, Product / Research or Presentation / Demo — and describe the part they built in their own words. These are the team's agreed ownership statements and suggested role selections. Each member should write their own answer in the first person.

```text
Vignesh K (Team Leader) — suggested role: Product / Research
Product scope, rules-engine architecture, integration, QA and release. Set the Round 3 scope and hard rules, reviewed the multi-source conflict model and share privacy boundary, coordinated integration, built the deterministic coding-agent prompt exporter, ran final QA and deployment verification, and prepared the submission.

Sivadharshan M — suggested role: Frontend
Sentinel redesign, responsive and accessible layouts, light/dark themes, client portal presentation, prompt UI and export/print polish. Owned the React component structure, visual system and logo integration.

Vishnu Priya R — suggested role: Product / Research
Rules edge cases, quote verification, multi-source fixtures, workspace and share tests, prompt-exporter tests and testing documentation. Owned the regression evidence and known-limitations review.

Harish S — suggested role: Backend / AI / ML
Same-origin APIs, Vercel Blob share store, Zod validation, management-key handling, security headers and deployment configuration. Owned the production share smoke check, optional AI adapter and fail-closed behaviour.
```

These are the team's agreed ownership statements. Each member should be able to explain and demonstrate the area listed; see `docs/CONTRIBUTIONS.md`.

### Structured feedback

```text
No structured external user testing was completed before the Round 3 deadline. The team tested the deployed flow internally across the examples, multi-source contradictions, workspace history, the client portal and repeated/error actions. We have not invented user feedback, interviews or metrics.
```

---

## 3. Manual submission checklist

- [ ] Regenerate the PDF if any product text, metric or screenshot changes.
- [ ] Upload `submission/BriefReady-Round3-Project.pdf` to Google Drive.
- [ ] Set the PDF link to **Anyone with the link → Viewer**.
- [ ] Open the PDF link in a private window and confirm it loads without sign-in.
- [ ] Open the live product link in a private window and run the core flow, including a client link.
- [ ] Open the GitHub repository in a private window and confirm it is public, licensed and shows the latest commit.
- [ ] Replace every `TODO` above with the final Drive link.
- [ ] Confirm the deployed site is the latest build and AI fallback is non-blocking.
- [ ] Confirm no API key, share token or management key appears in the PDF, README or repository.
- [ ] Confirm every Team F12 member has filed their own Round 3 entry, with their own role and contribution.
- [ ] Each member submits once; a second entry from the same person is not counted.
- [ ] Vignesh K confirms all four entries are filed before the deadline.
- [ ] Submit by the Round 3 deadline.
