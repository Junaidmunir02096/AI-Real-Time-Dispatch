---
name: testing-security
description: Use for DispatchIQ verification and security review, including unit/integration/API/E2E tests, TypeScript/build checks, auth and validation tests, database concurrency, Socket.IO reconnect, accessibility, performance, dependencies, and final evidence reporting.
---

# Testing and security

## Trigger conditions

Load when creating/reviewing tests, changing sensitive data or trust boundaries, implementing authentication/authorization, database transactions, assignment/realtime/ML behavior, validating dependencies/configuration, or completing any change that needs verification evidence.

## Purpose and scope

Choose tests and controls from risk, run them, and report evidence without fabrication. The current repository has Oxlint and TypeScript/Vite build scripts but no test framework, test files, E2E runner, coverage tool, or dependency-audit script. Do not claim automated test coverage or install a harness without approved scope.

Read [development standards](../../../docs/DEVELOPMENT_STANDARDS.md) and [agent workflow](../../../docs/AGENT_WORKFLOW.md). Load the domain skill for the system under test.

## Required engineering principles

- Derive checks from requirements, invariants, threats, and failure impact.
- Prove behavior at the lowest useful level and at every authoritative integration boundary.
- Prefer deterministic, isolated tests and representative infrastructure where mocks cannot provide evidence.
- Test denial, invalid input, conflict, retry, concurrency, and dependency failure—not only success.
- Keep security layered: validation, authentication, authorization, safe state changes, privacy, and operational limits.
- Report exact evidence and preserve failed/not-run results; absence of findings is not proof of security.

## Risk-based test strategy

Before implementation, list:

- Behavior/invariant being protected.
- Trust boundary and actor/permission.
- Data sensitivity and destructive potential.
- Concurrency, retry, network, time, and external dependency risks.
- Most damaging plausible failure.
- Required test level and environment.

Use the narrowest test that gives confidence, then add boundary tests where mocks cannot prove behavior.

## Test levels

### Static verification

- TypeScript compilation/build and lint.
- Configuration/schema validation.
- Secret scanning and dependency review when tools are approved/available.
- Final diff/status review.

Static checks do not prove runtime behavior.

### Unit tests

Use for pure domain state transitions, eligibility, scoring factors, validation helpers, formatting, reducers, and deterministic transforms. Include boundaries and invalid cases; avoid testing library internals or implementation details.

### Component tests

Use for forms, filters, tables, dialogs, async states, keyboard behavior, accessible names, and recommendation explanations. Prefer user-observable interaction and semantic queries.

### Integration/API/database tests

Use a representative PostgreSQL/database and server for:

- Request validation and response/error contracts.
- Authentication and resource-level authorization.
- Repository queries, constraints, transactions, rollback, and migrations.
- Idempotency, pagination/filtering, audit behavior, and external-client failure mapping.

Mocks cannot demonstrate database constraints, SQL behavior, locking, or transaction isolation.

### End-to-end tests

Cover a small number of critical workflows: sign in, create order, recommendation/approval, assignment conflict, driver status/location, pickup/delivery, cancellation/reassignment, and permission denial. Keep E2E tests focused and deterministic.

### Realtime/concurrency tests

- Simultaneous approvals and capacity races against a real database.
- Authenticated/unauthorized socket connections and room membership.
- Duplicate, reordered, delayed, and missing events.
- Disconnect/reconnect, server restart, snapshot reconciliation, and token expiry.
- Commit/broadcast failure boundaries and idempotent retries.

### AI/ML tests

- Data schema/range, deterministic preprocessing, leakage assertions, split grouping, baseline reproduction, metric calculation, model serialization, request/response compatibility, out-of-domain input, timeout, invalid output, and fallback.
- Statistical evaluation is not replaced by ordinary unit tests.

## Security review workflow

### 1. Threat and trust boundaries

Identify assets, actors, entry points, credentials, external services, trust transitions, abuse cases, and privacy impact. Prioritize authorization bypass, assignment manipulation, location spoofing/exposure, account takeover, data loss, and service exhaustion.

### 2. Input and output

- Validate body, query, params, headers, environment, events, coordinates, timestamps, file/import data, and ML output.
- Apply size, range, enum, format, and cross-field constraints.
- Encode/render output safely; React escaping does not make URLs, HTML injection APIs, or server logs automatically safe.
- Return stable safe errors; do not leak stack, SQL, secrets, hashes, or sensitive existence details.

### 3. Identity and access

- Test missing, invalid, expired, revoked, and wrong-user/workspace credentials.
- Test every role/action/resource combination with negative cases.
- Never trust client-provided role/owner/driver identity.
- Verify session rotation/revocation, logout, cookie flags, CSRF controls where applicable, and enumeration/rate-limit behavior.

### 4. Data, transactions, and secrets

- Verify database least privilege, constraints, rollback, migration safety, backup/restore plan, and race handling.
- Keep secrets out of repository, logs, errors, browser bundles, fixtures, screenshots, and reports.
- Minimize and protect driver/customer/location data; test retention/deletion/access policy when implemented.

### 5. Availability and dependencies

- Test body/rate/connection limits, timeouts, bounded retries, circuit/fallback behavior, and graceful shutdown.
- Review new dependency maintenance, license, transitive risk, install scripts, footprint, and necessity.
- Run the ecosystem audit tool only when available and interpret findings; do not claim “secure” from a clean audit alone.

## Accessibility and UI verification

- Keyboard-only completion and logical focus order.
- Dialog focus trap, Escape, return focus, and accessible naming.
- Labels, errors, status announcements, headings, landmarks, tables, and icon buttons.
- Contrast and non-color state meaning.
- Responsive reflow/zoom and critical information preservation.
- Automated accessibility checks complement but do not replace manual review.

## Performance and resilience

- Define workload, environment, metric, threshold, and baseline before testing.
- Frontend: bundle size, interaction/render latency, request waterfalls, large table/chart/map behavior.
- Backend: p50/p95/p99 latency, throughput, error rate, pool saturation, query plan, and resource limits.
- Realtime: connection count, update rate, room fan-out, reconnect storm, event lag, and memory.
- ML: inference latency, throughput, timeout/fallback rate, and model load behavior.
- Do not generalize local benchmark results to production scale.

## Workflow

1. Translate acceptance criteria and invariants into a test matrix.
2. Confirm available scripts/tools/environment and missing infrastructure.
3. Add deterministic fixtures and control clock/randomness/network.
4. Implement tests with clear arrange/act/assert behavior and meaningful failure messages.
5. Run targeted tests first, then broader relevant checks.
6. Investigate failures; do not weaken assertions merely to pass.
7. Run security-specific negative and concurrency/failure tests.
8. Review diff/status and report exact evidence.

## Common mistakes to avoid

- Saying “tests pass” after only reading code, compiling, or seeing no test files.
- Mocking the exact boundary that must be proven, such as authorization, database constraint, or socket reconciliation.
- Testing only happy paths or only HTTP status without state/audit effects.
- Sharing mutable fixtures, real clocks, random IDs, or live external APIs that make tests flaky.
- Treating frontend hiding as authorization or schema typing as validation.
- Ignoring concurrent/retry behavior for assignment and order commands.
- Silencing dependency findings without reachability/impact analysis.
- Reporting a vulnerability scan as proof of overall security.

## Verification checklist

- [ ] Test matrix maps requirements/invariants to test levels.
- [ ] Success, boundary, invalid, unauthorized, conflict, retry, and dependency-failure paths are covered as relevant.
- [ ] Database/realtime/concurrency claims use representative integration environments.
- [ ] Tests are isolated, deterministic, and clean up safely.
- [ ] Accessibility includes manual keyboard/semantic review.
- [ ] New dependencies/configuration/secrets receive security review.
- [ ] Exact commands and outcomes are captured.
- [ ] Failed and not-run checks remain visible with reason and risk.

## Definition of Done

- Risk-proportionate tests protect the changed behavior and critical negative paths.
- Security controls are enforced at authoritative boundaries and have negative evidence.
- Relevant lint/type/build/integration/E2E/accessibility/performance checks run successfully, or omissions are explicitly accepted with remaining risk.
- No test result, coverage, security status, or performance claim is fabricated.

## Expected output format

Always report:

```text
Scope and risk:
Tests/checks passed:
Tests/checks failed:
Tests/checks not run (reason):
Security findings and mitigations:
Remaining risks:
```

Include exact commands, environment constraints, and counts when the runner provides them. Do not merge “not run” into “passed.”
