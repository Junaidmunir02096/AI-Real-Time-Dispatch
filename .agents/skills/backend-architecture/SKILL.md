---
name: backend-architecture
description: Use for DispatchIQ server-side work involving Express, TypeScript, REST APIs, authentication, authorization, PostgreSQL, PostGIS, Prisma, Zod, migrations, transactions, repositories, reliability, or observability.
---

# Backend architecture

## Trigger conditions

Load for backend planning or implementation: API endpoints, Express modules, validation, identity/access, database schema or migrations, Prisma, PostgreSQL/PostGIS, transactions, background jobs, external clients, logging, deployment lifecycle, and server integration tests.

## Purpose and scope

Build an FYP-appropriate backend that protects domain invariants and data without imitating enterprise complexity. Node.js, Express, PostgreSQL, Prisma, Zod, and PostGIS are planned—not installed in the current repository. Confirm phase approval and dependency choices before scaffolding.

Read [project context](../../../docs/PROJECT_CONTEXT.md), [architecture](../../../docs/ARCHITECTURE.md), and [development standards](../../../docs/DEVELOPMENT_STANDARDS.md).

## FYP MVP versus later hardening

### MVP must include

- Validated configuration and requests.
- Authentication plus server-side role/action authorization for protected operations.
- Clear modules and controller/service/repository boundaries.
- PostgreSQL constraints, safe migrations, transactions for critical invariants, and essential indexes.
- Structured errors/logging, health/readiness behavior, timeouts, graceful shutdown, and representative tests.
- Safe assignment/order/driver behavior and sanitized demo/research data.

### Defer until justified

- Microservices, service mesh, event sourcing, Kafka, Kubernetes, multi-region deployment, custom identity provider, distributed cache, complex CQRS, or generic plugin frameworks.
- High-scale patterns without measured load or FYP evaluation value.

Document deferred risks; do not disguise deferral as completion.

## Required engineering principles

Keep the backend modular, validate every trust boundary, authorize every protected use case, enforce critical invariants in transactions and database constraints, expose explicit contracts, and design failure behavior before scale optimizations.

### Architecture standards

Organize by domain module where possible:

```text
module/
  controller      HTTP translation only
  validator       Parse request params/query/body
  service         Use cases, policy, transaction coordination
  repository      Persistence queries
  types/contracts Explicit DTOs and domain values
```

- Inject repositories/clients into services so policy can be tested without network/database coupling.
- Keep Prisma/database models inside persistence boundaries; do not expose them as public API contracts.
- Put authorization near the use case and resource, not only in route visibility.
- Keep transaction scope in the service/use-case layer and pass a transaction context to repositories.
- Avoid circular module dependencies; use explicit shared domain utilities only when genuinely shared.

## Workflow

### 1. Define the use case and threats

1. Identify actor, permission, input, output, invariant, side effects, failure cases, and audit need.
2. Confirm the frontend/event contract and whether it is current or aspirational.
3. Model data ownership, sensitivity, retention, and tenant/workspace boundaries.
4. Decide idempotency, transaction isolation/locking, and concurrency behavior.
5. Define acceptance, integration, authorization, and failure tests.

### 2. Model data and migration

- Use stable IDs and explicit timestamps (`createdAt`, `updatedAt`, domain event times).
- Add foreign keys, unique/check constraints, nullability, and cascade/restrict behavior deliberately.
- Use enums cautiously; plan evolution. Use database constraints for lifecycle invariants that can be expressed safely.
- Design indexes from actual filters, joins, sorting, uniqueness, geospatial queries, and locking patterns.
- For location, validate longitude/latitude and use PostGIS types/indexes only after query needs are defined.
- Generate a forward migration, inspect SQL, assess locks/data backfill, and document rollback or forward-fix.
- Never edit applied migrations or reset shared data without explicit approval and backup planning.

### 3. Implement request flow

- Validate params, query, body, headers, and configuration with explicit schemas.
- Normalize validated input into a use-case command.
- Authenticate identity, then authorize role/action/resource/workspace.
- Execute policy and persistence atomically where invariants span records.
- Return explicit DTOs and safe structured errors; log server detail with redaction and correlation ID.
- Broadcast realtime events only after commit.

### 4. Verify operations

- Exercise success, validation, unauthenticated, forbidden, not found, conflict, rate limit, and internal failure paths.
- Test against a representative PostgreSQL instance; do not replace all integration behavior with mocks.
- Test concurrent assignment/update attempts and transaction rollback.
- Verify migration on representative data and a clean database.
- Verify startup misconfiguration, dependency unavailability, readiness, and graceful shutdown.

## Authentication and authorization

- Select session/cookie or token architecture explicitly. Do not combine patterns accidentally.
- Hash passwords with Argon2id or a maintained adaptive equivalent using reviewed parameters; never log credentials.
- Protect registration/login/reset/refresh endpoints with rate limits and enumeration-resistant responses where appropriate.
- Rotate/revoke sessions or refresh credentials according to the chosen model; store only necessary session data.
- For browser cookies, use `HttpOnly`, `Secure` in production, appropriate `SameSite`, narrow path/domain, and CSRF protection for state-changing requests when applicable.
- Authorize every protected operation and resource; verify workspace/tenant ownership and role (`admin`, `dispatcher`, `driver`, etc.) from server-trusted data.
- Follow least privilege for database, service, deployment, and application accounts.

## API quality

- Use nouns/resources and explicit command subresources where domain actions do not fit generic update semantics.
- Return `201` for creation, `204` only when no body is intended, `409` for state/uniqueness conflict, and consistent structured validation errors.
- Paginate unbounded lists with deterministic sort and bounded page size; validate filters.
- Use idempotency keys or natural command IDs for retry-prone operations such as order creation/assignment approval when duplicate effects matter.
- Keep a versioned `/api/v1` contract and document breaking changes.
- Add request IDs, duration/status logs, and actor/action audit entries without sensitive payload leakage.
- Limit body size and apply secure headers, CORS allowlists, and proxy trust settings for the actual deployment.

## Reliability and observability

- Set database and outbound service timeouts. Cancel work where supported.
- Retry only transient idempotent operations with bounded exponential backoff and jitter.
- Use structured logs with correlation/request ID, actor ID when safe, operation, status, and latency.
- Separate liveness from readiness; readiness reflects critical dependency ability according to deployment needs.
- Handle `SIGTERM`/`SIGINT`: stop accepting traffic, drain/close Socket.IO and HTTP, close jobs/database, then exit within a deadline.
- Record metrics useful to the FYP: request latency/error rate, assignment conflicts, event connections, inference fallback, and queue/job failure if applicable.

## Common mistakes to avoid

- Fat controllers, repositories containing business policy, or one generic CRUD service for stateful domain actions.
- Trusting client-provided role, driver ID, assignment score, status transition, or workspace ID.
- Calling `find` then `create` without a transaction/constraint and assuming concurrency safety.
- Exposing Prisma records or internal error stacks directly.
- Retrying writes without idempotency or using unlimited retries/timeouts.
- Adding soft delete universally without retention/query/security requirements.
- Logging tokens, passwords, exact location history, request bodies, or ML feature payloads indiscriminately.
- Claiming production scale without load, failure, and operational evidence.

## Security review checklist

- [ ] All untrusted input and startup configuration are validated.
- [ ] Authentication, session/token lifecycle, and logout/revocation are defined.
- [ ] Resource-level authorization denies by default and has negative tests.
- [ ] Passwords/secrets/cookies/CSRF/CORS/rate limits follow the selected threat model.
- [ ] Errors and logs are safe and correlated.
- [ ] Constraints and transactions enforce critical invariants under concurrency.
- [ ] Location and user data have purpose, access, retention, and deletion policies.
- [ ] Dependencies and production configuration receive security review.

## Verification checklist

- [ ] Contract, status codes, pagination/filtering, errors, and idempotency are documented.
- [ ] Controller/service/repository/validator responsibilities are clear.
- [ ] Migration SQL, constraints, indexes, and rollout risk are reviewed.
- [ ] Unit, API integration, database, authorization, and concurrency tests cover the use case.
- [ ] Timeouts, retries, health, logging, and graceful shutdown behavior are verified.
- [ ] MVP decisions and deferred production improvements are distinguished.

## Definition of Done

- The use case is authorized, validated, transactionally safe, observable, and contract-tested.
- Database constraints support—not merely duplicate—application invariants.
- Migrations and operational failure paths have evidence and a safe rollout plan.
- No secret/sensitive data exposure or silent mock fallback was introduced.
- Exact checks, failures, omissions, and deferred hardening are reported.

## Expected output format

Report: **use case/API outcome**, **module and transaction design**, **schema/migration impact**, **authentication/authorization controls**, **reliability/observability behavior**, **tests passed/failed/not run**, and **MVP limitations/deferred production work**.
