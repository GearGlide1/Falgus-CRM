import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { t, useLanguage } from '../i18n';
import { formatDateShort, todayIST } from '../utils/format';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseYMD(value?: string): { year: number; month: number; day: number } | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m - 1, day: d };
}

function toYMD(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildCalendarCells(year: number, month: number) {
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: { ymd: string; day: number; inMonth: boolean }[] = [];

  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const prevDate = new Date(year, month - 1, daysInPrevMonth - i);
    cells.push({
      ymd: toYMD(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day: prevDate.getDate(),
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ ymd: toYMD(year, month, d), day: d, inMonth: true });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    const nextDate = new Date(year, month + 1, nextDay++);
    cells.push({
      ymd: toYMD(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
      day: nextDate.getDate(),
      inMonth: false,
    });
  }

  return cells;
}

export function DatePicker({
  id,
  name,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder,
  activityDates,
  ariaLabel,
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  activityDates?: Set<string>;
  ariaLabel?: string;
}) {
  const lang = useLanguage();
  const autoId = useId();
  const inputId = id || autoId;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  void lang;

  const today = useMemo(() => todayIST(), []);
  const initialParsed = parseYMD(value) || parseYMD(today)!;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month);
  const [mobileOverlay, setMobileOverlay] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 480) {
        setMobileOverlay(true);
        return;
      }
      setMobileOverlay(false);
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const popW = Math.min(340, vw - 24);
      const popH = 388;

      let left = rect.left;
      if (left + popW > vw - 12) {
        left = vw - popW - 12;
      }
      if (left < 12) left = 12;

      let top = rect.bottom + 8;
      if (top + popH > vh - 12 && rect.top - popH - 8 >= 12) {
        top = rect.top - popH - 8;
      } else if (top + popH > vh - 12) {
        top = Math.max(12, vh - popH - 12);
      }

      setCoords({ top, left });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !popoverRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);

  function isDisabled(ymd: string): boolean {
    if (min && ymd < min) return true;
    if (max && ymd > max) return true;
    return false;
  }

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDate(ymd: string) {
    if (isDisabled(ymd)) return;
    onChange(ymd);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleClear() {
    onChange('');
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleToday() {
    const p = parseYMD(today)!;
    setViewYear(p.year);
    setViewMonth(p.month);
    if (!isDisabled(today)) {
      onChange(today);
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  const displayLabel = value ? formatDateShort(value) : placeholder || t('Select date');

  const calendarCard = (
    <div
      ref={popoverRef}
      className={`cal-popover ${mobileOverlay ? 'cal-popover-modal' : ''}`}
      style={mobileOverlay ? undefined : { top: coords.top, left: coords.left }}
      role="dialog"
      aria-modal={mobileOverlay}
      aria-label={`${t(MONTHS[viewMonth])} ${viewYear}`}
    >
      <div className="cal-header">
        <button
          type="button"
          className="cal-nav-btn"
          onClick={prevMonth}
          aria-label={t('Previous month')}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
        </button>
        <div className="cal-month-title">
          {t(MONTHS[viewMonth])}, {viewYear}
        </div>
        <button
          type="button"
          className="cal-nav-btn"
          onClick={nextMonth}
          aria-label={t('Next month')}
        >
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="cal-weekdays" role="row">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="cal-weekday" role="columnheader">
            {t(wd)}
          </div>
        ))}
      </div>

      <div className="cal-grid" role="grid">
        {cells.map((cell) => {
          const selected = cell.ymd === value;
          const isToday = cell.ymd === today;
          const cellDisabled = isDisabled(cell.ymd);
          const hasActivity = Boolean(activityDates?.has(cell.ymd));
          const classes = [
            'cal-day',
            !cell.inMonth ? 'cal-day-outside' : '',
            isToday ? 'cal-day-today' : '',
            selected ? 'cal-day-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={cell.ymd}
              type="button"
              className={classes}
              disabled={cellDisabled}
              aria-label={`${formatDateShort(cell.ymd)}${isToday ? ` (${t('Today')})` : ''}`}
              aria-pressed={selected}
              onClick={() => selectDate(cell.ymd)}
            >
              <span className="cal-day-num">{cell.day}</span>
              {hasActivity && <span className="cal-day-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div className="cal-footer">
        <button type="button" className="cal-footer-btn" onClick={handleClear}>
          {t('Clear')}
        </button>
        <button
          type="button"
          className="cal-footer-btn"
          disabled={isDisabled(today)}
          onClick={handleToday}
        >
          {t('Today')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="cal-field">
      {name && (
        <input
          type="text"
          name={name}
          value={value}
          required={required}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden="true"
          className="cal-hidden-input"
        />
      )}
      <button
        ref={triggerRef}
        id={inputId}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel || t('Open calendar')}
        className={`cal-trigger ${!value ? 'cal-trigger-empty' : ''}`}
        onClick={() => {
          setOpen((prev) => {
            if (!prev) {
              const p = parseYMD(value) || parseYMD(today)!;
              setViewYear(p.year);
              setViewMonth(p.month);
            }
            return !prev;
          });
        }}
      >
        <span className="cal-trigger-text tabular">{displayLabel}</span>
        <Calendar size={18} strokeWidth={1.75} className="cal-trigger-icon" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          mobileOverlay ? (
            <div
              className="cal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              {calendarCard}
            </div>
          ) : (
            calendarCard
          ),
          document.body,
        )}
    </div>
  );
}
