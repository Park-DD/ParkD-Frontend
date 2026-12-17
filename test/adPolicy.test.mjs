import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdSchedule } from '../src/lib/adPolicy.mjs';

const eligible = { enabled:true, killSwitch:false, consent:'granted', entitlement:'free',
  placement:'profile', essentialTask:false };

test('missing eligibility, kill switch, entitlements and essential tasks fail closed without consuming quota', () => {
  const reserve = createAdSchedule();
  for (const key of Object.keys(eligible)) assert.equal(reserve({...eligible,[key]:undefined},0),false);
  for (const change of [{killSwitch:true},{enabled:false},{consent:'denied'},{entitlement:'paid'},
    {essentialTask:true}, ...['map','save','move','directions','reminder','admin'].map(placement=>({placement}))])
    assert.equal(reserve({...eligible,...change},0),false);
  assert.equal(reserve(eligible,0),true);
});

test('impressions share cooldown and rolling day cap across profile visits', () => {
  const reserve = createAdSchedule({ cooldown:100, cap:2 });
  assert.equal(reserve(eligible,0),true);
  for (const now of [-1,0,99]) assert.equal(reserve(eligible,now),false);
  assert.equal(reserve(eligible,100),true);
  assert.equal(reserve(eligible,86399999),false);
  assert.equal(reserve(eligible,86400000),true);
});
