# DispatchIQ

DispatchIQ includes a React + Vite + TypeScript operations frontend and an Express + PostgreSQL backend. Secure dashboard authentication, database-backed driver/order/dashboard APIs, driver portal operations, health/readiness probes, and an authenticated Socket.IO server are implemented. The operational UI remains partially mock-backed until the frontend data-integration phase is complete.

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
    rest/              REST adapter and browser API client
  hooks/        Async resource state for loading, error, and empty UX
  pages/        Route-level orchestration and local UI interaction state
  components/   Reusable layout, domain, chart, and UI primitives
```

`src/services/index.ts` is the single current composition point. Local development defaults to `mockServices`; production builds select the REST adapter and reject non-HTTPS API/Socket configuration. The live fleet feature also has an authenticated Socket.IO client.

## Data flow today

1. A route requests data through `appServices`.
2. Local development `mockServices` returns deterministic data from `src/data`; production builds use the REST adapter.
3. `useServiceResource` exposes loading, error, and resolved states.
4. Existing page interactions (filters, dialogs, forms, approvals, edits) remain local frontend state until mutations are connected to a real backend.

## Environment

Copy `.env.example` to `.env.local` when backend work starts.

```env
VITE_DATA_SOURCE=mock
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_SOCKET_URL=http://localhost:3000
```

Local development may use the mock source. Production builds force `VITE_DATA_SOURCE=rest` and require HTTPS values for `VITE_API_BASE_URL` and `VITE_SOCKET_URL`; a failed real request is not silently replaced with mock data.

## Expected REST contract

Responses use the typed envelope below:

```ts
type ApiEnvelope<T> = { data: T; meta?: { page: number; pageSize: number; total: number } }
```

| Area | Endpoint | Method | Purpose |
| --- | --- | --- | --- |
| Authentication | `/auth/login`, `/auth/me`, `/auth/logout` | POST, GET, POST | Session lifecycle |
| Health | `/health/live`, `/health/ready`, `/health` | GET | Liveness and database readiness |
| Dashboard | `/dashboard/overview` | GET | Authorized operational overview |
| Drivers | `/drivers`, `/drivers/:driverId...` | GET, POST, PATCH | Driver administration |
| Orders | `/orders`, `/orders/:orderId...` | GET, POST, PATCH | Order lifecycle |
| Fleet tracking | `/tracking/fleet` | GET | Authorized fleet snapshot |
| Driver portal | `/driver/me`, `/driver/duty/...`, `/driver/location`, `/driver/orders...` | GET, POST | Driver's own operations |

Request and response types, endpoint builders, and an injected-client adapter are in `src/services/contracts.ts`, `src/services/api-contract.ts`, and `src/services/rest/create-rest-services.ts`.

## Socket.IO integration

`DispatchSocketEventMap` defines the payloads the future Socket.IO gateway should support:

- `fleet:snapshot.updated`
- `tracking:marker.updated`
- `driver:status.updated`
- `order:updated`
- `analytics:report.updated`

The backend authenticates Socket.IO connections using the HttpOnly session cookie and derives organization/driver rooms from server-trusted identity. The live fleet service uses credentials, bounded reconnect attempts, and authoritative snapshot refreshes. The broader transport-neutral `RealtimeGateway` contract remains available for future service-resource reconciliation.

## Remaining integration work

- Complete the REST adapter's runtime response validation and CSRF-aware mutation integration.
- Migrate remaining local page mutations and mock-backed analytics/settings views to durable backend contracts.
- Add event envelopes/version cursors and a multi-instance Socket.IO adapter before horizontal scaling.
- Complete frontend component/E2E/accessibility checks and mobile device verification.
- Follow [`PHASE_15_DEPLOYMENT.md`](PHASE_15_DEPLOYMENT.md) for deployment, backup, HTTPS, health, and supervisor-demo gates.

## Development

```bash
npm run dev
npm run lint
npm run build
```
