import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"
import {
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  Download,
  Droplets,
  ExternalLink,
  Link2,
  LockKeyhole,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Share2,
  X,
} from "lucide-react"
import { Dialog as DialogPrimitive, Direction } from "radix-ui"
import { addDays, isBefore, startOfDay, startOfMonth, startOfWeek } from "date-fns"
import { useDayPicker } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Calendar, CalendarDayButton } from "@/components/ui/calendar"
import { PretextHeadline } from "@/components/pretext-headline"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  buildCalendarReminder,
  getNextReminderWindow,
} from "@/lib/calendar-reminder"
import {
  DEFAULT_TRACKER_DATA,
  dateToKey,
  decodeTrackerHash,
  encodeTrackerHash,
  estimateBleedingLength,
  estimateCycleLength,
  estimateOvulationDay,
  getCycleEstimate,
  getCycleHistory,
  getDayMarkers,
  groupBleedingEpisodes,
  keyToDate,
  type CyclePhase,
  type CycleHistoryEntry,
  type CycleIntent,
  type TrackerData,
} from "@/lib/cycle"
import {
  createCalendarLocalization,
  formatDays,
  interpolate,
  localeFromPath,
  LOCALE_CONFIG,
  preferredLocale,
  SUPPORTED_LOCALES,
  type Copy,
  type GoalCopy,
  type LocaleCode,
} from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { PAGE_IDS, type PageId } from "@/lib/page-types"
import {
  getPageCopy,
  getPageMetadata,
  getPagePath,
  PAGE_CONFIG,
  PAGE_CONTENT,
  resolvePageRoute,
} from "@/lib/pages"

const OVULATION_COLOR = "#c89bea"

function CycleProgressRing({
  accent,
  ariaLabel,
  children,
  className,
  innerClassName,
  innerInset,
  progress,
  strokeWidth,
}: {
  accent: string
  ariaLabel: string
  children?: ReactNode
  className?: string
  innerClassName?: string
  innerInset: number
  progress: number
  strokeWidth: number
}) {
  const radius = 50 - strokeWidth / 2

  return (
    <div
      className={cn("relative grid shrink-0 place-items-center rounded-full", className)}
      role="img"
      aria-label={ariaLabel}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90"
        viewBox="0 0 100 100"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          pathLength="100"
          stroke={accent}
          strokeDasharray="100"
          strokeDashoffset={100 - Math.min(1, Math.max(0, progress)) * 100}
          strokeWidth={strokeWidth}
          className="transition-[stroke-dashoffset,stroke] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div
        className={cn(
          "relative grid place-items-center rounded-full bg-card",
          innerClassName,
        )}
        style={{
          width: `calc(100% - ${innerInset * 2}px)`,
          height: `calc(100% - ${innerInset * 2}px)`,
        }}
      >
        {children}
      </div>
    </div>
  )
}

function InfoTooltip({
  className,
  description,
  label,
  labelNode,
}: {
  className?: string
  description: ReactNode
  label: string
  labelNode?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const pinnedOpenRef = useRef(false)

  return (
    <Tooltip
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && pinnedOpenRef.current) return
        setOpen(nextOpen)
      }}
    >
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "cursor-help text-start underline decoration-current/35 decoration-dotted underline-offset-4",
            className,
          )}
          aria-label={label}
          aria-expanded={open}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") setOpen(true)
          }}
          onPointerDown={(event) => {
            if (event.pointerType !== "touch") return
            event.preventDefault()
            pinnedOpenRef.current = true
            setOpen(true)
          }}
          onClick={(event) => {
            event.preventDefault()
            setOpen(true)
          }}
        >
          {labelNode ?? label}
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        sideOffset={8}
        collisionPadding={8}
        className="max-w-[min(18rem,calc(100vw-2rem))] whitespace-pre-line bg-foreground px-3 py-2 text-xs leading-5 text-white"
        onEscapeKeyDown={() => {
          pinnedOpenRef.current = false
          setOpen(false)
        }}
        onPointerDownOutside={() => {
          pinnedOpenRef.current = false
          setOpen(false)
        }}
      >
        {description}
      </TooltipContent>
    </Tooltip>
  )
}

function CalendarLegendGroup({
  description,
  items,
  label,
  marker,
}: {
  description: string
  items: Array<{
    date?: string
    label?: string
    marker: ReactNode
  }>
  label: string
  marker: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const pinnedOpenRef = useRef(false)

  return (
    <Tooltip
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && pinnedOpenRef.current) return
        setOpen(nextOpen)
      }}
    >
      <TooltipTrigger asChild>
        <button
          type="button"
          className="flex min-w-0 cursor-help items-center gap-2 text-start"
          aria-expanded={open}
          onPointerDown={(event) => {
            if (event.pointerType !== "touch") return
            event.preventDefault()
            pinnedOpenRef.current = true
            setOpen(true)
          }}
          onClick={(event) => {
            event.preventDefault()
            setOpen(true)
          }}
        >
          {marker}
          <span className="underline decoration-current/30 decoration-dotted underline-offset-4">
            {label}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={8}
        className="max-w-[min(22rem,calc(100vw-2rem))] bg-foreground px-3 py-3 text-white"
        onEscapeKeyDown={() => {
          pinnedOpenRef.current = false
          setOpen(false)
        }}
        onPointerDownOutside={() => {
          pinnedOpenRef.current = false
          setOpen(false)
        }}
      >
        <span className="flex min-w-52 flex-col items-start gap-2.5">
          <span className="text-xs leading-5 text-white/80">{description}</span>
          <span className="flex w-full flex-col gap-2">
            {items.filter((item) => item.label || item.date).map((item, index) => (
              <span className="flex w-full items-center gap-2" key={index}>
                {item.marker}
                {item.label && (
                  <span className="min-w-0 flex-1 text-sm font-medium text-white">
                    {item.label}
                  </span>
                )}
                {item.date && (
                  <strong className="shrink-0 text-sm font-semibold text-white">
                    {item.date}
                  </strong>
                )}
              </span>
            ))}
          </span>
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

const STATUS_THEME = {
  good: { accent: "#4f8061", soft: "#dfeee5", text: "#356047" },
  bad: { accent: "#292528", soft: "#292528", text: "#ffffff" },
  conceiveLow: { accent: "#514d51", soft: "#514d51", text: "#ffffff" },
  menstrual: { accent: "#b43f68", soft: "#f3d7e1", text: "#8c2f51" },
  fertile: { accent: "#7650a8", soft: "#cbb2e5", text: "#4f2f73" },
  low: { accent: "#4d78a8", soft: "#dfeaf5", text: "#385f8a" },
} as const

function CycleHistoryChart({ entries, cycleLength, enteredCycle, copy, locale, colors }: {
  entries: CycleHistoryEntry[]
  cycleLength: number
  enteredCycle: boolean
  copy: Copy
  locale: LocaleCode
  colors: { highBackground: string; highestBackground: string; lowBackground: string }
}) {
  const numbers = new Intl.NumberFormat(LOCALE_CONFIG[locale].htmlLang)
  const fullDates = new Intl.DateTimeFormat(LOCALE_CONFIG[locale].htmlLang, { dateStyle: "medium" })
  const maximum = Math.ceil((Math.max(cycleLength, ...entries.map((entry) => entry.cycleLength)) + 5) / 10) * 10
  const segmentColors = {
    menstrual: STATUS_THEME.menstrual.accent,
    "follicular-low": colors.lowBackground,
    "follicular-high": colors.highBackground,
    ovulatory: colors.highestBackground,
    luteal: colors.lowBackground,
  }
  return (
    <section className="min-w-0" aria-label={copy.calendar.history.title}>
            <div className="relative flex h-[6.3rem]">
              {entries.map((entry) => {
                const title = `${entry.measured ? copy.calendar.history.measured : copy.calendar.history.estimated} · ${formatDays(locale, entry.cycleLength)}`
                return (
                  <InfoTooltip
                    key={entry.start.getTime()}
                    className="@container relative h-full min-w-0 flex-1 rounded-sm no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    label={`${title} · ${fullDates.format(entry.start)}`}
                    description={
                      <span className="flex w-full min-w-48 flex-col gap-2 whitespace-normal">
                        <strong>{title}</strong>
                        <span className="text-white/75">{fullDates.format(entry.start)} – {fullDates.format(entry.end)}</span>
                        {(["menstrual", "follicular", "ovulatory", "luteal"] as const).map((phase) => {
                          const segments = entry.segments.filter((segment) => segment.phase === phase)
                          if (!segments.length) return null
                          return (
                            <span className="flex items-center gap-2" key={phase}>
                              <span aria-hidden="true" className="flex size-2.5 shrink-0 overflow-hidden rounded-full">{segments.map((segment) => <span key={segment.kind} className="h-full flex-1" style={{ backgroundColor: segmentColors[segment.kind] }} />)}</span>
                              <span className="flex-1">{copy.phases[phase].label}</span>
                              <strong>{formatDays(locale, segments.reduce((sum, segment) => sum + segment.length, 0))}</strong>
                            </span>
                          )
                        })}
                        <span className="text-white/75">{copy.calendar.bleedingLogged}: {formatDays(locale, entry.loggedDayCount)}</span>
                        <span className="text-white/75">{entry.segments.length ? copy.calendar.history.phaseEstimates : copy.calendar.history.gap}</span>
                      </span>
                    }
                    labelNode={
                      <span className="relative block size-full" aria-hidden="true">
                        <span className="absolute inset-x-0 hidden pb-1 text-center text-[11px] font-medium tabular-nums @min-[1.5rem]:block" style={{ bottom: `${entry.cycleLength / maximum * 100}%` }}>{numbers.format(entry.cycleLength)}</span>
                        <span className={cn("absolute bottom-0 left-1/2 w-[70%] max-w-5 -translate-x-1/2 rounded-t-sm bg-primary", !entry.measured && "opacity-65")} style={{ height: `${entry.cycleLength / maximum * 100}%` }} />
                      </span>
                    }
                  />
                )
              })}
              <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 border-t-2 border-foreground/75", !enteredCycle && "border-dotted")} style={{ bottom: `${cycleLength / maximum * 100}%` }} />
            </div>
    </section>
  )
}

const INTENT_THEME = {
  conceive: {
    highBackground: STATUS_THEME.good.soft,
    highText: STATUS_THEME.good.text,
    highestBackground: STATUS_THEME.good.accent,
    highestText: "#ffffff",
    lowBackground: STATUS_THEME.conceiveLow.soft,
    lowText: STATUS_THEME.conceiveLow.text,
    selectorAccent: STATUS_THEME.good.accent,
    selectorSoft: STATUS_THEME.good.soft,
    selectorText: STATUS_THEME.good.text,
  },
  avoid: {
    highBackground: "#625b5f",
    highText: "#ffffff",
    highestBackground: STATUS_THEME.bad.accent,
    highestText: STATUS_THEME.bad.text,
    lowBackground: STATUS_THEME.good.soft,
    lowText: STATUS_THEME.good.text,
    selectorAccent: STATUS_THEME.bad.accent,
    selectorSoft: STATUS_THEME.bad.soft,
    selectorText: STATUS_THEME.bad.text,
  },
  neutral: {
    highBackground: STATUS_THEME.fertile.soft,
    highText: STATUS_THEME.fertile.text,
    highestBackground: STATUS_THEME.fertile.accent,
    highestText: "#ffffff",
    lowBackground: STATUS_THEME.low.soft,
    lowText: STATUS_THEME.low.text,
    selectorAccent: "#796b72",
    selectorSoft: "#eee9eb",
    selectorText: "#594d54",
  },
} satisfies Record<
  CycleIntent,
  {
    highBackground: string
    highText: string
    highestBackground: string
    highestText: string
    lowBackground: string
    lowText: string
    selectorAccent: string
    selectorSoft: string
    selectorText: string
  }
>

type CycleCalendarContextValue = {
  themeStyle: CSSProperties
  fertilityCopy: Copy["planner"]
  colorsReady: boolean
  guidance?: string
  dayOfLabel: string
  formatDate: (date: Date) => string
  formatNumber: (value: number) => string
  getMarkers: (date: Date) => ReturnType<typeof getDayMarkers>
  phaseLabels: Record<CyclePhase, string>
  todayLabel: string
  windowLabels: {
    ovulation: string
  }
}

const CycleCalendarContext = createContext<CycleCalendarContextValue | null>(null)

function CycleCalendarDayButton(
  props: ComponentProps<typeof CalendarDayButton>,
) {
  const context = useContext(CycleCalendarContext)
  if (!context) {
    throw new Error("Cycle calendar day rendered outside its calendar context")
  }

  return <CycleDayButton {...props} {...context} />
}

function CycleCalendarWeekday({ children, ...props }: ComponentProps<"th">) {
  const { dayPickerProps } = useDayPicker()
  const locale = dayPickerProps.lang ?? "en"

  return (
    <th {...props}>
      <PretextHeadline
        as="span"
        className="text-center font-sans text-xs font-semibold leading-4 normal-case"
        fontFamily="inherit"
        locale={locale}
        maxLines={2}
        minFontSize={10}
        text={String(children)}
      />
    </th>
  )
}

const CYCLE_CALENDAR_COMPONENTS = {
  DayButton: CycleCalendarDayButton,
  Weekday: CycleCalendarWeekday,
}
const CYCLE_CALENDAR_CLASS_NAMES = {
  root: "w-full",
  month: "w-full gap-3",
  month_grid: "w-full table-fixed border-collapse",
  day: "group/day relative aspect-square h-full w-full rounded-md p-0 text-center select-none [&[data-selected=true]_button]:!rounded-md",
  today: "bg-transparent",
  weekday: "min-w-0 flex-1 text-xs font-semibold text-muted-foreground",
  weekdays: "flex gap-1",
  week: "mt-1.5 flex w-full gap-1",
} as const

function CycleDayButton({
  children,
  className,
  colorsReady,
  day,
  dayOfLabel,
  formatDate,
  formatNumber,
  fertilityCopy,
  getMarkers,
  guidance,
  modifiers,
  phaseLabels,
  themeStyle,
  todayLabel,
  windowLabels,
  ...props
}: ComponentProps<typeof CalendarDayButton> & {
  themeStyle: CSSProperties
  fertilityCopy: Copy["planner"]
  colorsReady: boolean
  guidance?: string
  dayOfLabel: string
  formatDate: (date: Date) => string
  formatNumber: (value: number) => string
  getMarkers: (date: Date) => ReturnType<typeof getDayMarkers>
  phaseLabels: Record<CyclePhase, string>
  todayLabel: string
  windowLabels: {
    ovulation: string
  }
}) {
  const [tooltipOpen, setTooltipOpen] = useState(false)
  // A month shows 42 days: the tooltip's content (portal, popper, arrow) is
  // only mounted once it opens, then kept for its closing animation.
  const [tooltipMounted, setTooltipMounted] = useState(false)
  const openTooltip = () => {
    setTooltipMounted(true)
    setTooltipOpen(true)
  }
  const tooltipPinnedOpenRef = useRef(false)
  const suppressTouchTooltipRef = useRef(false)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null)
  const longPressTriggeredRef = useRef(false)

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressStartRef.current = null
  }

  useEffect(() => clearLongPressTimer, [])

  const markers = getMarkers(day.date)
  const predictedStyle = markers.period
    ? {
        backgroundColor: STATUS_THEME.menstrual.soft,
        color: STATUS_THEME.menstrual.text,
      }
      : markers.fertility === "highest"
        ? {
          backgroundColor: "var(--calendar-highest-background)",
          color: "var(--calendar-highest-text)",
        }
      : markers.fertile
        ? {
            backgroundColor: "var(--calendar-high-background)",
            color: "var(--calendar-high-text)",
          }
        : markers.phase === "follicular" || markers.phase === "luteal"
          ? {
              backgroundColor: "var(--calendar-low-background)",
              color: "var(--calendar-low-text)",
            }
          : undefined
  const targetDayStyle = modifiers.logged
    ? { backgroundColor: STATUS_THEME.menstrual.accent, color: "#ffffff" }
    : predictedStyle
  // Map the study curve's 0.1–9.7% range to a white/black tint of at most
  // 20%. This only changes the background, never the displayed probability.
  const fertilityShade = markers.fertilityPercent === null
    ? 0
    : Math.max(-20, Math.min(20, ((markers.fertilityPercent - 0.1) / 9.6) * 40 - 20))
  const dayStyle =
    !colorsReady && targetDayStyle
      ? { backgroundColor: "transparent", color: "#615a5e" }
      : targetDayStyle && {
          ...targetDayStyle,
          backgroundColor: `color-mix(in srgb, ${targetDayStyle.backgroundColor}, ${fertilityShade < 0 ? "white" : "black"} ${Math.abs(fertilityShade)}%)`,
        }
  const button = (
    <CalendarDayButton
      day={day}
      modifiers={modifiers}
      className={cn(
        "touch-manipulation min-w-0 rounded-md text-[13px] font-medium transition-[transform,background-color,color] duration-200 ease-out hover:scale-[1.04] focus-visible:border-0 focus-visible:ring-0 group-data-[focused=true]/day:border-0 group-data-[focused=true]/day:ring-0",
        modifiers.ovulation && "z-20",
        colorsReady && modifiers.logged &&
          "ring-1 ring-inset ring-primary/20",
        className,
      )}
      {...props}
      aria-label={
        markers.ovulation
          ? `${props["aria-label"] ?? formatDate(day.date)} — ${windowLabels.ovulation}`
          : props["aria-label"]
      }
      onPointerDown={(event) => {
        props.onPointerDown?.(event)
        suppressTouchTooltipRef.current = event.pointerType === "touch"
        if (
          event.defaultPrevented ||
          event.pointerType !== "touch" ||
          markers.cycleDay === null ||
          markers.phase === null
        ) {
          return
        }

        clearLongPressTimer()
        longPressTriggeredRef.current = false
        longPressStartRef.current = { x: event.clientX, y: event.clientY }
        longPressTimerRef.current = setTimeout(() => {
          longPressTimerRef.current = null
          longPressTriggeredRef.current = true
          tooltipPinnedOpenRef.current = true
          openTooltip()
        }, 450)
      }}
      onPointerMove={(event) => {
        props.onPointerMove?.(event)
        if (event.pointerType !== "touch") {
          suppressTouchTooltipRef.current = false
        }
        const start = longPressStartRef.current
        if (
          event.pointerType === "touch" &&
          start &&
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
        ) {
          clearLongPressTimer()
        }
      }}
      onPointerUp={(event) => {
        props.onPointerUp?.(event)
        clearLongPressTimer()
      }}
      onPointerCancel={(event) => {
        props.onPointerCancel?.(event)
        clearLongPressTimer()
      }}
      onContextMenu={(event) => {
        props.onContextMenu?.(event)
        if (longPressTriggeredRef.current) event.preventDefault()
      }}
      onKeyDown={(event) => {
        props.onKeyDown?.(event)
        suppressTouchTooltipRef.current = false
      }}
      onClick={(event) => {
        if (longPressTriggeredRef.current) {
          event.preventDefault()
          longPressTriggeredRef.current = false
          tooltipPinnedOpenRef.current = true
          openTooltip()
          return
        }

        props.onClick?.(event)
      }}
      style={{ ...props.style, ...dayStyle }}
    >
      <span className="relative flex size-full items-center justify-center leading-none">
        <span
          className={cn(
            modifiers.today &&
              "min-w-5 rounded-[3px] border border-current/55 px-1 py-0.5",
          )}
        >
          {children}
        </span>
        {modifiers.today && (
          <span className="pointer-events-none absolute left-1/2 top-[calc(50%+10px)] -translate-x-1/2 whitespace-nowrap text-[9px] font-medium opacity-80">
            {todayLabel}
          </span>
        )}
      </span>
      {(modifiers.logged || modifiers.ovulation) && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute flex items-center gap-0.5",
            modifiers.today ? "end-1 top-1" : "bottom-1",
          )}
        >
          {modifiers.logged && <span className="size-1 rounded-full bg-white" />}
          {modifiers.ovulation && (
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: OVULATION_COLOR }}
            />
          )}
        </span>
      )}
    </CalendarDayButton>
  )

  if (
    markers.cycleDay === null ||
    markers.cycleLength === null ||
    markers.phase === null
  ) {
    return button
  }

  return (
    <Tooltip
      delayDuration={500}
      open={tooltipOpen}
      onOpenChange={(nextOpen) => {
        if (
          nextOpen &&
          suppressTouchTooltipRef.current &&
          !tooltipPinnedOpenRef.current
        ) {
          return
        }
        if (!nextOpen && tooltipPinnedOpenRef.current) return
        if (nextOpen) openTooltip()
        else setTooltipOpen(false)
      }}
    >
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      {tooltipMounted && <TooltipContent
        side="top"
        sideOffset={5}
        style={themeStyle}
        className="max-w-[min(19rem,calc(100vw-2rem))] bg-foreground px-3 py-2 text-white"
        onEscapeKeyDown={() => {
          tooltipPinnedOpenRef.current = false
          setTooltipOpen(false)
        }}
        onPointerDownOutside={() => {
          tooltipPinnedOpenRef.current = false
          setTooltipOpen(false)
        }}
      >
        <span className="flex min-w-32 flex-col items-start gap-0.5">
          <strong className="text-xs font-semibold text-white">
            {formatDate(day.date)}
          </strong>
          <span className="flex items-center gap-2 text-xs text-white/80">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: targetDayStyle?.backgroundColor }} />
            {phaseLabels[markers.phase]}
          </span>
          {markers.ovulation && (
            <span className="flex items-center gap-2 text-xs text-white/80">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: OVULATION_COLOR }} />
              {windowLabels.ovulation}
            </span>
          )}
          <span className="text-xs text-white/80">
            {interpolate(fertilityCopy.fertility, { percent: `${formatNumber(markers.fertilityPercent!)}%` })}
          </span>
          <span className="text-xs text-white/65">
            {interpolate(dayOfLabel, {
              day: formatNumber(markers.cycleDay),
              length: formatNumber(markers.cycleLength),
            })}
          </span>
          {guidance && (
            <span className="mt-1 max-w-64 text-start text-xs leading-5 text-white/80">
              {guidance}
            </span>
          )}
        </span>
      </TooltipContent>}
    </Tooltip>
  )
}

function CycleGoalSelector({
  className,
  copy,
  intent,
  locale,
  onChange,
}: {
  className?: string
  copy: GoalCopy
  intent: CycleIntent
  locale: string
  onChange: (intent: CycleIntent) => void
}) {
  return (
    <fieldset className={className}>
      <legend className="sr-only">
        {copy.label}
      </legend>
      <div className="grid grid-cols-2 gap-1.5">
        {(["conceive", "avoid"] as const).map((option) => {
          const isSelected = intent === option
          const theme = INTENT_THEME[option]

          return (
            <button
              type="button"
              aria-label={copy[option]}
              aria-pressed={isSelected}
              className="min-h-9 min-w-0 rounded-md border border-input px-1.5 py-1 text-xs font-semibold leading-4 text-muted-foreground transition-colors"
              style={
                isSelected
                  ? {
                      backgroundColor: theme.selectorSoft,
                      boxShadow: `inset 0 0 0 1px ${theme.selectorAccent}26`,
                      color: theme.selectorText,
                    }
                  : undefined
              }
              onClick={() => onChange(isSelected ? "neutral" : option)}
              key={option}
            >
              <PretextHeadline
                as="span"
                className="text-center font-sans text-xs font-semibold leading-4"
                fontFamily="inherit"
                locale={locale}
                maxLines={3}
                minFontSize={12}
                text={copy[option]}
              />
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

type LocaleBannerProps = {
  page: PageId
  onContinue: (locale: LocaleCode) => void
  onDismiss: () => void
  suggestedLocale: LocaleCode
}

// Its "copied" state is its own: a click re-renders this button, not the page.
const SOURCE_URL = "https://github.com/oulianov/periods.day"

function GithubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

function ShareButton({ data, hasSharedData, header, metaTitle }: {
  data: TrackerData
  hasSharedData: boolean
  header: Copy["header"]
  metaTitle: string
}) {
  const [copied, setCopied] = useState(false)

  async function shareMap() {
    const shareUrl = new URL(window.location.href)
    shareUrl.hash = encodeTrackerHash(data)

    const shareData = {
      title: hasSharedData ? header.shareMessage : metaTitle,
      url: shareUrl.href,
    }

    try {
      if (navigator.share && window.matchMedia("(max-width: 767px)").matches) {
        await navigator.share(shareData)
      } else {
        await navigator.clipboard.writeText(shareData.url)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return

      const textarea = document.createElement("textarea")
      textarea.value = shareData.url
      textarea.setAttribute("readonly", "")
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      textarea.remove()
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="lg"
            onClick={shareMap}
            className="h-9 rounded-md bg-[var(--page-accent)] px-3 text-xs text-white shadow-none transition-[background-color,box-shadow,transform] duration-300 ease-out hover:bg-[var(--page-hover)] active:scale-[0.98] sm:px-4 sm:text-sm"
          >
            <span className="relative grid size-4 shrink-0 place-items-center">
              {copied ? (
                <Check
                  key="copied"
                  className="col-start-1 row-start-1 animate-in fade-in zoom-in-75 duration-300"
                />
              ) : hasSharedData ? (
                <Link2
                  key="private-link"
                  className="col-start-1 row-start-1 animate-in fade-in zoom-in-75 duration-300"
                />
              ) : (
                <Share2
                  key="share"
                  className="col-start-1 row-start-1 animate-in fade-in zoom-in-75 duration-300"
                />
              )}
            </span>
            <span>{header.mobileShare}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end" sideOffset={8} className="block max-w-[min(20rem,calc(100vw-2rem))] px-3 py-3 text-xs leading-5">
          <p>{hasSharedData ? header.share : header.shareWebsite}</p>
          {hasSharedData && <p className="mt-2 text-white/80">{header.shareWarning}</p>}
        </TooltipContent>
      </Tooltip>
      <span role="status" className="sr-only">{copied ? header.copied : ""}</span>
    </>
  )
}

function LocaleBanner({
  page,
  onContinue,
  onDismiss,
  suggestedLocale,
}: LocaleBannerProps) {
  const [selection, setSelection] = useState(suggestedLocale)
  const copy = getPageCopy(selection, page).banner

  return (
    <aside
      className="border-b border-black/5 bg-muted"
      aria-label={copy.select}
      lang={LOCALE_CONFIG[selection].htmlLang}
      dir={LOCALE_CONFIG[selection].direction}
    >
      <div className="relative mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 sm:px-4 lg:grid-cols-[1fr_1.1fr_auto_auto] lg:gap-5 lg:px-8 lg:py-4">
        <p className="col-span-2 max-w-[36rem] pe-8 text-xs leading-4 text-foreground lg:col-span-1 lg:pe-0 lg:text-sm lg:leading-5">
          {copy.prompt}
        </p>
        <label className="relative block">
          <span className="sr-only">{copy.select}</span>
          <select
            value={selection}
            onChange={(event) => setSelection(event.target.value as LocaleCode)}
            className="h-9 w-full appearance-none rounded-lg border-0 bg-white px-3 pe-9 text-sm font-medium text-foreground shadow-sm outline-none ring-ring/30 transition focus:ring-4 lg:h-12 lg:rounded-xl lg:px-5 lg:pe-11 lg:text-base"
          >
            {SUPPORTED_LOCALES.map((locale) => (
              <option
                value={locale}
                lang={LOCALE_CONFIG[locale].htmlLang}
                dir={LOCALE_CONFIG[locale].direction}
                key={locale}
              >
                {LOCALE_CONFIG[locale].label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-foreground lg:end-4 lg:size-4"
          />
        </label>
        <Button
          size="lg"
          className="h-9 rounded-lg bg-foreground px-4 text-sm text-white hover:bg-[#3a343b] lg:h-12 lg:rounded-xl lg:px-6 lg:text-base"
          onClick={() => onContinue(selection)}
        >
          {copy.continue}
        </Button>
        <Button
          variant="ghost"
          size="icon-lg"
          className="absolute end-1.5 top-1.5 size-8 rounded-md text-foreground hover:bg-black/5 lg:static lg:size-10"
          aria-label={copy.dismiss}
          onClick={onDismiss}
        >
          <X className="size-4 lg:size-5" />
        </Button>
      </div>
    </aside>
  )
}

function writeTrackerData(data: TrackerData) {
  const url = new URL(window.location.href)
  url.hash = encodeTrackerHash(data)
  window.history.replaceState(null, "", url)
}

function CalendarReminderControl({
  action,
  color,
  className,
  dateRange,
  description,
  locale,
  onClick,
  title,
}: {
  action: string
  color: string
  className?: string
  dateRange: string
  description: string
  locale: string
  onClick: () => void
  title: string
}) {
  return (
    <div className={cn("flex w-full min-w-0 flex-col items-start gap-2", className)}>
      <div className="grid w-full min-w-0 gap-y-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-x-4">
        <InfoTooltip
          className="flex w-full min-w-0 items-start gap-2"
          description={description}
          label={title}
          labelNode={
            <>
            <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <PretextHeadline
              as="span"
              className="font-sans text-xs font-semibold leading-4 text-foreground"
              fontFamily="inherit"
              locale={locale}
              maxLines={3}
              minFontSize={11}
              text={title}
              wrapperClassName="min-h-8 lg:min-h-0"
            />
            </>
          }
        />
        <PretextHeadline
          as="span"
          className="font-sans text-sm font-semibold leading-4 text-foreground lg:text-end"
          fontFamily="inherit"
          locale={locale}
          maxLines={2}
          minFontSize={11}
          text={dateRange}
          wrapperClassName="min-h-4"
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 shrink-0 rounded-md border-foreground/15 bg-white/60 px-2.5 text-xs text-muted-foreground shadow-none hover:bg-white"
        onClick={onClick}
      >
        <CalendarPlus className="size-3.5" />
        {action}
      </Button>
    </div>
  )
}

function DurationEditor({ label, locale, value, displayValue, override, min, max, copy, onChange }: {
  label: string
  locale: LocaleCode
  value: number
  displayValue?: string
  override?: number
  min: number
  max: number
  copy: Copy["planner"]
  onChange: (value: number | undefined) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(value))

  function edit() {
    setDraft(String(value))
    setEditing(true)
  }

  return <div className="mt-1 text-xs font-semibold text-foreground sm:text-sm">
    {editing ? <form className="flex min-w-0 items-center gap-0.5" onSubmit={(event) => {
      event.preventDefault()
      const next = Number(draft)
      if (!Number.isInteger(next) || next < min || next > max) return
      onChange(next)
      setEditing(false)
    }}>
      <input type="number" required min={min} max={max} step={1} value={draft}
        autoFocus aria-label={label}
        className="h-9 w-12 min-w-0 flex-1 rounded-md border border-input bg-white px-0.5 text-base"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); setEditing(false) } }} />
      <button type="submit" aria-label={copy.save} className="grid h-9 w-6 shrink-0 place-items-center rounded-md hover:bg-muted"><Check className="size-4" /></button>
      <button type="button" aria-label={copy.cancel} className="grid h-9 w-6 shrink-0 place-items-center rounded-md hover:bg-muted" onClick={() => setEditing(false)}><X className="size-4" /></button>
    </form> : <div className="flex items-center gap-0.5">
      <button type="button" onDoubleClick={edit} onClick={(event) => { if (event.detail === 0) edit() }} title={copy.editHint} aria-label={`${label}: ${displayValue ?? formatDays(locale, value)}. ${copy.edit}`} className="min-h-9 whitespace-nowrap rounded-md underline decoration-dotted underline-offset-4">
        {displayValue ?? formatDays(locale, value)}
      </button>
      <span className="inline-flex shrink-0 items-center">
        <button type="button" aria-label={`${copy.edit}: ${label}`} onClick={edit} className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"><Pencil className="size-3.5" /></button>
        {override !== undefined && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`${copy.automatic}: ${label}`} onClick={() => onChange(undefined)} className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"><RotateCcw className="size-3.5" /></button>
            </TooltipTrigger>
            <TooltipContent>{copy.automatic}</TooltipContent>
          </Tooltip>
        )}
      </span>
    </div>}
  </div>
}

function CalendarReminderDialog({
  copy,
  colors,
  dateRange,
  dismissLabel,
  onDownload,
  onGoogleCalendar,
  onOpenChange,
  onReminderChange,
  open,
  selectedReminder,
  windowNavigation,
}: {
  colors: Record<CycleIntent, string>
  copy: {
    chooserTitle: string
    downloadFile: string
    googleCalendar: string
    options: Record<CycleIntent, string>
    optionsLabel: string
  }
  windowNavigation: ReactNode
  dateRange: string
  dismissLabel: string
  onDownload: () => void
  onGoogleCalendar: () => void
  onOpenChange: (open: boolean) => void
  onReminderChange: (intent: CycleIntent) => void
  open: boolean
  selectedReminder: CycleIntent
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-foreground/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out data-[state=open]:fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[80] max-h-[88svh] overflow-y-auto rounded-t-xl bg-background px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-18px_55px_rgba(50,35,44,0.18)] outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:px-7 sm:pb-7 sm:pt-7 sm:data-[state=closed]:slide-out-to-bottom-2 sm:data-[state=open]:slide-in-from-bottom-2"
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-foreground/20 sm:hidden" />
          <DialogPrimitive.Close
            className="absolute end-4 top-4 grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35"
            aria-label={dismissLabel}
          >
            <X className="size-4" />
          </DialogPrimitive.Close>

          <DialogPrimitive.Title className="pe-10 font-heading font-normal text-2xl tracking-[-0.03em] text-foreground">
            {copy.chooserTitle}
          </DialogPrimitive.Title>

          <fieldset className="mt-5">
            <legend className="text-xs font-semibold text-muted-foreground">
              {copy.optionsLabel}
            </legend>
            <div className="mt-2 grid gap-1">
              {(["neutral", "conceive", "avoid"] as const).map((intent) => {
                const isSelected = selectedReminder === intent

                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={cn(
                      "flex min-h-10 items-center gap-3 rounded-md px-3 text-start text-sm font-medium transition-colors",
                      isSelected
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                    onClick={() => onReminderChange(intent)}
                    key={intent}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded-full border",
                        isSelected ? "border-primary" : "border-input",
                      )}
                    >
                      {isSelected && <span className="size-2 rounded-full bg-primary" />}
                    </span>
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[intent] }} />
                    {copy.options[intent]}
                  </button>
                )
              })}
            </div>
            {windowNavigation}
            <p className="mt-1 px-3 text-center text-sm font-semibold text-foreground" aria-live="polite">
              {dateRange}
            </p>
          </fieldset>

          <div className="mt-6 space-y-2.5">
            <Button
              type="button"
              className="h-11 w-full justify-start rounded-md bg-primary px-4 text-sm text-white shadow-none hover:bg-primary-hover"
              onClick={onGoogleCalendar}
            >
              <ExternalLink className="size-4" />
              {copy.googleCalendar}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full justify-start rounded-md border-foreground/15 bg-white/60 px-4 text-sm text-muted-foreground shadow-none hover:bg-white"
              onClick={onDownload}
            >
              <Download className="size-4" />
              {copy.downloadFile}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function App({
  initialLocale,
  initialPage,
  initialToday,
}: {
  initialLocale?: LocaleCode
  initialPage?: PageId
  initialToday?: Date
}) {
  const [today, setToday] = useState(() => startOfDay(initialToday ?? new Date()))
  const [data, setData] = useState<TrackerData>(() => ({
    ...DEFAULT_TRACKER_DATA,
    dates: [...DEFAULT_TRACKER_DATA.dates],
  }))
  const [locale, setLocale] = useState<LocaleCode>(() =>
    initialLocale ??
    (typeof window === "undefined"
      ? "en"
      : localeFromPath(window.location.pathname)),
  )
  const [page, setPage] = useState<PageId>(() =>
    initialPage ??
    (typeof window === "undefined"
      ? "tracker"
      : resolvePageRoute(window.location.pathname)?.page ?? "tracker"),
  )
  const [calendarMonth, setCalendarMonth] = useState(today)
  const [localePromptDismissed, setLocalePromptDismissed] = useState(false)
  const [backgroundReady, setBackgroundReady] = useState(false)
  const [calendarColorsReady, setCalendarColorsReady] = useState(false)
  const [showMobileRibbon, setShowMobileRibbon] = useState(false)
  const mobileRibbonVisibilityRef = useRef(false)
  const mobileRibbonFrameRef = useRef(0)
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false)
  const [reminderOffset, setReminderOffset] = useState(0)
  const [selectedReminderIntent, setSelectedReminderIntent] = useState<CycleIntent>(
    data.intent,
  )
  const hydrationDateKeyRef = useRef(dateToKey(today))
  const subscribeToBrowserLocale = useCallback(() => () => {}, [])
  const getBrowserLocale = useCallback(() => {
    const detectedLocale = preferredLocale(
      navigator.languages.length
        ? navigator.languages
        : [navigator.language],
    )
    return detectedLocale === locale ? null : detectedLocale
  }, [locale])
  const browserLocale = useSyncExternalStore(
    subscribeToBrowserLocale,
    getBrowserLocale,
    () => null,
  )

  const copy = useMemo(() => getPageCopy(locale, page), [locale, page])
  const pageContent = PAGE_CONTENT[locale]
  const variant = page === "tracker" ? null : pageContent.pages[page]
  const pageConfig = PAGE_CONFIG[page]
  const localeConfig = LOCALE_CONFIG[locale]
  const selectedDates = useMemo(() => data.dates.map(keyToDate), [data.dates])
  const estimate = useMemo(
    () =>
      getCycleEstimate(
        data,
        today,
      ),
    [data, today],
  )
  const rhythm = useMemo(() => {
    const calculated = estimateCycleLength(data.dates, today)
    return { ...calculated, cycleLength: data.cycleLengthOverride ?? calculated.cycleLength }
  }, [data.dates, data.cycleLengthOverride, today])
  const bleeding = useMemo(
    () => {
      const calculated = estimateBleedingLength(data.dates, today)
      return { ...calculated, bleedLength: data.bleedLengthOverride ?? calculated.bleedLength }
    },
    [data.dates, data.bleedLengthOverride, today],
  )
  const observedBleedingEpisodes = useMemo(
    () => groupBleedingEpisodes(data.dates),
    [data.dates],
  )
  const cycleHistory = useMemo(() => getCycleHistory(data, today), [data, today])
  const latestLoggedEpisode = observedBleedingEpisodes.at(-1)
  // Variant pages never present lower fertility as a green light for unprotected sex.
  const intentTheme = INTENT_THEME[variant ? "neutral" : data.intent]
  const reminderColors = {
    neutral: STATUS_THEME.menstrual.soft,
    conceive: intentTheme.highestBackground,
    avoid: intentTheme.lowBackground,
  }
  const currentStatusTheme =
    estimate?.phase === "menstrual"
      ? STATUS_THEME.menstrual
      : variant
        ? estimate?.fertility === "lower" ? STATUS_THEME.low : STATUS_THEME.fertile
      : estimate?.fertility === "lower"
        ? data.intent === "conceive"
          ? STATUS_THEME.conceiveLow
          : data.intent === "avoid"
            ? STATUS_THEME.good
            : STATUS_THEME.low
        : data.intent === "conceive"
          ? STATUS_THEME.good
          : data.intent === "avoid"
            ? STATUS_THEME.bad
            : STATUS_THEME.fertile
  const cycleAccent = currentStatusTheme.accent
  const anchor = estimate?.latestLoggedStart
  const showLocalePrompt =
    !localePromptDismissed && browserLocale !== null && browserLocale !== locale

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(localeConfig.htmlLang, {
        calendar: "gregory",
        day: "numeric",
        month: "short",
      }),
    [localeConfig.htmlLang],
  )
  const calendarLocalization = useMemo(
    () => createCalendarLocalization(locale, copy.calendar),
    [locale, copy.calendar],
  )
  const calendarMarkerCache = useMemo(() => {
    const firstCalendarDate = startOfWeek(startOfMonth(calendarMonth), {
      weekStartsOn: localeConfig.dateLocale.options?.weekStartsOn ?? 0,
    })

    return new Map(
      Array.from({ length: 42 }, (_, index) => {
        const date = addDays(firstCalendarDate, index)
        return [
          date.getTime(),
          getDayMarkers(
            date,
            anchor,
            rhythm.cycleLength,
            bleeding.bleedLength,
            observedBleedingEpisodes,
            today,
            data.bleedLengthOverride !== undefined,
            data.ovulationDayOverride,
          ),
        ] as const
      }),
    )
  }, [
    anchor,
    bleeding.bleedLength,
    calendarMonth,
    localeConfig.dateLocale.options?.weekStartsOn,
    observedBleedingEpisodes,
    rhythm.cycleLength,
    data.bleedLengthOverride,
    data.ovulationDayOverride,
    today,
  ])
  const getCalendarDayMarkers = useCallback(
    (date: Date) =>
      calendarMarkerCache.get(date.getTime()) ??
      getDayMarkers(
        date,
        anchor,
        rhythm.cycleLength,
        bleeding.bleedLength,
        observedBleedingEpisodes,
        today,
        data.bleedLengthOverride !== undefined,
        data.ovulationDayOverride,
      ),
    [
      anchor,
      bleeding.bleedLength,
      calendarMarkerCache,
      observedBleedingEpisodes,
      rhythm.cycleLength,
      data.bleedLengthOverride,
      data.ovulationDayOverride,
      today,
    ],
  )
  const calendarModifiers = useMemo(
    () => ({
      fertile: (date: Date) => getCalendarDayMarkers(date).fertile,
      logged: selectedDates,
      ovulation: (date: Date) => getCalendarDayMarkers(date).ovulation,
      period: (date: Date) => getCalendarDayMarkers(date).period,
    }),
    [getCalendarDayMarkers, selectedDates],
  )
  const calendarPhaseLabels = useMemo(
    () => ({
      menstrual: copy.phases.menstrual.label,
      follicular: copy.phases.follicular.label,
      ovulatory: copy.phases.ovulatory.label,
      luteal: copy.phases.luteal.label,
    }),
    [copy.phases],
  )
  const calendarWindowLabels = useMemo(
    () => ({
      ovulation: copy.calendar.ovulation,
    }),
    [copy.calendar],
  )
  const formatCalendarDate = useCallback(
    (date: Date) => dateFormatter.format(date),
    [dateFormatter],
  )
  const calendarThemeStyle = useMemo(
    () =>
      ({
        "--calendar-high-background": intentTheme.highBackground,
        "--calendar-high-text": intentTheme.highText,
        "--calendar-highest-background": intentTheme.highestBackground,
        "--calendar-highest-text": intentTheme.highestText,
        "--calendar-low-background": intentTheme.lowBackground,
        "--calendar-low-text": intentTheme.lowText,
      }) as CSSProperties,
    [intentTheme],
  )
  const cycleCalendarContext = useMemo<CycleCalendarContextValue>(
    () => ({
      themeStyle: calendarThemeStyle,
      colorsReady: calendarColorsReady,
      fertilityCopy: copy.planner,
      dayOfLabel: copy.tracker.dayOf,
      formatDate: formatCalendarDate,
      formatNumber: calendarLocalization.formatNumber,
      getMarkers: getCalendarDayMarkers,
      guidance: variant?.context,
      phaseLabels: calendarPhaseLabels,
      todayLabel: copy.calendar.today,
      windowLabels: calendarWindowLabels,
    }),
    [
      calendarThemeStyle,
      calendarPhaseLabels,
      calendarWindowLabels,
      calendarColorsReady,
      calendarLocalization,
      variant?.context,
      copy.calendar.today,
      copy.tracker.dayOf,
      copy.planner,
      formatCalendarDate,
      getCalendarDayMarkers,
    ],
  )
  const handleCalendarSelect = useCallback(
    (dates: Date[] | undefined) => {
      const dateKeys = (dates ?? [])
        .map(dateToKey)
        .sort()

      setData((currentData) => {
        const nextData = { ...currentData, dates: dateKeys }
        writeTrackerData(nextData)
        return nextData
      })
    },
    [],
  )

  useEffect(() => {
    const pageMetadata = getPageMetadata(locale, page)
    document.documentElement.lang = pageMetadata.htmlLang
    document.documentElement.dir = pageMetadata.direction
    document.title = pageMetadata.title

    const metadata = [
      ['meta[name="description"]', pageMetadata.description],
      ['meta[property="og:title"]', pageMetadata.title],
      ['meta[property="og:description"]', pageMetadata.description],
      ['meta[property="og:url"]', pageMetadata.canonical],
      ['meta[property="og:locale"]', pageMetadata.openGraphLocale],
      ['meta[name="twitter:title"]', pageMetadata.title],
      ['meta[name="twitter:description"]', pageMetadata.description],
    ] as const

    metadata.forEach(([selector, content]) => {
      document.querySelector(selector)?.setAttribute("content", content)
    })

    document.querySelectorAll('meta[property="og:locale:alternate"]').forEach((meta) => meta.remove())
    pageMetadata.alternateOpenGraphLocales.forEach((openGraphLocale) => {
      const meta = document.createElement("meta")
      meta.setAttribute("property", "og:locale:alternate")
      meta.content = openGraphLocale
      document.head.appendChild(meta)
    })

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement("link")
      canonical.rel = "canonical"
      document.head.appendChild(canonical)
    }
    canonical.href = pageMetadata.canonical

    document
      .querySelectorAll("link[data-periods-day-alternate]")
      .forEach((link) => link.remove())
    pageMetadata.alternates.forEach(({ language, href }) => {
      const link = document.createElement("link")
      link.rel = "alternate"
      link.hreflang = language
      link.href = href
      link.dataset.periodsDayAlternate = "true"
      document.head.appendChild(link)
    })

    let structuredData = document.querySelector<HTMLScriptElement>(
      "#periods-day-structured-data",
    )
    if (!structuredData) {
      structuredData = document.createElement("script")
      structuredData.id = "periods-day-structured-data"
      structuredData.type = "application/ld+json"
      document.head.appendChild(structuredData)
    }
    structuredData.textContent = JSON.stringify(pageMetadata.structuredData)
  }, [locale, page])

  useEffect(() => {
    const currentToday = startOfDay(new Date())
    if (dateToKey(currentToday) !== hydrationDateKeyRef.current) {
      setToday(currentToday)
      setCalendarMonth(currentToday)
    }

    const handleHashChange = () => {
      const nextData = decodeTrackerHash(window.location.hash)
      setData((currentData) =>
        currentData.intent === nextData.intent &&
        currentData.cycleLengthOverride === nextData.cycleLengthOverride &&
        currentData.bleedLengthOverride === nextData.bleedLengthOverride &&
        currentData.ovulationDayOverride === nextData.ovulationDayOverride &&
        currentData.dates.length === nextData.dates.length &&
        currentData.dates.every((date, index) => date === nextData.dates[index])
          ? currentData
          : nextData,
      )
    }
    const handlePopState = () => {
      const route = resolvePageRoute(window.location.pathname)
      setLocale(route?.locale ?? "en")
      setPage(route?.page ?? "tracker")
      handleHashChange()
    }
    handleHashChange()
    window.addEventListener("hashchange", handleHashChange)
    window.addEventListener("popstate", handlePopState)

    return () => {
      window.removeEventListener("hashchange", handleHashChange)
      window.removeEventListener("popstate", handlePopState)
    }
  }, [])

  useEffect(() => {
    let revealFrame = window.requestAnimationFrame(() => {
      revealFrame = window.requestAnimationFrame(() => setCalendarColorsReady(true))
    })

    return () => window.cancelAnimationFrame(revealFrame)
  }, [])

  useEffect(() => {
    let cancelled = false
    let idleCallbackId: number | undefined
    let fallbackTimerId: number | undefined
    let backgroundImage: HTMLImageElement | undefined

    const loadBackground = () => {
      backgroundImage = new Image()
      backgroundImage.decoding = "async"
      backgroundImage.fetchPriority = "low"
      backgroundImage.onload = () => {
        const revealBackground = () => {
          if (!cancelled) setBackgroundReady(true)
        }

        void backgroundImage?.decode().catch(() => undefined).then(revealBackground)
      }
      backgroundImage.src = "/og-raspberries.jpg"
    }

    if ("requestIdleCallback" in window) {
      idleCallbackId = window.requestIdleCallback(loadBackground, { timeout: 1200 })
    } else {
      fallbackTimerId = globalThis.setTimeout(loadBackground, 200)
    }

    return () => {
      cancelled = true
      backgroundImage?.removeAttribute("src")
      if (idleCallbackId !== undefined) window.cancelIdleCallback(idleCallbackId)
      if (fallbackTimerId !== undefined) globalThis.clearTimeout(fallbackTimerId)
    }
  }, [])

  useEffect(() => {
    const updateMobileRibbon = () => {
      if (mobileRibbonFrameRef.current) return
      mobileRibbonFrameRef.current = window.requestAnimationFrame(() => {
        mobileRibbonFrameRef.current = 0
        const nextVisibility = Boolean(
          estimate && !window.matchMedia("(min-width: 64rem)").matches && window.scrollY > 24,
        )
        if (nextVisibility === mobileRibbonVisibilityRef.current) return

        mobileRibbonVisibilityRef.current = nextVisibility
        setShowMobileRibbon(nextVisibility)
      })
    }

    updateMobileRibbon()
    window.addEventListener("scroll", updateMobileRibbon, { passive: true })
    window.addEventListener("resize", updateMobileRibbon)

    return () => {
      window.cancelAnimationFrame(mobileRibbonFrameRef.current)
      mobileRibbonFrameRef.current = 0
      window.removeEventListener("scroll", updateMobileRibbon)
      window.removeEventListener("resize", updateMobileRibbon)
    }
  }, [estimate])

  function commitData(nextData: TrackerData) {
    setData(nextData)
    writeTrackerData(nextData)
  }

  function navigateLocale(nextLocale: LocaleCode) {
    const url = new URL(window.location.href)
    url.pathname = getPagePath(nextLocale, page)
    window.history.pushState(null, "", url)
    setLocale(nextLocale)
    setLocalePromptDismissed(true)
  }

  function pageHref(id: PageId, targetLocale = locale) {
    return `${getPagePath(targetLocale, id)}${data.dates.length || data.intent !== "neutral" ? `#${encodeTrackerHash(data)}` : ""}`
  }

  function navigateToPage(event: React.MouseEvent<HTMLAnchorElement>, id: PageId) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    window.history.pushState(null, "", event.currentTarget.href)
    setPage(id)
    setReminderDialogOpen(false)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true })
        window.scrollTo({ top: 0, behavior: "auto" })
      })
    })
  }


  const formatDateRange = (start: Date, end: Date) => {
    // A range can wrap between dates, but never between a day and its month.
    const startLabel = dateFormatter.format(start).replace(/\s/g, "\u00a0")
    return dateToKey(start) === dateToKey(end)
      ? startLabel
      : `${startLabel} – ${dateFormatter.format(end).replace(/\s/g, "\u00a0")}`
  }

  const nextOvulation = estimate
    ? isBefore(estimate.ovulation, today)
      ? addDays(estimate.nextPeriod, estimate.baselineOvulationDay - 1)
      : estimate.ovulation
    : null
  const legendUsesCurrentCycle = estimate
    ? !isBefore(estimate.ovulation, today)
    : false
  const legendBleedingEnd = estimate
    ? legendUsesCurrentCycle
      ? estimate.bleedingEnd
      : addDays(estimate.nextPeriod, estimate.bleedLength - 1)
    : null
  const periodAfterLegendCycle = estimate
    ? legendUsesCurrentCycle
      ? estimate.nextPeriod
      : addDays(estimate.nextPeriod, estimate.baselineCycleLength)
    : null

  const goalMode =
    page === "period-calculator" || page === "body-planner"
      ? null
      : data.intent === "conceive"
        ? copy.goal.conceiveMode
        : data.intent === "avoid"
          ? copy.goal.avoidMode
          : null
  const fertilityLabel = estimate?.fertilityPercent != null
    ? interpolate(copy.planner.fertility, { percent: new Intl.NumberFormat(localeConfig.htmlLang, { style: "percent", maximumFractionDigits: 1 }).format(estimate.fertilityPercent / 100) })
    : "—"
  const fertileWindowLabel = goalMode?.fertileWindow ?? copy.tracker.fertileWindow
  const reminderWindow = useMemo(
    () => (estimate ? getNextReminderWindow(estimate, "neutral", addDays(estimate.bleedingEnd, 1)) : null),
    [estimate],
  )
  const selectedReminderWindow = useMemo(
    () =>
      estimate ? getNextReminderWindow(estimate, selectedReminderIntent, selectedReminderIntent === "neutral" ? addDays(estimate.bleedingEnd, 1) : today, reminderOffset, data) : null,
    [estimate, selectedReminderIntent, today, reminderOffset, data],
  )
  const selectedReminderCopy = copy.reminder[selectedReminderIntent]
  const selectedReminderTitle = copy.reminder.options[selectedReminderIntent]
  const cycleDateDetails = estimate
    ? [
        `${copy.tracker.nextPeriod}: ${dateFormatter.format(estimate.nextPeriod)}`,
        `${fertileWindowLabel}: ${formatDateRange(estimate.fertileStart, estimate.fertileEnd)}`,
        `${copy.calendar.ovulation}: ${dateFormatter.format(estimate.ovulation)}`,
        ...(estimate.isProjectedCycle ? [copy.tracker.projected] : []),
      ].join("\n")
    : ""

  function createReminderFile() {
    if (!selectedReminderWindow) return null
    const calendar = buildCalendarReminder({
      title: selectedReminderTitle,
      description: selectedReminderCopy.description,
      start: selectedReminderWindow.start,
      end: selectedReminderWindow.end,
      identifier: selectedReminderWindow.kind,
      link: window.location.href,
      linkLabel: copy.reminder.linkLabel,
    })
    return new File(
      [calendar],
      `periods-day-${selectedReminderWindow.kind}-${dateToKey(selectedReminderWindow.start)}.ics`,
      { type: "text/calendar" },
    )
  }

  function openReminderDialog() {
    setSelectedReminderIntent("neutral")
    setReminderOffset(0)
    setReminderDialogOpen(true)
  }

  function openGoogleCalendar() {
    if (!selectedReminderWindow) return

    const parameters = new URLSearchParams({
      action: "TEMPLATE",
      dates: `${dateToKey(selectedReminderWindow.start).replaceAll("-", "")}/${dateToKey(
        addDays(selectedReminderWindow.end, 1),
      ).replaceAll("-", "")}`,
      details: `${selectedReminderCopy.description}\n\n${copy.reminder.linkLabel}: ${window.location.href}`,
      text: selectedReminderTitle,
    })
    window.open(
      `https://calendar.google.com/calendar/render?${parameters.toString()}`,
      "_blank",
      "noopener,noreferrer",
    )
    setReminderDialogOpen(false)
  }

  function downloadReminder() {
    const file = createReminderFile()
    if (!file) return

    const objectUrl = URL.createObjectURL(file)
    const anchor = document.createElement("a")
    anchor.href = objectUrl
    anchor.download = file.name
    anchor.hidden = true
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    setReminderDialogOpen(false)
  }

  const canClear = Boolean(data.dates.length || data.cycleLengthOverride || data.bleedLengthOverride || data.ovulationDayOverride)
  const hasSharedData = canClear || data.intent !== "neutral"
  const cycleProgress = estimate
    ? estimate.cycleDay / estimate.cycleLength
    : 0

  return (
    <Direction.Provider dir={localeConfig.direction}>
    <TooltipProvider delayDuration={250} skipDelayDuration={0}>
      <div
        dir={localeConfig.direction}
        lang={localeConfig.htmlLang}
        className="raspberry-page-background min-h-svh overflow-x-clip text-foreground"
        data-background-ready={backgroundReady || undefined}
        data-page={page}
      >
        {showLocalePrompt && browserLocale && (
          <LocaleBanner
            page={page}
            suggestedLocale={browserLocale}
            onContinue={navigateLocale}
            onDismiss={() => setLocalePromptDismissed(true)}
          />
        )}

        <header className="sticky top-0 z-50 border-b border-foreground/8 bg-background/98">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2.5 px-3 sm:h-[60px] sm:px-4 lg:px-6">
            <div className="flex min-w-0 items-center">
              <a
                href={pageHref("tracker")}
                onClick={(event) => navigateToPage(event, "tracker")}
                aria-current={page === "tracker" ? "page" : undefined}
                className="block min-w-0 rounded-sm outline-none ring-ring/25 focus-visible:ring-4"
              >
                <p dir="ltr" className="font-heading font-medium text-lg leading-none tracking-[-0.04em] sm:text-xl">
                  periods.day
                </p>
                <p className="mt-0.5 truncate text-xs font-medium tracking-[0.025em] text-muted-foreground">
                  {copy.header.descriptor}
                </p>
              </a>
            </div>

            <div className="flex items-center gap-2">
              <label className="relative">
                <span className="sr-only">{copy.header.language}</span>
                <select
                  value={locale}
                  onChange={(event) => navigateLocale(event.target.value as LocaleCode)}
                  className="block h-9 w-[4.25rem] appearance-none rounded-md border border-foreground/12 bg-white/60 ps-3 pe-8 text-xs font-semibold tracking-wide text-transparent outline-none ring-ring/25 transition hover:bg-white focus:ring-4 [&>option]:text-foreground"
                  aria-label={copy.header.language}
                >
                  {SUPPORTED_LOCALES.map((localeCode) => (
                    <option value={localeCode} key={localeCode} lang={LOCALE_CONFIG[localeCode].htmlLang} dir={LOCALE_CONFIG[localeCode].direction}>
                      {LOCALE_CONFIG[localeCode].label}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-foreground">
                  {localeConfig.shortLabel}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                />
              </label>

              <ShareButton
                data={data}
                hasSharedData={hasSharedData}
                header={copy.header}
                metaTitle={copy.meta.title}
              />
            </div>
          </div>

          {showMobileRibbon && estimate && (
            <div
              className={cn(
                "absolute inset-x-0 top-full border-b border-foreground/10 bg-muted/98 shadow-[0_8px_18px_rgba(61,41,53,0.08)] lg:hidden",
                "cycle-ribbon-reveal",
              )}
              role="status"
            >
              <div className="mx-auto grid h-[3.25rem] max-w-[1280px] grid-cols-[0.85fr_1fr_1.15fr] items-center gap-2 px-3 py-1.5 sm:px-4 lg:px-6">
                <div className="flex min-w-0 items-center gap-2">
                  <CycleProgressRing
                    accent={cycleAccent}
                    ariaLabel={interpolate(copy.tracker.dayOf, {
                      day: calendarLocalization.formatNumber(estimate.cycleDay),
                      length: calendarLocalization.formatNumber(estimate.cycleLength),
                    })}
                    className="size-8"
                    innerInset={3}
                    progress={cycleProgress}
                    strokeWidth={9}
                  />
                  <InfoTooltip
                    className="w-full min-w-0"
                    description={copy.phases[estimate.phase].description}
                    label={interpolate(copy.tracker.phaseLabel, {
                      phase: copy.phases[estimate.phase].label,
                    })}
                    labelNode={
                      <PretextHeadline
                        as="span"
                        className="font-sans text-xs font-semibold leading-4 text-foreground"
                        fontFamily="inherit"
                        locale={localeConfig.htmlLang}
                        maxLines={2}
                        minFontSize={9}
                        text={interpolate(copy.tracker.phaseLabel, {
                          phase: copy.phases[estimate.phase].label,
                        })}
                        wrapperClassName="h-8 overflow-hidden"
                      />
                    }
                  />
                </div>
                <div className="min-w-0">
                  <InfoTooltip
                    className="w-full min-w-0"
                    description={copy.planner.fertilityTooltip}
                    label={fertilityLabel}
                    labelNode={
                      <PretextHeadline
                        as="span"
                        className="font-sans text-xs font-normal leading-4 text-foreground"
                        fontFamily="inherit"
                        locale={localeConfig.htmlLang}
                        maxLines={2}
                        minFontSize={9}
                        text={fertilityLabel}
                        wrapperClassName="h-8 overflow-hidden"
                      />
                    }
                  />
                </div>
                {reminderWindow && (
                  <button
                    type="button"
                    className="flex min-w-0 items-center gap-1.5 self-stretch rounded-md border border-muted-foreground/10 bg-muted/85 px-2 py-1 text-start text-xs leading-4 text-muted-foreground shadow-[0_1px_0_rgba(112,68,87,0.06)] transition-[background-color,border-color,transform] hover:border-muted-foreground/15 hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                    aria-label={`${copy.reminder.action}: ${copy.tracker.nextPeriod}, ${formatDateRange(reminderWindow.start, reminderWindow.end)}`}
                    onClick={openReminderDialog}
                  >
                    <CalendarPlus className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <PretextHeadline
                        as="span"
                        className="font-sans text-xs font-normal leading-4 text-muted-foreground"
                        fontFamily="inherit"
                        locale={localeConfig.htmlLang}
                        maxLines={1}
                        minFontSize={8}
                        text={copy.tracker.nextPeriod}
                        wrapperClassName="h-4 overflow-hidden"
                      />
                      <PretextHeadline
                        as="span"
                        className="font-sans text-xs font-semibold leading-4 text-foreground"
                        fontFamily="inherit"
                        locale={localeConfig.htmlLang}
                        maxLines={1}
                        minFontSize={8}
                        text={formatDateRange(reminderWindow.start, reminderWindow.end)}
                        wrapperClassName="h-4 overflow-hidden"
                      />
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </header>

        <div className="mx-auto min-h-svh w-[calc(100%-1rem)] bg-background sm:w-[calc(100%-2rem)] lg:w-[calc(100%-4rem)] xl:w-[calc(100%-8rem)] lg:max-w-[1360px] 2xl:w-[calc(100%-14rem)]">
        <main className="mx-auto max-w-[1280px] px-2 pb-8 pt-[0.3rem] focus:outline-none sm:px-6 sm:pt-[0.525rem] lg:px-8 lg:pb-12 lg:pt-3" tabIndex={-1}>
          <section className="mb-5 grid grid-cols-[8.4rem_minmax(0,1fr)] items-start gap-4 sm:grid-cols-[10.8rem_minmax(0,1fr)] lg:hidden">
            <div className="min-w-0 border-e border-foreground/10 pe-4 text-center">
              {estimate ? (
                <div>
                  <div className="flex h-8 items-center justify-center gap-1">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: cycleAccent }}
                    />
                    <InfoTooltip
                      className="min-w-0 flex-1 text-center"
                      description={copy.phases[estimate.phase].description}
                      label={copy.phases[estimate.phase].label}
                      labelNode={
                        <PretextHeadline
                          as="span"
                          className="font-heading font-normal text-sm leading-4 text-foreground"
                          locale={localeConfig.htmlLang}
                          maxLines={2}
                          minFontSize={12}
                          text={copy.phases[estimate.phase].label}
                        />
                      }
                    />
                  </div>
                  <CycleProgressRing
                    accent={cycleAccent}
                    ariaLabel={interpolate(copy.tracker.dayOf, {
                      day: calendarLocalization.formatNumber(estimate.cycleDay),
                      length: calendarLocalization.formatNumber(estimate.cycleLength),
                    })}
                    className="mx-auto mt-2 size-[76px]"
                    innerInset={5}
                    progress={cycleProgress}
                    strokeWidth={7}
                  >
                    <span className="font-heading font-normal text-2xl text-foreground">
                      {calendarLocalization.formatNumber(estimate.cycleDay)}
                    </span>
                  </CycleProgressRing>
                  <div className="mt-2 min-h-44">
                    <InfoTooltip
                      className="w-full min-w-0 text-center"
                      description={copy.planner.fertilityTooltip}
                      label={fertilityLabel}
                      labelNode={
                        <PretextHeadline
                          as="span"
                          className="font-sans text-xs font-semibold leading-4 text-foreground"
                          fontFamily="inherit"
                          locale={localeConfig.htmlLang}
                          maxLines={2}
                          minFontSize={9}
                          text={fertilityLabel}
                        />
                      }
                    />
                    {reminderWindow && (
                      <CalendarReminderControl
                        action={copy.reminder.action}
                        color={reminderColors.neutral}
                        className="mt-4 items-start text-start"
                        dateRange={formatDateRange(reminderWindow.start, reminderWindow.end)}
                        description={cycleDateDetails}
                        locale={localeConfig.htmlLang}
                        onClick={openReminderDialog}
                        title={copy.tracker.nextPeriod}
                      />
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div aria-hidden="true" className="h-8" />
                  <CycleProgressRing
                    accent="var(--input)"
                    ariaLabel={copy.tracker.emptyTitle}
                    className="mx-auto mt-2 size-[76px]"
                    innerInset={5}
                    progress={24 / 360}
                    strokeWidth={7}
                  >
                    <Droplets className="size-6 text-[var(--page-accent)]" />
                  </CycleProgressRing>
                  <p className="mt-2 min-h-44 font-heading font-normal text-base leading-5 text-foreground">
                    {copy.tracker.emptyTitle}
                  </p>
                </>
              )}
            </div>

            <div className="min-w-0 max-w-2xl">
              <PretextHeadline
                className="font-heading font-normal text-[2.15rem] leading-[1.08] tracking-[-0.035em] text-foreground"
                locale={localeConfig.htmlLang}
                maxLines={5}
                text={copy.hero.title}
              />
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{copy.hero.body}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-medium leading-4 text-foreground">
                {[copy.hero.noAccount, copy.hero.noStorage, copy.hero.oneLink].map((item) => (
                  <span className="flex min-w-0 items-start gap-1.5" key={item}>
                    <span className="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-[var(--page-soft)] text-[var(--page-accent)]">
                      <Check className="size-2.5" />
                    </span>
                    <span>{item}</span>
                  </span>
                ))}
                <a
                  className="flex min-w-0 items-start gap-1.5 underline-offset-2 hover:underline"
                  href={SOURCE_URL}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span className="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-[var(--page-soft)] text-[var(--page-accent)]">
                    <GithubMark className="size-2.5" />
                  </span>
                  <span>{copy.hero.openSource}</span>
                </a>
              </div>
            </div>
          </section>

          <section className="grid items-start gap-7 lg:grid-cols-[minmax(0,0.45fr)_minmax(0,1.55fr)] lg:gap-6 xl:gap-9">
            <div className="order-2 hidden min-w-0 pt-2 lg:order-1 lg:sticky lg:top-18 lg:block lg:pt-[0.45rem]">
              <PretextHeadline
                className="font-heading font-normal text-[clamp(1.4rem,2.5vw,2.6rem)] leading-[1.08] tracking-[-0.035em] text-foreground"
                locale={localeConfig.htmlLang}
                text={copy.hero.title}
                wrapperClassName="max-w-xl"
              />
              <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                {copy.hero.body}
              </p>

              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-sm text-foreground">
                {[copy.hero.noAccount, copy.hero.noStorage, copy.hero.oneLink].map((item) => (
                  <span className="inline-flex items-center gap-2" key={item}>
                    <span className="grid size-5 place-items-center rounded-full bg-[var(--page-soft)] text-[var(--page-accent)]">
                      <Check className="size-3" />
                    </span>
                    {item}
                  </span>
                ))}
                <a
                  className="inline-flex items-center gap-2 underline-offset-4 hover:underline"
                  href={SOURCE_URL}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span className="grid size-5 place-items-center rounded-full bg-[var(--page-soft)] text-[var(--page-accent)]">
                    <GithubMark className="size-3" />
                  </span>
                  {copy.hero.openSource}
                </a>
              </div>


            </div>

            <article className="order-1 min-w-0 py-5 lg:order-2 lg:pt-1.5">
              <div className="grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
                <section className="order-2 flex min-w-0 flex-col pt-3 lg:border-s lg:border-foreground/10 lg:ps-5 xl:ps-8 lg:pt-0">
                  <div className="hidden lg:block">
                    {/* The empty copy sizes this shared row even after the first entry. */}
                    <div className="grid min-h-36">
                      <div className={cn("col-start-1 row-start-1", estimate && "invisible")} aria-hidden={Boolean(estimate)}>
                        <PretextHeadline
                          as="h3"
                          className="font-heading font-normal text-3xl tracking-[-0.03em] text-foreground"
                          locale={localeConfig.htmlLang}
                          maxLines={3}
                          minFontSize={20}
                          text={copy.tracker.emptyTitle}
                        />
                        <p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">
                          {copy.tracker.emptyBody}
                        </p>
                      </div>
                      {estimate && (
                        <div className="col-start-1 row-start-1">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="size-3 shrink-0 rounded-full"
                              style={{ backgroundColor: cycleAccent }}
                            />
                            <h3 className="min-w-0 flex-1">
                              <InfoTooltip
                                className="w-full min-w-0"
                                description={copy.phases[estimate.phase].description}
                                label={interpolate(copy.tracker.currentPhase, {
                                  phase: copy.phases[estimate.phase].label,
                                })}
                                labelNode={
                                  <PretextHeadline
                                    as="span"
                                    className="font-heading font-normal text-3xl tracking-[-0.035em] text-foreground"
                                    locale={localeConfig.htmlLang}
                                    maxLines={2}
                                    minFontSize={20}
                                    text={interpolate(copy.tracker.currentPhase, {
                                      phase: copy.phases[estimate.phase].label,
                                    })}
                                  />
                                }
                              />
                            </h3>
                          </div>

                          <div className="mt-3 flex items-start gap-3">
                            <span
                              className="mt-1.5 h-6 w-1 shrink-0 rounded-full"
                              style={{ backgroundColor: cycleAccent }}
                              aria-hidden="true"
                            />
                            <InfoTooltip
                              className="min-w-0 flex-1"
                              description={copy.planner.fertilityTooltip}
                              label={fertilityLabel}
                              labelNode={
                                <PretextHeadline
                                  as="span"
                                  className="font-sans text-base font-semibold leading-6 text-foreground"
                                  fontFamily="inherit"
                                  locale={localeConfig.htmlLang}
                                  maxLines={2}
                                  minFontSize={14}
                                  text={fertilityLabel}
                                />
                              }
                            />
                          </div>

                        </div>
                      )}
                    </div>
                    <div className="mt-6 grid place-items-center">
                      <CycleProgressRing
                        accent={estimate ? cycleAccent : "var(--input)"}
                        ariaLabel={estimate ? interpolate(copy.tracker.dayOf, {
                          day: calendarLocalization.formatNumber(estimate.cycleDay),
                          length: calendarLocalization.formatNumber(estimate.cycleLength),
                        }) : copy.tracker.emptyTitle}
                        className="size-[158px]"
                        innerClassName="text-center"
                        innerInset={9}
                        progress={estimate ? cycleProgress : 24 / 360}
                        strokeWidth={6}
                      >
                        {estimate ? (
                          <div>
                            <p className="font-heading font-normal text-5xl tracking-[-0.05em] text-foreground">
                              {calendarLocalization.formatNumber(estimate.cycleDay)}
                            </p>
                            <p className="mt-1 text-xs font-medium text-muted-foreground">
                              {interpolate(copy.tracker.dayOf, {
                                day: calendarLocalization.formatNumber(estimate.cycleDay),
                                length: calendarLocalization.formatNumber(estimate.cycleLength),
                              })}
                            </p>
                          </div>
                        ) : <Droplets className="size-9 text-primary" />}
                      </CycleProgressRing>
                    </div>
                    <div className="mt-3 min-h-10">
                      {estimate && (
                        <PretextHeadline
                          as="p"
                          className="text-center font-sans text-sm font-medium leading-5 text-muted-foreground"
                          fontFamily="inherit"
                          locale={localeConfig.htmlLang}
                          maxLines={2}
                          text={interpolate(
                            estimate.phase === "menstrual"
                              ? copy.tracker.endOfBleeding
                              : copy.tracker.nextBleeding,
                            {
                              date: dateFormatter.format(
                                estimate.phase === "menstrual"
                                  ? estimate.bleedingEnd
                                  : estimate.nextPeriod,
                              ),
                            },
                          )}
                        />
                      )}
                    </div>
                    <div className="mt-4 min-h-14">
                      {reminderWindow && (
                        <CalendarReminderControl
                          action={copy.reminder.action}
                        color={reminderColors.neutral}
                          dateRange={formatDateRange(reminderWindow.start, reminderWindow.end)}
                          description={cycleDateDetails}
                          locale={localeConfig.htmlLang}
                          onClick={openReminderDialog}
                          title={copy.tracker.nextPeriod}
                        />
                      )}
                    </div>
                  </div>

                  <CycleHistoryChart
                    entries={cycleHistory}
                    cycleLength={rhythm.cycleLength}
                    enteredCycle={data.cycleLengthOverride !== undefined}
                    copy={copy}
                    locale={locale}
                    colors={intentTheme}
                  />

                  <div className="mt-3 grid grid-cols-3 gap-2 py-1">
                    <div className="flex min-w-0 flex-col justify-between">
                      <p className="text-xs font-medium leading-4 text-muted-foreground">
                        {copy.calendar.cycleLength}
                      </p>
                      <DurationEditor
                        label={copy.calendar.cycleLength}
                        locale={locale}
                        value={rhythm.cycleLength}
                        override={data.cycleLengthOverride}
                        min={18}
                        max={45}
                        copy={copy.planner}
                        onChange={(value) => commitData({ ...data, cycleLengthOverride: value })}
                      />
                    </div>
                    <div className="flex min-w-0 flex-col justify-between">
                      <p className="text-xs font-medium leading-4 text-muted-foreground">
                        {copy.calendar.bleedLength}
                      </p>
                      <DurationEditor
                        label={copy.calendar.bleedLength}
                        locale={locale}
                        value={bleeding.bleedLength}
                        override={data.bleedLengthOverride}
                        min={1}
                        max={10}
                        copy={copy.planner}
                        onChange={(value) => commitData({ ...data, bleedLengthOverride: value })}
                      />
                    </div>
                    <div className="flex min-w-0 flex-col justify-between">
                      <p className="text-xs font-medium leading-4 text-muted-foreground">
                        {copy.planner.ovulationDay}
                      </p>
                      <DurationEditor
                        label={copy.planner.ovulationDay}
                        locale={locale}
                        value={estimateOvulationDay(rhythm.cycleLength, data.ovulationDayOverride)}
                        displayValue={interpolate(copy.planner.cycleDay, {
                          day: calendarLocalization.formatNumber(estimateOvulationDay(rhythm.cycleLength, data.ovulationDayOverride)),
                        })}
                        override={data.ovulationDayOverride}
                        min={1}
                        max={rhythm.cycleLength}
                        copy={copy.planner}
                        onChange={(value) => commitData({ ...data, ovulationDayOverride: value })}
                      />
                    </div>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.calendar.bleedingLogged}: {formatDays(locale, data.dates.length)}</p>

                  {page !== "period-calculator" && page !== "body-planner" && (
                    <CycleGoalSelector
                      className="mt-4"
                      copy={copy.goal}
                      intent={data.intent}
                      locale={localeConfig.htmlLang}
                      onChange={(intent) => commitData({ ...data, intent })}
                    />
                  )}

                </section>

                <section className="order-1 mx-auto w-full min-w-0 max-w-[36rem] pb-7 lg:max-w-none lg:pb-0 lg:pe-5 xl:pe-8">
                  <div>
                    <div className="flex items-start gap-3">
                      <PretextHeadline
                        as="h3"
                        className="font-sans text-base font-semibold leading-6 text-foreground"
                        fontFamily="inherit"
                        locale={localeConfig.htmlLang}
                        maxLines={2}
                        minFontSize={14}
                        text={copy.calendar.title}
                        wrapperClassName="flex-1"
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{copy.calendar.instruction}</p>
                  </div>

                  <div style={calendarThemeStyle}>
                    <CycleCalendarContext.Provider value={cycleCalendarContext}>
                      <Calendar
                        mode="multiple"
                        navLayout="around"
                        selected={selectedDates}
                        onSelect={handleCalendarSelect}
                        fixedWeeks
                        month={calendarMonth}
                        onMonthChange={setCalendarMonth}
                        locale={localeConfig.dateLocale}
                        lang={localeConfig.htmlLang}
                        dir={localeConfig.direction}
                        formatters={calendarLocalization.formatters}
                        labels={calendarLocalization.labels}
                        showOutsideDays={false}
                        modifiers={calendarModifiers}
                        components={CYCLE_CALENDAR_COMPONENTS}
                        className="mt-4 w-full bg-transparent p-0 [--cell-size:2.5rem] sm:[--cell-size:2.7rem]"
                        classNames={CYCLE_CALENDAR_CLASS_NAMES}
                      />
                    </CycleCalendarContext.Provider>
                  </div>

                  <div className="mt-3 ms-auto grid w-fit grid-cols-2 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => commitData({ dates: [], intent: data.intent })}
                      className={cn("h-7 rounded-md bg-muted px-3 text-xs text-muted-foreground hover:bg-accent", !canClear && "invisible")}
                      aria-hidden={!canClear}
                      disabled={!canClear}
                      aria-label={copy.calendar.clear}
                    >
                      <X className="size-3.5" />
                      <span>{copy.calendar.clear}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCalendarMonth(today)}
                      className="h-7 rounded-md bg-muted px-3 text-xs text-muted-foreground hover:bg-accent"
                    >
                      <CalendarDays className="size-3.5" />
                      {copy.calendar.today}
                    </Button>
                  </div>

                  <div
                    className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm text-muted-foreground"
                  >
                    <CalendarLegendGroup
                      description={copy.phases.menstrual.description}
                      label={copy.calendar.periodLegend}
                      marker={
                        <span
                          aria-hidden="true"
                          className="flex size-2.5 shrink-0 overflow-hidden rounded-full"
                        >
                          <span className="h-full w-1/2 bg-[#b43f68]" />
                          <span className="h-full w-1/2 bg-[#edc5d3]" />
                        </span>
                      }
                      items={[
                        {
                          date: latestLoggedEpisode
                            ? formatDateRange(
                                latestLoggedEpisode.start,
                                latestLoggedEpisode.end,
                              )
                            : undefined,
                          label: copy.calendar.logged,
                          marker: (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full bg-[#b43f68]"
                            />
                          ),
                        },
                        {
                          date: estimate
                            ? formatDateRange(
                                estimate.nextPeriod,
                                addDays(
                                  estimate.nextPeriod,
                                  estimate.bleedLength - 1,
                                ),
                              )
                            : undefined,
                          label: copy.calendar.predictedPeriod,
                          marker: (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full bg-[#edc5d3]"
                            />
                          ),
                        },
                      ]}
                    />
                    <CalendarLegendGroup
                      description={copy.phases.follicular.description}
                      label={copy.phases.follicular.label}
                      marker={
                        <span
                          aria-hidden="true"
                          className="flex size-2.5 shrink-0 overflow-hidden rounded-full"
                        >
                          <span
                            className="h-full w-1/2"
                            style={{ backgroundColor: intentTheme.lowBackground }}
                          />
                          <span
                            className="h-full w-1/2"
                            style={{ backgroundColor: intentTheme.highBackground }}
                          />
                        </span>
                      }
                      items={(() => {
                        const lowStart = legendBleedingEnd
                          ? addDays(legendBleedingEnd, 1)
                          : null
                        const lowEnd = nextOvulation
                          ? addDays(nextOvulation, -6)
                          : null

                        return [
                          {
                            date:
                              lowStart && lowEnd && lowStart <= lowEnd
                                ? formatDateRange(lowStart, lowEnd)
                                : undefined,
                            marker: (
                              <span
                                aria-hidden="true"
                                className="size-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: intentTheme.lowBackground }}
                              />
                            ),
                          },
                          {
                            date: nextOvulation
                              ? formatDateRange(
                                  addDays(nextOvulation, -5),
                                  addDays(nextOvulation, -3),
                                )
                              : undefined,
                            marker: (
                              <span
                                aria-hidden="true"
                                className="size-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: intentTheme.highBackground }}
                              />
                            ),
                          },
                        ]
                      })()}
                    />
                    <CalendarLegendGroup
                      description={copy.phases.ovulatory.description}
                      label={copy.phases.ovulatory.label}
                      marker={
                        <span aria-hidden="true" className="flex shrink-0 items-center gap-1">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: intentTheme.highestBackground }}
                          />
                          <span
                            className="size-1.5 rounded-full"
                            style={{ backgroundColor: OVULATION_COLOR }}
                          />
                        </span>
                      }
                      items={[
                        {
                          date: nextOvulation
                            ? formatDateRange(
                                addDays(nextOvulation, -2),
                                nextOvulation,
                              )
                            : undefined,
                          marker: (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: intentTheme.highestBackground }}
                            />
                          ),
                        },
                        {
                          date: nextOvulation
                            ? dateFormatter.format(nextOvulation)
                            : undefined,
                          label: copy.calendar.ovulation,
                          marker: (
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: OVULATION_COLOR }}
                            />
                          ),
                        },
                      ]}
                    />
                    <CalendarLegendGroup
                      description={copy.phases.luteal.description}
                      label={copy.phases.luteal.label}
                      marker={
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: intentTheme.lowBackground }}
                        />
                      }
                      items={[
                        {
                          date: nextOvulation && periodAfterLegendCycle && isBefore(addDays(nextOvulation, 1), periodAfterLegendCycle)
                            ? formatDateRange(
                                addDays(nextOvulation, 1),
                                addDays(periodAfterLegendCycle, -1),
                              )
                            : undefined,
                          marker: (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: intentTheme.lowBackground }}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>

                </section>
              </div>
            </article>
          </section>

          <section className="deferred-section mt-14 sm:mt-20">
            <h2 className="font-heading font-normal text-3xl leading-[1.12] tracking-[-0.035em] text-foreground sm:text-4xl">
              {copy.howTo.title}
            </h2>
            <div className="mt-7 grid gap-7 sm:grid-cols-3 sm:gap-8">
              {copy.howTo.steps.map((step, index) => (
                <article key={step.title}>
                  <p className="text-xs font-semibold text-[var(--page-accent)]">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="mt-2 text-base font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="deferred-section mt-14 grid gap-5 rounded-lg bg-muted px-5 py-7 text-foreground sm:mt-20 sm:gap-8 sm:px-10 sm:py-10 lg:grid-cols-[0.95fr_1.05fr] lg:px-12">
            <div>
              <h2 className="flex max-w-lg items-start gap-3 font-heading font-normal text-3xl leading-[1.12] tracking-[-0.035em] sm:text-4xl">
                <LockKeyhole aria-hidden="true" className="mt-1 size-6 shrink-0 text-primary sm:size-7" />
                <span>{copy.privacy.title}</span>
              </h2>
            </div>
            <div className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>{copy.privacy.body}</p>
            </div>
          </section>

          <section className="deferred-section mt-14 grid gap-5 sm:mt-20 lg:grid-cols-[0.62fr_1.38fr] lg:gap-12">
            <h2 className="max-w-lg font-heading font-normal text-3xl leading-[1.12] tracking-[-0.035em] text-foreground sm:text-4xl">
              {copy.maker.title}
            </h2>
            <p className="max-w-3xl text-base leading-7 text-muted-foreground">
              {copy.maker.body}
            </p>
          </section>

          <section
            id="faq"
            className="deferred-section mt-16 grid gap-8 scroll-mt-28 sm:mt-20 lg:grid-cols-[0.62fr_1.38fr] lg:gap-12"
          >
            <div>
              <h2 className="max-w-lg font-heading font-normal text-3xl leading-[1.12] tracking-[-0.035em] text-foreground sm:text-4xl">
                {copy.faq.title}
              </h2>
            </div>

            <div className="border-t border-border">
              {copy.faq.items.map((item, index) => (
                <details
                  id={item.question === copy.planner.fertilityQuestion ? "fertility-method" : undefined}
                  className="group border-b border-border transition-colors"
                  key={item.question}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:hidden" />
                    <Minus aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground group-open:block" />
                  </summary>
                  <p className="max-w-3xl whitespace-pre-line pb-4 pe-7 text-sm leading-6 text-muted-foreground">
                    {item.answer}
                    {(item.sourceLabel || (page === "tracker" && index === 2)) && (
                      <>
                        {" "}
                        <a
                          href={item.sourceUrl ?? pageConfig.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline font-semibold text-[var(--page-accent)] underline underline-offset-4"
                        >
                          <span>{item.sourceLabel ?? copy.medical.link}</span>
                          <ArrowUpRight aria-hidden="true" className="ms-1 inline-block size-3.5 align-text-bottom" />
                        </a>
                      </>
                    )}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </main>

        <footer className="w-full bg-muted text-xs text-muted-foreground">
          <div className="mx-auto max-w-[1280px] px-2 pb-8 pt-2 sm:px-6 lg:px-8">
          <nav
            aria-label={page === "period-calculator" ? pageContent.pages[page].ui.navigation.title : pageContent.navigation.title}
            className="mb-6 pt-6"
          >
            <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm leading-5">
              {PAGE_IDS.map((id) => (
                <a
                  key={id}
                  href={pageHref(id)}
                  onClick={(event) => navigateToPage(event, id)}
                  aria-current={page === id ? "page" : undefined}
                  className="text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--page-accent)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--page-accent)]"
                >
                  {page === "period-calculator"
                    ? pageContent.pages[page].ui.navigation.labels[id]
                    : id === "tracker" ? pageContent.navigation.home : pageContent.pages[id].label}
                </a>
              ))}
            </div>
          </nav>
          {/* Real links, unlike the header select, so search engines can follow them. */}
          <nav aria-label={copy.header.language} className="mb-6 flex flex-wrap gap-x-4 gap-y-2 leading-5">
            {SUPPORTED_LOCALES.map((localeCode) => (
              <a
                key={localeCode}
                href={pageHref(page, localeCode)}
                hrefLang={LOCALE_CONFIG[localeCode].htmlLang}
                lang={LOCALE_CONFIG[localeCode].htmlLang}
                dir={LOCALE_CONFIG[localeCode].direction}
                aria-current={locale === localeCode ? "true" : undefined}
                className="transition-colors hover:text-[var(--page-accent)] aria-[current=true]:font-semibold aria-[current=true]:text-[var(--page-accent)]"
              >
                {LOCALE_CONFIG[localeCode].label}
              </a>
            ))}
          </nav>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>© {today.getFullYear()} periods.day</span>
            <span aria-hidden="true">·</span>
            <a
              className="inline-flex items-center gap-1.5 underline decoration-border underline-offset-4 transition-colors hover:text-[var(--page-accent)]"
              href={SOURCE_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              <GithubMark className="size-3.5" />
              GitHub
            </a>
          </p>
          </div>
        </footer>

        {reminderWindow && selectedReminderWindow && (
          <CalendarReminderDialog
            colors={reminderColors}
            copy={copy.reminder}
            dateRange={formatDateRange(
              selectedReminderWindow.start,
              selectedReminderWindow.end,
            )}
            dismissLabel={copy.reminder.dismiss}
            onDownload={downloadReminder}
            onGoogleCalendar={openGoogleCalendar}
            onOpenChange={setReminderDialogOpen}
            onReminderChange={(intent) => { setSelectedReminderIntent(intent); setReminderOffset(0) }}
            windowNavigation={
              <div className="mt-4 flex items-center justify-between gap-3">
                <Button variant="ghost" size="icon" disabled={reminderOffset === 0} aria-label={copy.planner.previousWindow} onClick={() => setReminderOffset((offset) => Math.max(0, offset - 1))}><ChevronLeft className="size-5 rtl:rotate-180" /></Button>
                <span className="text-sm" aria-live="polite">{reminderOffset === 0 ? copy.planner.thisWindow : reminderOffset === 1 ? copy.planner.nextWindow : interpolate(copy.planner.laterWindow, { count: calendarLocalization.formatNumber(reminderOffset) })}</span>
                <Button variant="ghost" size="icon" disabled={reminderOffset >= 36} aria-label={copy.planner.nextWindow} onClick={() => setReminderOffset((offset) => Math.min(36, offset + 1))}><ChevronRight className="size-5 rtl:rotate-180" /></Button>
              </div>
            }
            open={reminderDialogOpen}
            selectedReminder={selectedReminderIntent}
          />
        )}
        </div>
      </div>
    </TooltipProvider>
    </Direction.Provider>
  )
}

export default App
