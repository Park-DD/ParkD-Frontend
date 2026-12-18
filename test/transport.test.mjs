import test from 'node:test';
import assert from 'node:assert/strict';
import { apiEndpoint } from '../src/lib/apiOrigin.mjs';

test('release URLs reject HTTP even with the development flag', () => {
  for (const url of ['http://localhost','https://user:secret@example.test','file:///x','https://example.test/?key=x'])
    assert.throws(() => apiEndpoint(url,false,true));
  assert.throws(() => apiEndpoint('http://localhost',true));
  assert.equal(apiEndpoint('http://localhost/',true,true),'http://localhost');
  assert.equal(apiEndpoint('https://api.example.test/'),'https://api.example.test');
});
