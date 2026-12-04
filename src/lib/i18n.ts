import { ar, de, enGB, enUS, fr, hi, id, it, ja, ko, nl, pl, pt, ru, ta, uk, zhCN, type Locale } from "date-fns/locale"

import type { CycleIntent, CyclePhase } from "@/lib/cycle"
import type { Formatters, Labels } from "react-day-picker"
import localeDefinitions from "./locales.json" with { type: "json" }
import enCopy from "./locales/en.json" with { type: "json" }
import frCopy from "./locales/fr.json" with { type: "json" }
import deCopy from "./locales/de.json" with { type: "json" }
import ruCopy from "./locales/ru.json" with { type: "json" }
import koCopy from "./locales/ko.json" with { type: "json" }
import plCopy from "./locales/pl.json" with { type: "json" }
import zhCopy from "./locales/zh.json" with { type: "json" }
import jaCopy from "./locales/ja.json" with { type: "json" }
import itCopy from "./locales/it.json" with { type: "json" }
import nlCopy from "./locales/nl.json" with { type: "json" }
import ukCopy from "./locales/uk.json" with { type: "json" }
import swCopy from "./locales/sw.json" with { type: "json" }
import arCopy from "./locales/ar.json" with { type: "json" }
import hiCopy from "./locales/hi.json" with { type: "json" }
import taCopy from "./locales/ta.json" with { type: "json" }
import ptCopy from "./locales/pt.json" with { type: "json" }
import idCopy from "./locales/id.json" with { type: "json" }

export type LocaleCode = keyof typeof localeDefinitions
export const SUPPORTED_LOCALES = Object.keys(localeDefinitions) as LocaleCode[]

type SeoLocaleContent = {
  meta: {
    title: string
    description: string
  }
  faq: {
    title: string
    body: string
    items: Array<{
      question: string
      answer: string
      sourceLabel?: string
      sourceUrl?: string
    }>
  }
}

export type GoalCopy = {
  label: string
  conceive: string
  avoid: string
  neutral: string
  conceiveMode: {
    highest: string
    possible: string
    lower: string
    body: string
    fertileWindow: string
    fertileLegend: string
  }
  avoidMode: {
    highest: string
    possible: string
    lower: string
    body: string
    fertileWindow: string
    fertileLegend: string
  }
}

export type Copy = {
  planner: {
    ovulationDay: string
    cycleDay: string
    edit: string
    save: string
    cancel: string
    automatic: string
    editHint: string
    fertility: string
    fertilityTooltip: string
    fertilityQuestion: string
    fertilityExplanation: string
    previousWindow: string
    nextWindow: string
    thisWindow: string
    laterWindow: string
  }
  meta: SeoLocaleContent["meta"]
  banner: {
    prompt: string
    continue: string
    dismiss: string
    select: string
  }
  header: {
    descriptor: string
    language: string
    share: string
    shareMessage: string
    shareWebsite: string
    shareWarning: string
    mobileShare: string
    copied: string
  }
  hero: {
    title: string
    body: string
    noAccount: string
    noStorage: string
    oneLink: string
    openSource: string
  }
  goal: GoalCopy
  tracker: {
    emptyTitle: string
    emptyBody: string
    dayOf: string
    projected: string
    highest: string
    possible: string
    lower: string
    highestBody: string
    possibleBody: string
    lowerBody: string
    phaseLabel: string
    currentPhase: string
    endOfBleeding: string
    nextBleeding: string
    nextPeriod: string
    fertileWindow: string
  }
  reminder: {
    action: string
    chooserTitle: string
    dismiss: string
    downloadFile: string
    googleCalendar: string
    linkLabel: string
    options: Record<CycleIntent, string>
    optionsLabel: string
    conceive: {
      title: string
      description: string
    }
    avoid: {
      title: string
      description: string
    }
    neutral: {
      title: string
      description: string
    }
  }
  calendar: {
    history: {
      title: string
      measured: string
      estimated: string
      phaseEstimates: string
      gap: string
    }
    title: string
    instruction: string
    logged: string
    loggedMeaning: string
    periodLegend: string
    predictedPeriod: string
    fertile: string
    ovulation: string
    menstruationWindow: string
    lowFertilityWindow: string
    highFertilityWindow: string
    highestFertilityWindow: string
    bleedingLogged: string
    recentCycleEstimate: string
    cycleLength: string
    logs: string
    today: string
    previousMonth: string
    nextMonth: string
    monthLabel: string
    yearLabel: string
    baseline: string
    average: string
    addHistory: string
    bleedLength: string
    days: string
    dayForms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
    estimatedFromData: string
    notEnoughData: string
    clear: string
  }
  phases: Record<CyclePhase, { label: string; description: string }>
  howTo: {
    title: string
    steps: Array<{
      title: string
      body: string
    }>
  }
  privacy: {
    title: string
    body: string
  }
  maker: {
    title: string
    body: string
  }
  faq: SeoLocaleContent["faq"]
  medical: {
    link: string
  }
}

const DATE_LOCALES: Record<LocaleCode, Locale> = {
  en: enUS, fr, de, ru, ko, pl, zh: zhCN, ja, it, nl, uk,
  // date-fns has no Swahili locale. Intl supplies all visible calendar text;
  // enGB is used only for Gregorian arithmetic and Monday-first week rules.
  sw: enGB, ar, hi, ta, pt, id,
}

export const LOCALE_CONFIG = Object.fromEntries(
  SUPPORTED_LOCALES.map((code) => [
    code,
    { ...localeDefinitions[code], dateLocale: DATE_LOCALES[code] },
  ]),
) as Record<LocaleCode, {
  dateLocale: Locale
  htmlLang: string
  openGraphLocale: string
  direction: "ltr" | "rtl"
  label: string
  shortLabel: string
}>

export const COPY: Record<LocaleCode, Copy> = {
  en: enCopy,
  fr: frCopy,
  de: deCopy,
  ru: ruCopy,
  ko: koCopy,
  pl: plCopy,
  zh: zhCopy,
  ja: jaCopy,
  it: itCopy,
  nl: nlCopy,
  uk: ukCopy,
  sw: swCopy,
  ar: arCopy,
  hi: hiCopy,
  ta: taCopy,
  pt: ptCopy,
  id: idCopy,
}

const dayFormatters = new Map<
  LocaleCode,
  { numbers: Intl.NumberFormat; plurals: Intl.PluralRules }
>()

export function formatDays(locale: LocaleCode, count: number) {
  let formatters = dayFormatters.get(locale)
  if (!formatters) {
    formatters = {
      numbers: new Intl.NumberFormat(LOCALE_CONFIG[locale].htmlLang),
      plurals: new Intl.PluralRules(LOCALE_CONFIG[locale].htmlLang),
    }
    dayFormatters.set(locale, formatters)
  }
  const forms = COPY[locale].calendar.dayForms
  const template = forms[formatters.plurals.select(count)] ?? forms.other
  return interpolate(template, { count: formatters.numbers.format(count) })
}

export function createCalendarLocalization(
  locale: LocaleCode,
  copy: Copy["calendar"] = COPY[locale].calendar,
) {
  const { htmlLang } = LOCALE_CONFIG[locale]
  const month = new Intl.DateTimeFormat(htmlLang, {
    calendar: "gregory", month: "long", year: "numeric",
  })
  const monthName = new Intl.DateTimeFormat(htmlLang, {
    calendar: "gregory", month: "long",
  })
  const weekday = new Intl.DateTimeFormat(htmlLang, { weekday: "short" })
  const fullWeekday = new Intl.DateTimeFormat(htmlLang, { weekday: "long" })
  const fullDate = new Intl.DateTimeFormat(htmlLang, {
    calendar: "gregory", dateStyle: "full",
  })
  const numbers = new Intl.NumberFormat(htmlLang, { useGrouping: false })
  const formatters: Partial<Formatters> = {
    formatCaption: (date) => month.format(date),
    formatMonthDropdown: (date) => monthName.format(date),
    formatYearDropdown: (date) => numbers.format(date.getFullYear()),
    formatWeekdayName: (date) => weekday.format(date),
    formatDay: (date) => numbers.format(date.getDate()),
  }
  const labels: Partial<Labels> = {
    labelNav: () => copy.title,
    labelGrid: (date) => month.format(date),
    labelPrevious: () => copy.previousMonth,
    labelNext: () => copy.nextMonth,
    labelMonthDropdown: () => copy.monthLabel,
    labelYearDropdown: () => copy.yearLabel,
    labelWeekday: (date) => fullWeekday.format(date),
    labelDayButton: (date, modifiers) => [
      modifiers.today ? copy.today : null,
      fullDate.format(date),
      modifiers.selected ? copy.logged : null,
    ].filter(Boolean).join(" — "),
  }
  return { formatters, labels, formatNumber: numbers.format }
}

export function localeFromPath(pathname: string): LocaleCode {
  const segment = pathname.split("/").filter(Boolean)[0]
  return SUPPORTED_LOCALES.includes(segment as LocaleCode)
    ? (segment as LocaleCode)
    : "en"
}

export function preferredLocale(languages: readonly string[]): LocaleCode | null {
  for (const language of languages) {
    const primary = language.toLowerCase().split("-")[0]
    if (SUPPORTED_LOCALES.includes(primary as LocaleCode)) {
      return primary as LocaleCode
    }
  }

  return null
}

export function interpolate(template: string, values: Record<string, string | number>) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    template,
  )
}
