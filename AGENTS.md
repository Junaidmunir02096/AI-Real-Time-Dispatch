# DispatchIQ project instructions

## Mission and users

DispatchIQ is an FYP operations platform for fleet managers and dispatchers. It aims to manage drivers and orders, explain and approve assignment recommendations, monitor delivery operations, and evaluate defensible dispatch/ETA methods. The current repository is a React prototype; backend, realtime, geospatial, mobile, and ML systems are planned unless repository evidence proves otherwise.

## Read before changing code

1. Read [Project context](docs/PROJECT_CONTEXT.md) and [Architecture](docs/ARCHITECTURE.md).
2. Inspect the relevant implementation; do not infer capability from plans or environment variables.
3. Load every relevant skill from `.agents/skills/`:
   - `ui-ux-engineering` for visual, interaction, accessibility, responsive, map, table, or Figma work.
   - `frontend-architecture` for React, TypeScript, routing, state, forms, services, and frontend performance.
   - `backend-architecture` for APIs, authentication, PostgreSQL, Prisma, validation, migrations, or server operations.
   - `dispatch-realtime-engine` for assignments, order state, GPS, Socket.IO, route logic, or concurrency.
   - `ai-ml-engineering` for heuristics, optimization, datasets, ETA/delay models, inference, or research evaluation.
   - `testing-security` for test strategy, security review, sensitive flows, and final verification.
4. Follow [Development standards](docs/DEVELOPMENT_STANDARDS.md) and [Agent workflow](docs/AGENT_WORKFLOW.md).

## Verified technology baseline

- Installed frontend: React, Vite, TypeScript, Tailwind CSS v4, React Router, Lucide React, Recharts, and Oxlint.
- Installed backend foundation: Express 5, TypeScript, Zod, PostgreSQL 17 for local Docker development, and pinned Prisma ORM 7.10.1 with the PostgreSQL driver adapter.
- Current data source: deterministic mock data through typed service contracts.
- Implemented backend: relational persistence, reviewed migrations, fictional development seed, database health, secure authentication, role middleware, and database-backed driver/order/dashboard REST modules with API/repository tests under `backend/`.
- Present but inactive: frontend REST contract/adapter definitions and API/Socket URL configuration placeholders.
- Not currently implemented: frontend operational-data API composition, Socket.IO gateway, real map provider, ML service/model, or mobile app. Dashboard authentication and backend business APIs are implemented for admin/dispatcher access.
- Preserve the existing design tokens in `src/styles/index.css`, reusable primitives in `src/components/ui`, responsive layout, and current user workflows.

Never add a planned technology merely because it appears in documentation. Propose dependencies with a concrete need, alternatives, cost, and verification plan; obtain approval before significant stack changes.

## Architecture and code rules

- Keep domain types explicit and shared deliberately; avoid `any`, unsafe casts, and duplicated contracts.
- Maintain boundaries between pages, reusable components, hooks, domain types, data adapters, and transport implementations.
- UI code depends on service contracts, not transport details or mock datasets directly.
- Prefer feature cohesion and small composable modules; avoid circular imports, hidden global state, speculative abstractions, and unnecessary libraries.
- Keep state at the narrowest correct owner. Distinguish server state, local interaction state, form state, and realtime state.
- Validate external input at trust boundaries. Frontend checks improve UX but never replace server authorization or validation.
- Preserve backward compatibility for established UI behavior and explicit API/event contracts unless an approved change requires otherwise.
- Treat assignment and delivery transitions as domain operations, not unrestricted record updates.
- Use explainable, auditable decisions. Never label a heuristic score as ML confidence or a calibrated probability.

## Existing-code and data protection

- Make the smallest relevant change; do not rewrite working modules or redesign the UI without approval.
- Do not change generated output, `node_modules`, or unrelated files.
- Never delete user data, reset a database, rewrite migration history, or run destructive Git commands without explicit approval.
- Never commit secrets, tokens, production data, or sensitive driver location history. Use environment variables and sanitized fixtures.
- Never silently switch real data to mock data or present simulated behavior as live behavior.
- Do not push, publish, deploy, open a pull request, or create remote branches without the user's explicit permission. Keep work local for review first.

## Required workflow

For each task:

1. Restate the scope, constraints, and acceptance criteria.
2. Inspect relevant code, instructions, and current repository state.
3. Load applicable specialized skills.
4. Identify assumptions, risks, and whether the requested phase is approved.
5. Present a concise implementation and verification plan before editing.
6. Implement the smallest maintainable change.
7. Review edge cases, accessibility, privacy, security, and failure behavior.
8. Run the relevant available checks; record exact commands and outcomes.
9. Inspect the final diff for unrelated or accidental changes.
10. Summarize decisions, files changed, evidence, limitations, and remaining risks; stop before the next phase.

Never claim a check passed unless it ran successfully. Distinguish passed, failed, and not run checks.

## Definition of Done

All tasks require scoped changes, no known regressions, accurate documentation, a reviewed diff, and evidence from the strongest available checks.

- **Frontend:** TypeScript build and lint pass; loading/error/empty/success states are appropriate; keyboard and responsive behavior are reviewed; design tokens and service boundaries are preserved; targeted component/E2E tests are added when a test harness exists or is approved.
- **Backend:** API contracts, validation, authentication/authorization, error semantics, transaction boundaries, constraints/indexes, migration safety, logging, and shutdown behavior are addressed; unit/integration tests pass against a representative database.
- **Dispatch/realtime:** invariants and state transitions are explicit; assignment is concurrency-safe; events are authorized, versioned or compatible, idempotent where needed, and reconnection is tested against authoritative state.
- **AI/ML:** data provenance and split strategy are documented; simple baselines are compared; metrics and error analysis are reproducible; leakage is checked; model/version/fallback behavior is defined; no result is fabricated.

## Instruction precedence and truthfulness

Follow system and user instructions before this file, then the most specific applicable repository instruction. If instructions conflict, stop and explain the conflict instead of guessing. Repository evidence outranks aspirational documentation; update project-specific docs only when verified evidence requires it. State assumptions and limitations, explain consequential architecture decisions, and never begin an unrelated development phase automatically.
