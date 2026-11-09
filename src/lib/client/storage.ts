"use client";

/**
 * Small wrappers around localStorage. Only two things are ever stored: the
 * host key (host's browser, §7) and the per-session device token (student's
 * device, §7). Drafts are never stored (§10.9 rule 4).
 */
const memory = new Map<string, string>();

function get(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}
function set(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
}
function remove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  memory.delete(key);
}

export const hostKeyStore = {
  get: (id: string) => get(`hr:host:${id}`),
  set: (id: string, key: string) => set(`hr:host:${id}`, key),
  clear: (id: string) => remove(`hr:host:${id}`),
};

export const deviceTokenStore = {
  get: (id: string) => get(`hr:dev:${id}`),
  set: (id: string, token: string) => set(`hr:dev:${id}`, token),
  clear: (id: string) => remove(`hr:dev:${id}`),
};
