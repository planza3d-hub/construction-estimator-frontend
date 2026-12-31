import { Bug, CircleHelp, KeyRound, Lightbulb } from "lucide-react";
import { NAV } from "@/components/layout/nav";
import type { Impact, Kind, State } from "./types";

export const KINDS: { id: Kind; name: string; long: string; text: string; icon: typeof Bug; ask: string; more: string }[] = [
  { id: "bug", name: "Problem", long: "Report a problem", text: "Something is broken, wrong or too slow.", icon: Bug, ask: "What went wrong?", more: "What did you do, and what happened then?" },
  { id: "question", name: "Question", long: "Ask a question", text: "You want to know how something works.", icon: CircleHelp, ask: "What would you like to know?", more: "What are you trying to do?" },
  { id: "idea", name: "Idea", long: "Suggest an idea", text: "Something is missing or could be better.", icon: Lightbulb, ask: "What would make this better?", more: "How would it help your work?" },
  { id: "account", name: "Account", long: "Account and sign-in", text: "Password, role or a person in your team.", icon: KeyRound, ask: "What do you need?", more: "Who is it about?" },
];
export const kindOf = (k: Kind) => KINDS.find((x) => x.id === k)!;

export const IMPACTS: { id: Impact; name: string; text: string }[] = [
  { id: "blocked", name: "I can’t go on", text: "It stops my work" },
  { id: "some", name: "It slows me down", text: "There is a way around" },
  { id: "small", name: "It’s small", text: "Good to know, no hurry" },
];
export const IMPACT_DESK: Record<Impact, string> = { blocked: "Blocked", some: "Normal", small: "Low" };

/** The same step, in the person's words and in the team's. */
export const STATES: Record<State, { person: string; team: string; tone: "info" | "warning" | "primary" | "success" }> = {
  new: { person: "Received", team: "New", tone: "info" },
  working: { person: "In progress", team: "In progress", tone: "warning" },
  waiting: { person: "Answered", team: "Waiting for them", tone: "primary" },
  solved: { person: "Solved", team: "Solved", tone: "success" },
};

export const AREAS = [...NAV.filter((n) => n.href !== "/help").map((n) => n.label), "Signing in", "Something else"];

export function areaOf(path: string): string {
  return NAV.find((n) => n.href !== "/help" && (path === n.href || path.startsWith(`${n.href}/`)))?.label ?? "";
}

export function size(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function minutes(m: number | null): string {
  if (m === null) return "–";
  if (m < 1) return "under 1 min";
  if (m < 60) return `${m} min`;
  return m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
}
