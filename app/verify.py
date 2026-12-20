"""Audit concrete rows, independently of the model and its decision variables."""


def check(ok, message):
    if not ok:
        raise ValueError("Audit failed • " + message)


def verify(f, p, prev=None, update=None):
    before = {r["id"]: r for r in prev["rows"]} if prev else {}
    check([r["id"] for r in p["rows"]] == [e.id for e in f.events], "event coverage")
    check(p["version"] == (prev["version"] + 1 if prev else 0), "sequence")
    check(p["update"] == (update.model_dump() if update else None), "update")
    check(p["at"] == (update.at if update else 0), "clock")
    check(
        p["budget"]
        == (
            update.amount
            if update and update.kind == "budget"
            else prev["budget"]
            if prev
            else f.budget
        ),
        "budget",
    )
    for field, kind in [("closed", "closure"), ("missing", "speaker")]:
        expected = set(prev[field] if prev else [])
        if update and update.kind == kind:
            expected.update(update.targets)
        check(p[field] == sorted(expected), field)
    venues = {v.id: v for v in f.venues}
    total = paid = done = kept = 0
    busy = [set() for t in f.slots]
    used = set()
    speaking = set()
    audience = [0] * len(f.slots)
    for e, r in zip(f.events, p["rows"]):
        t, v, team = r["slot"], r["room"], r["team"]
        prior = before.get(e.id)
        if prior and (prior["slot"] is None or prior["slot"] < p["at"]):
            check(
                r
                == dict(
                    prior, status="Cancelled" if prior["slot"] is None else "Completed"
                ),
                "historical change " + e.id,
            )
        if t is None:
            check(
                v is None
                and team == []
                and not r["staff"]
                and r["status"] == "Cancelled"
                and r["cost"] == e.deposit,
                e.id + " cancellation",
            )
        else:
            check(
                t in e.slots and v in venues and t in venues[v].slots,
                e.id + " availability",
            )
            check(len(team) == len(set(team)) == e.staff == r["staff"], e.id + " team")
            check(
                set(team) <= {a.id for a in f.volunteers if t in a.slots}
                and busy[t].isdisjoint(team),
                e.id + " shifts",
            )
            busy[t].update(team)
            check((v, t) not in used, e.id + " room conflict")
            used.add((v, t))
            if e.speaker:
                check((e.speaker, t) not in speaking, e.id + " speaker conflict")
                speaking.add((e.speaker, t))
            audience[t] += e.attendance
            check(
                venues[v].capacity >= e.attendance
                and set(e.equipment) <= set(venues[v].equipment),
                e.id + " venue",
            )
            check(r["cost"] == e.cost + venues[v].cost, e.id + " cost")
            if t < p["at"]:
                check(
                    prior and prior["slot"] == t and r["status"] == "Completed",
                    e.id + " completion",
                )
                done += 1
            else:
                check(
                    v not in p["closed"] and e.speaker not in p["missing"],
                    e.id + " disruption",
                )
                check(
                    r["status"]
                    == (
                        "Rescheduled"
                        if t != e.slots[0]
                        else "Relocated"
                        if v != e.preferred
                        else "Scheduled"
                    ),
                    e.id + " status",
                )
            kept += 1
        total += r["cost"]
        paid += r["cost"] if r["status"] == "Completed" else e.deposit
    check(max(audience) <= f.attendees, "attendance")
    check(
        total == p["spend"] <= p["budget"] and p["remaining"] == p["budget"] - total,
        "spending",
    )
    check(p["incurred"] == paid and p["committed"] == total - paid, "ledger")
    check(p["completed"] == done and p["retained"] == kept, "counts")
    for t, assigned in enumerate(busy):
        check(
            p["unassigned"][t]
            == [a.id for a in f.volunteers if t in a.slots and a.id not in assigned],
            "available volunteers",
        )
        check(
            p["off"][t] == [a.id for a in f.volunteers if t not in a.slots], "off duty"
        )
    check(
        p["unused"] == [a.id for a in f.volunteers if not any(a.id in s for s in busy)],
        "unassigned for day",
    )
    log = {c["id"]: c for c in p["changes"]}
    check(len(log) == len(p["changes"]), "duplicate changes")
    changed = set()
    for e, r in zip(f.events, p["rows"]):
        prior = before.get(e.id)
        if (prior and prior != r) or (
            not prior and (r["slot"], r["room"]) != (e.slots[0], e.preferred)
        ):
            changed.add(e.id)
            c = log.get(e.id)
            check(
                c and c["before"] == prior and c["after"] == r and c["reason"],
                e.id + " log",
            )
            check(
                c["delta"] == (r["cost"] - prior["cost"] if prior else 0),
                e.id + " cost change",
            )
    check(set(log) == changed, "log coverage")
    check(
        sum(c["delta"] for c in log.values())
        == p["delta"]
        == (total - prev["spend"] if prev else 0),
        "net change",
    )
