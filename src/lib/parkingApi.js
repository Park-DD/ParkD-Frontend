import { create, isAxiosError } from 'axios';

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");
export const parkingNoteLimit = 240;

function getApiBaseUrl() {
  if (!apiBaseUrl) {
    throw new Error("Backend API URL is not configured. Set EXPO_PUBLIC_API_BASE_URL to the backend's HTTP URL and restart the app.");
  }

  let url;
  try {
    url = new URL(apiBaseUrl);
  } catch {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be an HTTP(S) URL for the backend, not a database connection string.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must start with http:// or https://. Do not use the PostgreSQL DATABASE_URL here.");
  }

  return apiBaseUrl;
}

const apiClient = create({
  baseURL: apiBaseUrl,
  headers: { Accept: 'application/json' },
});

// Preserve the Axios error as the cause so parking actions can distinguish a stale spot
// from a network failure without parsing the message.
async function request(getToken, path, options = {}) {
  getApiBaseUrl();
  // User/car endpoints use the active Clerk session; the sign-detail endpoint is public.
  const token = await getToken();
  if (!token) {
    throw new Error("Your session has expired. Sign in again to access your parking information.");
  }

  try {
    const { body, ...requestOptions } = options;
    const response = await apiClient.request({
      url: path,
      ...requestOptions,
      data: body,
      headers: {
        ...requestOptions.headers,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
      },
    });
    return response.data;
  } catch (error) {
    if (isAxiosError(error)) {
      const message = error.response?.data?.error
        || error.message
        || `Backend request failed${error.response ? ` (HTTP ${error.response.status})` : ''}.`;
      throw new Error(message, { cause: error });
    }
    throw error;
  }
}

export function loadParkingState(getToken) {
  return request(getToken, "/api/parking-state", { timeout: 10000 });
}

export async function createCar(getToken, car) {
  const payload = await request(getToken, "/api/cars", {
    method: "POST",
    body: JSON.stringify(car),
  });
  return payload.car;
}

export async function updateCar(getToken, carId, car) {
  const payload = await request(getToken, `/api/cars/${carId}`, {
    method: "PATCH",
    body: JSON.stringify(car),
  });
  return payload.car;
}

export function deleteCar(getToken, carId) {
  return request(getToken, `/api/cars/${carId}`, { method: "DELETE" });
}

export function selectParkingCar(getToken, carId) {
  return request(getToken, "/api/parking-state/selected-car", {
    method: "PATCH",
    body: JSON.stringify({ carId }),
  });
}

export function saveCurrentParking(getToken, parking) {
  return request(getToken, "/api/parking-state/current", {
    method: "PUT",
    body: JSON.stringify(parking),
  });
}

export function clearParkingSpot(getToken, carId, spotId) {
  return request(getToken, `/api/cars/${carId}/parking/${spotId}`, { method: "DELETE" });
}

export function updateParkingDetails(getToken, carId, spotId, changes) {
  return request(getToken, `/api/cars/${carId}/parking/${spotId}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export async function getParkingSignDetails(signId) {
  getApiBaseUrl();
  try {
    const response = await apiClient.get(`/api/parking-signs/${encodeURIComponent(signId)}`);
    return response.data;
  } catch (error) {
    if (isAxiosError(error)) {
      const message = error.response?.data?.error
        || error.message
        || `Parking sign request failed${error.response ? ` (HTTP ${error.response.status})` : ''}.`;
      throw new Error(message, { cause: error });
    }
    throw error;
  }
}

export function adminImportRequest(getToken, id, action = '', body) {
  return request(getToken, '/api/admin/imports/' + id + action, {
    method: action ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
  });
}

export async function uploadSignCsv(getToken, file) {
  const token = await getToken();
  if (!token) throw new Error('Sign in again to import signs.');
  const url = getApiBaseUrl() + '/api/admin/imports';
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'text/csv' };
  // Native file uploads avoid copying a city export into the JS heap.
  const native = typeof file.upload === 'function';
  const response = native
    ? await file.upload(url, { headers })
    : await fetch(url, { method: 'POST', headers, body: file });
  let result;
  try { result = native ? JSON.parse(response.body) : await response.json(); }
  catch { throw new Error('Upload failed. Check the server upload limit.'); }
  if (response.status !== 200 || !result?.id) throw new Error(result?.error || 'Upload failed. Check file size and access.');
  return result;
}

export function discardImport(getToken, id) {
  return request(getToken, '/api/admin/imports/' + id, { method: 'DELETE' });
}

export function operationsRequest(getToken, path, method = 'GET', body) {
  return request(getToken, '/api/' + path, { method, body, timeout: 30000 });
}
