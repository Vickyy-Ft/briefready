# BriefReady — Round 2 Submission Pack

Prepared for **Team BriefReady (F12)** · CodeAstra India 2026 · 8 December 2026.

Only the team leader, **Vignesh K**, submits. The links below are the final public links unless marked `TODO`.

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

Upload `submission/BriefReady-Round2-Project.pdf` to Google Drive, set sharing to **Anyone with the link → Viewer**, then paste it here:

```text
TODO: Google Drive link to BriefReady-Round2-Project.pdf
```

Open the Drive link in a private window before submitting.

---

## 2. Copy-paste form answers

### Team name

```text
Team BriefReady
```

### Project name

```text
BriefReady
```

### Short description

```text
BriefReady turns one vague client request into an editable draft brief, a delivery checklist and a prioritised set of questions before a freelancer quotes. It separates what the client actually confirmed, what wording is unclear and what is missing, and ties every Confirmed or Unclear item to an exact quote from the request. The rules engine runs privately in the browser, produces a decision coverage score, and never invents missing facts.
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
TODO: Google Drive link to BriefReady-Round2-Project.pdf
```

### What features have you completed?

```text
The deployed product now covers the full flow: paste a request or load one of four examples (vague 0/10, bakery 2/10, fitness 3/10, detailed 10/10 decisions settled); analyse it into Confirmed, Unclear and Missing items with exact source quotes; see a decision coverage panel showing which of ten decisions are settled, need detail or are missing; generate an editable brief, checklist and prioritised questions; copy, download or print the outputs; and paste a client reply to move new confirmations into the brief, badge reply-origin items and close resolved questions. Manual edits and tick states survive AI assist, client-reply updates and source-quote toggles until the user resets them. Overlapping and nested quotes remain separately selectable, the print view is formatted rather than raw Markdown, and over-limit text is never silently truncated. Optional AI assist is off by default, runs through a same-origin serverless endpoint, validates output and always falls back to the rules result. The interface has responsive desktop/mobile layouts, light/dark system themes, keyboard navigation, WCAG 2.2 A/AA axe checks, strict security headers and no request storage or analytics.
```

### Technology and implementation details

```text
React 18, TypeScript (strict), Vite 5 and Tailwind CSS for the UI. The core is a pure, synchronous TypeScript rules engine with deterministic extractors, a 30+ term vague-word dictionary, ten tracked decisions, conflict detection, decision resolution and exact quote offsets. A final verification gate checks input.slice(start, end) === quote.text before display; Missing items never carry a quote; the brief and checklist use Confirmed items only; unresolved fields read exactly "To be confirmed". Decision coverage reuses the same settlement predicate as the checklist and questions, so the readiness panel cannot disagree with the evidence. Optional AI uses a Vercel serverless function with a same-origin check, JSON validation, a 6,000-character cap, a best-effort 10-requests-per-minute IP limit, a 20-second provider timeout and Zod response validation; the browser drops unlocatable quotes, keeps only the part of an AI quote not already covered by rules evidence, and re-runs finalisation. Tested with Vitest, React Testing Library, Playwright, axe-core and V8 coverage; 512 unit/component/API tests across 22 files and 4 Playwright tests pass, with 100% engine function coverage. Deployed on Vercel with a strict CSP, HSTS and security headers. The repository is MIT-licensed.
```

### Changes from the original Round 1 plan

```text
Round 1 described a local prototype with deployment still to do. Round 2 is publicly deployed and the source is public. We added the two planned differentiators: a four-scenario example gallery and a read-only decision coverage panel. We kept the client-reply closing loop with reply-origin badges and resolved-question removal, but deferred a separate numeric change summary to avoid adding risk before submission. We also found and fixed a real production bug: the Vercel ESM function could not resolve an extensionless import, so the API now uses a self-contained entry point. After the first visual pass we fixed overlapping-quote selection, silent over-limit truncation, manual-edit overwrites, unticked questions leaking into exports, raw-Markdown printing and a missing favicon. We intentionally kept accounts, cloud storage, share links, PWA caching and DOCX export out of Round 2 because they would widen the privacy or reliability surface without being required.
```

### Three major improvements for Round 3

```text
1. Client clarification portal: a shareable, read-only page where the client answers only the questions the freelancer selected, with no account and no access to the internal brief. Opt-in per share, unguessable link, expiry and revoke keep commercial context controlled; imported answers still pass through the exact-quote rules engine.

2. Versioned brief workspace and change tracking: explicit local-first saved versions with a short diff showing what became Confirmed, what is still Unclear and which questions remain after each client reply. No silent storage; saving is a user action, with a visible storage indicator and one-click erase.

3. Multi-source intake and cross-source conflict detection: accept a call transcript, email thread and requirements document together, keep a source label on every quote, and surface contradictions as Unclear questions with both sides visible. Each source has its own verified offset space, and the product never auto-picks a winner.
```

### Evidence and testing

```text
- 512 Vitest unit, component and API tests pass across 22 files.
- 4 Playwright tests pass: full paste-to-copy flow, example gallery and decision coverage, keyboard-only flow, and axe WCAG 2.2 A/AA accessibility scan.
- Engine coverage: 97.91% statements, 91.61% branches, 100% functions, 97.91% lines.
- Lint, strict typecheck and production build pass.
- GitHub Actions CI passed on the final code commit, and the public production bundle matches the locally verified build.
- Live production deployment checked in a clean private context; rules-only flow works without sign-in, and the final bundle was re-checked on 8 December 2026 with zero console errors.
- Deployed /api/analyze returns 405 for GET; POST returns 200 with the production Groq key and a controlled error without it. The UI keeps the full rules result on any AI failure.
- Manual light/dark and narrow-mobile screenshots, print-media spot check and Lighthouse 100 accessibility / best practices / SEO spot checks.
- The deployed Groq path was verified on 6–7 December 2026: /api/analyze returned 200 with schema-valid suggestions, and the browser AI toggle completed without console errors while preserving the rules result. On that build, the rules-confirmed "login" stayed authoritative and the AI quote "login and SMS alerts" contributed only "SMS alerts"; a generic "Build a" prefix was discarded. On 8 December 2026 the final production endpoint returned HTTP 200 with five schema-valid, exact-quote suggestions for a fresh request. The key is stored only as a sensitive Vercel variable.
```

### Known limitations

```text
The extractor is English-only and heuristic; English is the only supported language, and rules extraction can misread words out of context or miss phrasing outside its dictionaries. The product does not store requests, so refreshing loses the current draft. A second client reply replaces the current reply box rather than accumulating history. AI assist is optional, requires deployment configuration and is not part of the offline guarantee; AI suggestions can be narrower than the model's original quote because rules-covered text is removed. Automated accessibility checks are not a substitute for a full screen-reader, zoom and cross-browser audit. The brief is a drafting aid, not legal or commercial advice. No structured external user testing was completed before the Round 2 deadline, and no feedback has been invented.
```

### AI tools and models used

```text
AI coding assistant: OpenCode, with the model reported by the environment as DeepSeek V4.1 Flash Free (provider ID "opencode"). It scaffolded the project and wrote the initial rules engine, UI, tests, serverless function and documentation under the team's direction. The team leader ran the deployed product and approved the final submission claims. No other AI coding tools were used.

Optional runtime AI: Groq's OpenAI-compatible API, model "openai/gpt-oss-120b". It runs only when the user turns on AI assist and the deployment has a key. The request text is sent to Groq for that call; the app does not store or log it. AI output is advisory: it must contain an exact quote, it cannot remove or relabel a rules item, and any failure falls back to the rules-only result.
```

### Individual contributions

```text
Vignesh K (Team Leader): Product scope, rules-engine architecture, integration, QA and release. Set the hard rules, designed the analysis-to-brief/checklist/questions flow, integrated the client-reply update, reviewed edge cases, and ran final QA and deployment verification.

Sivadharshan M: Frontend and UI, responsive design, accessibility, export and print. Owned the React interface and component structure, the desktop/mobile layouts, light/dark theming, keyboard navigation, and the copy, export and print interactions.

Vishnu Priya R: Testing and QA, rules edge cases, quote verification and documentation. Owned fixtures for the required scenarios, vague-term and decision-resolution edge cases, quote-verification and client-reply tests, and the testing and responsible-design documentation.

Harish S: Backend and serverless AI, security, validation and deployment. Owned the same-origin serverless endpoint, provider configuration, Zod validation, timeout and rate limit, security headers and the Vercel setup.
```

These are the team's agreed ownership statements. Each member should be able to explain and demonstrate the area listed; see `docs/CONTRIBUTIONS.md`.

### Structured feedback

```text
No structured external user testing was completed before the Round 2 deadline. The team tested the deployed flow internally across the four examples, the edit/copy/print paths and the client-reply update. We have not invented user feedback or interviews.
```

---

## 3. Manual submission checklist

- [ ] Regenerate the PDF if any product text or screenshot changes.
- [ ] Upload `submission/BriefReady-Round2-Project.pdf` to Google Drive.
- [ ] Set the PDF link to **Anyone with the link → Viewer**.
- [ ] Open the PDF link in a private window and confirm it loads without sign-in.
- [ ] Open the live product link in a private window and run the core flow.
- [ ] Open the GitHub repository in a private window and confirm it is public, licensed and shows the latest commit.
- [ ] Replace every `TODO` above with the final Drive link.
- [ ] Confirm the deployed site is the latest build and AI fallback is non-blocking.
- [ ] Submit once as Vignesh K; do not submit duplicate forms.
- [ ] Submit by **Wednesday 9 December 2026, 10:00 AM IST**.
