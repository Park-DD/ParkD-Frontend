import { useEffect, useState } from 'react';
import * as Location from 'expo-location';

export default function useCurrentLocation() {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    let hasLocation = false;
    let subscription;

    const startTracking = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          if (isMounted) {
            setError('Allow location access to center the map on you.');
            setIsLoading(false);
          }
          return;
        }

        // Start the watcher before requesting a one-time fix so location updates are not missed.
        const watcher = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 10,
            timeInterval: 3000,
          },
          (position) => {
            if (isMounted) {
              hasLocation = true;
              setLocation(position.coords);
              setError(null);
              setIsLoading(false);
            }
          },
        );

        if (isMounted) {
          subscription = watcher;
          setError('Waiting for a location fix. On Simulator, choose Features > Location and select a location.');
          setIsLoading(false);
        } else {
          watcher.remove();
          return;
        }

        try {
          const currentPosition = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (isMounted) {
            hasLocation = true;
            setLocation(currentPosition.coords);
            setError(null);
          }
        } catch (locationError) {
          console.warn('Initial location unavailable; waiting for a location update:', locationError);
          if (isMounted && !hasLocation) {
            setError('Waiting for a location fix. On Simulator, choose Features > Location and select a location.');
          }
        }
      } catch (locationError) {
        console.error('Location tracking failed:', locationError);
        if (isMounted) {
          setError('Could not start location tracking. Check your device location settings.');
          setIsLoading(false);
        }
      }
    };

    void startTracking();

    return () => {
      isMounted = false;
      subscription?.remove();
    };
  }, []);

  return { location, error, isLoading };
}
