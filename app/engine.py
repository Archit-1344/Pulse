"""Scheduling, financial accounting and version differences."""

from collections import Counter
from ortools.sat.python import cp_model
from .schema import Festival, Update


def context(f, previous, update):
    closed, missing, budget, at = set(), set(), f.budget, 0
    if previous:
        if update is None:
            raise ValueError("Missing update")
        closed.update(previous["closed"])
        missing.update(previous["missing"])
        budget = previous["budget"]
        at = previous["at"]
        if not at <= update.at <= len(f.slots):
            raise ValueError("Update must be at the current or a later block boundary")
        at = update.at
        targets = set(update.targets)
        if update.kind == "closure":
            if not targets <= {v.id for v in f.venues} - closed:
                raise ValueError("Choose venues that are still open")
            closed.update(targets)
        elif update.kind == "speaker":
            if not targets <= {e.speaker for e in f.events if e.speaker} - missing:
                raise ValueError("Choose speakers who have not withdrawn")
            missing.update(targets)
        elif update.kind == "budget":
            budget = update.amount
        elif at == previous["at"]:
            raise ValueError("Choose a later time")
    return dict(at=at, budget=budget, closed=sorted(closed), missing=sorted(missing))


def index(plan):
    return {r["id"]: r for r in plan["rows"]} if plan else {}


def distribute(f, rows, old, at):
    """Volunteers are interchangeable on shift. Preserve existing teams first."""
    loads = Counter()
    for t in range(len(f.slots)):
        block = [r for r in rows if r["slot"] == t]
        free = {p.id for p in f.volunteers if t in p.slots}
        if t >= at:
            for r in block:
                prior = old.get(r["id"])
                if prior and prior["slot"] == t:
                    r["team"] = list(prior["team"])
                    free.difference_update(r["team"])
            for r in block:
                need = r["staff"] - len(r["team"])
                r["team"].extend(sorted(free, key=lambda p: (loads[p], p))[:need])
                free.difference_update(r["team"])
        for r in block:
            loads.update(r["team"])


def metrics(f, rows, prev):
    unassigned, off = [], []
    for t in range(len(f.slots)):
        busy = {p for r in rows if r["slot"] == t for p in r["team"]}
        unassigned.append(
            [p.id for p in f.volunteers if t in p.slots and p.id not in busy]
        )
        off.append([p.id for p in f.volunteers if t not in p.slots])
    total = sum(r["cost"] for r in rows)
    completed = [r for r in rows if r["status"] == "Completed"]
    paid = sum(
        r["cost"] if r["status"] == "Completed" else e.deposit
        for r, e in zip(rows, f.events)
    )
    return dict(
        spend=total,
        incurred=paid,
        committed=total - paid,
        delta=total - (prev["spend"] if prev else total),
        completed=len(completed),
        retained=sum(r["slot"] is not None for r in rows),
        unassigned=unassigned,
        off=off,
        unused=[p.id for p in f.volunteers if all(p.id not in r["team"] for r in rows)],
    )


def changes(f, result, prev):
    old = index(prev)
    entries = []
    rooms = {v.id: v for v in f.venues}
    for e, r in zip(f.events, result["rows"]):
        b = old.get(e.id)
        if b is None:
            if r["slot"] == e.slots[0] and r["room"] == e.preferred:
                continue
            b = dict(
                slot=e.slots[0], room=e.preferred, cost=0, team=[], status="Requested"
            )
        elif r == b:
            continue
        reasons = []
        if r["status"] == "Completed":
            action = "Completed"
            reasons.append("The block ended. Assignment and spending are locked.")
        else:
            action = (
                "Cancelled"
                if r["slot"] is None
                else "Rescheduled"
                if b["slot"] != r["slot"]
                else "Relocated"
                if b["room"] != r["room"]
                else "Restaffed"
            )
            if e.speaker in result["missing"]:
                reasons.append(
                    f"Required speaker {e.speaker} withdrew. No substitute is listed."
                )
            elif b["room"] in result["closed"]:
                reasons.append(f"{rooms[b['room']].name} closed.")
            elif prev and result["budget"] < prev["budget"]:
                reasons.append(f"Budget reduced to ₹{result['budget']:,}.")
            elif any(
                other["slot"] == b["slot"]
                and other["room"] == b["room"]
                and other["id"] != e.id
                for other in result["rows"]
            ):
                other = next(
                    other
                    for other in result["rows"]
                    if other["slot"] == b["slot"]
                    and other["room"] == b["room"]
                    and other["id"] != e.id
                )
                reasons.append(
                    f"{rooms[b['room']].name} is allocated to {other['id']} in that block."
                )
            elif b["room"] and rooms[b["room"]].capacity < e.attendance:
                reasons.append("The requested room is too small.")
            else:
                reasons.append(
                    "The planner reassigned shared resources across the timetable."
                )
            if r["slot"] is None and e.speaker not in result["missing"]:
                reasons.append(explain_drop(f, e, result))
            elif r["slot"] is not None:
                v = rooms[r["room"]]
                reasons.append(
                    f"{v.name} at {f.slots[r['slot']]} fits {e.attendance} in {v.capacity} seats with {len(r['team'])} volunteers."
                )
                small = [
                    x
                    for x in f.venues
                    if x.id not in result["closed"]
                    and set(e.equipment) <= set(x.equipment)
                    and x.capacity < e.attendance
                    and r["slot"] in x.slots
                ]
                if small:
                    x = max(small, key=lambda x: x.capacity)
                    reasons.append(f"{x.name} has only {x.capacity} seats.")
        entries.append(
            dict(
                id=e.id,
                action=action,
                reason=" ".join(reasons),
                before=b if prev else None,
                after=r,
                delta=r["cost"] - b["cost"] if prev else 0,
            )
        )
    return entries


def explain_drop(f, e, result):
    counts = Counter()
    for t in e.slots:
        if t < result["at"]:
            continue
        for v in f.venues:
            if (
                v.id in result["closed"]
                or t not in v.slots
                or not set(e.equipment) <= set(v.equipment)
            ):
                continue
            if v.capacity < e.attendance:
                counts["too small"] += 1
            elif any(r["room"] == v.id and r["slot"] == t for r in result["rows"]):
                counts["occupied"] += 1
            elif len(result["unassigned"][t]) < e.staff:
                counts["short of staff"] += 1
            elif e.cost + v.cost - e.deposit > result["remaining"]:
                counts["over budget"] += 1
    if not counts:
        return "No open equipped room in the allowed blocks."
    return (
        f"Priority {e.priority}/5. Options against the retained plan include "
        + ", ".join(f"{n} {k}" for k, n in counts.items())
        + "."
    )


def plan(f: Festival, prev=None, update: Update | None = None):
    state = context(f, prev, update)
    at = state["at"]
    old = index(prev)
    rooms = {v.id: v for v in f.venues}
    model = cp_model.CpModel()
    locked = {}
    choices = {}
    fixed = 0
    for e in f.events:
        prior = old.get(e.id)
        if prior and (prior["slot"] is None or prior["slot"] < at):
            locked[e.id] = dict(
                prior, status="Completed" if prior["slot"] is not None else "Cancelled"
            )
            fixed += prior["cost"]
            continue
        fixed += e.deposit
        options = []
        if e.speaker not in state["missing"]:
            for t in e.slots:
                if t < at:
                    continue
                for v in f.venues:
                    if (
                        v.id in state["closed"]
                        or t not in v.slots
                        or v.capacity < e.attendance
                        or not set(e.equipment) <= set(v.equipment)
                    ):
                        continue
                    x = model.new_bool_var(f"{e.id}_{t}_{v.id}")
                    options.append(x)
                    choices[e.id, t, v.id] = (x, e)
        model.add_at_most_one(options)
    if fixed > state["budget"]:
        raise ValueError(
            f"Already incurred ₹{fixed:,}. Budget shortfall ₹{fixed - state['budget']:,}. No feasible revision. Previous plan preserved."
        )
    for t in range(at, len(f.slots)):
        block = [
            (room, x, e) for (_, slot, room), (x, e) in choices.items() if slot == t
        ]
        for room in rooms:
            model.add_at_most_one([x for v, x, e in block if v == room])
        model.add(
            sum(x * e.staff for v, x, e in block)
            <= sum(t in p.slots for p in f.volunteers)
        )
        model.add(sum(x * e.attendance for v, x, e in block) <= f.attendees)
        for speaker in {e.speaker for _, _, e in block if e.speaker}:
            model.add_at_most_one([x for _, x, e in block if e.speaker == speaker])
    spend = fixed + sum(
        (e.cost + rooms[v].cost - e.deposit) * x
        for (_, _, v), (x, e) in choices.items()
    )
    model.add(spend <= state["budget"])
    # Lexicographic stages avoid arbitrary money-to-completion conversion factors.
    count = sum(x for x, e in choices.values())
    priority = sum(e.priority * x for x, e in choices.values())
    churn = 0
    waste = 0
    for (i, t, v), (x, e) in choices.items():
        target = old.get(i, dict(slot=e.slots[0], room=e.preferred))
        churn += x * (2 * int(target["slot"] != t) + int(target["room"] != v))
        waste += x * (rooms[v].capacity - e.attendance)
    solver = cp_model.CpSolver()
    solver.parameters.num_search_workers = 1
    solver.parameters.max_time_in_seconds = 5
    proven = True
    solution = []
    for objective in (
        count * (5 * len(f.events) + 1) + priority,
        -churn,
        -spend,
        -waste,
    ):
        model.maximize(objective)
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            if status == cp_model.UNKNOWN and solution:
                proven = False
                break
            raise ValueError(
                "No verified plan within the search limit. Reduce the number of options."
            )
        solution = [key for key, (x, e) in choices.items() if solver.value(x)]
        if status != cp_model.OPTIMAL:
            proven = False
            break
        model.add(objective == solver.value(objective))
    selected = {i: (t, v) for i, t, v in solution}
    rows = []
    for e in f.events:
        if e.id in locked:
            rows.append(locked[e.id])
            continue
        t, v = selected.get(e.id, (None, None))
        status = (
            "Cancelled"
            if t is None
            else "Rescheduled"
            if t != e.slots[0]
            else "Relocated"
            if v != e.preferred
            else "Scheduled"
        )
        rows.append(
            dict(
                id=e.id,
                slot=t,
                room=v,
                team=[],
                staff=e.staff if v else 0,
                cost=e.cost + rooms[v].cost if v else e.deposit,
                status=status,
            )
        )
    distribute(f, rows, old, at)
    result = dict(
        **state,
        version=prev["version"] + 1 if prev else 0,
        rows=rows,
        optimal=proven,
        update=update.model_dump() if update else None,
        **metrics(f, rows, prev),
    )
    result["remaining"] = state["budget"] - result["spend"]
    result["changes"] = changes(f, result, prev)
    from .verify import verify

    verify(f, result, prev, update)
    return result
