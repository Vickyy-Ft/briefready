# Decisions

This file records ambiguous product and engineering choices, including trade-offs and alternatives. The build brief remains the source of requirements; where its wording allowed more than one reading, the choice below is what the code implements.

## 1. Rules first, AI optional

**Decision:** The rules engine is the product. AI assist is an opt-in enhancement and never a dependency.

**Why:** The brief requires the app to work fully with AI off and with no network, and forbids making AI required. A rules-first design also keeps the core deterministic, testable and privacy-preserving.

**Trade-off:** The rules engine has finite vocabulary and can miss legitimate details. AI is the escape hatch, not the foundation.

## 2. Quote granularity: phrase by default, clause when meaning requires it

**Decision:** Most quotes are the matched phrase. Responsibility/ownership, definition-of-done and conflict quotes use the surrounding clause. Every quote is capped at 120 characters. Long clauses fall back to a sentence, then a word-safe window.

**Why:** A bare word such as "logo" is a poor quote for "I'll provide the logo and brand colours." A clause preserves meaning without expanding to an entire paragraph. Offsets are always computed against the original input.

**Trade-off:** Clause quotes are longer and can overlap. Verification and overlap handling operate on ranges, not string equality alone.

## 3. Unclear items suppress duplicate Missing decisions

**Decision:** If an Unclear item is linked to a tracked decision, the resolver does not add a Missing item for that decision. One question is generated for the gap.

**Why:** Otherwise "quickly" produces both an Unclear deadline item and a Missing deadline item, and the client is asked the same thing twice. Deduplication is a hard requirement.

**Trade-off:** An Unclear item may be less specific than a dedicated Missing decision. The linked Unclear item carries the decision's question text, so the question remains actionable.

## 4. Conflicts are Unclear items, not verdicts

**Decision:** Conflict detection emits an Unclear item with category `conflict`, a primary verified quote, `relatedQuotes`, a reason, a high-priority question and an "Also cited" list in the card.

**Why:** The engine cannot know which side of a tension is correct. Presenting a conflict as a question preserves human oversight. Related quotes let the user see both sides without duplicating cards.

**Trade-off:** Related quotes can overlap primary quotes from other items. The source panel draws them only when they do not collide with a primary highlight; the card still lists them.

## 5. AI overlap: rules stay authoritative; keep the uncovered remainder

**Decision:** AI items may be added when they do not overlap a rules range. When an AI quote partially overlaps a rules quote, subtract the rules ranges and keep the longest meaningful remainder after trimming edge punctuation and connectors and dropping generic fragments such as "Build a". If the whole quote is covered, drop the AI item. The rules item is never removed or relabelled. After merge, `finalizeAnalysis` re-verifies and re-resolves decisions.

**Why:** The hard guarantee is "never relabel a rules item". Discarding a whole AI clause because one word overlaps loses useful detail: for "login and SMS alerts", the rules engine already confirms "login", but "SMS alerts" is a new feature. Keeping only the uncovered part preserves the guarantee and the detail.

**Trade-off:** The AI item may quote a narrower span than the provider returned, and a generic remnant can look trivial. The merge trims connectors and rejects quotes made only of generic verbs or articles; the UI still marks the item AI-suggested so the user can reject it. Tests cover exact overlap, partial overlap and generic-prefix removal.

**Alternative considered:** Drop the whole overlapping item. Rejected because it discards distinct details that the rules engine did not cover.

## 6. AI categories are mapped, not trusted

**Decision:** The server validates shape only. The client maps provider category strings to the app's category enum, infers a decision key where possible, and supplies a conservative title and question. Unknown categories become `constraint`.

**Why:** Provider output is untrusted and may use categories that do not exist in the domain model. A known category keeps items renderable.

**Trade-off:** A vague AI category may become a generic constraint. It remains an AI-suggested item and can be reviewed or ignored.

## 7. Client reply: combined input, stale item removal, one reply at a time

**Decision:** `analyzeWithReply` joins original + `\n\n[Client reply]\n\n` + reply. Items quoting from the reply start are `origin: 'reply'`. A reply confirmation that settles an earlier Unclear/Missing item is `resolvedByReply: true`, and the stale unresolved item is removed. The UI keeps a second textarea and regenerates the brief after update.

**Why:** Keeping exact offsets in one combined string satisfies the quote-verification invariant. Removing stale items avoids duplicate questions. Marking origin makes provenance visible.

**Trade-off:** A second update starts from the current original request and the current reply box, not from the previous combined conversation. Accumulating replies would require a conversation model and more complex offset tracking. The limitation is documented in the UI copy and the README.

## 8. Manual edits survive regeneration; Reset to generated is explicit

**Decision:** Brief, checklist and question edits and checklist tick states are kept when source quotes are toggled, AI assist completes or a client reply updates the review. The UI marks the output as edited and offers Reset to generated. A fresh Analyse or loading another example starts clean.

**Why:** Silently replacing typed work is a data-loss bug, especially after a client reply. The generated output is still recoverable in one action, so the user chooses when to accept the new analysis.

**Trade-off:** New confirmations do not appear in an edited draft until the user resets it. The UI says this explicitly; preserving work is the safer default.

## 9. The brief has no quantity section

**Decision:** The fixed brief template has Overview, Deliverables, Features, Platform and constraints, Timeline, Responsibilities, Budget, Definition of done and Needs clarification. A quantity such as "5-page" can settle the pages/screens decision and appear in Review, but it is not rendered as a separate brief section unless it is part of a deliverable/feature quote.

**Why:** The brief requires the exact section set in section 6.7 and forbids inventing fields. Adding a quantity section would depart from the template.

**Trade-off:** A confirmed page count may not be visible in the brief. The user can add it manually in the editable brief. A future template revision could add a Pages/quantity section explicitly.

## 10. Checklist rows are deliverables, features and unresolved decisions

**Decision:** Confirmed deliverables and features become checked-off-capable rows. Each unresolved decision becomes a `<Decision>: To be confirmed` row. Users can add, edit, delete and tick rows.

**Why:** This matches section 6.8 and gives a usable delivery checklist without duplicating every review item.

**Trade-off:** A confirmed constraint such as hosting is not a checklist row by itself unless it settles a decision, in which case no missing row is added. The signed brief remains the fuller record.

## 11. No persistence, by design

**Decision:** Do not use localStorage, sessionStorage, IndexedDB, cookies, a database or URL parameters for request history.

**Why:** The brief explicitly forbids request storage and analytics. In-memory React state is the simplest way to honour that.

**Trade-off:** Refreshing loses work. Saved briefs are a roadmap item and would require explicit opt-in storage and a privacy review.

## 12. Same-origin and rate limiting are best-effort

**Decision:** The API checks `Origin` against `Host`, accepts POST + JSON only, caps at 6,000 characters, uses an in-memory 10-per-minute IP window and a 20-second provider timeout.

**Why:** These are the specified protections and are proportionate for a small, stateless tool. No database is allowed, so the rate limit cannot be durable.

**Trade-off:** A cold serverless instance resets the window, and an attacker able to forge host/origin headers outside a browser may bypass the same-origin check. The endpoint still requires the server-held AI key and never returns it. A production team with hostile traffic should add a durable edge rate limit.

## 13. English-only, with a safe failure

**Decision:** Keep the extractor English-only, show an explicit English-only note, and do not machine-translate requests. Non-English input is processed as text and usually produces Missing decisions rather than invented facts.

**Why:** Machine translation would add a network dependency, privacy exposure and new error modes, and would violate the "no invented facts" rule if translations drifted. The brief permits an English-only note.

**Trade-off:** The tool is not usable for non-English clients. Multilingual support is a roadmap item requiring dictionaries and review.

## 14. Example buttons load but do not auto-analyse

**Decision:** The primary **Try example** button fills the textarea with `Build a modern website quickly`. Three more buttons load a bakery store, fitness app and detailed brief. In every case the user still selects Analyse.

**Why:** It keeps the primary action explicit and lets the user see the input before results appear. The brief says "Try example (loads: …)", not "analyse the example immediately". Loading always clears stale results, so the screen never mixes one request's review with another request's text.

**Trade-off:** One extra click. The end-to-end tests follow the same user path.

## 15. Print output is a hidden current-state sheet

**Decision:** A `.print-only` section renders the current brief, checklist and questions. It is `aria-hidden` and hidden on screen; the print stylesheet hides the app shell and shows this sheet.

**Why:** Printing the interactive UI produces clipped columns, sticky panels and controls. A dedicated print view keeps the output readable and uses the same edited text.

**Trade-off:** The print view is a duplicate DOM tree. It is only rendered after analysis and contains no interactive controls. Print rendering still needs manual visual review.

## 16. No date or currency normalisation

**Decision:** Dates and budgets stay as verbatim quotes. The engine does not convert "15 January" into a year, "next week" into a date, or ₹/£/$ amounts into a base currency.

**Why:** Normalisation would require assumptions the request does not support and could invent a date or number. Relative time words are deliberately Unclear.

**Trade-off:** The brief is less machine-readable and cannot sort by deadline. Human review is required, which matches the product's purpose.

## 17. Theme follows the system, with no manual switch

**Decision:** Use `prefers-color-scheme` and CSS custom properties. There is no theme toggle or stored preference.

**Why:** The brief asks for a theme that follows the system. A manual switch would need persistence or would reset on reload, and storage is prohibited.

**Trade-off:** Users cannot override their OS theme inside the app.

## 18. Decision coverage is read-only and Confirmed-only

**Decision:** The coverage panel is derived from the same verified items as the Review tab. Only a Confirmed item whose settlement predicate passes marks a decision settled. An Unclear item linked to that decision marks it "needs detail"; everything else is "missing".

**Why:** A readiness indicator is only useful if it cannot disagree with the evidence. Making it read-only means it cannot accidentally confirm a decision or hide a question. Reusing `settlesDecision` keeps the panel, checklist and questions aligned.

**Trade-off:** The panel does not add new analysis. A decision can look settled when the client's confirmed words are broad (for example, "two rounds of revisions"), because the product shows what was written rather than judging whether it is a good deal.
