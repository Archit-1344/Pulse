import { type Run, type Update, type Festival, money } from "./model";
export type Answer = {
  answer: string;
  update?: Update;
  draft?: Festival;
  link?: string;
};
export function localAnswer(run: Run, q: string, admin: boolean): Answer {
  const f = run.festival,
    p = run.versions.at(-1)!,
    s = q.toLowerCase().trim(),
    has = (pattern: RegExp) => pattern.test(s);
  const venue = (id: string | null) => f.venues.find((v) => v.id === id);
  const match = (x: { name: string; id: string }) =>
    s.includes(x.name.toLowerCase()) ||
    s.split(/[^a-z0-9_-]/).includes(x.id.toLowerCase());
  const vs = f.venues.filter(match),
    events = f.events.filter(match);
  const time = s.match(/\b(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/);
  let at = p.at;
  if (time) {
    const half = time[3] || time[4];
    at = f.slots.indexOf(
      String(
        half
          ? (Number(time[1]) % 12) + (half === "pm" ? 12 : 0)
          : Number(time[1]),
      ).padStart(2, "0") +
        ":" +
        (time[2] || "00"),
    );
  }
  if (has(/end of day|finish festival/)) at = f.slots.length;
  if (time && at < 0)
    return {
      answer:
        "Use a listed block start. Options are " + f.slots.join(", ") + ".",
    };
  const action = (
    kind: Update["kind"],
    targets: string[] = [],
    amount: number | null = null,
  ) => ({
    answer:
      "Review the proposed " +
      kind +
      " update at " +
      (f.slots[at] || "festival close") +
      ". Nothing has been applied.",
    update: { kind, at, targets, amount },
  });
  if (admin) {
    if (has(/new plan|edit plan|create (a )?(festival|plan)|build (a )?plan/))
      return {
        answer:
          "Start with the current data, edit the fields and select Generate plan. This creates a separate run.",
        link: "edit",
      };
    if (has(/close |shut |unavailable|closed/) && vs.length)
      return action(
        "closure",
        vs.map((v) => v.id),
      );
    if (has(/cancel|withdraw|speaker/) && !has(/why|which|who|what/)) {
      const ids = f.events
        .filter(
          (e) => e.speaker && (match(e) || s.includes(e.speaker.toLowerCase())),
        )
        .map((e) => e.speaker!);
      if (ids.length) return action("speaker", [...new Set(ids)]);
    }
    if (has(/advance|finish festival/)) return action("advance");
    if (has(/budget|sponsor|spend|spent|funds|balance/)) {
      const m = s
        .replaceAll(",", "")
        .replace(time?.[0] ?? "", "")
        .match(/(\d+(?:\.\d+)?)\s*(lakh|lac|k|%)?/);
      if (m && has(/set|cut|reduce|drop|budget to|increase|raise|withdraw/)) {
        let n =
          Number(m[1]) *
          (m[2] === "k"
            ? 1000
            : ["lakh", "lac"].includes(m[2] || "")
              ? 100000
              : 1);
        if (m[2] === "%") n = (p.budget * n) / 100;
        if (!has(/\bto\b/) && has(/by |%|cut|drop|reduce|raise|increase/))
          n = p.budget + (has(/increase|raise/) ? n : -n);
        return action("budget", [], Math.round(n));
      }
      return {
        answer:
          money(p.spend) +
          " allocated from " +
          money(p.budget) +
          ". " +
          money(p.remaining) +
          " remaining. Incurred costs total " +
          money(p.incurred) +
          ".",
        link: "budget",
      };
    }
    if (has(/volunteer|staff|shift/)) {
      const t = Math.min(at, f.slots.length - 1);
      return {
        answer:
          (p.unassigned[t] || []).length +
          " free at " +
          f.slots[t] +
          ". " +
          (p.unassigned[t] || []).join(", "),
        link: "staff",
      };
    }
    if (has(/change|impact/) && !events.length)
      return {
        answer:
          p.changes
            .filter((c) => c.action !== "Completed")
            .map((c) => c.id + " · " + c.action)
            .join("\n") || "No changes to upcoming events in this version.",
        link: "log",
      };
  }
  const describe = (i: number) => {
    const r = p.rows[i];
    return (
      f.events[i].name +
      " · " +
      (r.slot === null
        ? "Cancelled"
        : f.slots[r.slot] + " · " + venue(r.room)?.name + " · " + r.status)
    );
  };
  if (events.length) {
    const e = events[0],
      i = f.events.indexOf(e);
    const c = admin
      ? run.versions
          .flatMap((v) => v.changes)
          .filter((c) => c.id === e.id && c.action !== "Completed")
          .at(-1)
      : null;
    return {
      answer: describe(i) + (c ? "\n" + c.reason : ""),
      link: "event:" + e.id,
    };
  }
  if (vs.length) {
    const v = vs[0];
    return {
      answer:
        v.name +
        " · " +
        v.capacity +
        " seats · " +
        (p.closed.includes(v.id) ? "Closed" : "Open") +
        "\n" +
        f.events
          .map((_, i) => (p.rows[i].room === v.id ? describe(i) : ""))
          .filter(Boolean)
          .join("\n"),
      link: "venue:" + v.id,
    };
  }
  if (has(/map|direction|where/))
    return {
      answer: "Select a numbered pin to see the venue and its schedule.",
      link: "map",
    };
  if (has(/next|now|schedule|upcoming|cancel/)) {
    const list = p.rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) =>
        has(/cancel/)
          ? r.slot === null
          : r.slot !== null && r.slot >= p.at && (!time || at === r.slot),
      )
      .sort((a, b) => Number(a.r.slot) - Number(b.r.slot));
    return {
      answer:
        list
          .slice(0, 6)
          .map((x) => describe(x.i))
          .join("\n") || "No matching events.",
      link: "schedule",
    };
  }
  return {
    answer: admin
      ? "I can find events, show the budget and draft updates. Try “Close Maker Lab at 11:00”, “Cut budget by 30%”, “Speaker S02 cancelled” or “Create a plan”. Review changes before applying."
      : "Search by event or venue, ask “What’s next?” or open the campus map. Use the bookmark on an event to save it on this device.",
  };
}
