# Phase 23 — Bulk delivery import and operational reporting

## Bulk import

Authorized admin and dispatcher users can preview and confirm bounded CSV imports through `/api/v1/order-imports`. Required columns are `reference_code`, `customer_name`, `pickup_label`, `dropoff_label`, and `estimated_delivery_minutes`; optional columns include `external_reference`, `priority`, and `promised_delivery_at`.

The server validates headers and every row before creating orders. A preview creates an import job with a SHA-256 file fingerprint. Confirmation must submit the same fingerprint and explicitly choose `skip` or `abort` for duplicates. Valid rows are inserted in one transaction, linked to the import job, and audited. Import history exposes counts without exposing database internals.

Requests are limited to 5 MB and 10,000 rows. The current bounded request design prevents unbounded memory use; a production-scale implementation should move larger files to a streaming object-storage worker.

## Reports and export

Authorized admin and dispatcher users can view daily/weekly/custom-window aggregate metrics and driver performance. The report includes total, completed, failed, average delivery duration, on-time percentage, exception count, and assignment-linked driver metrics.

CSV export is limited to 10,000 rows and prefixes values beginning with `=`, `+`, `-`, or `@` to prevent spreadsheet formula injection. Customer fields are included only in this authorized operational export; no public export endpoint exists.

PDF export was intentionally not added because no existing PDF tool was present and a new dependency was not necessary for the approved scope.
