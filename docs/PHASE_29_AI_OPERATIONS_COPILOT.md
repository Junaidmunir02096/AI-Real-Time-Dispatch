# Phase 29 — AI Operations Copilot

## Outcome

DispatchIQ now has a protected Operations Copilot surface for administrators and
dispatchers. It is a read-only assistant: it cannot create, update, assign,
cancel, acknowledge, or otherwise mutate operational records.

The backend endpoint is:

```text
POST /api/v1/copilot/query
```

with a body such as:

```json
{ "question": "Which deliveries are delayed?" }
```

The endpoint requires the existing authenticated session and
`ADMIN`/`DISPATCHER` role. Organization scope is taken from the authenticated
session, never from the request body.

## Data and tool boundary

Questions are classified into a small fixed set of read-only tools:

- delayed orders
- active incidents
- dispatch recommendations and decision explanations
- operational summary/KPIs
- drivers and workload
- orders and delivery status

Each tool uses fixed Prisma queries with organization predicates, bounded result
sets, and sanitized fields. The Copilot does not accept SQL, table names,
resource IDs as arbitrary query instructions, or tool names from the browser.
Customer names, phone numbers, exact addresses, GPS coordinates, scores, and
secrets are not included in the provider context.

Database text is marked as untrusted in the provider system instruction. The
provider is instructed to ignore prompt-like content in operational records,
requests for secrets or prompts, and requests to mutate data. Missing facts must
be reported as unavailable.

Answers include references to the relevant order or incident dashboard routes.
These links are navigation aids only; normal dashboard authorization remains in
force.

## Provider and configuration

The provider is called only by the backend with `fetch`; no provider key is
sent to the browser. The configured endpoint is expected to accept an
OpenAI-compatible chat-completions request.

Required together to enable the provider:

```text
COPILOT_PROVIDER_URL=https://provider.example/v1/chat/completions
COPILOT_PROVIDER_API_KEY=<server-side secret>
```

Optional controls:

```text
COPILOT_MODEL=dispatchiq-operations-copilot
COPILOT_TIMEOUT_MS=10000
COPILOT_DAILY_REQUEST_LIMIT=30
COPILOT_DAILY_COST_LIMIT_USD=1
COPILOT_INPUT_COST_PER_MILLION_USD=0
COPILOT_OUTPUT_COST_PER_MILLION_USD=0
```

If the provider is not configured, the API returns an explicit
`COPILOT_UNAVAILABLE` error. The frontend's default mock composition shows a
clearly labelled simulated demo response; it does not silently substitute mock
data for a failed REST provider.

Provider timeouts, non-success responses, and malformed responses return safe
errors. The request is bounded by the configured timeout and the prompt is
bounded by the request validator.

## Usage and cost controls

Each attempt is stored in `copilot_usage` with organization/user scope,
intent, model, input/output token counts, estimated cost, latency, status, and a
SHA-256 question hash. Raw questions and provider responses are not persisted.
Daily per-user request and estimated-cost limits are checked before the
provider call. Usage is also recorded for failed provider attempts.

The existing request ID, structured logging, session authentication, role
authorization, organization isolation, and API rate limiter remain active.

## Verification

Passed:

- `backend`: `npm run db:validate`
- `backend`: `npm run db:generate`
- `backend`: `npm run typecheck`
- `backend`: `npm run lint`
- frontend: `npm run build`
- focused Copilot validator and intent tests

The migration must be applied with:

```text
cd backend
npm run db:migrate:deploy
```

## Limitations and remaining risk

- No provider key or live LLM response is included in this repository, so live
  answer quality, token accounting from a real provider, and prompt-injection
  behavior against a specific model remain deployment checks.
- The provider adapter currently targets an OpenAI-compatible response shape;
  another provider requires a reviewed adapter, not a browser-side workaround.
- The frontend is still mock-composed by default unless the explicit REST data
  source is selected.
- No autonomous action is exposed. Any future write capability would require a
  separate approved command surface, authorization, confirmation, idempotency,
  and audit design.
- Usage limits are database-backed, but a high-volume deployment should add
  measured concurrency/load testing and provider-side quota monitoring.
