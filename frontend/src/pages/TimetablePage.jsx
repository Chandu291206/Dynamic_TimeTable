import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FacultyDetailsDialog from '../components/FacultyDetailsDialog.jsx'
import TimetableGrid from '../components/TimetableGrid.jsx'
import TimetableSkeleton from '../components/TimetableSkeleton.jsx'
import WeeklyTimetableGrid from '../components/WeeklyTimetableGrid.jsx'
import { useToast } from '../components/Toast.jsx'
import useTimetable from '../hooks/useTimetable.js'
import useWeeklyTimetable from '../hooks/useWeeklyTimetable.js'
import { clearDefaultClassId, getDefaultClassId, setDefaultClassId } from '../utils/defaultClass.js'
import { istNowMinutes, todayIst } from '../utils/dates.js'
import { formatRoom } from '../utils/roomUtils.js'

function toMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return -1
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function formatDay(date) {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

function formatWeekRange(startStr, endStr) {
  if (!startStr || !endStr) return ''
  try {
    const start = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(`${startStr}T12:00:00`))
    const end = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${endStr}T12:00:00`))
    return `Week of ${start} – ${end}`
  } catch {
    return `${startStr} to ${endStr}`
  }
}

function shiftDate(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00`)
  d.setDate(d.getDate() + days)
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 10)
}

function isCurrentWeek(startStr, endStr) {
  const today = todayIst()
  return startStr && endStr && today >= startStr && today <= endStr
}

export default function TimetablePage() {
  const { classId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawView = searchParams.get('view')
  const rawDate = searchParams.get('date')
  const viewMode = rawView === 'week' ? 'week' : 'day'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate || '') ? rawDate : todayIst()

  const setViewMode = (nextView) => {
    setSearchParams({ view: nextView, date }, { replace: true })
  }

  const setDate = (nextOrUpdater) => {
    const nextDate = typeof nextOrUpdater === 'function' ? nextOrUpdater(date) : nextOrUpdater
    if (nextDate) {
      setSearchParams({ view: viewMode, date: nextDate }, { replace: true })
    }
  }

  const [nowMin, setNowMin] = useState(() => istNowMinutes())
  useEffect(() => {
    const timer = setInterval(() => setNowMin(istNowMinutes()), 30000)
    return () => clearInterval(timer)
  }, [])

  const [selectedSlot, setSelectedSlot] = useState(null)
  const [selectedSlotDay, setSelectedSlotDay] = useState('')
  const [defaultClassId, setDefaultClassState] = useState(() => getDefaultClassId())
  const toast = useToast()
  const triggerRef = useRef(null)

  const isDefaultClass = Boolean(defaultClassId && classId && String(defaultClassId) === String(classId))

  const handleToggleDefault = () => {
    if (isDefaultClass) {
      clearDefaultClassId()
      setDefaultClassState(null)
      toast.info('Default class cleared')
    } else if (classId) {
      setDefaultClassId(classId)
      setDefaultClassState(String(classId))
      toast.success('Marked as your default class')
    }
  }

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/timetables')
    }
  }

  const daily = useTimetable(viewMode === 'day' ? classId : null, date)
  const weekly = useWeeklyTimetable(viewMode === 'week' ? classId : null, date)

  const activeStatus = viewMode === 'day' ? daily.status : weekly.status
  const activeRetry = viewMode === 'day' ? daily.retry : weekly.retry
  const classLabel = (viewMode === 'day' ? daily.data?.class?.label : weekly.data?.class?.label) || 'Class timetable'

  useEffect(() => {
    document.title = `${classLabel} · Timetable`
  }, [classLabel])

  const lastUpdatedLabel = activeStatus === 'ready'
    ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date())
    : null

  const currentToday = todayIst()
  const isToday = date === currentToday
  const dayLabel = formatDay(date)
  const isSunday = new Date(`${date}T12:00:00`).getDay() === 0

  const weekRangeLabel = formatWeekRange(weekly.data?.weekStart, weekly.data?.weekEnd)
  const isThisWeek = isCurrentWeek(weekly.data?.weekStart, weekly.data?.weekEnd)

  const totalWeeklySessions = weekly.data?.days?.reduce((acc, d) => acc + (d.slots?.length || 0), 0) || 0
  const hasWeeklyOverrides = weekly.data?.days?.some((d) => d.slots?.some((s) => s.isOverride)) || false

  const openDetails = (slot, dayOverride) => {
    triggerRef.current = document.activeElement
    setSelectedSlot(slot)
    setSelectedSlotDay(dayOverride || dayLabel)
  }

  return (
    <section className={`timetable-page ${viewMode === 'week' ? 'timetable-page--week' : ''}`} aria-labelledby="timetable-heading">
      <div className={`timetable-wrap ${viewMode === 'week' ? 'timetable-wrap--week' : ''}`}>
        <div className="timetable-top-bar">
          <button type="button" className="back-link" onClick={handleBack} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            ← Back
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleToggleDefault}
              aria-pressed={isDefaultClass}
              title={isDefaultClass ? 'Remove as default startup class' : 'Open this class automatically next time'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '3px',
                border: isDefaultClass ? '1px solid #d97706' : '1px solid #cbbda8',
                background: isDefaultClass ? '#fef3c7' : '#ffffff',
                color: isDefaultClass ? '#92400e' : '#3d362e',
                fontWeight: 600,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              <span aria-hidden="true" style={{ fontSize: '1rem', color: isDefaultClass ? '#d97706' : '#8c8070' }}>
                {isDefaultClass ? '★' : '☆'}
              </span>
              <span>{isDefaultClass ? 'Default class' : 'Mark as default'}</span>
            </button>

            <div className="view-mode-toggle" role="tablist" aria-label="Timetable view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'day'}
              className={`view-mode-btn ${viewMode === 'day' ? 'is-active' : ''}`}
              onClick={() => setViewMode('day')}
            >
              Day view
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'week'}
              className={`view-mode-btn ${viewMode === 'week' ? 'is-active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              Entire week
            </button>
            </div>
          </div>
        </div>

        <header className="timetable-header timetable-header-sticky">
          <div className="timetable-title-group">
            <div className="timetable-meta-badges">
              <span className="kicker">
                {viewMode === 'day' ? 'Daily schedule' : 'Weekly schedule'}
              </span>
              {viewMode === 'day' && isToday && <span className="today-badge">Today</span>}
              {viewMode === 'week' && isThisWeek && <span className="today-badge">This week</span>}
            </div>
            <h1 id="timetable-heading">{classLabel}</h1>
            <p className="weekday-display">
              {viewMode === 'day' ? dayLabel : weekRangeLabel || 'Full week schedule'}
            </p>
          </div>

          <div className="timetable-controls">
            <div className="date-nav-buttons">
              <button
                type="button"
                className="date-nav-btn"
                onClick={() => setDate((curr) => shiftDate(curr, viewMode === 'day' ? -1 : -7))}
                title={viewMode === 'day' ? 'Previous day' : 'Previous week'}
                aria-label={viewMode === 'day' ? 'Previous day' : 'Previous week'}
              >
                ‹
              </button>
              {viewMode === 'day' && !isToday && (
                <button
                  type="button"
                  className="today-shortcut-btn"
                  onClick={() => setDate(todayIst())}
                  title="Jump to today's schedule"
                >
                  Today
                </button>
              )}
              {viewMode === 'week' && !isThisWeek && (
                <button
                  type="button"
                  className="today-shortcut-btn"
                  onClick={() => setDate(todayIst())}
                  title="Jump to current week"
                >
                  This week
                </button>
              )}
              <button
                type="button"
                className="date-nav-btn"
                onClick={() => setDate((curr) => shiftDate(curr, viewMode === 'day' ? 1 : 7))}
                title={viewMode === 'day' ? 'Next day' : 'Next week'}
                aria-label={viewMode === 'day' ? 'Next day' : 'Next week'}
              >
                ›
              </button>
            </div>

            <label className="date-field">
              <span>{viewMode === 'day' ? 'Schedule date' : 'Reference date'}</span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => {
                  if (event.target.value) {
                    setDate(event.target.value)
                  }
                }}
              />
            </label>
          </div>
        </header>

        {activeStatus === 'loading' && <TimetableSkeleton rows={5} />}

        {activeStatus === 'error' && (
          <div className="schedule-state schedule-error" role="alert">
            <p className="kicker">Connection error</p>
            <h2>The timetable could not be reached.</h2>
            <p>Check your network connection and try again.</p>
            <button type="button" className="button" onClick={activeRetry}>
              Retry loading
            </button>
          </div>
        )}

        {activeStatus === 'notFound' && (
          <div className="schedule-state">
            <p className="kicker">Class unavailable</p>
            <h2>We couldn’t find this class.</h2>
            <p>
              The link may be out of date. Return to the class list and choose a
              published timetable.
            </p>
            <Link className="button" to="/">
              Browse classes
            </Link>
          </div>
        )}

        {/* DAY VIEW CONTENT */}
        {viewMode === 'day' && activeStatus === 'ready' && (isSunday || daily.data.slots.length === 0) && (
          <div className="schedule-state schedule-empty">
            <div className="empty-state-badge" aria-hidden="true">
              {isSunday ? '☀' : '📅'}
            </div>
            <p className="kicker">{isSunday ? 'Sunday' : 'No sessions listed'}</p>
            <h2>{isSunday ? 'No teaching is scheduled today.' : 'The day is clear.'}</h2>
            <p>
              {isSunday
                ? 'Academic timetable runs Monday through Saturday. Look ahead or toggle to Entire Week to view scheduled classes.'
                : 'No recurring or override sessions have been scheduled for this date. Check another date or switch to Entire Week.'}
            </p>
            <div className="empty-state-actions">
              {isSunday ? (
                <button
                  type="button"
                  className="button"
                  onClick={() => setDate((curr) => shiftDate(curr, 1))}
                >
                  View Monday schedule →
                </button>
              ) : (
                <button
                  type="button"
                  className="button"
                  onClick={() => setViewMode('week')}
                >
                  View entire week →
                </button>
              )}
              <Link className="button button--secondary" to="/">
                Choose another class
              </Link>
            </div>
          </div>
        )}

        {viewMode === 'day' && activeStatus === 'ready' && !isSunday && daily.data.slots.length > 0 && (() => {
          const slots = daily.data.slots
          const isBreak = (s) => Boolean(s.isBreak || s.subject?.isBreak || s.subject?.code === 'LUNCH')
          const nowSlot = isToday
            ? slots.find((s) => {
                const start = toMinutes(s.startTime)
                const end = toMinutes(s.endTime)
                return start !== -1 && end !== -1 && nowMin >= start && nowMin < end
              })
            : null
          const nextSlot = isToday
            ? slots.find((s) => !isBreak(s) && toMinutes(s.startTime) > nowMin)
            : null

          return (
            <>
              {isToday && (nowSlot || nextSlot) && (
                <div className="now-next-card" role="region" aria-label="Current and upcoming class">
                  {nowSlot && (
                    <div className="now-next-item is-now">
                      <span className="now-next-badge">Now · {toMinutes(nowSlot.endTime) - nowMin} min left</span>
                      <strong>{isBreak(nowSlot) ? 'Lunch Break' : (nowSlot.subject?.name || nowSlot.subject?.code || 'Class')}</strong>
                      {!isBreak(nowSlot) && (
                        <span className="now-next-meta">
                          {formatRoom(nowSlot.room, 'TBA')} · {nowSlot.startTime}–{nowSlot.endTime}
                        </span>
                      )}
                    </div>
                  )}
                  {nextSlot && (
                    <div className="now-next-item is-next">
                      <span className="now-next-badge is-next">
                        Next · in {toMinutes(nextSlot.startTime) - nowMin} min
                      </span>
                      <strong>{nextSlot.subject?.name || nextSlot.subject?.code || 'Class'}</strong>
                      <span className="now-next-meta">
                        {formatRoom(nextSlot.room, 'TBA')} · {nextSlot.startTime}–{nextSlot.endTime}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="schedule-summary-bar">
                <p className="schedule-count">
                  <b>{slots.length}</b>{' '}
                  {slots.length === 1 ? 'session' : 'sessions'} in order of start time{' '}
                  <span aria-hidden="true">·</span> Click any session for faculty profile & details
                  {lastUpdatedLabel && <span className="last-updated-tag"> · Last updated {lastUpdatedLabel}</span>}
                </p>
                {slots.some((s) => s.isOverride) && (
                  <span className="override-legend-indicator">
                    <span className="legend-dot is-override" aria-hidden="true" />
                    Contains date-specific override
                  </span>
                )}
              </div>
              <TimetableGrid
                slots={slots}
                onOpen={(slot) => openDetails(slot, dayLabel)}
                isToday={isToday}
              />
            </>
          )
        })()}

        {/* WEEK VIEW CONTENT */}
        {viewMode === 'week' && activeStatus === 'ready' && totalWeeklySessions === 0 && (
          <div className="schedule-state schedule-empty">
            <div className="empty-state-badge" aria-hidden="true">
              📅
            </div>
            <p className="kicker">Empty week</p>
            <h2>No teaching sessions scheduled for this week.</h2>
            <p>
              There are no classes found in the weekly timetable for the week of{' '}
              {weekly.data?.weekStart} to {weekly.data?.weekEnd}.
            </p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="button"
                onClick={() => setDate(todayIst())}
              >
                Go to current week
              </button>
              <Link className="button button--secondary" to="/">
                Choose another class
              </Link>
            </div>
          </div>
        )}

        {viewMode === 'week' && activeStatus === 'ready' && totalWeeklySessions > 0 && (
          <>
            <div className="schedule-summary-bar">
              <p className="schedule-count">
                <b>{totalWeeklySessions}</b> total {totalWeeklySessions === 1 ? 'session' : 'sessions'} across Monday – Saturday{' '}
                <span aria-hidden="true">·</span> Click any class card for full faculty profile & room info
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                {hasWeeklyOverrides && (
                  <span className="override-legend-indicator">
                    <span className="legend-dot is-override" aria-hidden="true" />
                    Contains date-specific override
                  </span>
                )}
                <button
                  type="button"
                  className="button no-print"
                  style={{ padding: '0.35rem 0.85rem', fontSize: '0.82rem', minHeight: '36px' }}
                  onClick={() => window.print()}
                >
                  Print / PDF
                </button>
              </div>
            </div>
            <WeeklyTimetableGrid
              weeklyData={weekly.data}
              onOpen={openDetails}
              todayIso={currentToday}
            />
          </>
        )}
      </div>

      <FacultyDetailsDialog
        slot={selectedSlot}
        day={selectedSlotDay || dayLabel}
        onClose={() => setSelectedSlot(null)}
        triggerRef={triggerRef}
      />
    </section>
  )
}
