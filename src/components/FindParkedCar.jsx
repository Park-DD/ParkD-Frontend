import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openURL } from 'expo-linking';

function carName(car) {
  return car.name || [car.make, car.model].filter(Boolean).join(' ') || 'Parked car';
}

export default function FindParkedCar({ cars, carId, isSaving, onCarMoved, onCarSelect, onClose }) {
  const [directionsErrorCarId, setDirectionsErrorCarId] = useState(null);
  const [confirmingSpotId, setConfirmingSpotId] = useState(null);
  const [moveError, setMoveError] = useState(null);
  const car = cars.find(candidate => candidate.id === carId);
  if (!car) {
    return null;
  }
  const { parkedAt, location, sign } = car.parking;
  const isConfirmingMove = confirmingSpotId === car.parking.id;
  const savedDate = new Date(parkedAt);
  const savedTime = Number.isNaN(savedDate.getTime())
    ? null
    : savedDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  const openWalkingDirections = async () => {
    setDirectionsErrorCarId(null);
    const destination = encodeURIComponent(`${location.latitude},${location.longitude}`);
    try {
      await openURL(`https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=walking`);
    } catch {
      setDirectionsErrorCarId(car.id);
    }
  };

  const confirmMove = async () => {
    setMoveError(null);
    try {
      await onCarMoved(car);
    } catch (error) {
      setMoveError({
        carId: car.id,
        message: error instanceof Error ? error.message : 'Couldn’t clear the saved spot. Try again.',
      });
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.details}>
          <Text accessibilityRole="header" style={styles.title}>Find my car</Text>
          <Text style={styles.carName}>{carName(car)}</Text>
          {savedTime ? <Text style={styles.detail}>Parked {savedTime}</Text> : null}
          {sign?.street ? <Text style={styles.detail}>{sign.street}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" disabled={isSaving} onPress={onClose} style={styles.close}>
          <Text style={styles.closeLabel}>Close</Text>
        </Pressable>
      </View>
      {cars.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carList}>
          {cars.map(candidate => (
            <Pressable
              key={candidate.id}
              accessibilityRole="button"
              accessibilityState={{ selected: candidate.id === car.id }}
              disabled={isSaving}
              onPress={() => {
                setDirectionsErrorCarId(null);
                setConfirmingSpotId(null);
                setMoveError(null);
                onCarSelect(candidate.id);
              }}
              style={[styles.carChoice, candidate.id === car.id && styles.activeChoice]}
            >
              <Text numberOfLines={1} style={styles.carChoiceLabel}>{carName(candidate)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void openWalkingDirections()}
        style={({ pressed }) => [styles.directions, pressed && styles.directionsPressed]}
      >
        <Text style={styles.directionsLabel}>Walking directions</Text>
      </Pressable>
      {directionsErrorCarId === car.id ? (
        <Text accessibilityRole="alert" style={styles.error}>Couldn’t open walking directions. Try again.</Text>
      ) : null}
      {car.parking.id ? (
        <View style={styles.moveActions}>
          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={isConfirmingMove ? () => void confirmMove() : () => setConfirmingSpotId(car.parking.id)}
            style={styles.moveButton}
          >
            <Text style={styles.moveLabel}>
              {isConfirmingMove && isSaving ? 'Clearing spot…' : isConfirmingMove ? `Clear saved spot for ${carName(car)}` : 'I moved my car'}
            </Text>
          </Pressable>
          {isConfirmingMove ? (
            <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => {
              setConfirmingSpotId(null);
              setMoveError(null);
            }} style={styles.close}>
              <Text style={styles.closeLabel}>Cancel</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {moveError?.carId === car.id ? (
        <Text accessibilityRole="alert" style={styles.error}>{moveError.message}</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  content: { padding: 14, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  details: { flex: 1, gap: 3 },
  title: { color: '#111827', fontSize: 17, fontWeight: '700' },
  carName: { color: '#1f2937', fontSize: 15, fontWeight: '600' },
  detail: { color: '#4b5563', fontSize: 13 },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, backgroundColor: '#f3f4f6' },
  closeLabel: { color: '#374151', fontWeight: '600' },
  carList: { gap: 8 },
  carChoice: {
    minHeight: 44, maxWidth: 180, paddingHorizontal: 12, justifyContent: 'center',
    borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12,
  },
  activeChoice: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  carChoiceLabel: { color: '#1e3a8a', fontWeight: '600' },
  directions: {
    minHeight: 46, alignItems: 'center', justifyContent: 'center',
    padding: 10, borderRadius: 13, backgroundColor: '#2563eb',
  },
  directionsPressed: { backgroundColor: '#1d4ed8' },
  directionsLabel: { color: '#ffffff', fontWeight: '700', textAlign: 'center' },
  moveActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moveButton: {
    flex: 1, minHeight: 44, padding: 8, justifyContent: 'center', borderRadius: 12, backgroundColor: '#fef2f2',
  },
  moveLabel: { color: '#991b1b', fontWeight: '700', textAlign: 'center' },
  error: { color: '#b91c1c', fontSize: 13 },
});
