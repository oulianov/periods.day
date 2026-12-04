import { addDays, format, isAfter, isBefore, startOfDay } from "date-fns"

import { getCycleEstimate, type CycleEstimate, type CycleIntent, type TrackerData } from "./cycle.ts"

export type ReminderWindow = {
  end: Date
  kind: CycleIntent
  start: Date
}

export function getNextReminderWindow(
  estimate: CycleEstimate,
  intent: CycleIntent,
  referenceDate = new Date(),
  windowOffset = 0,
  data?: TrackerData,
): ReminderWindow {
  if (windowOffset > 0) {
    let window = getNextReminderWindow(estimate, intent, referenceDate)
    for (let index = 0; index < Math.min(36, Math.floor(windowOffset)); index += 1) {
      const afterWindow = addDays(window.end, 1)
      const nextEstimate = data ? getCycleEstimate({
        ...data,
        // Keep today's estimated rhythm: planned dates must not become observed
        // history just because we browse a reminder farther into the future.
        cycleLengthOverride: estimate.baselineCycleLength,
        bleedLengthOverride: estimate.bleedLength,
      }, afterWindow) : null
      window = nextEstimate
        ? getNextReminderWindow(nextEstimate, intent, afterWindow)
        : { kind: intent, start: addDays(window.start, estimate.baselineCycleLength), end: addDays(window.end, estimate.baselineCycleLength) }
    }
    return window
  }
  const today = startOfDay(referenceDate)

  if (intent === "neutral") {
    const start = !isBefore(estimate.bleedingEnd, today) ? estimate.cycleStart : estimate.nextPeriod
    return { kind: intent, start, end: start === estimate.cycleStart ? estimate.bleedingEnd : addDays(start, estimate.bleedLength - 1) }
  }

  if (intent === "conceive") {
    let start = isBefore(addDays(estimate.ovulation, -2), estimate.cycleStart)
      ? estimate.cycleStart : addDays(estimate.ovulation, -2)
    let end = estimate.ovulation
    if (isBefore(end, today)) {
      end = addDays(estimate.nextPeriod, estimate.baselineOvulationDay - 1)
      start = addDays(estimate.nextPeriod, Math.max(0, estimate.baselineOvulationDay - 3))
    }

    return { kind: intent, start, end }
  }

  const nextLowFertilityStart = addDays(estimate.fertileEnd, 1)
  const nextLowFertilityEnd = addDays(
    estimate.nextPeriod,
    Math.max(-1, estimate.baselineOvulationDay - 7),
  )

  if (isBefore(today, estimate.fertileStart)) {
    return {
      kind: intent,
      start: today,
      end: addDays(estimate.fertileStart, -1),
    }
  }

  if (isAfter(today, estimate.fertileEnd)) {
    return {
      kind: intent,
      start: today,
      end: nextLowFertilityEnd,
    }
  }

  return {
    kind: intent,
    start: nextLowFertilityStart,
    end: nextLowFertilityEnd,
  }
}

function escapeCalendarText(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\n", "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;")
}

function foldCalendarLine(line: string) {
  const encoder = new TextEncoder()
  const segments: string[] = []
  let segment = ""
  let byteLimit = 75

  for (const character of line) {
    if (encoder.encode(segment + character).length > byteLimit) {
      segments.push(segment)
      segment = character
      byteLimit = 74
    } else {
      segment += character
    }
  }
  segments.push(segment)

  return segments.join("\r\n ")
}

export function buildCalendarReminder({
  description,
  end,
  identifier,
  link,
  linkLabel,
  start,
  title,
}: {
  description: string
  end: Date
  identifier: CycleIntent
  link: string
  linkLabel: string
  start: Date
  title: string
}) {
  const startKey = format(start, "yyyyMMdd")
  const endKey = format(addDays(end, 1), "yyyyMMdd")
  const timestamp = new Date().toISOString().replaceAll(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//periods.day//Cycle reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:periods-day-${identifier}-${startKey}@periods.day`,
    `DTSTAMP:${timestamp}`,
    `DTSTART;VALUE=DATE:${startKey}`,
    `DTEND;VALUE=DATE:${endKey}`,
    `SUMMARY:${escapeCalendarText(title)}`,
    `DESCRIPTION:${escapeCalendarText(`${description}\n\n${linkLabel}: ${link}`)}`,
    `URL:${link}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-P1D",
    `DESCRIPTION:${escapeCalendarText(title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(foldCalendarLine).join("\r\n")
}
