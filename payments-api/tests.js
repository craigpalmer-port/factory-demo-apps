// Run with: node tests.js
const assert = require('assert');
const { Gateway } = require('./gateway');
const { checkout } = require('./checkout');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('charges once when the provider answers on time', async () => {
  const gateway = new Gateway();
  await checkout(gateway, { id: 'order-1', amountCents: 4200 });
  assert.strictEqual(gateway.charges.length, 1);
});

test('rejects an order with no amount', async () => {
  const gateway = new Gateway();
  await assert.rejects(checkout(gateway, { id: 'order-2' }));
});

test('does not double charge when the provider times out and the call is retried', async () => {
  const gateway = new Gateway({ slowFirstResponses: 2 });
  await checkout(gateway, { id: 'order-3', amountCents: 9900 });
  assert.strictEqual(gateway.charges.length, 1, 'the customer was charged ' + gateway.charges.length + ' times');
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log('PASS ' + name);
    } catch (error) {
      failed += 1;
      console.log('FAIL ' + name + ' - ' + error.message);
    }
  }
  console.log(failed ? failed + ' failing' : 'all passing');
  process.exit(failed ? 1 : 0);
})();
