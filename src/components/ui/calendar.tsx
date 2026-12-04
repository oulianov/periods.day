"use client"

import * as React from "react"
import { setYear as withYear } from "date-fns"
import {
  DayPicker,
  getDefaultClassNames,
  useDayPicker,
  type ChevronProps,
  type DayButton,
  type Locale,
  type MonthCaptionProps,
  type RootProps,
  type WeekNumberProps,
} from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon } from "lucide-react"

const defaultClassNames = getDefaultClassNames()

function CalendarMonthCaption({ calendarMonth, displayIndex: _displayIndex, children: _children, ...props }: MonthCaptionProps) {
  const { goToMonth, dayPickerProps, formatters, labels } = useDayPicker()
  const date = calendarMonth.date
  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState<"months" | "years">("months")
  const [year, setYear] = React.useState(date.getFullYear())
  const [decade, setDecade] = React.useState(Math.floor(date.getFullYear() / 10) * 10)
  const gridRef = React.useRef<HTMLDivElement>(null)
  const firstYear = dayPickerProps.startMonth?.getFullYear() ?? 1
  const lastYear = dayPickerProps.endMonth?.getFullYear() ?? 9999
  const options = view === "months"
    ? Array.from({ length: 12 }, (_, month) => withYear(new Date(2000, month, 1), year))
    : Array.from({ length: 10 }, (_, index) => withYear(new Date(2000, 0, 1), decade + index))

  React.useEffect(() => {
    if (open) {
      const grid = gridRef.current
      const target = grid?.querySelector<HTMLButtonElement>("[data-focus-target=true]:not(:disabled)")
        ?? grid?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      target?.focus()
    }
  }, [open, view, year])

  return (
    <div {...props}>
      <Popover open={open} onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setYear(date.getFullYear())
          setDecade(Math.floor(date.getFullYear() / 10) * 10)
          setView("months")
        }
        setOpen(nextOpen)
      }}>
        <PopoverTrigger asChild>
          <Button variant="ghost" disabled={dayPickerProps.disableNavigation} className="h-full px-3 font-medium">
            {formatters.formatCaption(date)}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          dir={dayPickerProps.dir}
          aria-label={view === "months" ? labels.labelMonthDropdown() : labels.labelYearDropdown()}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            gridRef.current?.querySelector<HTMLButtonElement>("[data-focus-target=true]:not(:disabled)")?.focus()
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              className={cn("size-10", view === "months" && "invisible")}
              disabled={view === "months" || decade <= firstYear}
              aria-label={[decade - 10, decade - 1].map((value) => formatters.formatYearDropdown(withYear(date, value))).join(" – ")}
              onClick={() => setDecade(decade - 10)}
            >
              <ChevronLeftIcon className="rtl:rotate-180" />
            </Button>
            <Button
              variant="ghost"
              className="h-10 px-5 font-semibold"
              aria-label={view === "months" ? `${labels.labelYearDropdown()} : ${formatters.formatYearDropdown(withYear(date, year))}` : labels.labelMonthDropdown()}
              aria-expanded={view === "years"}
              onClick={() => {
                setDecade(Math.floor(year / 10) * 10)
                setView(view === "months" ? "years" : "months")
              }}
            >
              {view === "months"
                ? formatters.formatYearDropdown(withYear(date, year))
                : [decade, decade + 9].map((value) => formatters.formatYearDropdown(withYear(date, value))).join(" – ")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn("size-10", view === "months" && "invisible")}
              disabled={view === "months" || decade + 9 >= lastYear}
              aria-label={[decade + 10, decade + 19].map((value) => formatters.formatYearDropdown(withYear(date, value))).join(" – ")}
              onClick={() => setDecade(decade + 10)}
            >
              <ChevronRightIcon className="rtl:rotate-180" />
            </Button>
          </div>
          <div
            ref={gridRef}
            role="group"
            aria-label={view === "months" ? labels.labelMonthDropdown() : labels.labelYearDropdown()}
            className="grid h-49 grid-cols-3 auto-rows-[2.75rem] gap-1 overflow-y-auto p-1"
            onKeyDown={(event) => {
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"))
              const index = buttons.indexOf(event.target as HTMLButtonElement)
              const rtl = dayPickerProps.dir === "rtl"
              const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 3, ArrowUp: -3 }[event.key]
              if (index < 0 || (step === undefined && event.key !== "Home" && event.key !== "End")) return
              event.preventDefault()
              let next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : index + step!
              while (buttons[next]?.disabled) next += event.key === "End" || (step ?? 1) < 0 ? -1 : 1
              buttons[next]?.focus()
            }}
          >
            {options.map((option) => {
              const selected = view === "months"
                ? option.getFullYear() === date.getFullYear() && option.getMonth() === date.getMonth()
                : option.getFullYear() === year
              const disabled = option.getFullYear() < firstYear || option.getFullYear() > lastYear || (view === "months" && (
                (dayPickerProps.startMonth !== undefined && option < new Date(firstYear, dayPickerProps.startMonth.getMonth(), 1)) ||
                (dayPickerProps.endMonth !== undefined && option > new Date(lastYear, dayPickerProps.endMonth.getMonth(), 1))
              ))
              return (
                <Button
                  key={option.getTime()}
                  variant={selected ? "default" : "ghost"}
                  className="h-11 min-w-0 whitespace-normal px-1 text-sm"
                  aria-pressed={selected}
                  data-focus-target={view === "months" ? option.getMonth() === date.getMonth() : selected}
                  disabled={disabled}
                  onClick={() => {
                    if (view === "years") {
                      setYear(option.getFullYear())
                      setView("months")
                    } else {
                      goToMonth(option)
                      setOpen(false)
                    }
                  }}
                >
                  {view === "months" ? formatters.formatMonthDropdown(option) : formatters.formatYearDropdown(option)}
                </Button>
              )
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

function CalendarRoot({ className, rootRef, ...props }: RootProps) {
  return (
    <div
      data-slot="calendar"
      ref={rootRef}
      className={cn(className)}
      {...props}
    />
  )
}

function CalendarChevron({
  className,
  orientation,
  ...props
}: ChevronProps) {
  if (orientation === "left") {
    return <ChevronLeftIcon className={cn("size-4", className)} {...props} />
  }

  if (orientation === "right") {
    return <ChevronRightIcon className={cn("size-4", className)} {...props} />
  }

  return <ChevronDownIcon className={cn("size-4", className)} {...props} />
}

function CalendarWeekNumber({ children, ...props }: WeekNumberProps) {
  return (
    <td {...props}>
      <div className="flex size-(--cell-size) items-center justify-center text-center">
        {children}
      </div>
    </td>
  )
}

function CalendarComponent({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  navLayout,
  buttonVariant = "ghost",
  locale,
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const resolvedFormatters = React.useMemo(
    () => ({
      formatMonthDropdown: (date: Date) =>
        date.toLocaleString(locale?.code, { month: "short" }),
      ...formatters,
    }),
    [formatters, locale?.code],
  )
  const resolvedClassNames = React.useMemo(
    () => ({
      root: cn("w-fit", defaultClassNames.root),
      months: cn(
        "relative flex flex-col gap-4 md:flex-row",
        defaultClassNames.months,
      ),
      month: cn("relative flex w-full flex-col gap-4", defaultClassNames.month),
      nav: cn(
        "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
        defaultClassNames.nav,
      ),
      button_previous: cn(
        buttonVariants({ variant: buttonVariant }),
        "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
        navLayout === "around" && "absolute start-0 top-0",
        defaultClassNames.button_previous,
      ),
      button_next: cn(
        buttonVariants({ variant: buttonVariant }),
        "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
        navLayout === "around" && "absolute end-0 top-0",
        defaultClassNames.button_next,
      ),
      month_caption: cn(
        "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
        defaultClassNames.month_caption,
      ),
      dropdowns: cn(
        "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
        defaultClassNames.dropdowns,
      ),
      dropdown_root: cn(
        "relative rounded-(--cell-radius)",
        defaultClassNames.dropdown_root,
      ),
      dropdown: cn(
        "absolute inset-0 bg-popover opacity-0",
        defaultClassNames.dropdown,
      ),
      caption_label: cn(
        "font-medium select-none",
        captionLayout === "label"
          ? "text-sm"
          : "flex items-center gap-1 rounded-(--cell-radius) text-sm [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
        defaultClassNames.caption_label,
      ),
      month_grid: cn("w-full border-collapse", defaultClassNames.month_grid),
      weekdays: cn("flex", defaultClassNames.weekdays),
      weekday: cn(
        "flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none",
        defaultClassNames.weekday,
      ),
      week: cn("mt-2 flex w-full", defaultClassNames.week),
      week_number_header: cn(
        "w-(--cell-size) select-none",
        defaultClassNames.week_number_header,
      ),
      week_number: cn(
        "text-[0.8rem] text-muted-foreground select-none",
        defaultClassNames.week_number,
      ),
      day: cn(
        "group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius)",
        props.showWeekNumber
          ? "[&:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)"
          : "[&:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
        defaultClassNames.day,
      ),
      range_start: cn(
        "relative isolate z-0 rounded-l-(--cell-radius) bg-muted after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-muted",
        defaultClassNames.range_start,
      ),
      range_middle: cn("rounded-none", defaultClassNames.range_middle),
      range_end: cn(
        "relative isolate z-0 rounded-r-(--cell-radius) bg-muted after:absolute after:inset-y-0 after:left-0 after:w-4 after:bg-muted",
        defaultClassNames.range_end,
      ),
      today: cn(
        "rounded-(--cell-radius) bg-muted text-foreground data-[selected=true]:rounded-none",
        defaultClassNames.today,
      ),
      outside: cn(
        "text-muted-foreground aria-selected:text-muted-foreground",
        defaultClassNames.outside,
      ),
      disabled: cn(
        "text-muted-foreground opacity-50",
        defaultClassNames.disabled,
      ),
      hidden: cn("invisible", defaultClassNames.hidden),
      ...classNames,
    }),
    [buttonVariant, captionLayout, navLayout, classNames, props.showWeekNumber],
  )
  const resolvedComponents = React.useMemo(
    () => ({
      Root: CalendarRoot,
      MonthCaption: CalendarMonthCaption,
      Chevron: CalendarChevron,
      DayButton: (dayButtonProps: React.ComponentProps<typeof DayButton>) => (
        <CalendarDayButton locale={locale} {...dayButtonProps} />
      ),
      WeekNumber: CalendarWeekNumber,
      ...components,
    }),
    [components, locale],
  )

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "group/calendar bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className
      )}
      captionLayout={captionLayout}
      navLayout={navLayout}
      locale={locale}
      formatters={resolvedFormatters}
      classNames={resolvedClassNames}
      components={resolvedComponents}
      {...props}
    />
  )
}

const Calendar = React.memo(CalendarComponent)
Calendar.displayName = "Calendar"

function CalendarDayButton({
  className,
  day,
  modifiers,
  locale,
  ...props
}: React.ComponentProps<typeof DayButton> & { locale?: Partial<Locale> }) {
  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-muted data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-foreground [&>span]:text-xs [&>span]:opacity-70",
        defaultClassNames.day,
        className
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
