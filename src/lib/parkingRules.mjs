export const markerColor = [
  'match', ['get', 'type'],
  'no_parking', '#eab308',
  'no_standing', '#dc2626',
  'no_stopping', '#991b1b',
  'street_cleaning', '#0e7490',
  'scheduled', '#7c3aed',
  'unknown', '#64748b',
  '#2563eb',
];

const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const time = value => [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2,'0')).join(':');

export function describeRule(rule) {
  if (!rule) return 'Schedule unverified. Check the posted sign.';
  const { type, startMinutes, endMinutes, timezone } = rule;
  const weekdays = rule.days.map(d => days[d]).join(', ');
  const ordinals = ['','1st','2nd','3rd','4th','5th'];
  const when = rule.weeksOfMonth
    ? rule.weeksOfMonth.map(n => ordinals[n]).join(' & ') + ' ' + weekdays + ' of the month'
    : rule.days.length === 7 ? 'Daily' : weekdays;
  const hours = startMinutes === 0 && endMinutes === 1440 ? 'all day' :
    time(startMinutes) + '–' + time(endMinutes) + (endMinutes < startMinutes ? ' next day' : '');
  const arrow = { LEFT:'Left arrow', RIGHT:'Right arrow', DOUBLE:'Both arrows' }[rule.arrow];
  const limit = rule.limitMinutes && (rule.limitMinutes % 60 === 0
    ? (rule.limitMinutes / 60) + ' hr limit' : rule.limitMinutes + ' min limit');
  const label = type === 'metered_parking' ? 'Pay to park' : type.replaceAll('_', ' ');
  return [label, arrow, when + ' ' + hours, limit, timezone].filter(Boolean).join(' · ');
}
