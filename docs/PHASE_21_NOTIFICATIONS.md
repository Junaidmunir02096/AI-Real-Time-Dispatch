# Phase 21 — Real-time notifications

## Delivered

DispatchIQ now has tenant-scoped persistent notifications for operational users and drivers. Each record has a typed event, safe human-readable title/message, optional order or incident reference, read timestamp, and a recipient-specific deduplication key.

Supported event types are assignment, assignment acceptance/rejection, delivery delay, driver offline, delivery completion, and incident escalation. The delivery-completion and incident-escalation domain paths now publish notifications after their database transaction commits. The remaining event producers use the same `createAndPublishNotification` service boundary as their assignment/offline/delay integrations are added.

## Authorization and delivery

REST notification routes require an authenticated admin, dispatcher, or driver session. Reads and read-state changes are filtered by the authenticated user ID; organization IDs and recipient IDs are never accepted from the browser. Preferences are also recipient-scoped and protected by CSRF for updates.

Socket.IO authenticates the existing session cookie during handshake and joins a server-derived `user:<userId>` room. `notification:created` is emitted only to that room after persistence. Reconnecting clients reload the authoritative notification list; duplicate database events are suppressed by `(recipientUserId, dedupeKey)`.

## Preferences and privacy

Preferences default to enabled and are stored only when changed. Disabled types are not persisted or broadcast. Notification previews contain operational summaries and references, not customer phone numbers, exact driver coordinates, credentials, or evidence.

Browser push notifications are intentionally not implemented: explicit browser permission and compatibility testing are required before adding that channel.

## Current limitation

The frontend composition root remains mock-backed by default. Mock mode displays a deterministic example notification; REST mode uses the protected API and Socket.IO client. Assignment-created, rejected, offline, and delay notifications should be connected at the corresponding authoritative domain transitions before claiming complete production event coverage.
