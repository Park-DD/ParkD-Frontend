export const carColors = {
  Blue: '#2563eb', Red: '#dc2626', Orange: '#fb923c', Yellow: '#facc15',
  Green: '#15803d', Teal: '#0f766e', Purple: '#7c3aed', Pink: '#db2777',
  Black: '#1e293b', Gray: '#64748b', Silver: '#cbd5e1', White: '#ffffff',
};

export function carColorName(value) {
  const key = value?.trim().toLowerCase().replace(/^grey$/, 'gray');
  return Object.keys(carColors).find(name => name.toLowerCase() === key) || 'Blue';
}

export function carPaint(value) {
  const name = carColorName(value);
  return {
    paint: carColors[name],
    ink: ['White', 'Silver', 'Yellow', 'Orange'].includes(name) ? '#0f172a' : '#ffffff',
  };
}
