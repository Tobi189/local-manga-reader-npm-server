import { useEffect, useState } from "react";
import type { Settings } from "../shared";
export const url = (route: string, params: Record<string, string>) =>
  route + "?" + new URLSearchParams(params);
export async function api<T>(
  route: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  if (route === "/api/manga") await pending;
  const res = await fetch(route, {
    signal: signal ?? AbortSignal.timeout(600000),
    ...(body
      ? {
          method: "POST",
          ...(body instanceof FormData
            ? { body }
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
              }),
        }
      : {}),
  });
  if (res.status === 401 && route !== "/login")
    window.dispatchEvent(new Event("locked"));
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null)
    throw Error(data?.error || "Server unavailable. Please retry.");
  return data;
}
let pending = Promise.resolve();
export function save(body: {
  settings?: Partial<Settings>;
  manga?: string;
  chapter?: string;
}) {
  pending = pending
    .then(async () => {
      await api("/api/prefs", body, AbortSignal.timeout(15000));
    })
    .catch((e) => {
      notify("Changes could not be saved. " + e.message);
    });
}
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
}
export function useData<T>(
  key: string,
  revision = 0,
): { data?: T; error?: string } {
  const [result, set] = useState<{ id: string; data?: T; error?: string }>();
  const id = key + "#" + revision;
  useEffect(() => {
    if (!key) return;
    const c = new AbortController();
    api<T>(
      key,
      undefined,
      AbortSignal.any([c.signal, AbortSignal.timeout(60000)]),
    ).then(
      (data) => {
        if (!c.signal.aborted) set({ id, data });
      },
      (e) => {
        if (!c.signal.aborted) set({ id, error: e.message });
      },
    );
    return () => c.abort();
  }, [id, key]);
  return result?.id === id ? result : {};
}
export const route = (manga?: string, chapter?: string) =>
  manga
    ? "#" + new URLSearchParams({ manga, ...(chapter ? { chapter } : {}) })
    : "#library";
export type Preferences = {
  settings: Settings;
  change: (patch: Partial<Settings>) => void;
};
