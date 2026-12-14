import assert from 'node:assert/strict';
import test from 'node:test';
import { parkedCarCacheKey, readParkedCars, serializeParkedCars } from '../src/lib/parkedCarSnapshot.js';

const parkedCar = {
  id: 'car-id',
  name: 'Civic',
  color: 'Teal',
  parking: {
    id: 'spot-id',
    parkedAt: '2026-12-14T01:00:00.000Z',
    location: { latitude: 40.75, longitude: -73.93 },
    note: 'Level 3, blue section',
    sign: { street: 'Test Street', signs: [{ description: 'Full rule' }] },
  },
};

test('caches a car’s pin, time, note and street with a separate key per account', () => {
  const [restored] = readParkedCars(serializeParkedCars([parkedCar]));
  assert.equal(restored.parking.note, parkedCar.parking.note);
  assert.deepEqual(restored.parking.location, parkedCar.parking.location);
  assert.deepEqual(restored.parking.sign, { street: 'Test Street' });
  assert.equal(restored.color, parkedCar.color);
  assert.notEqual(parkedCarCacheKey('account-one'), parkedCarCacheKey('account-two'));
  assert.deepEqual(readParkedCars(serializeParkedCars([])), []);
});

test('rejects malformed snapshots and invalid map coordinates', () => {
  assert.throws(() => readParkedCars('broken'));
  assert.throws(() => readParkedCars('{"cars":[]}'));
  const invalid = { ...parkedCar, parking: { ...parkedCar.parking, location: { latitude: 91, longitude: 0 } } };
  assert.throws(() => readParkedCars(serializeParkedCars([invalid])), /invalid/);
});

test('legacy colors have a safe default and light cars use dark labels', async () => {
  const { carPaint, carColorName } = await import('../src/lib/carColors.js');
  assert.equal(carColorName(' GREY '), 'Gray');
  assert.equal(carColorName('unknown'), 'Blue');
  assert.equal(carColorName(undefined), 'Blue');
  assert.notEqual(carPaint('White').ink, carPaint('Black').ink);
});
