"use client";

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string; offline?: boolean };

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; rawBody?: string; headers?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: opts.method ?? "GET",
      headers: { "content-type": "application/json", ...(opts.headers ?? {}) },
      body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: (data as { error?: string }).error ?? "Something went wrong" };
    return { ok: true, status: res.status, data: data as T };
  } catch {
    return { ok: false, status: 0, error: "You're offline. Retrying…", offline: true };
  }
}
