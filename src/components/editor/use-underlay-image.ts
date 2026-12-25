"use client";
import * as React from "react";
import { api } from "@/lib/api";

interface Loaded {
  fileId: string;
  url: string;
  natural: { width: number; height: number };
}

/**
 * Fetches an underlay file with auth, exposes an object URL and the image's
 * natural pixel size. The URL is revoked when the file changes or on unmount.
 */
export function useUnderlayImage(fileId: string | null | undefined) {
  const [loaded, setLoaded] = React.useState<Loaded | null>(null);
  const [failed, setFailed] = React.useState<{ fileId: string; error: unknown } | null>(null);

  React.useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    let url: string | null = null;
    api.files
      .objectUrl(fileId)
      .then(
        (u) =>
          new Promise<Loaded>((resolve, reject) => {
            url = u;
            const img = new Image();
            img.onload = () => resolve({ fileId, url: u, natural: { width: img.naturalWidth, height: img.naturalHeight } });
            img.onerror = () => reject(new Error("The underlay file could not be decoded as an image."));
            img.src = u;
          }),
      )
      .then((l) => {
        if (!cancelled) setLoaded(l);
      })
      .catch((error: unknown) => {
        if (!cancelled) setFailed({ fileId, error });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId]);

  const current = loaded && loaded.fileId === fileId ? loaded : null;
  const error = failed && failed.fileId === fileId ? failed.error : null;
  return { image: current, error, loading: !!fileId && !current && !error };
}
