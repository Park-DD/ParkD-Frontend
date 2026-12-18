import ParkingLoader from '../components/ParkingLoader';
import { controlGap, controlInset, controlSize, controlStyle } from '../lib/mapControls.web';
import { useAuth, useUser } from '@clerk/expo';
import { SignIn } from '@clerk/expo/web';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import LocationMap from '../components/LocationMap';
import ParkingAssistant from '../components/ParkingAssistant';
import useMapViewport from '../hooks/useMapViewport';
import useParkedCars from '../hooks/useParkedCars';
import AdminWorkspace from './AdminWorkspace.web';
import AccountScreen from './AccountScreen';
import ProfilePhoto from '../components/ProfilePhoto';
import ProfileScreen from './ProfileScreen';
import './MapPanel.web.css';

const carIcon = require('../../assets/images/Minimalist Front-Facing Car Icon.png');

export default function HomeScreen() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user } = useUser();
  // Wait for persisted camera state before mounting the map, avoiding a default-camera flash.
  const { viewport: mapViewport, isLoaded: isMapViewportLoaded, updateViewport } = useMapViewport(userId);
  const [location, setLocation] = useState(null);
  const [parkingOrigin, setParkingOrigin] = useState(null);
  const [parkingSearchCenter, setParkingSearchCenter] = useState(null);
  const [isPickingParkingLocation, setIsPickingParkingLocation] = useState(false);
  const [selectedParkingLocation, setSelectedParkingLocation] = useState(null);
  const { parkedCars, isCachedParking, setParkedCars, focusedParkedCar, selectParkedCar, removeParkedCar } = useParkedCars(userId);
  const [parkingStateVersion, setParkingStateVersion] = useState(0);
  const parkingPanelRef = useRef(null);
  const [selectedParkingSign, setSelectedParkingSign] = useState(null);
  const [panel, setPanelContent] = useState(null);
  const [closing, setClosing] = useState(false);
  const isParkingMode = panel === 'parking';

  const showPanel = useCallback(next => {
    if (next !== 'parking') {
      setSelectedParkingSign(null);
      setSelectedParkingLocation(null);
      setIsPickingParkingLocation(false);
    }
    setClosing(false);
    setPanelContent(next);
  }, []);

  const setPanel = next => {
    if (!next && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      setClosing(true);
      return;
    }
    showPanel(next);
  };

  // Keep the outgoing page mounted. Reopening cancels the pending dismissal.
  useEffect(() => {
    if (!closing) return;
    const timeout = window.setTimeout(() => {
      showPanel(null);
    }, 420);
    return () => window.clearTimeout(timeout);
  }, [closing, showPanel]);

  const showingCars = panel === 'cars';
  const isCarsOpen = showingCars && !closing;
  const isAccountOpen = Boolean(panel && !isParkingMode && !showingCars && !closing);

  const updateParkingSearchCenter = useCallback(nextCenter => {
    // Avoid re-querying sign tiles for tiny map movements.
    setParkingSearchCenter(previous => {
      if (!previous) {
        return nextCenter;
      }
      const crossesSearchZoomThreshold = (previous.zoom >= 16) !== (nextCenter.zoom >= 16);
      const latitudeDistance = (nextCenter.latitude - previous.latitude) * 111_000;
      const longitudeDistance = (nextCenter.longitude - previous.longitude)
        * 111_000 * Math.cos(nextCenter.latitude * Math.PI / 180);
      const centerMovedEnough = Math.hypot(latitudeDistance, longitudeDistance) >= 70;
      const zoomChangedEnough = Math.abs(nextCenter.zoom - previous.zoom) >= 0.5;
      return crossesSearchZoomThreshold || centerMovedEnough || zoomChangedEnough ? nextCenter : previous;
    });
  }, []);

  const handleCarDeleted = useCallback(carId => {
    removeParkedCar(carId);
    setParkingStateVersion(version => version + 1);
  }, [removeParkedCar]);

  const handleCarSaved = useCallback(() => {
    setParkingStateVersion(version => version + 1);
  }, []);

  if (!isLoaded) {
    return (
      <View style={styles.loading}>
        <ParkingLoader label="Loading account" />
      </View>
    );
  }

  if (!isSignedIn) {
    return (
      <View style={styles.signIn}>
        <SignIn routing="hash" />
      </View>
    );
  }

  if (!isMapViewportLoaded) {
    return (
      <View style={styles.loading}>
        <ParkingLoader label="Restoring map position" />
      </View>
    );
  }

  const parkingStep = selectedParkingSign?.id || (selectedParkingLocation
    ? 'pin' : isPickingParkingLocation ? 'pick' : 'options');

  function renderPanel(content, label, step) {
    return (
      <aside
        ref={isParkingMode ? parkingPanelRef : undefined}
        className={isParkingMode ? 'map-panel parking-panel' : 'map-panel account-panel'}
        data-closing={closing}
        inert={closing}
        aria-label={label}
      >
        {showingCars ? (
          <>
            <div className="map-panel-content profile-sizing" inert aria-hidden="true">
              <AccountScreen inline page="profile" setPage={setPanel} user={user} />
            </div>
            <div className="map-panel-content cars-content">{content}</div>
          </>
        ) : <div key={step} className="map-panel-content">{content}</div>}
      </aside>
    );
  }

  return (
    <View style={styles.container}>
      <LocationMap
        parkingPanelRef={parkingPanelRef}
        isParkingMode={isParkingMode}
        parkingOrigin={parkingOrigin}
        isPickingParkingLocation={isPickingParkingLocation}
        pickedParkingLocation={selectedParkingSign ? null : selectedParkingLocation}
        onParkingLocationPick={coordinate => {
          setSelectedParkingLocation(coordinate);
          setIsPickingParkingLocation(false);
        }}
        onParkedCarSelect={selectParkedCar}
        focusedParkedCar={focusedParkedCar}
        onParkingSearchCenterChange={updateParkingSearchCenter}
        parkingSearchCenter={parkingSearchCenter}
        initialViewport={mapViewport}
        onMapViewportChange={updateViewport}
        parkedCars={parkedCars}
        onLocationChange={setLocation}
        onParkingSignSelect={setSelectedParkingSign}
        selectedParkingSignId={selectedParkingSign?.id}
      />
      <ParkingAssistant
        key={userId}
        userId={userId}
        getToken={getToken}
        parkingStateVersion={parkingStateVersion}
        isParkingMode={isParkingMode}
        location={location}
        onParkingOriginChange={setParkingOrigin}
        onParkingSearchCenterChange={updateParkingSearchCenter}
        isPickingParkingLocation={isPickingParkingLocation}
        onPickingParkingLocationChange={setIsPickingParkingLocation}
        selectedParkingLocation={selectedParkingLocation}
        onSelectedParkingLocationChange={setSelectedParkingLocation}
        onParkingModeChange={active => setPanel(active ? 'parking' : null)}
        renderParkingPanel={content => renderPanel(content, 'Parking', parkingStep)}
        onParkedCarsChange={setParkedCars}
        onParkingSpotCleared={removeParkedCar}
        isCachedParking={isCachedParking}
        onParkedCarSelect={selectParkedCar}
        onParkingSignSelect={setSelectedParkingSign}
        parkingSearchCenter={parkingSearchCenter}
        parkedCars={parkedCars}
        focusedParkedCar={focusedParkedCar}
        carsPanelOpen={isCarsOpen}
        onOpenProfile={() => {
          setPanel(isCarsOpen ? null : 'cars');
        }}
        selectedParkingSign={selectedParkingSign}
      />
      <Pressable
        accessibilityLabel={isAccountOpen ? 'Close account profile' : 'Open account profile'}
        accessibilityState={{ expanded: isAccountOpen }}
        accessibilityRole="button"
        onPress={() => {
          setPanel(isAccountOpen ? null : 'profile');
        }}
        style={styles.profileButton}
      >
        <ProfilePhoto user={user} size={44} />
      </Pressable>
      <Pressable
        accessibilityLabel={isCarsOpen ? "Close cars" : "Open cars"}
        accessibilityState={{ expanded: isCarsOpen }}
        accessibilityRole="button"
        onPress={() => {
          setPanel(isCarsOpen ? null : 'cars');
        }}
        style={styles.carsButton}
      >
        <Image resizeMode="contain" source={carIcon} style={{ width: 44, height: 44 }} />
      </Pressable>
      {panel === 'admin' && user?.publicMetadata?.role === 'admin' ? (
        <AdminWorkspace getToken={getToken} onClose={() => setPanelContent(null)} />
      ) : panel && !isParkingMode && renderPanel(
        showingCars ? (
          <ProfileScreen
            addWhenEmpty
            userId={userId}
            getToken={getToken}
            onBack={() => setPanel(null)}
            onCarDeleted={handleCarDeleted}
            onCarSaved={handleCarSaved}
          />
        ) : (
          <AccountScreen inline essentialTask={Boolean(closing || isParkingMode || isPickingParkingLocation ||
            selectedParkingLocation || selectedParkingSign || isCarsOpen || focusedParkedCar)} page={panel} setPage={setPanel} user={user} />
        ), showingCars ? 'Cars' : 'Account', panel
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  signIn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#f3f4f6',
  },
  profileButton: {
    ...controlStyle,
    position: 'absolute',
    right: controlInset,
    top: controlInset,
  },
  carsButton: {
    ...controlStyle,
    position: 'absolute',
    right: controlInset,
    top: controlInset + controlSize + controlGap,
  },
});
