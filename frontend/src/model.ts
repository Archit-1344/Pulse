export type Update = {
  kind: "speaker" | "closure" | "budget" | "advance";
  at: number;
  targets: string[];
  amount: number | null;
};
export type Festival = {
  name: string;
  attendees: number;
  slots: string[];
  minutes: number;
  budget: number;
  events: {
    id: string;
    name: string;
    attendance: number;
    staff: number;
    priority: number;
    cost: number;
    deposit: number;
    speaker: string | null;
    slots: number[];
    equipment: string[];
    preferred: string;
  }[];
  volunteers: { id: string; slots: number[] }[];
  venues: {
    id: string;
    name: string;
    capacity: number;
    cost: number;
    equipment: string[];
    slots: number[];
  }[];
};
export type Row = {
  id: string;
  slot: number | null;
  room: string | null;
  status: string;
  team: string[];
  staff: number;
  cost: number;
};
export type Plan = {
  version: number;
  at: number;
  closed: string[];
  missing: string[];
  rows: Row[];
  budget: number;
  spend: number;
  remaining: number;
  completed: number;
  retained: number;
  incurred: number;
  committed: number;
  delta: number;
  optimal: boolean;
  unassigned: string[][];
  unused: string[];
  off: string[][];
  update: Update | null;
  changes: {
    id: string;
    action: string;
    reason: string;
    before: Row | null;
    after: Row;
    delta: number;
  }[];
};
export type Run = {
  message?: string;
  id: string;
  festival: Festival;
  versions: Plan[];
  updates: Update[];
};
export const money = (n: number) =>
  (n < 0 ? "−" : "") + "₹" + Math.abs(n).toLocaleString("en-IN");
export function nextUpdate(run: Run) {
  const used = run.versions.slice(1);
  if (
    used.some(
      (p, i) => JSON.stringify(p.update) !== JSON.stringify(run.updates[i]),
    )
  )
    return;
  return run.updates[used.length];
}
export function csv(f: Festival, p: Plan) {
  const quote = (s: unknown) =>
    '"' +
    String(s ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return [
    [
      "Version",
      "Event ID",
      "Name",
      "Start",
      "Minutes",
      "Room ID",
      "Venue",
      "Staff",
      "Volunteers",
      "Status",
      "Cost INR",
      "Change",
      "Reason",
    ],
    ...p.rows.map((r, i) => {
      const c = p.changes.find((x) => x.id === r.id);
      return [
        p.version,
        r.id,
        f.events[i].name,
        r.slot == null ? "" : f.slots[r.slot],
        r.slot == null ? "" : f.minutes,
        r.room,
        f.venues.find((v) => v.id === r.room)?.name,
        r.staff,
        r.team.join(" "),
        r.status,
        r.cost,
        c?.action,
        c?.reason,
      ];
    }),
  ]
    .map((line) => line.map(quote).join(","))
    .join("\r\n");
}
