import assert from "node:assert/strict"
import test from "node:test"

import { addDays } from "date-fns"

import {
  dateToKey,
  decodeTrackerHash,
  encodeTrackerHash,
  keyToDate,
  type TrackerData,
} from "../src/lib/cycle.ts"

function cyclePayload(hash: string) {
  const payload = new URLSearchParams(hash).get("cycle")
  assert.ok(payload)
  return payload
}

function payloadVersion(hash: string) {
  return Buffer.from(cyclePayload(hash), "base64url")[5]
}

test("an ovulation-only preference survives sharing and can be reset", () => {
  const data: TrackerData = { dates: [], intent: "neutral", ovulationDayOverride: 17 }
  assert.deepEqual(decodeTrackerHash(encodeTrackerHash(data)), data)
  assert.equal(encodeTrackerHash({ ...data, ovulationDayOverride: undefined }), "")
})

test("one Base64 payload preserves every combination of overrides and goals", () => {
  for (const intent of ["neutral", "conceive", "avoid"] as const) {
    for (let mask = 0; mask < 8; mask += 1) {
      for (const dates of [[], ["1999-12-31", "2026-08-01", "2026-08-02"]]) {
        const data: TrackerData = {
          dates, intent,
          ...(mask & 1 ? { cycleLengthOverride: 32 } : {}),
          ...(mask & 2 ? { bleedLengthOverride: 7 } : {}),
          ...(mask & 4 ? { ovulationDayOverride: 20 } : {}),
        }
        const hash = encodeTrackerHash(data)
        if (hash) assert.match(hash, /^cycle=[A-Za-z0-9_-]+$/)
        assert.deepEqual(decodeTrackerHash(hash), data)
        // Legacy parameters must not override the self-contained payload.
        if (hash) assert.deepEqual(decodeTrackerHash(`${hash}&goal=2&length=45&bleed=10&ovulation=30`), data)
      }
    }
  }
})

test("links without the current payload do not load separate settings", () => {
  for (const hash of ["goal=2&length=24&bleed=3&ovulation=12", "cycle=AQ&goal=1", "cycle=Ag&length=32"]) {
    assert.deepEqual(decodeTrackerHash(hash), { dates: [], intent: "neutral" })
  }
})

test("malformed combined payloads are rejected and invalid overrides become automatic", () => {
  for (const bytes of [[3], [3, 0, 28, 5], [3, 3, 28, 5, 14], [3, 255, 28, 5, 14]]) {
    assert.deepEqual(decodeTrackerHash(`cycle=${Buffer.from(bytes).toString("base64url")}`), { dates: [], intent: "neutral" })
  }
  assert.deepEqual(decodeTrackerHash(`cycle=${Buffer.from([3, 1, 46, 11, 255]).toString("base64url")}`), { dates: [], intent: "conceive" })
})

test("dense period histories use consecutive-run compression", () => {
  const starts = [
    "2026-01-03",
    "2026-01-31",
    "2026-02-28",
    "2026-03-28",
    "2026-04-25",
    "2026-05-23",
  ]
  const data: TrackerData = {
    dates: starts.flatMap((start) =>
      Array.from({ length: 5 }, (_, index) =>
        dateToKey(addDays(keyToDate(start), index)),
      ),
    ),
    intent: "conceive",
  }

  const hash = encodeTrackerHash(data)

  assert.equal(payloadVersion(hash), 2)
  assert.equal(cyclePayload(hash).length, 27)
  assert.deepEqual(decodeTrackerHash(hash), data)
})

test("sparse histories retain the smaller delta representation", () => {
  const data: TrackerData = {
    dates: [
      "2026-01-03",
      "2026-01-31",
      "2026-02-28",
      "2026-03-28",
      "2026-04-25",
      "2026-05-23",
    ],
    intent: "avoid",
  }

  const hash = encodeTrackerHash(data)

  assert.equal(payloadVersion(hash), 1)
  assert.equal(cyclePayload(hash).length, 19)
  assert.deepEqual(decodeTrackerHash(hash), data)
})

test("compression preserves the exact explicitly selected dates", () => {
  const data: TrackerData = {
    dates: [
      "2026-07-15",
      "2026-07-18",
      "2026-08-19",
      "2026-08-20",
      "2026-08-21",
      "2026-08-22",
      "2026-08-23",
    ],
    intent: "neutral",
  }

  assert.deepEqual(decodeTrackerHash(encodeTrackerHash(data)), data)
})

test("manual durations and future dates survive a private-link round trip", () => {
  for (const dates of [[], ["2030-01-02", "2030-01-06"]]) {
    const data: TrackerData = { dates, intent: "neutral", cycleLengthOverride: 32, bleedLengthOverride: 7, ovulationDayOverride: 20 }
    assert.deepEqual(decodeTrackerHash(encodeTrackerHash(data)), data)
  }
})

test("invalid encoded overrides fall back without losing valid dates or goals", () => {
  const data: TrackerData = { dates: ["2026-08-01"], intent: "avoid" }
  for (const overrides of [[0, 0, 0], [46, 11, 46], [255, 255, 255]]) {
    const bytes = Buffer.from(cyclePayload(encodeTrackerHash(data)), "base64url")
    bytes.set(overrides, 2)
    assert.deepEqual(decodeTrackerHash(`cycle=${bytes.toString("base64url")}`), data)
  }
})
