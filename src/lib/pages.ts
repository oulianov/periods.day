import { COPY, LOCALE_CONFIG, SUPPORTED_LOCALES, type LocaleCode } from "./i18n.ts"
import { PAGE_IDS, type PageId, type PageLocaleContent } from "./page-types.ts"
import en from "./page-locales/en.json" with { type: "json" }
import fr from "./page-locales/fr.json" with { type: "json" }
import de from "./page-locales/de.json" with { type: "json" }
import ru from "./page-locales/ru.json" with { type: "json" }
import ko from "./page-locales/ko.json" with { type: "json" }
import pl from "./page-locales/pl.json" with { type: "json" }
import zh from "./page-locales/zh.json" with { type: "json" }
import ja from "./page-locales/ja.json" with { type: "json" }
import it from "./page-locales/it.json" with { type: "json" }
import nl from "./page-locales/nl.json" with { type: "json" }
import uk from "./page-locales/uk.json" with { type: "json" }
import sw from "./page-locales/sw.json" with { type: "json" }
import ar from "./page-locales/ar.json" with { type: "json" }
import hi from "./page-locales/hi.json" with { type: "json" }
import ta from "./page-locales/ta.json" with { type: "json" }
import pt from "./page-locales/pt.json" with { type: "json" }
import id from "./page-locales/id.json" with { type: "json" }

export const SITE_URL = "https://periods.day"

export const PAGE_CONTENT: Record<LocaleCode, PageLocaleContent> = {
  en, fr, de, ru, ko, pl, zh, ja, it, nl, uk, sw, ar, hi, ta, pt, id,
}

export const PAGE_CONFIG = {
  "body-planner": { source: "https://www.nhs.uk/symptoms/irregular-periods/" },
  tracker: { source: "https://www.acog.org/womens-health/faqs/fertility-awareness-based-methods-of-family-planning" },
  "pregnancy-risk": { source: "https://www.nhs.uk/contraception/emergency-contraception/" },
  "partner-pregnancy": { source: "https://www.nhs.uk/contraception/emergency-contraception/" },
  "safer-sex": { source: "https://www.nhs.uk/contraception/methods-of-contraception/natural-family-planning/" },
  holiday: { source: "https://www.nhs.uk/symptoms/irregular-periods/" },
  "partner-cycle": { source: "https://www.nhs.uk/conditions/pre-menstrual-syndrome/" },
  "period-calculator": { source: "https://www.nhs.uk/symptoms/irregular-periods/" },
} satisfies Record<PageId, { source: string }>

export function getPagePath(locale: LocaleCode, page: PageId): string {
  // The English tracker lives at the root. /en still serves it for old links,
  // with a canonical pointing here.
  if (locale === "en" && page === "tracker") return "/"
  return page === "tracker"
    ? `/${locale}`
    : `/${locale}/${PAGE_CONTENT[locale].pages[page].slug}`
}

export function resolvePageRoute(pathname: string): { locale: LocaleCode; page: PageId } | null {
  if (pathname === "/") return { locale: "en", page: "tracker" }
  const segments = pathname.replace(/\/$/, "").split("/")
  if (segments[0] !== "" || segments.length < 2 || segments.length > 3) return null
  const locale = segments[1] as LocaleCode
  if (!SUPPORTED_LOCALES.includes(locale)) return null
  if (segments.length === 2) return { locale, page: "tracker" }

  let slug: string
  try {
    slug = decodeURIComponent(segments[2])
  } catch {
    return null
  }
  const page = PAGE_IDS.find(
    (id) => id !== "tracker" && PAGE_CONTENT[locale].pages[id].slug === slug,
  )
  return page ? { locale, page } : null
}

export function getPageCopy(locale: LocaleCode, page: PageId): (typeof COPY)[LocaleCode] {
  const base = COPY[locale]
  const fertilityFaq = {
    question: base.planner.fertilityQuestion,
    answer: base.planner.fertilityExplanation,
    sourceLabel: "Li, Wilcox & Dunson (2015)",
    sourceUrl: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4374046/#T3",
  }
  if (page === "tracker") return { ...base, faq: { ...base.faq, items: [...base.faq.items, fertilityFaq] } }
  const { estimates, pages } = PAGE_CONTENT[locale]
  const content = pages[page]
  const goalMode = {
    highest: estimates.highest,
    possible: estimates.possible,
    lower: estimates.lower,
    body: content.context,
    fertileWindow: estimates.fertileWindow,
    fertileLegend: estimates.fertileWindow,
  }

  const copy = {
    ...base,
    meta: content.meta,
    header: { ...base.header, descriptor: content.label, shareMessage: content.hero.title },
    hero: { ...base.hero, ...content.hero },
    goal: {
      ...base.goal,
      conceiveMode: { ...base.goal.conceiveMode, ...goalMode },
      avoidMode: { ...base.goal.avoidMode, ...goalMode },
    },
    tracker: {
      ...base.tracker,
      ...content.tracker,
      projected: base.calendar.recentCycleEstimate,
      highest: estimates.highest,
      possible: estimates.possible,
      lower: estimates.lower,
      highestBody: `${estimates.highestBody} ${content.context}`,
      possibleBody: `${estimates.possibleBody} ${content.context}`,
      lowerBody: `${estimates.lowerBody} ${content.context}`,
      fertileWindow: estimates.fertileWindow,
    },
    calendar: {
      ...base.calendar,
      ...content.calendar,
      fertile: estimates.fertileWindow,
      highFertilityWindow: estimates.possible,
      highestFertilityWindow: estimates.highest,
      lowFertilityWindow: estimates.lower,
      ovulation: estimates.ovulation,
    },
    phases: Object.fromEntries(
      Object.entries(base.phases).map(([phase, copy]) => [
        phase,
        {
          ...copy,
          description: estimates.phaseDescriptions[phase as keyof typeof estimates.phaseDescriptions],
        },
      ]),
    ) as typeof base.phases,
    reminder: {
      ...base.reminder,
      options: {
        neutral: base.tracker.nextPeriod,
        conceive: estimates.highest,
        avoid: estimates.lower,
      },
      conceive: {
        title: estimates.highest,
        description: `${estimates.highestBody} ${content.context}`,
      },
      avoid: {
        title: estimates.lower,
        description: `${estimates.lowerBody} ${content.context}`,
      },
      neutral: {
        ...base.reminder.neutral,
        title: base.tracker.nextPeriod,
        description: `${base.reminder.neutral.description} ${content.context}`,
      },
    },
    howTo: content.howTo,
    faq: { ...content.faq, items: [...content.faq.items, fertilityFaq] },
  }

  if (page !== "period-calculator") return copy
  const { ui } = pages[page]

  return {
    ...copy,
    banner: { ...copy.banner, ...ui.banner },
    header: { ...copy.header, ...ui.header },
    calendar: { ...copy.calendar, ...ui.calendar },
    reminder: {
      ...copy.reminder,
      ...ui.reminder,
      options: { ...copy.reminder.options, neutral: ui.reminder.neutral.title },
      neutral: {
        ...ui.reminder.neutral,
        description: `${ui.reminder.neutral.description} ${content.context}`,
      },
    },
    privacy: ui.privacy,
    maker: ui.maker,
  }
}

export function getPageMetadata(locale: LocaleCode, page: PageId) {
  const copy = getPageCopy(locale, page)
  const config = LOCALE_CONFIG[locale]
  const canonical = new URL(getPagePath(locale, page), SITE_URL).href
  const alternates = [
    ...SUPPORTED_LOCALES.map((language) => ({
      language: LOCALE_CONFIG[language].htmlLang,
      href: new URL(getPagePath(language, page), SITE_URL).href,
    })),
    {
      language: "x-default",
      href: new URL(getPagePath("en", page), SITE_URL).href,
    },
  ]

  return {
    ...copy.meta,
    canonical,
    htmlLang: config.htmlLang,
    direction: config.direction,
    openGraphLocale: config.openGraphLocale,
    alternateOpenGraphLocales: SUPPORTED_LOCALES.filter((code) => code !== locale)
      .map((code) => LOCALE_CONFIG[code].openGraphLocale),
    alternates,
    structuredData: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${SITE_URL}/#website`,
          url: `${SITE_URL}/`,
          name: "periods.day",
        },
        {
          "@type": "WebPage",
          "@id": `${canonical}#webpage`,
          url: canonical,
          name: copy.meta.title,
          description: copy.meta.description,
          inLanguage: config.htmlLang,
          isPartOf: { "@id": `${SITE_URL}/#website` },
          mainEntity: { "@id": `${canonical}#app` },
        },
        {
          "@type": "WebApplication",
          "@id": `${canonical}#app`,
          url: canonical,
          name: "periods.day",
          alternateName: copy.header.descriptor,
          description: copy.meta.description,
          applicationCategory: "HealthApplication",
          operatingSystem: "Any",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
          inLanguage: config.htmlLang,
        },
        {
          "@type": "FAQPage",
          "@id": `${canonical}#faq`,
          url: `${canonical}#faq`,
          inLanguage: config.htmlLang,
          mainEntity: copy.faq.items.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.sourceLabel ? `${item.answer} ${item.sourceLabel}` : item.answer },
          })),
        },
      ],
    },
  }
}

export const PAGE_ROUTES = SUPPORTED_LOCALES.flatMap((locale) =>
  PAGE_IDS.map((page) => ({ locale, page, path: getPagePath(locale, page) })),
)
