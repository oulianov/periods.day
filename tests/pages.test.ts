import assert from "node:assert/strict"
import test from "node:test"

import { LOCALE_CONFIG, SUPPORTED_LOCALES } from "../src/lib/i18n.ts"
import { PAGE_IDS } from "../src/lib/page-types.ts"
import {
  getPageMetadata,
  getPagePath,
  PAGE_ROUTES,
  resolvePageRoute,
} from "../src/lib/pages.ts"

test("every localized page has a unique route that accepts encoded and native slugs", () => {
  assert.equal(PAGE_ROUTES.length, SUPPORTED_LOCALES.length * PAGE_IDS.length)
  assert.equal(new Set(PAGE_ROUTES.map(({ path }) => path)).size, PAGE_ROUTES.length)

  for (const { locale, page, path } of PAGE_ROUTES) {
    assert.deepEqual(resolvePageRoute(path), { locale, page })
    if (path !== "/") assert.deepEqual(resolvePageRoute(`${path}/`), { locale, page })
    assert.deepEqual(resolvePageRoute(new URL(path, "https://periods.day").pathname), { locale, page })
  }
})

test("unknown, malformed, and cross-language slugs cannot resolve to a different page", () => {
  for (const path of ["/xx", "/en/missing", "/en/%E0%A4%A", "/en//", "/fr/a/b", "/en/%2F", "en"]) {
    assert.equal(resolvePageRoute(path), null)
  }
  assert.deepEqual(resolvePageRoute("/"), { locale: "en", page: "tracker" })
  assert.deepEqual(resolvePageRoute("/en"), { locale: "en", page: "tracker" })
  assert.equal(resolvePageRoute(getPagePath("fr", "holiday").replace("/fr/", "/en/")), null)
})

test("the English tracker is canonical at the root", () => {
  const metadata = getPageMetadata("en", "tracker")
  assert.equal(metadata.canonical, "https://periods.day/")
  for (const language of ["en", "x-default"]) {
    assert.equal(metadata.alternates.find((alternate) => alternate.language === language)?.href, "https://periods.day/")
  }
})

test("canonical and hreflang URLs stay on the same angle across every language", () => {
  for (const { locale, page } of PAGE_ROUTES) {
    const metadata = getPageMetadata(locale, page)
    assert.deepEqual(resolvePageRoute(new URL(metadata.canonical).pathname), { locale, page })
    assert.equal(metadata.htmlLang, LOCALE_CONFIG[locale].htmlLang)
    assert.equal(metadata.direction, LOCALE_CONFIG[locale].direction)
    assert.equal(metadata.alternates.length, SUPPORTED_LOCALES.length + 1)

    for (const alternateLocale of SUPPORTED_LOCALES) {
      const alternate = metadata.alternates.find(({ language }) => language === LOCALE_CONFIG[alternateLocale].htmlLang)
      assert.ok(alternate)
      assert.deepEqual(resolvePageRoute(new URL(alternate.href).pathname), { locale: alternateLocale, page })
      assert.equal(new URL(alternate.href).hash, "")
      assert.equal(new URL(alternate.href).search, "")
    }
    const fallback = metadata.alternates.find(({ language }) => language === "x-default")
    assert.ok(fallback)
    assert.deepEqual(resolvePageRoute(new URL(fallback.href).pathname), { locale: "en", page })
  }
})

test("structured data identifies the page and shared app at that page's canonical URL", () => {
  for (const { locale, page } of PAGE_ROUTES) {
    const metadata = getPageMetadata(locale, page)
    const graph = metadata.structuredData["@graph"]
    assert.equal(new Set(graph.map((entity) => entity["@id"])).size, graph.length)
    for (const type of ["WebPage", "WebApplication", "FAQPage"]) {
      const entity = graph.find((item) => item["@type"] === type)
      assert.ok(entity)
      assert.ok(entity["@id"].startsWith(`${metadata.canonical}#`))
      assert.equal(entity.inLanguage, LOCALE_CONFIG[locale].htmlLang)
    }
  }
})
