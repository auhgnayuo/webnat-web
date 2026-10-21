import { it } from 'node:test';
import assert from 'node:assert/strict';
import type { Param } from '../src';
import type { Webnat } from '../src/webnat/webnat';

// This function is type-checked, not run: negative inputs must fail at compile time.
function typeWitness(api: Webnat) {
  const value: Param = { list: [1, null, 'x'] as const, null: null };
  api.raw(value);
  api.onMethod('no-result', async () => {});
  // @ts-expect-error nested undefined is not JSON data
  api.raw({ x: undefined });
  // @ts-expect-error an undefined array position is not JSON data
  api.raw([undefined]);
  // @ts-expect-error Date is not a plain JSON record
  api.raw(new Date());
  // @ts-expect-error Map is not a JSON object
  api.raw(new Map());
  // @ts-expect-error top-level business data uses null, not undefined
  const absent: Param = undefined;
  return { value, absent };
}

it('public Param supports nullable readonly JSON data', () => {
  const value: Param = { list: [1, null, 'x'] as const };
  assert.deepEqual(value, { list: [1, null, 'x'] });
  assert.equal(typeof typeWitness, 'function');
});
