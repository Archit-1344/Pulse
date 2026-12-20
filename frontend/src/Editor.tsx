import { useState } from "react";
import { Trash2, Plus, Upload, Play, Copy } from "lucide-react";
import type { Festival } from "./model";
import { validate } from "./sandbox";
const groups = ["Festival", "Venues", "Volunteers", "Events"];
function blank(): Festival {
  return {
    name: "New festival",
    slots: ["09:00", "10:00", "11:00"],
    minutes: 60,
    budget: 500000,
    attendees: 5000,
    events: [],
    venues: [],
    volunteers: [],
  };
}
export function Editor({
  data,
  generate,
  busy,
}: {
  data: Festival;
  generate: (f: Festival) => void;
  busy: boolean;
}) {
  const [f, set] = useState(structuredClone(data)),
    [tab, T] = useState(0),
    [times, time] = useState(f.slots.join(", ")),
    [error, warn] = useState(""),
    [count, many] = useState(5);
  const key = (["events", "venues", "volunteers", "events"] as const)[tab],
    items = f[key];
  function replace(n: Festival) {
    set(n);
    time(n.slots.join(", "));
    T(0);
    warn("");
  }
  function commit() {
    try {
      validate(f);
      warn("");
      generate(f);
    } catch (e) {
      warn(String(e));
    }
  }
  function update() {
    set({ ...f });
  }
  function add(n: number, source?: any) {
    for (let k = 0; k < n; k++) {
      const prefix = ["", "V", "P", "E"][tab];
      let seq = items.length + 1;
      const id = () => prefix + String(seq).padStart(tab === 3 ? 3 : 2, "0");
      while (items.some((x) => x.id === id())) seq++;
      const base = { id: id(), slots: f.slots.map((_, t) => t) };
      const obj = source
        ? { ...structuredClone(source), id: id() }
        : tab === 1
          ? {
              ...base,
              name: "Venue " + seq,
              capacity: 200,
              cost: 0,
              equipment: [],
            }
          : tab === 2
            ? base
            : {
                ...base,
                name: "Event " + seq,
                staff: 2,
                cost: 0,
                deposit: 0,
                priority: 3,
                attendance: 100,
                preferred: f.venues[0]?.id || "",
                equipment: [],
                speaker: null,
              };
      (items as any[]).push(obj);
    }
    update();
  }
  function field(obj: any, name: string, label: string, numeric = false) {
    return (
      <label key={name}>
        {label}
        <input
          type={numeric ? "number" : "text"}
          min="0"
          value={obj[name] ?? ""}
          onChange={(e) => {
            obj[name] = numeric
              ? +e.target.value
              : e.target.value || (name === "speaker" ? null : "");
            update();
          }}
        />
      </label>
    );
  }
  return (
    <div className="editor">
      <div className="flex wrap">
        <button onClick={() => replace(blank())}>Start blank</button>
        <label className="button">
          <Upload />
          Import JSON
          <input
            hidden
            type="file"
            accept=".json"
            onChange={async (e) => {
              try {
                const file = e.target.files?.[0];
                if (file) {
                  const x = JSON.parse(await file.text());
                  validate(x);
                  replace(x);
                }
              } catch (e) {
                warn(String(e));
              }
            }}
          />
        </label>
        <button className="primary push" disabled={busy} onClick={commit}>
          <Play />
          Generate plan
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="tabs">
        {groups.map((s, i) => (
          <button
            key={s}
            onClick={() => T(i)}
            className={tab === i ? "on" : ""}
          >
            {s}{" "}
            {i
              ? [0, f.venues.length, f.volunteers.length, f.events.length][i]
              : ""}
          </button>
        ))}
      </div>
      {!tab ? (
        <>
          <div className="fields">
            {field(f, "name", "Festival name")}
            {field(f, "attendees", "Attendees", true)}
            {field(f, "budget", "Total budget · INR", true)}
            {field(f, "minutes", "Minutes per block", true)}
          </div>
          <label>
            Start times · comma separated
            <input
              value={times}
              onChange={(e) => {
                time(e.target.value);
                f.slots = e.target.value.split(",").map((s) => s.trim());
                update();
              }}
            />
          </label>
          <p>
            One event per room per block. Changing start times keeps assignments
            by block number. Review the availability lists if you remove blocks.
          </p>
          <p>
            Each new plan starts a separate draft. Publish it when you want
            students to see it.
          </p>
        </>
      ) : (
        <>
          <div className="flex wrap">
            <button onClick={() => add(1)}>
              <Plus />
              Add {["", "venue", "volunteer", "event"][tab]}
            </button>
            {tab === 2 && (
              <>
                <input
                  aria-label="Batch size"
                  style={{ width: 83 }}
                  type="number"
                  min="1"
                  max="500"
                  value={count}
                  onChange={(e) =>
                    many(
                      Math.min(500, Math.max(1, Math.floor(+e.target.value))),
                    )
                  }
                />
                <button onClick={() => add(count)}>Add batch</button>
              </>
            )}
          </div>
          <p>
            {tab === 3
              ? "Select allowed blocks in preference order. Priority 5 is highest. Deposits are part of cost."
              : tab === 1
                ? "Add equipment as comma-separated tags. Pins follow venue order on the schematic."
                : "Select all available blocks for each volunteer."}
          </p>
          {items.map((a: any, i) => (
            <details key={tab + "-" + i}>
              <summary>
                {a.id} · {a.name || "On shift"}{" "}
                <small>
                  {a.slots
                    .map((t: number) => f.slots[t] || "Invalid")
                    .join(" · ")}
                </small>
              </summary>
              <div className="fields">
                {field(a, "id", "ID")}
                {tab !== 2 && (
                  <>
                    {field(a, "name", "Name")}
                    {field(a, "cost", "Cost · INR", true)}
                    <label>
                      Equipment
                      <input
                        defaultValue={a.equipment.join(", ")}
                        onChange={(e) => {
                          a.equipment = e.target.value
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean);
                          update();
                        }}
                      />
                    </label>
                  </>
                )}
                {tab === 1 && field(a, "capacity", "Seats", true)}
                {tab === 3 && (
                  <>
                    {field(a, "attendance", "Expected audience", true)}
                    {field(a, "staff", "Minimum staff", true)}
                    {field(a, "deposit", "Deposit · INR", true)}
                    {field(a, "priority", "Priority 1–5", true)}
                    {field(a, "speaker", "Speaker ID (optional)")}
                    <label>
                      Requested venue
                      <select
                        value={a.preferred}
                        onChange={(e) => {
                          a.preferred = e.target.value;
                          update();
                        }}
                      >
                        <option value="">Choose venue</option>
                        {f.venues.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id} · {v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </div>
              <div className="flex wrap">
                {f.slots.map((t, j) => (
                  <button
                    key={j}
                    className={a.slots.includes(j) ? "tagged" : ""}
                    onClick={() => {
                      a.slots = a.slots.includes(j)
                        ? a.slots.filter((x: number) => x !== j)
                        : [...a.slots, j];
                      update();
                    }}
                  >
                    {t}
                    {a.slots[0] === j && tab === 3 ? " ★" : ""}
                  </button>
                ))}
                <button
                  onClick={() => {
                    a.slots = f.slots.map((_, i) => i);
                    update();
                  }}
                >
                  All blocks
                </button>
                <button
                  onClick={() => {
                    a.slots = [];
                    update();
                  }}
                >
                  Clear
                </button>
                <button onClick={() => add(1, a)}>
                  <Copy />
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    items.splice(i, 1);
                    update();
                  }}
                >
                  <Trash2 />
                  Remove
                </button>
              </div>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
