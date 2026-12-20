import { test, expect } from "vitest";
import {
  money,
  csv,
  nextUpdate,
  type Festival,
  type Plan,
  type Run,
} from "./model";
test("Indian formatting", () => expect(money(350000)).toBe("₹3,50,000"));
test("CSV quotes names and leaves cancelled slot empty", () => {
  const data = csv(
    { events: [{ name: 'Talk, "AI"' }], venues: [] } as unknown as Festival,
    {
      version: 2,
      rows: [{ id: "E1", team: [], slot: null, status: "Cancelled" }],
      changes: [],
    } as unknown as Plan,
  );
  expect(data).toContain('"Talk, ""AI""","",""');
});
test("stop scripted updates after branching", () => {
  expect(
    nextUpdate({
      versions: [{}, { update: { kind: "closure" } }],
      updates: [{ kind: "speaker" }, { kind: "budget" }],
    } as Run),
  ).toBeUndefined();
});
