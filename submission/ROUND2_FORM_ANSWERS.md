# BriefReady — Round 2 Submission Pack

Prepared for **Team BriefReady (F12)** · CodeAstra India 2026 · 5 December 2026.

Only the team leader, **Vignesh K**, submits. The links below are the final public links unless marked `TODO`.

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
The deployed product now covers the full flow: paste a request or load one of four examples; analyse it into Confirmed, Unclear and Missing items with exact source quotes; see a decision coverage panel showing which of ten decisions are settled, need detail or are missing; generate an editable brief, checklist and prioritised questions; copy, download or print the outputs; and paste a client reply to move new confirmations into the brief, badge reply-origin items and close resolved questions. Optional AI assist is off by default, runs through a same-origin serverless endpoint, validates output and always falls back to the rules result. The interface has responsive desktop/mobile layouts, light/dark system themes, keyboard navigation, WCAG 2.2 A/AA axe checks, strict security headers and no request storage or analytics.
```

### Technology and implementation details

```text
React 18, TypeScript (strict), Vite 5 and Tailwind CSS for the UI. The core is a pure, synchronous TypeScript rules engine with deterministic extractors, a 30+ term vague-word dictionary, ten tracked decisions, conflict detection, decision resolution and exact quote offsets. A final verification gate checks input.slice(start, end) === quote.text before display; Missing items never carry a quote; the brief and checklist use Confirmed items only; unresolved fields read exactly "To be confirmed". Decision coverage reuses the same settlement predicate as the checklist and questions, so the readiness panel cannot disagree with the evidence. Optional AI uses a Vercel serverless function with a same-origin check, JSON validation, a 6,000-character cap, a best-effort 10-requests-per-minute IP limit, a 20-second provider timeout and Zod response validation; the browser drops unlocatable quotes, drops overlaps with rules items and re-runs finalisation. Tested with Vitest, React Testing Library, Playwright, axe-core and V8 coverage; 389 unit/component tests and 4 Playwright tests pass, with 100% engine function coverage. Deployed on Vercel with a strict CSP, HSTS and security headers.
```

### Changes from the original Round 1 plan

```text
Round 1 described a local prototype with deployment still to do. Round 2 is publicly deployed and the source is public. We added the two planned differentiators: a four-scenario example gallery and a read-only decision coverage panel. We kept the client-reply closing loop with reply-origin badges and resolved-question removal, but deferred a separate numeric change summary to avoid adding risk before submission. We also found and fixed a real production bug: the Vercel ESM function could not resolve an extensionless import, so the API now uses a self-contained entry point. We intentionally kept accounts, cloud storage, share links, PWA caching and DOCX export out of Round 2 because they would widen the privacy or reliability surface without being required.
```

### Three major improvements for Round 3

```text
1. Client clarification portal: a shareable, read-only page where the client answers only the questions the freelancer selected, with no account and no access to the internal brief. Opt-in per share, unguessable link, expiry and revoke keep commercial context controlled; imported answers still pass through the exact-quote rules engine.

2. Versioned brief workspace and change tracking: explicit local-first saved versions with a short diff showing what became Confirmed, what is still Unclear and which questions remain after each client reply. No silent storage; saving is a user action, with a visible storage indicator and one-click erase.

3. Multi-source intake and cross-source conflict detection: accept a call transcript, email thread and requirements document together, keep a source label on every quote, and surface contradictions as Unclear questions with both sides visible. Each source has its own verified offset space, and the product never auto-picks a winner.
```

### Evidence and testing

```text
- 389 Vitest unit, component and API tests pass across 20 files.
- 4 Playwright tests pass: full paste-to-copy flow, example gallery and decision coverage, keyboard-only flow, and axe WCAG 2.2 A/AA accessibility scan.
- Engine coverage: 98.66% statements, 93.17% branches, 100% functions, 98.66% lines.
- Lint, strict typecheck and production build pass.
- GitHub Actions CI passed on commit d57cbff.
- Live production deployment checked in a private window; rules-only flow works without sign-in.
- Deployed /api/analyze returns 405 for GET and a controlled 503 without a production key; the UI keeps the full rules result.
- Manual light/dark and narrow-mobile screenshots, print-media spot check and Lighthouse 100 accessibility / best practices / SEO spot checks.
- The deployed Groq path was verified on 5 December 2026: /api/analyze returned 200 with schema-valid suggestions, and the browser AI toggle completed without console errors while preserving the rules result when suggestions overlapped. The key is stored only as a sensitive Vercel variable.
```

### Known limitations

```text
The extractor is English-only and heuristic; phrasing outside its dictionaries can be missed. The product does not store requests, so refreshing loses the current draft. A second client reply replaces the current reply box rather than accumulating history. AI assist is optional, requires deployment configuration and is not part of the offline guarantee. Automated accessibility checks are not a substitute for a full screen-reader, zoom and cross-browser audit. The brief is a drafting aid, not legal or commercial advice.
```

---

## 3. Manual submission checklist

- [ ] Regenerate the PDF if any product text or screenshot changes.
- [ ] Upload `submission/BriefReady-Round2-Project.pdf` to Google Drive.
- [ ] Set the PDF link to **Anyone with the link → Viewer**.
- [ ] Open the PDF link in a private window and confirm it loads without sign-in.
- [ ] Open the live product link in a private window and run the core flow.
- [ ] Open the GitHub repository in a private window and confirm it is public.
- [ ] Replace every `TODO` above with the final Drive link.
- [ ] Optional: add `LLM_API_KEY` through the Vercel dashboard or `vercel env add`, redeploy, and verify live AI; otherwise ship rules-only with the tested fallback.
- [ ] Confirm the deployed site is the latest build and AI fallback is non-blocking.
- [ ] Submit once as Vignesh K; do not submit duplicate forms.
- [ ] Submit by **Monday 7 December 2026, 10:00 PM IST**.
