# DispatchIQ

DispatchIQ includes a React + Vite + TypeScript operations frontend and an Express + PostgreSQL backend. Secure dashboard authentication and database-backed driver, order, and dashboard APIs are implemented. The operational UI remains mock-backed until a separate frontend data-integration phase.

Backend setup and database commands are documented in [`backend/README.md`](backend/README.md).

## Architecture

```text
src/
  types/        Domain models shared by UI, services, REST contracts, and realtime events
  data/         Deterministic mock datasets only
  services/
    contracts.ts       Service interfaces and Socket event map
    api-contract.ts    REST endpoint and envelope definitions
    mock/              Active mock implementations
    rest/              Future adapter factory; no network client is included
  hooks/        Async resource state for loading, error, and empty UX
  pages/        Route-level orchestration and local UI interaction state
  components/   Reusable layout, domain, chart, and UI primitives
```

`src/services/index.ts` is the single current composition point. It intentionally composes `appServices` from `mockServices`; nothing in the frontend creates a production API connection or Socket.IO client.

## Data flow today

1. A route requests data through `appServices`.
2. `mockServices` returns deterministic data from `src/data`.
3. `useServiceResource` exposes loading, error, and resolved states.
4. Existing page interactions (filters, dialogs, forms, approvals, edits) remain local frontend state until mutations are connected to a real backend.

## Environment

Copy `.env.example` to `.env.local` when backend work starts.

```env
VITE_DATA_SOURCE=mock
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_SOCKET_URL=http://localhost:3000
```

The app currently stays mock-backed regardless of these values. This avoids accidentally making a fake or unauthenticated production connection. `VITE_API_BASE_URL` and `VITE_SOCKET_URL` are configuration placeholders for the future injected API and realtime clients.

## Expected REST contract

Responses use the typed envelope below:

```ts
type ApiEnvelope<T> = { data: T; meta?: { page: number; pageSize: number; total: number } }
```

| Area | Endpoint | Method | Response model |
| --- | --- | --- | --- |
| Dashboard | `/dashboard/overview` | GET | `DashboardOverview` |
| Drivers | `/drivers` | GET, POST | `FleetDriver[]`, `FleetDriver` |
| Driver | `/drivers/:driverId` | PATCH | `FleetDriver` |
| Orders | `/orders` | GET, POST | `OperationsOrder[]`, `OperationsOrder` |
| Order | `/orders/:orderId` | PATCH | `OperationsOrder` |
| Cancel order | `/orders/:orderId/cancel` | POST | `OperationsOrder` |
| Pending queue | `/orders?status=unassigned` | GET | `DispatchOrder[]` |
| Recommendation | `/orders/:orderId/recommendation` | GET | `DispatchRecommendation` |
| Approve assignment | `/assignments` | POST | `Assignment` |
| Fleet snapshot | `/tracking/fleet` | GET | `FleetSnapshot` |
| Analytics | `/analytics/dispatch?range={7d\|30d}` | GET | `AnalyticsReport` |
| Settings | `/settings` | GET | `WorkspaceSettings` |
| Settings sections | `/settings/company`, `/settings/dispatch`, `/settings/notifications` | PUT | Matching settings model |

Request and response types, endpoint builders, and an injected-client adapter are in `src/services/contracts.ts`, `src/services/api-contract.ts`, and `src/services/rest/create-rest-services.ts`.

## Future Socket.IO integration

`DispatchSocketEventMap` defines the payloads the future Socket.IO gateway should support:

- `fleet:snapshot.updated`
- `tracking:marker.updated`
- `driver:status.updated`
- `order:updated`
- `analytics:report.updated`

The frontend deliberately exposes a transport-neutral `RealtimeGateway` interface. A future `SocketIoGateway` can implement that interface and update a query/cache layer or trigger service-resource refreshes without changing page components.

## Backend work still required

- Implement the Node.js API, authentication, authorization, validation, pagination, and persistence.
- Implement a real `ApiClient` (fetch/HTTP library, auth headers, retry policy, and error normalization).
- Compose `createRestServices(apiClient)` in `src/services/index.ts` only after the API is ready.
- Implement the Socket.IO gateway and decide how event updates are cached and reconciled with optimistic mutations.
- Replace local page mutation state with service mutations and server responses.

## Development

```bash
npm run dev
npm run lint
npm run build
```
