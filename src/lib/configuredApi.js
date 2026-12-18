import { apiEndpoint } from './apiOrigin.mjs';

export const apiBaseUrl = apiEndpoint(process.env.EXPO_PUBLIC_API_BASE_URL, __DEV__,
  process.env.EXPO_PUBLIC_ALLOW_DEV_HTTP === '1');
