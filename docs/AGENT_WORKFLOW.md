# AI agent workflow

This guide explains how coding agents should apply [`AGENTS.md`](../AGENTS.md), project evidence, and specialized skills.

## Discovery and loading

OpenCode V2 discovers the root `AGENTS.md` automatically and supports project compatibility skills at `.agents/skills/<skill-id>/SKILL.md`. It advertises each skill from its frontmatter `description`; load the full instructions with the `skill` tool using the exact path-derived ID.

Do not load every skill reflexively. Load all skills materially relevant to the task and use `testing-security` for sensitive changes or completion verification.

| Task signal | Required skill(s) |
| --- | --- |
| Layout, visual fidelity, responsive behavior, accessibility, tables, maps, Figma | `ui-ux-engineering`; usually `frontend-architecture` |
| React, TypeScript, routes, forms, hooks, services, mock-to-API migration | `frontend-architecture`; add `ui-ux-engineering` for user-facing changes |
| Express, API, auth, Prisma, PostgreSQL, migrations, deployment behavior | `backend-architecture`, `testing-security` |
| Driver/order lifecycle, assignment, GPS, Socket.IO, synchronization, route estimates | `dispatch-realtime-engine`, plus backend/frontend skill for touched layer, and `testing-security` |
| Heuristic, optimization, dataset, ETA/delay model, FastAPI inference, research evaluation | `ai-ml-engineering`; add domain/backend/testing skills as applicable |
| Tests, threat review, auth/privacy, dependency audit, final verification | `testing-security` |

Skills complement rather than override repository instructions. Resolve conflicting advice by instruction precedence and verified repository evidence.

## Task workflow

### 1. Frame

- Restate the requested outcome and exclusions.
- Define measurable acceptance criteria.
- Confirm whether the task authorizes implementation, planning only, dependency changes, migrations, or external publication.
- Never infer authorization for the next development phase.

### 2. Inspect

- Read applicable instructions and docs.
- Inspect current files, dependencies, contracts, tests, Git state, and adjacent patterns.
- Search for Figma/design evidence when UI work is requested.
- Identify whether behavior is implemented, partial, simulated, or planned.
- Record assumptions and contradictions before editing.

### 3. Plan

- Load relevant skills.
- Propose the smallest coherent implementation.
- List files/boundaries affected, risks, data/security impact, and verification commands.
- Ask before significant dependencies, architecture changes, destructive actions, migrations, or ambiguous product behavior.

### 4. Implement

- Preserve unrelated code and the current visual system.
- Keep contract/domain changes explicit and update all affected layers.
- Add or update tests proportionate to risk when an approved harness exists.
- Do not hide incomplete behavior behind claims, placeholders, or silent mock fallbacks.

### 5. Verify

- Review the final diff and repository status.
- Run the strongest relevant checks available.
- For UI work, exercise keyboard/responsive/state behavior and compare with supplied Figma evidence.
- For backend/domain work, test validation, authorization, transactions, failures, and concurrency.
- For ML work, reproduce baselines, metrics, leakage checks, and fallback behavior.
- Report checks as passed, failed, or not run with reasons.

### 6. Hand off and stop

Summarize:

1. Outcome and files changed.
2. Important decisions and why.
3. Verification evidence.
4. Assumptions, limitations, and remaining risks.
5. Proposed next phase, clearly marked as a recommendation only.

Keep changes local. Wait for explicit permission before push, publish, deploy, remote branch creation, or pull request creation.

## Phase gates

Each major phase requires explicit user approval after the previous phase is reviewed.

1. **Instruction/documentation foundation**
2. **Testing foundation and baseline characterization**
3. **Backend/domain contract design**
4. **Database/authentication foundation**
5. **Order/driver/assignment API integration**
6. **Realtime tracking and synchronization**
7. **Optimization/ML research and inference integration**
8. **Mobile client and production hardening**

This order is a recommendation, not automatic authorization. A phase may be split, reordered, or omitted based on FYP scope.

## Preventing unnecessary changes

- Prefer editing existing extension points over adding parallel systems.
- Do not reformat untouched modules or perform opportunistic renames.
- Do not add state management, query, validation, mapping, queue, or ML libraries until a concrete approved use case needs them.
- Keep planned architecture in docs rather than empty production folders.
- If a requirement can be met with documentation or a contract, do not pretend an implementation exists.

## Reviewing generated code

Reviewers should ask:

- Does the code match the request and actual architecture?
- Is simulated/planned behavior labeled honestly?
- Are domain invariants enforced at the authoritative boundary?
- Are types and runtime validation both appropriate?
- Are authorization, privacy, errors, retries, and concurrency addressed?
- Are accessibility, responsive behavior, and all async states covered?
- Do tests exercise behavior rather than implementation details?
- Were commands truly run, and are failures/omissions disclosed?
- Is the diff minimal and free of secrets, generated artifacts, and unrelated edits?
