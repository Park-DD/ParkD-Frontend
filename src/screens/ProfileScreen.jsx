import ParkingLoader from '../components/ParkingLoader';
import { CarColorPicker } from '../components/CarColorPicker';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createCar,
  deleteCar as deleteCarRequest,
  loadParkingState,
  selectParkingCar,
  updateCar,
} from '../lib/parkingApi';

const emptyCar = { name: '', make: '', model: '', color: 'Blue' };
const placeholderColor = '#6b7280';
const carFormSections = [
  {
    title: 'Car details',
    fields: [
      { key: 'name', label: 'Nickname', hint: 'e.g., Scarlett', accessibilityLabel: 'Car nickname, required' },
    ],
  },
  {
    title: 'Vehicle',
    includesColor: true,
    fields: [
      { key: 'make', label: 'Make', hint: 'e.g., Honda', accessibilityLabel: 'Car make' },
      { key: 'model', label: 'Model', hint: 'e.g., Civic', accessibilityLabel: 'Car model' },
    ],
  },
];

function nicknameKey(value) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function PencilIcon() {
  return (
    <View style={styles.pencilIcon} accessibilityElementsHidden>
      <View style={styles.pencilShaft} />
      <View style={styles.pencilTip} />
    </View>
  );
}

function TrashIcon() {
  return (
    <View style={styles.trashIcon} accessibilityElementsHidden>
      <View style={styles.trashHandle} />
      <View style={styles.trashLid} />
      <View style={styles.trashBody}>
        <View style={styles.trashGroove} />
        <View style={styles.trashGroove} />
        <View style={styles.trashGroove} />
      </View>
    </View>
  );
}

export default function ProfileScreen({ addWhenEmpty, userId, getToken, onBack, onCarDeleted, onCarSaved, onReady }) {
  const insets = useSafeAreaInsets();
  const [parkingState, setParkingState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formCar, setFormCar] = useState(null);
  const [editingCarId, setEditingCarId] = useState(null);
  const [pendingDeleteCarId, setPendingDeleteCarId] = useState(null);
  const getTokenRef = useRef(getToken);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    let isMounted = true;
    // This screen can close while the request is in flight; avoid setting state after unmount.
    loadParkingState(() => getTokenRef.current()).then(state => {
      if (isMounted) {
        setParkingState(state);
        if (addWhenEmpty && !state.cars.length) setFormCar(emptyCar);
      }
    }).catch(error => {
      if (isMounted) {
        setLoadError(error instanceof Error ? error.message : 'Profile could not be loaded.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [addWhenEmpty, userId]);

  const loaded = Boolean(parkingState || loadError);
  useEffect(() => {
    if (!loaded || !onReady) return;
    // Give the hidden list, empty form or error a layout pass before sliding in.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(onReady);
    });
    return () => cancelAnimationFrame(frame);
  }, [loaded, onReady]);

  const updateForm = (key, value) => {
    setActionError(null);
    setFormCar(previous => ({ ...previous, [key]: value }));
  };

  const beginAdd = () => {
    setEditingCarId(null);
    setFormCar(emptyCar);
    setActionError(null);
  };

  const beginEdit = car => {
    setEditingCarId(car.id);
    setFormCar({
      name: car.name,
      make: car.make,
      model: car.model,
      color: car.color || 'Blue',
    });
    setActionError(null);
  };

  const nickname = nicknameKey(formCar?.name || '');
  const duplicate = nickname && parkingState?.cars.some(car =>
    car.id !== editingCarId && nicknameKey(car.name || '') === nickname);
  const canSave = Boolean(nickname && !duplicate && formCar.make.trim() && formCar.model.trim() && !isSaving);

  const saveCar = async () => {
    if (!canSave) {
      return;
    }

    setIsSaving(true);
    setActionError(null);
    try {
      // Reuse the same form for create and edit; the API returns the persisted car in both cases.
      const fields = {
        name: formCar.name.trim(), make: formCar.make.trim(),
        model: formCar.model.trim(), color: formCar.color.trim(),
      };
      const car = editingCarId
        ? await updateCar(getToken, editingCarId, fields)
        : await createCar(getToken, fields);

      setParkingState(previous => ({
        ...previous,
        cars: editingCarId
          ? previous.cars.map(existing => existing.id === car.id ? car : existing)
          : [...previous.cars, car],
        selectedCarId: editingCarId ? previous.selectedCarId : car.id,
      }));
      onCarSaved?.();
      setFormCar(null);
      setEditingCarId(null);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Car could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const chooseCar = async carId => {
    if (!parkingState || isSaving || carId === parkingState.selectedCarId) {
      return;
    }
    setIsSaving(true);
    setActionError(null);
    try {
      await selectParkingCar(getToken, carId);
      setParkingState(previous => ({ ...previous, selectedCarId: carId }));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Car selection could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const removeCar = async car => {
    if (isSaving) {
      return;
    }

    setIsSaving(true);
    setActionError(null);
    try {
      await deleteCarRequest(getToken, car.id);
      setParkingState(previous => {
        const remainingCars = previous.cars.filter(existing => existing.id !== car.id);
        const remainingParkedCars = remainingCars.filter(existing => existing.parking);
        return {
          ...previous,
          cars: remainingCars,
          selectedCarId: previous.selectedCarId === car.id ? null : previous.selectedCarId,
          activeParking: previous.activeParking?.carId === car.id
            ? remainingParkedCars[0]?.parking
              ? { carId: remainingParkedCars[0].id, ...remainingParkedCars[0].parking }
              : null
            : previous.activeParking,
        };
      });
      setPendingDeleteCarId(null);
      onCarDeleted?.(car.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Car could not be deleted.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!loaded) {
    if (onReady) return null;
    return (
      <View style={[styles.screen, styles.centered]}>
        <ParkingLoader label="Loading cars" />
      </View>
    );
  }

  if (formCar) {
    return (
      <KeyboardAvoidingView
        key="car-form"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.screen, { paddingTop: 10, paddingBottom: insets.bottom + 12 }]}
      >
        <View style={[styles.header, styles.formWidth]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to cars"
            disabled={isSaving}
            onPress={() => {
              setFormCar(null);
              setActionError(null);
            }}
            style={styles.formBackButton}
          >
            <View style={styles.back} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{editingCarId ? 'Edit car' : 'Add car'}</Text>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, styles.formWidth]}
        >
          {carFormSections.map(section => (
            <View key={section.title} style={styles.formSection}>
              <Text accessibilityRole="header" style={styles.formSectionTitle}>{section.title}</Text>
              <View style={styles.formFieldRow}>
                {section.fields.map(field => (
                  <View key={field.key} style={styles.formField}>
                    <Text style={styles.formFieldLabel}>{field.label}</Text>
                    <TextInput
                      accessibilityLabel={field.accessibilityLabel}
                      maxLength={100}
                      autoCapitalize="words"
                      autoCorrect={false}
                      editable={!isSaving}
                      onChangeText={value => updateForm(field.key, value)}
                      placeholder={field.hint}
                      placeholderTextColor={placeholderColor}
                      style={styles.input}
                      value={formCar[field.key]}
                    />
                  </View>
                ))}
              </View>
              {section.fields[0].key === 'name' && (
                duplicate ? (
                  <Text accessibilityRole="alert" style={styles.error}>You already have a car with that nickname. Choose another.</Text>
                ) : (
                  <Text style={styles.carMeta}>Required. Give each car a different nickname.</Text>
                )
              )}
              {section.includesColor ? (
                <CarColorPicker value={formCar.color} disabled={isSaving} onChange={color => updateForm('color', color)} />
              ) : null}
            </View>
          ))}
        </ScrollView>
        <View style={[styles.formActions, styles.formWidth]}>
          {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={!canSave}
            onPress={() => void saveCar()}
            style={({ pressed }) => [styles.saveButton, !canSave && styles.disabled, pressed && styles.saveButtonPressed]}
          >
            <Text style={styles.saveText}>{isSaving ? 'Saving…' : editingCarId ? 'Save changes' : 'Add car'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View key="car-list" style={[styles.screen, { paddingTop: 10, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close cars" onPress={onBack} style={styles.formBackButton}>
          <View style={styles.back} />
        </Pressable>
        <Text style={styles.title}>Cars</Text>
        <View style={styles.headerSpacer} />
      </View>

      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {parkingState ? (
            <>
              {parkingState.cars.map(car => {
                const isSelected = car.id === parkingState.selectedCarId;
                return (
                  <View key={car.id} style={[styles.carCard, isSelected && styles.carCardSelected]}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                      disabled={isSaving}
                      onPress={() => void chooseCar(car.id)}
                      style={styles.carInfo}
                    >
                      <Text numberOfLines={1} style={styles.carName}>{car.name || `${car.make} ${car.model}`}</Text>
                      <Text style={styles.carMeta}>
                        {[car.color, car.make, car.model].filter(Boolean).join(' · ')}
                      </Text>
                    </Pressable>
                    <View style={styles.cardActions}>
                      <Pressable
                        accessibilityLabel={`Edit ${car.name || `${car.make} ${car.model}`}`}
                        accessibilityRole="button"
                        disabled={isSaving}
                        onPress={() => beginEdit(car)}
                        style={styles.iconButton}
                      >
                        <PencilIcon />
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`Delete ${car.name || `${car.make} ${car.model}`}`}
                        accessibilityRole="button"
                        disabled={isSaving}
                        onPress={() => {
                          setPendingDeleteCarId(current => current === car.id ? null : car.id);
                          setActionError(null);
                        }}
                        style={styles.iconButton}
                      >
                        <TrashIcon />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </>
          ) : null}
      </ScrollView>
      {parkingState && (
        <View style={styles.carActions}>
          <Pressable accessibilityRole="button" onPress={beginAdd} style={styles.addButton}>
            <Text style={styles.addText}>＋ Add car</Text>
          </Pressable>
          {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
        </View>
      )}
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!isSaving) {
            setPendingDeleteCarId(null);
          }
        }}
        presentationStyle="overFullScreen"
        statusBarTranslucent
        transparent
        visible={Boolean(pendingDeleteCarId)}
      >
        <View accessibilityViewIsModal style={styles.deleteOverlay}>
          <Pressable
            accessibilityLabel="Dismiss delete confirmation"
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => setPendingDeleteCarId(null)}
            style={styles.deleteBackdrop}
          />
          <View
            accessibilityRole="alert"
            nativeID="car-delete-confirmation"
            style={styles.deleteConfirmation}
          >
            <View style={styles.deleteIconCircle}>
              <TrashIcon />
            </View>
            <Text style={styles.deleteConfirmationTitle}>Delete this car?</Text>
            <Text style={styles.deleteConfirmationText}>
              Its saved parking location will also be deleted. This can’t be undone.
            </Text>
            <View style={styles.deleteConfirmationActions}>
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={() => setPendingDeleteCarId(null)}
                style={styles.cancelDeleteButton}
              >
                <Text style={styles.cancelDeleteText}>Keep car</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={() => {
                  const car = parkingState.cars.find(candidate => candidate.id === pendingDeleteCarId);
                  if (car) {
                    void removeCar(car);
                  }
                }}
                style={[styles.confirmDeleteButton, isSaving && styles.disabled]}
              >
                <Text style={styles.confirmDeleteText}>{isSaving ? 'Deleting…' : 'Delete car'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 18,
    backgroundColor: '#f8fafc',
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  back: {
    width: 12,
    height: 12,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#111827',
    transform: [{ translateX: 2 }, { rotate: '45deg' }],
  },
  title: {
    flex: 1,
    color: '#111827',
    fontSize: 22,
    fontWeight: '700',
  },
  headerSpacer: {
    width: 30,
  },
  carActions: { gap: 6, paddingTop: 6 },
  content: {
    paddingTop: 8,
    paddingBottom: Platform.OS === 'web' ? 8 : 16,
    gap: Platform.OS === 'web' ? 8 : 12,
  },
  carCard: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  carCardSelected: {
    borderColor: '#93c5fd',
    backgroundColor: '#eff6ff',
  },
  carInfo: {
    flex: 1,
    gap: 4,
  },
  carName: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '700',
  },
  carMeta: {
    color: '#6b7280',
    fontSize: 12,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconButton: {
    width: Platform.OS === 'web' ? 32 : 44,
    height: Platform.OS === 'web' ? 32 : 44,
    transform: [{ scale: 0.85 }],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  editText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '600',
  },
  pencilIcon: {
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-45deg' }],
  },
  pencilShaft: {
    width: 6,
    height: 16,
    borderRadius: 2,
    backgroundColor: '#2563eb',
  },
  pencilTip: {
    position: 'absolute',
    bottom: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderBottomWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#2563eb',
  },
  trashIcon: {
    width: 20,
    height: 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  trashHandle: {
    position: 'absolute',
    top: 0,
    width: 8,
    height: 3,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: '#b91c1c',
  },
  trashLid: {
    position: 'absolute',
    top: 4,
    width: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#b91c1c',
  },
  trashBody: {
    width: 15,
    height: 15,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingTop: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: '#b91c1c',
  },
  trashGroove: {
    width: 1.5,
    height: 8,
    borderRadius: 1,
    backgroundColor: '#ffffff',
  },
  deleteOverlay: {
    flex: 1,
    width: '100%',
    zIndex: 20,
    elevation: 20,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  deleteConfirmation: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 12,
    padding: 22,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
  },
  deleteIconCircle: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: '#fee2e2',
  },
  deleteConfirmationTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
  },
  deleteConfirmationText: {
    color: '#4b5563',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  deleteConfirmationActions: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  cancelDeleteButton: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  cancelDeleteText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
  },
  confirmDeleteButton: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#b91c1c',
  },
  confirmDeleteText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  addButton: {
    alignSelf: 'stretch',
    paddingHorizontal: 14,
    minHeight: Platform.OS === 'web' ? 36 : 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: '#93c5fd',
    borderRadius: 12,
    backgroundColor: '#eff6ff',
  },
  addText: {
    color: '#1d4ed8',
    fontSize: 15,
    fontWeight: '700',
  },
  formWidth: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
  },
  formBackButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
  },
  formSection: {
    gap: Platform.OS === 'web' ? 8 : 14,
    padding: Platform.OS === 'web' ? 12 : 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 18,
    backgroundColor: '#ffffff',
  },
  formSectionTitle: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  formFieldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  formField: {
    flexBasis: 124,
    flexGrow: 1,
    gap: 6,
  },
  formFieldLabel: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    minHeight: Platform.OS === 'web' ? 40 : 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    color: '#111827',
    fontSize: 15,
  },
  formActions: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  saveButton: {
    minHeight: Platform.OS === 'web' ? 38 : 44,
    alignSelf: 'flex-end',
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#2563eb',
  },
  saveButtonPressed: {
    backgroundColor: '#1d4ed8',
  },
  saveText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  error: {
    color: '#b91c1c',
    fontSize: 13,
  },
});
