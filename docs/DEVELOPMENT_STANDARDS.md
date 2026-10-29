# DispatchIQ development standards

These standards apply with the root [`AGENTS.md`](../AGENTS.md). Domain-specific procedures live in `.agents/skills/`.

## General principles

- Prefer correctness, clarity, and evidence over novelty.
- Keep changes small, reviewable, and tied to explicit acceptance criteria.
- Preserve established behavior and visual language unless change is approved.
- Represent current, partial, simulated, and planned functionality accurately.
- Avoid dependency additions for behavior that can be implemented clearly with the existing stack.
- Comments explain constraints or reasons, not obvious syntax.

## TypeScript and naming

- Use strict, explicit domain types at boundaries; never use `any` to bypass design work.
- Parse `unknown` external data before use. A TypeScript assertion is not runtime validation.
- Prefer discriminated unions for lifecycle states and exhaustive handling for domain transitions.
- Use `PascalCase` for components/types, `camelCase` for values/functions, and `UPPER_SNAKE_CASE` only for true constants.
- Name booleans with `is`, `has`, `can`, or `should`; name event handlers `handleX` internally and callbacks `onX` in props.
- Keep API DTOs distinct from ORM models and presentation view models when their concerns differ.
- Prefer immutable inputs (`readonly`) where mutation is not intended.

## React and frontend

- Pages orchestrate routes and use cases; reusable components render focused behavior.
- Keep state in the narrowest valid owner and derive values instead of synchronizing duplicate state.
- Use a custom hook when it owns reusable stateful behavior, not simply to hide code.
- Do not import mock datasets into production-facing components; consume service contracts.
- Every async view must deliberately handle loading, error, empty, and resolved states.
- Forms require labels, clear validation messages, safe submission states, and server-error handling when connected.
- Preserve URL semantics for navigation; filters that users need to share or revisit should be considered for URL state.
- Optimize only after measurement. Use memoization when identity or expensive work is demonstrated, not by default.
- Add an error boundary before treating the frontend as production-ready.

## UI and accessibility

- Reuse tokens from `src/styles/index.css` and primitives from `src/components/ui`.
- Do not introduce arbitrary visual styles when a semantic token or reusable variant fits.
- Use semantic HTML, associated labels, logical headings, meaningful names, keyboard access, visible focus, and adequate target sizes.
- Do not use color alone to communicate driver/order state.
- Dialogs require focus placement, focus containment, Escape behavior, return focus, accessible naming, and explicit destructive confirmation.
- Tables need scoped headers, responsive overflow or an approved small-screen alternative, and clear empty/filter results.
- Charts and maps require text equivalents for critical values and interactions.
- Review at representative mobile, tablet, laptop, and wide-desktop widths.

## Services, API, and errors

- UI depends on `AppServices` or an evolved typed contract, never directly on fetch/Socket.IO details.
- API paths, methods, request bodies, response models, and errors must be explicit and tested.
- Use `/api/v1` unless an approved contract changes versioning.
- Use appropriate status codes: `200/201/204`, `400/422` for parsed invalid input according to policy, `401`, `403`, `404`, `409`, `429`, and `5xx` as applicable.
- Return structured, stable error codes plus safe messages; do not expose stacks, SQL, tokens, or internal identifiers unnecessarily.
- Paginate unbounded collections and define deterministic sorting.
- Use idempotency for retry-prone create/command operations where duplicate effects are unsafe.
- Set outbound timeouts. Retry only transient, idempotent operations with bounded backoff and jitter.

## Backend and database

- Validate environment configuration at startup and requests at trust boundaries.
- Controllers map protocols; services enforce use cases; repositories encapsulate persistence.
- Put transactions around complete invariants, not individual repository calls.
- Enforce critical uniqueness, foreign-key, check, and nullability rules in PostgreSQL as well as application code.
- Add indexes from observed query/access patterns and verify with query plans when performance matters.
- Use forward migrations; never edit an applied migration or reset shared data without approval.
- Include a migration rollout, compatibility, backup, and rollback/forward-fix plan for risky changes.
- Use UTC instants in storage and explicit time zones at display/business boundaries.

## Security and privacy

- Deny by default for protected actions; authenticate identity and authorize each resource/action server-side.
- Hash passwords with a maintained adaptive password hashing algorithm; never encrypt or log raw passwords.
- Prefer secure, HttpOnly, SameSite cookies for browser sessions when architecture supports them; assess CSRF based on credential transport.
- DispatchIQ dashboard sessions use opaque HttpOnly cookies backed by PostgreSQL. Never expose raw session tokens, password hashes, seed passwords, or CSRF tokens in logs or browser storage.
- Apply rate limits to authentication, location ingestion, recommendations, and expensive endpoints.
- Keep secrets outside source control and client bundles. Only `VITE_*` values intended for public browser exposure belong in Vite configuration.
- Minimize driver location collection, limit precision/retention by purpose, audit access, and sanitize research datasets.
- Avoid sensitive values in logs; use correlation IDs and structured redaction.

## Dispatch, realtime, and AI

- Model valid state transitions explicitly and reject illegal regressions.
- Treat eligibility as a hard gate and scoring as ranking among eligible candidates.
- Commit assignment changes atomically before broadcasting events.
- Include event identity/version/time and design for duplicates, delay, and reconnect.
- Separate deterministic optimization/heuristics from trained ML in code and documentation.
- Record dataset provenance, split strategy, baselines, metrics, model version, feature schema, and fallback.
- Never report fabricated accuracy or convert an arbitrary score into a probability.

## Testing and verification

- Match tests to risk: unit tests for pure policy, integration tests for persistence/contracts, E2E for critical workflows, concurrency tests for assignment, and accessibility tests for interaction-heavy UI.
- Tests must be deterministic; control clocks, random seeds, external I/O, and fixtures.
- Frontend baseline commands are `npm run lint` and `npm run build`; no frontend component/E2E test runner is configured.
- Backend baseline commands run from `backend/`: `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Database-backed tests require the configured PostgreSQL instance and applied/seeded migrations.
- Do not add another test framework incidentally; propose a focused testing setup as an approved task.
- Report exact commands under passed, failed, and not-run headings.

## Git and delivery

- Do not mix unrelated cleanup with feature work.
- Review `git diff` and `git status` before completion.
- Do not commit generated `dist`, dependencies, secrets, local environment files, or production data.
- Never push or publish without explicit user approval. Present local changes and verification first.
