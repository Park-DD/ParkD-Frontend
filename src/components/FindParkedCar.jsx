import CarIcon from './CarIcon';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { openURL } from 'expo-linking';
import { parkingNoteLimit } from '../lib/parkingApi';
import ParkingReminderOptions from './ParkingReminderOptions';

function carName(car) {
  return car.name || [car.make, car.model].filter(Boolean).join(' ') || 'Parked car';
}

export default function FindParkedCar({
  cars, carId, isSaving, isCached, onRetry, onCarMoved, onDetailsSave, onCarSelect, onShowCars, onClose,
}) {
  const [directionsErrorCarId, setDirectionsErrorCarId] = useState(null);
  const [confirmingSpotId, setConfirmingSpotId] = useState(null);
  const [moveError, setMoveError] = useState(null);
  const [noteEditor, setNoteEditor] = useState(null);
  const [noteError, setNoteError] = useState(null);
  const [reminderError, setReminderError] = useState(null);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const car = cars.find(candidate => candidate.id === carId);
  const closeButton = (
    <Pressable accessibilityLabel="Close Find my car" accessibilityRole="button" disabled={isSaving} onPress={onClose} style={styles.dismiss}>
      <Text style={styles.cross}>×</Text>
    </Pressable>
  );
  if (!car) {
    const term = query.trim().toLowerCase();
    const matches = term ? cars.filter(item =>
      [item.name, item.make, item.model, item.parking.sign?.street, item.parking.note]
        .join(' ').toLowerCase().includes(term)
    ) : cars;
    return (
      <View style={styles.picker}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, styles.details]}>Find my car ({cars.length})</Text>
          {closeButton}
        </View>
        {cars.length > 5 || query ? (
          <TextInput
            accessibilityLabel="Search parked cars"
            placeholder="Search by car, street or note"
            placeholderTextColor="#64748b"
            clearButtonMode="while-editing"
            value={query}
            onChangeText={setQuery}
            style={styles.noteInput}
          />
        ) : null}
        <FlatList
          data={matches}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          keyExtractor={item => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No matches. Try another car or street.</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              disabled={isSaving}
              onPress={() => onCarSelect(item.id)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <CarIcon color={item.color} size={36} />
              <View style={styles.details}>
                <Text numberOfLines={1} style={styles.carName}>{carName(item)}</Text>
                <Text numberOfLines={1} style={styles.detail}>
                  {item.parking.sign?.street || item.parking.note || [item.make, item.model].filter(Boolean).join(' ') || 'Saved spot'}
                  {' · '}{new Date(item.parking.parkedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                </Text>
              </View>
              <Text style={styles.cross}>›</Text>
            </Pressable>
          )}
        />
      </View>
    );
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
        <CarIcon color={car.color} size={32} />
        <View style={styles.details}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{carName(car)}</Text>
          {savedTime ? <Text style={styles.detail}>Parked {savedTime}</Text> : null}
          {sign?.street ? <Text style={styles.detail}>{sign.street}</Text> : null}
          {isCached ? (
            <Text style={styles.detail}>Saved offline · {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</Text>
          ) : null}
        </View>
        {cars.length > 1 ? (
          <Pressable accessibilityRole="button" disabled={isSaving} onPress={onShowCars} style={styles.close}>
            <Text style={styles.closeLabel}>Switch car</Text>
          </Pressable>
        ) : null}
        {closeButton}
      </View>
      {isCached && onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.close}>
          <Text style={styles.closeLabel}>Refresh saved spots</Text>
        </Pressable>
      ) : null}
      {note && !isEditingNote ? <Text style={styles.detail}>{note}</Text> : null}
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
      {spotId && !isCached ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.toggle}>
          <Text style={styles.closeLabel}>{expanded ? 'Hide parking details' : 'Parking details & actions'}</Text>
          <Text style={styles.cross}>{expanded ? '−' : '+'}</Text>
        </Pressable>
      ) : null}
      {expanded && !isCached ? (
        <View style={styles.actions}>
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
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  content: { padding: 16, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  details: { flex: 1, gap: 3 },
  title: { color: '#111827', fontSize: 19, fontWeight: '700' },
  carName: { color: '#1f2937', fontSize: 15, fontWeight: '600' },
  detail: { color: '#4b5563', fontSize: 13 },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, backgroundColor: '#f3f4f6' },
  closeLabel: { color: '#374151', fontWeight: '600' },
  picker: { flexShrink: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  dismiss: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  cross: { fontSize: 24, color: '#475569' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 10, paddingVertical: 10, borderTopWidth: 1, borderColor: '#e2e8f0' },
  pressed: { backgroundColor: '#eff6ff' },
  empty: { paddingVertical: 18, color: '#475569' },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  actions: { gap: 12 },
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
