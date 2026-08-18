# PayLock Adapter & Dictionary

> **The interoperability layer for deterministic digital delivery.**

PayLock Adapter & Dictionary is the integration boundary between an external platform's event model and the PayLock protocol. Its purpose is to normalize a provider's **resource-ready** event into a stable canonical signal, preserve the meaning of that signal across integrations, and keep PayLock focused on execution evidence rather than commerce operations.

It is designed for teams that need a defensible answer to a narrow operational question:

> **Did the authorized provider make the named digital resource available through the agreed execution path?**

The Adapter is not a payment processor, marketplace, merchant platform, or substitute for a provider's commercial policy. It does not collect, inspect, verify, infer, attest, govern, or control funds or payment data.

## The opportunity

Digital delivery systems are usually assembled from disconnected components: a commerce or service platform, a provider event, an entitlement or access mechanism, and an audit trail. The valuable problem is not merely receiving a webhook. It is preserving the meaning, origin, and one-time execution boundary of a provider signal as it becomes protocol evidence.

Adapter & Dictionary is the product surface intended to make that boundary reusable. It is a potential integration platform for teams that need provider-specific flexibility without weakening the deterministic invariants of PayLock Core.

| Layer | Responsibility | Commercial value |
| --- | --- | --- |
| **Provider platform** | Executes its own commercial and delivery policies. | Retains its existing stack and control model. |
| **Adapter** | Validates, deduplicates, binds, and translates an eligible provider event. | Turns a bespoke integration boundary into a governed connector pattern. |
| **Dictionary** | Defines versioned semantic mappings between provider events and canonical protocol signals. | Prevents meaning from drifting between platforms and integrations. |
| **PayLock Core** | Enforces its protocol invariants and records technical execution evidence. | Supplies a stable proof boundary without becoming a payment system. |

## Design target

The target design is intentionally narrow. A production-grade connector must establish each link in the following chain independently; a payment event is never treated as evidence that a digital resource is ready.

```mermaid
flowchart LR
    A[Signed provider\nresource-ready event] --> B[Adapter\norigin + event validation]
    B --> C[Dictionary\nsemantic mapping]
    C --> D[Private canonical\nprovider_ack]
    D --> E[One-time\nresource gate]
    E --> F[Authenticated\nuser_unlock]
    F --> G[One H1\ntechnical delivery evidence]

    P[Payment or funds event] -. not delivery proof .-> B
```

The Adapter must keep `H0` private, issue only opaque public identifiers or tickets where needed, and call Core privately. An `H1` is technical delivery evidence only; it is not payment, refund, financial, legal, or end-user-consumption evidence.

## Current repository status

This repository currently contains a **small Node.js/Express reference prototype**, not a production connector. Its purpose is to make the integration boundary concrete while the delivery-ready architecture and evidence path are being developed.

| Present in the prototype | Not yet established by this repository |
| --- | --- |
| A local session-creation flow and in-memory session map. | Signed provider-origin verification in the legacy Express reference route. |
| A narrow illustrative Vendure payment-settled route. | A resource-ready event mapping appropriate to PayLock's delivery-only boundary. |
| A server-initiated Core request shape. | Delivery-ID deduplication, durable state, or multi-instance safety. |
| A simple `provider_ack` call shape. | One-time resource access, authenticated `user_unlock`, and an externally evidenced single-H1 chain. |

**Do not deploy the current prototype.** In particular, it returns `H0` in a test response, uses process memory, and does not yet validate a provider signature or event meaning. Those limitations are visible in [`adapter.js`](./adapter.js) and are deliberately stated here so that the repository is useful to technical reviewers without making a readiness claim it cannot support.

## What a delivery-ready connector must prove

The future implementation is held to a higher standard than a successful callback or passing mock test. Each requirement below is a release gate, not marketing language.

| Release gate | Required evidence |
| --- | --- |
| **Provider authenticity** | Signature verification, event/action allowlist, delivery identifier, and provider-resource binding. |
| **Semantic integrity** | A versioned Dictionary mapping from a resource-ready event to the canonical `provider_ack` signal. |
| **Private protocol boundary** | No raw `H0` in client responses, webhooks, logs, or public interfaces. |
| **One-time access** | An opaque high-entropy ticket, atomic first-use claim, replay rejection, and concurrent-use evidence. |
| **Single effective path** | Duplicate-event, retry, race, and Core-error tests showing that only the winning path can unlock a resource. |
| **External evidence** | A redacted signed provider record connected to the Adapter, the gate, and the Core result. |

## Isolated connector foundation

The repository now also contains a **test-backed, isolated GitHub Release resource-ready connector foundation** in [`connectors/`](./connectors/). It validates the signed GitHub request, permits only `release.published`, claims a delivery identifier before private Core interaction, and issues an opaque one-time ticket only after its private Core client accepts the canonical provider acknowledgement.

It is deliberately separate from the legacy Express prototype and uses in-memory test scaffolding. It is **not** a deployed GitHub integration, does not generate `H1`, and does not establish a full provider-event → authenticated user-unlock evidence chain. Read [`connectors/README.md`](./connectors/README.md) before evaluating its scope.

## Product roadmap

The roadmap is structured to produce evidence, not merely features.

| Stage | Focus | Output | Public claim allowed |
| --- | --- | --- |
| **0 — Reference boundary** | Preserve and document the current prototype. | Clear code-level starting point and explicit limitations. | *Reference prototype.* |
| **1 — Hardened isolated connector** | Replace payment semantics with a signed resource-ready event; keep `H0` private. | GitHub Release connector foundation, acceptance tests, opaque ticket design. | *Delivery-ready design under test.* |
| **2 — Controlled external exercise** | Connect one authorized provider sandbox event to the one-time gate and Core. | Redacted primary evidence and replay/race results. | *Specific integration evidence, limited to its tested scope.* |
| **3 — Connector system** | Version Dictionary mappings and repeat the evidence standard for additional providers. | Governed connector catalogue and compatibility discipline. | *Validated connector coverage, per provider.* |

No stage permits a claim that PayLock proves client-side consumption after bytes leave a server. That requires an additional verifiable client-side protocol.

## Why this can become a strong commercial asset

The strategic value is not another generic webhook library. It is the combination of a **semantic contract**, a **private evidence boundary**, and a **repeatable connector acceptance standard**. That combination can support focused design partnerships with platforms that distribute high-value digital services and want provider-specific integration flexibility without turning the proof layer into a payment product.

The right early commercial motion is therefore a narrow, paid or research-backed design-partner engagement around one named resource-ready lifecycle. It should produce one connector, one proof boundary, and one evidence pack—not a broad promise of universal platform support.

## Repository map

| File | Role |
| --- | --- |
| [`adapter.js`](./adapter.js) | The current Express reference prototype. |
| [`connectors/`](./connectors/) | Isolated, test-backed connector foundations and their explicit limits. |
| [`package.json`](./package.json) | Prototype runtime dependencies and scripts. |
| [`README.md`](./README.md) | This public-facing scope, roadmap, and evidence standard. |

## Development and disclosure principles

This repository should remain transparent about its state. Contributions or future branches must not:

- represent payment settlement or order capture as digital-resource delivery evidence;
- expose `H0`, provider secrets, Core credentials, or unredacted delivery payloads;
- describe a mock test, manual POST, or screenshot as an authenticated live-provider integration;
- claim that an `H1` is financial, refund, payment, legal, or client-consumption evidence.

The immediate next technical milestone is a single **authorized, signed resource-ready provider event** routed through an isolated Adapter branch with an opaque one-time access gate and a bounded evidence record.

---

**Positioning note:** This README describes a development roadmap and evidence standard. It is not an investment solicitation, a production-readiness certification, or a claim of current platform support.
