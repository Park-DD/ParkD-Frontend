import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

const blue = '#205ad0';
const skyline = [[22, 18, 23], [40, 14, 38], [54, 14, 22], [68, 21, 52],
  [89, 12, 29], [101, 18, 42], [119, 18, 21], [137, 14, 34]];

export default function ParkingLoader({ label, compact = false }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [progress, reduced]);

  const translateX = reduced ? 79 : progress.interpolate({
    inputRange: [0, 0.65, 1], outputRange: [6, 79, 79], easing: Easing.inOut(Easing.ease),
  });
  const opacity = reduced ? 1 : progress.interpolate({
    inputRange: [0, 0.14, 0.86, 1], outputRange: [0, 1, 1, 0],
  });

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite"
      style={[s.wrapper, compact && s.compact]}>
      <View style={compact ? s.smallFrame : s.frame} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.scene, compact && s.smallScene]}>
          {skyline.map(([left, width, height]) => <View key={left} style={[s.tower, { left, width, height }]} />)}
          <View style={s.road} /><View style={s.post} />
          <View style={s.sign}><Text allowFontScaling={false} style={s.letter}>P</Text></View>
          <Animated.View style={[s.car, { opacity, transform: [{ translateX }] }]}>
            <View style={s.roof}><View style={s.window} /><View style={s.window} /></View>
            <View style={s.body}><View style={s.tail} /><View style={s.light} /></View>
            {[12, 53].map(left => <View key={left} style={[s.wheel, { left }]} />)}
          </Animated.View>
        </View>
      </View>
      <Text style={[s.label, compact && s.smallLabel]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: { alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 180 },
  compact: { minHeight: 0, flexDirection: 'row' },
  frame: { width: 200, height: 84 },
  smallFrame: { width: 96, height: 41, alignItems: 'center', justifyContent: 'center' },
  scene: { width: 200, height: 84, flexShrink: 0 },
  smallScene: { transform: [{ scale: 0.48 }] },
  tower: { position: 'absolute', bottom: 18, backgroundColor: '#e3edff' },
  road: { position: 'absolute', top: 65, height: 3, left: 9, right: 9, backgroundColor: '#9db6dc' },
  post: { position: 'absolute', left: 170, top: 36, width: 3, height: 30, backgroundColor: '#9db6dc' },
  sign: { position: 'absolute', left: 156, top: 7, width: 30, height: 30, borderRadius: 7,
    backgroundColor: blue, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 20, fontWeight: '800', color: '#fff' },
  car: { width: 80, height: 66 },
  roof: { position: 'absolute', left: 13, top: 26, width: 48, height: 21, borderRadius: 12,
    flexDirection: 'row', gap: 4, backgroundColor: blue, padding: 4 },
  window: { flex: 1, backgroundColor: '#d6f1ff', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  body: { position: 'absolute', left: 4, top: 40, width: 74, height: 20, borderRadius: 6, backgroundColor: blue },
  tail: { top: 5, width: 5, height: 4, backgroundColor: '#ff967b' },
  light: { position: 'absolute', right: 1, top: 7, width: 8, height: 4, backgroundColor: '#fff2b7' },
  wheel: { position: 'absolute', top: 50, width: 16, height: 16, borderRadius: 8, borderWidth: 5,
    borderColor: '#122545', backgroundColor: 'white' },
  label: { fontSize: 15, color: '#546780', fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  smallLabel: { fontSize: 13, textAlign: 'left' },
});
