export const carColors = {
  Blue: '#2563eb', Red: '#dc2626', Orange: '#fb923c', Yellow: '#facc15',
  Green: '#15803d', Teal: '#0f766e', Purple: '#7c3aed', Pink: '#db2777',
  Navy: '#172554', Sky: '#38bdf8', Cyan: '#06b6d4', Mint: '#6ee7b7',
  Forest: '#14532d', Olive: '#65752b', Lime: '#a3e635', Gold: '#ca8a04',
  Brown: '#78350f', Sand: '#d6b898', Coral: '#fb7185', Burgundy: '#881337',
  Violet: '#5b21b6', Lavender: '#c4b5fd', Slate: '#334155', Charcoal: '#27272a',
  Black: '#1e293b', Gray: '#64748b', Silver: '#cbd5e1', White: '#ffffff',
};

export function carColorName(value) {
  const key = value?.trim().toLowerCase().replace(/^grey$/, 'gray');
  return Object.keys(carColors).find(name => name.toLowerCase() === key) || 'Blue';
}

export function carPaint(value) {
  const name = carColorName(value);
  const paint = carColors[name];
  const [r, g, b] = paint.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return {
    paint,
    ink: luminance > 0.179 ? '#000000' : '#ffffff',
  };
}
