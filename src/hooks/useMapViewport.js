import { useCallback, useEffect, useRef, useState } from 'react';
import { loadMapViewport, saveMapViewport } from '../lib/mapViewportStorage';

export default function useMapViewport() {
  const [viewport, setViewport] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    let isMounted = true;
    loadMapViewport()
      .then(savedViewport => {
        if (isMounted) {
          setViewport(savedViewport);
        }
      })
      .catch(error => {
        console.error('Could not restore the saved map position:', error);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const updateViewport = useCallback(nextViewport => {
    setViewport(nextViewport);
    // Keep writes ordered so a slower earlier save cannot overwrite a newer map position.
    saveQueue.current = saveQueue.current
      .then(() => saveMapViewport(nextViewport))
      .catch(error => {
        console.error('Could not save the map position:', error);
      });
  }, []);

  return { viewport, isLoaded, updateViewport };
}
