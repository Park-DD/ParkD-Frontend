export const neighborhoodZoom = 15;

export function getStartupMapViewport(savedViewport) {
  if (savedViewport) {
    return {
      center: savedViewport.center,
      zoom: Math.min(savedViewport.zoom, neighborhoodZoom),
    };
  }

  return { center: [-73.9855, 40.758], zoom: 9 };
}
