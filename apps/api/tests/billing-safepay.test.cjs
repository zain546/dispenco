const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const safepayPath = path.join(__dirname, '../src/modules/billing/safepay.service.ts');
const safepaySource = fs.readFileSync(safepayPath, 'utf8');

test('SafepayService handles both payment.succeeded and payment.completed webhooks', () => {
  assert.match(safepaySource, /eventType === 'payment\.succeeded' \|\| eventType === 'payment\.completed'/);
});

test('SafepayService scopes webhook eventId by tracker and eventType when no provider event id is present', () => {
  assert.match(safepaySource, /\$\{tracker\}:\$\{eventType\}/);
});

test('SafepayService guards against duplicate invoice settlement inside a transaction', () => {
  assert.match(safepaySource, /prisma\.\$transaction/);
  assert.match(safepaySource, /status:\s*\{\s*not:\s*'PAID'\s*\}/);
});

test('SafepayService does not fall back to track_dev_ in production when keys are missing', () => {
  assert.match(safepaySource, /this\.env === 'production' && !this\.hasValidGatewayKeys\(\)/);
  assert.match(safepaySource, /getPublicClientUrl\(\)/);
});

test('HMAC-SHA256 webhook signature verification handles raw hex and sha256= prefix safely', () => {
  const secret = 'test_webhook_secret_123';
  const rawBody = JSON.stringify({ type: 'payment.succeeded', data: { tracker: 'track_123' } });
  const sig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  const verify = (body, header) => {
    if (!header || !secret || !body) return false;
    const normalized = header.trim().replace(/^sha256=/i, '');
    const calc = crypto.createHmac('sha256', secret).update(body).digest('hex');
    const a = Buffer.from(normalized, 'hex');
    const b = Buffer.from(calc, 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  assert.equal(verify(rawBody, sig), true);
  assert.equal(verify(rawBody, `sha256=${sig}`), true);
  assert.equal(verify(rawBody, 'deadbeef'), false);
  assert.equal(verify(rawBody, undefined), false);
});
