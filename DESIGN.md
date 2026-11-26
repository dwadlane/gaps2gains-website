> **G2G DIRECTION SUPERSEDED, 2026-10-04.** All design, voice, positioning, offer and brand instructions below are historical reference only. Current authority: [G2G canon](/Users/dwadonis/vault/04-Business/fCAIO/gaps2gains.com/G2G-SITE-CANON.md). Do not execute old prompts or restore old directions, even where the original text says locked, active or canon. Original source content and dated operational evidence are retained; this notice does not establish current delivery status.

# Design decisions

## DD-012: One fixed identity palette

Dwad rejected theme-dependent logo colors. The only identity blue is #075985 and orange is #F97316. Logo masters and Desktop exports now have no light/dark variants. Dark site surfaces use a light neutral backing behind the logo instead of changing its colors. Small text stays neutral and dark-theme heading accents use the approved orange. Current kit: brand-kit/single-palette; previous dated kit is superseded.

## DD-011: Shared palette and reusable identity kit, September 29

The approved identity palette now drives site accents: deep blue #075985 on light backgrounds, #0284C7 on charcoal, and bright orange #F97316 for primary actions with charcoal lettering. Raised dark panels use neutral accent text to preserve small-text contrast. Hover actions use deep orange with white lettering. Score and callout panels retain light text on deep blue. Existing layout, copy and illustrations remain intact. The color-specific action test now checks the requested bright-orange pairing and its contrast.

Reusable vector and high-resolution raster identity exports, profile crops, favicons and three unpublished LinkedIn banner drafts are saved at /Users/dwadonis/vault-attachments/04-Business/fCAIO/gaps2gains.com/brand-kit/2026-09-29. SVG typography is outlined. The portrait source remains its native 1024-pixel resolution.

## DD-010: Deeper blue identity, September 29

Dwad requested the existing deeper design-system blue for the G-squared logo and wordmark, retaining orange and using gray only where helpful. Header and footer identity now use #075985 in light mode and #0284C7 in dark mode, with #F97316 for the raised 2 and wordmark numeral. A scoped --brand-blue token leaves body and navigation contrast unchanged. Favicon blue matches the dark-background identity. American inquiry spelling corrected across current public copy and quiz display strings; machine identifiers and scoring remain unchanged. Desktop/mobile and both themes verified; 83 tests pass.


## DD-009: Outcome-led lead generation and commercial fit, September 24

Context: Dwad explicitly rejected selling AI systems as the positioning, required the free GapCheck to generate and qualify leads, and approved an indicative US$1,000 to US$5,000 GapMap range. These requirements supersede DD-008 and DD-007 where their copy, ungated result, fixed price or qualification policy conflict.

Decision: Keep the existing visual identity. Lead with revenue, time and reduced chasing. Show enquiry-led service examples without excluding wider operational work, AgenticOS or training. Require business context, budget, authority, timing, records, name, work email, company and consent before revealing the full result. Show useful results to every captured lead; qualification controls the suggested next step, not the score.

The assessment is now a versioned, equally weighted process snapshot using 14 outcome-oriented questions. Shared browser/server scoring prevents drift. Store preliminary ready/clarify/later status and its reasons for review. Company size is scoping context, not an exclusion rule. Actual project fit and value still require human judgement.

Consequences: This intentionally changes the questions, scoring and lead contract. Old tests for result-before-contact and fixed pricing have been replaced with the user-approved requirements, while transaction, retry, notification and booking-safety coverage remains. Old records and Jade's original source files remain intact. No claims of measured conversion improvement, profit margins, email delivery or public deployment follow from local checks.

Evidence: `/Users/dwadonis/vault/04-Business/fCAIO/gaps2gains.com/reviews/2026-09-24-outcome-funnel-revamp.md`. Dwad Design preserves the existing visual system; Impeccable's clarity guidance informs form labels, result limits and explicit failure/retry states.

Revisit when: Dwad gives a copy verdict or observed lead quality/completion rates show a specific problem. Broader service availability is not authority to promise a project before scoping.

## Superseded checkpoints

## DD-008: Reference-led copy refinement, September 24

Context: Dwad explicitly reopened the website wording, described it as cringe, and requested improvement against the saved S-tier references. He then added Mark Kashef's Prompt Advisers and Nate Herk's consulting websites. This supersedes the word-for-word preservation requirement in DD-007 for this reviewed candidate. It does not change the offer, proof permissions or publishing authority.

Decision: Lead with recognisable business work, explain diagnosis and optional implementation in plain language, and replace self-praise and assumed anxiety with concrete experience and deliverables. The homepage opens with "The work gets done. It takes too much chasing." Its primary action is "Take the free GapCheck." The paid page offers a direct email discussion without forcing the quiz. Result labels explain the same self-reported scores in ordinary language.

Consequences: The original Jade files remain unchanged. The candidate's copy is substantially shorter, with a 755-word homepage main section compared with 1,276 before. Commercial terms, career facts, delivery-status limits, assessment questions, scoring and qualification rules remain intact. No design tokens, typefaces, logo, motion, backend or production configuration changed in this pass. The user still grades this candidate Keep, Tweak or Kill.

Evidence and comparison: `/Users/dwadonis/vault/04-Business/fCAIO/gaps2gains.com/reviews/2026-09-24-copy-refinement.md`.

Revisit when: Dwad reviews the wording or real prospect feedback identifies a specific comprehension problem. Reference-site taste is not conversion evidence.

## DD-007: Complete orange-led build, September 24

Context: Dwad supplied orange and gold G2G studies, preferred the orange direction, and authorized a complete one-shot local build. This supersedes the hero-only checkpoint and the implementation details in DD-003 through DD-006 where they conflict.

Decision: Use a compact, flat blue/orange/charcoal G2G mark, light-first cool paper, Archivo typography, square controls, blue information and deep-orange accessible actions. Keep a fully designed dark mode and saved text-size controls. Translate the gold study's missing-handoff idea into a clearly labelled operating example, without metallic effects or outcome claims. The old Theme Lab remains private and excluded from the build.

The full GapCheck result now precedes all personal data and network lead submission. If session storage works, the completed result changes the history route to results.html so reload preserves it. With storage blocked, the complete result stays inline. Contact and qualification are optional, after value. Warm prospects can use the direct email route without completing the quiz.

Lead capture and its notification outbox commit atomically. Email retries use a stable provider idempotency key and frozen message, and ambiguous attempts stop for manual attention before the provider's key window expires. Local SQLite exercises the actual SQL. Aggregate events contain no contact data or visitor identifiers. These local checks do not establish deployed Cloudflare, email or calendar success.

Consequences: All seven public pages are implemented and locally tested. Jade's canonical homepage wording and offer are preserved. No public deployment, external messages, production credentials, named client proof, or new results claims are authorized by this decision. Dwad's visual verdict and the launch integration checks still gate publication.

Revisit when: Dwad reviews this actual build or verified production behaviour changes an implementation assumption.

## Historical decisions

## DD-001: Static multi-page site with shared assets

Context: The current repository is a single static HTML page. The launch requires five core pages, utilities, and an assessment without introducing a framework migration tonight.

Options considered: migrate to a JavaScript framework, keep one long page, or use static pages with shared CSS and JavaScript.

Decision: Use static pages with shared assets and progressive enhancement.

Consequences: Fast deployment, low operational load, and easy hosting. Durable lead capture remains an external integration boundary.

Revisit when: authenticated reports, durable response history, or a client portal is funded.

## DD-002: Inferred free score, evidenced paid diagnosis

Context: GapCheck responses are self-reported beliefs. GapMap examines source evidence.

Decision: Label GapCheck as an inferred screening diagnostic. Reserve quantified loss, verified ROI, and implementation commitments for GapMap.

Consequences: Results stay useful without pretending survey answers are operational truth.

Revisit when: calibration data from at least 50 completed assessments exists.

## DD-003: One component system, two visual directions

Context: Dwad requested multiple themes without delaying the full build.

Decision: Dwad Default is the production baseline. Context Window is the only tokenized alternative in Theme Lab. Operator Editorial and every sepia, brown, beige-editorial, camel, parchment, or warm-ivory direction are permanently excluded.

Consequences: One accessible site, two cool-neutral visual worlds, no divergent codebases, and no warm-brown drift.

Revisit when: Dwad selects the permanent brand direction.

## DD-004: Value before qualification

Context: The first build asked for company and five fit fields before revealing the full GapScore. That protected calendar time but made the free result carry paid-application friction.

Decision: Collect only name, work email, and privacy consent before the result. Offer the review-fit questions after the result, then update the same lead record.

Consequences: More people can receive useful value, more unqualified contacts may be stored, and calendar access remains server-verified and fail-closed.

Revisit when: The first ten-person canary and the first 50 real completions show where abandonment and qualification actually occur.

## DD-005: One visual metaphor and bounded proof

Context: The site had strong typography and truth boundaries but no ownable visual device. It also left available build capability underrepresented while independent outcomes remain pending.

Decision: Use Open Axis as the only signature visual grammar. Add paid-delivery and family proving-ground receipts with explicit status and relationship boundaries. Do not imply outcomes or endorsements.

Consequences: The site becomes more recognizable and tangible without borrowing another operator's costume or inflating proof.

Revisit when: A released client case study supplies stronger visual and commercial proof.

## DD-006: Controlled delight, not ambient motion

Context: The static system is clear and credible, but the Open Axis concept can communicate more through movement and interaction.

Decision: Use one three-beat motion grammar. The hero reveals the gap once, the ordered operating sequence draws once, and the final action signal activates once. Hover, focus, press, and selection feedback remain short and user-triggered. Proof states, claims, prices, scores, and body copy stay static. Theme Lab may compare three identity candidates without changing the public lockup.

Consequences: The site feels more alive while preserving trust, performance, accessibility, and the meaning of an open evidence gap. Reduced-motion users receive the complete static state.

Revisit when: Real visitor recordings show that motion distracts from the GapCheck action or the approved identity changes.
