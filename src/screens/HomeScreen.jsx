import ParkingLoader from '../components/ParkingLoader';
import { useAuth, useUser } from '@clerk/expo';
import { AuthView } from '@clerk/expo/native-components';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LocationMap from '../components/LocationMap';
import ParkingAssistant from '../components/ParkingAssistant';
import useMapViewport from '../hooks/useMapViewport';
import useParkedCars from '../hooks/useParkedCars';
import AccountScreen from './AccountScreen';
import ProfilePhoto from '../components/ProfilePhoto';
import ProfileScreen from './ProfileScreen';

const carIcon = require('../../assets/images/Minimalist Front-Facing Car Icon.png');

export default function HomeScreen() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth({ treatPendingAsSignedOut: false });
  const { user } = useUser();
  const insets = useSafeAreaInsets();
  // Wait for persisted camera state before mounting the map, avoiding a default-camera flash.
  const { viewport: mapViewport, isLoaded: isMapViewportLoaded, updateViewport } = useMapViewport(userId);
  const [location, setLocation] = useState(null);
  const [parkingOrigin, setParkingOrigin] = useState(null);
  const [parkingPanelHeight, setParkingPanelHeight] = useState(0);
  const [parkingSearchCenter, setParkingSearchCenter] = useState(null);
  const [isPickingParkingLocation, setIsPickingParkingLocation] = useState(false);
  const [selectedParkingLocation, setSelectedParkingLocation] = useState(null);
  const { parkedCars, isCachedParking, setParkedCars, focusedParkedCar, selectParkedCar, removeParkedCar } = useParkedCars(userId);
  const [parkingStateVersion, setParkingStateVersion] = useState(0);
  const [isParkingMode, setIsParkingMode] = useState(false);
  const [selectedParkingSign, setSelectedParkingSign] = useState(null);
  const [isCarsOpen, setIsCarsOpen] = useState(false);
  const [accountPage, setAccountPage] = useState(null);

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
    return <AuthView isDismissible={false} />;
  }

  if (!isMapViewportLoaded) {
    return (
      <View style={styles.loading}>
        <ParkingLoader label="Restoring map position" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LocationMap
        isParkingMode={isParkingMode}
        parkingPanelHeight={parkingPanelHeight}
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
        onParkingPanelHeightChange={setParkingPanelHeight}
        onParkingSearchCenterChange={updateParkingSearchCenter}
        isPickingParkingLocation={isPickingParkingLocation}
        onPickingParkingLocationChange={setIsPickingParkingLocation}
        selectedParkingLocation={selectedParkingLocation}
        onSelectedParkingLocationChange={setSelectedParkingLocation}
        onParkingModeChange={active => {
          setIsParkingMode(active);
          if (!active) {
            setSelectedParkingSign(null);
            setIsPickingParkingLocation(false);
            setSelectedParkingLocation(null);
          }
        }}
        onParkedCarsChange={setParkedCars}
        onParkingSpotCleared={removeParkedCar}
        isCachedParking={isCachedParking}
        onParkedCarSelect={selectParkedCar}
        onParkingSignSelect={setSelectedParkingSign}
        parkingSearchCenter={parkingSearchCenter}
        parkedCars={parkedCars}
        focusedParkedCar={focusedParkedCar}
        onOpenProfile={() => {
          setIsParkingMode(false);
          setSelectedParkingSign(null);
          setIsCarsOpen(true);
        }}
        selectedParkingSign={selectedParkingSign}
      />
      <Pressable
        accessibilityLabel="Open account profile"
        accessibilityRole="button"
        onPress={() => {
          setIsParkingMode(false);
          setSelectedParkingSign(null);
          setAccountPage('profile');
        }}
        style={[styles.profileButton, { top: insets.top + 10 }]}
      >
        <ProfilePhoto user={user} size={40} />
      </Pressable>
      <Pressable
        accessibilityLabel="Open cars"
        accessibilityRole="button"
        onPress={() => {
          setIsParkingMode(false);
          setSelectedParkingSign(null);
          setIsCarsOpen(true);
        }}
        style={[styles.carsButton, { top: insets.top + 62 }]}
      >
        <Image resizeMode="contain" source={carIcon} style={{ width: 42, height: 36 }} />
      </Pressable>
      <AccountScreen essentialTask={Boolean(isParkingMode || isPickingParkingLocation || selectedParkingLocation ||
        selectedParkingSign || isCarsOpen || focusedParkedCar)} page={accountPage} setPage={setAccountPage} user={user} />
      <Modal
        transparent
        animationType="slide"
        onRequestClose={() => setIsCarsOpen(false)}
        visible={isCarsOpen}
      >
        <View style={styles.sheetOverlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close cars"
            style={StyleSheet.absoluteFill} onPress={() => setIsCarsOpen(false)} />
          <View style={styles.sheet}>
            <ProfileScreen
              addWhenEmpty
              userId={userId}
              getToken={getToken}
              onBack={() => setIsCarsOpen(false)}
              onCarDeleted={handleCarDeleted}
              onCarSaved={handleCarSaved}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  sheet: {
    height: '76%',
    maxHeight: 680,
    overflow: 'hidden',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  container: {
    flex: 1,
  },
  profileButton: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
  },
  carsButton: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
});
