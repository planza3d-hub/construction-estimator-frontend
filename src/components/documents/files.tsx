"use client";
import * as React from "react";
import { request } from "@/lib/api";

/** How pictures of a paper are fetched: with the sign-in, or with the key of a link. */
const Where = React.createContext<(id: string) => string>((id) => `/docs/files/${id}`);
export const FilesFrom = Where.Provider;
export const usePath = () => React.useContext(Where);

const known = new Map<string, Promise<string>>();
/** "file:<id>" or an id → an address the browser can show. Others stay as they are. */
export function address(src: string, path: (id: string) => string): Promise<string> {
  const id = src.replace(/^file:/, "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return Promise.resolve(src);
  const p = path(id);
  let u = known.get(p);
  if (!u) {
    u = request<Blob>(p, { blob: true, noAuthRedirect: true }).then((b) => URL.createObjectURL(b));
    u.catch(() => known.delete(p));
    known.set(p, u);
  }
  return u;
}
export function usePicture(src: string | null | undefined): string | null {
  const path = usePath();
  const [got, setGot] = React.useState<{ src: string; url: string } | null>(null);
  React.useEffect(() => {
    if (!src) return;
    let on = true;
    address(src, path).then((url) => on && setGot({ src, url }), () => {});
    return () => { on = false; };
  }, [src, path]);
  return src && got?.src === src ? got.url : null;
}
