import ParkingLoader from './ParkingLoader';
import { useAuth } from '@clerk/expo';
import { operationsRequest } from '../lib/parkingApi';
import { controlGap, controlInset, controlSize, controlStyle } from '../lib/mapControls.web';
import { carPaint } from '../lib/carColors';
import mapboxgl from 'mapbox-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import useCurrentLocation from '../hooks/useCurrentLocation';
import { getStartupMapViewport, neighborhoodZoom } from '../lib/mapStartupViewport';
import 'mapbox-gl/dist/mapbox-gl.css';
import './LocationMap.web.css';

const accessToken = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '');
const parkingSignTileUrl = apiBaseUrl ? `${apiBaseUrl}/api/parking-signs/tiles/{z}/{x}/{y}.pbf` : null;
const mapStyle = 'mapbox://styles/mapbox/streets-v12';
const configurationError = !accessToken
  ? 'Set EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN to load the map.'
  : !accessToken.startsWith('pk.')
    ? 'Use a Mapbox public token beginning with pk.'
    : null;

export default function LocationMap({
  isParkingMode,
  parkingPanelRef,
  parkingOrigin,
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
  const [initialCamera] = useState(() => getStartupMapViewport(initialViewport));
  const locationMarkerRef = useRef(null);
  const parkedCarMarkersRef = useRef(new Map());
  const shouldCenterOnLocation = useRef(!initialViewport);
  const shouldSaveViewport = useRef(false);
  const wasParkingMode = useRef(false);
  const { location } = useCurrentLocation();
  const [error, setError] = useState(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const { getToken } = useAuth();
  const counted = useRef(false);

  useEffect(() => {
    if (!isMapLoaded || counted.current) return;
    counted.current = true;
    operationsRequest(getToken, 'map-load', 'POST').catch(() => {});
  }, [isMapLoaded, getToken]);

  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  const recenterOnLocation = useCallback(() => {
    const center = isParkingMode ? parkingOrigin || location : location;
    if (!center || !mapRef.current) {
      return;
    }

    shouldCenterOnLocation.current = false;
    mapRef.current.easeTo({
      center: [center.longitude, center.latitude],
      zoom: isParkingMode ? 18 : neighborhoodZoom,
      duration: 500,
    }, { saveMainViewport: !isParkingMode && !focusedParkedCar });
  }, [focusedParkedCar, isParkingMode, location, parkingOrigin]);

  const changeZoom = useCallback(amount => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    shouldCenterOnLocation.current = false;
    const zoom = Math.max(0, Math.min(22, map.getZoom() + amount));
    map.zoomTo(zoom, { duration: 250 }, { saveMainViewport: !isParkingMode && !focusedParkedCar });
  }, [focusedParkedCar, isParkingMode]);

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

    const markGesture = () => {
      shouldCenterOnLocation.current = false;
      shouldSaveViewport.current = !isParkingMode && !focusedParkedCar;
    };

    const handleZoomStart = event => {
      if (event.originalEvent) {
        markGesture();
      }
    };

    const saveViewport = event => {
      if (!shouldSaveViewport.current && !event.saveMainViewport) {
        return;
      }
      shouldSaveViewport.current = false;
      if (isParkingMode || focusedParkedCar) {
        return;
      }
      const center = map.getCenter();
      onMapViewportChange?.({
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
      });
    };

    map.on('dragstart', markGesture);
    map.on('zoomstart', handleZoomStart);
    map.on('moveend', saveViewport);
    return () => {
      map.off('dragstart', markGesture);
      map.off('zoomstart', handleZoomStart);
      map.off('moveend', saveViewport);
    };
  }, [focusedParkedCar, isMapLoaded, isParkingMode, onMapViewportChange]);

  useEffect(() => {
    if (isParkingMode || focusedParkedCar) {
      shouldCenterOnLocation.current = false;
      shouldSaveViewport.current = false;
    } else if (shouldCenterOnLocation.current && isMapLoaded && location) {
      recenterOnLocation();
    }
  }, [focusedParkedCar, isMapLoaded, isParkingMode, location, recenterOnLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoaded) {
      return;
    }

    const carsWithParking = parkedCars.filter(car => car.parking?.location);
    const markers = parkedCarMarkersRef.current;
    // Keep one DOM marker per car across refreshes. Remove only the cars that lost their spots.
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
      element.setAttribute('aria-label', `${car.name || 'Car'} parked here`);
      element.title = `${car.name || 'Car'} parked here`;
      element.textContent = car.name?.slice(0, 1) || 'P';
      const isFocused = focusedParkedCar?.id === car.id;
      element.setAttribute('aria-pressed', String(isFocused));
      const { paint, ink } = carPaint(car.color);
      element.style.backgroundColor = paint;
      element.style.color = ink;
      element.style.border = isFocused ? '4px solid #1d4ed8' : '1px solid #94a3b8';
      element.style.pointerEvents = isParkingMode ? 'none' : 'auto';
      element.disabled = isParkingMode;
      element.onclick = event => {
        event.stopPropagation();
        onParkedCarSelect?.(car.id);
      };
      marker.setLngLat(coordinates).addTo(map);
    }
  }, [focusedParkedCar?.id, isMapLoaded, isParkingMode, onParkedCarSelect, parkedCars]);

  // Offset the camera, never the fixed controls, as the parking card resizes.
  useEffect(() => {
    const map = mapRef.current;
    const card = parkingPanelRef.current;
    if (!isMapLoaded || !isParkingMode || !map || !card) return;

    const update = () => {
      const sheet = window.matchMedia('(max-width: 680px)').matches;
      const left = sheet ? 0 : card.offsetLeft + card.offsetWidth;
      const bottom = sheet ? Math.max(0, window.innerHeight - card.offsetTop) : 0;
      const current = map.getPadding();
      if (current.left !== left || current.bottom !== bottom) map.setPadding({ left, bottom });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(card);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      if (mapRef.current === map) map.setPadding({ left: 0, bottom: 0 });
    };
  }, [isMapLoaded, isParkingMode, parkingPanelRef]);

  const focusOnParkingLocation = useCallback(() => {
    const center = parkingOrigin || location;
    if (!center || !mapRef.current) {
      return;
    }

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
        ...initialCamera,
      });
      map.scrollZoom.enable();
      map.touchZoomRotate.enable();
      map.doubleClickZoom.enable();
      mapRef.current = map;

      const onStyleError = event => {
        if (!event.sourceId && !map.isStyleLoaded()) {
          setError('Map unavailable. Check your connection and Mapbox configuration.');
        }
      };

      map.on('error', onStyleError);
      map.on('load', () => {
        map.off('error', onStyleError);
        setError(null);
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
  }, [initialCamera]);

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
  }, [isMapLoaded, location]);

  if (configurationError) {
    return (
      <div role="alert" style={styles.message}>
        {configurationError}
      </div>
    );
  }

  return (
    <>
      <div ref={mapContainerRef} style={styles.map} />
      {!isMapLoaded && (
        <div style={styles.loading}>
          {error ? <div role="alert" style={styles.message}>{error}</div> : <ParkingLoader label="Loading map" />}
        </div>
      )}
      <div
        style={{
          ...styles.zoomControls,
          bottom: `calc(env(safe-area-inset-bottom, 0px) + 12px + ${controlSize + controlGap}px)`,
        }}
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => changeZoom(1)}
          style={styles.mapButton}
        >
          <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24">
            <path d="M4 12h16M12 4v16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => changeZoom(-1)}
          style={styles.mapButton}
        >
          <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24">
            <path d="M4 12h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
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
          ...styles.mapButton,
          position: 'fixed',
          right: controlInset,
          opacity: (isParkingMode ? parkingOrigin || location : location) ? 1 : 0.55,
          bottom: `calc(env(safe-area-inset-bottom, 0px) + 12px)`,
        }}
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 1v3m0 16v3M1 12h3m16 0h3" strokeLinecap="round" />
          <circle cx="12" cy="12" r="3" fill="#2563eb" stroke="none" />
        </svg>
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
  loading: {
    position: 'fixed', inset: 0, display: 'grid', placeItems: 'center',
    backgroundColor: '#f4f7fb', pointerEvents: 'none',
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
  mapButton: {
    ...controlStyle,
    boxSizing: 'border-box',
    display: 'flex',
    border: 0,
    color: '#1f2937',
    cursor: 'pointer',
  },
  zoomControls: {
    display: 'flex',
    flexDirection: 'column',
    gap: controlGap,
    position: 'fixed',
    right: controlInset,
  },
};
