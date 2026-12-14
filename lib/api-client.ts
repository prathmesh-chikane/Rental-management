// ही फाइल Frontend (Next.js) आणि Backend (NestJS) यांच्यात संवाद साधण्यासाठी वापरली जाते.
// प्रत्येक API request सोबत localStorage मधील JWT access_token आपोआप पाठवला जातो.
// /**
//  * @file api-client.ts
//  * @description Centralized HTTP client for communicating between Next.js frontend and NestJS backend.
//  */

// const API_BASE_URL =
//   process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/trishul";

// export interface ApiResponse<T = unknown> {
//   success: boolean;
//   message?: string;
//   data?: T;
//   [key: string]: unknown;
// }

// ही फाइल Frontend (Next.js) आणि Backend (NestJS) यांच्यात संवाद साधण्यासाठी वापरली जाते.
// प्रत्येक API request सोबत localStorage मधील JWT access_token आपोआप पाठवला जातो.
// /**
//  * Universal fetch wrapper for backend API endpoints
//  * @param method HTTP Method ("GET" | "POST" | "PUT" | "DELETE" | "PATCH")
//  * @param endpoint API sub-path (e.g. "/health", "/auth/login", "/properties")
//  * @param body Optional JSON body payload
//  * @param customHeaders Optional custom request headers
//  */
// export async function apiRequest<T = unknown>(
//   method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
//   endpoint: string,
//   body?: unknown,
//   customHeaders: Record<string, string> = {}
// ): Promise<T> {
//   const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
//   const url = `${API_BASE_URL}${cleanEndpoint}`;

//   let token: string | null = null;
//   if (typeof window !== "undefined") {
//     token = localStorage.getItem("access_token");
//   }

//   const headers: Record<string, string> = {
//     "Content-Type": "application/json",
//     Accept: "application/json",
//     ...customHeaders,
//   };

//   if (token) {
//     headers["Authorization"] = `Bearer ${token}`;
//   }

//   const options: RequestInit = {
//     method,
//     headers,
//     credentials: "include",
//   };

//   if (body && method !== "GET") {
//     options.body = JSON.stringify(body);
//   }

//   const response = await fetch(url, options);

//   let resData: unknown = null;
//   try {
//     resData = await response.json();
//   } catch {
//     resData = null;
//   }

//   if (!response.ok) {
//     const errorMessage =
//       typeof resData === "object" && resData !== null && "message" in resData
//         ? resData.message
//         : undefined;
//     const errorMsg =
//       (Array.isArray(errorMessage)
//         ? errorMessage.join(", ")
//         : typeof errorMessage === "string"
//           ? errorMessage
//           : undefined) || `Request failed with status code ${response.status}`;
//     throw new Error(errorMsg);
//   }

//   return resData as T;
// }

// export const api = {
//   get: <T = unknown>(endpoint: string, headers?: Record<string, string>) =>
//     apiRequest<T>("GET", endpoint, undefined, headers),
//   post: <T = unknown>(endpoint: string, body?: unknown, headers?: Record<string, string>) =>
//     apiRequest<T>("POST", endpoint, body, headers),
//   put: <T = unknown>(endpoint: string, body?: unknown, headers?: Record<string, string>) =>
//     apiRequest<T>("PUT", endpoint, body, headers),
//   patch: <T = unknown>(endpoint: string, body?: unknown, headers?: Record<string, string>) =>
//     apiRequest<T>("PATCH", endpoint, body, headers),
//   delete: <T = unknown>(endpoint: string, headers?: Record<string, string>) =>
//     apiRequest<T>("DELETE", endpoint, undefined, headers),
// };

//  -----------------------------------------------------------------------

/**
 * @file api-client.ts
 * @description Centralized HTTP client for communicating between Next.js frontend and NestJS backend.
 */

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/trishul";

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

/**
 * Universal fetch wrapper for backend API endpoints
 */
export async function apiRequest<T = unknown>(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  endpoint: string,
  body?: unknown,
  customHeaders: Record<string, string> = {},
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  const url = `${API_BASE_URL}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...customHeaders,
  };

  const options: RequestInit = {
    method,
    headers,
    credentials: "include",
  };

  if (body && method !== "GET") {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  let resData: unknown = null;

  try {
    resData = await response.json();
  } catch {
    resData = null;
  }

  if (!response.ok) {
    const errorMessage =
      typeof resData === "object" && resData !== null && "message" in resData
        ? resData.message
        : undefined;

    const errorMsg =
      (Array.isArray(errorMessage)
        ? errorMessage.join(", ")
        : typeof errorMessage === "string"
          ? errorMessage
          : undefined) || `Request failed with status code ${response.status}`;

    throw new Error(errorMsg);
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
