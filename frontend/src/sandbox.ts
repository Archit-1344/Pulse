import {
  type Festival,
  type Update,
  type Plan,
  type Row,
  type Run,
  nextUpdate,
  money,
} from "./model";
export function validate(f: Festival) {
  const num = (x: number, min = 0, max = 1e8) =>
    Number.isInteger(x) && x >= min && x <= max;
  if (
    typeof f.name !== "string" ||
    !f.name.trim() ||
    !num(f.budget) ||
    !num(f.attendees, 1, 100000) ||
    !num(f.minutes, 1, 720) ||
    !num(f.slots.length, 1, 48)
  )
    throw Error("Check the name, audience, budget and time blocks.");
  if (
    !Array.isArray(f.events) ||
    !Array.isArray(f.venues) ||
    !Array.isArray(f.volunteers) ||
    !Array.isArray(f.slots) ||
    f.venues.some((v) => !v.name || v.capacity === undefined) ||
    f.events.some(
      (e) =>
        !e.name ||
        e.priority === undefined ||
        (e.speaker != null &&
          (typeof e.speaker !== "string" ||
            !/^[a-zA-Z0-9_-]{1,32}$/.test(e.speaker))),
    )
  )
    throw Error(
      "Check festival lists, venue capacities, event priorities and speakers.",
    );
  let end = 0;
  for (const t of f.slots) {
    const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t) || m < end || m + f.minutes > 1440)
      throw Error("Enter non-overlapping start times in HH:MM order.");
    end = m + f.minutes;
  }
  for (const [items, max] of [
    [f.events, 150],
    [f.venues, 40],
    [f.volunteers, 500],
  ] as const) {
    if (
      !num(items.length, 1, max) ||
      new Set(items.map((a) => a.id)).size !== items.length
    )
      throw Error(
        "Each list needs at least one entry and unique IDs. Limits are 150 events, 40 venues and 500 volunteers.",
      );
    for (const a of items) {
      if (
        typeof a.id !== "string" ||
        !/^[A-Za-z0-9_-]{1,32}$/.test(a.id) ||
        !Array.isArray(a.slots) ||
        a.slots.some((t) => !num(t, 0, f.slots.length - 1)) ||
        new Set(a.slots).size !== a.slots.length
      )
        throw Error("Check ID or block numbers for " + a.id);
      if (
        "name" in a &&
        (typeof a.name !== "string" ||
          !a.name.trim() ||
          !num(a.cost) ||
          !Array.isArray(a.equipment) ||
          a.equipment.some((x) => !/^[A-Za-z0-9_-]{1,32}$/.test(x)))
      )
        throw Error("Check name, cost and equipment for " + a.id);
      if ("capacity" in a && !num(a.capacity, 1, 100000))
        throw Error("Invalid capacity for " + a.id);
      if (
        "priority" in a &&
        (!num(a.priority, 1, 5) ||
          !num(a.deposit ?? 0, 0, a.cost) ||
          !num(a.staff, 1, 500) ||
          !num(a.attendance, 1, 100000) ||
          !a.slots.length ||
          !f.venues.some((v) => v.id === a.preferred))
      )
        throw Error("Check event requirements and preferred venue for " + a.id);
    }
  }
}
export function checkUpdate(f: Festival, p: Plan, u: Update) {
  if (
    !Number.isInteger(u.at) ||
    u.at < p.at ||
    u.at > f.slots.length ||
    (u.kind === "advance" && u.at === p.at)
  )
    throw Error(
      "Choose a valid block at or after the current time. Advance requires a later block.",
    );
  if (
    u.kind === "budget" &&
    (!Number.isInteger(u.amount) || u.amount! < 0 || u.amount! > 1e8)
  )
    throw Error("Enter a valid total budget in whole rupees.");
  const allowed =
    u.kind === "closure"
      ? f.venues.filter((v) => !p.closed.includes(v.id)).map((v) => v.id)
      : f.events
          .map((e) => e.speaker)
          .filter((x) => x && !p.missing.includes(x));
  if (
    ["speaker", "closure"].includes(u.kind) &&
    (!u.targets.length || u.targets.some((x) => !allowed.includes(x)))
  )
    throw Error("Select available speakers or venues.");
}
// The portable demo uses bounded searches for custom inputs. The server uses CP-SAT.
export function simulate(f: Festival, prev?: Run, u?: Update): Plan {
  validate(f);
  const p = prev?.versions.at(-1),
    at = u?.at ?? 0;
  if (p && u) checkUpdate(f, p, u);
  const closed = [
      ...(p?.closed ?? []),
      ...(u?.kind === "closure" ? u.targets : []),
    ],
    missing = [
      ...(p?.missing ?? []),
      ...(u?.kind === "speaker" ? u.targets : []),
    ];
  const budget = u?.amount ?? p?.budget ?? f.budget;
  const free = f.slots.map((_, t) =>
      f.volunteers.filter((a) => a.slots.includes(t)).map((a) => a.id),
    ),
    off = f.slots.map((_, t) =>
      f.volunteers.filter((a) => !a.slots.includes(t)).map((a) => a.id),
    );
  const base: Row[] = f.events.map((e, i) => {
    const r = p?.rows[i];
    if (r && (r.slot === null || r.slot < at))
      return { ...r, status: r.slot === null ? "Cancelled" : "Completed" };
    return {
      id: e.id,
      room: null,
      slot: null,
      status: "Cancelled",
      staff: 0,
      team: [],
      cost: e.deposit || 0,
    };
  });
  const incurred = base.reduce((sum, r) => sum + r.cost, 0);
  if (incurred > budget)
    throw Error(
      "Already incurred " +
        money(incurred) +
        ". Shortfall " +
        money(incurred - budget) +
        ".",
    );
  const jobs = f.events.flatMap((e, i) => {
    const b = p?.rows[i];
    if (
      (b && (b.slot === null || b.slot < at)) ||
      (e.speaker && missing.includes(e.speaker))
    )
      return [];
    const opts = e.slots
      .filter((t) => t >= at)
      .flatMap((t) =>
        f.venues
          .filter(
            (v) =>
              v.slots.includes(t) &&
              !closed.includes(v.id) &&
              v.capacity >= e.attendance &&
              e.equipment.every((x) => v.equipment.includes(x)),
          )
          .map((v) => ({
            v,
            t,
            cost: v.cost + e.cost - base[i].cost,
            shift:
              2 * Number(t !== (b?.slot ?? e.slots[0])) +
              Number(v.id !== (b?.room ?? e.preferred)),
          })),
      );
    return [{ i, e, opts, min: Math.min(...opts.map((x) => x.cost)) }];
  });
  let rows = base,
    best = -Infinity;
  for (let k = 0; k < 12; k++) {
    const trial = base.slice(),
      booked = new Set<string>(),
      used = free.map(() => 0),
      att = free.map(() => 0);
    let total = incurred,
      count = 0,
      priority = 0,
      moves = 0;
    jobs.sort(
      (a, b) =>
        [
          b.e.priority - a.e.priority,
          a.opts.length - b.opts.length,
          a.min - b.min,
          a.e.slots[0] - b.e.slots[0],
          b.e.attendance - a.e.attendance,
          b.e.staff - a.e.staff,
        ][k % 6] ||
        b.e.priority - a.e.priority ||
        a.i - b.i,
    );
    for (const { e, i, opts } of jobs) {
      const pick = opts
        .sort(
          (a, b) =>
            (k < 6 ? a.shift - b.shift : 0) ||
            a.cost - b.cost ||
            a.shift - b.shift ||
            a.v.capacity - b.v.capacity,
        )
        .find(
          ({ v, t, cost }) =>
            total + cost <= budget &&
            !booked.has(v.id + "@" + t) &&
            (!e.speaker || !booked.has("!" + e.speaker + "@" + t)) &&
            used[t] + e.staff <= free[t].length &&
            att[t] + e.attendance <= f.attendees,
        );
      if (!pick) continue;
      const { t, v, cost, shift } = pick;
      booked.add(v.id + "@" + t);
      if (e.speaker) booked.add("!" + e.speaker + "@" + t);
      used[t] += e.staff;
      att[t] += e.attendance;
      total += cost;
      count++;
      priority += e.priority;
      moves += shift;
      trial[i] = {
        id: e.id,
        slot: t,
        room: v.id,
        team: [],
        cost: e.cost + v.cost,
        staff: e.staff,
        status:
          t !== e.slots[0]
            ? "Rescheduled"
            : e.preferred !== v.id
              ? "Relocated"
              : "Scheduled",
      };
    }
    const score = count * 1e6 + priority * 1000 - moves - total / 1e9;
    if (score > best) {
      rows = trial;
      best = score;
    }
  }
  const loads = new Map<string, number>();
  for (const [t, available] of free.entries()) {
    const block = rows.filter((r) => r.slot === t);
    for (const r of block) {
      const old = p?.rows.find((b) => r.id === b.id && b.slot === t);
      if (old) r.team = old.team.slice();
      for (const id of r.team) available.splice(available.indexOf(id), 1);
    }
    for (const r of block) {
      if (!r.team.length)
        r.team = available
          .sort((a, b) => (loads.get(a) || 0) - (loads.get(b) || 0))
          .splice(0, r.staff);
      if (r.team.length !== r.staff) throw Error("Staff conflict");
      r.team.forEach((a) => loads.set(a, (loads.get(a) || 0) + 1));
    }
  }
  const spend = rows.reduce((a, r) => a + r.cost, 0);
  const changes: Plan["changes"] = [];
  rows.forEach((r, i) => {
    const b = p?.rows[i],
      e = f.events[i];
    if (b ? JSON.stringify(r) === JSON.stringify(b) : r.status === "Scheduled")
      return;
    const action =
      r.status === "Completed"
        ? "Completed"
        : r.slot === null
          ? "Cancelled"
          : r.slot !== (b?.slot ?? e.slots[0])
            ? "Rescheduled"
            : r.room !== (b?.room ?? e.preferred)
              ? "Relocated"
              : "Restaffed";
    const cause =
      e.speaker && missing.includes(e.speaker)
        ? e.speaker + " withdrew. "
        : closed.includes(b?.room ?? e.preferred)
          ? (b?.room ?? e.preferred) + " closed. "
          : u?.kind === "budget"
            ? "Budget revised to " + money(budget) + ". "
            : "";
    const reason =
      action === "Completed"
        ? "Block ended. Assignment locked."
        : cause +
          (r.slot === null
            ? "No placement found within room, shift, time and budget limits for priority " +
              e.priority +
              "."
            : r.room +
              " fits " +
              e.attendance +
              " people at " +
              f.slots[r.slot] +
              " with " +
              r.staff +
              " volunteers.");
    changes.push({
      id: r.id,
      action,
      before: b ?? null,
      after: r,
      reason,
      delta: b ? r.cost - b.cost : 0,
    });
  });
  return {
    rows,
    at,
    closed,
    missing,
    budget,
    spend,
    incurred,
    committed: spend - incurred,
    remaining: budget - spend,
    update: u ?? null,
    completed: rows.filter((r) => r.status === "Completed").length,
    retained: rows.filter((r) => r.slot !== null).length,
    delta: p ? spend - p.spend : 0,
    version: p ? p.version + 1 : 0,
    optimal: false,
    changes,
    off,
    unassigned: free,
    unused: f.volunteers.filter((a) => !loads.has(a.id)).map((a) => a.id),
  };
}
export function sandboxStep(run: Run, script: Run, u: Update) {
  return (run.id === "pulse" || run.id.startsWith("demo-")) &&
    JSON.stringify(nextUpdate(run)) === JSON.stringify(u)
    ? script.versions[run.versions.length]
    : simulate(run.festival, run, u);
}
