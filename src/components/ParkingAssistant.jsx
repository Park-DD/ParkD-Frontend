import { describeRule } from '../lib/parkingRules.mjs';
import ParkingLoader from './ParkingLoader';
import ReportSign from './ReportSign';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Motion, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import FindParkedCar from './FindParkedCar';
import ParkingPanelScrollView from './ParkingPanelScrollView';
import ParkingReminderOptions, { formatParkingDeadline } from './ParkingReminderOptions';
import {
  clearParkingSpot,
  getParkingSignDetails,
  loadParkingState,
  parkingNoteLimit,
  saveCurrentParking,
  selectParkingCar,
  updateParkingDetails,
} from '../lib/parkingApi';

const finderEnter = FadeInDown.duration(420).withInitialValues({ transform: [{ translateY: 24 }] });
const finderExit = FadeOut.duration(220);

const sideNames = {
  E: 'East side',
  N: 'North side',
  S: 'South side',
  W: 'West side',
};
const minimumParkingSearchZoom = 16;
const carOptionHeight = 64;
const carOptionGap = 8;
const carPickerPadding = 12;

function getCarName(car) {
  return car?.name || (car ? `${car.make} ${car.model}` : 'Your car');
}

const RulesList = Platform.OS === 'web' ? View : ScrollView;

export default function ParkingAssistant({
  userId,
  getToken,
  location,
  parkingOrigin,
  onParkingOriginChange,
  onParkingPanelHeightChange,
  parkingStateVersion,
  parkingSearchCenter,
  onParkingSearchCenterChange,
  isPickingParkingLocation,
  onPickingParkingLocationChange,
  selectedParkingLocation,
  onSelectedParkingLocationChange,
  parkedCars,
  focusedParkedCar,
  onParkedCarSelect,
  isParkingMode,
  onParkingModeChange,
  renderParkingPanel,
  selectedParkingSign,
  onParkingSignSelect,
  carsPanelOpen = false,
  onOpenProfile,
  onParkedCarsChange,
  onParkingSpotCleared,
  isCachedParking,
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [parkingState, setParkingState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [loadAttempts, setLoadAttempts] = useState(0);
  const [actionError, setActionError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSign, setIsLoadingSign] = useState(false);
  const [parkingNote, setParkingNote] = useState('');
  const [reminderSignId, setReminderSignId] = useState(null);
  const [parkingNotice, setParkingNotice] = useState(null);
  const reduceMotion = useReducedMotion();
  const [showParkedList, setShowParkedList] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const finderVisible = !isParkingMode && Boolean(focusedParkedCar || (showParkedList && parkedCars.length));
  if (showParkedList && (focusedParkedCar || !finderVisible)) {
    setShowParkedList(false);
  }

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const show = Keyboard.addListener('keyboardWillShow', event => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const [isCarPickerOpen, setIsCarPickerOpen] = useState(false);
  const [hasChosenCar, setHasChosenCar] = useState(false);
  const [pickerHeight] = useState(() => new Animated.Value(0));
  const getTokenRef = useRef(getToken);
  const cars = useMemo(() => parkingState?.cars ?? [], [parkingState?.cars]);
  const needsCar = Boolean(parkingState && !cars.length);
  const maxPickerHeight = Platform.OS === 'web'
    ? Math.max(64, height - insets.bottom - 104)
    : Math.min(240, height * 0.36);
  const carListHeight = Math.max(1, cars.length) * carOptionHeight
    + Math.max(0, cars.length - 1) * carOptionGap
    + carPickerPadding * 2;
  const activeCar = useMemo(
    () => parkingState?.cars.find(car => car.id === parkingState.activeParking?.carId) ?? null,
    [parkingState],
  );
  const selectedCar = useMemo(
    () => parkingState?.cars.find(car => car.id === parkingState.selectedCarId) ?? null,
    [parkingState],
  );
  const displayCar = selectedCar || activeCar;
  const selectedCarName = getCarName(selectedCar);
  const confirmParkingLabel = selectedCar?.parking
    ? `Replace ${selectedCarName}’s spot`
    : `Save spot for ${selectedCarName}`;
  const canConfirmSign = selectedCar && !isSaving && !isLoadingSign
    && !selectedParkingSign?.detailsError
    && Number.isFinite(selectedParkingSign?.latitude)
    && Number.isFinite(selectedParkingSign?.longitude);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  // The assistant needs every car for selection. The map and offline finder only need
  // cars with current spots. Refresh both views from the same response.
  const applyParkingState = useCallback(state => {
    setParkingState(state);
    setLoadError(null);
    onParkedCarsChange(state.cars.filter(car => car.parking));
  }, [onParkedCarsChange]);

  useEffect(() => {
    let isMounted = true;
    loadParkingState(() => getTokenRef.current()).then(state => {
      if (isMounted) {
        applyParkingState(state);
      }
    }).catch(error => {
      if (isMounted) {
        setLoadError(error instanceof Error ? error.message : 'Parking information could not be loaded.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [applyParkingState, loadAttempts, parkingStateVersion, userId]);

  useEffect(() => {
    const targetHeight = isCarPickerOpen ? Math.min(maxPickerHeight, carListHeight) : 0;
    const animation = Animated.timing(pickerHeight, {
      toValue: targetHeight,
      duration: reduceMotion ? 0 : isCarPickerOpen ? 380 : 360,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [carListHeight, isCarPickerOpen, maxPickerHeight, pickerHeight, reduceMotion]);

  const closeCarPicker = useCallback(() => {
    setIsCarPickerOpen(false);
    pickerHeight.stopAnimation();
    pickerHeight.setValue(0);
  }, [pickerHeight]);

  useEffect(() => {
    if (
      !selectedParkingSign?.id ||
      selectedParkingSign.detailsLoaded ||
      Array.isArray(selectedParkingSign.signs)
    ) {
      return undefined;
    }

    // Fetch full rule text only after a tile sign is selected; ignore results after deselection.
    let isCancelled = false;
    Promise.resolve()
      .then(() => {
        if (isCancelled) {
          return null;
        }
        setIsLoadingSign(true);
        setActionError(null);
        return getParkingSignDetails(selectedParkingSign.id);
      })
      .then(sign => {
        if (!isCancelled && sign) {
          onParkingSignSelect({ ...sign, detailsLoaded: true });
        }
      })
      .catch(error => {
        if (!isCancelled) {
          const message = error instanceof Error ? error.message : 'Parking sign rules could not be loaded.';
          setActionError(message);
          onParkingSignSelect({ ...selectedParkingSign, detailsLoaded: true, detailsError: message });
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingSign(false);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [onParkingSignSelect, selectedParkingSign]);

  const startParking = () => {
    closeCarPicker();
    if (!location) {
      setActionError('Location unavailable.');
      return;
    }

    onParkingSignSelect(null);
    setParkingNote('');
    setReminderSignId(null);
    setParkingNotice(null);
    onSelectedParkingLocationChange(null);
    onPickingParkingLocationChange(false);
    setActionError(null);
    onParkingOriginChange({ ...location, label: 'Your location' });
    onParkingSearchCenterChange({ ...location, zoom: 18 });
    onParkingModeChange(true);
  };

  const finishParking = async (sign, parkedLocation) => {
    if (isSaving) {
      return;
    }
    const car = selectedCar;
    if (!car) {
      setActionError('Select a car in your profile first.');
      return;
    }
    if (!Number.isFinite(parkedLocation?.latitude) || !Number.isFinite(parkedLocation?.longitude)) {
      setActionError('Parking location unavailable.');
      return;
    }

    setActionError(null);
    setIsSaving(true);
    try {
      // A null sign ID means the user chose a location without associating a parking sign.
      const { id, parkedAt, note, reminder, reminderEnabled } = await saveCurrentParking(getToken, {
        carId: car.id,
        location: parkedLocation,
        signId: sign?.id ?? null,
        note: parkingNote,
        reminderEnabled: Boolean(sign && reminderSignId === sign.id),
      });
      const parking = {
        id, parkedAt, location: parkedLocation, note, reminderEnabled,
        sign: sign ? { ...sign, reminder } : null,
      };
      if (reminder?.status === 'upcoming' && reminder.afterSeven) {
        setParkingNotice(`Move ${getCarName(car)} before ${formatParkingDeadline(reminder)} for street cleaning.`);
      }
      setParkingState(previous => ({
        ...previous,
        cars: previous.cars.map(candidate => (
          candidate.id === car.id ? { ...candidate, parking } : candidate
        )),
        activeParking: { carId: car.id, ...parking },
      }));
      setHasChosenCar(false);
      closeCarPicker();
      onParkedCarsChange?.(parkingState.cars.map(candidate => (
        candidate.id === car.id ? { ...candidate, parking } : candidate
      )).filter(candidate => candidate.parking));
      onParkingModeChange(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Parking spot could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const markCarMoved = async car => {
    setIsSaving(true);
    try {
      await clearParkingSpot(getToken, car.id, car.parking.id);
      setParkingState(previous => ({
        ...previous,
        cars: previous.cars.map(candidate => candidate.id === car.id ? { ...candidate, parking: null } : candidate),
        activeParking: previous.activeParking?.carId === car.id ? null : previous.activeParking,
      }));
      onParkingSpotCleared(car.id);
    } catch (error) {
      if (error.cause?.response?.status === 409) {
        const state = await loadParkingState(getToken).catch(() => null);
        if (state) {
          applyParkingState(state);
        }
      }
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  const saveParkingDetails = async (car, changes) => {
    setIsSaving(true);
    try {
      const updated = await updateParkingDetails(getToken, car.id, car.parking.id, changes);

      // A save can finish after the car has moved. Apply its response only to the edited spot.
      const updateCar = candidate => candidate.id === car.id && candidate.parking?.id === car.parking.id
        ? { ...candidate, parking: { ...candidate.parking, ...updated } }
        : candidate;

      setParkingState(previous => ({ ...previous, cars: previous.cars.map(updateCar) }));
      onParkedCarsChange(parkedCars.map(updateCar));
    } catch (error) {
      if ([404, 409].includes(error.cause?.response?.status)) {
        const state = await loadParkingState(getToken).catch(() => null);
        if (state) {
          applyParkingState(state);
        }
      }
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  const previewCurrentLocation = () => {
    if (!location || isSaving) {
      return;
    }
    setActionError(null);
    onPickingParkingLocationChange(false);
    onSelectedParkingLocationChange({
      latitude: location.latitude,
      longitude: location.longitude,
    });
  };

  const cancelParking = () => {
    onParkingModeChange(false);
    closeCarPicker();
    setActionError(null);
  };

  const chooseCar = async car => {
    if (isSaving) {
      return;
    }

    setActionError(null);
    setIsSaving(true);
    try {
      if (car.id !== parkingState?.selectedCarId) {
        await selectParkingCar(getToken, car.id);
        setParkingState(previous => ({ ...previous, selectedCarId: car.id }));
      }
      setHasChosenCar(true);
      startParking();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Car selection could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const controlClearance = Platform.OS === 'web' && width < 640 ? { right: 80 } : null;
  const measureParkingPanel = onParkingPanelHeightChange
    ? event => onParkingPanelHeightChange(event.nativeEvent.layout.height)
    : undefined;

  if (!parkingState && !loadError && !parkedCars.length) {
    return (
      <View onLayout={measureParkingPanel} style={[styles.panel, styles.loadingPanel, { bottom: insets.bottom + 12 }]}>
        <ParkingLoader compact label="Loading parking information" />
      </View>
    );
  }

  if (finderVisible) {
    return (
      <Motion.View
        entering={reduceMotion ? undefined : finderEnter}
        exiting={reduceMotion ? undefined : finderExit}
        onLayout={measureParkingPanel}
        style={[styles.panel, controlClearance, {
          maxHeight: Platform.OS === 'web'
            ? height - insets.top - insets.bottom - 24
            : Math.min(height * 0.45, height - keyboardHeight - insets.top - 24),
          bottom: Math.max(insets.bottom, keyboardHeight) + 12,
        }]}
      >
        <FindParkedCar
          cars={parkedCars}
          key={focusedParkedCar?.id ?? 'list'}
          carId={focusedParkedCar?.id}
          onShowCars={() => {
            onParkedCarSelect(null);
            setShowParkedList(true);
          }}
          isSaving={isSaving}
          isCached={isCachedParking}
          onRetry={loadError ? () => {
            setLoadError(null);
            setLoadAttempts(attempt => attempt + 1);
          } : undefined}
          onCarMoved={markCarMoved}
          onDetailsSave={saveParkingDetails}
          onCarSelect={onParkedCarSelect}
          onClose={() => {
            setShowParkedList(false);
            onParkedCarSelect(null);
          }}
        />
      </Motion.View>
    );
  }

  if (isParkingMode) {
    const content = (
      <ParkingPanelScrollView contentContainerStyle={styles.content}>
        {loadError ? <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text> : null}
            <View style={[styles.row, styles.parkingHeader]}>
              <View style={styles.parkingTitleGroup}>
                <Text style={styles.heading}>{selectedCar ? `Parking ${selectedCarName}` : 'Choose a spot'}</Text>
                <Text numberOfLines={1} style={styles.mutedText}>
                  Near {parkingOrigin?.label || 'your location'}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Cancel parking"
                accessibilityRole="button"
                disabled={isSaving}
                onPress={cancelParking}
                hitSlop={10}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>×</Text>
              </Pressable>
            </View>
            {(!renderParkingPanel || (!selectedParkingSign && !selectedParkingLocation && !isPickingParkingLocation)) && (
            <View style={styles.signLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.noParkingDot]} />
                <Text style={styles.legendText}>No parking</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.noStandingDot]} />
                <Text style={styles.legendText}>No standing</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.otherSignDot]} />
                <Text style={styles.legendText}>Other</Text>
              </View>
            </View>
            )}
            {isPickingParkingLocation ? (
              <View style={styles.mapPickingHeader}>
                <Text style={[styles.mutedText, styles.mapPickingHint]}>
                  Tap the map where you parked, then confirm the location.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onPickingParkingLocationChange(false);
                    onSelectedParkingLocationChange(null);
                  }}
                  style={({ pressed }) => [
                    styles.backToSignsButton,
                    pressed && styles.backToSignsButtonPressed,
                  ]}
                >
                  <Text style={styles.backToSignsButtonText}>Back to parking signs</Text>
                </Pressable>
              </View>
            ) : parkingSearchCenter?.zoom < minimumParkingSearchZoom ? (
              <Text style={styles.mutedText}>Zoom in to load parking signs</Text>
            ) : null}
            {selectedParkingSign || selectedParkingLocation ? (
              <View style={styles.noteField}>
                <Text style={styles.mutedText}>Optional note</Text>
                <TextInput
                  accessibilityLabel="Optional parking note"
                  editable={!isSaving}
                  maxLength={parkingNoteLimit}
                  onChangeText={setParkingNote}
                  value={parkingNote}
                  style={styles.noteInput}
                />
              </View>
            ) : null}
            {selectedParkingSign ? (
              <View style={styles.selectedSign}>
                <View style={styles.row}>
                  <Pressable
                    accessibilityLabel="Back to parking options"
                    accessibilityRole="button"
                    disabled={isSaving}
                    hitSlop={8}
                    onPress={() => {
                      onParkingSignSelect(null);
                      setActionError(null);
                    }}
                    style={styles.signBackButton}
                  >
                    <Text style={styles.signBackButtonText}>‹</Text>
                  </Pressable>
                  <View style={styles.signDetails}>
                    <Text style={styles.signStreet}>{selectedParkingSign.street}</Text>
                    {sideNames[selectedParkingSign.sideOfStreet] ? (
                      <Text style={styles.mutedText}>{sideNames[selectedParkingSign.sideOfStreet]}</Text>
                    ) : null}
                  </View>
                </View>
                {selectedParkingSign.id && <ReportSign key={selectedParkingSign.id} sign={selectedParkingSign} getToken={getToken} />}
                {!isLoadingSign && !selectedParkingSign.detailsError && selectedParkingSign.reminder ? (
                  <ParkingReminderOptions
                    reminder={selectedParkingSign.reminder}
                    enabled={reminderSignId === selectedParkingSign.id}
                    disabled={isSaving}
                    onChange={enabled => setReminderSignId(enabled ? selectedParkingSign.id : null)}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={!canConfirmSign}
                  onPress={() => void finishParking(selectedParkingSign, {
                    latitude: selectedParkingSign.latitude,
                    longitude: selectedParkingSign.longitude,
                  })}
                  style={[styles.primaryButton, !canConfirmSign && styles.disabledButton]}
                >
                  <Text style={[styles.primaryButtonText, styles.confirmParkingText]}>
                    {isSaving
                      ? 'Saving…'
                      : isLoadingSign
                        ? 'Loading rules'
                        : selectedParkingSign.detailsError
                          ? 'Rules unavailable'
                          : confirmParkingLabel}
                  </Text>
                </Pressable>
                {isLoadingSign ? (
                  <ParkingLoader compact label="Loading sign rules" />
                ) : null}
                {selectedParkingSign.signs?.length ? (
                  <View style={styles.signRules}>
                    <Text style={styles.signRulesHeading}>
                      Sign rules · {selectedParkingSign.signs.length}
                    </Text>
                    <RulesList
                      {...(Platform.OS !== 'web' && { nestedScrollEnabled: true, showsVerticalScrollIndicator: true })}
                      style={styles.signRulesScroll}
                    >
                      {selectedParkingSign.signs.map((sign, index) => (
                        <View key={`${sign.id}-${index}`} style={styles.signRule}>
                          <Text style={styles.signRuleNumber}>{index + 1}</Text>
                          <Text selectable style={styles.signRuleText}>
                            {sign.description || sign.code}{'\n'}{describeRule(sign.rule)}
                          </Text>
                        </View>
                      ))}
                    </RulesList>
                  </View>
                ) : null}
              </View>
            ) : null}
            {!selectedParkingSign && !selectedParkingLocation ? (
              <Pressable
                accessibilityRole="button"
                disabled={isSaving || !location}
                onPress={previewCurrentLocation}
                style={({ pressed }) => [
                  styles.locationOption,
                  styles.currentLocationOption,
                  pressed && styles.currentLocationOptionPressed,
                  (isSaving || !location) && styles.disabledButton,
                ]}
              >
                <View style={[styles.locationOptionIcon, styles.currentLocationIcon]}>
                  <Text style={styles.currentLocationIconText}>◎</Text>
                </View>
                <View style={styles.locationOptionCopy}>
                  <Text style={styles.currentLocationTitle}>Use my current location</Text>
                  <Text style={styles.currentLocationSubtitle}>Preview the pin before saving</Text>
                </View>
                <Text style={styles.currentLocationArrow}>›</Text>
              </Pressable>
            ) : null}
            {!selectedParkingSign && (!renderParkingPanel || !isPickingParkingLocation) && (selectedParkingLocation ? (
              <View style={styles.manualParkingChoice}>
                <View style={styles.selectedLocationSummary}>
                  <View style={styles.selectedLocationIcon}>
                    <Text style={styles.selectedLocationIconText}>⌖</Text>
                  </View>
                  <View style={styles.locationOptionCopy}>
                    <Text style={styles.selectedLocationTitle}>Confirm parking pin</Text>
                  </View>
                </View>
                <View style={[styles.row, styles.manualParkingActions]}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSaving}
                    onPress={() => {
                      onSelectedParkingLocationChange(null);
                      onPickingParkingLocationChange(true);
                    }}
                    style={({ pressed }) => [
                      styles.changeLocationButton,
                      pressed && styles.changeLocationButtonPressed,
                      isSaving && styles.disabledButton,
                    ]}
                  >
                    <Text style={styles.changeLocationButtonText}>Move pin</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!selectedCar || isSaving}
                    onPress={() => void finishParking(null, selectedParkingLocation)}
                    style={({ pressed }) => [
                      styles.confirmParkingButton,
                      pressed && styles.confirmParkingButtonPressed,
                      (!selectedCar || isSaving) && styles.disabledButton,
                    ]}
                  >
                    <Text style={[styles.primaryButtonText, styles.confirmParkingText]}>
                      {isSaving ? 'Saving…' : confirmParkingLabel}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={() => {
                  onSelectedParkingLocationChange(null);
                  onPickingParkingLocationChange(true);
                  onParkingSignSelect(null);
                }}
                style={({ pressed }) => [
                  styles.locationOption,
                  styles.mapLocationOption,
                  isPickingParkingLocation && styles.mapLocationOptionActive,
                  pressed && styles.mapLocationOptionPressed,
                  isSaving && styles.disabledButton,
                ]}
              >
                <View style={[styles.locationOptionIcon, styles.mapLocationIcon]}>
                  <Text style={styles.mapLocationIconText}>⌖</Text>
                </View>
                <View style={styles.locationOptionCopy}>
                  <Text style={styles.mapLocationTitle}>
                    {isPickingParkingLocation ? 'Tap the map to choose' : 'Choose on the map'}
                  </Text>
                  <Text style={styles.mapLocationSubtitle}>
                    {isPickingParkingLocation ? 'Select where you parked' : 'Pick a different spot'}
                  </Text>
                </View>
                <Text style={styles.mapLocationArrow}>›</Text>
              </Pressable>
            ))}
            {actionError ? <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text> : null}
      </ParkingPanelScrollView>
    );
    if (renderParkingPanel) return renderParkingPanel(content);
    return (
      <View onLayout={measureParkingPanel} style={[styles.panel, { bottom: insets.bottom + 12 }]}>
        {content}
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={[styles.collapsedPanel, controlClearance, { bottom: insets.bottom + 12 }]}>
      {loadError ? <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text> : null}
      <View pointerEvents="box-none" style={styles.collapsedContent}>
        {parkingNotice ? (
          <View style={styles.notice}>
            <Text accessibilityRole="alert" style={styles.noticeText}>{parkingNotice}</Text>
            <Pressable accessibilityRole="button" onPress={() => setParkingNotice(null)}>
              <Text style={styles.noticeText}>Dismiss</Text>
            </Pressable>
          </View>
        ) : null}
        <View pointerEvents="box-none" style={[styles.row, styles.collapsedRow]}>
          <View pointerEvents="box-none" style={styles.parkControls}>
            <Animated.View
              pointerEvents={isCarPickerOpen ? 'auto' : 'none'}
              style={[
                styles.carPicker,
                {
                  height: pickerHeight,
                  marginBottom: pickerHeight.interpolate({
                    inputRange: [0, Math.min(32, maxPickerHeight)],
                    outputRange: [0, 8],
                    extrapolate: 'clamp',
                  }),
                  opacity: pickerHeight.interpolate({
                    inputRange: [0, Math.min(32, maxPickerHeight)],
                    outputRange: [0, 1],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.carListScroll}
                contentContainerStyle={styles.carPickerContent}
              >
                {cars.map(car => (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSaving}
                    key={car.id}
                    onPress={() => void chooseCar(car)}
                    style={({ pressed }) => [styles.carOption, pressed && styles.carOptionPressed]}
                  >
                    <Text numberOfLines={1} style={styles.carOptionName}>{getCarName(car)}</Text>
                    {car.id === parkingState?.selectedCarId ? (
                      <Text style={styles.selectedCheck}>✓</Text>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            </Animated.View>
            <Pressable
              onLayout={measureParkingPanel}
              accessibilityRole="button"
              accessibilityLabel={needsCar ? (carsPanelOpen ? 'Close Add car' : 'Add car') : hasChosenCar ? `Park with ${getCarName(displayCar)}` : 'Choose a car to park'}
              accessibilityState={{ expanded: needsCar ? carsPanelOpen : isCarPickerOpen, disabled: isSaving || isCachedParking }}
              disabled={isSaving || isCachedParking}
              onPress={() => {
                setActionError(null);
                if (needsCar) return onOpenProfile();
                setIsCarPickerOpen(open => !open);
              }}
              style={({ pressed }) => [
                styles.parkButton,
                (isSaving || isCachedParking) && styles.disabledButton,
                pressed && styles.pressedButton,
              ]}
            >
              <Text numberOfLines={1} style={styles.primaryButtonText}>
                {needsCar ? '\uFF0B Add car' : hasChosenCar && displayCar ? getCarName(displayCar) : 'Park'}
              </Text>
            </Pressable>
          </View>
          {parkedCars.length ? (
            <Pressable
              accessibilityRole="button"
              disabled={isSaving}
              onPress={() => {
                closeCarPicker();
                if (parkedCars.length === 1) onParkedCarSelect(parkedCars[0].id);
                else setShowParkedList(true);
              }}
              style={({ pressed }) => [
                styles.findCarButton,
                pressed && styles.carOptionPressed,
                isSaving && styles.disabledButton,
              ]}
            >
              <Text style={styles.findCarLabel}>Find my car</Text>
            </Pressable>
          ) : null}
        </View>
        {actionError ? <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: Platform.OS === 'web' ? 12 : 16,
    right: 16,
    alignSelf: Platform.OS === 'web' ? 'flex-start' : 'center',
    maxWidth: 480,
    maxHeight: '34%',
    borderRadius: 20,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  collapsedPanel: {
    position: 'absolute',
    left: 12,
    right: 12,
  },
  notice: {
    alignSelf: 'center', maxWidth: 480, padding: 12, borderRadius: 12,
    backgroundColor: '#fff7ed', flexDirection: 'row', gap: 12,
  },
  noticeText: { color: '#9a3412', fontWeight: '600', flexShrink: 1 },
  collapsedContent: {
    alignItems: 'center',
    padding: 0,
    gap: 8,
  },
  loadingPanel: {
    alignItems: 'center',
    padding: 16,
  },
  content: {
    padding: Platform.OS === 'web' ? 16 : 14,
    gap: 10,
  },
  noteField: {
    gap: 4,
  },
  noteInput: {
    minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: '#d1d5db',
    borderRadius: 12, color: '#111827',
  },
  parkingHeader: {
    justifyContent: 'space-between',
  },
  parkingTitleGroup: {
    flex: 1,
    gap: 2,
  },
  signLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 2,
  },
  mapPickingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mapPickingHint: {
    flex: 1,
  },
  backToSignsButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
  },
  backToSignsButtonPressed: {
    backgroundColor: '#dbeafe',
  },
  backToSignsButtonText: {
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '700',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  noParkingDot: {
    backgroundColor: '#eab308',
  },
  noStandingDot: {
    backgroundColor: '#dc2626',
  },
  otherSignDot: {
    backgroundColor: '#2563eb',
  },
  legendText: {
    color: '#6b7280',
    fontSize: 11,
    fontWeight: '500',
  },
  cancelButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: '#f3f4f6',
  },
  cancelButtonText: {
    color: '#4b5563',
    fontSize: 24,
    fontWeight: '400',
    lineHeight: 26,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  collapsedRow: {
    width: '100%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  parkControls: {
    width: 190,
    flexShrink: 1,
  },
  findCarButton: {
    minHeight: 56,
    flexShrink: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 28,
    backgroundColor: '#ffffff',
  },
  findCarLabel: {
    color: '#1d4ed8',
    fontSize: 14,
    fontWeight: '700',
  },
  carPicker: {
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  carPickerContent: {
    padding: carPickerPadding,
    gap: carOptionGap,
  },
  carListScroll: {
    flex: 1,
  },
  carOption: {
    minHeight: carOptionHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
  },
  carOptionPressed: {
    backgroundColor: '#eff6ff',
  },
  carOptionName: {
    flex: 1,
    color: '#111827',
    fontSize: 15,
    fontWeight: '600',
  },
  selectedCheck: {
    color: '#2563eb',
    fontSize: 18,
    fontWeight: '700',
  },
  parkButton: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
    borderRadius: 28,
    backgroundColor: '#2563eb',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 6,
  },
  heading: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  mutedText: {
    color: '#6b7280',
    fontSize: 12,
    lineHeight: 17,
  },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 76,
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: '#2563eb',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  pressedButton: {
    backgroundColor: '#1d4ed8',
  },
  disabledButton: {
    opacity: 0.5,
  },
  cancelText: {
    color: '#4b5563',
    fontSize: 13,
    fontWeight: '600',
  },
  selectedSign: {
    gap: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d1d5db',
  },
  signDetails: {
    flex: 1,
    gap: 2,
  },
  signBackButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
  },
  signBackButtonText: {
    color: '#374151',
    fontSize: 28,
    lineHeight: 30,
    marginTop: -3,
  },
  signStreet: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
  },
  signRules: {
    gap: 6,
    paddingTop: 2,
  },
  signRulesScroll: {
    maxHeight: Platform.OS === 'web' ? undefined : 150,
  },
  signRulesHeading: {
    color: '#6b7280',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  signRule: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
  },
  signRuleNumber: {
    minWidth: 18,
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '700',
  },
  signRuleText: {
    flex: 1,
    color: '#374151',
    fontSize: 12,
    lineHeight: 18,
  },
  locationOption: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
  },
  currentLocationOption: {
    backgroundColor: '#2563eb',
    shadowColor: '#1e40af',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  currentLocationOptionPressed: {
    backgroundColor: '#1d4ed8',
  },
  locationOptionIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  currentLocationIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.17)',
  },
  currentLocationIconText: {
    color: '#ffffff',
    fontSize: 24,
    lineHeight: 28,
  },
  locationOptionCopy: {
    flex: 1,
    gap: 2,
  },
  currentLocationTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  currentLocationSubtitle: {
    color: '#dbeafe',
    fontSize: 12,
  },
  currentLocationArrow: {
    color: '#ffffff',
    fontSize: 24,
    lineHeight: 26,
  },
  mapLocationOption: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
  },
  mapLocationOptionActive: {
    borderColor: '#2563eb',
    backgroundColor: '#dbeafe',
  },
  mapLocationOptionPressed: {
    backgroundColor: '#dbeafe',
  },
  mapLocationIcon: {
    backgroundColor: '#dbeafe',
  },
  mapLocationIconText: {
    color: '#1d4ed8',
    fontSize: 23,
    lineHeight: 27,
  },
  mapLocationTitle: {
    color: '#1e3a8a',
    fontSize: 14,
    fontWeight: '700',
  },
  mapLocationSubtitle: {
    color: '#4b5563',
    fontSize: 12,
  },
  mapLocationArrow: {
    color: '#2563eb',
    fontSize: 24,
    lineHeight: 26,
  },
  manualParkingChoice: {
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 16,
    backgroundColor: '#f8fbff',
  },
  selectedLocationSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedLocationIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#dbeafe',
  },
  selectedLocationIconText: {
    color: '#1d4ed8',
    fontSize: 22,
    lineHeight: 26,
  },
  selectedLocationTitle: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
  },
  manualParkingActions: {
    alignItems: 'stretch',
    gap: 8,
  },
  changeLocationButton: {
    minHeight: 44,
    maxWidth: '40%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  changeLocationButtonPressed: {
    backgroundColor: '#eff6ff',
  },
  changeLocationButtonText: {
    color: '#1d4ed8',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  confirmParkingButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#2563eb',
  },
  confirmParkingButtonPressed: {
    backgroundColor: '#1d4ed8',
  },
  confirmParkingText: {
    paddingVertical: 8,
    textAlign: 'center',
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 12,
  },
});
