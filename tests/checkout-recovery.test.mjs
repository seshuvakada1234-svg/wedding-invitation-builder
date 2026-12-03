import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCheckoutRecovery, selectEditorSnapshot } from '../src/lib/checkoutRecovery.ts';
import { calculateFreeViews, getPublishPrice } from '../src/lib/pricing.ts';

const amount = 9900;
const order = { status: 'created', amount, currency: 'INR' };
const payment = (status, extra) => ({ id: 'example', status, amount, currency: 'INR', ...extra });

test('a cancelled or failed attempt can reopen only the existing order', () => {
  assert.deepEqual(classifyCheckoutRecovery(order, [], amount), { state: 'reopen' });
  assert.deepEqual(classifyCheckoutRecovery({ ...order, status: 'attempted' }, [payment('failed')], amount), { state: 'reopen' });
});
test('recover a gateway-confirmed capture without starting a new payment', () => {
  assert.deepEqual(classifyCheckoutRecovery({ ...order, status: 'paid' }, [payment('failed'), payment('captured')], amount), { state: 'captured', paymentId: 'example' });
});
test('uncertain authorizations, refunds, mismatches and non-open orders never reopen', () => {
  for (const item of [payment('authorized'), payment('refunded'), payment('captured', { amount: 100 }), payment('captured', { currency: 'USD' })]) {
    assert.deepEqual(classifyCheckoutRecovery(order, [item], amount), { state: 'pending' });
  }
  assert.deepEqual(classifyCheckoutRecovery({ ...order, status: 'paid' }, [], amount), { state: 'pending' });
  assert.deepEqual(classifyCheckoutRecovery({ ...order, amount: 1 }, [], amount), { state: 'pending' });
});
test('the editor restores saved pending edits and preserves clean and legacy fallback behavior', () => {
  assert.equal(selectEditorSnapshot('draft', 'live', 'default', true), 'draft');
  assert.equal(selectEditorSnapshot('draft', 'live', 'default', false), 'live');
  assert.equal(selectEditorSnapshot('draft', undefined, 'default', false), 'draft');
  assert.equal(selectEditorSnapshot(undefined, 'live', 'default', true), 'live');
  assert.equal(selectEditorSnapshot(undefined, undefined, 'default', false), 'default');
});
test('shared pricing honors valid configured prices and registered defaults', () => {
  assert.equal(getPublishPrice('royal-emerald'), 1499);
  assert.equal(getPublishPrice('royal-heritage', ''), 1499);
  assert.equal(getPublishPrice('royal-rajasthani', -1), 1499);
  assert.equal(getPublishPrice('royal-emerald', '1299.50'), 1299.5);
  assert.equal(getPublishPrice('housewarming-south'), 799);
  assert.equal(getPublishPrice('south-india'), 999);
  assert.equal(getPublishPrice('minimal'), 499);
  assert.equal(getPublishPrice('__proto__'), 999);
  assert.equal(calculateFreeViews(getPublishPrice('royal-emerald')), 1500);
});
