import test from 'node:test';
import assert from 'node:assert/strict';
import { erlangC, minimumTaps } from '../js/model/queue.js';
import { closeTo } from './helpers.mjs';
test('One tap reduces to M/M/1 Wq = rho / (mu − lambda)', () => {
  const q = erlangC(6, 10, 1);
  closeTo(assert, q.waitMinutes, 0.6 / (10 - 6) * 60);
  closeTo(assert, q.probabilityWait, 0.6);
});
test('Two taps and offered load one give P(wait) = 1/3', () => {
  const q = erlangC(10, 10, 2);
  closeTo(assert, q.probabilityWait, 1 / 3); closeTo(assert, q.waitMinutes, 2);
});
test('Capacity equality and overload are unstable', () => {
  for (const lambda of [20, 25]) { const q = erlangC(lambda, 10, 2); assert.equal(q.unstable, true); assert.equal(q.waitMinutes, Infinity); }
});
test('Minimum taps is the smallest number meeting the wait target', () => {
  const c = minimumTaps(95, 20, 2);
  assert.ok(erlangC(95, 20, c).waitMinutes <= 2);
  assert.ok(erlangC(95, 20, c - 1).waitMinutes > 2);
});
test('Zero arrivals have zero waiting and need one tap', () => {
  assert.equal(erlangC(0, 45, 1).waitMinutes, 0); assert.equal(minimumTaps(0, 45, 10), 1);
});
test('Large stable queue remains numerically finite', () => assert.ok(Number.isFinite(erlangC(9000, 10, 1000).waitMinutes)));
