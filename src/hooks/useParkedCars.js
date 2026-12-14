import { useCallback, useMemo, useState } from 'react';

const noParkedCars = [];

export default function useParkedCars(userId) {
  const [snapshot, setSnapshot] = useState(null);
  const [selection, setSelection] = useState(null);
  const parkedCars = snapshot?.userId === userId ? snapshot?.cars ?? noParkedCars : noParkedCars;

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

  return { parkedCars, setParkedCars, focusedParkedCar, selectParkedCar, removeParkedCar };
}
