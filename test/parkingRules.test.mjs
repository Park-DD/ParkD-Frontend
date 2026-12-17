import test from 'node:test';
import assert from 'node:assert/strict';
import { describeRule, markerColor } from '../src/lib/parkingRules.mjs';

test('shared map styles distinguish uncertain signs and show local overnight boundaries', () => {
  assert.match(describeRule({ type:'street_cleaning', weeksOfMonth:[1,3], days:[4],
    startMinutes:720, endMinutes:840, timezone:'America/Los_Angeles' }), /1st & 3rd Thu of the month 12:00–14:00/);
  assert.ok(markerColor.includes('unknown'));
  assert.match(describeRule(null), /unverified/);
  assert.equal(describeRule({ type:'street_cleaning', days:[6], startMinutes:1320, endMinutes:30,
    timezone:'America/New_York' }), 'street cleaning · Sat 22:00–00:30 next day · America/New_York');
});
