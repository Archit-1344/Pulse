from copy import deepcopy
import pytest
from app.schema import Festival, Update
from app.engine import plan
from app.demo import fixture, replay
from app.verify import verify


def test_end_to_end():
    case = replay()
    f = Festival(**case["festival"])
    assert [len(f.events), len(f.venues), len(f.volunteers), f.attendees] == [
        30,
        10,
        50,
        5000,
    ]
    plans = case["versions"]
    assert [v["completed"] for v in plans] == [0, 5, 10, 14, 28]
    assert [v["retained"] for v in plans] == [30, 29, 29, 28, 28]
    assert [v["spend"] for v in plans] == [379200, 367900, 362300, 349500, 349500]
    assert plans[3]["remaining"] == 500
    assert plans[2]["rows"][16]["room"] == "V05"
    assert plans[2]["rows"][19]["room"] == "V04"
    assert plans[3]["rows"][16]["team"] == plans[0]["rows"][16]["team"]
    assert all(v["optimal"] for v in plans)
    for old, new in zip(plans, plans[1:]):
        for orig, row in zip(old["rows"], new["rows"]):
            if orig["slot"] is not None and orig["slot"] < new["at"]:
                assert row == dict(orig, status="Completed")
    for p in plans:
        for i in range(6):
            staff = [a for r in p["rows"] if r["slot"] == i for a in r["team"]]
            assert len(set(staff + p["unassigned"][i] + p["off"][i])) == 50
            assert len(staff) == len(set(staff))


def workshop():
    f, _ = fixture()
    f.events = [f.events[16]]
    f.venues = f.venues[2:5]
    f.volunteers = f.volunteers[12:17]
    return f


def close_lab(f):
    return plan(f, plan(f), Update(kind="closure", at=3, targets=["V03"]))["rows"][0]


@pytest.mark.parametrize(
    "reason",
    [
        "available",
        "later",
        "too small",
        "expensive",
        "short staffed",
        "staff later",
        "no equipment",
    ],
)
def test_workshop(reason):
    f = workshop()
    f.budget = 350000
    replacement = f.venues[-1]
    if reason == "later":
        replacement.slots = [4]
    if reason == "too small":
        replacement.capacity = 199
    if reason == "expensive":
        replacement.cost = 350000
    if reason == "short staffed":
        f.volunteers.pop()
    if reason == "staff later":
        f.volunteers[0].slots = [4]
    if reason == "no equipment":
        replacement.equipment = []
    r = close_lab(f)
    if reason in ("later", "available", "staff later"):
        assert r["room"] == "V05"
        assert r["slot"] == (3 if reason == "available" else 4)
        assert len(r["team"]) == 5
    else:
        assert r["status"] == "Cancelled" and r["room"] is None and not r["team"]


def test_deposit_and_impossible_limit():
    f = workshop()
    f.events[0].deposit = 400
    p = plan(f)
    with pytest.raises(ValueError, match="shortfall"):
        plan(f, p, Update(kind="budget", amount=399, at=0))
    cut = plan(f, p, Update(kind="budget", amount=500, at=0))
    assert cut["spend"] == 400 and cut["retained"] == 0 and cut["committed"] == 0
    with pytest.raises(ValueError, match="shortfall"):
        plan(f, p, Update(kind="budget", amount=1000, at=4))


@pytest.mark.parametrize(
    "field",
    ["room", "cost", "team", "slot", "staff", "status", "log", "delta", "balance"],
)
def test_validator_rejects_corruption(field):
    f, updates = fixture()
    base = plan(f)
    rev = plan(f, base, updates[0])
    bad = deepcopy(rev)
    if field == "log":
        bad["changes"].pop()
    elif field == "delta":
        bad["delta"] = 0
    elif field == "balance":
        bad["remaining"] += 1
    else:
        bad["rows"][16][field] = dict(
            cost=0, room="V04", staff=1, slot=1, team=["P14"] * 5, status="Completed"
        )[field]
    with pytest.raises(ValueError, match="Audit failed"):
        verify(f, bad, base, updates[0])


def test_clock_and_bad_targets():
    f, u = fixture()
    p = plan(f, plan(f), u[0])
    for update in (
        Update(at=0, kind="budget", amount=10),
        u[0],
        Update(at=1, kind="closure", targets=["unknown"]),
    ):
        with pytest.raises(ValueError):
            plan(f, p, update)


@pytest.mark.parametrize("conflict", ["speaker", "staff", "room", "attendance"])
def test_prioritises_when_only_one_fits(conflict):
    f = workshop()
    a = f.events[0]
    a.slots = [3]
    b = a.model_copy(update={"id": "E900", "priority": 5, "speaker": None})
    f.events.append(b)
    if conflict != "staff":
        f.volunteers = fixture()[0].volunteers
    if conflict == "speaker":
        b.speaker = a.speaker
    if conflict == "room":
        f.venues[-1].slots = []
    if conflict == "attendance":
        f.attendees = 250
    p = plan(f)
    assert p["retained"] == 1 and p["rows"][0]["status"] == "Cancelled"


def test_input_checks():
    f = workshop()
    for slots in (["09:00", "09:30"], ["12:00", "10:00"]):
        with pytest.raises(ValueError):
            Festival(**dict(f.model_dump(), slots=slots))
    f.events.append(f.events[0])
    with pytest.raises(ValueError, match="Duplicate"):
        Festival(**f.model_dump())
