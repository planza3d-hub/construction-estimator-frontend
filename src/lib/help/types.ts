export type Kind = "bug" | "question" | "idea" | "account";
export type Impact = "blocked" | "some" | "small";
export type State = "new" | "working" | "waiting" | "solved";

export interface Last {
  by: "person" | "team";
  name: string;
  text: string;
  at: string;
}

export interface Row {
  id: string;
  number: number;
  kind: Kind;
  area: string;
  title: string;
  impact: Impact;
  state: State;
  stars: number | null;
  created_at: string;
  updated_at: string;
  /** Something in it was not read yet. */
  news: boolean;
  last: Last | null;
}

export interface DeskRow extends Row {
  name: string;
  email: string;
  assigned_to: string;
  answered: boolean;
  files: number;
}

export interface Figures {
  new: number;
  working: number;
  waiting: number;
  solved: number;
  blocked: number;
  solved_week: number;
  first_minutes: number | null;
  stars: number | null;
  rated: number;
}

export interface Kept {
  id: string;
  name: string;
  type: string;
  size: number;
}

export interface Message {
  id: string;
  by: "person" | "team" | "note" | "event";
  name: string;
  text: string;
  at: string;
  files: Kept[];
}

export interface Context {
  page?: string;
  browser?: string;
  screen?: string;
  language?: string;
  version?: string;
  errors?: { at: string; text: string }[];
}

export interface Talk extends Omit<Row, "news" | "last"> {
  /** Opens it without an account; only told to the person. */
  key?: string;
  name: string;
  email: string;
  phone: string;
  signed_in: boolean;
  seen_by_person: boolean;
  assigned_to: string;
  assignee?: string | null;
  stars_note: string;
  solved_at: string | null;
  context?: Context;
  alerts?: { channel: Channel; event: string; state: AlertState; at: string }[];
  messages: Message[];
}

export interface Ask {
  kind: Kind;
  area: string;
  title: string;
  text: string;
  impact: Impact;
  phone: string;
  context: Context;
  name?: string;
  email?: string;
  website?: string;
}

export interface Made {
  id: string;
  number: number;
  key: string;
}

/** One request, opened as its person, as the team or with the key of its link. */
export type Where = { id: string; team?: boolean } | { key: string };

export type Channel = "whatsapp" | "email";
export type AlertState = "held" | "waiting" | "sending" | "sent" | "failed";

export interface AlertData {
  phones: { name: string; number: string }[];
  emails: string[];
  replies: boolean;
  only_blocked: boolean;
  tell_person: boolean;
  address: string;
}

export interface AlertLine {
  id: string;
  request_id: string | null;
  number: number | null;
  channel: Channel;
  to: string;
  event: string;
  subject: string;
  state: AlertState;
  error: string;
  tries: number;
  at: string;
}

export interface AlertSettings {
  data: AlertData;
  whatsapp: { shown: string; text: string } | null;
  email: { from: string; host: string } | null;
  log: AlertLine[];
  template: string;
}
