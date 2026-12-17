export function parkedCarCacheKey(userId) {
  return `parkd-parked-cars-v1-${encodeURIComponent(userId)}`;
}

// Persist only the fields needed to find a parked car offline. Full sign rules and
// reminder eligibility can change between sessions and must come from the API.
export function serializeParkedCars(cars) {
  return JSON.stringify(cars.map(({ id, name, make, model, color, parking }) => ({
    id, name, make, model, color,
    parking: {
      id: parking.id, parkedAt: parking.parkedAt, location: parking.location, note: parking.note,
      sign: parking.sign?.street ? { street: parking.sign.street } : null,
    },
  })));
}

export function readParkedCars(value) {
  const cars = JSON.parse(value);
  if (!Array.isArray(cars) || cars.some(car => {
    const location = car?.parking?.location;
    return typeof car?.id !== 'string'
      || !Number.isFinite(location?.latitude) || Math.abs(location.latitude) > 90
      || !Number.isFinite(location?.longitude) || Math.abs(location.longitude) > 180
      || !Number.isFinite(Date.parse(car?.parking?.parkedAt));
  })) {
    throw new Error('Saved parking cache is invalid.');
  }
  return cars;
}
