import { execFile } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { promisify } from "node:util"

const projectRoot = fileURLToPath(new URL("../", import.meta.url))
const run = promisify(execFile)
const sourceHtml = await readFile(`${projectRoot}dist/index.html`, "utf8")
const { getPageMetadata, PAGE_ROUTES, render } = await import(
  pathToFileURL(`${projectRoot}dist-ssr/entry-server.js`).href
)
const renderDate = new Date().toISOString().slice(0, 10)

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("'", "&#39;")
}

async function getSitemapLastModified() {
  try {
    const { stdout } = await run(
      "git",
      ["log", "-1", "--format=%cI", "--", "index.html", "src", "scripts/generate-localized-pages.mjs"],
      { cwd: projectRoot },
    )
    const value = stdout.trim()
    return Number.isNaN(Date.parse(value)) ? null : new Date(value).toISOString()
  } catch {
    return null
  }
}

function setMetaContent(html, attribute, value, content) {
  const pattern = new RegExp(
    `(<meta\\s+${attribute}="${value}"\\s+content=")[^"]*("\\s*\\/?>)`,
  )
  return html.replace(pattern, (_, before, after) => `${before}${escapeHtml(content)}${after}`)
}

function localizeHtml(locale, page) {
  const metadata = getPageMetadata(locale, page)
  let html = sourceHtml
    .replace(/<html\b[^>]*>/, () => `<html lang="${metadata.htmlLang}" dir="${metadata.direction}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(metadata.title)}</title>`)
    .replace(
      /(<link rel="canonical" href=")[^"]*("\s*\/?>)/,
      (_, before, after) => `${before}${escapeHtml(metadata.canonical)}${after}`,
    )

  html = setMetaContent(html, "name", "description", metadata.description)
  html = setMetaContent(html, "property", "og:title", metadata.title)
  html = setMetaContent(html, "property", "og:description", metadata.description)
  html = setMetaContent(html, "property", "og:url", metadata.canonical)
  html = setMetaContent(html, "property", "og:locale", metadata.openGraphLocale)
  html = setMetaContent(html, "name", "twitter:title", metadata.title)
  html = setMetaContent(html, "name", "twitter:description", metadata.description)

  html = html.replace(
    /(?:\s*<link rel="alternate"[^>]+data-periods-day-alternate="true"\s*\/?>)+/,
    () => `\n    ${metadata.alternates.map(({ language, href }) =>
      `<link rel="alternate" hreflang="${language}" href="${escapeHtml(href)}" data-periods-day-alternate="true" />`,
    ).join("\n    ")}`,
  )
  html = html.replace(
    /(?:\s*<meta property="og:locale:alternate" content="[^"]+"\s*\/?>)+/,
    () => `\n    ${metadata.alternateOpenGraphLocales.map((locale) =>
      `<meta property="og:locale:alternate" content="${locale}" />`,
    ).join("\n    ")}`,
  )
  html = html.replace(
    /<script id="periods-day-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/,
    () => `<script id="periods-day-structured-data" type="application/ld+json">${JSON.stringify(metadata.structuredData).replaceAll("<", "\\u003c")}</script>`,
  )
  html = html.replace(
    '<div id="root"></div>',
    () => `<div id="root">${render(locale, renderDate, page)}</div>\n    <script id="periods-day-bootstrap" type="application/json">${JSON.stringify({ locale, page, today: renderDate }).replaceAll("<", "\\u003c")}</script>`,
  )
  return html
}

// GitHub Pages serves /en/slug from /en/slug.html, so routes keep their
// extensionless canonical URLs without a trailing-slash redirect.
for (const { locale, page, path } of PAGE_ROUTES) {
  const file = `${projectRoot}dist${path === "/" ? "/index" : path}.html`
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, localizeHtml(locale, page))
}
// Shared links made before the English tracker moved to / still point to /en.
await writeFile(`${projectRoot}dist/en.html`, localizeHtml("en", "tracker"))

const sitemapLastModified = await getSitemapLastModified()
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PAGE_ROUTES.map(({ locale, page }) => {
  const metadata = getPageMetadata(locale, page)
  return `  <url>
    <loc>${escapeHtml(metadata.canonical)}</loc>${sitemapLastModified ? `\n    <lastmod>${escapeHtml(sitemapLastModified)}</lastmod>` : ""}
${metadata.alternates.map(({ language, href }) =>
  `    <xhtml:link rel="alternate" hreflang="${language}" href="${escapeHtml(href)}" />`,
).join("\n")}
  </url>`
}).join("\n")}
</urlset>
`
await writeFile(`${projectRoot}dist/sitemap.xml`, sitemap)
await writeFile(`${projectRoot}public/sitemap.xml`, sitemap)
