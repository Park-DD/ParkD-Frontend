import { useCallback, useEffect, useRef, useState } from 'react';
import { loadMapViewport, saveMapViewport } from '../lib/mapViewportStorage';

export default function useMapViewport(userId) {
  const [viewport, setViewport] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const saveQueue = useRef(Promise.resolve());
  const saveFailed = useRef(false);

  useEffect(() => {
    let isMounted = true;
    loadMapViewport(userId)
      .then(savedViewport => {
        if (isMounted) {
          setViewport(savedViewport);
        }
      })
      .catch(() => {
        if (isMounted) {
          console.warn('[ParkD map] Could not restore the saved map position.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const updateViewport = useCallback(nextViewport => {
    setViewport(nextViewport);
    // Keep writes ordered so a slower earlier save cannot overwrite a newer map position.
    saveQueue.current = saveQueue.current
      .then(() => saveMapViewport(nextViewport,userId))
      .then(() => {
        saveFailed.current = false;
      })
      .catch(() => {
        if (!saveFailed.current) {
          console.warn('[ParkD map] Could not save the map position.');
          saveFailed.current = true;
        }
      });
  }, [userId]);

  return { viewport, isLoaded, updateViewport };
}
