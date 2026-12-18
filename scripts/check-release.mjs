import { apiEndpoint } from '../src/lib/apiOrigin.mjs';
if (process.env.EAS_BUILD_PROFILE !== 'development' && !apiEndpoint(process.env.EXPO_PUBLIC_API_BASE_URL)) {
  throw new Error('Set EXPO_PUBLIC_API_BASE_URL to the release HTTPS endpoint.');
}
