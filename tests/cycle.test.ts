import assert from "node:assert/strict"
import test from "node:test"
import { addDays, differenceInCalendarDays } from "date-fns"

import {
  estimateBleedingLength,
  estimateCycleLength,
  estimateOvulationDay,
  getCycleEstimate,
  getDayMarkers,
  dateToKey,
  getFertilityPercent,
  groupBleedingEpisodes,
  keyToDate,
} from "../src/lib/cycle.ts"

const date = keyToDate

test("cycle length infers ovulation and a manual day controls current and projected estimates", () => {
  const start = date("2026-08-01")
  for (const [cycleLength, expectedDay] of [[32, 18], [24, 12], [28, 15]]) {
    const data = { dates: [dateToKey(start)], intent: "neutral" as const, cycleLengthOverride: cycleLength }
    const automatic = getCycleEstimate(data, start)!
    assert.equal(differenceInCalendarDays(automatic.ovulation, start) + 1, expectedDay)
    for (const offset of [-cycleLength, 0, cycleLength, cycleLength * 2]) {
      const cycleStart = addDays(start, offset)
      const overridden = getCycleEstimate({ ...data, ovulationDayOverride: 20 }, cycleStart)!
      assert.equal(differenceInCalendarDays(overridden.ovulation, cycleStart) + 1, 20)
      assert.equal(overridden.baselineOvulationDay, 20)
      assert.equal(differenceInCalendarDays(overridden.nextPeriod, cycleStart), cycleLength)
      assert.equal(differenceInCalendarDays(overridden.fertileStart, cycleStart), 14)
      for (let day = 0; day < cycleLength; day += 1) {
        const reference = addDays(cycleStart, day)
        const estimate = getCycleEstimate({ ...data, ovulationDayOverride: 20 }, reference)!
        const marker = getDayMarkers(reference, start, cycleLength, 5, groupBleedingEpisodes(data.dates), reference, false, 20)
        assert.equal(marker.ovulation, day === 19)
        assert.equal(marker.phase, estimate.phase)
        assert.equal(marker.fertilityPercent, estimate.fertilityPercent)
        assert.equal(marker.fertile, day >= 14 && day <= 19)
      }
    }
    const reset = getCycleEstimate({ ...data, ovulationDayOverride: undefined }, start)!
    assert.equal(reset.ovulation.getTime(), automatic.ovulation.getTime())
  }
})

test("ovulation stays within shortened observed cycles and rejects invalid overrides", () => {
  const data = { dates: ["2026-08-01", "2026-08-25"], intent: "neutral" as const, cycleLengthOverride: 32 }
  const today = date("2026-08-10")
  const automatic = getCycleEstimate(data, today)!
  assert.equal(dateToKey(automatic.ovulation), "2026-08-12")
  const overridden = getCycleEstimate({ ...data, ovulationDayOverride: 30 }, today)!
  assert.equal(dateToKey(overridden.ovulation), "2026-08-24")
  assert.equal(overridden.baselineOvulationDay, 30)
  assert.equal(getDayMarkers(overridden.ovulation, undefined, 32, 5, groupBleedingEpisodes(data.dates), today, false, 30).ovulation, true)
  for (const ovulationDayOverride of [0, -1, 46, 14.5, NaN, Infinity]) {
    assert.equal(getCycleEstimate({ ...data, ovulationDayOverride }, today)!.ovulation.getTime(), automatic.ovulation.getTime())
  }
  const shorter = getCycleEstimate({ ...data, cycleLengthOverride: 18, ovulationDayOverride: 30 }, date("2026-08-25"))!
  assert.equal(shorter.baselineOvulationDay, 18)
  assert.equal(dateToKey(shorter.ovulation), "2026-09-11")
})

test("observed period spans override projections from a later cycle", () => {
  const dates = ["2026-07-15", "2026-07-18", "2026-08-19"]
  const episodes = groupBleedingEpisodes(dates)
  const { cycleLength } = estimateCycleLength(dates)
  const { bleedLength } = estimateBleedingLength(dates, date("2026-08-29"))
  const anchor = episodes.at(-1)?.start

  const july17 = getDayMarkers(
    date("2026-07-17"),
    anchor,
    cycleLength,
    bleedLength,
    episodes,
  )

  assert.equal(episodes[0].length, 4)
  assert.equal(july17.period, true)
  assert.equal(july17.phase, "menstrual")
  assert.equal(july17.fertility, "lower")
  assert.equal(july17.fertile, false)
  assert.equal(july17.ovulation, false)
})

test("every intermediate day between nearby logged period days is observed", () => {
  const episodes = groupBleedingEpisodes(["2026-07-15", "2026-07-18"])

  assert.equal(episodes.length, 1)
  assert.equal(episodes[0].length, 4)
  assert.equal(episodes[0].start.getTime(), date("2026-07-15").getTime())
  assert.equal(episodes[0].end.getTime(), date("2026-07-18").getTime())

  for (const key of ["2026-07-15", "2026-07-16", "2026-07-17", "2026-07-18"]) {
    assert.equal(
      getDayMarkers(keyToDate(key), undefined, 28, 5, episodes).period,
      true,
    )
  }
})

test("dates too far apart remain separate cycles instead of filling a month", () => {
  const episodes = groupBleedingEpisodes(["2026-07-15", "2026-08-19"])

  assert.equal(episodes.length, 2)
  assert.deepEqual(
    episodes.map((episode) => episode.length),
    [1, 1],
  )
})

test("one completed cycle cannot shrink the provisional bleeding duration", () => {
  assert.deepEqual(
    estimateBleedingLength(["2026-07-15"], date("2026-08-29")),
    { bleedLength: 5, episodesUsed: 1 },
  )
})

test("two completed cycles can personalize the bleeding duration", () => {
  assert.deepEqual(
    estimateBleedingLength(
      ["2026-06-15", "2026-07-15"],
      date("2026-08-29"),
    ),
    { bleedLength: 1, episodesUsed: 2 },
  )
})

test("an open first cycle keeps the provisional duration through tomorrow", () => {
  const dates = ["2026-08-29"]

  assert.equal(
    estimateBleedingLength(dates, date("2026-08-29")).bleedLength,
    5,
  )
  assert.equal(
    estimateBleedingLength(dates, date("2026-08-30")).bleedLength,
    5,
  )
})

test("an observed period span overrides a projected ovulation day", () => {
  const episodes = groupBleedingEpisodes(["2026-07-15", "2026-07-18"])
  const marker = getDayMarkers(
    date("2026-07-17"),
    date("2026-08-01"),
    28,
    5,
    episodes,
  )

  assert.equal(marker.period, true)
  assert.equal(marker.phase, "menstrual")
  assert.equal(marker.ovulation, false)
  assert.equal(marker.fertile, false)
})

test("a completed short period does not shorten the start-to-start cycle", () => {
  const dates = ["2026-08-20", "2026-08-22"]
  const today = date("2026-08-29")
  const episodes = groupBleedingEpisodes(dates)
  const estimate = getCycleEstimate({ dates, intent: "neutral" }, today)!
  assert.equal(dateToKey(estimate.bleedingEnd), "2026-08-22")
  assert.equal(dateToKey(estimate.nextPeriod), "2026-09-17")
  assert.equal(estimate.cycleLength, 28)
  assert.equal(getDayMarkers(date("2026-08-23"), undefined, 28, 5, episodes, today).period, false)
  assert.equal(getDayMarkers(date("2026-09-17"), undefined, 28, 5, episodes, today).period, true)
  assert.equal(getDayMarkers(date("2026-09-21"), undefined, 28, 5, episodes, today).period, true)
  assert.equal(getDayMarkers(date("2026-09-22"), undefined, 28, 5, episodes, today).period, false)
})

test("a recent observed span stays provisional until several days pass", () => {
  const dates = ["2026-08-20", "2026-08-22"]
  const episodes = groupBleedingEpisodes(dates)
  const anchor = episodes[0].start

  assert.equal(
    getDayMarkers(
      date("2026-08-23"),
      anchor,
      28,
      5,
      episodes,
      date("2026-08-23"),
    ).period,
    true,
  )
  assert.equal(
    getDayMarkers(
      date("2026-08-23"),
      anchor,
      28,
      5,
      episodes,
      date("2026-08-25"),
    ).period,
    false,
  )
})

test("one old logged day remains a five-day provisional period", () => {
  const episodes = groupBleedingEpisodes(["2026-08-20"])

  assert.equal(
    getDayMarkers(
      date("2026-08-24"),
      episodes[0].start,
      28,
      5,
      episodes,
      date("2026-08-29"),
    ).period,
    true,
  )
})

test("published ovulation estimates and fallback boundaries use one-based cycle days", () => {
  for (const [cycleLength, expectedDay] of [[18, 4], [22, 8], [23, 12], [24, 12], [25, 13], [26, 14], [27, 15], [28, 15], [29, 16], [30, 17], [31, 17], [32, 18], [33, 19], [34, 20], [35, 20], [36, 22], [45, 31]]) {
    const start = date("2026-03-15")
    const dates = [dateToKey(addDays(start, -cycleLength * 2)), dateToKey(addDays(start, -cycleLength)), dateToKey(start)]
    const episodes = groupBleedingEpisodes(dates)
    const today = addDays(start, 2)
    const estimate = getCycleEstimate({ dates, intent: "neutral" }, today)!
    assert.equal(estimate.cycleLength, cycleLength)
    assert.equal(differenceInCalendarDays(estimate.ovulation, estimate.cycleStart) + 1, expectedDay)
    const marker = getDayMarkers(estimate.ovulation, start, cycleLength, estimate.bleedLength, episodes, today)
    assert.equal(marker.ovulation, true)
    assert.equal(marker.fertilityPercent, 8.8)
  }
})

test("bleeding duration overrides work with history without moving ovulation or the next cycle", () => {
  const data = { dates: ["2026-06-01", "2026-06-05", "2026-07-06", "2026-07-10"], intent: "neutral" as const, cycleLengthOverride: 30, bleedLengthOverride: 7 }
  const today = date("2026-07-12")
  const estimate = getCycleEstimate(data, today)!
  assert.equal(estimate.baselineCycleLength, 30)
  assert.equal(estimate.cycleLength, 30)
  assert.equal(estimate.bleedLength, 7)
  assert.equal(dateToKey(estimate.bleedingEnd), "2026-07-12")
  assert.equal(dateToKey(estimate.nextPeriod), "2026-08-05")
  assert.equal(dateToKey(estimate.ovulation), "2026-07-22")
  const shorter = getCycleEstimate({ ...data, bleedLengthOverride: 3 }, today)!
  assert.equal(shorter.nextPeriod.getTime(), estimate.nextPeriod.getTime())
  assert.equal(shorter.ovulation.getTime(), estimate.ovulation.getTime())
  assert.equal(shorter.phase, "follicular")
  const automatic = getCycleEstimate({ dates: data.dates, intent: data.intent }, today)!
  assert.equal(automatic.baselineCycleLength, 35)
})

test("future entries anchor planning without becoming historical statistics", () => {
  const dates = ["2026-08-01", "2026-08-05", "2026-08-29", "2026-09-02", "2026-09-28", "2026-10-03"]
  const today = date("2026-09-06")
  assert.deepEqual(estimateCycleLength(dates, today), { cycleLength: 28, intervalsUsed: 1 })
  assert.equal(estimateBleedingLength(dates, today).bleedLength, 5)
  const estimate = getCycleEstimate({ dates, intent: "neutral" }, today)!
  assert.equal(dateToKey(estimate.nextPeriod), "2026-09-28")
  assert.equal(dateToKey(estimate.ovulation), "2026-09-14")
  const markers = getDayMarkers(date("2026-09-28"), undefined, 28, 5, groupBleedingEpisodes(dates), today)
  assert.equal(markers.cycleDay, 1)
  assert.equal(markers.period, true)
})

test("a future-only plan produces a consistent current projection and future period", () => {
  const data = { dates: ["2026-09-20"], intent: "neutral" as const }
  const today = date("2026-09-06")
  const estimate = getCycleEstimate(data, today)!
  assert.equal(dateToKey(estimate.nextPeriod), "2026-09-20")
  assert.equal(dateToKey(estimate.ovulation), "2026-09-06")
  assert.equal(estimate.isProjectedCycle, true)
  assert.equal(estimate.intervalsUsed, 0)
  assert.equal(getDayMarkers(today, undefined, 28, 5, groupBleedingEpisodes(data.dates), today).fertilityPercent, estimate.fertilityPercent)
})

test("fertility benchmarks cover every cycle day and remain aligned with estimated ovulation", () => {
  // Li et al. Table 3 benchmarks retain their offsets from estimated ovulation.
  assert.equal(getFertilityPercent(-14), 0.1)
  assert.equal(getFertilityPercent(-9), 1.1)
  assert.equal(getFertilityPercent(-2), 9.7)
  assert.equal(getFertilityPercent(0), 8.8)
  assert.equal(getFertilityPercent(6), 3.4)
  assert.equal(getFertilityPercent(13), 0.9)
  const start = date("2026-08-01")
  for (let cycleLength = 18; cycleLength <= 45; cycleLength += 1) {
    for (let day = 0; day < cycleLength; day += 1) {
      const marker = getDayMarkers(addDays(start, day), start, cycleLength, 5)
      assert.ok(marker.fertilityPercent !== null && marker.fertilityPercent > 0)
      assert.ok(marker.fertilityPercent <= 9.7)
    }
    assert.equal(getDayMarkers(addDays(start, estimateOvulationDay(cycleLength) - 3), start, cycleLength, 5).fertilityPercent, 9.7)
  }
  for (const bleedLength of [3, 5, 10]) {
    assert.equal(getDayMarkers(addDays(start, 9), start, 28, bleedLength).fertilityPercent, 6.4)
    assert.equal(getDayMarkers(addDays(start, 13), start, 28, bleedLength).fertilityPercent, 9.3)
  }
})
