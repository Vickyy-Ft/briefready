# BriefReady — Round 1 Submission Pack

This folder contains the Round 1 plan PDF and the copy-paste answers for the Google Form.

- PDF: `submission/BriefReady-Round1-Plan.pdf` (3 pages)
- Source: `submission/plan.html`
- Regenerate: `node submission/make-pdf.mjs`

> **Important:** Round 1 asks what each person **will** build. The contribution split below is the team's **planned ownership** for the plan. Each member must confirm the wording matches what they can honestly explain and demonstrate. Do not submit a claim that is not true.

---

## 1. Shared answers — use in every member's form

### Select the name of the Hackathon

Choose the one your team actually registered for:

- CodeAstra India 2026
- CodeCrafters India 2026

### Team Name

```text
Team BriefReady
```

### All team members — full names

```text
Vignesh K
Sivadharshan M
Vishnu Priya R
Harish S
```

### Google Drive link to your PDF

Upload `submission/BriefReady-Round1-Plan.pdf` to Google Drive, set sharing to **Anyone with the link → Viewer**, then paste that link:

```text
https://drive.google.com/...
```

The same link can be used by all four members. The PDF must open without requesting access.

### Explain your Solution in 4-5 lines

```text
Freelancers and small agencies often have to quote from a short, vague request like "Build a modern website quickly". BriefReady turns that one request into an editable draft brief, a delivery checklist and a prioritised set of questions before any work is quoted. It separates what the client actually confirmed, what wording is unclear and what is missing, and ties every Confirmed or Unclear item to an exact quote from the request. A deterministic rules engine runs privately in the browser, with optional AI assist off by default and unable to override the rules result. The output is fully editable, copyable and printable, so the user can send a clearer brief and ask better questions immediately.
```

### What problem does your project solve, and for whom?

```text
Freelancers, small agencies and consultants receive ambiguous one-line briefs and must quote before the scope is clear. Missing decisions cause rework, scope creep, underpricing and awkward client conversations. Generic AI chat can sound confident while inventing details or losing the evidence. BriefReady gives a fast, private first pass that shows exactly what is known, what is unclear and what must be asked, without filling gaps with guesses.
```

### How will it work? Explain your technical approach.

```text
The user pastes one request (up to 6,000 characters). A pure, synchronous TypeScript rules engine scans it with deterministic extractors and a 30+ term vague-word dictionary, tracks ten decisions, detects conflicts and resolves what remains missing. A verification gate checks input.slice(start, end) === quote before anything is displayed. The brief and checklist use Confirmed items only; unresolved fields read exactly "To be confirmed". Questions are deduplicated, ordered by priority (high, medium, low) and decision order, and only included questions appear in the ready-to-send message. Optional AI assist posts once to a same-origin Vercel serverless function, validates input and output with Zod, enforces a 20-second timeout and a best-effort 10-requests-per-minute limit, and merges conservatively. Any AI failure falls back to the rules result. The React interface provides editable outputs, copy confirmations, export, print and client-reply updates.
```

### Technology and tools you will be using

```text
React 18, TypeScript (strict), Vite, Tailwind CSS; Vitest, React Testing Library, Playwright, axe-core, V8 coverage; ESLint, Prettier, Zod; GitHub Actions CI; Vercel static hosting and serverless functions; optional Anthropic, OpenAI or OpenAI-compatible provider (for example Groq).
```

### What will your team build Together?

```text
BriefReady: a privacy-first pre-sales briefing tool that turns one ambiguous client request into an evidence-backed draft brief, delivery checklist and prioritised questions. The team will deliver the browser-only rules engine, the accessible React interface with editing, copy, export and print, the optional opt-in AI assist with rules fallback, and the tests and documentation that make the hard rules verifiable. The working prototype is complete locally; the remaining work is deployment, manual accessibility and cross-browser checks, and a short demo.
```

---

## 2. Member-specific answers

| Member         | Position    | Email for the form               |
| -------------- | ----------- | -------------------------------- |
| Vignesh K      | Team Leader | mrvicks67@gmail.com              |
| Sivadharshan M | Team Member | `<add Sivadharshan's own email>` |
| Vishnu Priya R | Team Member | `<add Vishnu Priya's own email>` |
| Harish S       | Team Member | `<add Harish's own email>`       |

Each person must submit **their own form with their own email**. Replace the placeholders with the real addresses.

### Vignesh K — Team Leader

**Your Role in the Team**

```text
Team leader; product scope, rules-engine architecture, integration, QA and release.
```

**What will YOU personally build or contribute?**

```text
I set the product scope and the hard rules, designed the rules-engine architecture and the analysis-to-brief/checklist/questions flow, integrated the client-reply update, and reviewed edge cases against the brief. I also coordinated the team, made the call on ambiguous behaviours (for example, keeping rules items authoritative when AI overlaps), and ran the final QA, release and demo.
```

### Sivadharshan M — Team Member

**Your Role in the Team**

```text
Frontend and UI, responsive design, accessibility, export and print.
```

**What will YOU personally build or contribute?**

```text
I own the React interface and component structure: the two-column review layout, responsive mobile stacking, light and dark theming, keyboard navigation and accessibility, and the copy, export and print interactions. I will make sure every output is editable, works without a mouse, and passes the automated axe scan plus a manual keyboard review.
```

### Vishnu Priya R — Team Member

**Your Role in the Team**

```text
Testing and QA, rules edge cases, quote verification, documentation.
```

**What will YOU personally build or contribute?**

```text
I own test coverage and rule correctness: the fixtures for the required scenarios, vague-term and decision-resolution edge cases, quote-verification and client-reply tests, and the testing and responsible-design documentation. I will verify that no Missing item carries a quote and that every Confirmed or Unclear quote matches the source exactly.
```

### Harish S — Team Member

**Your Role in the Team**

```text
Backend and serverless AI, security, validation, deployment.
```

**What will YOU personally build or contribute?**

```text
I own the optional AI path and deployment readiness: the same-origin serverless endpoint, Anthropic/OpenAI-compatible provider configuration, Zod validation, the 20-second timeout, the best-effort rate limit, security headers and the Vercel setup. I will test a live provider call in a deployed preview and confirm that any failure falls back to the rules result.
```

---

## 3. Submit checklist

- [ ] Upload `BriefReady-Round1-Plan.pdf` to Google Drive.
- [ ] Share it as **Anyone with the link → Viewer**.
- [ ] Open the link in a private browser window and confirm the PDF loads without signing in.
- [ ] Select the correct hackathon name.
- [ ] Use the team name `Team BriefReady`.
- [ ] Each member uses **their own name and own email**.
- [ ] Replace the email placeholders for Sivadharshan, Vishnu Priya and Harish.
- [ ] Paste the same Drive link in all four forms.
- [ ] Each member confirms their personal contribution is accurate before submitting.
- [ ] Submit one form per member — four submissions in total.
