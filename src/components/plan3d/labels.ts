/** "bedroom" → "Bedroom", "dining_hall" → "Dining hall" – fallback when a room has no name. */
export function roomKindLabel(kind: string): string {
  const s = kind.replace(/_/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : "Room";
}
