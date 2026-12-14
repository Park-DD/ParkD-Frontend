import { Pressable, StyleSheet, Text, View } from 'react-native';
import { carColors, carColorName, carPaint } from '../lib/carColors';

export default function CarIcon({ color, size = 48 }) {
  const { paint, ink } = carPaint(color);
  return (
    <View accessible accessibilityLabel={carColorName(color) + ' car'}
      style={{ width: size, height: size, flexShrink: 0 }}>
      <View style={[styles.roof, { borderColor: paint, borderWidth: size * 0.08 }]} />
      <View style={[styles.wheel, { left: '12%' }]} />
      <View style={[styles.wheel, { right: '12%' }]} />
      <View style={[styles.body, { backgroundColor: paint }]}>
        <View style={[styles.light, { backgroundColor: ink }]} />
        <View style={styles.grille} />
        <View style={[styles.light, { backgroundColor: ink }]} />
      </View>
    </View>
  );
}

export function CarColorPicker({ value, onChange, disabled }) {
  const selected = carColorName(value);
  return (
    <View>
      <View style={styles.preview}>
        <CarIcon color={selected} />
        <Text style={styles.label}>Car color · {selected}</Text>
      </View>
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
  roof: { position: 'absolute', top: '15%', left: '17%', width: '66%', height: '42%', borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: '#475569' },
  wheel: { position: 'absolute', top: '64%', width: '17%', height: '22%', borderRadius: 3, backgroundColor: '#1e293b' },
  body: { position: 'absolute', top: '43%', left: '5%', width: '90%', height: '33%', borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', borderWidth: 1, borderColor: '#0f172a33' },
  light: { width: '17%', height: '38%', borderRadius: 6 },
  grille: { width: '30%', height: '22%', backgroundColor: '#0f172a', borderRadius: 4 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  label: { color: '#1e293b', fontWeight: '600', fontSize: 15 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap' },
  target: { minWidth: 44, width: '16.66%', height: 46, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: '#0f172a33', alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 19, fontWeight: '700' },
});
