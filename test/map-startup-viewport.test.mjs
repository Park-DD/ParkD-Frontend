import assert from 'node:assert/strict';
import test from 'node:test';
import { getStartupMapViewport, neighborhoodZoom } from '../src/lib/mapStartupViewport.js';

test('keeps the saved map area and opens at neighborhood zoom after a close-up', () => {
  const savedViewport = { center: [-73.98, 40.75], zoom: 19 };

  assert.deepEqual(getStartupMapViewport(savedViewport), {
    center: savedViewport.center,
    zoom: neighborhoodZoom,
  });
  assert.equal(savedViewport.zoom, 19);
});

test('keeps a wider saved view and provides a city view when there is no saved position', () => {
  const savedViewport = { center: [-73.98, 40.75], zoom: 12 };

  assert.deepEqual(getStartupMapViewport(savedViewport), savedViewport);
  assert.deepEqual(getStartupMapViewport(null), { center: [-73.9855, 40.758], zoom: 9 });
});
