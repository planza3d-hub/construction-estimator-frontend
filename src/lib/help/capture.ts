// A picture or a short film of this tab, made by the browser itself. That also
// shows the 3D views, which a page cannot copy on its own.

type Choice = DisplayMediaStreamOptions & { preferCurrentTab?: boolean; selfBrowserSurface?: "include" };

export const canCapture = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/.test(navigator.userAgent);

const stamp = () => new Date().toTimeString().slice(0, 8).replaceAll(":", ".");
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const look = (rate: number) => navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "browser", frameRate: rate } as MediaTrackConstraints, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" } as Choice);

/** Null when the person changed their mind. */
async function ask(rate: number): Promise<MediaStream | null> {
  try {
    return await look(rate);
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotAllowedError") return null;
    throw e;
  }
}

/** Playing means the first picture of the tab has arrived. */
async function playing(s: MediaStream) {
  const v = document.createElement("video");
  v.srcObject = s;
  v.muted = true;
  // a page that stands still may send nothing at first: one restless pixel helps
  const dot = document.createElement("i");
  dot.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:1px;z-index:99;pointer-events:none";
  document.body.append(dot);
  let n = 0;
  const nudge = setInterval(() => (dot.style.background = n++ % 2 ? "#888" : "#999"), 80);
  try {
    await v.play();
  } finally {
    clearInterval(nudge);
    dot.remove();
  }
  return v;
}

export async function screenshot(): Promise<File | null> {
  const s = await ask(10);
  if (!s) return null;
  try {
    const v = await playing(s);
    // the browser's own question fades out first
    await pause(450);
    const k = Math.min(1, 2560 / v.videoWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return await toFile(c, `Screenshot ${stamp()}`);
  } finally {
    s.getTracks().forEach((t) => t.stop());
  }
}

/** PNG keeps letters sharp; a view full of colours is too large for that. */
export async function toFile(c: HTMLCanvasElement, name: string): Promise<File> {
  const blob = (type: string, q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be made."))), type, q));
  const png = await blob("image/png");
  const b = png.size > 3_000_000 ? await blob("image/jpeg", 0.88) : png;
  return new File([b], `${name}.${b.type === "image/png" ? "png" : "jpg"}`, { type: b.type });
}

export const FILM_SECONDS = 60;
const FRAMES = 15;

export interface Film {
  stop: () => void;
  /** Comes when it was stopped here, by the browser's own button or by the time. */
  done: Promise<File>;
}

/** The first film of a session can take the browser several seconds to begin,
 *  and all until then would be lost. This waits for it with a throw-away one. */
async function warm(s: MediaStream, options: MediaRecorderOptions, ended: AbortSignal) {
  const r = new MediaRecorder(s, options);
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((ok, no) => {
      const fail = () => no(new Error("The browser did not start recording. Please try again."));
      late = setTimeout(fail, 20_000);
      ended.addEventListener("abort", fail);
      r.ondataavailable = (e) => e.data.size && ok();
      r.onerror = fail;
      r.start(200);
    });
  } finally {
    clearTimeout(late);
    if (r.state !== "inactive") r.stop();
  }
}

/** `ready` is told once the person has chosen what to film. */
export async function record(ready: () => void): Promise<Film | null> {
  const s = await ask(FRAMES);
  if (!s) return null;
  ready();
  const ended = new AbortController();
  s.getVideoTracks()[0].addEventListener("ended", () => ended.abort());
  // A tab only sends a picture when something moves, and from too few of them
  // the browser may write an empty film. So they are painted at a steady pace.
  const v = await playing(s);
  const c = document.createElement("canvas");
  const k = Math.min(1, 1920 / v.videoWidth);
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  const g = c.getContext("2d")!;
  const paint = () => g.drawImage(v, 0, 0, c.width, c.height);
  paint();
  const pace = setInterval(paint, 1000 / FRAMES);
  const type = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
  const options = { mimeType: type, videoBitsPerSecond: 2_200_000 };
  const painted = c.captureStream(FRAMES);
  try {
    await warm(painted, options, ended.signal);
  } catch (e) {
    clearInterval(pace);
    s.getTracks().forEach((t) => t.stop());
    throw e;
  }
  const r = new MediaRecorder(painted, options);
  const parts: Blob[] = [];
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stop = () => r.state !== "inactive" && r.stop();
  const end = setTimeout(stop, FILM_SECONDS * 1000);
  ended.signal.addEventListener("abort", stop);
  const done = new Promise<File>((ok, no) => {
    r.onstop = () => {
      clearTimeout(end);
      clearInterval(pace);
      s.getTracks().forEach((t) => t.stop());
      v.srcObject = null;
      if (!parts.length) return no(new Error("Nothing was recorded. Please try again."));
      const t = (r.mimeType || "video/webm").split(";")[0];
      ok(new File(parts, `Recording ${stamp()}.${t === "video/mp4" ? "mp4" : "webm"}`, { type: t }));
    };
  });
  r.start(1000);
  return { stop, done };
}
