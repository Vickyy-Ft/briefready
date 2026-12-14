# Roadmap

These are realistic next steps, not commitments. Each item should preserve the core guardrails: exact quotes tied to their source, no invented facts, no silent storage, no analytics, AI off by default and explicit user control over sharing.

## Delivered in Round 3

All three Round 3 commitments are implemented and tested. They are documented here as history, not future work.

### 1. Client clarification portal

**Shipped:** an opt-in, expiring, unguessable link that shows only selected questions. The client answers without an account and never sees the internal brief or source text. The manager refreshes responses, imports answers through the exact-quote reply pipeline, withdraws the link and can forget the local management key.

**Guardrails in place:** random 32-character token; 1/3/7-day expiry; private Vercel Blob records with a matching TTL; management key hashed server-side; same-origin POSTs; bounded payloads; 30 requests per minute per IP; revoked and expired terminal states; only questions and answers stored.

**Evidence:** share API, Blob store, browser client, portal and manager suites; a Playwright journey that creates a link, answers in the portal, imports the answer and revokes the link; a production API smoke check against the private Blob store.

### 2. Versioned brief workspace and change tracking

**Shipped:** local-first workspaces with up to 30 versions each and five workspaces. Versions are recorded after analysis, AI merge, client reply, manual save and debounced edits. The drawer shows a line diff and change summary, supports restore and rename, and requires confirmation for erase.

**Guardrails in place:** data stays in `localStorage`; blocked/full storage shows a notice; identical states and repeated edits coalesce; erase clears versions and saved link keys after confirmation; no account or server sync.

**Evidence:** storage and diff suites, app persistence/restore/erase tests, and a Playwright refresh-and-erase journey.

### 3. Multi-source intake and cross-source conflict detection

**Shipped:** up to five labelled sources with independent offset spaces. Cross-source value and polarity disagreements become Unclear items with both quotes and both source labels. A reply becomes or replaces a dedicated reply source. The brief and checklist keep source labels.

**Guardrails in place:** every quote is verified against its own source; conflicts never auto-pick a winner; Missing items still carry no quote; unresolved fields remain exactly `To be confirmed`; AI assist is limited to a single non-empty source.

**Evidence:** multi-source engine suite, source-panel and card tests, an app-level conflict test and a Playwright contradiction journey.

### Additional shipped in Round 3

**Coding-agent prompt exporter:** the Prompt tab turns the reviewed brief and a stated build goal into a copyable/downloadable Markdown task. It is deterministic, uses no model or external API, lists only Confirmed requirements and keeps unresolved decisions, conflicts and questions in a separate "do not guess" section. The build goal is saved with the local workspace. **Evidence:** `src/lib/prompt.test.ts` covers Confirmed-only output, unresolved separation, determinism, empty goals, duplicate suppression and the goal cap; app tests cover copy/download/persistence; a Playwright journey covers the full flow.

**Brand mark:** the supplied logo is used in the app header and as the favicon and touch icon, with a visible border in both themes. It is branding, not one of the three substantive Round 3 improvements.

## Near term

| Item                                        | Why it matters                                                       | Approach and constraints                                                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Manual accessibility and cross-browser pass | Automated axe cannot catch screen-reader, zoom or real-device issues | Recruit a reviewer, document evidence, fix findings. Keep the automated scan in CI.                                                    |
| Durable share and AI rate limiting          | In-memory limits reset on cold starts                                | Add an edge or store-backed counter. Keep request bodies out of logs. Rate-limit create, reply and revoke separately if abuse appears. |
| Production share-store monitoring           | Client links depend on the configured Vercel Blob store              | Add a non-sensitive health check and a clear “share unavailable” state. Never log tokens, answers or link contents.                    |
| Accumulating client replies                 | A second reply replaces the current reply                            | Store reply segments with per-segment source IDs, or re-run from a combined transcript. Preserve exact offsets and origin badges.      |
| Error boundary and recovery copy            | A component error should not blank the app                           | Add a top-level boundary with a plain-text recovery message and a “download my brief” escape hatch; do not log request content.        |
| Better print/PDF layout                     | Print output is functional but not visually audited                  | Add print-focused manual tests, refine page breaks and heading hierarchy, avoid third-party PDF services.                              |
| Upgrade Zod to 4.x                          | A high advisory affects constrained-collection validation in 3.x     | Move to `zod@4.6.7` with a full schema/api regression pass; keep body and array caps in place until the upgrade is verified.           |

## Medium term

| Item                           | Why it matters                                                   | Approach and constraints                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| More languages                 | English-only excludes many client conversations                  | Add per-language dictionaries, extractors and fixtures, reviewed by native speakers. Do not silently machine-translate; the English-only note must remain until coverage is real. |
| Custom dictionaries            | Agencies use their own vague words and platform names            | Allow importing a JSON dictionary in the browser, with validation and a visible active-dictionary indicator. Keep the default dictionary deterministic.                           |
| Per-team decision lists        | Different teams track different decisions                        | Support a configurable decision set with labels, questions and settlement rules. Resolution, checklist rows and brief sections must stay consistent.                              |
| Optional encrypted sync        | Users may want history across devices                            | Only with explicit opt-in, end-to-end encryption and a documented retention policy. Do not weaken the local-first default.                                                        |
| Question template library      | Teams have house wording                                         | Allow editing defaults locally or importing them. Keep the injected verbatim quote in Unclear questions.                                                                          |
| More conflict types            | Current detection covers common value and polarity disagreements | Add rules with fixtures and a “which matters more?” question. Never auto-pick a side.                                                                                             |
| Share branding and attachments | Clients may expect a logo or a document                          | Keep the portal minimal by default. Any attachment flow needs size/type limits, malware scanning and a privacy review before it ships.                                            |

## Longer term

| Item                            | Why it matters                             | Approach and constraints                                                                                                      |
| ------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Team review workflow            | A draft often needs a second pair of eyes  | Export a review packet or add local annotations. Avoid accounts and databases unless the privacy model is revisited.          |
| Structured date/currency fields | Briefs would be easier to sort and compare | Only after a deliberate decision to normalise; keep the verbatim quote visible and never invent missing parts.                |
| More export formats             | Some clients want DOCX or PDF              | Add a local converter only if it does not introduce third-party network calls. Verify accessibility of the exported document. |
| Provider abstraction hardening  | Teams may use a gateway or local model     | Keep model IDs in environment variables. Add contract tests for each adapter and a clear “AI unavailable” path.               |
| Offline/PWA support             | Field work with unreliable connectivity    | The rules engine already works offline; a service worker would need a cache strategy that never stores request text.          |

## Explicit non-goals

- Accounts, multi-tenant storage or analytics in the current privacy model.
- Advertising or third-party browser assets.
- Automatic sending of questions or briefs without an explicit user action.
- Auto-accepting AI output without human review.
- Storing internal brief or source text in the share store.
- Claiming multilingual, legal, accessibility or security assurance without evidence.
