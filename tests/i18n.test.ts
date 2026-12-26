import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  COPY,
  LOCALE_CONFIG,
  SUPPORTED_LOCALES,
  createCalendarLocalization,
  formatDays,
  interpolate,
  localeFromPath,
  preferredLocale,
} from "../src/lib/i18n.ts"
import { PAGE_ROUTES, SITE_URL } from "../src/lib/pages.ts"

function checkTranslationContract(source: unknown, translation: unknown, path: string) {
  if (typeof source === "string") {
    assert.equal(typeof translation, "string", path)
    const value = translation as string
    assert.ok(value.trim().length > 0, `${path} must not be empty`)
    assert.deepEqual(
      [...new Set(value.match(/\{\w+\}/g) ?? [])].sort(),
      [...new Set(source.match(/\{\w+\}/g) ?? [])].sort(),
      `${path} must preserve interpolation parameters`,
    )
    return
  }
  if (Array.isArray(source)) {
    assert.ok(Array.isArray(translation), path)
    assert.equal(translation.length, source.length, path)
    source.forEach((value, index) => {
      checkTranslationContract(value, translation[index], `${path}[${index}]`)
    })
    return
  }
  assert.ok(source && typeof source === "object", path)
  assert.ok(translation && typeof translation === "object", path)
  assert.deepEqual(Object.keys(translation).sort(), Object.keys(source).sort(), path)
  for (const [key, value] of Object.entries(source)) {
    // Languages have different plural categories; tested separately below.
    if (key === "dayForms") continue
    checkTranslationContract(value, (translation as Record<string, unknown>)[key], `${path}.${key}`)
  }
}

test("every supported locale has a complete dictionary with matching parameters", () => {
  assert.deepEqual(Object.keys(COPY).sort(), [...SUPPORTED_LOCALES].sort())
  assert.deepEqual(Object.keys(LOCALE_CONFIG).sort(), [...SUPPORTED_LOCALES].sort())
  for (const locale of SUPPORTED_LOCALES) {
    checkTranslationContract(COPY.en, COPY[locale], locale)
  }
})

test("all requested languages resolve their route and regional browser preferences", () => {
  const variants = {
    pl: ["pl-PL"],
    zh: ["zh-CN", "zh-Hans-CN", "zh-TW"],
    ja: ["ja-JP"],
    it: ["it-IT"],
    nl: ["nl-NL", "nl-BE"],
    uk: ["uk-UA"],
    sw: ["sw-KE", "sw-TZ"],
    ar: ["ar-SA", "ar-EG"],
    hi: ["hi-IN"],
    ta: ["ta-IN", "ta-LK"],
    pt: ["pt-PT", "pt-BR"],
    id: ["id-ID"],
  }
  for (const [code, tags] of Object.entries(variants)) {
    assert.equal(localeFromPath(`/${code}`), code)
    assert.equal(localeFromPath(`/${code}/`), code)
    for (const tag of tags) {
      assert.equal(preferredLocale([tag]), code)
      assert.equal(preferredLocale([tag.toUpperCase()]), code)
    }
  }
  assert.equal(preferredLocale(["sv-SE", "uk-UA", "en-US"]), "uk")
  assert.equal(preferredLocale([]), null)
  assert.equal(preferredLocale(["xx-XX"]), null)
  assert.equal(localeFromPath("/"), "en")
  assert.equal(localeFromPath("/unknown"), "en")
})

test("locale metadata uses valid language tags and RTL only where required", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const config = LOCALE_CONFIG[locale]
    assert.equal(new Intl.Locale(config.htmlLang).language, locale)
    assert.equal(config.direction, locale === "ar" ? "rtl" : "ltr")
    assert.ok(config.label.trim().length > 0)
    assert.match(config.openGraphLocale, /^[a-z]{2}_[A-Z]{2}$/)
  }
  assert.equal(new Intl.Locale(LOCALE_CONFIG.zh.htmlLang).script, "Hans")
  assert.equal(new Intl.Locale(LOCALE_CONFIG.pt.htmlLang).region, "PT")
})

test("day counts select locale plural rules, including Arabic and Slavic categories", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const forms = COPY[locale].calendar.dayForms
    const language = LOCALE_CONFIG[locale].htmlLang
    const plurals = new Intl.PluralRules(language)
    const numbers = new Intl.NumberFormat(language)
    assert.ok(forms.other.trim().length > 0)
    for (const count of [0, 1, 2, 3, 4, 5, 11, 21, 22, 25, 101]) {
      const category = plurals.select(count)
      const expected = interpolate(forms[category] ?? forms.other, {
        count: numbers.format(count),
      })
      assert.equal(formatDays(locale, count), expected, `${locale}, ${count}`)
      assert.doesNotMatch(formatDays(locale, count), /\{\w+\}/)
    }
    if (["ar", "pl", "ru", "uk"].includes(locale)) {
      for (const category of plurals.resolvedOptions().pluralCategories) {
        assert.ok(forms[category], `${locale} needs the ${category} plural form`)
      }
    }
  }
})

test("calendar labels and visible numbers use the requested language and Gregorian dates", () => {
  const date = new Date(2026, 7, 30, 12)
  for (const locale of SUPPORTED_LOCALES) {
    const { htmlLang } = LOCALE_CONFIG[locale]
    const { formatters, labels, formatNumber } = createCalendarLocalization(locale)
    const month = new Intl.DateTimeFormat(htmlLang, {
      calendar: "gregory", month: "long", year: "numeric",
    }).format(date)
    const weekday = new Intl.DateTimeFormat(htmlLang, { weekday: "long" }).format(date)
    const dateLabel = new Intl.DateTimeFormat(htmlLang, {
      calendar: "gregory", dateStyle: "full",
    }).format(date)

    assert.equal(formatters.formatCaption?.(date), month, locale)
    assert.equal(labels.labelGrid?.(date), month, locale)
    assert.equal(labels.labelWeekday?.(date), weekday, locale)
    assert.equal(labels.labelPrevious?.(), COPY[locale].calendar.previousMonth, locale)
    assert.equal(labels.labelNext?.(), COPY[locale].calendar.nextMonth, locale)
    assert.equal(labels.labelDayButton?.(date, {}), dateLabel, locale)
    assert.equal(
      labels.labelDayButton?.(date, { today: true, selected: true }),
      [COPY[locale].calendar.today, dateLabel, COPY[locale].calendar.logged].join(" — "),
      locale,
    )
    assert.equal(formatters.formatDay?.(date), formatNumber(30), locale)
    assert.equal(formatNumber(30), new Intl.NumberFormat(htmlLang, { useGrouping: false }).format(30), locale)
  }
})

test("GitHub Pages serves every route from a unique .html file on the canonical domain", () => {
  const files = PAGE_ROUTES.map(({ path }) => `${path === "/" ? "/index" : path}.html`)
  assert.equal(new Set(files).size, files.length)
  for (const { path } of PAGE_ROUTES) {
    assert.match(path, /^\/$|^\/[a-z]{2}(?:\/[^/.]+)?$/, path)
  }
  for (const locale of SUPPORTED_LOCALES) {
    assert.ok(files.includes(locale === "en" ? "/index.html" : `/${locale}.html`), locale)
  }
  const cname = readFileSync(new URL("../public/CNAME", import.meta.url), "utf8").trim()
  assert.equal(cname, new URL(SITE_URL).host)
})
