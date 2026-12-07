# Roadmap

These are realistic next steps, not commitments. Each item should preserve the core guardrails: exact quotes, no invented facts, no request storage without explicit opt-in, no analytics, and AI off by default.

## Round 3: three major improvements

### 1. Client clarification portal

Today the freelancer copies a message and waits for an answer. Round 3 would add a shareable, read-only question page where the client can answer only the questions the freelancer included, with no account and no access to the full internal brief.

- **Why:** It closes the loop in the same product and removes copy/paste loss between the brief and the client's reply.
- **Guardrails:** Opt-in per share; unguessable link; explicit expiry; client answers are untrusted text and still pass through the exact-quote rules engine; no analytics; clear delete action.
- **Success measure:** In a moderated demo, at least half of participants choose a share link, and every imported answer is traceable to a quote or marked Unclear/Missing.
- **Risk:** A public link can leak commercial context. Mitigation: show only selected questions, not the brief; expire links; add a manual revoke control.

### 2. Versioned brief workspace and change tracking

Today a client reply updates the current brief in place, and there is no history of earlier versions. Round 3 would keep explicit, local-first versions with a short diff: what became Confirmed, what is still Unclear, and which unanswered questions remain.

- **Why:** Freelancers need to know what changed between the first call, the reply and the final scope, especially before revising a quote.
- **Guardrails:** No silent storage; versions are created only by an explicit save; request text never leaves the browser unless the user opts in to AI; every version preserves the original quotes.
- **Success measure:** A user can answer "what changed since the first brief?" in one screen without losing the prior draft.
- **Risk:** Storage expands the privacy surface. Mitigation: local-only versions first, a visible storage indicator and a one-click erase.

### 3. Multi-source intake and cross-source conflict detection

Today BriefReady accepts one request. Round 3 would accept a call transcript, email thread and requirements document together, keep a source label on every quote, and surface contradictions between sources.

- **Why:** Real scope usually arrives across several messages; contradictions are where rework and disputes begin.
- **Guardrails:** Each source gets its own verified offset space; a quote is always shown with its source; conflicts become Unclear questions with both sides, never an automatic winner; no source is stored by default.
- **Success measure:** Every item can be traced to a source, and cross-source conflicts are detected with both quotes present in the fixture suite.
- **Risk:** Longer inputs and overlapping evidence make the UI noisy. Mitigation: group by decision, default to the smallest conflict card and let the user expand the evidence.

## Near term

| Item                                        | Why it matters                                                       | Approach and constraints                                                                                                                             |
| ------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manual accessibility and cross-browser pass | Automated axe cannot catch screen-reader, zoom or real-device issues | Recruit a reviewer, document evidence, fix findings. Keep the automated scan in CI.                                                                  |
| Durable AI rate limiting                    | The in-memory limit resets on cold starts                            | If the AI endpoint is public, add an edge or provider-side limit. Keep request bodies out of logs.                                                   |
| Accumulating client replies                 | A second reply currently replaces the first                          | Store reply segments in memory with per-segment offsets, or re-run from a combined transcript. Preserve the exact-quote invariant and origin badges. |
| Better print/PDF layout                     | Print output is functional but not visually audited                  | Add a print-focused manual test, refine page breaks and heading hierarchy, avoid third-party PDF services.                                           |
| Error boundary and recovery copy            | A component error should not blank the app                           | Add a top-level boundary with a plain-text recovery message; do not log request content.                                                             |
| Custom brief sections                       | Teams may want pages/quantity or assumptions visible                 | Make the template configurable without inventing values; keep `To be confirmed` exact and Unclear items confined to clarification.                   |

## Medium term

| Item                             | Why it matters                                                         | Approach and constraints                                                                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| More languages                   | English-only excludes many client conversations                        | Add per-language dictionaries, extractors and fixtures, reviewed by native speakers. Do not silently machine-translate; the English-only note must remain until coverage is real.                              |
| Custom dictionaries              | Agencies use their own vague words and platform names                  | Allow importing a JSON dictionary in the browser, with validation and a visible active-dictionary indicator. Keep the default dictionary deterministic.                                                        |
| Per-team decision lists          | Different teams track different decisions                              | Support a configurable decision set with labels, questions and settlement rules. Resolution, checklist rows and brief sections must stay consistent.                                                           |
| Saved briefs with opt-in storage | Users lose work on refresh                                             | Start with explicit local save/load and a clear delete action. No silent storage, no analytics. A server-backed version would need accounts, retention and a privacy review, which are currently out of scope. |
| Question template library        | Teams have house wording                                               | Allow editing defaults in a local settings file or import. Keep the injected verbatim quote in Unclear questions.                                                                                              |
| More conflict types              | Current detection covers urgency/scope, single-page and login/no-login | Add rules with fixtures and a "which matters more?" question. Never auto-pick a side.                                                                                                                          |

## Longer term

| Item                            | Why it matters                             | Approach and constraints                                                                                                      |
| ------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Team review workflow            | A draft often needs a second pair of eyes  | Export a review packet or add local annotations. Avoid accounts and databases unless the privacy model is revisited.          |
| Structured date/currency fields | Briefs would be easier to sort and compare | Only after a deliberate decision to normalise; keep the verbatim quote visible and never invent missing parts.                |
| More export formats             | Some clients want DOCX or PDF              | Add a local converter only if it does not introduce third-party network calls. Verify accessibility of the exported document. |
| Provider abstraction hardening  | Teams may use a gateway or local model     | Keep model IDs in environment variables. Add contract tests for each adapter and a clear "AI unavailable" path.               |
| Offline/PWA support             | Field work with unreliable connectivity    | The rules engine already works offline; a service worker would need a cache strategy that never stores request text.          |

## Explicit non-goals

- Accounts, databases or multi-tenant storage in the current privacy model.
- Analytics, advertising or third-party browser assets.
- Automatic sending of questions or briefs to clients.
- Auto-accepting AI output without human review.
- Claiming multilingual, legal, accessibility or security assurance without evidence.

TODO (team): prioritise these items, assign owners and add links to issues or design notes.
