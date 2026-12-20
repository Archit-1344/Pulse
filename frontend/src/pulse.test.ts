import { test, expect } from "vitest";
import { localAnswer } from "./assistant";
import { simulate, validate, sandboxStep } from "./sandbox";
import { type Run, type Festival } from "./model";
import demo from "../../examples/replay.json";
const script = demo as unknown as Run;
const f = script.festival;
const start = { ...script, id: "pulse", versions: script.versions.slice(0, 1) };
test("student cannot propose updates", () => {
  expect(
    localAnswer(start, "Close Maker Lab at 11:00", false).update,
  ).toBeUndefined();
  expect(localAnswer(start, "AI workshop", false).answer).toContain(
    "Maker Lab",
  );
});
test("assistant recognises rooms, speaker, times and budget", () => {
  expect(
    localAnswer(start, "Close Maker Lab and Arts Pavilion at 11:00", true)
      .update,
  ).toEqual(script.updates[1]);
  expect(
    localAnswer(start, "Speaker S02 cancelled", true).update?.targets,
  ).toEqual(["S02"]);
  expect(localAnswer(start, "Cut budget by 30%", true).update?.amount).toBe(
    350000,
  );
  expect(
    localAnswer(start, "Set budget to 3.5 lakh", true).update?.amount,
  ).toBe(350000);
  expect(localAnswer(start, "Close V03 at 17:00", true).update).toBeUndefined();
});
test("script and history", () => {
  let r = start;
  for (const u of script.updates)
    r = { ...r, versions: [...r.versions, sandboxStep(r, script, u)] };
  expect(r.versions[3].rows[16].room).toBe("V05");
  expect(r.versions.at(-1)?.completed).toBe(28);
});
test("custom browser scenario respects locked teams, counts and costs", () => {
  let r = { ...start, id: "custom", versions: [simulate(f)] };
  for (const u of script.updates) {
    const prev = r.versions.at(-1)!;
    const p = simulate(f, r, u);
    expect(p.spend).toBeLessThanOrEqual(p.budget);
    expect(p.changes.reduce((a, c) => a + c.delta, 0)).toBe(p.delta);
    for (const [i, row] of p.rows.entries()) {
      const t = row.slot;
      if (t === null) continue;
      if (t < u.at)
        expect(row).toEqual({ ...prev.rows[i], status: "Completed" });
      else expect(p.closed).not.toContain(row.room);
      expect(
        f.venues.find((v) => v.id === row.room)!.capacity,
      ).toBeGreaterThanOrEqual(f.events[i].attendance);
      expect(row.team).toHaveLength(f.events[i].staff);
      const block = p.rows.filter((x) => x.slot === t);
      const ids = block.flatMap((x) => x.team);
      expect(new Set(ids).size).toBe(ids.length);
      expect(block.filter((x) => x.room === row.room)).toHaveLength(1);
    }
    r = { ...r, versions: [...r.versions, p] };
  }
});
test("rejects overlapping blocks, empty venues and duplicates", () => {
  expect(() => validate({ ...f, slots: ["09:00", "09:30"] })).toThrow();
  expect(() => validate({ ...f, venues: [] })).toThrow();
  expect(() =>
    validate({ ...f, events: [...f.events, f.events[0]] }),
  ).toThrow();
});
