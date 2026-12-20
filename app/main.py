"""Role-separated festival service. Each update appends an immutable snapshot."""

import os, secrets
from contextlib import asynccontextmanager
from fastapi import Request, Depends
from pydantic import Field
from .assistant import Ask, respond
from uuid import uuid4
from time import monotonic
from collections import deque
from threading import Lock
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from sqlalchemy import (
    create_engine,
    Table,
    Column,
    Integer,
    String,
    JSON,
    MetaData,
    select,
)
from sqlalchemy.exc import IntegrityError
from .demo import fixture, ROOT
from .engine import plan
from .schema import Festival, Update, Record

db = create_engine(os.getenv("FEST_DB", "sqlite:///" + str(ROOT / "festival.sqlite3")))
metadata = MetaData()
sessions = Table(
    "sessions",
    metadata,
    Column("id", String, primary_key=True),
    Column("data", JSON),
    Column("updates", JSON),
)
versions = Table(
    "versions",
    metadata,
    Column("run", String, primary_key=True),
    Column("version", Integer, primary_key=True),
    Column("plan", JSON),
)
board = Table(
    "board",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("run", String),
    Column("message", String),
)
metadata.create_all(db)
token = os.getenv("FEST_ADMIN_KEY") or secrets.token_urlsafe(18)
if (
    len(token) < 12
    or not token.isascii()
    or any(not 33 <= ord(c) <= 126 for c in token)
):
    raise RuntimeError(
        "FEST_ADMIN_KEY must contain at least 12 printable ASCII characters without spaces"
    )


@asynccontextmanager
async def lifespan(app):
    if not os.getenv("FEST_ADMIN_KEY"):
        print(
            "Organiser access key for this session (keep private):", token, flush=True
        )
    with db.connect() as c:
        empty = c.execute(select(board)).first() is None
    if empty:
        demo = create()
        with db.begin() as c:
            c.execute(board.insert().values(id=1, run=demo["id"], message=""))
    yield


def require(request: Request):
    if not secrets.compare_digest(
        request.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()
    ):
        raise HTTPException(401, "Enter the organiser key from the server terminal.")


protected = [Depends(require)]
app = FastAPI(title="Crisis Manager", version="2.0", lifespan=lifespan)


class Revision(Record):
    version: int
    update: Update


def solve(*args):
    try:
        return plan(*args)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/runs", dependencies=protected)
def history():
    with db.connect() as conn:
        return [
            dict(id=r.id, name=r.data["name"])
            for r in conn.execute(select(sessions).order_by(sessions.c.id))
        ]


@app.get("/api/runs/{key}", dependencies=protected)
def get_run(key: str):
    with db.connect() as conn:
        r = conn.execute(select(sessions).where(sessions.c.id == key)).first()
        if not r:
            raise HTTPException(404, "Unknown scenario")
        plans = conn.scalars(
            select(versions.c.plan)
            .where(versions.c.run == key)
            .order_by(versions.c.version)
        ).all()
    return dict(id=key, festival=r.data, updates=r.updates, versions=plans)


@app.post("/api/runs", dependencies=protected)
def create(festival: Festival | None = None):
    updates = []
    if not festival:
        festival, script = fixture()
        updates = [u.model_dump() for u in script]
    baseline = solve(festival)
    key = uuid4().hex
    with db.begin() as conn:
        conn.execute(
            sessions.insert().values(
                id=key, data=festival.model_dump(), updates=updates
            )
        )
        conn.execute(versions.insert().values(run=key, version=0, plan=baseline))
    return get_run(key)


@app.post("/api/runs/{key}/update", dependencies=protected)
def revise(key: str, request: Revision, preview: bool = False):
    run = get_run(key)
    last = run["versions"][-1]
    if request.version != last["version"]:
        raise HTTPException(
            409, "Plan changed in another tab. Reload before continuing."
        )
    new = solve(Festival(**run["festival"]), last, request.update)
    if preview:
        return new
    try:
        with db.begin() as conn:
            conn.execute(
                versions.insert().values(run=key, version=new["version"], plan=new)
            )
    except IntegrityError as exc:
        raise HTTPException(409, "Update conflict. Reload before continuing.") from exc
    return get_run(key)


class Publication(Record):
    message: str = Field(default="", max_length=400)
    version: int


def current():
    with db.connect() as c:
        return c.execute(select(board)).one()


@app.get("/api/desk", dependencies=protected)
def desk():
    b = current()
    return dict(run=get_run(b.run), message=b.message, runs=history())


@app.post("/api/runs/{key}/publish", dependencies=protected)
def publish(key: str, body: Publication):
    run = get_run(key)
    if run["versions"][-1]["version"] != body.version:
        raise HTTPException(409, "Refresh the latest plan before publishing")
    with db.begin() as c:
        c.execute(
            board.update().where(board.c.id == 1).values(run=key, message=body.message)
        )
    return dict(message=body.message)


@app.get("/api/student")
def public():
    b = current()
    run = get_run(b.run)
    f, p = run["festival"], run["versions"][-1]

    def fields(d, *keys):
        return {k: d[k] for k in keys}

    festival = dict(
        **fields(f, "name", "slots", "minutes", "attendees"),
        venues=[fields(v, "id", "name", "capacity") for v in f["venues"]],
        events=[fields(e, "id", "name", "attendance") for e in f["events"]],
    )
    plan = dict(
        **fields(p, "version", "at", "closed", "completed", "retained"),
        rows=[fields(r, "id", "slot", "room", "status") for r in p["rows"]],
    )
    return dict(
        id=b.run, festival=festival, versions=[plan], updates=[], message=b.message
    )


@app.get("/api/config")
def config():
    return dict(ai=os.getenv("FEST_AI") == "1" and bool(os.getenv("OPENAI_API_KEY")))


calls = deque()
gate = Lock()


def chat(context, body, admin):
    if not config()["ai"]:
        raise HTTPException(503, "No AI key configured.")
    if body.version != context["versions"][-1]["version"]:
        raise HTTPException(409, "Plan changed. Refresh and try again.")
    with gate:
        now = monotonic()
        while calls and calls[0] < now - 60:
            calls.popleft()
        if len(calls) >= 12:
            raise HTTPException(429, "Assistant busy. Try again shortly.")
        calls.append(now)
    try:
        return respond(context, body.messages, admin)
    except Exception as exc:
        raise HTTPException(
            502,
            "Model unavailable or invalid response. Try a shorter request or use built-in commands.",
        ) from exc


@app.post("/api/student/ask")
def student_ask(body: Ask):
    return chat(public(), body, False)


@app.post("/api/runs/{key}/ask", dependencies=protected)
def organiser_ask(key: str, body: Ask):
    run = get_run(key)
    p = run["versions"][-1]
    return chat(
        dict(
            festival=run["festival"],
            versions=[{k: v for k, v in p.items() if k not in ("off", "changes")}],
            reasons=[c["reason"] for c in p["changes"]],
        ),
        body,
        True,
    )


app.mount(
    "/",
    StaticFiles(directory=ROOT / "frontend/dist", html=True, check_dir=False),
    name="dashboard",
)
