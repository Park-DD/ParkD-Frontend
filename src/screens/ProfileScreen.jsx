import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createCar,
  deleteCar as deleteCarRequest,
  getCarImageUrl,
  loadParkingState,
  selectParkingCar,
  updateCar,
} from '../lib/parkingApi';

const carPlaceholderImage = require('../../assets/images/Minimalist Front-Facing Car Icon.png');
const emptyCar = { name: '', make: '', model: '', color: '' };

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

export default function ProfileScreen({ userId, getToken, onBack, onCarDeleted }) {
  const insets = useSafeAreaInsets();
  const [parkingState, setParkingState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formCar, setFormCar] = useState(null);
  const [editingCarId, setEditingCarId] = useState(null);
  const [pendingDeleteCarId, setPendingDeleteCarId] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [imageToken, setImageToken] = useState(null);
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
      }
    }).catch(error => {
      if (isMounted) {
        setLoadError(error instanceof Error ? error.message : 'Profile could not be loaded.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!parkingState?.cars.some(car => car.imagePath)) {
      return undefined;
    }

    let isMounted = true;
    getTokenRef.current().then(token => {
      if (isMounted) {
        setImageToken(token);
      }
    }).catch(error => {
      if (isMounted) {
        setActionError(error instanceof Error ? error.message : 'Car photos could not be loaded.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [parkingState?.cars]);

  const updateForm = (key, value) => {
    setFormCar(previous => ({ ...previous, [key]: value }));
  };

  const beginAdd = () => {
    setEditingCarId(null);
    setFormCar(emptyCar);
    setPhoto(null);
    setActionError(null);
  };

  const beginEdit = car => {
    setEditingCarId(car.id);
    setFormCar({
      name: car.name,
      make: car.make,
      model: car.model,
      color: car.color || '',
    });
    setPhoto(null);
    setActionError(null);
  };

  const choosePhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setActionError('Photo library access was not granted.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled) {
        setPhoto(result.assets[0]);
        setActionError(null);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Photo could not be selected.');
    }
  };

  const saveCar = async () => {
    if (!formCar || !formCar.make.trim() || !formCar.model.trim() || isSaving) {
      return;
    }

    setIsSaving(true);
    setActionError(null);
    try {
      // Reuse the same form for create and edit; the API returns the persisted car in both cases.
      const car = editingCarId
        ? await updateCar(getToken, editingCarId, {
            name: formCar.name.trim(),
            make: formCar.make.trim(),
            model: formCar.model.trim(),
            color: formCar.color.trim(),
          }, photo)
        : await createCar(getToken, {
            name: formCar.name.trim(),
            make: formCar.make.trim(),
            model: formCar.model.trim(),
            color: formCar.color.trim(),
          }, photo);

      setParkingState(previous => ({
        ...previous,
        cars: editingCarId
          ? previous.cars.map(existing => existing.id === car.id ? car : existing)
          : [...previous.cars, car],
        selectedCarId: editingCarId ? previous.selectedCarId : car.id,
      }));
      setFormCar(null);
      setEditingCarId(null);
      setPhoto(null);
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

  if (!parkingState && !loadError) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator accessibilityLabel="Loading profile" />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBack} hitSlop={10}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Cars</Text>
        <View style={styles.headerSpacer} />
      </View>

      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {parkingState ? (
            <>
          {!formCar ? (
            <>
              {parkingState.cars.map(car => {
                const isSelected = car.id === parkingState.selectedCarId;
                return (
                  <View key={car.id} style={[styles.carCard, isSelected && styles.carCardSelected]}>
                    {car.imagePath && imageToken ? (
                      <Image
                        accessibilityLabel={`${car.name} photo`}
                        source={{
                          uri: getCarImageUrl(car.imagePath),
                          headers: { Authorization: `Bearer ${imageToken}` },
                        }}
                        style={styles.carImage}
                      />
                    ) : (
                      <View style={[styles.carImage, styles.imagePlaceholder]}>
                        <Image
                          accessibilityLabel="Car illustration"
                          resizeMode="contain"
                          source={carPlaceholderImage}
                          style={styles.carPlaceholderImage}
                        />
                      </View>
                    )}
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
              <Pressable accessibilityRole="button" onPress={beginAdd} style={styles.addButton}>
                <Text style={styles.addText}>＋ Add car</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.form}>
              <Text style={styles.formTitle}>{editingCarId ? 'Edit car' : 'Add car'}</Text>
              <TextInput
                accessibilityLabel="Car name"
                autoCapitalize="words"
                onChangeText={value => updateForm('name', value)}
                placeholder="Name"
                style={styles.input}
                value={formCar.name}
              />
              <TextInput
                accessibilityLabel="Car make"
                autoCapitalize="words"
                onChangeText={value => updateForm('make', value)}
                placeholder="Make"
                style={styles.input}
                value={formCar.make}
              />
              <TextInput
                accessibilityLabel="Car model"
                autoCapitalize="words"
                onChangeText={value => updateForm('model', value)}
                placeholder="Model"
                style={styles.input}
                value={formCar.model}
              />
              <TextInput
                accessibilityLabel="Car color"
                autoCapitalize="words"
                onChangeText={value => updateForm('color', value)}
                placeholder="Color"
                style={styles.input}
                value={formCar.color}
              />
              <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.photoButton}>
                <Text style={styles.editText}>{photo ? 'Change photo' : 'Car photo'}</Text>
              </Pressable>
              {photo ? <Image source={{ uri: photo.uri }} style={styles.photoPreview} /> : null}
              {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
              <View style={styles.formActions}>
                <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => setFormCar(null)} style={styles.cancelButton}>
                  <Text style={styles.editText}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={!formCar.make.trim() || !formCar.model.trim() || isSaving}
                  onPress={() => void saveCar()}
                  style={[styles.saveButton, (!formCar.make.trim() || !formCar.model.trim() || isSaving) && styles.disabled]}
                >
                  <Text style={styles.saveText}>{isSaving ? 'Saving…' : 'Save'}</Text>
                </Pressable>
              </View>
            </View>
          )}
          {!formCar && actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
            </>
          ) : null}
      </ScrollView>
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
    color: '#111827',
    fontSize: 34,
    lineHeight: 38,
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
  content: {
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
  },
  carCard: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  carCardSelected: {
    borderColor: '#93c5fd',
  },
  carImage: {
    width: 84,
    height: 84,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
  },
  imagePlaceholder: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef2f7',
  },
  carPlaceholderImage: {
    width: 82,
    height: 68,
    tintColor: '#334155',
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
    width: 38,
    height: 40,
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
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#93c5fd',
    borderRadius: 16,
    backgroundColor: '#eff6ff',
  },
  addText: {
    color: '#1d4ed8',
    fontSize: 15,
    fontWeight: '700',
  },
  form: {
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#ffffff',
  },
  formTitle: {
    color: '#111827',
    fontSize: 19,
    fontWeight: '700',
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    color: '#111827',
    fontSize: 15,
  },
  photoButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  photoPreview: {
    width: 120,
    height: 90,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  cancelButton: {
    padding: 12,
  },
  saveButton: {
    minWidth: 88,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#2563eb',
  },
  saveText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
  error: {
    color: '#b91c1c',
    fontSize: 13,
  },
});
