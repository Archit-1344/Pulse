from pathlib import Path
import json
from .schema import Festival, Update
from .engine import plan

ROOT = Path(__file__).resolve().parent.parent


def fixture():
    return (
        Festival.model_validate_json(
            (ROOT / "data/festival.json").read_text(encoding="utf8")
        ),
        [
            Update(**u)
            for u in json.loads((ROOT / "data/updates.json").read_text(encoding="utf8"))
        ],
    )


def replay():
    f, updates = fixture()
    versions = [plan(f)]
    for u in updates:
        versions.append(plan(f, versions[-1], u))
    return dict(
        festival=f.model_dump(),
        updates=[u.model_dump() for u in updates],
        versions=versions,
    )


if __name__ == "__main__":
    case = replay()
    for p in case["versions"]:
        print(
            p["version"],
            p["completed"],
            p["retained"],
            p["spend"],
            p["remaining"],
            p["optimal"],
            p["rows"][16],
        )
        for c in p["changes"]:
            if c["action"] != "Completed":
                print(c["id"], c["action"], c["reason"])
    (ROOT / "examples/replay.json").write_text(
        json.dumps(case, indent=2, ensure_ascii=False), encoding="utf8"
    )
