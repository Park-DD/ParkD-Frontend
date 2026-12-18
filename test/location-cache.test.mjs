import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocationCache } from '../src/lib/locationCache.mjs';

function setup() {
  const map = new Map();
  let now = 0;
  const cache = createLocationCache({get:k=>map.get(k),set:(k,v)=>map.set(k,v),
    remove:k=>map.delete(k),cleanup:()=>{}},()=>now);
  return {map,cache,expire:()=>{now+=86400000;}};
}
test('location caches isolate accounts and expire after one day', async () => {
  const {map,cache,expire} = setup();
  await cache.activate('a');
  const data = '🚙'.repeat(503);
  await cache.write('cars','a',data);
  assert.equal(await cache.read('cars','a'),data);
  assert.equal(await cache.read('cars','b'),null);
  expire();
  assert.equal(await cache.read('cars','a'),null);
  await cache.write('viewport','a','location');
  await cache.activate('b');
  assert.equal(map.size,0);
});
test('logout clears both stores and prevents a delayed write from restoring data', async () => {
  const {map,cache} = setup();
  await cache.activate('a');
  await cache.write('cars','a','pin');
  await cache.write('viewport','a','area');
  await Promise.all([cache.activate(null),cache.write('cars','a','late')]);
  assert.equal(map.size,0);
});
test('incomplete or mismatched chunks never restore a pin', async () => {
  const {map,cache} = setup();
  await cache.activate('a');
  await cache.write('cars','a','pin');
  map.set('parkd.v2.cars.0',JSON.stringify({user:'b',at:0,data:'pin'}));
  assert.equal(await cache.read('cars','a'),null);
  map.delete('parkd.v2.cars.0');
  assert.equal(await cache.read('cars','a'),null);
});
