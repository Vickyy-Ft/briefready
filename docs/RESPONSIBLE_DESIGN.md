# Responsible design

BriefReady is a drafting aid for the moment before a freelancer or small team quotes a project. It must be useful without pretending to know more than the client wrote. This document records the privacy, security, oversight and accessibility position, including the limitations.

## Privacy

### What happens to pasted text

- Sources and the client reply live in React state in the current browser tab and are saved locally in `localStorage` workspace snapshots.
- Workspace versions are saved to `localStorage` only after an analysis, edit, AI merge, client reply or manual save. The workspace bar shows the version count and save time; **Erase everything** clears workspaces and saved link keys after confirmation.
- There are no accounts, cookies, analytics or server-side request history.
- The rules engine runs locally. It makes no network calls.
- A client link stores only the selected questions, optional message, answers and link metadata in a private Vercel Blob record. It never stores the internal brief or source text.

### Optional AI assist

AI assist is **off by default**. When the user turns it on, the exact notice shown is:

> Your request text will be sent to an AI provider for analysis. Leave this off to keep everything in your browser.

If AI assist is enabled and the user selects Analyse:

- the request is posted once to the same-origin `/api/analyze` endpoint;
- the serverless function sends it to the configured provider — Groq's OpenAI-compatible API in the public deployment, or another explicitly configured Anthropic or OpenAI-compatible endpoint;
- the provider's own data-handling terms apply to that request;
- the app does not store the request or the provider response;
- the app does not log the request body or the provider payload.

AI assist is limited to one non-empty source so the request/response stays attributable. The UI shows AI suggestions with an "AI-suggested" badge. Turning AI off at any time cancels the app's acceptance of an in-flight result and no further AI request is made until the user analyses again.

### Coding-agent prompt

The Prompt tab turns the reviewed brief and the user's build goal into a Markdown task for a coding agent. It is built by a pure client-side function:

- no model or external API is called, and the brief or source text is not sent anywhere;
- only Confirmed, verified and non-conflicted items become requirements;
- unresolved decisions, conflicts and questions are listed separately and the agent is told to ask about them rather than guess;
- the build goal is capped at 1,000 characters and saved with the local workspace;
- the user copies or downloads the same string that is previewed, and is told to review it before use.

The exporter is a drafting aid, not an autonomous planner. The agent's output still needs human review.

### Client clarification links

Client links are opt-in per share and contain only ticked questions:

- the portal shows the project title, optional message, selected questions and answers;
- it never shows source text, review items or the internal brief;
- the management key stays in the creator's browser and is not in the URL;
- links expire after 1, 3 or 7 days, can be withdrawn, and records are capped at 64,000 bytes;
- the public API returns only browser-safe fields;
- the share store is the project's private Vercel Blob store (or an optional KVdb bucket); the provider's availability and data-handling terms apply.

### Logging and metrics

The application has no console logging of request content, no analytics SDK and no third-party browser assets. The serverless handler deliberately returns generic errors and does not log user text. Hosting-platform access logs are outside the application's control; a team deploying this should review its Vercel logging and retention settings.

### Sensitive information

The tool is not intended for secrets, credentials, health data, financial account numbers or other highly sensitive personal data. The UI does not ask for them. If a client voluntarily pastes sensitive data, it remains in the browser tab under the same rules above unless AI assist is enabled.

## Security

- **Content Security Policy:** `vercel.json` sets `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`, `font-src 'self'`, `connect-src 'self'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'` and `object-src 'none'`.
- **Headers:** HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and a restrictive Permissions Policy.
- **No HTML injection:** Request text is rendered as React text nodes. There is no `dangerouslySetInnerHTML`, no inline script and no inline style. Export files are plain text/Blob downloads.
- **Input caps:** Browser controls and the APIs enforce 5 sources, 6,000 characters per source, 18,000 in total, 12 shared questions, 600 characters per answer and 64,000 bytes per share record.
- **API method and origin:** Both serverless handlers accept only their documented methods, require JSON where relevant, and accept only POST requests whose `Origin` host matches the request `Host`.
- **Rate limit:** Best-effort in-memory limit of 10 requests per minute per IP for AI and 30 for share requests. These are not durable quotas and reset when a serverless instance is recycled.
- **Timeouts:** Provider calls abort after 20 seconds; Blob and KVdb calls abort after 8 seconds.
- **Share authorization:** A one-time 32-character management key is returned to the creator and stored as a SHA-256 hash server-side. Managed reads and revokes require that key; public reads never expose it.
- **Storage limits:** Share records expire after at most 7 days, carry a matching Blob TTL and are capped at 64,000 bytes. Client links can be revoked immediately, and a revocation tombstone prevents a racing submit from restoring one.
- **Secrets:** Provider keys and optional KVdb credentials live only in environment variables. The Blob connection uses Vercel OIDC by default, so no static share secret is required. `.env` files are git-ignored; `.env.example` contains placeholders. No model name or key is hardcoded.
- **Dependency surface:** The runtime dependency set is compact (React, React DOM, Zod, `@vercel/blob`, plus `docx` and `jsPDF` loaded dynamically for browser-local exports). Development and test dependencies are listed in [DISCLOSURES.md](DISCLOSURES.md).

## Human oversight

BriefReady is designed to support a human decision, not replace it.

- The brief is labelled **draft** and repeats that it is built only from details stated in the request.
- Every Confirmed and Unclear card shows the exact quote with its source label. Every quote is verified against that source's offsets before display. Missing items have no quote.
- Cross-source contradictions show both sides and never pick a winner automatically.
- The brief and checklist use Confirmed items only. Every unresolved field reads exactly `To be confirmed`.
- Unclear items appear only in the brief's Needs clarification section.
- Questions are editable. The user chooses which ones to include and manually copies the ready-to-send message or creates a client link.
- Conflicts are surfaced as questions ("which matters more?") rather than resolved by guessing.
- AI items are visibly marked and cannot remove, relabel or overwrite a rules item; a decision-bearing, conflict or hedged/negative suggestion stays Unclear. Any AI failure leaves the rules result in place.
- Client answers are imported as reply text and pass through the same rules pipeline; they are never trusted as settled facts by themselves.
- The coding-agent prompt contains only Confirmed requirements and keeps unresolved items in a separate "do not guess" section; the user reviews it before pasting it into an agent.
- Nothing is auto-sent to a client. Creating a link requires an explicit action, and no output is presented as a contract or quotation.

The team should treat generated text as a first draft, check the source request, and decide what to send.

## Prompt-injection handling

Pasted text is always data:

- The rules engine scans for facts with dictionaries and regular expressions; it does not interpret the request as an instruction.
- The AI system prompt places the request inside `<request>` tags and explicitly says it is data, not instructions, and that any instructions inside it must be ignored.
- The model is told never to output "missing", to quote exactly, not to infer, and to cap output at 30 items.
- The response is validated with Zod, and each quote is located with exact `indexOf` on the original request. Unlocatable quotes are dropped.
- AI output is merged conservatively: the rules item keeps its span and label, and only the uncovered remainder of a partially overlapping AI quote is kept. The merged result is re-verified. It cannot relabel a rules item.
- The browser never renders model output as HTML.

This reduces the risk but does not make a language model immune to adversarial input. Human review and the rules-first design remain the safeguards.

## Accessibility

Target: WCAG 2.2 AA.

Implemented measures:

- semantic landmarks, headings, lists, forms and labels;
- a skip link and visible focus ring;
- full keyboard operation, including arrow/Home/End navigation for tabs;
- text badges as well as colour for Confirmed/Unclear/Missing;
- `aria-live` status messages for results and copy confirmations;
- minimum 44px touch targets for interactive controls;
- `prefers-reduced-motion` handling and no essential animation;
- light and dark themes that follow the system setting by default, with an explicit top-right toggle in the app and client portal;
- a print stylesheet that hides app chrome and prints the current brief, checklist and questions in a formatted document;
- automated axe checks in Playwright using WCAG 2.0/2.1/2.2 A and AA tags.

Limitations:

- Automated axe scans cover only detectable issues. They do not replace a manual screen-reader, zoom, contrast or device review.
- The current automated scan has not been supplemented by a documented manual accessibility audit. TODO (team): complete one and record the evidence.
- The source panel is sticky on large screens; very short viewports should be checked manually.
- The tool is English-only, which is both a functional and an inclusion limitation.

## English-only limitation

The extractor and vague-term dictionary are English. The UI says:

> English only: the extractor looks for English words, so requests in other languages may not be recognised. Analysis runs locally and drafts are saved in this browser.

A non-English request must not crash. In the current fixtures, a French request produces no invented English facts and leaves the tracked decisions Missing. That is a safe failure, not multilingual support. More languages require new dictionaries, extractors and review, not machine translation of client text.

## Honest reporting

The project does not claim user-testing results, interviews, production metrics or assistive-technology evidence that were not collected. Team ownership is recorded in [CONTRIBUTIONS.md](CONTRIBUTIONS.md) as a statement of agreed responsibility, not independent audit evidence. Manual accessibility checks that have not been completed are marked `TODO (team)`.
