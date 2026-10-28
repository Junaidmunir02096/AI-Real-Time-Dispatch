---
name: frontend-architecture
description: Use for DispatchIQ React and TypeScript work involving components, routes, state, hooks, forms, service contracts, async data, performance, error boundaries, testing, or migration from mock services to real APIs.
---

# Frontend architecture

## Trigger conditions

Load for any React/TypeScript implementation or review, including components, pages, routing, state ownership, forms, hooks, service adapters, request/response models, async behavior, authorization-aware UI, frontend testing, bundle/performance work, and mock-to-API migration.

## Purpose and scope

Evolve the current prototype without coupling UI to mock data or prematurely adding framework layers. Preserve the service-contract composition point, design primitives, and user-visible behavior while making state, errors, contracts, and test seams explicit.

Read [architecture](../../../docs/ARCHITECTURE.md) and [development standards](../../../docs/DEVELOPMENT_STANDARDS.md).

## Current repository constraints

- `src/services/index.ts` always composes `mockServices`.
- `createRestServices` is only an adapter factory; no `ApiClient` exists.
- `useServiceResource` handles simple read loading/error state, not caching, mutation, invalidation, retries, or realtime reconciliation.
- Several mutations are implemented directly in pages and are non-persistent.
- No authentication, protected routes, error boundary, test runner, or server-state library is installed.
- Do not introduce those systems implicitly; design and approve the migration boundary first.

## Required engineering principles

- Components have one clear responsibility and compose rather than inherit.
- Pages coordinate route-level use cases; domain components present behavior; primitives remain domain-agnostic.
- State has one authoritative owner. Derive filtered/selected/display values instead of mirroring them.
- Keep local interaction state, form draft state, remote server state, and realtime state conceptually separate.
- UI consumes typed services; transports parse untrusted responses before returning domain-safe data.
- Do not use `any`, broad type assertions, non-null assertions without proven invariants, or database-shaped models directly in UI.
- Accessibility and responsive behavior are architecture requirements, not styling cleanup.
- Optimize from measurement: rendering profile, bundle analysis, interaction latency, or data volume.

## Workflow

### 1. Map the change

1. Identify route, use case, component tree, state owner, service call, contract, and all UI states.
2. Inspect adjacent patterns and existing primitives before adding a module.
3. Determine whether data is mock, local, remote, or realtime; keep labels truthful.
4. Identify security/permission behavior and whether navigation alone is being mistaken for authorization.
5. Define acceptance criteria and tests before editing.

### 2. Design responsibilities

- Keep data fetching/orchestration near route or feature boundaries.
- Pass focused props; avoid prop bags that leak transport models throughout the tree.
- Extract hooks only for reusable stateful behavior with a stable contract.
- Use pure helpers for filtering, formatting, state transitions, and policy when they need independent tests.
- Avoid global state until multiple distant consumers require coordinated client state and simpler composition is insufficient.

### 3. Implement type-safe behavior

- Define request DTO, response DTO, domain model, and view model separately when shapes or trust differ.
- Runtime-validate API/environment/event input at boundaries once a validation strategy is approved.
- Use stable identifiers, explicit status unions, and exhaustive state handling.
- Model forms with typed values and field/form errors. Disable duplicate submission and represent pending/server failure.
- Keep effects for synchronization with external systems; do not use effects for values that can be derived during render.
- Ensure effect dependencies and cleanup are correct under React Strict Mode.

### 4. Handle async and failure states

- Show stable loading UI, actionable errors, meaningful empty/no-result states, and explicit success feedback.
- Separate initial load from background refresh and mutation pending state when real server state exists.
- Prevent stale responses from overwriting current selection/query.
- Decide retry behavior from operation safety; never blindly retry non-idempotent mutations.
- Add route/app error boundaries with a recovery path before production claims.

### 5. Verify

- Test pure policy and state transformations; integration-test service adapters and key component interactions.
- Verify route navigation, direct URL entry, not-found behavior, and permission-denied UI when auth exists.
- Review keyboard and responsive behavior with `ui-ux-engineering` guidance.
- Run lint, TypeScript/build, available tests, and measured performance checks if performance was in scope.
- Inspect bundle changes when introducing/lazy-loading heavy modules.

## Mock-to-real API migration

Use an explicit incremental sequence:

1. Confirm frontend contract and backend API semantics.
2. Implement a concrete `ApiClient` with base URL validation, credentials/auth strategy, timeout, abort support, safe error normalization, and request correlation.
3. Runtime-validate untrusted responses where risk warrants it.
4. Add integration/contract tests for `createRestServices`.
5. Select the service implementation in one composition root; do not scatter environment switches.
6. Migrate one vertical slice and its mutations at a time.
7. Keep mock mode explicit for demo/testing; never silently fall back from failed real requests to mocks.
8. Add caching/invalidation/realtime reconciliation only after data ownership requirements are known.

## Routing and protected pages

- Route definitions should remain understandable and preserve deep links.
- Authentication initialization needs a deliberate loading state; protected routes must not briefly reveal content.
- Frontend route guards are UX only. The backend must authorize every protected action/resource.
- Preserve intended destination through login where appropriate; avoid open redirects.
- Code-split route-level heavy features when bundle evidence supports it.

## Performance guidance

- First control request waterfalls, payload size, list rendering, chart/map weight, and unnecessary global updates.
- Use `useMemo`, `useCallback`, and component memoization only for demonstrated cost or required stable identity.
- Debounce/throttle user input only when downstream work needs it; do not make controls feel delayed.
- Consider virtualization only for measured large-list pressure and preserve accessibility.
- Record before/after evidence for performance claims.

## Common mistakes to avoid

- Importing `src/data` into pages/components or embedding fetch calls in presentation components.
- Adding Redux/query/form libraries without a documented need and migration plan.
- Duplicating server records in local state without synchronization semantics.
- Treating TypeScript types as runtime validation.
- Making every component generic or extracting one-use wrappers that obscure behavior.
- Ignoring stale requests, unmount cleanup, Strict Mode behavior, and mutation double-submit.
- Hiding unauthorized actions while leaving the backend action unprotected.
- Claiming REST or realtime support because environment values/interfaces exist.

## Verification checklist

- [ ] Component, hook, page, service, and type responsibilities are clear.
- [ ] State ownership and async lifecycle are explicit.
- [ ] Mock/real/realtime behavior is labeled accurately.
- [ ] No unsafe type escape or unvalidated external trust was introduced.
- [ ] Loading/error/empty/success/pending/permission states are covered as applicable.
- [ ] Forms prevent invalid or duplicate submission and expose useful errors.
- [ ] Route, keyboard, responsive, and cleanup behavior were reviewed.
- [ ] Performance changes include measurement, not intuition.
- [ ] Lint, build/typecheck, and available targeted tests are reported exactly.

## Definition of Done

- The smallest coherent change follows current boundaries or documents an approved boundary evolution.
- Types, runtime trust boundaries, states, errors, and accessibility are complete for the scope.
- Mock-to-real changes are centralized, testable, and never silently fall back.
- Existing routes and visual behavior remain stable unless explicitly changed.
- Verification evidence is recorded and remaining limitations are clear.

## Expected output format

Report: **frontend outcome**, **state/data-flow decisions**, **contract and component changes**, **UX/accessibility impact**, **performance evidence if applicable**, **tests/checks passed/failed/not run**, and **migration or remaining risks**.
