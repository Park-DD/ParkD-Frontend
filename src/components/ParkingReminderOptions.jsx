import { StyleSheet, Switch, Text, View } from 'react-native';

const deadlineDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric',
});

export function formatParkingDeadline(reminder) {
  const day = deadlineDate.format(new Date(`${reminder.date}T00:00:00Z`));
  return `${day} at ${reminder.time} New York time`;
}

export default function ParkingReminderOptions({ reminder, enabled, disabled, onChange }) {
  const supportsRule = reminder && reminder.status !== 'unavailable';
  const canEnable = supportsRule && reminder.emailAvailable;
  return (
    <View style={styles.section}>
      {reminder?.status === 'upcoming' ? (
        <Text style={styles.detail}>Street cleaning starts {formatParkingDeadline(reminder)}.</Text>
      ) : null}
      {!supportsRule ? <Text style={styles.detail}>Reminder unavailable for this sign.</Text> : null}
      {supportsRule && !reminder.emailAvailable ? (
        <Text style={styles.detail}>Reminder emails are unavailable.</Text>
      ) : null}
      {canEnable || enabled ? (
        <View style={styles.row}>
          <View style={styles.labels}>
            <Text style={styles.label}>Email parking reminders</Text>
            <Text style={styles.detail}>Sent to your verified account email the evening before.</Text>
          </View>
          <Switch accessibilityLabel="Email parking reminders" value={enabled} disabled={disabled} onValueChange={onChange} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  labels: { flex: 1, gap: 2 },
  label: { color: '#111827', fontWeight: '600' },
  detail: { color: '#4b5563', fontSize: 13 },
});
