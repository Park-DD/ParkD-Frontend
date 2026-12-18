import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readParkedCars, serializeParkedCars } from '../lib/parkedCarSnapshot';
import { locationCache } from '../lib/parkedCarsStorage';

const noParkedCars = [];

export default function useParkedCars(userId) {
  const [snapshot, setSnapshot] = useState(null);
  const [selection, setSelection] = useState(null);
  const writes = useRef(Promise.resolve());
  // Hide the previous account's data immediately, even before the next storage read starts.
  const parkedCars = snapshot?.userId === userId ? snapshot?.cars ?? noParkedCars : noParkedCars;
  const isCachedParking = snapshot?.userId === userId && Boolean(snapshot?.cached);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    locationCache.read('cars',userId).then(value => {
      if (active && value !== null) {
        const cars = readParkedCars(value);
        // The API can finish before storage. A late cache read must never replace live pins.
        setSnapshot(current => current?.userId === userId ? current : { userId, cars, cached: true });
      }
    }).catch(() => {
      // An unavailable or invalid cache can be replaced by the next successful API load.
    });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (userId && snapshot?.userId === userId && !snapshot.cached) {
      const data = serializeParkedCars(snapshot.cars);
      writes.current = writes.current.then(() => locationCache.write('cars',userId,data)).catch(() => {
        // Keep the live in-memory view usable if this device cannot write the cache.
      });
    }
  }, [snapshot, userId]);

  const setParkedCars = useCallback(cars => {
    const newestFirst = [...cars].sort((first, second) =>
      Date.parse(second.parking.parkedAt) - Date.parse(first.parking.parkedAt));
    setSnapshot({ userId, cars: newestFirst });
  }, [userId]);

  const selectParkedCar = useCallback(carId => {
    setSelection(carId ? { userId, carId } : null);
  }, [userId]);

  const removeParkedCar = useCallback(carId => {
    setSnapshot(current => current && current.userId === userId
      ? { ...current, cars: current.cars.filter(car => car.id !== carId) }
      : current);
    setSelection(current => current?.userId === userId && current?.carId === carId ? null : current);
  }, [userId]);

  const focusedParkedCar = useMemo(() => {
    if (!selection || selection.userId !== userId) {
      return null;
    }
    const car = parkedCars.find(candidate => candidate.id === selection.carId);
    return car ? { id: car.id, location: car.parking.location } : null;
  }, [parkedCars, selection, userId]);

  return { parkedCars, isCachedParking, setParkedCars, focusedParkedCar, selectParkedCar, removeParkedCar };
}
