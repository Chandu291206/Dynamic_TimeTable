import { useState } from 'react'
import FacultyAvatar from './FacultyAvatar.jsx'
import { formatRoom, parseTheoryRoomInfo } from '../utils/roomUtils.js'
import { facultyNames, slotFaculty } from '../utils/faculty.js'

function formatDateShort(dateStr) {
  if (!dateStr) return ''
  try {
    const d = new Date(`${dateStr}T12:00:00`)
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d)
  } catch {
    return dateStr
  }
}

function formatDayFull(dateStr, dayName) {
  if (!dateStr) return dayName
  try {
    const d = new Date(`${dateStr}T12:00:00`)
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d)
  } catch {
    return dayName
  }
}

function formatEffectiveDate(startStr) {
  if (!startStr) return 'Not set'
  const ddmmyyyy = String(startStr).trim().match(/^(\d{2})-(\d{2})-(\d{4})$/)
  const isoStr = ddmmyyyy ? `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}` : startStr
  try {
    const d = new Date(`${isoStr}T12:00:00`)
    if (Number.isNaN(d.getTime())) return startStr
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d)
  } catch {
    return startStr
  }
}

// Imported dates are DD-MM-YYYY
function formatAlmanacDate(value) {
  const m = String(value || '').match(/^(\d{2})-(\d{2})-(\d{4})$/)
  return m ? formatEffectiveDate(`${m[3]}-${m[2]}-${m[1]}`) : value
}

function formatAlmanacTimeline({ date, start_date, end_date, deadline, duration }) {
  if (deadline) return `On or before ${formatAlmanacDate(deadline)}`
  const range = [start_date || date, end_date].filter(Boolean).map(formatAlmanacDate).join(' – ')
  return [range, duration && `(${duration})`].filter(Boolean).join(' ') || '—'
}

export default function WeeklyTimetableGrid({
  weeklyData,
  onOpen,
  todayIso,
}) {
  const classInfo = weeklyData?.class
  const periods = weeklyData?.periods || []
  const days = weeklyData?.days || []
  const courses = weeklyData?.courses || []
  const effectiveFrom = classInfo?.effective_from || weeklyData?.effective_from
  const academicYear = classInfo?.academic_year || weeklyData?.academic_year
  const classroom = weeklyData?.classroom || classInfo?.classroom
  const theoryInfo = parseTheoryRoomInfo(classroom?.theory, 'Not set')
  const labs = classroom?.labs || {}
  const labEntries = Object.entries(labs).filter(([, r]) => Boolean(r))

  // Extract lunch period from class metadata if available
  const lunchHours = classInfo?.working_hours?.lunch || '12:20-12:55'
  const [lunchStart, lunchEnd] = lunchHours.split('-')

  // Build effective periods list, ensuring lunch break is inserted in order if missing
  let basePeriods = periods.length > 0 ? [...periods] : [
    { startTime: '09:00', endTime: '09:50', period: 1 },
    { startTime: '09:50', endTime: '10:40', period: 2 },
    { startTime: '10:40', endTime: '11:30', period: 3 },
    { startTime: '11:30', endTime: '12:20', period: 4 },
    { startTime: lunchStart, endTime: lunchEnd, period: 'LUNCH', isLunch: true },
    { startTime: '12:55', endTime: '13:45', period: 5 },
    { startTime: '13:45', endTime: '14:35', period: 6 },
    { startTime: '14:35', endTime: '15:25', period: 7 },
  ]

  const hasLunchPeriod = basePeriods.some(
    (p) =>
      p.isLunch ||
      p.period === 'LUNCH' ||
      (p.startTime === lunchStart && p.endTime === lunchEnd) ||
      (p.startTime === '12:20' && p.endTime === '12:55')
  )

  if (!hasLunchPeriod && lunchStart && lunchEnd) {
    basePeriods.push({
      startTime: lunchStart,
      endTime: lunchEnd,
      period: 'LUNCH',
      isLunch: true,
    })
  }

  const effectivePeriods = [...basePeriods].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )

  function isLunchPeriod(p) {
    if (!p) return false
    if (p.isLunch || p.period === 'LUNCH') return true
    if (p.startTime === lunchStart && p.endTime === lunchEnd) return true
    if (p.startTime === '12:20' && (p.endTime === '12:55' || p.endTime === '13:00')) return true
    return false
  }

  const almanacEntries = (weeklyData?.academic_calendar || []).map((entry) => ({
    event: entry.event,
    timeline: formatAlmanacTimeline(entry),
  }))

  const todayDayIdx = days.findIndex((d) => d.date === todayIso)
  const [selectedMobileDay, setSelectedMobileDay] = useState(() => (todayDayIdx >= 0 ? todayDayIdx : 0))
  const activeMobileDay = days[selectedMobileDay] || days[0]

  return (
    <div className="weekly-institutional-container">
      {/* College / Class Official Timetable Header Banner */}
      <div className="weekly-banner-header">
        <div className="weekly-banner-item weekly-banner-ay">
          <span className="banner-kicker">Academic Year</span>
          <span className="banner-value">{academicYear ? `AY : ${academicYear}` : 'Not set'}</span>
        </div>
        <div className="weekly-banner-item weekly-banner-class">
          <span className="banner-title">
            {classInfo?.label || 'College Class Timetable'}
          </span>
        </div>
        <div className="weekly-banner-item weekly-banner-wef">
          <span className="banner-kicker">w.e.f.</span>
          <span className="banner-value">{formatEffectiveDate(effectiveFrom)}</span>
        </div>
        <div className="weekly-banner-item weekly-banner-room">
          <span className="banner-kicker">Theory Hall</span>
          <span className="banner-value">{theoryInfo.defaultRoom}</span>
          {theoryInfo.dayVariations.length > 0 && (
            <span
              className="banner-room-alt-badge"
              title={theoryInfo.dayVariations.map((v) => `${v.day}: ${v.room}`).join(', ')}
            >
              +{theoryInfo.dayVariations.length} alt day
            </span>
          )}
        </div>
      </div>

      {/* Mobile Week View (< 600px): Day tabs + vertical session cards */}
      {days.length > 0 && (
        <div className="weekly-mobile-view">
          <div className="weekly-mobile-day-tabs" role="tablist" aria-label="Select weekday">
            {days.map((dayObj, idx) => {
              const isToday = dayObj.date === todayIso
              const isSelected = idx === selectedMobileDay
              return (
                <button
                  key={`${dayObj.day}-${dayObj.date}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`weekly-mobile-day-tab ${isSelected ? 'is-active' : ''} ${isToday ? 'is-today' : ''}`}
                  onClick={() => setSelectedMobileDay(idx)}
                >
                  <span>{dayObj.dayName.slice(0, 3)}</span>
                  {isToday && <span className="mobile-tab-dot" aria-label="Today" />}
                </button>
              )
            })}
          </div>

          {activeMobileDay && (
            <div className="weekly-mobile-day-list" role="tabpanel">
              <div className="weekly-mobile-day-heading">
                <strong>{formatDayFull(activeMobileDay.date, activeMobileDay.dayName)}</strong>
                {activeMobileDay.date === todayIso && <span className="today-badge">Today</span>}
              </div>
              {(!activeMobileDay.slots || activeMobileDay.slots.length === 0) ? (
                <p className="weekly-mobile-empty">No sessions scheduled for {activeMobileDay.dayName}.</p>
              ) : (
                activeMobileDay.slots.map((slot, sIdx) => {
                  const isLunch = Boolean(slot.isBreak || slot.subject?.isBreak || slot.subject?.code === 'LUNCH')
                  const subjectCode = isLunch ? 'LUNCH BREAK' : (slot.subject?.code || slot.subject?.name || '---')
                  const teachers = isLunch ? '' : facultyNames(slot)
                  const roomText = isLunch ? '' : formatRoom(slot.room, 'TBA')
                  return (
                    <button
                      key={`${slot.id || sIdx}-${slot.startTime}`}
                      type="button"
                      className={`weekly-mobile-slot-card ${isLunch ? 'is-lunch' : ''}`}
                      onClick={() => (!isLunch && onOpen ? onOpen(slot, activeMobileDay.dayName) : undefined)}
                      disabled={isLunch}
                    >
                      <div className="weekly-mobile-slot-top">
                        <span className="cell-time-tag">{slot.startTime} – {slot.endTime}</span>
                        {!isLunch && <span className="cell-room-tag">{roomText}</span>}
                      </div>
                      <div className="weekly-mobile-slot-subject">{subjectCode}</div>
                      {teachers && <div className="weekly-mobile-slot-faculty">{teachers}</div>}
                    </button>
                  )
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Structured Day-by-Day Matrix (Days as Rows, Periods as Columns) */}
      <div className="weekly-matrix-scroll-wrap">
        <table className="weekly-matrix-table" aria-label="Entire week timetable matrix">
          <thead>
            <tr>
              <th scope="col" className="matrix-th-day">
                DAY
              </th>
              {effectivePeriods.map((period, pIdx) => {
                const isLunchCol = isLunchPeriod(period)
                return (
                  <th
                    key={`${period.startTime}-${period.endTime}-${pIdx}`}
                    scope="col"
                    className={`matrix-th-period ${isLunchCol ? 'matrix-th-lunch' : ''}`}
                  >
                    <span className="matrix-th-period-label">
                      {isLunchCol ? 'LUNCH' : `PERIOD ${period.period || pIdx + 1}`}
                    </span>
                    <span className="matrix-th-time">
                      {period.startTime} - {period.endTime}
                    </span>
                    {isLunchCol && <span className="matrix-th-sub">Break</span>}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {days.map((dayObj) => {
              const isToday = dayObj.date === todayIso
              const fullDayLabel = formatDayFull(dayObj.date, dayObj.dayName)
              const shortDate = formatDateShort(dayObj.date)

              return (
                <tr
                  key={`${dayObj.day}-${dayObj.date}`}
                  className={`matrix-row ${isToday ? 'matrix-row--today' : ''}`}
                >
                  {/* Row Header: Day Name */}
                  <th scope="row" className="matrix-td-day">
                    <div className="matrix-day-cell-inner">
                      <span className="matrix-day-name">{dayObj.dayName}</span>
                      <span className="matrix-day-date">{shortDate}</span>
                      {isToday && <span className="today-badge">Today</span>}
                    </div>
                  </th>

                  {/* Period Cells */}
                  {(() => {
                    const cells = []
                    let skipUntil = -1
                    for (let pIdx = 0; pIdx < effectivePeriods.length; pIdx++) {
                      if (pIdx < skipUntil) continue
                      const period = effectivePeriods[pIdx]
                      const isLunchCol = isLunchPeriod(period)

                      if (isLunchCol) {
                        cells.push(
                          <td
                            key={`lunch-${pIdx}`}
                            className="matrix-td-cell matrix-td-lunch"
                          >
                            <span className="matrix-lunch-label">LUNCH</span>
                          </td>,
                        )
                        continue
                      }

                      const slot = dayObj.slots?.find(
                        (s) =>
                          !s.subject?.isBreak &&
                          s.subject?.code !== 'LUNCH' &&
                          s.subject?.name?.trim().toUpperCase() !== 'LUNCH' &&
                          (s.startTime === period.startTime ||
                            (s.startTime <= period.startTime && s.endTime >= period.endTime)),
                      )

                      if (!slot) {
                        cells.push(
                          <td
                            key={`empty-${pIdx}`}
                            className="matrix-td-cell matrix-td-empty"
                          >
                            <span className="matrix-empty-dash">—</span>
                          </td>,
                        )
                        continue
                      }

                      let span = 1
                      while (pIdx + span < effectivePeriods.length) {
                        const nextP = effectivePeriods[pIdx + span]
                        if (isLunchPeriod(nextP)) break
                        if (slot.startTime <= nextP.startTime && slot.endTime >= nextP.endTime) {
                          span += 1
                        } else {
                          break
                        }
                      }
                      if (span > 1) {
                        skipUntil = pIdx + span
                      }

                      const subjectShortform = slot.subject?.code || slot.subject?.name || '---'
                      const subjectFullName = slot.subject?.name || slot.subject?.code || ''
                      const facultyName = facultyNames(slot, '')
                      const teachers = slotFaculty(slot)
                      const roomLabel = formatRoom(slot.room, 'TBA')

                      cells.push(
                        <td
                          key={`${slot.id}-${pIdx}`}
                          colSpan={span > 1 ? span : undefined}
                          className={`matrix-td-cell matrix-td-session ${
                            slot.isOverride ? 'matrix-td-override' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="matrix-slot-btn"
                            onClick={() => onOpen(slot, fullDayLabel)}
                            title={`${subjectFullName} (${subjectShortform}) · ${slot.startTime} - ${slot.endTime} · ${roomLabel} · ${facultyName || 'TBA'} · Click for faculty details`}
                            aria-label={`${subjectFullName}, ${slot.startTime} to ${slot.endTime}, ${roomLabel}, faculty ${facultyName || 'TBA'}`}
                          >
                            <div className="matrix-slot-cell-row">
                              <div className="matrix-slot-avatar-wrap">
                                {(teachers.length ? teachers : [null]).map((f, i) => (
                                  <FacultyAvatar key={i} faculty={f} size="cell" />
                                ))}
                              </div>
                              <div className="matrix-slot-beside">
                                <div className="matrix-slot-subject-wrap">
                                  <span className="matrix-slot-subject" title={subjectFullName}>{subjectShortform}</span>
                                  {slot.subject?.electiveTag && (
                                    <span className="elective-tag-badge" title={`Elective Track: ${slot.subject.electiveTag}`}>
                                      {slot.subject.electiveTag}
                                    </span>
                                  )}
                                </div>
                                {(teachers.length ? teachers : [null]).map((f, i) => (
                                  <span key={i} className="matrix-slot-faculty-name" title={f?.name || 'TBA'}>
                                    {f?.name || 'TBA'}
                                  </span>
                                ))}
                                <span className="matrix-slot-room">{roomLabel}</span>
                                {slot.isOverride && (
                                  <span className="override-badge matrix-override-badge">
                                    Override
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </td>,
                      )
                    }
                    return cells
                  })()}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Institutional Section: Course Directory & Almanac Tables */}
      <div className="weekly-bottom-grid">
        {/* Course Details Table (Course Code / Shortform, Course Name, Faculty) */}
        <section className="weekly-bottom-card" aria-labelledby="courses-heading">
          <div className="bottom-card-header">
            <h2 id="courses-heading" className="bottom-card-title">
              Course & Faculty Directory
            </h2>
            <span className="bottom-card-count">
              {courses.length} {courses.length === 1 ? 'course' : 'courses'} listed
            </span>
          </div>

          <div className="bottom-table-wrap">
            <table className="directory-table">
              <thead>
                <tr>
                  <th scope="col">Course / Subject</th>
                  <th scope="col">Faculty Name</th>
                  <th scope="col">Staff ID / Designation</th>
                </tr>
              </thead>
              <tbody>
                {courses.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="directory-empty">
                      No course assignments available.
                    </td>
                  </tr>
                ) : (
                  courses.map((course) => {
                    const fullName = course.course_name || course.name || course.shortform || '---'
                    const shortform = course.shortform || course.code || ''
                    const teachers = slotFaculty(course)
                    return (
                      <tr key={course.id || course.name}>
                        <td className="directory-course-name">
                          <div className="directory-course-title-wrap">
                            <span className="directory-course-full-name">{fullName}</span>
                            {shortform && shortform !== fullName && (
                              <span className="directory-course-shortform-badge" title={`Timetable Shortform: ${shortform}`}>
                                {shortform}
                              </span>
                            )}
                            {course.electiveTag && (
                              <span className="elective-tag-badge" title={`Elective Track: ${course.electiveTag}`}>
                                {course.electiveTag}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="directory-faculty-name">
                          {teachers.length ? (
                            teachers.map((f, i) => (
                              <div key={i} className="directory-faculty-cell">
                                <FacultyAvatar faculty={f} size="small" />
                                {f.profileSourceUrl ? (
                                  <a
                                    href={f.profileSourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="faculty-link-inline"
                                    title={`View ${f.name}'s official GRIET profile`}
                                  >
                                    {f.name} ↗
                                  </a>
                                ) : (
                                  <span>{f.name}</span>
                                )}
                              </div>
                            ))
                          ) : (
                            <span className="directory-muted">To be announced</span>
                          )}
                        </td>
                        <td className="directory-meta">
                          {teachers.length
                            ? teachers.map((f, i) => (
                                <div key={i}>
                                  {f.staffId ? (
                                    <span className="directory-staff-id">ID: {f.staffId}</span>
                                  ) : (
                                    f.designation || '—'
                                  )}
                                </div>
                              ))
                            : '—'}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Column: Room Allocations & Academic Schedule Stack */}
        <div className="weekly-bottom-schedule-stack">
          {/* Room Allocations & Laboratory Venues */}
          {(labEntries.length > 0 || theoryInfo.dayVariations.length > 0 || classroom?.class_coordinator) && (
            <section className="weekly-bottom-card room-allocations-card" aria-labelledby="rooms-heading">
              <div className="bottom-card-header">
                <h2 id="rooms-heading" className="bottom-card-title">
                  Room & Laboratory Allocations
                </h2>
                <span className="bottom-card-count">Venue Directory</span>
              </div>

              <div className="bottom-table-wrap">
                <table className="directory-table room-allocations-table">
                  <thead>
                    <tr>
                      <th scope="col">Session / Lab Name</th>
                      <th scope="col">Designated Room</th>
                      <th scope="col">Schedule / Allocation Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="room-session-name">
                        <b>Theory Lecture Hall</b>
                      </td>
                      <td className="room-venue-cell">
                        <span className="room-pill is-primary">{theoryInfo.defaultRoom}</span>
                      </td>
                      <td className="room-schedule-note">Primary Theory Hall (Standard)</td>
                    </tr>

                    {theoryInfo.dayVariations.map((v) => (
                      <tr key={v.day}>
                        <td className="room-session-name">
                          Theory ({v.day})
                        </td>
                        <td className="room-venue-cell">
                          <span className="room-pill is-alt">{v.room}</span>
                        </td>
                        <td className="room-schedule-note">{v.day}s only (Special Allocation)</td>
                      </tr>
                    ))}

                    {labEntries.map(([labName, labRoom]) => (
                      <tr key={labName}>
                        <td className="room-session-name">
                          <b>{labName}</b>
                        </td>
                        <td className="room-venue-cell">
                          <span className="room-pill is-lab">Room {labRoom}</span>
                        </td>
                        <td className="room-schedule-note">Practical Laboratory Venue</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(classroom?.class_coordinator || classroom?.year_coordinator) && (
                <div className="coordinators-footer">
                  {classroom.class_coordinator && (
                    <div className="coord-chip">
                      <span className="coord-role">Class Coordinator:</span>
                      <span className="coord-name">{classroom.class_coordinator}</span>
                    </div>
                  )}
                  {classroom.year_coordinator && (
                    <div className="coord-chip">
                      <span className="coord-role">Year Coordinator:</span>
                      <span className="coord-name">{classroom.year_coordinator}</span>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Academic Schedule & Almanac Table */}
          <section className="weekly-bottom-card" aria-labelledby="almanac-heading">
            <div className="bottom-card-header">
              <h2 id="almanac-heading" className="bottom-card-title">
                Academic Almanac & Schedule
              </h2>
              <span className="bottom-card-count">Semester Milestones</span>
            </div>

            <div className="bottom-table-wrap">
              <table className="directory-table almanac-table">
                <thead>
                  <tr>
                    <th scope="col">Academic Milestone</th>
                    <th scope="col">Schedule / Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {almanacEntries.length === 0 && (
                    <tr>
                      <td colSpan="2" className="directory-empty">
                        No almanac dates were provided for this class.
                      </td>
                    </tr>
                  )}
                  {almanacEntries.map((entry, idx) => (
                    <tr key={idx}>
                      <td className="almanac-event">
                        <b>{entry.event}</b>
                      </td>
                      <td className="almanac-timeline">{entry.timeline}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
