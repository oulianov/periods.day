import assert from "node:assert/strict"
import test from "node:test"

import { getNextReminderWindow, buildCalendarReminder } from "../src/lib/calendar-reminder.ts"
import { getCycleEstimate, keyToDate, dateToKey } from "../src/lib/cycle.ts"

test("reminders retain custom ovulation timing after this cycle's fertile window", () => {
  const today = keyToDate("2026-08-22")
  const data = { dates: ["2026-08-01"], intent: "conceive" as const, cycleLengthOverride: 32, ovulationDayOverride: 20 }
  const estimate = getCycleEstimate(data, today)!
  const windows = [0, 1, 2].map((offset) => getNextReminderWindow(estimate, "conceive", today, offset, data))
  assert.deepEqual(windows.map((window) => [dateToKey(window.start), dateToKey(window.end)]), [
    ["2026-09-19", "2026-09-21"], ["2026-10-21", "2026-10-23"], ["2026-11-22", "2026-11-24"],
  ])
  assert.equal(dateToKey(getNextReminderWindow(estimate, "avoid", today).end), "2026-09-15")
})

test("early ovulation does not put reminder windows outside their cycles", () => {
  const today = keyToDate("2026-08-28")
  const data = { dates: ["2026-08-01"], intent: "conceive" as const, ovulationDayOverride: 1 }
  const estimate = getCycleEstimate(data, today)!
  assert.equal(dateToKey(estimate.fertileStart), "2026-08-01")
  const fertile = getNextReminderWindow(estimate, "conceive", today)
  assert.equal(dateToKey(fertile.start), "2026-08-29")
  assert.equal(dateToKey(fertile.end), "2026-08-29")
  const lower = getNextReminderWindow(estimate, "avoid", today)
  assert.equal(dateToKey(lower.start), "2026-08-28")
  assert.equal(dateToKey(lower.end), "2026-08-28")
})

test("the current low-fertility window includes menstrual days", () => {
  const today = keyToDate("2026-08-29")
  const estimate = getCycleEstimate(
    { dates: ["2026-08-29"], intent: "avoid" },
    today,
  )

  assert.ok(estimate)
  const window = getNextReminderWindow(estimate, "avoid", today)

  assert.equal(window.start.getTime(), today.getTime())
  assert.ok(window.end >= keyToDate("2026-09-02"))
})

test("reminder arrows select the current period, then complete future windows including explicit dates", () => {
  const today = keyToDate("2026-08-29")
  const data = { dates: ["2026-08-29", "2026-09-28"], intent: "neutral" as const, cycleLengthOverride: 28, bleedLengthOverride: 5 }
  const estimate = getCycleEstimate(data, today)!
  const windows = [0, 1, 2].map((offset) => getNextReminderWindow(estimate, "neutral", today, offset, data))
  assert.deepEqual(windows.map((window) => [dateToKey(window.start), dateToKey(window.end)]), [
    ["2026-08-29", "2026-09-02"], ["2026-09-28", "2026-10-02"], ["2026-10-26", "2026-10-30"],
  ])
  const calendar = buildCalendarReminder({ ...windows[2], identifier: "neutral", title: "Period", description: "Estimated", link: "https://periods.day/#length=28&bleed=5", linkLabel: "Map" })
  assert.ok(calendar.includes("DTSTART;VALUE=DATE:20261026\r\n"))
  assert.ok(calendar.includes("DTEND;VALUE=DATE:20261031\r\n"))
  assert.ok(calendar.includes("TRIGGER:-P1D"))
})

test("an ongoing fertile window stays selectable and subsequent windows advance", () => {
  const today = keyToDate("2026-09-11")
  const data = { dates: ["2026-08-29"], intent: "conceive" as const }
  const estimate = getCycleEstimate(data, today)!
  const current = getNextReminderWindow(estimate, "conceive", today)
  assert.equal(dateToKey(current.start), "2026-09-10")
  assert.equal(dateToKey(current.end), "2026-09-12")
  for (const intent of ["neutral", "conceive", "avoid"] as const) {
    let lastEnd = ""
    for (let offset = 0; offset < 5; offset += 1) {
      const window = getNextReminderWindow(estimate, intent, today, offset, data)
      assert.ok(dateToKey(window.start) > lastEnd)
      assert.ok(window.end >= window.start)
      lastEnd = dateToKey(window.end)
    }
  }
})
