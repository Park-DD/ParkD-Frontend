import mapboxgl from 'mapbox-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import useCurrentLocation from '../hooks/useCurrentLocation';
import 'mapbox-gl/dist/mapbox-gl.css';
import './LocationMap.web.css';

const accessToken = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '');
const parkingSignTileUrl = apiBaseUrl ? `${apiBaseUrl}/api/parking-signs/tiles/{z}/{x}/{y}.pbf` : null;
const mapStyle = 'mapbox://styles/mapbox/streets-v12';
const initialCenter = [-73.9855, 40.758];
const configurationError = !accessToken
  ? 'Set EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN to load the map.'
  : !accessToken.startsWith('pk.')
    ? 'Use a Mapbox public token beginning with pk.'
    : null;

export default function LocationMap({
  isParkingMode,
  parkingOrigin,
  parkingPanelHeight,
  parkedCars = [],
  focusedParkedCar,
  isPickingParkingLocation,
  pickedParkingLocation,
  onParkingLocationPick,
  initialViewport,
  onLocationChange,
  onMapViewportChange,
  onParkedCarSelect,
  onParkingSearchCenterChange,
  onParkingSignSelect,
  selectedParkingSignId,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  // Keep the camera's boot position stable while the live GPS location continues updating.
  const initialViewportRef = useRef(initialViewport);
  const locationMarkerRef = useRef(null);
  const parkedCarMarkersRef = useRef(new Map());
  const isFollowingLocation = useRef(!initialViewport);
  const hasInitialCameraPositioned = useRef(Boolean(initialViewport));
  const hasUserMovedMap = useRef(false);
  const wasParkingMode = useRef(false);
  const hasInitialParkingView = useRef(false);
  const { location } = useCurrentLocation();
  const [error, setError] = useState(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const panelOffset = isParkingMode || focusedParkedCar
    ? `${parkingPanelHeight > 0 ? `${parkingPanelHeight}px` : 'min(34dvh, 280px)'} + 20px`
    : '12px';

  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  const recenterOnLocation = useCallback(() => {
    const center = isParkingMode ? parkingOrigin || location : location;
    if (!center || !mapRef.current) {
      return;
    }

    isFollowingLocation.current = !isParkingMode;
    hasInitialCameraPositioned.current = true;
    mapRef.current.easeTo({
      center: [center.longitude, center.latitude],
      zoom: isParkingMode ? 18 : 15,
      duration: 500,
    });
  }, [isParkingMode, location, parkingOrigin]);

  const changeZoom = useCallback(amount => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    map.zoomTo(Math.max(0, Math.min(22, map.getZoom() + amount)), { duration: 250 });
  }, []);

  const handleParkingSearchMove = useCallback(() => {
    if (!mapRef.current) {
      return;
    }
    if (!isParkingMode) {
      return;
    }

    const center = mapRef.current.getCenter();
    onParkingSearchCenterChange?.({
      latitude: center.lat,
      longitude: center.lng,
      zoom: mapRef.current.getZoom(),
    });
  }, [isParkingMode, onParkingSearchCenterChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded || !isParkingMode) {
      return undefined;
    }

    map.on('moveend', handleParkingSearchMove);
    return () => map.off('moveend', handleParkingSearchMove);
  }, [handleParkingSearchMove, isMapLoaded, isParkingMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded) {
      return undefined;
    }

    const saveViewport = event => {
      if (event?.originalEvent) {
        hasUserMovedMap.current = true;
      }
      if (!hasInitialCameraPositioned.current && !hasUserMovedMap.current) {
        return;
      }
      // Do not save Mapbox's default camera before startup centering or a user gesture.
      const center = map.getCenter();
      onMapViewportChange?.({
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
      });
    };
    map.on('moveend', saveViewport);
    saveViewport();
    return () => map.off('moveend', saveViewport);
  }, [isMapLoaded, onMapViewportChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded) {
      return;
    }

    const carsWithParking = parkedCars.filter(car => car.parking?.location);
    const markers = parkedCarMarkersRef.current;
    const parkedCarIds = new Set(carsWithParking.map(car => car.id));
    for (const [carId, marker] of markers) {
      if (!parkedCarIds.has(carId)) {
        marker.remove();
        markers.delete(carId);
      }
    }

    for (const car of carsWithParking) {
      const coordinates = [car.parking.location.longitude, car.parking.location.latitude];
      let marker = markers.get(car.id);
      if (!marker) {
        const markerElement = document.createElement('button');
        markerElement.type = 'button';
        markerElement.setAttribute('aria-label', `${car.name || 'Car'} parked here`);
        markerElement.title = `${car.name || 'Car'} parked here`;
        markerElement.textContent = car.name?.slice(0, 1) || 'P';
        Object.assign(markerElement.style, {
          width: '30px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '50%',
          border: '3px solid white',
          backgroundColor: '#16a34a',
          boxShadow: '0 2px 8px #0005',
          color: 'white',
          fontFamily: 'system-ui, sans-serif',
          fontSize: '15px',
          fontWeight: '700',
          padding: 0,
          cursor: 'pointer',
        });
        marker = new mapboxgl.Marker({ element: markerElement, anchor: 'center' });
        markers.set(car.id, marker);
      }
      const element = marker.getElement();
      const isFocused = focusedParkedCar?.id === car.id;
      element.setAttribute('aria-pressed', String(isFocused));
      element.style.backgroundColor = isFocused ? '#1d4ed8' : '#16a34a';
      element.style.pointerEvents = isParkingMode ? 'none' : 'auto';
      element.disabled = isParkingMode;
      element.onclick = event => {
        event.stopPropagation();
        onParkedCarSelect?.(car.id);
      };
      marker.setLngLat(coordinates).addTo(map);
    }

    // Fit existing parked cars only on first launch, never over a restored or user-moved view.
    if (carsWithParking.length && !initialViewportRef.current && !hasUserMovedMap.current && !hasInitialParkingView.current) {
      hasInitialParkingView.current = true;
      hasInitialCameraPositioned.current = true;
      isFollowingLocation.current = false;
      const center = carsWithParking.reduce(
        (total, car) => [
          total[0] + car.parking.location.longitude,
          total[1] + car.parking.location.latitude,
        ],
        [0, 0],
      ).map(value => value / carsWithParking.length);
      map.easeTo({ center, zoom: carsWithParking.length === 1 ? 17 : 12, duration: 700 });
    }
  }, [focusedParkedCar?.id, isMapLoaded, isParkingMode, onParkedCarSelect, parkedCars]);

  const focusOnParkingLocation = useCallback(() => {
    const center = parkingOrigin || location;
    if (!center || !mapRef.current) {
      return;
    }

    isFollowingLocation.current = false;
    mapRef.current.easeTo({
      center: [center.longitude, center.latitude],
      zoom: 18,
      duration: 700,
    });
  }, [location, parkingOrigin]);

  useEffect(() => {
    const parkedCarMarkers = parkedCarMarkersRef.current;

    if (configurationError) {
      return;
    }

    if (!mapContainerRef.current) {
      return;
    }

    let map;
    let errorFrame;

    try {
      if (!mapboxgl.supported()) {
        throw new Error('WebGL is not supported in this browser.');
      }

      mapboxgl.accessToken = accessToken;
      map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: mapStyle,
        center: initialViewportRef.current?.center || initialCenter,
        zoom: initialViewportRef.current?.zoom ?? 9,
      });
      map.scrollZoom.enable();
      map.touchZoomRotate.enable();
      map.doubleClickZoom.enable();
      mapRef.current = map;
      const stopFollowing = event => {
        if (event.originalEvent) {
          hasUserMovedMap.current = true;
          isFollowingLocation.current = false;
        }
      };

      const stopFollowingForDrag = () => {
        hasUserMovedMap.current = true;
        isFollowingLocation.current = false;
      };
      map.on('dragstart', stopFollowingForDrag);
      map.on('zoomstart', stopFollowing);
      map.on('load', () => {
        if (parkingSignTileUrl) {
          map.addSource('parking-signs', {
            type: 'vector',
            tiles: [parkingSignTileUrl],
            minzoom: 16,
            maxzoom: 20,
            promoteId: 'signId',
          });
          map.addLayer({
            id: 'parking-sign-badges',
            type: 'circle',
            source: 'parking-signs',
            'source-layer': 'parking_signs',
            filter: ['==', ['get', 'markerType'], 'badge'],
            paint: {
              'circle-color': [
                'match', ['get', 'type'],
                'no_parking', '#eab308',
                'no_standing', '#dc2626',
                '#2563eb',
              ],
              'circle-radius': 8,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1,
            },
          });
          map.addLayer({
            id: 'parking-sign-counts',
            type: 'symbol',
            source: 'parking-signs',
            'source-layer': 'parking_signs',
            filter: ['==', ['get', 'markerType'], 'badge'],
            layout: {
              'text-field': ['to-string', ['get', 'panelCount']],
              'text-size': 8,
              'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: { 'text-color': '#ffffff' },
          });
          map.addLayer({
            id: 'parking-sign-sides',
            type: 'symbol',
            source: 'parking-signs',
            'source-layer': 'parking_signs',
            filter: ['==', ['get', 'markerType'], 'badge'],
            layout: {
              'text-field': ['case', ['==', ['get', 'sideOfStreet'], ''], '?', ['get', 'sideOfStreet']],
              'text-size': 8,
              'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
              'text-anchor': 'left',
              'text-offset': [1.25, 0],
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: {
              'text-color': '#111827',
              'text-halo-color': '#ffffff',
              'text-halo-width': 3,
            },
          });
        }
        map.addSource('picked-parking-location', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        map.addLayer({
          id: 'picked-parking-location-marker',
          type: 'circle',
          source: 'picked-parking-location',
          paint: {
            'circle-color': '#7c3aed',
            'circle-radius': 10,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 3,
          },
        });
        setIsMapLoaded(true);
      });
    } catch {
      errorFrame = requestAnimationFrame(() => {
        console.error('[ParkD map] Web Mapbox initialization failed. Check the public token and WebGL support.');
        setError('Mapbox could not initialize. Check the public access token and browser WebGL support.');
      });
    }

    return () => {
      if (errorFrame !== undefined) {
        cancelAnimationFrame(errorFrame);
      }
      locationMarkerRef.current?.remove();
      locationMarkerRef.current = null;
      for (const marker of parkedCarMarkers.values()) {
        marker.remove();
      }
      parkedCarMarkers.clear();
      mapRef.current = null;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource('picked-parking-location');
    if (!source) {
      return;
    }
    source.setData({
      type: 'FeatureCollection',
      features: pickedParkingLocation
        ? [{
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'Point',
              coordinates: [pickedParkingLocation.longitude, pickedParkingLocation.latitude],
            },
          }]
        : [],
    });
  }, [isMapLoaded, pickedParkingLocation]);

  useEffect(() => {
    if (!isMapLoaded || isParkingMode || !focusedParkedCar) {
      return;
    }
    const { latitude, longitude } = focusedParkedCar.location;
    hasInitialCameraPositioned.current = true;
    isFollowingLocation.current = false;
    mapRef.current?.easeTo({ center: [longitude, latitude], zoom: 18, duration: 450 });
  }, [focusedParkedCar, isMapLoaded, isParkingMode]);

  useEffect(() => {
    if (isMapLoaded && pickedParkingLocation) {
      mapRef.current?.easeTo({
        center: [pickedParkingLocation.longitude, pickedParkingLocation.latitude],
        duration: 450,
      });
    }
  }, [isMapLoaded, pickedParkingLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded || !parkingSignTileUrl) {
      return;
    }
    for (const layerId of ['parking-sign-badges', 'parking-sign-counts', 'parking-sign-sides']) {
      map.setLayoutProperty(layerId, 'visibility', isParkingMode && !isPickingParkingLocation ? 'visible' : 'none');
    }
    map.setPaintProperty('parking-sign-badges', 'circle-stroke-width', [
      'case', ['==', ['get', 'signId'], selectedParkingSignId || ''], 3, 1,
    ]);
  }, [isMapLoaded, isParkingMode, isPickingParkingLocation, selectedParkingSignId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded || !isParkingMode || !parkingSignTileUrl) {
      return undefined;
    }
    const selectParkingSign = event => {
      if (isPickingParkingLocation) {
        onParkingLocationPick?.({
          latitude: event.lngLat.lat,
          longitude: event.lngLat.lng,
        });
        return;
      }

      const feature = map.queryRenderedFeatures(event.point, {
        layers: ['parking-sign-badges'],
      }).find(candidate => candidate.properties?.signId);
      if (!feature) {
        return;
      }
      onParkingSignSelect?.({
        id: feature.properties.signId,
        type: feature.properties.type,
        street: feature.properties.street,
        sideOfStreet: feature.properties.sideOfStreet,
        signs: null,
      });
      if (Array.isArray(feature.geometry?.coordinates)) {
        map.easeTo({ center: feature.geometry.coordinates, zoom: 19, duration: 450 });
      }
    };
    map.on('click', selectParkingSign);
    return () => map.off('click', selectParkingSign);
  }, [isMapLoaded, isParkingMode, isPickingParkingLocation, onParkingLocationPick, onParkingSignSelect]);

  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (!canvas) {
      return;
    }
    canvas.style.cursor = isPickingParkingLocation ? 'crosshair' : '';
    return () => {
      canvas.style.cursor = '';
    };
  }, [isPickingParkingLocation, isMapLoaded]);

  useEffect(() => {
    if (!isParkingMode) {
      wasParkingMode.current = false;
      return;
    }

    if (!wasParkingMode.current && isMapLoaded && (parkingOrigin || location)) {
      focusOnParkingLocation();
      wasParkingMode.current = true;
    }
  }, [isMapLoaded, isParkingMode, location, parkingOrigin, focusOnParkingLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded || !location) {
      return;
    }

    const coordinates = [location.longitude, location.latitude];
    if (locationMarkerRef.current) {
      locationMarkerRef.current.setLngLat(coordinates);
    } else {
      const markerElement = document.createElement('div');
      markerElement.className = 'location-pulse';
      markerElement.setAttribute('aria-label', 'Your current location');
      locationMarkerRef.current = new mapboxgl.Marker({
        element: markerElement,
        anchor: 'center',
      })
        .setLngLat(coordinates)
        .addTo(map);
    }

    if (!hasInitialCameraPositioned.current && isFollowingLocation.current && !parkedCars.length) {
      hasInitialCameraPositioned.current = true;
      recenterOnLocation();
      isFollowingLocation.current = false;
    }
  }, [initialViewport, isMapLoaded, location, parkedCars.length, recenterOnLocation]);

  if (configurationError || error) {
    return (
      <div role="alert" style={styles.message}>
        {configurationError || error}
      </div>
    );
  }

  return (
    <>
      <div ref={mapContainerRef} style={styles.map} />
      <div
        style={{
          ...styles.zoomControls,
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${panelOffset} + 52px)`,
        }}
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => changeZoom(1)}
          style={styles.zoomButton}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => changeZoom(-1)}
          style={styles.zoomButton}
        >
          −
        </button>
      </div>
      <button
        type="button"
        aria-label={isParkingMode
          ? `Recenter on ${parkingOrigin?.label || 'parking start area'}`
          : 'Center map on my location'}
        disabled={!(isParkingMode ? parkingOrigin || location : location)}
        onClick={recenterOnLocation}
        style={{
          ...styles.recenterButton,
          opacity: (isParkingMode ? parkingOrigin || location : location) ? 1 : 0.55,
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${panelOffset})`,
        }}
      >
        <span aria-hidden="true" style={styles.targetOuter}>
          <span style={styles.targetInner}>
            <span style={styles.targetCenter} />
          </span>
        </span>
      </button>
    </>
  );
}

const styles = {
  map: {
    position: 'fixed',
    inset: 0,
    backgroundColor: '#0f172a',
  },
  message: {
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    boxSizing: 'border-box',
    color: '#374151',
    display: 'flex',
    fontFamily: 'system-ui, sans-serif',
    fontSize: 16,
    fontWeight: 600,
    justifyContent: 'center',
    minHeight: '100dvh',
    padding: 24,
    textAlign: 'center',
  },
  recenterButton: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    border: 0,
    borderRadius: 22,
    bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
    boxShadow: '0 2px 8px #0003',
    color: '#111827',
    cursor: 'pointer',
    display: 'flex',
    fontFamily: 'system-ui, sans-serif',
    height: 44,
    justifyContent: 'center',
    position: 'fixed',
    right: 16,
    width: 44,
  },
  zoomControls: {
    alignItems: 'center',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    position: 'fixed',
    right: 16,
  },
  zoomButton: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    border: 0,
    borderRadius: 22,
    boxShadow: '0 2px 8px #0003',
    color: '#1f2937',
    cursor: 'pointer',
    display: 'flex',
    fontFamily: 'system-ui, sans-serif',
    fontSize: 28,
    fontWeight: 500,
    height: 44,
    justifyContent: 'center',
    lineHeight: '32px',
    padding: 0,
    width: 44,
  },
  targetOuter: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2563eb',
    borderRadius: 11,
    display: 'flex',
  },
  targetInner: {
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2563eb',
    borderRadius: 6,
    display: 'flex',
  },
  targetCenter: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2563eb',
  },
};
