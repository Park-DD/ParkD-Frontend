import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { createAdSchedule } from '../lib/adPolicy.mjs';

const reserve = createAdSchedule();

function MockPlacement() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(reserve({
        enabled: true, killSwitch: false, placement: 'profile', essentialTask: false,
        consent: 'granted', entitlement: 'free',
      }));
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <Text style={{ paddingVertical: 16, textAlign: 'center' }}>Sponsored · Test placement</Text> : null;
}

// Only synthetic eligibility is available in development. No network or tracking.
export default function TestAd({ essentialTask }) {
  if (!__DEV__ || process.env.EXPO_PUBLIC_TEST_ADS !== '1' ||
      process.env.EXPO_PUBLIC_AD_KILL_SWITCH !== '0' || essentialTask !== false) return null;
  return <MockPlacement />;
}
