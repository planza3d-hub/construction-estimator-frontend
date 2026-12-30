// Centralised react-query keys. Prefix-based so invalidation can be broad or narrow.

export const qk = {
  me: ["auth", "me"] as const,
  capabilities: ["capabilities"] as const,
  users: ["users"] as const,

  locations: ["reference", "locations"] as const,
  resolve: (state: string, city: string) => ["reference", "resolve", state, city] as const,
  options: ["reference", "options"] as const,
  defaults: (subtype: string) => ["reference", "defaults", subtype] as const,
  norms: ["reference", "norms"] as const,

  projects: {
    all: ["projects"] as const,
    list: () => ["projects", "list"] as const,
    detail: (id: string) => ["projects", "detail", id] as const,
    plans: (id: string) => ["projects", "detail", id, "plans"] as const,
    estimates: (id: string) => ["projects", "detail", id, "estimates"] as const,
  },

  estimate: (id: string) => ["estimates", id] as const,
  finished: (projectId: string) => ["finished", projectId] as const,
  compare: (a: string, b: string) => ["estimates", "compare", a, b] as const,

  planner: {
    status: ["planner", "status"] as const,
    rules: (at: unknown) => ["planner", "rules", at] as const,
    cost: (choice: string, at: unknown) => ["planner", "cost", choice, at] as const,
  },

  trends: {
    pulse: (days: number) => ["trends", "pulse", days] as const,
    rooms: (days: number) => ["trends", "rooms", days] as const,
    looks: (ask: object) => ["trends", "looks", ask] as const,
  },

  rates: {
    all: ["rates"] as const,
    list: (state: string | null, city: string | null, source: string | null) =>
      ["rates", "list", state, city, source] as const,
    materials: ["rates", "materials"] as const,
  },
};
