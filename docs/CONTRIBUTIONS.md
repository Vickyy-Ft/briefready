# Contributions

This repository was implemented with an AI coding agent (OpenCode) under the team's direction; see [DISCLOSURES.md](DISCLOSURES.md). The table records the team's agreed ownership for Round 3. Each member should be able to explain and demonstrate the area listed.

| Name           | Role                    | Areas contributed                                                                                     | Evidence / links                                                                                  |
| -------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Vignesh K      | Team Leader             | Product scope, rules-engine architecture, integration, deterministic prompt exporter, QA and release. | `submission/round3.html`; `src/lib/prompt.ts`; `docs/ARCHITECTURE.md`; production verification.   |
| Sivadharshan M | Frontend / UI           | Responsive design, Sentinel themes, accessibility, client portal, prompt UI and export.               | `src/components/`; `src/index.css`; `e2e/smoke.spec.ts` axe scan.                                 |
| Vishnu Priya R | Testing / QA            | Rules edge cases, quote verification, multi-source fixtures, prompt tests and docs.                   | `src/engine/__tests__/`; `src/workspace/__tests__/`; `src/lib/prompt.test.ts`; `docs/TESTING.md`. |
| Harish S       | Backend / Serverless AI | Same-origin APIs, share store, validation, security headers and deployment.                           | `api/analyze.ts`; `api/_share.ts`; `api/share/`; `vercel.json`; `docs/DISCLOSURES.md`.            |

## Review expectations

Before release, the team should:

- review the engine and quote-verification invariants, including source-scoped offsets;
- review the AI merge policy and the "rules win on overlap" choice in [DECISIONS.md](DECISIONS.md);
- review the share API privacy boundary, blob-store configuration and rate-limit limitations;
- complete the manual accessibility and browser checks listed in [TESTING.md](TESTING.md);
- review the disclosures in [DISCLOSURES.md](DISCLOSURES.md).

The Round 3 submission pack is prepared by Vignesh K, Team Leader, on 14 December 2026. Every member files their own Round 3 entry, names their role and states what they built. Individual members remain responsible for confirming that the ownership above matches what they can explain and demonstrate.
