import { parkedCarCacheKey } from './parkedCarSnapshot';

export async function loadParkedCars(userId) {
  return window.localStorage.getItem(parkedCarCacheKey(userId));
}

export async function saveParkedCars(userId, data) {
  window.localStorage.setItem(parkedCarCacheKey(userId), data);
}
