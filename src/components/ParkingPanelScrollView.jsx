import { useMemo, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';

const trackInset = 6;
const minimumThumbHeight = 24;

export default function ParkingPanelScrollView({ children, contentContainerStyle }) {
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));
  const handleScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: Platform.OS !== 'web' },
  ), [scrollY]);
  const scrollRange = contentHeight - viewportHeight;
  const trackHeight = viewportHeight - trackInset * 2;
  const showIndicator = viewportHeight > 0 && scrollRange > 1 && trackHeight > 0;

  let thumbStyle;
  if (showIndicator) {
    const thumbHeight = Math.min(trackHeight, Math.max(minimumThumbHeight, trackHeight * viewportHeight / contentHeight));
    thumbStyle = {
      height: thumbHeight,
      transform: [{ translateY: scrollY.interpolate({
        inputRange: [0, scrollRange],
        outputRange: [0, trackHeight - thumbHeight],
        extrapolate: 'clamp',
      }) }],
    };
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onLayout={event => setViewportHeight(event.nativeEvent.layout.height)}
        onContentSizeChange={(_width, height) => setContentHeight(height)}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </Animated.ScrollView>
      {showIndicator ? (
        <View pointerEvents="none" style={styles.track}>
          <Animated.View style={[styles.thumb, thumbStyle]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexShrink: 1 },
  scroll: { flexGrow: 0 },
  track: {
    position: 'absolute',
    top: trackInset,
    bottom: trackInset,
    right: 5,
    width: 4,
    borderRadius: 2,
    backgroundColor: '#e2e8f0',
  },
  thumb: { borderRadius: 2, backgroundColor: '#64748b' },
});
