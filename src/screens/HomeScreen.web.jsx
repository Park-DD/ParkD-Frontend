import { useAuth, useUser } from '@clerk/expo';
import { SignIn } from '@clerk/expo/web';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useCallback, useState } from 'react';
import LocationMap from '../components/LocationMap';
import ParkingAssistant from '../components/ParkingAssistant';
import useMapViewport from '../hooks/useMapViewport';
import useParkedCars from '../hooks/useParkedCars';
import ClerkProfileSettings from './ClerkProfileSettings';
import ProfileScreen from './ProfileScreen';

const carIcon = require('../../assets/images/Minimalist Front-Facing Car Icon.png');

export default function HomeScreen() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user } = useUser();
  // Wait for persisted camera state before mounting the map, avoiding a default-camera flash.
  const { viewport: mapViewport, isLoaded: isMapViewportLoaded, updateViewport } = useMapViewport();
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
  const [isAccountOpen, setIsAccountOpen] = useState(false);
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

  if (!isLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator accessibilityLabel="Loading account" />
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
        <ActivityIndicator accessibilityLabel="Restoring map position" />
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
        onParkingModeChange={setIsParkingMode}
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
          setIsAccountOpen(true);
        }}
        style={styles.profileButton}
      >
        {user?.imageUrl ? (
          <Image accessibilityLabel="Your profile photo" source={{ uri: user.imageUrl }} style={styles.profileImage} />
        ) : (
          <Text style={styles.profileButtonText}>{user?.fullName?.slice(0, 1) || '◉'}</Text>
        )}
      </Pressable>
      <Pressable
        accessibilityLabel="Open cars"
        accessibilityRole="button"
        onPress={() => {
          setIsParkingMode(false);
          setSelectedParkingSign(null);
          setIsCarsOpen(true);
        }}
        style={styles.carsButton}
      >
        <Image accessibilityLabel="Cars" resizeMode="contain" source={carIcon} style={styles.carsButtonImage} />
      </Pressable>
      <Modal
        animationType="slide"
        onRequestClose={() => setIsAccountOpen(false)}
        visible={isAccountOpen}
      >
        {/* The modal sits above the web map without replacing its component instance. */}
        <ClerkProfileSettings onBack={() => setIsAccountOpen(false)} />
      </Modal>
      <Modal
        animationType="slide"
        onRequestClose={() => setIsCarsOpen(false)}
        visible={isCarsOpen}
      >
        <ProfileScreen
          userId={userId}
          getToken={getToken}
          onBack={() => setIsCarsOpen(false)}
          onCarDeleted={handleCarDeleted}
        />
      </Modal>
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
    position: 'absolute',
    right: 16,
    top: 16,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#ffffff',
    boxShadow: '0 2px 6px #0003',
  },
  profileButtonText: {
    color: '#1d4ed8',
    fontSize: 22,
    fontWeight: '700',
  },
  profileImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  carsButton: {
    position: 'absolute',
    right: 16,
    top: 68,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#ffffff',
    boxShadow: '0 2px 6px #0003',
  },
  carsButtonImage: {
    width: 42,
    height: 36,
    tintColor: '#334155',
  },
});
