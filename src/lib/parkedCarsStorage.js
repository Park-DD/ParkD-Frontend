import { File, Paths } from 'expo-file-system';
import { parkedCarCacheKey } from './parkedCarSnapshot';

export async function loadParkedCars(userId) {
  const file = new File(Paths.document, parkedCarCacheKey(userId));
  return file.exists ? file.text() : null;
}

export async function saveParkedCars(userId, data) {
  const file = new File(Paths.document, parkedCarCacheKey(userId));
  await file.write(data);
}
