import type { Copy } from "./i18n.ts"

export const PAGE_IDS = [
  "tracker",
  "body-planner",
  "pregnancy-risk",
  "partner-pregnancy",
  "safer-sex",
  "holiday",
  "partner-cycle",
  "period-calculator",
] as const

export type PageId = (typeof PAGE_IDS)[number]
export type VariantId = Exclude<PageId, "tracker">

export type CalculatorInterfaceCopy = {
  banner: Pick<Copy["banner"], "prompt">
  header: Pick<Copy["header"], "share">
  calendar: Pick<Copy["calendar"],
    "logged" | "loggedMeaning" | "periodLegend" | "predictedPeriod" |
    "bleedingLogged" | "cycleLength" | "bleedLength" | "addHistory" | "notEnoughData">
  reminder: Pick<Copy["reminder"],
    "action" | "chooserTitle" | "optionsLabel" | "linkLabel" | "neutral">
  privacy: Copy["privacy"]
  maker: Copy["maker"]
  navigation: { title: string; labels: Record<PageId, string> }
}

export type PageVariantContent = {
  slug: string
  label: string
  meta: { title: string; description: string }
  hero: { title: string; body: string }
  calendar: { title: string; instruction: string }
  tracker: { emptyTitle: string; emptyBody: string }
  context: string
  howTo: { title: string; steps: Array<{ title: string; body: string }> }
  faq: {
    title: string
    body: string
    items: Array<{ question: string; answer: string; sourceLabel?: string }>
  }
}

export type PageLocaleContent = {
  navigation: { title: string; home: string }
  estimates: {
    highest: string
    possible: string
    lower: string
    highestBody: string
    possibleBody: string
    lowerBody: string
    fertileWindow: string
    ovulation: string
    phaseDescriptions: {
      menstrual: string
      follicular: string
      ovulatory: string
      luteal: string
    }
  }
  pages: Record<VariantId, PageVariantContent> & {
    "period-calculator": PageVariantContent & { ui: CalculatorInterfaceCopy }
  }
}
