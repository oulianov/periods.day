import {
  clearCache as clearPretextCache,
  layoutWithLines,
  prepareWithSegments,
  setLocale as setPretextLocale,
  walkLineRanges,
  type PreparedTextWithSegments,
} from "@chenglou/pretext"
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"

import { cn } from "@/lib/utils"

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect

let activePretextLocale: string | undefined
const headlineLayoutCache = new Map<string, HeadlineLayout>()
const preparedTextCache = new Map<string, PreparedTextWithSegments>()
const fontLayoutListeners = new Set<() => void>()

function refreshFontLayouts() {
  clearPretextCache()
  preparedTextCache.clear()
  headlineLayoutCache.clear()
  fontLayoutListeners.forEach((updateLayout) => updateLayout())
}

type HeadlineLayout = {
  fontSize: number
  letterSpacing: number
  lineHeight: number
  lines: string[]
  locale: string
  text: string
  width: number
}

function calculateHeadlineLayout({
  baseFontSize,
  baseLetterSpacing,
  baseLineHeight,
  fontFamily,
  fontStyle,
  fontWeight,
  locale,
  maxLines,
  maxWidth,
  minFontSize,
  preserveLineHeight,
  text,
}: {
  baseFontSize: number
  baseLetterSpacing: number
  baseLineHeight: number
  fontFamily: string
  fontStyle: string
  fontWeight: string
  locale: string
  maxLines: number
  maxWidth: number
  minFontSize: number
  preserveLineHeight: boolean
  text: string
}): HeadlineLayout {
  if (activePretextLocale !== locale) {
    setPretextLocale(locale)
    activePretextLocale = locale
  }

  const wordBreak = locale.startsWith("ko") ? "keep-all" : "normal"

  const measure = (prepared: PreparedTextWithSegments, width: number) => {
    let breaksWords = false
    let maxLineWidth = 0
    const lineCount = walkLineRanges(prepared, width, (line) => {
      // Pretext already handles punctuation, CJK and non-breaking spaces.
      // An interior grapheme cursor means an overlong word had to be split.
      breaksWords ||= line.end.graphemeIndex > 0
      maxLineWidth = Math.max(maxLineWidth, line.width)
    })
    return { breaksWords, lineCount, maxLineWidth }
  }

  const evaluateFontSize = (fontSize: number) => {
    const scale = fontSize / baseFontSize
    const letterSpacing = baseLetterSpacing * scale
    const lineHeight = preserveLineHeight
      ? baseLineHeight
      : baseLineHeight * scale
    const font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`
    const key = JSON.stringify([locale, text, font, letterSpacing, wordBreak])
    let prepared = preparedTextCache.get(key)
    if (!prepared) {
      prepared = prepareWithSegments(text, font, { letterSpacing, wordBreak })
      preparedTextCache.set(key, prepared)
      if (preparedTextCache.size > 400) {
        preparedTextCache.delete(preparedTextCache.keys().next().value!)
      }
    }
    const result = measure(prepared, maxWidth)

    return { fontSize, letterSpacing, lineHeight, prepared, result }
  }

  const baseLayout = evaluateFontSize(baseFontSize)
  const fits = (candidate: ReturnType<typeof evaluateFontSize>) =>
    !candidate.result.breaksWords &&
    candidate.result.maxLineWidth <= maxWidth &&
    candidate.result.lineCount <= maxLines

  let fittedLayout = baseLayout
  if (!fits(baseLayout)) {
    let lowerFontSize = Math.min(baseFontSize, minFontSize)
    let upperFontSize = baseFontSize
    fittedLayout = evaluateFontSize(lowerFontSize)

    if (fits(fittedLayout)) {
      for (let iteration = 0; iteration < 12; iteration += 1) {
        const candidateFontSize = (lowerFontSize + upperFontSize) / 2
        const candidate = evaluateFontSize(candidateFontSize)
        if (fits(candidate)) {
          fittedLayout = candidate
          lowerFontSize = candidateFontSize
        } else {
          upperFontSize = candidateFontSize
        }
      }
    }
  }

  const targetLineCount = fittedLayout.result.lineCount
  let lowerWidth = 1
  let upperWidth = maxWidth

  // Keep words intact whenever they fit. At the readable font-size floor,
  // balance unavoidable grapheme breaks too instead of leaving one letter alone.
  if (targetLineCount > 1) {
    for (let iteration = 0; iteration < 14; iteration += 1) {
      const candidateWidth = (lowerWidth + upperWidth) / 2
      const candidate = measure(fittedLayout.prepared, candidateWidth)
      if (
        (!fittedLayout.result.breaksWords && candidate.breaksWords) ||
        candidate.maxLineWidth > candidateWidth ||
        candidate.lineCount > targetLineCount
      ) {
        lowerWidth = candidateWidth
      } else {
        upperWidth = candidateWidth
      }
    }
  }

  const lines = layoutWithLines(
    fittedLayout.prepared,
    upperWidth,
    fittedLayout.lineHeight,
  ).lines

  return {
    fontSize: fittedLayout.fontSize,
    letterSpacing: fittedLayout.letterSpacing,
    lineHeight: fittedLayout.lineHeight,
    lines: lines.map((line) => line.text),
    locale,
    text,
    width: maxWidth,
  }
}

function PretextHeadlineComponent({
  as = "h1",
  className,
  fontFamily = "inherit",
  locale,
  maxLines = 4,
  minFontSize = 16,
  text,
  wrapperClassName,
}: {
  as?: "h1" | "h3" | "p" | "span"
  className?: string
  fontFamily?: string
  locale: string
  maxLines?: number
  minFontSize?: number
  text: string
  wrapperClassName?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const styleProbeRef = useRef<HTMLSpanElement>(null)
  const [headlineLayout, setHeadlineLayout] = useState<HeadlineLayout | null>(
    null,
  )

  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current
    const styleProbe = styleProbeRef.current
    if (!container || !styleProbe) return

    let cancelled = false
    let frame = 0

    const updateLayout = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (cancelled || container.clientWidth <= 0) return

        const computedStyle = window.getComputedStyle(styleProbe)
        const baseFontSize = Number.parseFloat(computedStyle.fontSize)
        const parsedLineHeight = Number.parseFloat(computedStyle.lineHeight)
        const parsedLetterSpacing = Number.parseFloat(computedStyle.letterSpacing)

        const baseLetterSpacing = Number.isFinite(parsedLetterSpacing)
          ? parsedLetterSpacing
          : 0
        const baseLineHeight = Number.isFinite(parsedLineHeight)
          ? parsedLineHeight
          : baseFontSize
        const maxWidth = container.getBoundingClientRect().width
        const preserveLineHeight = as === "span"
        const cacheKey = JSON.stringify([
          text,
          locale,
          maxWidth,
          maxLines,
          minFontSize,
          baseFontSize,
          baseLineHeight,
          baseLetterSpacing,
          computedStyle.fontFamily,
          computedStyle.fontStyle,
          computedStyle.fontWeight,
          preserveLineHeight,
        ])
        let nextLayout = headlineLayoutCache.get(cacheKey)
        if (!nextLayout) {
          nextLayout = calculateHeadlineLayout({
            baseFontSize,
            baseLetterSpacing,
            baseLineHeight,
            fontFamily: computedStyle.fontFamily,
            fontStyle: computedStyle.fontStyle,
            fontWeight: computedStyle.fontWeight,
            locale,
            maxLines,
            maxWidth,
            minFontSize,
            preserveLineHeight,
            text,
          })
          headlineLayoutCache.set(cacheKey, nextLayout)
          if (headlineLayoutCache.size > 200) {
            headlineLayoutCache.delete(headlineLayoutCache.keys().next().value!)
          }
        }

        setHeadlineLayout((currentLayout) => {
          if (
            currentLayout?.text === nextLayout.text &&
            currentLayout.locale === nextLayout.locale &&
            currentLayout.fontSize === nextLayout.fontSize &&
            currentLayout.letterSpacing === nextLayout.letterSpacing &&
            currentLayout.lineHeight === nextLayout.lineHeight &&
            currentLayout.width === nextLayout.width &&
            currentLayout.lines.join("\n") === nextLayout.lines.join("\n")
          ) {
            return currentLayout
          }
          return nextLayout
        })
      })
    }

    let observedWidth = -1
    const resizeObserver = new ResizeObserver((entries) => {
      const changed = entries.some((entry) => {
        if (entry.target === styleProbe) return true
        if (entry.contentRect.width === observedWidth) return false
        observedWidth = entry.contentRect.width
        return true
      })
      if (changed) updateLayout()
    })
    resizeObserver.observe(container)
    resizeObserver.observe(styleProbe)

    if (fontLayoutListeners.size === 0) {
      document.fonts.addEventListener("loadingdone", refreshFontLayouts)
      document.fonts.addEventListener("loadingerror", refreshFontLayouts)
    }
    fontLayoutListeners.add(updateLayout)
    void document.fonts.ready.then(updateLayout)
    updateLayout()

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      fontLayoutListeners.delete(updateLayout)
      if (fontLayoutListeners.size === 0) {
        document.fonts.removeEventListener("loadingdone", refreshFontLayouts)
        document.fonts.removeEventListener("loadingerror", refreshFontLayouts)
      }
    }
  }, [as, className, fontFamily, locale, maxLines, minFontSize, text])

  const displayedLayout = headlineLayout?.text === text && headlineLayout.locale === locale
    ? headlineLayout
    : null
  const headlineStyle: CSSProperties = {
    fontFamily,
    ...(displayedLayout
      ? {
          fontSize: `${displayedLayout.fontSize}px`,
          letterSpacing: `${displayedLayout.letterSpacing}px`,
          lineHeight: `${displayedLayout.lineHeight}px`,
        }
      : { textWrap: "balance" }),
  }
  const TextElement = as
  const WrapperElement = as === "span" ? "span" : "div"

  return (
    <WrapperElement
      ref={containerRef}
      className={cn("relative block w-full min-w-0", wrapperClassName)}
      data-pretext-headline=""
    >
      <span
        ref={styleProbeRef}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute invisible",
          className,
        )}
        style={{ fontFamily }}
      >
        M
      </span>
      <TextElement
        aria-label={text}
        className={cn("block w-full min-w-0", className)}
        data-line-count={displayedLayout?.lines.length}
        style={headlineStyle}
      >
        {displayedLayout
          ? displayedLayout.lines.map((line, index) => (
              <span
                aria-hidden="true"
                className="block whitespace-nowrap"
                key={`${index}-${line}`}
              >
                {line}
              </span>
            ))
          : text}
      </TextElement>
    </WrapperElement>
  )
}

export const PretextHeadline = memo(PretextHeadlineComponent)
PretextHeadline.displayName = "PretextHeadline"
