# Contributions

This repository was implemented with an AI coding agent (OpenCode) under the team's direction; see [DISCLOSURES.md](DISCLOSURES.md). The table records the team's agreed ownership for Round 2. Each member should be able to explain and demonstrate the area listed.

| Name            | Role                      | Areas contributed                                                       | Evidence / links                                                                 |
| --------------- | ------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Vignesh K       | Team Leader               | Product scope, rules-engine architecture, integration, QA and release.  | `submission/round2.html`; `docs/ARCHITECTURE.md`; final production verification. |
| Sivadharshan M  | Frontend / UI             | Responsive design, accessibility, export and print.                     | `src/components/`; `src/index.css`; `e2e/smoke.spec.ts` axe scan.                |
| Vishnu Priya R  | Testing / QA              | Rules edge cases, quote verification, fixtures and documentation.       | `src/engine/__tests__/`; `docs/TESTING.md`; `docs/RESPONSIBLE_DESIGN.md`.         |
| Harish S        | Backend / Serverless AI   | Same-origin API, validation, security headers and deployment.           | `api/analyze.ts`; `vercel.json`; `docs/DISCLOSURES.md`.                          |

## Review expectations

Before release, the team should:

- review the engine and quote-verification invariants;
- review the AI merge policy and the "rules win on overlap" choice in [DECISIONS.md](DECISIONS.md);
- review security headers, the same-origin check and rate-limit limitations;
- complete the manual accessibility and browser checks listed in [TESTING.md](TESTING.md);
- review the disclosures in [DISCLOSURES.md](DISCLOSURES.md).

The Round 2 submission was approved by Vignesh K, Team Leader, on 6 December 2026. Individual members remain responsible for confirming that the ownership above matches what they can explain and demonstrate.
