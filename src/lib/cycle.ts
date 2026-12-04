import {
  addDays,
  differenceInCalendarDays,
  format,
  isAfter,
  isBefore,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns"

export type CycleIntent = "conceive" | "avoid" | "neutral"

export type TrackerData = {
  dates: string[]
  intent: CycleIntent
  cycleLengthOverride?: number
  bleedLengthOverride?: number
  ovulationDayOverride?: number
}

export type CyclePhase = "menstrual" | "follicular" | "ovulatory" | "luteal"

export type BleedingEpisode = {
  end: Date
  length: number
  loggedDayCount: number
  start: Date
}

export type CycleEstimate = {
  baselineCycleLength: number
  baselineOvulationDay: number
  bleedLength: number
  bleedingEnd: Date
  cycleDay: number
  cycleLength: number
  cycleStart: Date
  fertileEnd: Date
  fertileStart: Date
  fertility: "highest" | "possible" | "lower"
  fertilityPercent: number
  intervalsUsed: number
  isProjectedCycle: boolean
  latestLoggedStart: Date
  nextPeriod: Date
  ovulation: Date
  phase: CyclePhase
}

export const DEFAULT_TRACKER_DATA: TrackerData = {
  dates: [],
  intent: "neutral",
}

const INTENT_CODES: Record<CycleIntent, number> = {
  neutral: 0,
  conceive: 1,
  avoid: 2,
}

function intentFromCode(value: number): CycleIntent | null {
  if (value === 0) return "neutral"
  if (value === 1) return "conceive"
  if (value === 2) return "avoid"
  return null
}

const DAY_IN_MILLISECONDS = 86_400_000
const DATE_COMPRESSION_EPOCH = Date.UTC(2000, 0, 1)
const DATE_DELTA_FORMAT_VERSION = 1
const DATE_RUN_FORMAT_VERSION = 2
const TRACKER_FORMAT_VERSION = 3
const MAX_RUN_DECODED_DATES = 4096
const DEFAULT_BLEEDING_LENGTH = 5
const MAX_BLEEDING_LENGTH = 10
const MIN_PERSONALIZED_BLEEDING_EPISODES = 2
const OBSERVED_EPISODE_END_GRACE_DAYS = 2

function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = parseISO(value)
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === value
}

function dateKeyToDayOffset(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return Math.round(
    (date.getTime() - DATE_COMPRESSION_EPOCH) / DAY_IN_MILLISECONDS,
  )
}

function dayOffsetToDateKey(dayOffset: number) {
  if (!Number.isSafeInteger(dayOffset)) return ""

  const date = new Date(
    DATE_COMPRESSION_EPOCH + dayOffset * DAY_IN_MILLISECONDS,
  )
  const year = date.getUTCFullYear()
  if (!isValid(date) || year < 0 || year > 9999) return ""

  return `${String(year).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

function appendUnsignedVarint(bytes: number[], value: number) {
  let remaining = value
  do {
    const chunk = remaining % 128
    remaining = Math.floor(remaining / 128)
    bytes.push(chunk | (remaining > 0 ? 0x80 : 0))
  } while (remaining > 0)
}

function decodeUnsignedVarints(bytes: Uint8Array, offset: number) {
  const values: number[] = []

  while (offset < bytes.length) {
    let multiplier = 1
    let value = 0
    let chunks = 0

    while (offset < bytes.length) {
      const byte = bytes[offset]
      offset += 1
      value += (byte & 0x7f) * multiplier
      chunks += 1

      if (!Number.isSafeInteger(value) || chunks > 8) return null
      if ((byte & 0x80) === 0) break
      multiplier *= 128
    }

    if ((bytes[offset - 1] & 0x80) !== 0) return null
    values.push(value)
  }

  return values
}

function bytesToBase64Url(bytes: number[]) {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
}

function base64UrlToBytes(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null

  try {
    const base64 = value.replaceAll("-", "+").replaceAll("_", "/")
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))
    return Uint8Array.from(binary, (character) => character.charCodeAt(0))
  } catch {
    return null
  }
}

function normalizeTrackerData(data: Partial<TrackerData>): TrackerData {
  return {
    dates: Array.from(new Set((data.dates ?? []).filter(isDateKey))).sort(),
    ...(Number.isInteger(data.cycleLengthOverride) && data.cycleLengthOverride! >= 18 && data.cycleLengthOverride! <= 45
      ? { cycleLengthOverride: data.cycleLengthOverride } : {}),
    ...(Number.isInteger(data.bleedLengthOverride) && data.bleedLengthOverride! >= 1 && data.bleedLengthOverride! <= MAX_BLEEDING_LENGTH
      ? { bleedLengthOverride: data.bleedLengthOverride } : {}),
    ...(Number.isInteger(data.ovulationDayOverride) && data.ovulationDayOverride! >= 1 && data.ovulationDayOverride! <= 45
      ? { ovulationDayOverride: data.ovulationDayOverride } : {}),
    intent: ["conceive", "avoid", "neutral"].includes(data.intent ?? "")
      ? (data.intent as CycleIntent)
      : "neutral",
  }
}

export function dateToKey(date: Date) {
  return format(date, "yyyy-MM-dd")
}

export function keyToDate(key: string) {
  return parseISO(key)
}

export function groupBleedingEpisodes(dateKeys: string[]): BleedingEpisode[] {
  const dates = Array.from(new Set(dateKeys.filter(isDateKey)))
    .map(keyToDate)
    .sort((a, b) => a.getTime() - b.getTime())

  return dates.reduce<BleedingEpisode[]>((episodes, date) => {
    const previous = episodes.at(-1)
    const episodeSpan = previous
      ? differenceInCalendarDays(date, previous.start) + 1
      : 0
    if (previous && episodeSpan <= MAX_BLEEDING_LENGTH) {
      previous.end = date
      previous.length = episodeSpan
      previous.loggedDayCount += 1
      return episodes
    }

    episodes.push({
      start: date,
      end: date,
      length: 1,
      loggedDayCount: 1,
    })
    return episodes
  }, [])
}

export function estimateBleedingLength(
  dateKeys: string[],
  referenceDate = new Date(),
) {
  const today = startOfDay(referenceDate)
  const episodes = groupBleedingEpisodes(dateKeys.filter((key) => !isAfter(keyToDate(key), today)))
  if (episodes.length === 0) {
    return { bleedLength: DEFAULT_BLEEDING_LENGTH, episodesUsed: 0 }
  }

  const weightedLength = (completedEpisodes: BleedingEpisode[]) =>
    Math.round(
      completedEpisodes
        .slice(1)
        .reduce(
          (estimate, episode) => estimate * 0.4 + episode.length * 0.6,
          completedEpisodes[0].length,
        ),
    )
  const estimateFromCompletedEpisodes = (
    completedEpisodes: BleedingEpisode[],
  ) =>
    completedEpisodes.length >= MIN_PERSONALIZED_BLEEDING_EPISODES
      ? weightedLength(completedEpisodes)
      : DEFAULT_BLEEDING_LENGTH

  const latestEpisode = episodes.at(-1)!
  const previousEpisodes = episodes.slice(0, -1)
  const expectedLengthFromHistory = estimateFromCompletedEpisodes(previousEpisodes)
  const elapsedDays = differenceInCalendarDays(today, latestEpisode.start)
  const latestEpisodeIsOpen =
    elapsedDays >= 0 &&
    elapsedDays < Math.max(expectedLengthFromHistory, latestEpisode.length)
  const completedEpisodes = latestEpisodeIsOpen
    ? previousEpisodes
    : episodes
  const estimatedLength = estimateFromCompletedEpisodes(completedEpisodes)

  return {
    bleedLength: Math.min(MAX_BLEEDING_LENGTH, Math.max(1, estimatedLength)),
    episodesUsed: completedEpisodes.length,
  }
}

export function decodeTrackerHash(hash: string): TrackerData {
  const parameters = new URLSearchParams(hash.replace(/^#/, ""))
  const encoded = parameters.get("cycle")
  const payload = encoded ? base64UrlToBytes(encoded) : null
  const intent = payload ? intentFromCode(payload[1]) : null
  if (!payload || payload.length < 5 || payload[0] !== TRACKER_FORMAT_VERSION || !intent) {
    return normalizeTrackerData(DEFAULT_TRACKER_DATA)
  }

  // Version, goal, cycle length, period length, ovulation day, then compressed dates.
  // Zero means automatic for each override.
  const preferences = {
    intent,
    cycleLengthOverride: payload[2],
    bleedLengthOverride: payload[3],
    ovulationDayOverride: payload[4],
  }
  const bytes = payload.slice(5)
  if (!bytes.length || ![DATE_DELTA_FORMAT_VERSION, DATE_RUN_FORMAT_VERSION].includes(bytes[0])) {
    return normalizeTrackerData({ ...preferences, dates: [] })
  }

  const encodedDayValues = decodeUnsignedVarints(bytes, 1)
  if (!encodedDayValues || encodedDayValues.length === 0) {
    return normalizeTrackerData({ ...preferences, dates: [] })
  }

  const firstEncodedDayOffset = encodedDayValues[0]
  let dayOffset =
    firstEncodedDayOffset % 2 === 0
      ? firstEncodedDayOffset / 2
      : -(firstEncodedDayOffset + 1) / 2
  const dates: string[] = []

  if (bytes[0] === DATE_DELTA_FORMAT_VERSION) {
    dates.push(dayOffsetToDateKey(dayOffset))
    for (const gap of encodedDayValues.slice(1)) {
      if (gap < 1) {
        return normalizeTrackerData({ ...preferences, dates: [] })
      }
      dayOffset += gap
      dates.push(dayOffsetToDateKey(dayOffset))
    }
  } else {
    if (encodedDayValues.length % 2 !== 0) {
      return normalizeTrackerData({ ...preferences, dates: [] })
    }

    let valueIndex = 1
    while (valueIndex < encodedDayValues.length) {
      const runLength = encodedDayValues[valueIndex]
      valueIndex += 1
      if (
        runLength < 1 ||
        dates.length + runLength > MAX_RUN_DECODED_DATES
      ) {
        return normalizeTrackerData({ ...preferences, dates: [] })
      }

      for (let runIndex = 0; runIndex < runLength; runIndex += 1) {
        dates.push(dayOffsetToDateKey(dayOffset + runIndex))
      }
      dayOffset += runLength - 1

      if (valueIndex < encodedDayValues.length) {
        const gap = encodedDayValues[valueIndex]
        valueIndex += 1
        if (gap < 2 || valueIndex >= encodedDayValues.length) {
          return normalizeTrackerData({ ...preferences, dates: [] })
        }
        dayOffset += gap
      }
    }
  }

  if (dates.some((date) => !isDateKey(date))) {
    return normalizeTrackerData({ ...preferences, dates: [] })
  }

  return normalizeTrackerData({ ...preferences, dates })
}

export function encodeTrackerHash(data: TrackerData) {
  const normalized = normalizeTrackerData(data)
  if (normalized.dates.length === 0 && normalized.intent === "neutral" && !normalized.cycleLengthOverride && !normalized.bleedLengthOverride && !normalized.ovulationDayOverride) return ""

  const trackerBytes = [
    TRACKER_FORMAT_VERSION,
    INTENT_CODES[normalized.intent],
    normalized.cycleLengthOverride ?? 0,
    normalized.bleedLengthOverride ?? 0,
    normalized.ovulationDayOverride ?? 0,
  ]
  if (normalized.dates.length > 0) {
    const dayOffsets = normalized.dates.map(dateKeyToDayOffset)
    const firstDayOffset = dayOffsets[0]
    const firstEncodedDayOffset =
      firstDayOffset >= 0 ? firstDayOffset * 2 : -firstDayOffset * 2 - 1
    const deltaBytes = [DATE_DELTA_FORMAT_VERSION]
    appendUnsignedVarint(
      deltaBytes,
      firstEncodedDayOffset,
    )
    dayOffsets.slice(1).forEach((dayOffset, index) => {
      appendUnsignedVarint(deltaBytes, dayOffset - dayOffsets[index])
    })

    const runs = dayOffsets.reduce<Array<{ length: number; start: number }>>(
      (dateRuns, dayOffset) => {
        const previousRun = dateRuns.at(-1)
        if (
          previousRun &&
          dayOffset === previousRun.start + previousRun.length
        ) {
          previousRun.length += 1
        } else {
          dateRuns.push({ length: 1, start: dayOffset })
        }
        return dateRuns
      },
      [],
    )
    const runBytes = [DATE_RUN_FORMAT_VERSION]
    appendUnsignedVarint(runBytes, firstEncodedDayOffset)
    appendUnsignedVarint(runBytes, runs[0].length)
    runs.slice(1).forEach((run, index) => {
      const previousRun = runs[index]
      const previousRunEnd = previousRun.start + previousRun.length - 1
      appendUnsignedVarint(runBytes, run.start - previousRunEnd)
      appendUnsignedVarint(runBytes, run.length)
    })

    const bytes =
      normalized.dates.length <= MAX_RUN_DECODED_DATES &&
      runBytes.length < deltaBytes.length
        ? runBytes
        : deltaBytes
    for (const byte of bytes) trackerBytes.push(byte)
  }
  return `cycle=${bytesToBase64Url(trackerBytes)}`
}

export function estimateCycleLength(dateKeys: string[], referenceDate = new Date()) {
  const starts = groupBleedingEpisodes(dateKeys.filter((key) => !isAfter(keyToDate(key), startOfDay(referenceDate))))
    .map((episode) => episode.start)
  const intervals = starts
    .slice(1)
    .map((date, index) => differenceInCalendarDays(date, starts[index]))
    .filter((days) => days >= 18 && days <= 45)

  if (intervals.length === 0) {
    return { cycleLength: 28, intervalsUsed: 0 }
  }

  return {
    // Apply the same recent-first weighting to start-to-start cycle intervals.
    cycleLength: Math.round(
      intervals
        .slice(1)
        .reduce(
          (estimate, interval) => estimate * 0.4 + interval * 0.6,
          intervals[0],
        ),
    ),
    intervalsUsed: intervals.length,
  }
}

type CycleSegmentKind =
  | "menstrual"
  | "follicular-low"
  | "follicular-high"
  | "ovulatory"
  | "luteal"

type CycleSegment = {
  endDay: number
  fertility: "highest" | "possible" | "lower"
  kind: CycleSegmentKind
  phase: CyclePhase
  startDay: number
}

type CycleTimeline = {
  cycleLength: number
  ovulationDay: number
  segments: CycleSegment[]
}

// Li, Wilcox & Dunson (2015), Table 3, "All women": clinical pregnancy
// probability for one act of unprotected intercourse by menstrual cycle day.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC4374046/#T3
// Unlike a curve conditional on measured ovulation, these benchmarks include
// variation in ovulation timing. Re-aligning them to our estimated ovulation
// is an app approximation, not a validated personal
// risk model. Days before the table starts retain its first-day benchmark.
export function getFertilityPercent(daysFromOvulation: number): number {
  const percentages = [
    0.1, 0.1, 0.2, 0.5, 0.9, 1.1, 2.1, 3.7, 4.9, 6.4,
    8.1, 9.4, 9.7, 9.3, 8.8, 7.6, 6.2, 5.7, 4.3, 3.6,
    3.4, 2.8, 2.1, 1.6, 1.4, 1.2, 0.8, 0.9, 0.6, 0.6,
    0.5, 0.7, 0.5, 0.4, 0.5, 0.6, 0.6, 1.0, 1.0, 1.1,
  ]
  const dayIndex = Math.max(0, Math.min(percentages.length - 1, daysFromOvulation + 14))
  return percentages[dayIndex]
}

export function estimateOvulationDay(cycleLength: number, override?: number): number {
  // Soumpasis et al. (2020), fitted to completed cycles of 23–35 days:
  // https://academic.oup.com/hropen/article/2020/2/hoaa011/5820371
  // Round to a one-based cycle day. Outside the studied range, retain the
  // rough calendar fallback rather than extrapolating the regression.
  const day = Number.isInteger(override) && override! >= 1 && override! <= 45
    ? override!
    : cycleLength >= 23 && cycleLength <= 35
      ? Math.round(0.7344 * cycleLength - 5.2835)
      : cycleLength - 14
  return Math.max(1, Math.min(cycleLength, day))
}

function buildCycleTimeline(
  modeledCycleLength: number,
  cycleBleedLength: number,
  ovulationDayOverride?: number,
): CycleTimeline {
  // Period duration and start-to-start cycle duration are independent.
  const ovulationDay = estimateOvulationDay(modeledCycleLength, ovulationDayOverride)
  const segments: CycleSegment[] = Array.from({ length: modeledCycleLength }, (_, index) => {
    const day = index + 1
    const offset = day - ovulationDay
    const fertility = offset >= -2 && offset <= 0 ? "highest"
      : offset >= -5 && offset < -2 ? "possible" : "lower"
    const phase = day <= cycleBleedLength ? "menstrual"
      : offset >= -2 && offset <= 0 ? "ovulatory"
        : offset < 0 ? "follicular" : "luteal"
    return {
      startDay: day,
      endDay: day,
      fertility,
      phase,
      kind: phase === "follicular"
        ? fertility === "possible" ? "follicular-high" : "follicular-low"
        : phase,
    }
  })
  return { cycleLength: modeledCycleLength, ovulationDay, segments }
}

function effectiveBleedLengthForEpisode(
  episodeIndex: number,
  observedEpisodes: BleedingEpisode[],
  modeledBleedLength: number,
  referenceDate: Date,
) {
  const episode = observedEpisodes[episodeIndex]
  if (!episode || episode.loggedDayCount < 2) return modeledBleedLength

  const today = startOfDay(referenceDate)
  const hasConfirmedLaterCycle = observedEpisodes[episodeIndex + 1] !== undefined
  const hasBeenQuietForSeveralDays =
    differenceInCalendarDays(today, episode.end) >
    OBSERVED_EPISODE_END_GRACE_DAYS

  return hasConfirmedLaterCycle || hasBeenQuietForSeveralDays
    ? episode.length
    : Math.max(modeledBleedLength, episode.length)
}

export type CycleHistoryEntry = {
  start: Date
  end: Date
  cycleLength: number
  measured: boolean
  loggedDayCount: number
  segments: { kind: CycleSegmentKind; phase: CyclePhase; length: number }[]
}

export function getCycleHistory(data: TrackerData, referenceDate = new Date()): CycleHistoryEntry[] {
  const today = startOfDay(referenceDate)
  const episodes = groupBleedingEpisodes(data.dates.filter((key) => !isAfter(keyToDate(key), today)))
  const bleedLength = data.bleedLengthOverride ?? estimateBleedingLength(data.dates, today).bleedLength
  const entries = episodes.slice(0, -1).map((episode, index) => ({
    start: episode.start,
    end: addDays(episodes[index + 1].start, -1),
    cycleLength: differenceInCalendarDays(episodes[index + 1].start, episode.start),
    measured: true,
    loggedDayCount: episode.loggedDayCount,
    // Completed logged bleeding spans remain historical facts when settings change.
    bleedLength: effectiveBleedLengthForEpisode(index, episodes, bleedLength, today),
  }))
  if (entries.length === 0) {
    const episode = episodes[0] ?? groupBleedingEpisodes(data.dates)[0]
    const start = episode?.start ?? today
    const cycleLength = data.cycleLengthOverride ?? estimateCycleLength(data.dates, today).cycleLength
    entries.push({
      start, end: addDays(start, cycleLength - 1), cycleLength, measured: false,
      loggedDayCount: episode?.loggedDayCount ?? 0, bleedLength,
    })
  }
  return entries.map(({ bleedLength: periodLength, ...entry }) => {
    const segments: CycleHistoryEntry["segments"] = []
    // A long gap is an observed interval, not evidence of one continuous cycle.
    if (entry.cycleLength <= 45) {
      for (const segment of buildCycleTimeline(entry.cycleLength, periodLength, data.ovulationDayOverride).segments) {
        const previous = segments.at(-1)
        if (previous?.kind === segment.kind) previous.length += 1
        else segments.push({ kind: segment.kind, phase: segment.phase, length: 1 })
      }
    }
    return { ...entry, segments }
  })
}

function resolveCyclePosition(
  date: Date,
  anchor: Date | undefined,
  modeledCycleLength: number,
  modeledBleedLength: number,
  observedEpisodes: BleedingEpisode[],
  referenceDate: Date,
  overrideBleeding: boolean,
  ovulationDayOverride?: number,
) {
  const calendarDate = startOfDay(date)
  const baselineTimeline = buildCycleTimeline(
    modeledCycleLength,
    modeledBleedLength,
    ovulationDayOverride,
  )
  let episodeIndex = -1
  observedEpisodes.forEach((episode, index) => {
    if (!isAfter(episode.start, calendarDate)) episodeIndex = index
  })

  if (episodeIndex >= 0) {
    const episode = observedEpisodes[episodeIndex]
    const nextEpisode = observedEpisodes[episodeIndex + 1]
    const effectiveBleedLength = overrideBleeding ? modeledBleedLength : effectiveBleedLengthForEpisode(
      episodeIndex,
      observedEpisodes,
      modeledBleedLength,
      referenceDate,
    )
    const difference = differenceInCalendarDays(calendarDate, episode.start)

    if (nextEpisode) {
      const observedCycleLength = differenceInCalendarDays(nextEpisode.start, episode.start)
      // A distant entered period should anchor the last projected cycle before it,
      // without turning the entire gap into one unusually long cycle.
      const projectedCycles = observedCycleLength <= 45 ? 0
        : Math.max(0, Math.floor(observedCycleLength / modeledCycleLength) - 1)
      const finalCycleStart = addDays(episode.start, projectedCycles * modeledCycleLength)
      if (!isBefore(calendarDate, finalCycleStart)) {
        return {
          cycleDay: differenceInCalendarDays(calendarDate, finalCycleStart) + 1,
          cycleStart: finalCycleStart,
          timeline: buildCycleTimeline(
            differenceInCalendarDays(nextEpisode.start, finalCycleStart),
            projectedCycles === 0 ? effectiveBleedLength : modeledBleedLength,
            ovulationDayOverride,
          ),
        }
      }
    }

    const observedTimeline = buildCycleTimeline(
      modeledCycleLength,
      effectiveBleedLength,
      ovulationDayOverride,
    )
    if (difference < observedTimeline.cycleLength) {
      return {
        cycleDay: difference + 1,
        cycleStart: episode.start,
        timeline: observedTimeline,
      }
    }

    const projectedDifference = difference - observedTimeline.cycleLength
    const projectedCycles = Math.floor(
      projectedDifference / baselineTimeline.cycleLength,
    )
    return {
      cycleDay:
        (projectedDifference % baselineTimeline.cycleLength) + 1,
      cycleStart: addDays(
        episode.start,
        observedTimeline.cycleLength +
          projectedCycles * baselineTimeline.cycleLength,
      ),
      timeline: baselineTimeline,
    }
  }

  const projectionAnchor = observedEpisodes[0]?.start ?? anchor
  if (!projectionAnchor) return null

  const difference = differenceInCalendarDays(calendarDate, projectionAnchor)
  const cycleDay =
    ((difference % baselineTimeline.cycleLength) +
      baselineTimeline.cycleLength) %
      baselineTimeline.cycleLength +
    1

  return {
    cycleDay,
    cycleStart: addDays(calendarDate, -(cycleDay - 1)),
    timeline: baselineTimeline,
  }
}

export function getCycleEstimate(
  data: TrackerData,
  referenceDate = new Date(),
): CycleEstimate | null {
  const today = startOfDay(referenceDate)
  const episodes = groupBleedingEpisodes(data.dates)
  const latestLoggedStart = episodes.filter((episode) => !isAfter(episode.start, today)).at(-1)?.start ?? episodes[0]?.start
  if (!latestLoggedStart) return null

  const normalized = normalizeTrackerData(data)
  const rhythm = estimateCycleLength(data.dates, today)
  const baselineCycleLength = normalized.cycleLengthOverride ?? rhythm.cycleLength
  const intervalsUsed = rhythm.intervalsUsed
  const bleedLength = normalized.bleedLengthOverride ?? estimateBleedingLength(data.dates, today).bleedLength
  const position = resolveCyclePosition(
    today,
    latestLoggedStart,
    baselineCycleLength,
    bleedLength,
    episodes,
    today,
    normalized.bleedLengthOverride !== undefined,
    normalized.ovulationDayOverride,
  )
  if (!position) return null

  const { cycleDay, cycleStart, timeline } = position
  const currentSegment =
    timeline.segments.find(
      (segment) =>
        cycleDay >= segment.startDay && cycleDay <= segment.endDay,
    ) ?? timeline.segments.at(-1)!
  const ovulation = addDays(cycleStart, timeline.ovulationDay - 1)
  const fertileStart = addDays(cycleStart, Math.max(0, timeline.ovulationDay - 6))
  const fertileEnd = ovulation
  const fertility = currentSegment.fertility

  return {
    baselineCycleLength,
    baselineOvulationDay: estimateOvulationDay(baselineCycleLength, normalized.ovulationDayOverride),
    bleedLength,
    bleedingEnd: addDays(cycleStart, timeline.segments.filter((segment) => segment.phase === "menstrual").length - 1),
    cycleDay,
    cycleLength: timeline.cycleLength,
    cycleStart,
    fertileEnd,
    fertileStart,
    fertility,
    fertilityPercent: getFertilityPercent(differenceInCalendarDays(today, ovulation)),
    intervalsUsed,
    isProjectedCycle: !episodes.some((episode) => dateToKey(episode.start) === dateToKey(cycleStart)),
    latestLoggedStart,
    nextPeriod: addDays(cycleStart, timeline.cycleLength),
    ovulation,
    phase: currentSegment.phase,
  }
}

export function getDayMarkers(
  date: Date,
  anchor: Date | undefined,
  cycleLength: number,
  bleedLength: number,
  observedEpisodes: BleedingEpisode[] = [],
  referenceDate = new Date(),
  overrideBleeding = false,
  ovulationDayOverride?: number,
) {
  const calendarDate = startOfDay(date)
  const position = resolveCyclePosition(
    calendarDate,
    anchor,
    cycleLength,
    bleedLength,
    observedEpisodes,
    referenceDate,
    overrideBleeding,
    ovulationDayOverride,
  )
  if (!position) {
    return {
      cycleDay: null,
      cycleLength: null,
      fertility: null,
      fertilityPercent: null,
      fertile: false,
      ovulation: false,
      period: false,
      phase: null,
    }
  }

  const { cycleDay, timeline } = position
  const segment =
    timeline.segments.find(
      (candidate) =>
        cycleDay >= candidate.startDay && cycleDay <= candidate.endDay,
    ) ?? timeline.segments.at(-1)!

  return {
    cycleDay,
    cycleLength: timeline.cycleLength,
    fertility: segment.fertility,
    fertilityPercent: getFertilityPercent(cycleDay - timeline.ovulationDay),
    fertile: segment.fertility !== "lower",
    ovulation: cycleDay === timeline.ovulationDay,
    period: segment.kind === "menstrual",
    phase: segment.phase,
  }
}
