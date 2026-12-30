export interface ApiResult<T> {
  data: T | null;
  error: string | null;
  disconnected: boolean;
  unauthorized: boolean;
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 503 || json?.code === "SUPABASE_NOT_CONFIGURED") {
      return { data: null, error: json?.error || "Supabase not configured.", disconnected: true, unauthorized: false };
    }
    if (res.status === 401) {
      return { data: null, error: "Please sign in to load live data.", disconnected: false, unauthorized: true };
    }
    if (!res.ok) {
      return { data: null, error: json?.error || `Request failed (${res.status})`, disconnected: false, unauthorized: false };
    }
    return { data: json as T, error: null, disconnected: false, unauthorized: false };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Network error",
      disconnected: false,
      unauthorized: false,
    };
  }
}
