# DispatchIQ — FYP Defense, Benchmark Summary & Live Demo Guide

This document summarizes the verified architecture, experimental results, live demonstration script, and viva defense points for **DispatchIQ — AI Real-Time Dispatch & Operations Engine**.

---

## 1. Verified System Architecture

| Layer | Implemented Technology | Responsibility |
| --- | --- | --- |
| **Operations Web UI** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, Recharts, Leaflet (`react-leaflet`) | Dispatcher/admin dashboard, Dispatch Center, Orders, Drivers, Fleet Map, At-Risk Deliveries, Incident Center, Automation Center, Driver Portal, Public Tracking, Operations Copilot |
| **API & Domain Server** | Express 5, TypeScript, Zod, Argon2id, Socket.IO | Opaque cookie sessions, CSRF protection, RBAC (`ADMIN`, `DISPATCHER`, `DRIVER`), concurrency-safe assignment transactions, audit logging, realtime event projection |
| **Persistence** | PostgreSQL 17, Prisma ORM 7.10.1 (`@prisma/adapter-pg`) | Relational schema with optimistic `version` locking, partial unique index for active order assignments, `TIMESTAMPTZ(3)` UTC timestamps |
| **ML Inference Service** | Python 3.14, FastAPI, Uvicorn, scikit-learn (`HistGradientBoostingRegressor`), joblib | Delivery ETA prediction (`eta-gbr-v1`) with 80% residual prediction intervals and graceful deterministic fallback (`rule-based-deadline-v1`) |

---

## 2. Reproducible Research & Evaluation Results

> **Academic honesty note:** All benchmark and ML evaluation results below were generated on deterministic synthetic/simulated datasets and scenarios, not production fleet logs. No statistical significance is claimed.

### A. Dispatch Policy Benchmark (`docs/PHASE_34_SIMULATED_LIFECYCLE.md`)

Evaluated across identical seeded scenarios (Low Demand, High Demand, Limited Drivers, Uneven Availability, Deadline Pressure):

| Dispatch Policy | Avg Pickup ETA (min) | On-Time Rate | Mean Delay (min) | Workload Imbalance (Std Dev) | Unassigned | Total Distance (km) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Nearest Eligible (Baseline)** | 3.2 | 74.2% | 7.2 | ±1.38 | 0 | 191.9 |
| **Workload-Aware Guarded (DispatchIQ)** | 3.7 | **86.7%** | **1.0** | **±0.61** | 0 | 211.5 |
| **Disruption Recovery (Supplementary)** | 3.8 | **87.5%** | **1.0** | **±0.61** | 0 | 212.7 |

**Key takeaway:** DispatchIQ's workload-aware guarded policy improved on-time delivery rate from **74.2% to 86.7% (+12.5 percentage points)** and reduced mean delay from **7.2 min to 1.0 min**, while cutting driver workload imbalance by more than half (`±1.38` → `±0.61`).

### B. ML Delivery ETA Model Evaluation (`ml-service/artifacts/evaluation_report.json`)

- **Dataset:** `synthetic_simulation_v1` (3,000 deliveries; chronological split: 2,100 train / 450 validation / 450 held-out test; `SEED = 42`).
- **Prediction-time features only (no target leakage):** `distance_km`, `driver_active_orders`, `order_priority_code`, `hour_of_day`, `is_weekend`, `vehicle_type_code`.

| Model / Baseline | MAE (min) | RMSE (min) | Median AE (min) | P95 AE (min) |
| --- | ---: | ---: | ---: | ---: |
| Global Median Baseline | 12.332 | 16.655 | 9.610 | 31.210 |
| Haversine Fixed-Speed (28 km/h + 6 min) | 8.841 | 11.276 | 7.494 | 21.140 |
| Ridge Regression | 3.653 | 5.190 | 2.675 | 10.051 |
| **HistGradientBoosting (`eta-gbr-v1`)** | **2.615** | **3.582** | **2.002** | **6.708** |

**Segment error breakdown (Haversine vs `eta-gbr-v1` MAE):**
- Short (`< 5 km`, n=115): `6.635 min` → **`1.992 min`**
- Medium (`5–15 km`, n=263): `8.843 min` → **`2.360 min`**
- Long (`> 15 km`, n=72): `12.357 min` → **`4.543 min`**

---

## 3. 5-Minute Live FYP Demo Script

### Startup (3 Terminals)

1. **Ensure PostgreSQL is running** (port `5433` via Docker `npm run db:start` in `backend/`).
2. **Terminal 1 — Python ML Service (Port `8000`):**
   ```powershell
   cd "c:\Users\AL-RAI COMPUTERS\Desktop\AI- Real Time Dispatch\ml-service"
   & "C:\Users\AL-RAI COMPUTERS\AppData\Local\Python\pythoncore-3.14-64\python.exe" -m uvicorn app:app --port 8000
   ```
3. **Terminal 2 — Express Backend (Port `3000`):**
   ```powershell
   cd "c:\Users\AL-RAI COMPUTERS\Desktop\AI- Real Time Dispatch\backend"
   npm run dev
   ```
4. **Terminal 3 — React Frontend (Port `5173`):**
   ```powershell
   cd "c:\Users\AL-RAI COMPUTERS\Desktop\AI- Real Time Dispatch"
   npm run dev
   ```

### Live Walkthrough (5 Minutes)

1. **Minute 1 — Login & Live Database Verification:**
   - Open `http://localhost:5173` and sign in as Admin (`admin@dispatchiq.test` / `Admin@123456`).
   - Point out the green **`Live PostgreSQL`** badge in the topbar, confirming real database persistence (not mock mode).
2. **Minute 2 — Order Creation & Explainable Dispatch:**
   - Open **Dispatch Center**, create a new order, and inspect the ranked driver candidates (hard eligibility gates vs workload-aware scoring reasons).
   - Approve the assignment (protected by CSRF, optimistic locking, and database transaction).
3. **Minute 3 — ML ETA & Delay-Risk Scan + Fallback:**
   - Open **At-Risk Deliveries** and click **Run risk scan**.
   - Show **`Method: eta-gbr-v1`** on the risk card (live FastAPI `HistGradientBoostingRegressor` prediction).
   - *(Optional wow moment)*: Stop Terminal 1 and click **Run risk scan** again — show that the system stays online and safely falls back to **`Method: rule-based-deadline-v1`**. Restart Terminal 1.
4. **Minute 4 — Driver Portal & Public Customer Tracking:**
   - Open **Driver Portal** (in another browser profile/incognito as `driver@dispatchiq.test` / `Driver@123456`), accept/pickup the order, and submit Proof of Delivery (POD).
   - Open the generated **Public Tracking** link to show privacy-safe tracking (no raw GPS coordinates, phone numbers, or internal driver scores exposed).
5. **Minute 5 — Analytics & Research Evidence:**
   - Open **Analytics** to show persisted operational KPIs and CSV export.
   - Present the Dispatch Policy Benchmark table (74.2% → 86.7% on-time) and ML ETA evaluation table (8.84 min → 2.62 min MAE).

---

## 4. Common FYP Viva Questions & Concise Answers

- **Q1: "Is your system using real Machine Learning or just if-else rules?"**
  - **Answer:** Both, with clear separation. Hard eligibility, state transitions, and safety guardrails are deterministic rules in Express/PostgreSQL. Delivery ETA prediction uses a trained `HistGradientBoostingRegressor` (`eta-gbr-v1`) served via Python FastAPI, evaluated on a chronological held-out test split against 3 baselines (MAE reduced from 8.84 min to 2.62 min).
- **Q2: "Why did you use synthetic data for ML training?"**
  - **Answer:** Production fleet GPS and delivery logs were unavailable for this academic project. To avoid fabricating real-world claims, we built a seeded, reproducible operational simulator (`SEED=42`), strictly enforced prediction-time-only features (no target leakage), and documented the synthetic provenance explicitly.
- **Q3: "What happens if the Python ML service goes down during operations?"**
  - **Answer:** Express enforces a 1,500 ms timeout (`AbortSignal.timeout`) and Zod schema validation on the ML response. If the ML service is unreachable, times out, or returns invalid output, the backend logs a warning and seamlessly falls back to `rule-based-deadline-v1` without interrupting dispatch operations.
- **Q4: "How do you prevent two dispatchers from assigning the same order simultaneously?"**
  - **Answer:** Assignment approval runs inside a PostgreSQL transaction using optimistic `version` checks (returning HTTP `409 Conflict` on stale writes) plus a PostgreSQL partial unique index enforcing at most one active assignment per order.
- **Q5: "How do you protect driver and customer privacy?"**
  - **Answer:** Sessions use Argon2id passwords, SHA-256 hashed opaque HttpOnly cookies, and CSRF tokens. Public tracking uses opaque hashed expiring tokens and sanitized DTOs that strip raw GPS coordinates, phone numbers, and internal scores.
