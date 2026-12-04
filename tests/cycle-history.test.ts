import assert from "node:assert/strict"
import test from "node:test"
import { getCycleHistory, keyToDate, dateToKey } from "../src/lib/cycle.ts"

test("history measures completed start-to-start intervals and leaves future plans out", () => {
  const history = getCycleHistory({
    intent: "neutral",
    dates: ["2026-09-30", "2026-08-29", "2026-08-02", "2026-08-01", "2026-07-01", "2026-08-01"],
  }, keyToDate("2026-09-08"))
  assert.deepEqual(history.map((entry) => [dateToKey(entry.start), dateToKey(entry.end), entry.cycleLength, entry.measured]), [
    ["2026-07-01", "2026-07-31", 31, true],
    ["2026-08-01", "2026-08-28", 28, true],
  ])
  assert.equal(history[1].loggedDayCount, 2)
  for (const entry of history) assert.equal(entry.segments.reduce((sum, segment) => sum + segment.length, 0), entry.cycleLength)
})

test("history retains measured cycle and bleeding spans when duration settings change", () => {
  const history = getCycleHistory({
    intent: "neutral", dates: ["2026-08-01", "2026-08-05", "2026-08-29"],
    cycleLengthOverride: 24, bleedLengthOverride: 8, ovulationDayOverride: 17,
  }, keyToDate("2026-09-08"))
  assert.equal(history[0].cycleLength, 28)
  assert.equal(history[0].segments.find((segment) => segment.phase === "menstrual")?.length, 5)
  assert.equal(history[0].segments.find((segment) => segment.phase === "luteal")?.length, 11)
})

test("empty, single-period and future-only histories have an explicitly estimated fallback", () => {
  for (const dates of [[], ["2026-09-08"], ["2026-10-01"]]) {
    const [entry] = getCycleHistory({ intent: "neutral", dates, cycleLengthOverride: 24, bleedLengthOverride: 7 }, keyToDate("2026-09-08"))
    assert.equal(entry.measured, false)
    assert.equal(entry.cycleLength, 24)
    assert.equal(entry.loggedDayCount, dates.length)
    assert.equal(entry.segments.find((segment) => segment.phase === "menstrual")?.length, 7)
    assert.equal(entry.segments.reduce((sum, segment) => sum + segment.length, 0), 24)
  }
})

test("a long logging gap is preserved without inventing phase durations", () => {
  const [entry] = getCycleHistory({ intent: "neutral", dates: ["2026-01-01", "2026-08-01"] }, keyToDate("2026-09-08"))
  assert.equal(entry.measured, true)
  assert.equal(entry.cycleLength, 212)
  assert.deepEqual(entry.segments, [])
})
