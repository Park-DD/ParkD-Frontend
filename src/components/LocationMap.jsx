import Mapbox, { Camera, CircleLayer, Logger, MapView, ShapeSource, SymbolLayer, VectorSource } from '@rnmapbox/maps';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useCurrentLocation from '../hooks/useCurrentLocation';

const accessToken = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
const debugMapbox = __DEV__ && process.env.EXPO_PUBLIC_MAPBOX_DEBUG === '1';
const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '');
const parkingSignTileUrl = apiBaseUrl ? `${apiBaseUrl}/api/parking-signs/tiles/{z}/{x}/{y}.pbf` : null;
const initialCenter = [-73.9855, 40.758];
const mapStyle = 'mapbox://styles/mapbox/streets-v12';
const mapGestureSettings = {
  doubleTapToZoomInEnabled: true,
  doubleTouchToZoomOutEnabled: true,
  panEnabled: true,
  pinchPanEnabled: true,
  pinchZoomEnabled: true,
  quickZoomEnabled: true,
};

function MapMessage({ title, detail }) {
  return (
    <View style={styles.messageContainer}>
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={styles.messageDetail}>{detail}</Text>
    </View>
  );
}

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
  parkingSearchCenter,
  onLocationChange,
  onMapViewportChange,
  onParkedCarSelect,
  onParkingSearchCenterChange,
  onParkingSignSelect,
  selectedParkingSignId,
}) {
  const [isMapboxReady, setIsMapboxReady] = useState(false);
  const [initializationFailed, setInitializationFailed] = useState(false);
  const cameraRef = useRef(null);
  const mapViewRef = useRef(null);
  const zoomLevelRef = useRef(initialViewport?.zoom ?? 9);
  // Freeze the saved viewport for this map instance; location updates must not reset its camera.
  const [restoredViewport] = useState(initialViewport);
  const isFollowingLocation = useRef(!initialViewport);
  const hasInitialCameraPositioned = useRef(Boolean(initialViewport));
  const hasUserMovedMap = useRef(false);
  const wasParkingMode = useRef(false);
  const hasInitialParkingView = useRef(false);
  const insets = useSafeAreaInsets();
  const { location } = useCurrentLocation();
  const { width, height } = useWindowDimensions();
  const hasValidMapSize = width > 0 && height > 0;
  const recenterBottom = insets.bottom + (isParkingMode || focusedParkedCar
    ? (parkingPanelHeight || Math.min(height * 0.34, 280)) + 20
    : 12);

  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  const recenterOnLocation = useCallback(() => {
    const center = isParkingMode ? parkingOrigin || location : location;
    if (!center) {
      return;
    }

    isFollowingLocation.current = !isParkingMode;
    hasInitialCameraPositioned.current = true;
    cameraRef.current?.setCamera({
      centerCoordinate: [center.longitude, center.latitude],
      zoomLevel: isParkingMode ? 18 : 15,
      animationDuration: 500,
    });
  }, [isParkingMode, location, parkingOrigin]);

  const handleCameraChanged = useCallback(state => {
    if (state.gestures?.isGestureActive) {
      hasUserMovedMap.current = true;
      isFollowingLocation.current = false;
    }
  }, []);
  const handleMapIdle = useCallback(state => {
    const center = state.properties.center;
    const zoom = state.properties.zoom;
    if (Number.isFinite(zoom)) {
      zoomLevelRef.current = zoom;
    }
    if (
      center &&
      Number.isFinite(zoom) &&
      (hasInitialCameraPositioned.current || hasUserMovedMap.current)
    ) {
      onMapViewportChange?.({ center, zoom });
    }
    if (!isParkingMode || !center) {
      return;
    }

    const [longitude, latitude] = center;
    onParkingSearchCenterChange?.({ latitude, longitude, zoom });
  }, [isParkingMode, onMapViewportChange, onParkingSearchCenterChange]);
  const changeZoom = useCallback(amount => {
    const zoom = Math.max(0, Math.min(22, zoomLevelRef.current + amount));
    zoomLevelRef.current = zoom;
    cameraRef.current?.zoomTo(zoom, 250);
  }, []);

  const userLocationFeature = useMemo(() => (
    location
      ? {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Point',
            coordinates: [location.longitude, location.latitude],
          },
        }
      : null
  ), [location]);
  const pickedParkingFeature = useMemo(() => (
    pickedParkingLocation
      ? {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Point',
            coordinates: [pickedParkingLocation.longitude, pickedParkingLocation.latitude],
          },
        }
      : null
  ), [pickedParkingLocation]);
  const parkedCarsFeatureCollection = useMemo(() => ({
    type: 'FeatureCollection',
    features: parkedCars
      .filter(car => car.parking?.location)
      .map(car => ({
        type: 'Feature',
        id: car.id,
        properties: {
          carId: car.id,
          initial: car.name?.slice(0, 1) || 'P',
          label: car.name || 'Parked car',
        },
        geometry: {
          type: 'Point',
          coordinates: [car.parking.location.longitude, car.parking.location.latitude],
        },
      })),
  }), [parkedCars]);

  useEffect(() => {
    if (!accessToken || !accessToken.startsWith('pk.')) {
      return;
    }

    let isMounted = true;

    const initializeMapbox = async () => {
      try {
        Logger.setLogLevel(debugMapbox ? 'verbose' : 'warning');
        // The native bridge forwards this expected cancellation when a tile is no longer needed.
        Logger.setLogCallback(({ level, tag, message }) => !debugMapbox
          && level === 'warning'
          && tag === 'Mbgl-HttpRequest'
          && message.startsWith('Request failed due to a permanent error: Canceled'));
        await Mapbox.setAccessToken(accessToken);
        if (isMounted) {
          setIsMapboxReady(true);
        }
      } catch {
        if (isMounted) {
          console.error('[ParkD map] Native Mapbox initialization failed.');
          setInitializationFailed(true);
        }
      }
    };

    void initializeMapbox();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    // Only the first launch without a saved viewport may auto-center on the user's location.
    if (
      !hasInitialCameraPositioned.current &&
      isMapboxReady &&
      hasValidMapSize &&
      location &&
      !parkedCarsFeatureCollection.features.length &&
      isFollowingLocation.current
    ) {
      hasInitialCameraPositioned.current = true;
      recenterOnLocation();
      isFollowingLocation.current = false;
    }
  }, [hasValidMapSize, isMapboxReady, location, parkedCarsFeatureCollection, recenterOnLocation]);

  useEffect(() => {
    // If there is no saved viewport, show the user's existing parked cars on first launch.
    const features = parkedCarsFeatureCollection.features;
    if (restoredViewport || hasUserMovedMap.current || !isMapboxReady || !hasValidMapSize || !features.length || hasInitialParkingView.current) {
      return;
    }

    hasInitialParkingView.current = true;
    hasInitialCameraPositioned.current = true;
    isFollowingLocation.current = false;
    const coordinates = features.map(feature => feature.geometry.coordinates);
    const center = coordinates.reduce(
      (total, [longitude, latitude]) => [total[0] + longitude, total[1] + latitude],
      [0, 0],
    ).map(value => value / coordinates.length);
    cameraRef.current?.setCamera({
      centerCoordinate: center,
      zoomLevel: coordinates.length === 1 ? 17 : 12,
      animationDuration: 700,
    });
  }, [hasValidMapSize, isMapboxReady, parkedCarsFeatureCollection, restoredViewport]);

  useEffect(() => {
    if (!isParkingMode) {
      wasParkingMode.current = false;
      return;
    }

    if (!wasParkingMode.current && isMapboxReady && hasValidMapSize && (parkingSearchCenter || location)) {
      isFollowingLocation.current = false;
      cameraRef.current?.setCamera({
        centerCoordinate: parkingSearchCenter
          ? [parkingSearchCenter.longitude, parkingSearchCenter.latitude]
          : [location.longitude, location.latitude],
        zoomLevel: 18,
        animationDuration: 700,
      });
      wasParkingMode.current = true;
    }
  }, [hasValidMapSize, isMapboxReady, isParkingMode, location, parkingSearchCenter]);

  useEffect(() => {
    if (isMapboxReady && hasValidMapSize && pickedParkingLocation) {
      cameraRef.current?.setCamera({
        centerCoordinate: [pickedParkingLocation.longitude, pickedParkingLocation.latitude],
        animationDuration: 450,
      });
    }
  }, [hasValidMapSize, isMapboxReady, pickedParkingLocation]);

  useEffect(() => {
    if (!isMapboxReady || !hasValidMapSize || isParkingMode || !focusedParkedCar) {
      return;
    }
    const { latitude, longitude } = focusedParkedCar.location;
    hasInitialCameraPositioned.current = true;
    isFollowingLocation.current = false;
    cameraRef.current?.setCamera({
      centerCoordinate: [longitude, latitude],
      zoomLevel: 18,
      animationDuration: 450,
    });
  }, [focusedParkedCar, hasValidMapSize, isMapboxReady, isParkingMode]);

  const handleParkedCarPress = useCallback(event => {
    const carId = event.features?.[0]?.properties?.carId;
    if (typeof carId === 'string') {
      onParkedCarSelect?.(carId);
    }
  }, [onParkedCarSelect]);

  const handleParkingSignPress = useCallback(event => {
    const feature = event.features?.find(candidate => (
      candidate.properties?.signId &&
      candidate.properties.markerType === 'badge'
    ));
    const properties = feature?.properties;
    if (properties?.signId) {
      onParkingSignSelect?.({
        id: properties.signId,
        type: properties.type,
        street: properties.street,
        sideOfStreet: properties.sideOfStreet,
        signs: null,
      });
      if (feature.geometry?.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
        cameraRef.current?.setCamera({
          centerCoordinate: feature.geometry.coordinates,
          zoomLevel: 19,
          animationDuration: 450,
        });
      }
    }
  }, [onParkingSignSelect]);

  const handleMapPress = useCallback(async event => {
    if (!isPickingParkingLocation) {
      return;
    }

    // Native map presses report screen pixels, so convert them to a geographic coordinate.
    const { screenPointX, screenPointY } = event.properties || {};
    if (!Number.isFinite(screenPointX) || !Number.isFinite(screenPointY)) {
      return;
    }
    const coordinate = await mapViewRef.current?.getCoordinateFromView([screenPointX, screenPointY]);
    if (coordinate && Number.isFinite(coordinate[0]) && Number.isFinite(coordinate[1])) {
      onParkingLocationPick?.({ longitude: coordinate[0], latitude: coordinate[1] });
    }
  }, [isPickingParkingLocation, onParkingLocationPick]);

  if (!accessToken) {
    return (
      <MapMessage
        title="Mapbox access token required"
        detail="Add EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN to FrontendNative/.env.local, then restart Expo."
      />
    );
  }

  if (!accessToken.startsWith('pk.')) {
    return (
      <MapMessage
        title="Use a Mapbox public token"
        detail="EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN must be a public token beginning with pk."
      />
    );
  }

  if (initializationFailed) {
    return (
      <MapMessage
        title="Could not initialize Mapbox"
        detail="Use a valid Mapbox public token and run this app in an Expo development build, not Expo Go."
      />
    );
  }

  if (!isMapboxReady || !hasValidMapSize) {
    return (
      <View style={[styles.container, { width, height }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator accessibilityLabel="Loading map" />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { width, height }]}>
      <MapView
        ref={mapViewRef}
        style={[styles.map, { width, height }]}
        styleURL={mapStyle}
        zoomEnabled
        scrollEnabled
        gestureSettings={mapGestureSettings}
        onCameraChanged={handleCameraChanged}
        onMapIdle={handleMapIdle}
        onPress={handleMapPress}
      >
        <Camera
          ref={cameraRef}
          centerCoordinate={restoredViewport?.center || initialCenter}
          zoomLevel={restoredViewport?.zoom ?? 9}
        />
        {userLocationFeature ? (
          <ShapeSource id="current-location" shape={userLocationFeature}>
            <CircleLayer
              id="current-location-halo"
              style={{
                circleColor: '#2563eb',
                circleOpacity: 0.22,
                circleRadius: 14,
              }}
            />
            <CircleLayer
              id="current-location-dot"
              style={{
                circleColor: '#2563eb',
                circleRadius: 6,
                circleStrokeColor: '#ffffff',
                circleStrokeWidth: 2,
              }}
            />
          </ShapeSource>
        ) : null}
        {pickedParkingFeature ? (
          <ShapeSource id="picked-parking-location" shape={pickedParkingFeature}>
            <CircleLayer
              id="picked-parking-location-marker"
              style={{
                circleColor: '#7c3aed',
                circleRadius: 10,
                circleStrokeColor: '#ffffff',
                circleStrokeWidth: 3,
              }}
            />
          </ShapeSource>
        ) : null}
        {parkedCarsFeatureCollection.features.length ? (
          <ShapeSource
            id="parked-cars"
            shape={parkedCarsFeatureCollection}
            onPress={isParkingMode ? undefined : handleParkedCarPress}
            hitbox={{ width: 40, height: 40 }}
          >
            <CircleLayer
              id="parked-cars-halo"
              style={{
                circleColor: '#16a34a',
                circleOpacity: 0.22,
                circleRadius: 22,
              }}
            />
            <CircleLayer
              id="parked-cars-marker"
              style={{
                circleColor: ['case', ['==', ['get', 'carId'], focusedParkedCar?.id || ''], '#1d4ed8', '#16a34a'],
                circleRadius: 15,
                circleStrokeColor: '#ffffff',
                circleStrokeWidth: 3,
              }}
            />
            <SymbolLayer
              id="parked-cars-initial"
              style={{
                textField: ['get', 'initial'],
                textColor: '#ffffff',
                textSize: 14,
                textFont: ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
                textAllowOverlap: true,
                textIgnorePlacement: true,
              }}
            />
            <SymbolLayer
              id="parked-cars-label"
              style={{
                textField: ['get', 'label'],
                textColor: '#111827',
                textSize: 11,
                textFont: ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
                textAnchor: 'top',
                textOffset: [0, 1.5],
                textAllowOverlap: true,
                textIgnorePlacement: true,
                textHaloColor: '#ffffff',
                textHaloWidth: 2,
              }}
            />
          </ShapeSource>
        ) : null}
        {isParkingMode && !isPickingParkingLocation && parkingSignTileUrl ? (
          <VectorSource
            id="parking-signs"
            tileUrlTemplates={[parkingSignTileUrl]}
            minZoomLevel={16}
            maxZoomLevel={20}
            onPress={handleParkingSignPress}
            hitbox={{ width: 48, height: 48 }}
          >
            <CircleLayer
              sourceLayerID="parking_signs"
              id="parking-sign-badges"
              filter={['==', ['get', 'markerType'], 'badge']}
              style={{
                circleColor: [
                  'match', ['get', 'type'],
                  'no_parking', '#eab308',
                  'no_standing', '#dc2626',
                  '#2563eb',
                ],
                circleRadius: 8,
                circleStrokeColor: '#ffffff',
                circleStrokeWidth: ['case', ['==', ['get', 'signId'], selectedParkingSignId || ''], 3, 1],
              }}
            />
            <SymbolLayer
              sourceLayerID="parking_signs"
              id="parking-sign-labels"
              filter={['==', ['get', 'markerType'], 'badge']}
              style={{
                textField: ['to-string', ['get', 'panelCount']],
                textColor: '#ffffff',
                textSize: 8,
                textFont: ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
                textAllowOverlap: true,
                textIgnorePlacement: true,
              }}
            />
            <SymbolLayer
              sourceLayerID="parking_signs"
              id="parking-sign-sides"
              filter={['==', ['get', 'markerType'], 'badge']}
              style={{
                textField: ['case', ['==', ['get', 'sideOfStreet'], ''], '?', ['get', 'sideOfStreet']],
                textColor: '#111827',
                textSize: 8,
                textFont: ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
                textAnchor: 'left',
                textOffset: [1.25, 0],
                textAllowOverlap: true,
                textIgnorePlacement: true,
                textHaloColor: '#ffffff',
                textHaloWidth: 3,
              }}
            />
          </VectorSource>
        ) : null}
      </MapView>
      <View style={[styles.zoomControls, { bottom: recenterBottom + 52 }]}>
        <Pressable
          accessibilityLabel="Zoom in"
          accessibilityRole="button"
          onPress={() => changeZoom(1)}
          style={({ pressed }) => [styles.zoomButton, pressed && styles.zoomButtonPressed]}
        >
          <Text style={styles.zoomButtonText}>+</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Zoom out"
          accessibilityRole="button"
          onPress={() => changeZoom(-1)}
          style={({ pressed }) => [styles.zoomButton, pressed && styles.zoomButtonPressed]}
        >
          <Text style={styles.zoomButtonText}>−</Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityLabel={isParkingMode
          ? `Recenter on ${parkingOrigin?.label || 'parking start area'}`
          : 'Center map on my location'}
        accessibilityRole="button"
        accessibilityState={{ disabled: !(isParkingMode ? parkingOrigin || location : location) }}
        disabled={!(isParkingMode ? parkingOrigin || location : location)}
        onPress={recenterOnLocation}
        style={({ pressed }) => [
          styles.recenterButton,
          { bottom: recenterBottom },
          !(isParkingMode ? parkingOrigin || location : location) && styles.recenterButtonDisabled,
          pressed && (isParkingMode ? parkingOrigin || location : location) && styles.recenterButtonPressed,
        ]}
      >
        <View style={styles.targetOuter}>
          <View style={styles.targetInner}>
            <View style={styles.targetCenter} />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  recenterButton: {
    position: 'absolute',
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  zoomControls: {
    position: 'absolute',
    right: 16,
    gap: 8,
  },
  zoomButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  zoomButtonPressed: {
    backgroundColor: '#e5e7eb',
  },
  zoomButtonText: {
    color: '#1f2937',
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '500',
  },
  recenterButtonDisabled: {
    opacity: 0.55,
  },
  recenterButtonPressed: {
    backgroundColor: '#e5e7eb',
  },
  targetOuter: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2563eb',
    borderRadius: 11,
  },
  targetInner: {
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2563eb',
    borderRadius: 6,
  },
  targetCenter: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2563eb',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  messageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
    backgroundColor: '#f3f4f6',
  },
  messageTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  messageDetail: {
    color: '#374151',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});
