import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  getCarImageUrl,
  loadParkingState,
  selectParkingCar,
  updateCar,
} from '../lib/parkingApi';

const carPlaceholderImage = require('../../assets/images/Minimalist Front-Facing Car Icon.png');
const emptyCar = { name: '', make: '', model: '', color: '' };

export default function ProfileScreen({ userId, getToken, onBack }) {
  const insets = useSafeAreaInsets();
  const [parkingState, setParkingState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formCar, setFormCar] = useState(null);
  const [editingCarId, setEditingCarId] = useState(null);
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
                    <Pressable
                      accessibilityRole="button"
                      disabled={isSaving}
                      onPress={() => beginEdit(car)}
                      style={styles.editButton}
                    >
                      <Text style={styles.editText}>Edit</Text>
                    </Pressable>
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
  editButton: {
    padding: 10,
  },
  editText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '600',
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
