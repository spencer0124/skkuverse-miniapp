import { useEffect, useState } from 'react';

const cache = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();

function load(src: string): Promise<unknown> {
  const cached = inflight.get(src);
  if (cached) return cached;

  const request = fetch(src)
    .then((res) => (res.ok ? res.json() : undefined))
    .catch(() => undefined)
    .then((data) => {
      if (data !== undefined) cache.set(src, data);
      inflight.delete(src);
      return data;
    });

  inflight.set(src, request);
  return request;
}

export function useLottieData(src?: string): unknown {
  const [data, setData] = useState<unknown>(() => (src ? cache.get(src) : undefined));

  useEffect(() => {
    if (!src) { setData(undefined); return; }

    const hit = cache.get(src);
    if (hit !== undefined) { setData(hit); return; }

    let active = true;
    load(src).then((loaded) => { if (active) setData(loaded); });
    return () => { active = false; };
  }, [src]);

  return data;
}
