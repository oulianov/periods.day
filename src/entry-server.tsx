/* oxlint-disable react/only-export-components -- This SSR entry exports rendering and static build metadata, not Fast Refresh components. */
import { renderToString } from "react-dom/server"

import App from "./App.tsx"
import { keyToDate } from "./lib/cycle.ts"
import type { LocaleCode } from "./lib/i18n.ts"
import type { PageId } from "./lib/page-types.ts"

export { getPageMetadata, PAGE_ROUTES } from "./lib/pages.ts"

export function render(locale: LocaleCode, today: string, page: PageId = "tracker") {
  return renderToString(
    <App initialLocale={locale} initialPage={page} initialToday={keyToDate(today)} />,
  )
}
