# Disclosures

This project was built as an original application. It uses open-source libraries, an optional hosting platform and an optional AI provider. Nothing in this list is a claim of endorsement.

## AI coding agent

- **Agent:** OpenCode, an AI coding agent running in the project workspace.
- **Model reported by the environment:** DeepSeek V4.1 Flash Free (provider ID `opencode`).
- **Scope:** The agent scaffolded the project, wrote the rules engine, UI, tests, API function and documentation, and ran the verification commands.
- **Human oversight:** The team leader ran the deployed product, checked the public product and source links, and reviewed the final submission pack. The generated code and documentation have not had an independent security, legal or accessibility audit; that remains a known limitation.

No other AI coding tools were used to generate the repository content.

## Runtime AI (optional)

- **Provider:** Groq, through its OpenAI-compatible API at `https://api.groq.com/openai/v1`.
- **Model:** `openai/gpt-oss-120b`.
- **When it runs:** Only when the user turns on AI assist and a deployment key is configured. The request text is sent to Groq for that one call. The app does not store or log the request.
- **Authority:** AI output is advisory. It cannot remove, relabel or overrule a rules item. A returned quote must be found exactly in the request, and only the part not already covered by rules evidence is kept. Every result remains editable.
- **Fallback:** If the provider is not configured, times out or returns invalid output, the rules-only result is shown and the app reports that AI assist was unavailable.

## Templates and boilerplate

No application starter template or copied boilerplate was used. Configuration follows standard Vite, React and TypeScript conventions. The visual design and copy are original to this project.

## Runtime dependencies

| Library     | Version range | Purpose                                          |
| ----------- | ------------- | ------------------------------------------------ |
| `react`     | ^18.3.1       | UI runtime.                                      |
| `react-dom` | ^18.3.1       | DOM renderer.                                    |
| `zod`       | ^3.23.8       | AI response validation on the client and server. |

There are no other runtime dependencies. Tailwind CSS is compiled at build time and its output is a static CSS file; no Tailwind runtime is shipped.

## Build, quality and test dependencies

| Library                       | Version range | Purpose                                    |
| ----------------------------- | ------------- | ------------------------------------------ |
| `vite`                        | ^5.4.10       | Development server and production bundler. |
| `@vitejs/plugin-react`        | ^4.3.3        | React Fast Refresh and JSX transform.      |
| `typescript`                  | ^5.6.3        | Strict type checking.                      |
| `tailwindcss`                 | ^3.4.14       | Utility CSS generation.                    |
| `postcss`                     | ^8.4.47       | CSS pipeline.                              |
| `autoprefixer`                | ^10.4.20      | Vendor prefixing.                          |
| `vitest`                      | ^2.1.4        | Unit, property, component and API tests.   |
| `@vitest/coverage-v8`         | ^2.1.4        | V8 coverage for `src/engine`.              |
| `jsdom`                       | ^25.0.1       | DOM environment for component tests.       |
| `@testing-library/react`      | ^16.0.1       | Component rendering and queries.           |
| `@testing-library/user-event` | ^14.5.2       | Realistic user interaction in tests.       |
| `@testing-library/jest-dom`   | ^6.6.3        | DOM assertions.                            |
| `@playwright/test`            | ^1.49.0       | End-to-end browser tests.                  |
| `@axe-core/playwright`        | ^4.10.0       | Automated accessibility scan.              |
| `eslint`                      | ^9.14.0       | Linting.                                   |
| `@eslint/js`                  | ^9.14.0       | ESLint recommended config.                 |
| `typescript-eslint`           | ^8.12.2       | TypeScript ESLint integration.             |
| `eslint-plugin-react-hooks`   | ^5.0.0        | React Hooks lint rules.                    |
| `eslint-plugin-react-refresh` | ^0.4.14       | React Fast Refresh lint rule.              |
| `globals`                     | ^15.12.0      | Environment globals for ESLint.            |
| `prettier`                    | ^3.3.3        | Formatting.                                |
| `@vercel/node`                | ^3.2.28       | Types for the Vercel serverless handler.   |
| `@types/node`                 | ^22.9.0       | Node type definitions.                     |
| `@types/react`                | ^18.3.12      | React type definitions.                    |
| `@types/react-dom`            | ^18.3.1       | React DOM type definitions.                |

Exact resolved versions are in `package-lock.json`.

## Services

| Service               | Required               | Purpose                                                | Data exposure                                                                                              |
| --------------------- | ---------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Vercel                | For the hosted product | Static hosting, serverless function, security headers  | Standard hosting metadata; request bodies are not logged by the app. Review Vercel's own logging settings. |
| Anthropic             | No                     | Optional AI provider when `LLM_PROVIDER=anthropic`     | The request text is sent only when the user enables AI assist and analyses.                                |
| OpenAI                | No                     | Optional AI provider when `LLM_PROVIDER=openai`        | The request text is sent only when the user enables AI assist and analyses.                                |
| Groq                  | No                     | Optional OpenAI-compatible provider via `LLM_BASE_URL` | The request text is sent only when configured and AI assist is enabled.                                    |
| Custom `LLM_BASE_URL` | No                     | Optional compatible gateway                            | The request text is sent only when configured and AI assist is enabled.                                    |

No analytics, advertising, authentication, database, email, error-reporting or customer-support services are integrated.

## Assets, fonts and icons

- The UI uses system font stacks only (`system-ui`, Segoe UI, Roboto, Helvetica, Arial, Georgia, Cambria, Times New Roman). No webfont is downloaded.
- No icon library is used. Labels are text, and the few decorative marks are CSS shapes.
- No third-party images, scripts, stylesheets or fonts are loaded at runtime.
- The only external asset references are Vite's own build output, served from the same origin.

## Data collection

BriefReady does not collect analytics, telemetry, accounts, cookies, local storage or request history. The current request exists only in the tab. AI assist is opt-in and sends the request to the configured provider; see [RESPONSIBLE_DESIGN.md](RESPONSIBLE_DESIGN.md) and the privacy note in the UI.

## Licence

The repository is released under the MIT License. The full text is in [LICENSE](../LICENSE). Third-party libraries remain under their respective licences.

## Acknowledgements

The product direction and hard requirements came from the project build brief. The implementation, wording and design were produced for this repository. Third-party libraries remain under their respective licences.
