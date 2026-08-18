const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const {
  ConnectorError,
  createGitHubReleaseResourceReadyConnector,
} = require('./githubReleaseResourceReady');

const secret = 'test-webhook-secret';

function payload(overrides = {}) {
  return {
    action: 'published',
    repository: { full_name: 'uniqueteamyemen/resource-demo' },
    release: {
      id: 42,
      html_url: 'https://github.com/uniqueteamyemen/resource-demo/releases/tag/v1.0.0',
      tag_name: 'v1.0.0',
    },
    ...overrides,
  };
}

function request({ body = payload(), event = 'release', deliveryId = 'delivery-1', signatureSecret = secret } = {}) {
  const rawBody = Buffer.from(JSON.stringify(body));
  const signature = `sha256=${crypto.createHmac('sha256', signatureSecret).update(rawBody).digest('hex')}`;
  return {
    headers: {
      'x-github-event': event,
      'x-github-delivery': deliveryId,
      'x-hub-signature-256': signature,
    },
    rawBody,
    payload: body,
  };
}

test('accepts a signed published release and sends only canonical data to Core', async () => {
  const calls = [];
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async (input) => calls.push(input) },
    createTicket: () => 'opaque-ticket',
  });

  const result = await connector.receive(request());

  assert.equal(result.status, 'accepted');
  assert.equal(result.ticket, 'opaque-ticket');
  assert.deepEqual(result.resource, { repository: 'uniqueteamyemen/resource-demo', tagName: 'v1.0.0' });
  assert.equal(JSON.stringify(result).includes('h0'), false);
  assert.deepEqual(calls, [{
    deliveryId: 'delivery-1',
    provider: 'github',
    providerEvent: 'release.published',
    resource: {
      providerResourceId: '42',
      repository: 'uniqueteamyemen/resource-demo',
      releaseUrl: 'https://github.com/uniqueteamyemen/resource-demo/releases/tag/v1.0.0',
      tagName: 'v1.0.0',
    },
  }]);
});

test('rejects a tampered webhook before it reaches Core', async () => {
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async () => assert.fail('Core must not be called') },
  });

  await assert.rejects(
    connector.receive(request({ signatureSecret: 'wrong-secret' })),
    (error) => error instanceof ConnectorError && error.code === 'signature_invalid',
  );
});

test('ignores signed events that are not published releases', async () => {
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async () => assert.fail('Core must not be called') },
  });

  const result = await connector.receive(request({ event: 'push' }));
  assert.deepEqual(result, { status: 'ignored', reason: 'event_not_resource_ready' });
});

test('accepts a delivery once and rejects a later redelivery without issuing another ticket', async () => {
  let calls = 0;
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async () => { calls += 1; } },
    createTicket: () => 'single-ticket',
  });
  const first = await connector.receive(request());
  const duplicate = await connector.receive(request());

  assert.equal(first.status, 'accepted');
  assert.deepEqual(duplicate, { status: 'duplicate' });
  assert.equal(calls, 1);
});

test('marks a concurrent redelivery as in-progress before Core resolves', async () => {
  let finishCore;
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: () => new Promise((resolve) => { finishCore = resolve; }) },
  });
  const first = connector.receive(request());
  const second = await connector.receive(request());

  assert.deepEqual(second, { status: 'duplicate_in_progress' });
  finishCore();
  assert.equal((await first).status, 'accepted');
});

test('issues a ticket only after Core accepts the provider acknowledgement and allows one use', async () => {
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async () => undefined },
    createTicket: () => 'one-time-ticket',
  });
  const accepted = await connector.receive(request());

  assert.equal(connector.consumeTicket(accepted.ticket).status, 'granted');
  assert.equal(connector.consumeTicket(accepted.ticket).status, 'unavailable');
});

test('does not reserve a delivery or issue a ticket when Core rejects it', async () => {
  let attempts = 0;
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: {
      recordProviderAck: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('Core unavailable');
      },
    },
  });

  await assert.rejects(connector.receive(request()), /Core unavailable/);
  assert.equal((await connector.receive(request())).status, 'accepted');
  assert.equal(attempts, 2);
});

test('does not grant an expired ticket', async () => {
  let time = 1_000;
  const connector = createGitHubReleaseResourceReadyConnector({
    webhookSecret: secret,
    coreClient: { recordProviderAck: async () => undefined },
    now: () => time,
    ticketTtlMs: 10,
    createTicket: () => 'short-lived-ticket',
  });
  const accepted = await connector.receive(request());
  time = 1_010;

  assert.equal(connector.consumeTicket(accepted.ticket).status, 'unavailable');
});
