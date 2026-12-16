import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { carColors, carColorName, carPaint } from '../lib/carColors';

export function CarColorPicker({ value, onChange, disabled }) {
  const selected = carColorName(value);
  return (
    <View>
      <Text style={styles.label}>Map color · {selected}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Car color" style={styles.swatches}>
        {Object.keys(carColors).map(name => (
          <Pressable key={name} accessibilityRole="radio" accessibilityLabel={name}
            accessibilityState={{ checked: selected === name }} disabled={disabled}
            onPress={() => onChange(name)} style={styles.target}>
            <View style={[styles.dot, { backgroundColor: carColors[name] }]}>
              {selected === name && <Text style={[styles.check, { color: carPaint(name).ink }]}>✓</Text>}
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: '#1e293b', fontWeight: '600', fontSize: 15 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap' },
  target: { width: Platform.OS === 'web' ? 36 : 44, height: Platform.OS === 'web' ? 36 : 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#0f172a33', alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 19, fontWeight: '700' },
});
