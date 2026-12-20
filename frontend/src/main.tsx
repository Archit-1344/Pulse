import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Bookmark,
  CalendarDays,
  MapPin,
  Users,
  ArrowUpRight,
  Clock3,
  Search,
  X,
  Sparkles,
  Send,
  ShieldCheck,
  Download,
  Radio,
  Plus,
  SlidersHorizontal,
  TriangleAlert,
  ChevronRight,
  Check,
  Menu,
  Bell,
  Map as MapIcon,
  LogOut,
  Expand,
  Play,
  Pencil,
  History,
  RotateCcw,
  Megaphone,
  KeyRound,
  Compass,
  CheckCheck,
} from "lucide-react";
import {
  money,
  csv,
  nextUpdate,
  type Run,
  type Festival,
  type Plan,
  type Row,
  type Update,
} from "./model";
import { Campus } from "./Map";
import { Editor } from "./Editor";
import { simulate, sandboxStep, checkUpdate } from "./sandbox";
import { localAnswer, type Answer } from "./assistant";
import "./style.css";
const sample = (window as any).REPLAY as Run | undefined;
const fixture = sample
  ? { ...sample, id: "pulse", versions: [sample.versions[0]] }
  : undefined;
const labels = {
  closure: "Venue closure",
  budget: "Budget revision",
  speaker: "Speaker withdrawal",
  advance: "Advance time",
};
const covers = [
  0, 1, 2, 3, 4, 6, 5, 6, 7, 3, 0, 5, 6, 7, 3, 3, 8, 6, 4, 8, 0, 8, 6, 4, 7, 0,
  1, 6, 4, 3,
];
const names = ["Overview", "Schedule", "Campus map", "Saved"];
const adminNames = [
  "Overview",
  "Schedule",
  "Campus map",
  "Staffing",
  "Change log",
];
function tile(i: number) {
  const n = covers[i] ?? i % 9;
  return (
    <div
      className="cover"
      style={{
        backgroundPosition: (n % 3) * 50 + "% " + Math.floor(n / 3) * 50 + "%",
      }}
    />
  );
}
function save(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith("csv")
        ? "text/csv;charset=utf-8"
        : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function Modal({
  title,
  close,
  wide,
  children,
}: {
  title: string;
  close: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inner">
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close dialog" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
async function request(path: string, body?: unknown, key = "") {
  const res = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const j = await res.json();
  if (!res.ok)
    throw Error(
      Array.isArray(j.detail)
        ? j.detail.map((e: any) => e.loc.join(".") + " " + e.msg).join(" · ")
        : j.detail || "Request failed",
    );
  return j;
}
function end(f: Festival, t: number) {
  const [h, m] = f.slots[t].split(":").map(Number),
    n = h * 60 + m + f.minutes;
  return [Math.floor(n / 60), n % 60].map((x) => ("0" + x).slice(-2)).join(":");
}
function App() {
  const [run, set] = useState<Run | undefined>(fixture),
    [live, publish] = useState<Run | undefined>(fixture),
    [admin, role] = useState(false),
    [key, auth] = useState(""),
    [pass, password] = useState(""),
    [ai, connect] = useState(false),
    [mode, crisis] = useState(false),
    [tab, T] = useState(0),
    [modal, M] = useState(""),
    [err, E] = useState(""),
    [busy, B] = useState(false);
  const [pos, V] = useState(0),
    [slot, S] = useState(-1),
    [query, Q] = useState(""),
    [filter, F] = useState("All"),
    [id, I] = useState(""),
    [focus, H] = useState(""),
    [draft, D] = useState<Festival>(),
    [note, N] = useState(""),
    [runs, R] = useState<{ id: string; name: string }[]>([]),
    [stash, cache] = useState<Run[]>(fixture ? [fixture] : []);
  const [saved, mark] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("pulse.saved") || "[]");
    } catch {
      return [];
    }
  });
  const [u, U] = useState<Update>({
      kind: "closure",
      targets: [],
      at: 0,
      amount: null,
    }),
    [pending, P] = useState<Plan>(),
    [chat, C] = useState(false),
    [input, type] = useState(""),
    [turns, A] = useState<
      { role: "user" | "assistant"; content: string; result?: Answer }[]
    >([]),
    [thinking, think] = useState(false),
    [menu, toggle] = useState(false);
  const generation = useRef(0);
  const thread = useRef<HTMLDivElement>(null);
  const api = (path: string, data?: unknown) => request(path, data, key);
  function close() {
    M("");
    E("");
    P(undefined);
  }
  function open(m: string) {
    E("");
    M(m);
    toggle(false);
    C(false);
    if (m === "runs" && !sample) void work(async () => R(await api("runs")));
  }
  function nav(n: number) {
    T(n);
    Q("");
    S(-1);
    F("All");
    close();
    toggle(false);
    C(false);
    window.scrollTo({ top: 0 });
  }
  function go(r: Run, n = r.versions.length - 1, t = 0) {
    generation.current++;
    think(false);
    type("");
    set(r);
    V(n);
    nav(t);
    A([]);
    H("");
    N(r.message || "");
  }
  async function work(fn: () => Promise<any>) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (sample || admin) return;
    let disposed = false;
    async function refresh() {
      try {
        const x = await request("student");
        if (!disposed) {
          publish(x);
          set((old) => {
            if (
              old &&
              (old.id !== x.id ||
                old.versions[0].version !== x.versions[0].version)
            ) {
              generation.current++;
              A([]);
              think(false);
              S(-1);
              H("");
              M("");
            }
            return x;
          });
          E((e) => (e.startsWith("Feed offline") ? "" : e));
        }
      } catch {
        if (!disposed) E("Feed offline. Reconnecting…");
      }
    }
    void request("config")
      .then((x) => connect(x.ai))
      .catch(() => {});
    void refresh();
    const interval = setInterval(refresh, 8000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [admin]);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [turns, chat, thinking]);
  if (!run)
    return (
      <main className="wrap">
        <h2>{err || "Loading Pulse…"}</h2>
      </main>
    );
  const r = run,
    f = r.festival,
    p = r.versions[pos],
    last = r.versions.at(-1)!,
    active = last === p,
    shown = live?.id === r.id,
    student = !admin;
  const next = admin && active ? nextUpdate(r) : undefined,
    finish = f.slots.length,
    today = Math.min(p.at, finish - 1),
    s = slot < 0 ? today : slot;
  const now = (t: number) => f.slots[t] || "Festival closed",
    event = (id: string) => f.events.find((e) => e.id === id)!,
    venue = (id: string | null) => f.venues.find((v) => v.id === id);
  const row = p.rows.find((z) => z.id === id),
    selected = venue(focus) || f.venues[0];
  const pin = (x: string) => {
    H(x);
    nav(2);
  };
  const detail = (x: string) => {
    I(x);
    open("event");
  };
  const savedId = (id: string) => r.id + "::" + id,
    booked = (id: string) => saved.includes(savedId(id));
  function bookmark(id: string) {
    const a = booked(id)
      ? saved.filter((x) => x !== savedId(id))
      : [...saved, savedId(id)];
    mark(a);
    try {
      localStorage.setItem("pulse.saved", JSON.stringify(a));
    } catch {}
  }
  function saveRun(x: Run) {
    cache((old) => [x, ...old.filter((y) => y.id !== x.id)]);
  }
  function login() {
    void work(async () => {
      if (sample) {
        role(true);
        go(live!);
        return;
      }
      const d = await request("desk", undefined, pass);
      auth(pass);
      password("");
      role(true);
      publish({ ...d.run, message: d.message });
      go({ ...d.run, message: d.message });
      R(d.runs);
    });
  }
  function logout() {
    if (busy) return;
    generation.current++;
    think(false);
    type("");
    role(false);
    auth("");
    password("");
    crisis(false);
    R([]);
    D(undefined);
    A([]);
    N("");
    if (sample) go(live!);
    else {
      set(undefined);
      publish(undefined);
      V(0);
      nav(0);
    }
  }
  function edit(data = f) {
    D(data);
    open("edit");
  }
  function generate(data?: Festival) {
    void work(async () => {
      const x: Run = sample
        ? data
          ? {
              id: "draft-" + Date.now(),
              festival: data,
              versions: [simulate(data)],
              updates: [],
            }
          : structuredClone(fixture!)
        : await api("runs", data || null);
      if (sample) {
        if (!data) {
          x.id = "demo-" + Date.now();
        }
        saveRun(x);
      }
      go(x);
      crisis(false);
    });
  }
  function preview(update: Update) {
    void work(async () => {
      if (!active) throw Error("Return to the latest version first.");
      checkUpdate(f, last, update);
      const x = sample
        ? sandboxStep(r, sample, update)
        : await api("runs/" + r.id + "/update?preview=true", {
            version: last.version,
            update,
          });
      U(update);
      P(x);
      open("preview");
    });
  }
  function commit() {
    void work(async () => {
      if (!pending || !active) return;
      const x = sample
        ? { ...r, versions: [...r.versions, pending] }
        : await api("runs/" + r.id + "/update", {
            version: last.version,
            update: u,
          });
      if (shown) {
        x.message = live?.message;
        publish(x);
      }
      if (sample) saveRun(x);
      go(x, x.versions.length - 1, 4);
      crisis(true);
    });
  }
  function announce() {
    void work(async () => {
      if (!sample)
        await api("runs/" + r.id + "/publish", {
          message: note,
          version: p.version,
        });
      const x = { ...r, message: note };
      set(x);
      publish(x);
      if (sample) saveRun(x);
      close();
    });
  }
  function emergency(kind: Update["kind"] = "closure") {
    U({
      kind,
      at: kind === "advance" ? Math.min(last.at + 1, finish) : last.at,
      amount: kind === "budget" ? last.budget : null,
      targets: [],
    });
    open("custom");
  }
  function describe(x: Update | null) {
    if (!x) return "Initial schedule";
    if (x.kind === "advance")
      return x.at === finish ? "Festival close" : "Clock advanced";
    if (x.kind === "budget") return "Budget set to " + money(x.amount!);
    return x.kind === "closure"
      ? "Closed · " + x.targets.map((id) => venue(id)?.name).join(", ")
      : "Speaker out · " + x.targets.join(", ");
  }
  const targets =
    u.kind === "closure"
      ? f.venues
          .filter((v) => !last.closed.includes(v.id))
          .map((v) => [v.id, v.name])
      : [
          ...new Set(
            f.events
              .map((e) => e.speaker)
              .filter((x): x is string => !!x && !last.missing.includes(x)),
          ),
        ].map((x) => [
          x,
          f.events
            .filter((e) => e.speaker === x)
            .map((e) => e.name)
            .join(", "),
        ]);
  const sorted = p.rows
    .slice()
    .sort((a, b) => (a.slot ?? finish) - (b.slot ?? finish));
  const visible = sorted.filter(
    (a) =>
      (tab !== 3 || admin || booked(a.id)) &&
      (slot < 0 || slot === a.slot) &&
      (filter === "All" ||
        a.status === filter ||
        (filter === "Moved" &&
          ["Relocated", "Rescheduled"].includes(a.status)) ||
        (filter === "Upcoming" && a.slot !== null && a.slot >= p.at)) &&
      [event(a.id)?.name, a.id, a.room, venue(a.room)?.name, ...(a.team || [])]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const upcoming = visible.filter((a) => a.slot !== null && a.slot >= p.at);
  const activeRows = sorted.filter((a) => a.slot === s);
  const chatRun = { ...r, versions: r.versions.slice(0, pos + 1) };
  async function ask(q: string) {
    if (!q.trim() || thinking) return;
    const requestId = generation.current;
    const list = [...turns, { role: "user" as const, content: q }];
    A(list);
    type("");
    think(true);
    const basic = () => localAnswer(chatRun, q, admin);
    let result: Answer;
    try {
      result =
        ai && active
          ? await api(admin ? "runs/" + r.id + "/ask" : "student/ask", {
              version: p.version,
              messages: list
                .slice(-8)
                .map(({ role, content }) => ({
                  role,
                  content: content.slice(0, 2400),
                })),
            })
          : basic();
    } catch {
      result = basic();
      result.answer = "AI unavailable. Built-in reply · " + result.answer;
    }
    if (generation.current !== requestId) return;
    A([...list, { role: "assistant", content: result.answer, result }]);
    think(false);
  }
  function follow(a: Answer) {
    if (a.update && admin) {
      crisis(true);
      preview(a.update);
      return;
    }
    if (a.draft && admin) {
      edit(a.draft);
      return;
    }
    const [dest, x] = a.link?.split(":") || [];
    if (dest === "venue") pin(x);
    else if (dest === "event") detail(x);
    else if (dest === "edit" && admin) edit();
    else if (dest === "budget" && admin) open("budget");
    else
      nav(
        ({ map: 2, schedule: 1, staff: 3, log: 4 } as Record<string, number>)[
          dest
        ] ?? 0,
      );
  }
  const times = (
    <select
      aria-label="Time block"
      value={slot}
      onChange={(e) => S(+e.target.value)}
    >
      <option value="-1">
        {tab === 3 && admin ? now(today) : "All times"}
      </option>
      {f.slots.map((v, i) => (
        <option key={v} value={i}>
          {v}
        </option>
      ))}
    </select>
  );
  function listing(rows: Row[]) {
    return rows.length ? (
      <div className="items">
        {rows.map((a) => {
          const e = event(a.id),
            i = f.events.indexOf(e),
            running = a.slot === p.at;
          return (
            <div className="event" key={a.id}>
              <button className="eventOpen" onClick={() => detail(a.id)}>
                <div className="time">
                  {a.slot === null ? "—" : now(a.slot)}
                  <small>{a.slot === null ? "" : end(f, a.slot)}</small>
                </div>
                {tile(i)}
                <div className="summary">
                  <b>{e.name}</b>
                  <small>
                    <MapPin />
                    {venue(a.room)?.name || "No venue"}
                    {admin && " · " + e.id}
                  </small>
                </div>
                {admin ? (
                  <div className="cost">
                    {money(a.cost)}
                    <small>{a.staff} staff</small>
                  </div>
                ) : null}
                <span
                  className={
                    "badge " +
                    (running && a.status === "Scheduled" ? "current" : a.status)
                  }
                >
                  {running && a.status === "Scheduled"
                    ? "Now"
                    : a.status === "Scheduled"
                      ? "Upcoming"
                      : a.status}
                </span>
              </button>
              {student ? (
                <button
                  aria-label={(booked(a.id) ? "Unsave " : "Save ") + e.name}
                  className={"icon " + (booked(a.id) ? "cyan" : "")}
                  onClick={() => bookmark(a.id)}
                >
                  <Bookmark fill={booked(a.id) ? "currentColor" : "none"} />
                </button>
              ) : (
                <button
                  className="icon"
                  onClick={() => detail(a.id)}
                  aria-label={"Inspect " + e.id}
                >
                  <ChevronRight />
                </button>
              )}
            </div>
          );
        })}
      </div>
    ) : (
      <p className="empty">
        {tab === 3 && student
          ? "Bookmark events in the schedule to build your list."
          : "No events match this view."}
      </p>
    );
  }
  function log(x: Plan) {
    return (
      <>
        <div className="facts">
          <span>
            {
              x.changes.filter((c) =>
                ["Relocated", "Rescheduled"].includes(c.action),
              ).length
            }{" "}
            moved
          </span>
          <span>
            {x.changes.filter((c) => c.action === "Cancelled").length} newly
            cancelled
          </span>
          <span>{x.completed} completed</span>
          <span>{x.retained} retained</span>
          <span>{money(x.spend)} total</span>
          <span>{money(x.remaining)} left</span>
          <span>{money(x.delta)} change</span>
        </div>
        {x.changes.length === 0 ? (
          <p>All requested assignments remain in place.</p>
        ) : (
          x.changes
            .slice()
            .sort(
              (a, b) =>
                +(a.action === "Completed") - +(b.action === "Completed"),
            )
            .map((c) => (
              <div className="line" key={c.id}>
                <div className="between">
                  <b>
                    {c.id} · {event(c.id)?.name}
                  </b>
                  <span className={"badge " + c.action}>{c.action}</span>
                </div>
                <p>{c.reason}</p>
                <small>
                  {c.before?.room &&
                    c.before.room + " " + now(c.before.slot!) + " → "}
                  {c.after.room
                    ? c.after.room + " " + now(c.after.slot!)
                    : "Cancelled"}{" "}
                  · {money(c.delta)}
                </small>
              </div>
            ))
        )}
      </>
    );
  }
  const controls = admin && (
    <section className="panel controls">
      <div className="between">
        <h2>{mode ? "Emergency mode" : "Normal mode"}</h2>
        <span className="mono">V{p.version}</span>
      </div>
      {!active ? (
        <button className="primary full" onClick={() => go(r)}>
          Return to latest plan
        </button>
      ) : mode ? (
        <>
          {next && (
            <>
              <div className="next">
                <small>DEMO UPDATE · {now(next.at)}</small>
                <h3>{describe(next)}</h3>
              </div>
              <button className="primary full" onClick={() => preview(next)}>
                <Play />
                Preview next update
              </button>
            </>
          )}
          {last.at < finish ? (
            <>
              <button className="full" onClick={() => emergency()}>
                <Plus />
                Custom disruption
              </button>
              <button className="full" onClick={() => emergency("advance")}>
                <Clock3 />
                Advance time
              </button>
            </>
          ) : (
            <button className="full" onClick={() => generate()}>
              <RotateCcw />
              New demo run
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {p.optimal
              ? "CP-SAT found an optimal schedule for the selected objectives."
              : sample
                ? "Custom browser plans use a bounded search. Run locally for CP-SAT."
                : "The solver found a feasible plan within the time limit."}
          </p>
          <button className="primary full" onClick={() => edit()}>
            <Pencil />
            Plan a festival
          </button>
          <button className="full" onClick={() => open("publish")}>
            <Megaphone />
            {shown ? "Post announcement" : "Publish to students"}
          </button>
        </>
      )}
      <hr />
      <div className="between">
        <h3>Plan history</h3>
        <button
          className="icon"
          aria-label="Runs"
          onClick={() => {
            open("runs");
          }}
        >
          <History />
        </button>
      </div>
      {r.versions.map((a, i) => (
        <button
          key={i}
          className={"version " + (a === p ? "selected" : "")}
          onClick={() => go(r, i, tab)}
        >
          <span>V{i}</span>
          {describe(a.update)}
          <small>{now(a.at)}</small>
        </button>
      ))}
    </section>
  );
  const views = admin ? adminNames : names,
    parts = f.name.split(" "),
    title = parts.length > 1 ? parts.slice(0, -1).join(" ") : f.name;
  const notices = p.rows.filter((a) =>
    ["Relocated", "Cancelled", "Rescheduled"].includes(a.status),
  );
  const modalTitles: Record<string, string> = {
    login: "Organiser access",
    event: event(id)?.name,
    edit: "Festival planner",
    publish: "Student feed",
    runs: "Festival runs",
    custom: "Emergency update",
    preview: "Review impact",
    budget: "Budget breakdown",
    export: "Export plan",
    notices: "Festival updates",
  };
  const trigger = (
    <button className="primary" onClick={() => nav(1)}>
      Explore schedule
      <ArrowUpRight />
    </button>
  );
  return (
    <div className={mode && admin ? "shell alert" : "shell"}>
      <header>
        <div className="wrap top">
          <button className="logo" onClick={() => nav(0)}>
            <AudioLines />
            PULSE<span>OS</span>
          </button>
          <nav className={menu ? "expanded" : ""}>
            {views.map((v, i) => (
              <button
                key={v}
                className={i === tab ? "active" : ""}
                onClick={() => nav(i)}
              >
                {v}
                {student && i === 3 && <Bookmark />}
              </button>
            ))}
          </nav>
          <div className="flex">
            {sample && (
              <span
                className="demo"
                title="Interactive sandbox using fictional data"
              >
                DEMO
              </span>
            )}
            {student ? (
              <>
                <button
                  className="icon notify"
                  aria-label="Festival updates"
                  onClick={() => open("notices")}
                >
                  <Bell />
                  {(!!r.message || !!notices.length) && <em />}
                </button>
                <button onClick={() => (sample ? login() : open("login"))}>
                  <ShieldCheck />
                  Organiser
                </button>
              </>
            ) : (
              <>
                <button onClick={() => open("export")}>
                  <Download />
                  <span className="desktop">Export</span>
                </button>
                <button onClick={logout} aria-label="Student portal">
                  <LogOut />
                  <span className="desktop">Student portal</span>
                </button>
              </>
            )}
            <button
              aria-label="Menu"
              className="icon menu"
              onClick={() => toggle(!menu)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {admin && (
          <div className="between bar wrapline">
            <div className="flex modes">
              {["Normal", "Emergency"].map((x, i) => (
                <button
                  className={!!i === mode ? "on" : ""}
                  key={i}
                  onClick={() => {
                    crisis(!!i);
                    nav(0);
                  }}
                >
                  {i ? <TriangleAlert /> : <SlidersHorizontal />}
                  {x}
                </button>
              ))}
            </div>
            <div className="flex wrapline">
              <small>
                {shown ? "On student feed" : "Unpublished draft"} · V{p.version}
              </small>
              <button onClick={() => open("runs")}>
                <History />
                Runs
              </button>
              {active && (
                <button onClick={() => open("publish")}>
                  <Radio />
                  Student feed
                </button>
              )}
            </div>
          </div>
        )}
        {tab === 0 ? (
          <div className="hero">
            <div className="beam" />
            <div className="intro">
              <div className="kicker">
                <span className="signal" />
                {p.at === finish
                  ? "Festival closed"
                  : admin
                    ? "Organiser console"
                    : "Student portal"}
                <span className="sep" /> {now(p.at)}
              </div>
              <h1 className={f.name.length > 16 ? "long" : ""}>
                {title}
                {parts.length > 1 && (
                  <>
                    {" "}
                    <span>{parts.at(-1)}</span>
                  </>
                )}
              </h1>
              <div className="meta">
                <span>
                  <CalendarDays />
                  {f.events.length} events
                </span>
                <span>
                  <MapPin />
                  {f.venues.length - p.closed.length} open venues
                </span>
                <span>
                  <Users />
                  {f.attendees.toLocaleString("en-IN")} attendees
                </span>
              </div>
              <div className="flex heroButtons">
                {student ? (
                  trigger
                ) : active ? (
                  <button
                    className="primary"
                    onClick={() =>
                      mode ? (next ? preview(next) : emergency()) : edit()
                    }
                  >
                    {mode ? <TriangleAlert /> : <Plus />}
                    {mode
                      ? next
                        ? "Preview next update"
                        : "Custom disruption"
                      : "Create plan"}
                  </button>
                ) : (
                  <button onClick={() => go(r)}>Latest version</button>
                )}
                <button onClick={() => nav(2)}>
                  <MapIcon />
                  Campus map
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="pageheading">
            <small className="mono">
              {f.name} / {admin ? "Operations" : "Student portal"} · {now(p.at)}
            </small>
            <h1>{views[tab]}</h1>
          </div>
        )}
        {student && r.message && (
          <div className="notice">
            <Megaphone />
            {r.message}
          </div>
        )}
        {student && notices.length > 0 && tab === 0 && (
          <button className="notice" onClick={() => open("notices")}>
            <Bell />
            {notices.length} event updates · View changes
            <ChevronRight />
          </button>
        )}
        {err && !modal && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        {admin && (
          <div className="stats">
            {[
              [
                "Retained",
                p.retained + " / " + f.events.length,
                p.completed + " completed",
              ],
              ["Spend", money(p.spend), "of " + money(p.budget)],
              [
                "Remaining",
                money(p.remaining),
                money(p.incurred) + " incurred",
              ],
              [
                "Free on shift",
                p.unassigned[s].length +
                  " / " +
                  (f.volunteers.length - p.off[s].length),
                now(s) + " · " + f.volunteers.length + " total",
              ],
            ].map(([k, v, w], i) => (
              <button
                key={k}
                onClick={() =>
                  i === 0 ? nav(1) : i === 3 ? nav(3) : open("budget")
                }
              >
                <small>{k}</small>
                <strong>{v}</strong>
                <small>{w}</small>
              </button>
            ))}
          </div>
        )}
        <div
          className={
            "layout " +
            (tab === 2 ? "maplayout" : tab === 0 || admin ? "" : "single")
          }
        >
          <section className="panel mainpanel">
            {tab === 2 ? (
              <>
                <div className="between">
                  <h2>Venue explorer</h2>
                  <small>Schematic · {f.venues.length} pins</small>
                </div>
                <Campus f={f} p={p} select={H} focus={selected.id} large />
                <div className="venueList">
                  {f.venues.map((v, i) => (
                    <button
                      className={
                        (v === selected ? "tagged " : "") +
                        (p.closed.includes(v.id) ? "red" : "")
                      }
                      key={v.id}
                      onClick={() => H(v.id)}
                    >
                      {String(i + 1).padStart(2, "0")} · {v.name}
                      {p.closed.includes(v.id) ? " · Closed" : ""}
                    </button>
                  ))}
                </div>
              </>
            ) : admin && tab === 4 ? (
              <>
                <div className="between">
                  <h2>{describe(p.update)}</h2>
                  <small>
                    V{pos} · {now(p.at)}
                  </small>
                </div>
                {log(p)}
              </>
            ) : admin && tab === 3 ? (
              <>
                <div className="between">
                  <h2>Volunteer shifts</h2>
                  {times}
                </div>
                {[
                  ["Unassigned", p.unassigned[s]],
                  ["Off shift", p.off[s]],
                  ["Unused all day", p.unused],
                  ...activeRows.map((a) => [event(a.id).name, a.team]),
                ].map(([title, team], i) => (
                  <div key={i} className="line">
                    <b>
                      {title} · {team.length}
                    </b>
                    <p>{(team as string[]).join(" · ") || "None"}</p>
                  </div>
                ))}
              </>
            ) : (
              <>
                <div className="between">
                  <h2>
                    {tab === 0
                      ? "Event schedule"
                      : tab === 1
                        ? "All events"
                        : "My events"}
                  </h2>
                  {tab === 0 ? (
                    <button className="link" onClick={() => nav(1)}>
                      View all
                      <ArrowUpRight />
                    </button>
                  ) : (
                    times
                  )}
                </div>
                {tab === 0 ? (
                  <div className="tabs">
                    <button
                      className={slot < 0 ? "on" : ""}
                      onClick={() => S(-1)}
                    >
                      All times
                    </button>
                    {f.slots.map((t, i) => (
                      <button
                        className={slot === i ? "on" : ""}
                        key={t}
                        onClick={() => S(i)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="tools">
                    <label className="search">
                      <Search />
                      <input
                        aria-label="Search events"
                        placeholder="Find event or venue"
                        value={query}
                        onChange={(e) => Q(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Status"
                      value={filter}
                      onChange={(e) => F(e.target.value)}
                    >
                      {[
                        "All",
                        "Upcoming",
                        "Moved",
                        "Completed",
                        "Cancelled",
                      ].map((x) => (
                        <option value={x} key={x}>
                          {x === "All" ? "All statuses" : x}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {listing(
                  tab === 0 && slot === -1
                    ? (upcoming.length ? upcoming : visible).slice(0, 6)
                    : visible,
                )}
              </>
            )}
          </section>
          {tab === 2 ? (
            <section className="panel">
              <small className="mono">
                {selected.id} /{" "}
                {p.closed.includes(selected.id) ? "Closed" : "Open"}
              </small>
              <h2>{selected.name}</h2>
              <p>
                {selected.capacity} seats{" "}
                {admin
                  ? " · " +
                    money(selected.cost) +
                    " per block · " +
                    selected.equipment.join(", ")
                  : ""}
              </p>
              {sorted
                .filter((a) => a.room === selected.id)
                .map((a) => (
                  <button
                    className="version"
                    key={a.id}
                    onClick={() => detail(a.id)}
                  >
                    {now(a.slot!)} · {event(a.id).name}
                    <ChevronRight />
                  </button>
                ))}
              {!p.rows.some((a) => a.room === selected.id) && (
                <p>No scheduled events here.</p>
              )}
            </section>
          ) : admin ? (
            controls
          ) : tab === 0 ? (
            <section className="panel mapmini">
              <div className="between">
                <h2>Campus map</h2>
                <button
                  className="icon"
                  onClick={() => nav(2)}
                  aria-label="Expand map"
                >
                  <Expand />
                </button>
              </div>
              <Campus f={f} p={p} select={pin} />
              <div className="between">
                <small>
                  <span className="signal" />{" "}
                  {f.venues.length - p.closed.length} open · {p.closed.length}{" "}
                  closed
                </small>
                <button className="link" onClick={() => nav(2)}>
                  Explore map
                  <Compass />
                </button>
              </div>
            </section>
          ) : null}
        </div>
        <footer>
          {sample
            ? "Interactive demo · browser session only"
            : "Crisis Manager · " + (admin ? "Organiser" : "Student")}{" "}
          · {f.minutes} min blocks · V{p.version}
        </footer>
      </main>
      {modal && (
        <Modal
          key={modal}
          title={modalTitles[modal]}
          close={close}
          wide={modal === "edit" || modal === "preview"}
        >
          {modal === "login" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                login();
              }}
            >
              <p>Enter the private access key shown in the planner terminal.</p>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Organiser key"
                value={pass}
                onChange={(e) => password(e.target.value)}
              />
              <button className="primary full" disabled={busy}>
                <KeyRound />
                Sign in
              </button>
            </form>
          )}
          {modal === "event" && row && (
            <>
              <p>
                {row.id} · {row.status}
              </p>
              {Object.entries({
                Time:
                  row.slot === null
                    ? "—"
                    : now(row.slot) + " – " + end(f, row.slot),
                Venue: venue(row.room)?.name || "—",
                "Expected audience": event(id).attendance,
                Seats: venue(row.room)?.capacity || "—",
                ...(admin
                  ? {
                      Priority: event(id).priority,
                      "Staff / required": row.staff + " / " + event(id).staff,
                      Team: row.team.join(", ") || "—",
                      Speaker: event(id).speaker || "—",
                      Equipment: event(id).equipment.join(", ") || "—",
                      "Total cost": money(row.cost),
                    }
                  : {}),
              }).map(([k, v]) => (
                <div className="between pair" key={k}>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
              {admin &&
                r.versions.slice(0, pos + 1).flatMap((a) =>
                  a.changes
                    .filter((c) => c.id === id)
                    .map((c) => (
                      <p key={a.version}>
                        V{a.version} · {c.reason}
                      </p>
                    )),
                )}
              {row.room && (
                <button className="primary full" onClick={() => pin(row.room!)}>
                  <MapPin />
                  Locate venue
                </button>
              )}
              {student && (
                <button className="full" onClick={() => bookmark(id)}>
                  <Bookmark />
                  {booked(id) ? "Remove bookmark" : "Save event"}
                </button>
              )}
            </>
          )}
          {modal === "notices" && (
            <>
              <p>{r.message || "No announcements."}</p>
              {listing(notices)}
            </>
          )}
          {admin && (
            <>
              {modal === "edit" && (
                <Editor data={draft || f} generate={generate} busy={busy} />
              )}
              {modal === "runs" && (
                <>
                  <button className="full" onClick={() => generate()}>
                    <RotateCcw />
                    {sample ? "New demo draft" : "Start new demo"}
                  </button>
                  {(sample
                    ? stash.map((x) => ({ id: x.id, name: x.festival.name }))
                    : runs
                  ).map((x) => (
                    <button
                      key={x.id}
                      className="version"
                      onClick={() =>
                        work(async () => {
                          const data = sample
                            ? stash.find((a) => a.id === x.id)
                            : await api("runs/" + x.id);
                          go({
                            ...data,
                            message: x.id === live?.id ? live?.message : "",
                          });
                        })
                      }
                    >
                      {x.name} · {x.id.slice(-6)}{" "}
                      {x.id === live?.id ? " · Published" : ""}
                    </button>
                  ))}
                </>
              )}
              {modal === "publish" && (
                <>
                  <p>
                    Publish the latest version of {f.name}. Students will see
                    future confirmed revisions automatically.
                  </p>
                  <label>
                    Announcement
                    <textarea
                      value={note}
                      maxLength={400}
                      onChange={(e) => N(e.target.value)}
                      placeholder="Optional student update"
                    />
                  </label>
                  <button
                    className="primary full"
                    disabled={busy || !active}
                    onClick={announce}
                  >
                    Publish version {last.version}
                  </button>
                </>
              )}
              {modal === "budget" &&
                Object.entries({
                  "Initial budget": f.budget,
                  "Current limit": p.budget,
                  "Incurred plus deposits": p.incurred,
                  "Upcoming commitments": p.committed,
                  "Total spend": p.spend,
                  Balance: p.remaining,
                }).map(([k, v]) => (
                  <div className="between pair" key={k}>
                    <small>{k}</small>
                    <b>{money(v)}</b>
                  </div>
                ))}
              {modal === "export" && (
                <>
                  {[
                    ["Schedule CSV", "schedule-v" + pos + ".csv", csv(f, p)],
                    [
                      "History and change log",
                      "history.json",
                      JSON.stringify(chatRun, null, 2),
                    ],
                    [
                      "Festival input",
                      "festival.json",
                      JSON.stringify(f, null, 2),
                    ],
                  ].map(([a, b, c]) => (
                    <button className="full" onClick={() => save(b, c)} key={b}>
                      <Download />
                      {a}
                    </button>
                  ))}
                </>
              )}
              {modal === "custom" && (
                <>
                  <label>
                    Update
                    <select
                      value={u.kind}
                      onChange={(e) =>
                        emergency(e.target.value as Update["kind"])
                      }
                    >
                      {Object.entries(labels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Effective from
                    <select
                      value={u.at}
                      onChange={(e) => U({ ...u, at: +e.target.value })}
                    >
                      {[...f.slots, "Festival close"].map(
                        (t, i) =>
                          i >= p.at && (
                            <option key={t} value={i}>
                              {t}
                            </option>
                          ),
                      )}
                    </select>
                  </label>
                  {u.kind === "budget" ? (
                    <label>
                      Total budget · INR
                      <input
                        type="number"
                        min={0}
                        value={u.amount ?? ""}
                        onChange={(e) => U({ ...u, amount: +e.target.value })}
                      />
                    </label>
                  ) : (
                    u.kind !== "advance" &&
                    targets.map(([x, name]) => (
                      <label className="tick" key={x}>
                        <input
                          type="checkbox"
                          checked={u.targets.includes(x)}
                          onChange={() =>
                            U({
                              ...u,
                              targets: u.targets.includes(x)
                                ? u.targets.filter((a) => a !== x)
                                : [...u.targets, x],
                            })
                          }
                        />
                        {x} · {name}
                      </label>
                    ))
                  )}
                  <button
                    className="primary full"
                    onClick={() => preview(u)}
                    disabled={busy}
                  >
                    Preview impact
                  </button>
                </>
              )}
              {modal === "preview" && pending && (
                <>
                  <p>
                    {describe(u)} · {now(u.at)}. Earlier blocks will be locked.
                    {shown ? " This updates the student feed." : ""}
                  </p>
                  <div className="flex">
                    <button
                      className="primary"
                      onClick={commit}
                      disabled={busy}
                    >
                      <Check />
                      Apply update
                    </button>
                    <button onClick={close}>Discard</button>
                  </div>
                  {log(pending)}
                </>
              )}
            </>
          )}
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
        </Modal>
      )}
      {chat ? (
        <section className="chat panel">
          <div className="between">
            <h2>
              <Sparkles /> Nova
            </h2>
            <button
              className="icon"
              aria-label="Close assistant"
              onClick={() => C(false)}
            >
              <X />
            </button>
          </div>
          <small>
            {ai && active
              ? "AI assistant · sends chat and plan data to OpenAI"
              : "Built-in guide · local commands"}
          </small>
          <div ref={thread} className="thread">
            <p>What can I help you with at {f.name}?</p>
            {turns.map((a, i) => (
              <div key={i} className={a.role}>
                <p>{a.content}</p>
                {a.result &&
                  (a.result.update || a.result.link || a.result.draft) && (
                    <button
                      disabled={busy || (!!a.result.update && !active)}
                      onClick={() => follow(a.result!)}
                    >
                      {a.result.update
                        ? "Preview change"
                        : a.result.draft
                          ? "Review draft"
                          : "Open view"}
                      <ChevronRight />
                    </button>
                  )}
              </div>
            ))}
            {thinking && <small>Working…</small>}
          </div>
          <div className="chips">
            {(admin
              ? ["Budget", "Create a plan", "Cut budget by 30%", "Show staff"]
              : ["What’s next?", "Campus map", "AI workshop", "Cancellations"]
            ).map((x) => (
              <button key={x} disabled={thinking} onClick={() => ask(x)}>
                {x}
              </button>
            ))}
          </div>
          <form
            className="flex"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
              type("");
            }}
          >
            <input
              aria-label="Message Nova"
              maxLength={2400}
              value={input}
              onChange={(e) => type(e.target.value)}
              placeholder="Ask Nova…"
            />
            <button aria-label="Send" className="primary" disabled={thinking}>
              <Send />
            </button>
          </form>
          {err && <small className="red">{err}</small>}
        </section>
      ) : (
        <button className="nova" onClick={() => C(true)}>
          <Sparkles />
          Ask Nova
        </button>
      )}
      {busy && <div className="loading" />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
