import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { openURL } from 'expo-linking';
import { parkingNoteLimit } from '../lib/parkingApi';
import ParkingReminderOptions from './ParkingReminderOptions';

function carName(car) {
  return car.name || [car.make, car.model].filter(Boolean).join(' ') || 'Parked car';
}

export default function FindParkedCar({
  cars, carId, isSaving, isCached, onRetry, onCarMoved, onDetailsSave, onCarSelect, onClose,
}) {
  const [directionsErrorCarId, setDirectionsErrorCarId] = useState(null);
  const [confirmingSpotId, setConfirmingSpotId] = useState(null);
  const [moveError, setMoveError] = useState(null);
  const [noteEditor, setNoteEditor] = useState(null);
  const [noteError, setNoteError] = useState(null);
  const [reminderError, setReminderError] = useState(null);
  const car = cars.find(candidate => candidate.id === carId);
  if (!car) {
    return null;
  }
  const { id: spotId, parkedAt, location, sign, note, reminderEnabled } = car.parking;
  const isEditingNote = noteEditor?.spotId === spotId && Boolean(noteEditor);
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

  const saveNote = async () => {
    setNoteError(null);
    try {
      await onDetailsSave(car, { note: noteEditor.draft });
      setNoteEditor(null);
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : 'Couldn’t save the parking note.');
    }
  };

  const changeReminder = async enabled => {
    setReminderError(null);
    try {
      await onDetailsSave(car, { reminderEnabled: enabled });
    } catch (error) {
      setReminderError(error instanceof Error ? error.message : 'Couldn’t update the reminder.');
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.details}>
          <Text accessibilityRole="header" style={styles.title}>Find my car</Text>
          <Text style={styles.carName}>{carName(car)}</Text>
          {savedTime ? <Text style={styles.detail}>Parked {savedTime}</Text> : null}
          {sign?.street ? <Text style={styles.detail}>{sign.street}</Text> : null}
          {isCached ? (
            <Text style={styles.detail}>Saved offline · {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" disabled={isSaving} onPress={onClose} style={styles.close}>
          <Text style={styles.closeLabel}>Close</Text>
        </Pressable>
      </View>
      {isCached && onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.close}>
          <Text style={styles.closeLabel}>Refresh saved spots</Text>
        </Pressable>
      ) : null}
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
                setNoteEditor(null);
                setNoteError(null);
                setReminderError(null);
                onCarSelect(candidate.id);
              }}
              style={[styles.carChoice, candidate.id === car.id && styles.activeChoice]}
            >
              <Text numberOfLines={1} style={styles.carChoiceLabel}>{carName(candidate)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {isEditingNote ? (
        <View style={styles.noteEditor}>
          <TextInput
            accessibilityLabel="Parking note"
            editable={!isSaving}
            maxLength={parkingNoteLimit}
            placeholder="For example, Level 3, blue section"
            value={noteEditor.draft}
            onChangeText={draft => setNoteEditor({ spotId, draft })}
            style={styles.noteInput}
          />
          <View style={styles.moveActions}>
            <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => void saveNote()} style={styles.close}>
              <Text style={styles.closeLabel}>Save note</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => {
              setNoteEditor(null);
              setNoteError(null);
            }} style={styles.close}>
              <Text style={styles.closeLabel}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.noteEditor}>
          {note ? <Text style={styles.detail}>{note}</Text> : null}
          {spotId && !isCached ? (
            <Pressable
              accessibilityRole="button" disabled={isSaving}
              onPress={() => {
                setNoteError(null);
                setConfirmingSpotId(null);
                setNoteEditor({ spotId, draft: note || '' });
              }}
              style={styles.close}
            >
              <Text style={styles.closeLabel}>{note ? 'Edit parking note' : 'Add parking note'}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {noteError ? <Text accessibilityRole="alert" style={styles.error}>{noteError}</Text> : null}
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
      {sign && spotId && !isCached ? (
        <ParkingReminderOptions
          reminder={sign.reminder}
          enabled={Boolean(reminderEnabled)}
          disabled={isSaving}
          onChange={enabled => void changeReminder(enabled)}
        />
      ) : null}
      {reminderError ? <Text accessibilityRole="alert" style={styles.error}>{reminderError}</Text> : null}
      {car.parking.id && !isCached ? (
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
  noteEditor: { gap: 6 },
  noteInput: {
    minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: '#d1d5db',
    borderRadius: 12, color: '#111827',
  },
  error: { color: '#b91c1c', fontSize: 13 },
});
