import { View } from 'react-native';

// The web sidebar owns overflow so notes, controls and rules share one scroll area.
export default function ParkingPanelScrollView({ children, contentContainerStyle }) {
  return <View style={contentContainerStyle}>{children}</View>;
}
