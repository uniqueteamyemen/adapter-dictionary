const crypto = require('node:crypto');

class ConnectorError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ConnectorError';
    this.code = code;
  }
}

function getHeader(headers, name) {
  const key = Object.keys(headers || {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

function verifyGitHubSignature({ rawBody, signature, webhookSecret }) {
  if (!Buffer.isBuffer(rawBody) || !signature || !webhookSecret) return false;
  const expected = `sha256=${crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex')}`;
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(signature);

  return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

function normalizePublishedRelease({ headers, payload }) {
  const eventName = getHeader(headers, 'x-github-event');
  const deliveryId = getHeader(headers, 'x-github-delivery');

  if (eventName !== 'release' || payload?.action !== 'published') {
    return { eligible: false, reason: 'event_not_resource_ready' };
  }

  const releaseId = payload?.release?.id;
  const releaseUrl = payload?.release?.html_url;
  const tagName = payload?.release?.tag_name;
  const repository = payload?.repository?.full_name;

  if (!deliveryId || !releaseId || !releaseUrl || !tagName || !repository) {
    throw new ConnectorError('payload_invalid', 'Published release is missing a required resource identity field.');
  }

  return {
    eligible: true,
    deliveryId,
    canonicalProviderAck: {
      provider: 'github',
      providerEvent: 'release.published',
      resource: {
        providerResourceId: String(releaseId),
        repository,
        releaseUrl,
        tagName,
      },
    },
  };
}

function createGitHubReleaseResourceReadyConnector({
  webhookSecret,
  coreClient,
  deliveryStore = new Map(),
  ticketStore = new Map(),
  now = () => Date.now(),
  ticketTtlMs = 10 * 60 * 1000,
  createTicket = () => crypto.randomBytes(32).toString('base64url'),
}) {
  if (!webhookSecret) throw new Error('webhookSecret is required.');
  if (!coreClient || typeof coreClient.recordProviderAck !== 'function') {
    throw new Error('coreClient.recordProviderAck is required.');
  }

  async function receive({ headers, rawBody, payload }) {
    const signature = getHeader(headers, 'x-hub-signature-256');
    if (!verifyGitHubSignature({ rawBody, signature, webhookSecret })) {
      throw new ConnectorError('signature_invalid', 'GitHub webhook signature did not validate.');
    }

    const normalized = normalizePublishedRelease({ headers, payload });
    if (!normalized.eligible) return { status: 'ignored', reason: normalized.reason };

    const existing = deliveryStore.get(normalized.deliveryId);
    if (existing) {
      return { status: existing.status === 'processing' ? 'duplicate_in_progress' : 'duplicate' };
    }

    // Claim the delivery before waiting on Core so a concurrent redelivery cannot create a second ticket.
    deliveryStore.set(normalized.deliveryId, { status: 'processing' });

    try {
      await coreClient.recordProviderAck({
        deliveryId: normalized.deliveryId,
        ...normalized.canonicalProviderAck,
      });

      const ticket = createTicket();
      const expiresAt = now() + ticketTtlMs;
      ticketStore.set(ticket, {
        status: 'issued',
        expiresAt,
        resource: normalized.canonicalProviderAck.resource,
      });
      deliveryStore.set(normalized.deliveryId, { status: 'accepted' });

      return {
        status: 'accepted',
        ticket,
        expiresAt,
        resource: {
          repository: normalized.canonicalProviderAck.resource.repository,
          tagName: normalized.canonicalProviderAck.resource.tagName,
        },
      };
    } catch (error) {
      deliveryStore.delete(normalized.deliveryId);
      throw error;
    }
  }

  function consumeTicket(ticket) {
    const record = ticketStore.get(ticket);
    if (!record || record.expiresAt <= now()) {
      if (record) ticketStore.delete(ticket);
      return { status: 'unavailable' };
    }
    if (record.status !== 'issued') return { status: 'unavailable' };

    record.status = 'consumed';
    return { status: 'granted', resource: record.resource };
  }

  return { receive, consumeTicket };
}

module.exports = {
  ConnectorError,
  createGitHubReleaseResourceReadyConnector,
  normalizePublishedRelease,
  verifyGitHubSignature,
};
