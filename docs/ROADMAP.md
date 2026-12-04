# Roadmap

These are realistic next steps, not commitments. Each item should preserve the core guardrails: exact quotes, no invented facts, no request storage without explicit opt-in, no analytics, and AI off by default.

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
