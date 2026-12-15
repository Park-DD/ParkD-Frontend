import assert from 'node:assert/strict';
import test from 'node:test';
import { carColors, carPaint } from '../src/lib/carColors.js';

test('every map color resolves to a unique paint with readable marker text', () => {
  const paints = new Set();
  for (const [name, hex] of Object.entries(carColors)) {
    const { paint, ink } = carPaint(name.toLowerCase());
    assert.equal(paint, hex);
    paints.add(paint);
    const [r, g, b] = paint.match(/[a-f0-9]{2}/gi).map(pair => {
      const value = parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const light = 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
    assert.ok((ink === '#ffffff' ? 1.05 / light : light / 0.05) >= 4.5, name);
  }
  assert.equal(paints.size, Object.keys(carColors).length);
  assert.deepEqual(carPaint('grey'), carPaint('Gray'));
  assert.deepEqual(carPaint(null), carPaint('Blue'));
});
