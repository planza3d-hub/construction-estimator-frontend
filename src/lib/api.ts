// Typed HTTP client for the Rust backend (docs/api.md, v1).
import type { LookAsk, LookPage, LookRooms } from "./trends/looks";
import type { Days, Pulse } from "./trends/types";
import { trail } from "./help/trail";
import { tonesOf } from "@/lib/design/reference-pictures";
import type {
  AnalyzeResponse,
  CompareResponse,
  CreateProjectRequest,
  CreateUserRequest,
  DetectRoomsResponse,
  Estimate,
  StructuralModel,
  EstimateSummary,
  DesignReply,
  FrontDesign,
  FrontReply,
  FloorPlan,
  Capabilities,
  Health,
  ImportPlanResponse,
  ImportUnit,
  IntakeOptions,
  Issue,
  LocationsResponse,
  LoginRequest,
  LoginResponse,
  MaterialCatalogItem,
  NormsBook,
  Project,
  ProjectIntake,
  ProjectSummary,
  RateImportResponse,
  RateRow,
  RateUpsert,
  ResolveLocationResponse,
  SaveIntakeResponse,
  UpdateProjectRequest,
  UpdateUserRequest,
  User,
  RoomDesign,
} from "./types";
import type { Brief, Dir, Saved, Suggestion, Understood, Usual } from "./planner";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1").replace(
  /\/+$/,
  "",
);

const TOKEN_KEY = "ce.token";
const USER_KEY = "ce.user";

// ---------------------------------------------------------------- token storage

export const tokenStore = {
  get(): string | null {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(TOKEN_KEY);
  },
  set(token: string, user?: User): void {
    window.localStorage.setItem(TOKEN_KEY, token);
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  user(): User | null {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  },
  clear(): void {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  },
};

// ---------------------------------------------------------------- errors

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Server-reported issues, if the error details carry an `Issue[]`. */
  get issues(): Issue[] {
    const d = this.details;
    if (Array.isArray(d)) return d.filter(isIssue);
    if (d && typeof d === "object" && Array.isArray((d as { issues?: unknown }).issues)) {
      return ((d as { issues: unknown[] }).issues).filter(isIssue);
    }
    return [];
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

function isIssue(v: unknown): v is Issue {
  return !!v && typeof v === "object" && "message" in v && "severity" in v;
}

/** Human message for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isNetwork) return "Can't reach the server. Check that the API is running and try again.";
    return err.message || `Request failed (${err.status})`;
  }
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

// ---------------------------------------------------------------- core request

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
  /** Return the raw Response body as a Blob. */
  blob?: boolean;
  /** Do not redirect to /login on 401 (used by the login call itself). */
  noAuthRedirect?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  const url = `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `${url}?${s}` : url;
}

// ---------------------------------------------------------------- plan saving

const deletedPlans = new Set<string>();
/** Saves of one plan run one after another, in the order they were asked for. */
const saving = new Map<string, Promise<unknown>>();
/** This tab's own saves: version before → version after. */
const nextVersion = new Map<string, string>();

function savePlan(projectId: string, plan: FloorPlan, overwrite = false): Promise<FloorPlan> {
  const run = async () => {
    // An undone or still-open copy can carry a version this tab has since saved over.
    let version = plan.version;
    for (let n = version && nextVersion.get(`${plan.id}:${version}`); n; n = nextVersion.get(`${plan.id}:${n}`)) version = n;
    const saved = await request<FloorPlan>(`/projects/${projectId}/plans/${plan.id}`, {
      method: "PUT",
      query: { version: overwrite ? undefined : version },
      body: plan,
    });
    if (version && saved.version && saved.version !== version) nextVersion.set(`${plan.id}:${version}`, saved.version);
    return saved;
  };
  const job = (saving.get(plan.id) ?? Promise.resolve()).then(run, run);
  saving.set(plan.id, job);
  return job;
}

let redirecting = false;
type UnauthorizedHandler = (loginUrl: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** The AuthProvider registers a router-based handler so 401s use client navigation. */
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  unauthorizedHandler = fn;
}

function handleUnauthorized(): void {
  if (typeof window === "undefined" || redirecting) return;
  tokenStore.clear();
  if (window.location.pathname.startsWith("/login")) return;
  redirecting = true;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  const url = `/login?next=${next}`;
  if (unauthorizedHandler) {
    unauthorizedHandler(url);
    // Allow future redirects once navigation has happened.
    window.setTimeout(() => {
      redirecting = false;
    }, 1000);
  } else {
    window.location.replace(new URL(url, window.location.origin).toString());
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let code = `http_${res.status}`;
  let message = res.statusText || `Request failed (${res.status})`;
  let details: unknown = null;
  try {
    const text = await res.text();
    if (text) {
      const body = JSON.parse(text) as Partial<{ error: { code?: string; message?: string; details?: unknown } }>;
      if (body.error) {
        code = body.error.code ?? code;
        message = body.error.message ?? message;
        details = body.error.details ?? null;
      }
    }
  } catch {
    /* non-JSON error body: keep defaults */
  }
  return new ApiError(res.status, code, message, details);
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: opts.blob ? "*/*" : "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      headers,
      body,
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    trail(`${opts.method ?? "GET"} ${path}: no connection`);
    throw new ApiError(0, "network_error", "Network error", e instanceof Error ? e.message : null);
  }

  if (res.status === 401 && !opts.noAuthRedirect) {
    handleUnauthorized();
    throw await parseError(res);
  }
  if (!res.ok) {
    const e = await parseError(res);
    trail(`${opts.method ?? "GET"} ${path}: ${res.status} ${e.message}`);
    throw e;
  }

  if (opts.blob) return (await res.blob()) as T;
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function form(fields: Record<string, string | number | Blob | null | undefined>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v === null || v === undefined || v === "") continue;
    fd.append(k, v instanceof Blob ? v : String(v));
  }
  return fd;
}

// ---------------------------------------------------------------- endpoints

export const api = {
  health: () => request<Health>("/health"),
  capabilities: () => request<Capabilities>("/capabilities"),

  auth: {
    login: (body: LoginRequest) =>
      request<LoginResponse>("/auth/login", { method: "POST", body, noAuthRedirect: true }),
    me: () => request<User>("/auth/me"),
    changePassword: (body: { current: string; new: string }) =>
      request<void>("/auth/password", { method: "PUT", body }),
  },

  users: {
    list: () => request<User[]>("/users"),
    create: (body: CreateUserRequest) => request<User>("/users", { method: "POST", body }),
    update: (id: string, body: UpdateUserRequest) => request<User>(`/users/${id}`, { method: "PATCH", body }),
  },

  reference: {
    locations: () => request<LocationsResponse>("/locations"),
    resolve: (state: string, city: string) =>
      request<ResolveLocationResponse>("/locations/resolve", { query: { state, city } }),
    options: () => request<IntakeOptions>("/intake/options"),
    defaults: (subtype: string) => request<ProjectIntake>("/intake/defaults", { query: { subtype } }),
    validate: (intake: ProjectIntake, plans?: FloorPlan[]) =>
      request<Issue[]>("/intake/validate", { method: "POST", body: { intake, plans } }),
    norms: () => request<NormsBook>("/norms"),
  },

  projects: {
    list: () => request<ProjectSummary[]>("/projects"),
    get: (id: string) => request<Project>(`/projects/${id}`),
    create: (body: CreateProjectRequest) => request<Project>("/projects", { method: "POST", body }),
    update: (id: string, body: UpdateProjectRequest) =>
      request<Project>(`/projects/${id}`, { method: "PATCH", body }),
    remove: (id: string) => request<void>(`/projects/${id}`, { method: "DELETE" }),
    saveIntake: (id: string, intake: ProjectIntake) =>
      request<SaveIntakeResponse>(`/projects/${id}/intake`, { method: "PUT", body: intake }),
  },

  plans: {
    list: (projectId: string) => request<FloorPlan[]>(`/projects/${projectId}/plans`),
    create: (projectId: string, plan: FloorPlan) =>
      request<FloorPlan>(`/projects/${projectId}/plans`, { method: "POST", body: plan }),
    importDxf: (
      projectId: string,
      args: { file: File; name: string; levels: number; unit?: ImportUnit | null; scale?: number | null; part?: number | null },
    ) =>
      request<ImportPlanResponse>(`/projects/${projectId}/plans/import`, {
        method: "POST",
        form: form({ file: args.file, name: args.name, levels: args.levels, unit: args.unit, scale: args.scale, part: args.part }),
      }),
    uploadUnderlay: (projectId: string, args: { file: File; name: string; levels: number }) =>
      request<FloorPlan>(`/projects/${projectId}/plans/underlay`, {
        method: "POST",
        form: form({ file: args.file, name: args.name, levels: args.levels }),
      }),
    /** Fails with 409 when someone else saved the plan first, unless `overwrite`. */
    update: (projectId: string, plan: FloorPlan, opts?: { overwrite?: boolean }) => savePlan(projectId, plan, opts?.overwrite),
    remove: async (projectId: string, planId: string) => {
      await request<void>(`/projects/${projectId}/plans/${planId}`, { method: "DELETE" });
      deletedPlans.add(planId);
    },
    /** True when this tab deleted the plan, so unsaved edits to it are not wanted. */
    wasDeleted: (planId: string) => deletedPlans.has(planId),
    reorder: (projectId: string, planIds: string[]) =>
      request<FloorPlan[]>(`/projects/${projectId}/plans/order`, {
        method: "PUT",
        body: { plan_ids: planIds },
      }),
  },

  geometry: {
    detectRooms: (plan: FloorPlan) =>
      request<DetectRoomsResponse>("/geometry/detect-rooms", { method: "POST", body: { plan } }),
    analyze: (plan: FloorPlan) =>
      request<AnalyzeResponse>("/geometry/analyze", { method: "POST", body: { plan } }),
  },

  files: {
    /** Fetch with auth and return an object URL (caller revokes). */
    blob: (fileId: string) => request<Blob>(`/files/${fileId}`, { blob: true }),
    objectUrl: async (fileId: string) => {
      const blob = await request<Blob>(`/files/${fileId}`, { blob: true });
      return URL.createObjectURL(blob);
    },
  },

  designs: {
    /** Whether reference pictures can be read (a Claude key is set). */
    status: () => request<{ ready: boolean; max_pictures: number }>("/designs/status"),
    /** Claude turns the pictures into a design. Costs money on every call. */
    read: async (images: Blob[], room: string, wish = "") => {
      const fd = form({ room, wish, tones: await tonesOf(images) });
      images.forEach((b) => fd.append("image", b, "reference.jpg"));
      return request<DesignReply>("/designs/read", { method: "POST", form: fd });
    },
    /** Claude changes what the customer asks for and leaves the rest as it is. */
    revise: (ask: { wish: string; earlier: string; room: string; design: RoomDesign; images: Blob[]; view: Blob | null }) => {
      const fd = form({ wish: ask.wish, earlier: ask.earlier, room: ask.room, design: JSON.stringify({ ...ask.design, room_id: "", references: [] }) });
      ask.images.forEach((b) => fd.append("image", b, "attached.jpg"));
      if (ask.view) fd.append("view", ask.view, "room.jpg");
      return request<DesignReply>("/designs/revise", { method: "POST", form: fd });
    },
    /** Claude compares the 3D room with the pictures and corrects the design. */
    /** `wish` = what the customer asked for; it goes before the picture. */
    compare: async (images: Blob[], views: Blob[], design: RoomDesign, wish = "") => {
      const fd = form({ wish, design: JSON.stringify({ ...design, room_id: "", references: [] }), tones: await tonesOf(images, views[0]) });
      images.forEach((b) => fd.append("image", b, "reference.jpg"));
      views.forEach((b) => fd.append("view", b, "room.jpg"));
      return request<DesignReply>("/designs/compare", { method: "POST", form: fd });
    },
    /** The street side. `view` = the house as it stands, straight on; `house` = its measures. */
    front: {
      read: async (ask: { images: Blob[]; view: Blob | null; house: string; wish: string }) => {
        const fd = form({ tones: await tonesOf(ask.images), room: ask.house, wish: ask.wish || (ask.images.length ? "" : "A beautiful front") });
        ask.images.forEach((b) => fd.append("image", b, "reference.jpg"));
        if (ask.view) fd.append("view", ask.view, "house.jpg");
        return request<FrontReply>("/designs/front/read", { method: "POST", form: fd });
      },
      revise: (ask: { wish: string; earlier: string; house: string; design: FrontDesign; images: Blob[]; view: Blob | null }) => {
        const fd = form({ wish: ask.wish, earlier: ask.earlier, room: ask.house, design: JSON.stringify(ask.design) });
        ask.images.forEach((b) => fd.append("image", b, "attached.jpg"));
        if (ask.view) fd.append("view", ask.view, "front.jpg");
        return request<FrontReply>("/designs/front/revise", { method: "POST", form: fd });
      },
      /** Claude looks at the built front, next to the pictures if there are any, and corrects it. */
      compare: async (ask: { images: Blob[]; views: Blob[]; house: string; design: FrontDesign; wish: string }) => {
        const fd = form({ tones: ask.images.length ? await tonesOf(ask.images, ask.views[0]) : "", room: ask.house, design: JSON.stringify(ask.design), wish: ask.wish });
        ask.images.forEach((b) => fd.append("image", b, "reference.jpg"));
        ask.views.forEach((b) => fd.append("view", b, "front.jpg"));
        return request<FrontReply>("/designs/front/compare", { method: "POST", form: fd });
      },
    },
    keepReference: (projectId: string, picture: Blob, name: string) => {
      const fd = new FormData();
      fd.append("file", picture, `${name.replace(/[^\w. -]+/g, "_").slice(0, 80)}.jpg`);
      return request<{ id: string }>(`/projects/${projectId}/references`, { method: "POST", form: fd });
    },
  },

  /** What design magazines write about, measured by the trends service. */
  trends: {
    pulse: (days: Days) => request<Pulse>(`/trends/pulse?days=${days}`),
    /** Sections of real photos with a few covers each. */
    rooms: (days: Days) => request<LookRooms>(`/trends/rooms?days=${days}`),
    looks: (ask: LookAsk, page: number, signal?: AbortSignal) => request<LookPage>("/trends/looks", { query: { ...ask, page }, signal }),
    /** The photo itself, to read a design from it. */
    picture: (id: string) => request<Blob>(`/trends/looks/${encodeURIComponent(id)}/picture`, { blob: true }),
    refresh: () => request<void>("/trends/refresh", { method: "POST" }),
  },

  /** House plans for a plot and a wish list. */
  planner: {
    status: () => request<{ words: boolean; vastu_note: string }>("/planner/status"),
    /** The usual open space around the house in this place. */
    rules: (at: { state_code: string; city: string; plot_width: number; plot_depth: number; floors: number; facing: Dir }) =>
      request<Usual>("/planner/rules", { method: "POST", body: at }),
    suggest: (brief: Brief, seed: number, from?: Saved) => request<Suggestion>("/planner/suggest", { method: "POST", body: { brief, seed, from } }),
    /** Claude turns the client's own words into settings. */
    read: (brief: Brief, words: string) => request<Understood>("/planner/read", { method: "POST", body: { brief, words } }),
  },

  estimates: {
    generate: (projectId: string, label?: string) =>
      request<Estimate>(`/projects/${projectId}/estimates`, {
        method: "POST",
        body: label ? { label } : {},
      }),
    list: (projectId: string) => request<EstimateSummary[]>(`/projects/${projectId}/estimates`),
    get: (estimateId: string) => request<Estimate>(`/estimates/${estimateId}`),
    /** What the finished house really took, by group (lib/cost-check). */
    finished: (projectId: string) => request<Record<string, number>>(`/projects/${projectId}/finished`),
    keepFinished: (projectId: string, body: Record<string, number>) => request<Record<string, number>>(`/projects/${projectId}/finished`, { method: "PUT", body }),
    exportXlsx: (estimateId: string) =>
      request<Blob>(`/estimates/${estimateId}/export.xlsx`, { blob: true }),
    compare: (a: string, b: string) => request<CompareResponse>("/estimates/compare", { query: { a, b } }),
    preview: (intake: ProjectIntake, plans: FloorPlan[]) =>
      request<Estimate>("/estimate/preview", { method: "POST", body: { intake, plans } }),
  },

  structure: {
    /** Columns, beams and footings the BOQ will use (auto layout where columns aren't drawn). */
    preview: (intake: ProjectIntake, plans: FloorPlan[]) =>
      request<StructuralModel>("/structure/preview", { method: "POST", body: { intake, plans } }),
  },

  rates: {
    list: (q: { state?: string | null; city?: string | null; source?: string | null }) =>
      request<RateRow[]>("/rates", { query: q }),
    materials: () => request<MaterialCatalogItem[]>("/rates/materials"),
    upsert: (rows: RateUpsert[]) => request<RateRow[]>("/rates", { method: "PUT", body: rows }),
    importCsv: (file: File) =>
      request<RateImportResponse>("/rates/import", { method: "POST", form: form({ file }) }),
    exportCsv: (q: { state?: string | null; city?: string | null }) =>
      request<Blob>("/rates/export.csv", { query: q, blob: true }),
  },
};
