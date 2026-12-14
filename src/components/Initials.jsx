import { Text, View } from 'react-native';

export default function Initials({ user, size }) {
  const initials = [user?.firstName, user?.lastName].map(part => part?.[0]).join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, flexShrink: 0,
      alignItems: 'center', justifyContent: 'center', backgroundColor: '#dbeafe' }}>
      <Text style={{ fontSize: size * 0.36, fontWeight: '700', color: '#1e40af' }}>
        {(initials || user?.username?.[0] || 'P').toUpperCase()}
      </Text>
    </View>
  );
}
