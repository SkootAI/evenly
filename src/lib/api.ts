/** Small fetch wrapper for the app's own API. Sends JSON, or a form as is. Throws with the server's message on failure. */
export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<T> {
  const form = init?.body instanceof FormData ? init.body : undefined;
  const res = await fetch(path, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body && !form ? { "content-type": "application/json" } : undefined,
    body: form ?? (init?.body ? JSON.stringify(init.body) : undefined),
    signal: init?.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong");
  return data as T;
}
