import assert from 'node:assert/strict';
import test from 'node:test';
import { isDue } from '../../lib/routes/data.js';

const interval = { active: 60 * 1000, inactive: 30 * 60 * 1000 };
const now = Date.UTC(2026, 11, 19, 12);
const twoHoursAgo = now - 2 * 60 * 60 * 1000;

test('a source that just failed is not refetched before its interval', () => {
  // last success long ago, failed attempt 10 s ago: without lastAttempt this refetched every 10 s
  const lastAttempt = now - 10 * 1000;
  assert.equal(isDue({ now, lastSuccess: twoHoursAgo, lastAttempt, interval, requested: false }), false);
  assert.equal(isDue({ now, lastSuccess: twoHoursAgo, lastAttempt, interval, requested: true }), false);
});

test('a failed source is retried once its interval has passed', () => {
  assert.equal(isDue({ now, lastSuccess: 0, lastAttempt: now - 61 * 1000, interval, requested: true }), true);
  assert.equal(isDue({ now, lastSuccess: 0, lastAttempt: now - 61 * 1000, interval, requested: false }), false);
  assert.equal(isDue({ now, lastSuccess: 0, lastAttempt: now - 31 * 60 * 1000, interval, requested: false }), true);
});

test('a source never attempted is due', () => {
  assert.equal(isDue({ now, lastSuccess: 0, lastAttempt: undefined, interval, requested: false }), true);
});
