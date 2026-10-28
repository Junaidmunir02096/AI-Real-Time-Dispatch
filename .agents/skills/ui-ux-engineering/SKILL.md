---
name: ui-ux-engineering
description: Use for DispatchIQ visual design, Figma fidelity, responsive layouts, accessibility, interaction states, tables, maps, dashboards, forms, and any user-facing UI review or implementation.
---

# UI/UX engineering

## Trigger conditions

Load this skill when a task changes or reviews layout, styling, navigation, components, forms, tables, charts, maps, responsive behavior, accessibility, visual states, interaction copy, or a Figma-derived screen. Also load it when backend/realtime behavior introduces a new user-visible state.

## Purpose and scope

Produce a coherent, high-density operations experience without redesigning the established DispatchIQ visual language. Protect existing workflows and use evidence—repository tokens, current screens, supplied Figma files, and measurable accessibility behavior—rather than generic dashboard conventions.

Read [project context](../../../docs/PROJECT_CONTEXT.md) and [development standards](../../../docs/DEVELOPMENT_STANDARDS.md). The repository currently has no verified Figma source; the working frontend is the visual reference until one is provided.

## Required engineering principles

- Optimize for dispatchers making time-sensitive decisions: status, exception, priority, ownership, and next action must be scannable.
- Reuse `src/styles/index.css` tokens and `src/components/ui` primitives before adding variants.
- Preserve information hierarchy across overview → list/map → record details → confirmation.
- Prefer restrained SaaS visuals: meaningful color, consistent density, clear grouping, and minimal decoration.
- Do not use gradients, glass effects, excessive cards, oversized headings, decorative charts, or animation without a usability purpose.
- Do not use color alone for state. Pair color with labels, icons, shape, or text.
- Target WCAG 2.2 AA outcomes: contrast, keyboard access, focus visibility, semantics, labels, error identification, target size, and reduced-motion awareness.
- Expose uncertainty and reasons for AI/heuristic recommendations. A user must understand the candidate, eligibility, important factors, score meaning, and consequences of approval.
- Require explicit confirmation for destructive or hard-to-reverse actions; describe the affected entity and result.

## Workflow

### 1. Inspect evidence

1. Read the route, components, primitives, tokens, and all relevant loading/error/empty/success behavior.
2. Search for Figma URLs, local design files, exports, screenshots, annotations, and breakpoint specs.
3. If Figma is available, inspect frames, variants, auto-layout, spacing, typography, color variables, component states, and responsive intent. Do not rely on memory or a single screenshot.
4. If Figma is unavailable, state that limitation and preserve the current UI rather than inventing a redesign.
5. Identify the user decision, primary action, failure risk, and information priority.

### 2. Plan the interaction

- Define entry, normal, hover, focus, active, disabled, loading, error, empty, success, and permission-denied states as applicable.
- Define keyboard order, focus destination, modal return focus, announcements, and validation behavior.
- Define mobile/tablet/desktop adaptations. Reflow before hiding; hiding critical operational data requires justification.
- For dense screens, separate summary, filters, work queue, details, and secondary actions using progressive disclosure.
- Keep destructive actions visually distinct and away from common primary actions.

### 3. Implement with the design system

- Extend a primitive with a typed, semantic variant when behavior repeats; avoid page-specific clones.
- Prefer semantic tokens over raw colors and arbitrary spacing.
- Maintain a logical heading outline and landmarks.
- Use actual buttons/links/inputs for interaction; do not emulate controls with generic elements.
- Keep labels persistent for operational forms; placeholders are examples, not labels.
- Keep touch/click targets practical (approximately 44×44 CSS pixels where feasible) without forcing oversized dense tables.
- Use animation sparingly, support reduced motion, and never delay critical feedback.

### 4. Validate

- Compare implementation against each relevant Figma viewport when available; record intentional deviations.
- Test keyboard-only operation, focus visibility/order, Escape behavior, and focus return.
- Review screen-reader names, status announcements, errors, table headers, and chart/map alternatives.
- Review at approximately 320/375 px mobile, 768 px tablet, 1280 px laptop, and a wider desktop; also inspect zoom/reflow at 200% where practical.
- Verify contrast with a reliable checker for new or changed color combinations.
- Run repository lint/build and targeted UI tests when available.

## Component guidance

### Operational dashboards

- Place urgent exceptions and required actions before decorative trend content.
- Metrics need a label, value, unit/context, time window, and honest comparison.
- Avoid showing stale data as live; display source/freshness and simulated state.
- Prevent layout shift with stable loading structures.

### Tables and filters

- Use concise headers, consistent alignment, readable row actions, and clear selected/filter states.
- Numeric values align consistently; dates include useful timezone/context.
- Filters should reveal active criteria, result count, reset behavior, and no-result recovery.
- Preserve columns critical to the task on small screens; use horizontal scrolling or an intentional card/details alternative.
- Row click behavior must be keyboard reachable and must not conflict with nested controls.

### Maps and drivers

- Distinguish available, busy/on-trip, offline, selected, stale, and alert states with more than color.
- Provide list/details equivalents for critical map information.
- Do not imply geographic precision when coordinates are simulated or stale.
- Avoid overlapping markers obscuring incidents; plan clustering only when a real map and scale justify it.
- Surface location freshness and privacy-safe detail when real tracking is introduced.

### Recommendations

- Separate hard eligibility from ranking factors.
- Display recommendation rationale in plain language, with units and data freshness.
- Label heuristic scores accurately; do not display them as probability/confidence unless calibrated and validated.
- Keep human approval, override/rejection, and audit consequences clear.

## Common mistakes to avoid

- Recreating a generic AI dashboard instead of using DispatchIQ tokens and patterns.
- Matching pixels at one width while breaking reflow or keyboard use.
- Hiding errors, empty states, or latency behind optimistic success.
- Adding tooltips as the only way to access essential information.
- Using unlabeled icon buttons, low-contrast muted text, focus removal, or inaccessible custom controls.
- Treating charts/maps as sufficient without textual values or alternatives.
- Changing brand colors, typography, sidebar, or density without approved design evidence.

## Verification checklist

- [ ] User, task, primary decision, and primary action are explicit.
- [ ] Current design tokens/components are reused or deliberate extensions are documented.
- [ ] Figma was compared at all supplied viewports, or absence was reported.
- [ ] Hierarchy is clear within five seconds of scanning.
- [ ] Loading, error, empty, success, disabled, and destructive states are covered.
- [ ] Keyboard path, focus, dialogs, and validation are operable.
- [ ] New colors meet WCAG 2.2 AA-oriented contrast targets.
- [ ] Mobile, tablet, laptop, wide desktop, long text, and dense data were reviewed.
- [ ] Tables, charts, and maps preserve critical information without color-only meaning.
- [ ] Recommendation wording is explainable and does not overstate AI certainty.
- [ ] Simulated/stale/live status is accurate.
- [ ] Lint/build and available targeted tests are reported honestly.

## Definition of Done

- No unapproved redesign or regression to established workflows.
- Required states and representative viewports are implemented and reviewed.
- All interactions are keyboard accessible with visible focus and meaningful accessible names.
- New reusable behavior lives in the correct primitive/domain component with typed props.
- Figma deviations and accessibility limitations are documented.
- Applicable checks actually run successfully, with anything not tested explicitly listed.

## Expected output format

Report: **UI outcome**, **evidence/Figma used**, **components/tokens changed**, **responsive and accessibility review**, **states verified**, **commands/tests with pass/fail/not-run status**, and **known deviations or risks**. Include screenshots only when tools and user scope permit them.
