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

interface SyncPage {
  fetched: number;
  synced: number;
  skipped: number;
  nextPageToken?: string;
}

export async function syncGmailPages(): Promise<ApiResult<SyncPage>> {
  const totals = { fetched: 0, synced: 0, skipped: 0 };
  const seen = new Set<string>();
  let pageToken = "";
  do {
    if (seen.has(pageToken)) return { data: null, error: "Gmail returned a repeated page. Retry the sync.", disconnected: false, unauthorized: false };
    seen.add(pageToken);
    const result = await apiFetch<SyncPage>("/api/integrations/google/sync", {
      method: "POST", body: JSON.stringify({ pageToken }),
    });
    if (!result.data) return result;
    totals.fetched += result.data.fetched;
    totals.synced += result.data.synced;
    totals.skipped += result.data.skipped;
    pageToken = result.data.nextPageToken ?? "";
  } while (pageToken);
  return {data: totals, error: null, disconnected: false, unauthorized: false};
}
