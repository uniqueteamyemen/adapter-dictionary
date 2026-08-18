# Experimental Connector: GitHub Release Resource-Ready

This directory contains an **isolated, test-backed technical foundation** for one narrow provider event: a signed GitHub `release.published` delivery. For this connector only, a published release is interpreted as a provider-originated *resource-ready* event for the named release URL and tag. It does not make any claim about payments, refunds, client-side consumption, or other GitHub event types.

## What the connector does

1. Verifies GitHub's `X-Hub-Signature-256` against the exact raw request body.
2. Accepts only `release` events with the `published` action and required release identity fields.
3. Claims `X-GitHub-Delivery` before calling its private Core client, preventing duplicate and concurrent delivery processing from producing a second access ticket.
4. Sends **canonical provider metadata only** to `coreClient.recordProviderAck`; it never accepts, stores, logs, or returns `H0`.
5. Issues an opaque, high-entropy ticket only after the private Core client accepts the canonical provider acknowledgement.
6. Provides a synchronous one-time ticket consumption gate with expiry handling.

## What it does not yet prove

This module is **not a deployed integration** and does not generate `H1`. A real controlled exercise must still connect the private Core client, an authenticated user-unlock mechanism, durable storage, and a real GitHub delivery to complete the provider-event → Adapter → Core → one-time access → user-unlock evidence chain.

The in-memory stores are intentional test scaffolding. They do not provide multi-instance durability or distributed atomicity. No claim of production readiness is permitted from this module alone.

## Local verification

```bash
npm test
```

The tests cover signature rejection, event filtering, redelivery, concurrent delivery handling, Core failure behavior, opaque ticket issuance, one-time consumption, and ticket expiry.
