import { locationCache } from './parkedCarsStorage';

// Reject invalid stored data instead of restoring the map to an unpredictable camera position.
function parseMapViewport(value) {
  const viewport = JSON.parse(value);
  const center = viewport?.center;
  const zoom = viewport?.zoom;
  if (
    !Array.isArray(center) ||
    center.length !== 2 ||
    !Number.isFinite(center[0]) ||
    center[0] < -180 ||
    center[0] > 180 ||
    !Number.isFinite(center[1]) ||
    center[1] < -90 ||
    center[1] > 90 ||
    !Number.isFinite(zoom) ||
    zoom < 0 ||
    zoom > 22
  ) {
    throw new Error('Saved map position is invalid.');
  }
  return { center, zoom };
}

export async function loadMapViewport(userId) {
  const value = await locationCache.read('viewport',userId);
  return value ? parseMapViewport(value) : null;
}

export async function saveMapViewport(viewport,userId) {
  await locationCache.write('viewport',userId,JSON.stringify(viewport));
}
