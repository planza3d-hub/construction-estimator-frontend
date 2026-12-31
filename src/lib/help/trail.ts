// The last things that went wrong in this tab. They go along with a report, so
// nobody has to describe an error message. Kept in memory only.
import type { Context } from "./types";

const last: { at: string; text: string }[] = [];

/** Without what follows a `?`: links can carry keys. */
const tidy = (t: string) => t.replace(/\?[^\s"')]*/g, "").replace(/\/(shared|paper|tour|support)\/[^\s/"')]+/g, "/$1/…");

export function trail(text: string): void {
  const t = tidy(text).slice(0, 400);
  if (!t || last.at(-1)?.text === t) return;
  last.push({ at: new Date().toISOString(), text: t });
  if (last.length > 12) last.shift();
}

export function watch(): () => void {
  const failed = (e: ErrorEvent) => trail(`${e.message} (${e.filename.split("/").pop() ?? ""}:${e.lineno})`);
  const rejected = (e: PromiseRejectionEvent) => trail(e.reason instanceof Error ? `${e.reason.name}: ${e.reason.message}` : String(e.reason));
  window.addEventListener("error", failed);
  window.addEventListener("unhandledrejection", rejected);
  return () => {
    window.removeEventListener("error", failed);
    window.removeEventListener("unhandledrejection", rejected);
  };
}

/** "Chrome 141 on Windows": enough to repeat a problem, and readable. */
export function browserName(ua = navigator.userAgent): string {
  const pick = (re: RegExp) => ua.match(re)?.[1];
  const b = [
    ["Edge", pick(/Edg\/(\d+)/)],
    ["Samsung Internet", pick(/SamsungBrowser\/(\d+)/)],
    ["Opera", pick(/OPR\/(\d+)/)],
    ["Firefox", pick(/(?:Firefox|FxiOS)\/(\d+)/)],
    ["Chrome", pick(/(?:Chrome|CriOS)\/(\d+)/)],
    ["Safari", pick(/Version\/(\d+).*Safari/)],
  ].find((x) => x[1]);
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return [b ? `${b[0]} ${b[1]}` : "Unknown browser", os && `on ${os}`].filter(Boolean).join(" ");
}

export function here(page = tidy(window.location.pathname)): Context {
  return { page, browser: browserName(), screen: `${window.innerWidth} × ${window.innerHeight}, ${window.devicePixelRatio}x`, language: navigator.language, errors: [...last] };
}
