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

export async function createCar(getToken, car, imageAsset) {
  const payload = await request(getToken, "/api/cars", {
    method: "POST",
    body: createCarFormData(car, imageAsset),
  });
  return payload.car;
}

export async function updateCar(getToken, carId, car, imageAsset) {
  const payload = await request(getToken, `/api/cars/${carId}`, {
    method: "PATCH",
    body: createCarFormData(car, imageAsset),
  });
  return payload.car;
}

export function deleteCar(getToken, carId) {
  return request(getToken, `/api/cars/${carId}`, { method: "DELETE" });
}

function createCarFormData(car, imageAsset) {
  const body = new FormData();
  for (const [key, value] of Object.entries(car)) {
    body.append(key, value);
  }
  if (imageAsset) {
    // Web provides a File while native image pickers provide a local URI and MIME metadata.
    if (imageAsset.file) {
      body.append("image", imageAsset.file);
    } else {
      body.append("image", {
        uri: imageAsset.uri,
        name: imageAsset.fileName || "car-photo.jpg",
        type: imageAsset.mimeType || "image/jpeg",
      });
    }
  }
  return body;
}

export function getCarImageUrl(imagePath) {
  return imagePath ? `${getApiBaseUrl()}${imagePath}` : null;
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
