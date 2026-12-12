import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateDistrict } from '../js/model/district.js';
import { freshState, encodeHash, decodeHash, validateState } from '../js/model/state.js';
test('Seeded generator produces identical grid hashes', () => {
  const hash = seed => createHash('sha256').update(JSON.stringify(generateDistrict(seed))).digest('hex');
  assert.equal(hash(202612), hash(202612)); assert.notEqual(hash(202612), hash(202613));
});
test('Synthetic river has exactly two two-cell bridges', () => {
  const bridges = generateDistrict().cells.filter(c => c.type === 'bridge');
  assert.equal(bridges.length, 4); assert.equal(new Set(bridges.map(c => c.y)).size, 2);
});
test('URL hash round-trips parameters, points and closures', () => {
  const state = freshState(); state.blocked = [0, 2]; state.params.slow = true; state.params.household = 2.7;
  assert.deepEqual(decodeHash(encodeHash(state)), state);
});
test('Validation rejects hostile IDs, invalid parameters and points on closures', () => {
  const a = freshState(); a.points[0].id = '<img>'; assert.throws(() => validateState(a));
  const b = freshState(); b.params.load = 0; assert.throws(() => validateState(b));
  const c = freshState(); c.blocked = [c.points[0].cell]; assert.throws(() => validateState(c));
});
test('Malformed and unsupported share links are rejected', () => {
  assert.throws(() => decodeHash('#wr=not-valid')); assert.throws(() => decodeHash('#hello'));
});
