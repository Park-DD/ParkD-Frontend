const minute = 60000;
const day = 1440 * minute;

// Test defaults only. History contains timestamps, never user or parking data.
export function createAdSchedule({ cooldown = 30 * minute, cap = 3 } = {}) {
  let shown = [];
  return function reserve(context, now = Date.now()) {
    if (context.enabled !== true || context.killSwitch !== false ||
        context.consent !== 'granted' || context.entitlement !== 'free' ||
        context.placement !== 'profile' || context.essentialTask !== false ||
        !Number.isFinite(now) || !Number.isSafeInteger(cap) || cap < 1 ||
        !Number.isFinite(cooldown) || cooldown < 0) return false;
    shown = shown.filter(time => now - time < day);
    if (shown.length >= cap || (shown.length && now - shown.at(-1) < cooldown)) return false;
    shown.push(now);
    return true;
  };
}
