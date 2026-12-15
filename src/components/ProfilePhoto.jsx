import { useState } from 'react';
import { Image, PixelRatio, Platform } from 'react-native';
import Initials from './Initials';

function sizedPhoto(source, size) {
  try {
    const url = new URL(source);
    const pixels = String(PixelRatio.getPixelSizeForLayoutSize(size));
    url.searchParams.set('width', pixels);
    url.searchParams.set('height', pixels);
    url.searchParams.set('fit', 'crop');
    url.searchParams.set('quality', '100');
    return url.toString();
  } catch {
    return source;
  }
}

export default function ProfilePhoto({ user, size }) {
  const [failed, setFailed] = useState(null);
  const source = user?.hasImage && user.imageUrl;
  if (!source || failed === source) return <Initials user={user} size={size} />;
  const web = Platform.OS === 'web';
  const optimized = web ? source : sizedPhoto(source, size);
  const uri = failed === optimized ? source : optimized;
  return (
    <Image accessibilityLabel="Your profile photo" source={{ uri }} resizeMode={web ? 'contain' : 'cover'}
      style={{ width: size, height: size, borderRadius: size / 2, flexShrink: 0 }}
      onError={() => setFailed(uri)} />
  );
}
