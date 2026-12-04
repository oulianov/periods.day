import { StrictMode } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"

import App from "./App.tsx"
import "./index.css"
import { keyToDate } from "./lib/cycle.ts"
import {
  SUPPORTED_LOCALES,
  type LocaleCode,
} from "./lib/i18n.ts"
import { PAGE_IDS, type PageId } from "./lib/page-types.ts"
import { resolvePageRoute } from "./lib/pages.ts"

type BootstrapData = {
  locale: LocaleCode
  page: PageId
  today: string
}

const root = document.getElementById("root")!
const bootstrapElement = document.getElementById("periods-day-bootstrap")
let bootstrap: BootstrapData | null = null

if (bootstrapElement?.textContent) {
  try {
    const parsed = JSON.parse(bootstrapElement.textContent) as Partial<BootstrapData>
    if (
      typeof parsed.locale === "string" &&
      SUPPORTED_LOCALES.includes(parsed.locale as LocaleCode) &&
      (parsed.page === undefined || PAGE_IDS.includes(parsed.page)) &&
      typeof parsed.today === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.today)
    ) {
      bootstrap = { ...parsed, page: parsed.page ?? "tracker" } as BootstrapData
    }
  } catch {
    bootstrap = null
  }
}

const route = resolvePageRoute(window.location.pathname)
const app = (
  <StrictMode>
    <App
      initialLocale={bootstrap?.locale ?? route?.locale ?? "en"}
      initialPage={bootstrap?.page ?? route?.page ?? "tracker"}
      initialToday={bootstrap ? keyToDate(bootstrap.today) : undefined}
    />
  </StrictMode>
)

if (root.hasChildNodes()) {
  hydrateRoot(root, app)
} else {
  createRoot(root).render(app)
}
