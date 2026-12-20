"""Create judge-readable per-version CSVs and the machine-readable case report."""

from app.demo import replay, ROOT
import csv, json

folder = ROOT / "examples"


def export():
    case = replay()
    folder.mkdir(exist_ok=True)
    (folder / "replay.json").write_text(
        json.dumps(case, indent=2, ensure_ascii=False), encoding="utf8"
    )
    f = case["festival"]
    rooms = {r["id"]: r for r in f["venues"]}
    with (folder / "summary.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as summary:
        sums = csv.writer(summary)
        sums.writerow(
            [
                "Version",
                "Update",
                "Effective",
                "Budget INR",
                "Spend INR",
                "Remaining INR",
                "Spend change INR",
                "Completed",
                "Planned future",
                "Cancelled",
                "Moved this step",
                "Unassigned all day",
            ]
        )
        for p in case["versions"]:
            v = p["version"]
            changes = {c["id"]: c for c in p["changes"]}
            sums.writerow(
                [
                    v,
                    (p["update"] or {}).get("kind", "baseline"),
                    (f["slots"] + ["Close"])[p["at"]],
                    p["budget"],
                    p["spend"],
                    p["remaining"],
                    p["delta"],
                    p["completed"],
                    p["retained"] - p["completed"],
                    len(p["rows"]) - p["retained"],
                    sum(
                        c["action"] in ("Relocated", "Rescheduled")
                        for c in changes.values()
                    ),
                    " ".join(p["unused"]) or "None",
                ]
            )
            with (folder / f"schedule-v{v}.csv").open(
                "w", encoding="utf-8-sig", newline=""
            ) as out:
                w = csv.writer(out)
                w.writerow(
                    [
                        "ID",
                        "Event",
                        "Start",
                        "Duration min",
                        "Room ID",
                        "Room",
                        "Capacity",
                        "Expected",
                        "Minimum staff",
                        "Assigned staff",
                        "Team",
                        "Status",
                        "Cost INR",
                        "Action",
                        "Spend change INR",
                        "Reason",
                    ]
                )
                for e, r in zip(f["events"], p["rows"]):
                    c = changes.get(e["id"], {})
                    room = rooms.get(r["room"], {})
                    w.writerow(
                        [
                            r["id"],
                            e["name"],
                            f["slots"][r["slot"]] if room else "",
                            f["minutes"] if room else "",
                            r["room"],
                            room.get("name"),
                            room.get("capacity"),
                            e["attendance"],
                            e["staff"],
                            r["staff"],
                            " ".join(r["team"]),
                            r["status"],
                            r["cost"],
                            c.get("action"),
                            c.get("delta", 0),
                            c.get("reason"),
                        ]
                    )
            with (folder / f"staffing-v{v}.csv").open(
                "w", encoding="utf-8-sig", newline=""
            ) as out:
                w = csv.writer(out)
                w.writerow(
                    [
                        "Start",
                        "On shift",
                        "Assigned",
                        "Available count",
                        "Unassigned volunteers",
                        "Off shift",
                    ]
                )
                for i, t in enumerate(f["slots"]):
                    duty = len(f["volunteers"]) - len(p["off"][i])
                    free = p["unassigned"][i]
                    w.writerow(
                        [
                            t,
                            duty,
                            duty - len(free),
                            len(free),
                            " ".join(free),
                            " ".join(p["off"][i]),
                        ]
                    )


if __name__ == "__main__":
    export()
