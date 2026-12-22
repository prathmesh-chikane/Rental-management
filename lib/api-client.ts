/**
 * @file api-client.ts
 * @description Centralized HTTP client for Next.js and NestJS API communication.
 */

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://rental-management-qg5f.onrender.com/trishul"
    : "http://localhost:3001/trishul")
).replace(/\/+$/, "");

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

/** Keeps the HTTP status. status 0 = network/CORS failure (no response). */
export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T = unknown>(
  method: HttpMethod,
  endpoint: string,
  body?: unknown,
  customHeaders: Record<string, string> = {},
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}`;

  const token =
    typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...customHeaders,
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const options: RequestInit = {
    method,
    headers,
    // Authenticated rental data must always be fetched fresh, including on mobile browsers.
    cache: "no-store",
    // Using JWT from localStorage, so cookies are not needed.
    // Change to "include" only if your backend sets cookies.
    credentials: "omit",
  };

  if (body !== undefined && body !== null && method !== "GET") {
    if (typeof FormData !== "undefined" && body instanceof FormData) {
      options.body = body; // browser sets Content-Type with boundary
    } else {
      if (
        !Object.keys(headers).some((h) => h.toLowerCase() === "content-type")
      ) {
        headers["Content-Type"] = "application/json";
      }
      options.body = JSON.stringify(body);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, options);
  } catch {
    // "Failed to fetch": server down, wrong URL, CORS blocked, or mixed content
    throw new ApiError(
      `Cannot reach the server at ${API_BASE_URL}. Check that the backend is running and CORS is enabled.`,
      0,
    );
  }

  let resData: unknown = null;
  try {
    resData = await response.json();
  } catch {
    resData = null;
  }

  if (!response.ok) {
    const rawMessage =
      typeof resData === "object" && resData !== null && "message" in resData
        ? (resData as { message?: unknown }).message
        : undefined;

    const errorMsg = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : typeof rawMessage === "string" && rawMessage
        ? rawMessage
        : `Request failed with status code ${response.status}`;

    throw new ApiError(errorMsg, response.status, resData);
  }

  return resData as T;
}

export const api = {
  get: <T = unknown>(endpoint: string, headers?: Record<string, string>) =>
    apiRequest<T>("GET", endpoint, undefined, headers),

  post: <T = unknown>(
    endpoint: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => apiRequest<T>("POST", endpoint, body, headers),

  put: <T = unknown>(
    endpoint: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => apiRequest<T>("PUT", endpoint, body, headers),

  patch: <T = unknown>(
    endpoint: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => apiRequest<T>("PATCH", endpoint, body, headers),

  delete: <T = unknown>(endpoint: string, headers?: Record<string, string>) =>
    apiRequest<T>("DELETE", endpoint, undefined, headers),
};
