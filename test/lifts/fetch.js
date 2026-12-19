import assert from 'node:assert/strict';
import test from 'node:test';
import fetchLifts from '../../lib/lifts/index.js';

test('lift fetch reports a failed request as an error instead of an empty status', (_t, done) => {
  // Nothing listens on port 1, so the request fails right away with ECONNREFUSED.
  const resort = { id: 'lesarcs', dataUrl: { host: 'http://127.0.0.1:1', pathname: '/' } };
  fetchLifts(resort, (err, data) => {
    assert.ok(err, 'expected an error');
    assert.equal(data, undefined);
    done();
  });
});
