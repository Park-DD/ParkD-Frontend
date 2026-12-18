export function apiEndpoint(value, development = false, allowHttp = false) {
  if (!value) return null;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (development && allowHttp && url.protocol === 'http:'))) {
    throw new Error('Use HTTPS for the ParkD API. HTTP requires explicit development opt-in.');
  }
  return url.href.replace(/\/+$/, '');
}
