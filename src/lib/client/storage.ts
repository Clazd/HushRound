"use client";

/**
 * Small wrappers around localStorage. What is ever stored: the host key
 * (host's browser, §7), the per-session device token (student's device, §7),
 * and in Sealed mode the professor's key share (host's browser), the class
 * rep's share until it is handed over (host's browser), and the rep's share
 * (rep's phone). Drafts are never stored (§10.9 rule 4).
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

/** Which session a join code led to on this device, so an old code still brings a joined phone back. */
export const joinCodeStore = {
  get: (code: string) => get(`hr:code:${code.toUpperCase()}`),
  set: (code: string, sessionId: string) => set(`hr:code:${code.toUpperCase()}`, sessionId),
};

export const deviceTokenStore = {
  get: (id: string) => get(`hr:dev:${id}`),
  set: (id: string, token: string) => set(`hr:dev:${id}`, token),
  clear: (id: string) => remove(`hr:dev:${id}`),
};

/** F16: the professor's Shamir share. Never sent to the server. */
export const hostShareStore = {
  get: (id: string) => get(`hr:share:host:${id}`),
  set: (id: string, share: string) => set(`hr:share:host:${id}`, share),
  clear: (id: string) => remove(`hr:share:host:${id}`),
};

/** F16: the class rep's share, kept on the host's device only until it is handed over. */
export const pendingRepShareStore = {
  get: (id: string) => get(`hr:share:pending-rep:${id}`),
  set: (id: string, share: string) => set(`hr:share:pending-rep:${id}`, share),
  clear: (id: string) => remove(`hr:share:pending-rep:${id}`),
};

/** F16: on the class rep's own phone. */
export const repShareStore = {
  get: (id: string) => get(`hr:share:rep:${id}`),
  set: (id: string, value: string) => set(`hr:share:rep:${id}`, value),
  clear: (id: string) => remove(`hr:share:rep:${id}`),
};

/** F20: one professor's side of a section compare (token, secret exponent, chosen topics). */
export const compareStore = {
  get: (id: string) => get(`hr:cmp:${id}`),
  set: (id: string, value: string) => set(`hr:cmp:${id}`, value),
  clear: (id: string) => remove(`hr:cmp:${id}`),
};
