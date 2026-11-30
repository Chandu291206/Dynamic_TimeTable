import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getFacultyDashboard, scrapeMyFacultyProfile } from '../api/faculty.js'
import FacultyAvatar from '../components/FacultyAvatar.jsx'
import { useToast } from '../components/Toast.jsx'
import useAuth from '../hooks/useAuth.js'

const DAYS = [
  { day: 0, name: 'Monday', short: 'Mon' },
  { day: 1, name: 'Tuesday', short: 'Tue' },
  { day: 2, name: 'Wednesday', short: 'Wed' },
  { day: 3, name: 'Thursday', short: 'Thu' },
  { day: 4, name: 'Friday', short: 'Fri' },
  { day: 5, name: 'Saturday', short: 'Sat' },
]

export default function FacultyDashboard() {
  const navigate = useNavigate()
  const { user, loading: authLoading, logout } = useAuth()
  const { showToast } = useToast()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [scraping, setScraping] = useState(false)
  const [error, setError] = useState('')
  const [activeView, setActiveView] = useState('timetable') // 'timetable' | 'slots'

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await getFacultyDashboard()
      setData(res.data)
    } catch (err) {
      setError(err.message || 'Failed to load your faculty schedule.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate('/admin/login', { replace: true })
      } else if (user.role === 'ADMIN' || user.role === 'HOD') {
        navigate('/admin/dashboard', { replace: true })
      } else if (user.role === 'CR') {
        navigate('/cr/dashboard', { replace: true })
      } else if (user.role === 'FACULTY') {
        loadDashboard()
      }
    }
  }, [authLoading, user, navigate, loadDashboard])

  const handleScrapeProfile = async () => {
    setScraping(true)
    setError('')
    try {
      const res = await scrapeMyFacultyProfile()
      setData((prev) => (prev ? { ...prev, faculty: res.data?.faculty || prev.faculty } : prev))
      showToast('Your official faculty profile and photo have been refreshed.', 'success')
    } catch (err) {
      setError(err.message || 'Failed to scrape your profile from GRIET website.')
    } finally {
      setScraping(false)
    }
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/admin/login')
  }

  const periods = useMemo(() => {
    const base = data?.periods || []
    if (base.length > 0) return base
    const map = new Map()
    for (const s of data?.slots || []) {
      const key = `${s.startTime}-${s.endTime}`
      if (!map.has(key)) map.set(key, { startTime: s.startTime, endTime: s.endTime })
    }
    return Array.from(map.values()).sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [data])

  const slotLookup = useMemo(() => {
    const map = new Map()
    for (const p of periods) {
      for (const d of DAYS) {
        const key = `${d.day}|${p.startTime}`
        const matching = (data?.slots || []).filter(
          (s) =>
            s.day === d.day &&
            (s.startTime === p.startTime ||
              (s.startTime <= p.startTime && s.endTime >= p.endTime))
        )
        if (matching.length > 0) {
          map.set(key, matching)
        }
      }
    }
    return map
  }, [data, periods])

  const todayDayIndex = useMemo(() => {
    const jsDay = new Date().getDay() // 0 = Sun, 1 = Mon ... 6 = Sat
    return jsDay === 0 ? -1 : jsDay - 1
  }, [])

  if (authLoading || loading) {
    return (
      <section className="admin-dashboard-page" aria-busy="true">
        <div className="admin-dashboard-wrap">
          <div className="schedule-state schedule-loading" role="status">
            <span className="loading-rule" aria-hidden="true" />
            <p>Loading your faculty timetable…</p>
          </div>
        </div>
      </section>
    )
  }

  const faculty = data?.faculty
  const slots = data?.slots || []

  return (
    <section className="admin-dashboard-page" aria-labelledby="faculty-dash-heading">
      <div className="admin-dashboard-wrap">
        <header className="admin-dashboard-header">
          <div className="admin-header-left">
            <p className="kicker">Faculty Workspace</p>
            <h1 id="faculty-dash-heading">{faculty?.name || user?.username || 'Faculty Dashboard'}</h1>
            <div className="admin-assigned-tag">
              <span>Staff ID:</span>
              <b>{faculty?.staffId || '—'}</b>
              {faculty?.department && <span className="role-tag">{faculty.department}</span>}
              {faculty?.designation && <span className="badge-count">{faculty.designation}</span>}
            </div>
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              className="button button--secondary"
              onClick={handleScrapeProfile}
              disabled={scraping}
            >
              {scraping ? 'Scraping Profile…' : '🌐 Scrape My Profile'}
            </button>
            <Link className="button button--secondary" to="/timetables">
              All Timetables ↗
            </Link>
            <button type="button" className="button sign-out-btn" onClick={handleSignOut}>
              Sign out
            </button>
          </div>
        </header>

        {error && (
          <div className="form-error-alert" role="alert" style={{ marginBottom: '1rem' }}>
            <span aria-hidden="true">⚠</span>
            <p>{error}</p>
          </div>
        )}

        {/* Faculty Profile Card */}
        {faculty && (
          <div className="admin-card" style={{ marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1.25rem', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <FacultyAvatar faculty={faculty} size="large" />
              <div>
                <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.2rem' }}>{faculty.name}</h2>
                <p style={{ margin: 0, color: '#5c554c', fontSize: '0.92rem' }}>
                  {[faculty.designation, faculty.department, faculty.qualification].filter(Boolean).join(' · ') || 'Faculty Member'}
                </p>
                {faculty.email && (
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>
                    <a href={`mailto:${faculty.email}`} className="text-link">{faculty.email}</a>
                  </p>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span className="badge-count">{slots.length} assigned {slots.length === 1 ? 'slot' : 'slots'}</span>
              {faculty.profileSourceUrl && (
                <a
                  href={faculty.profileSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button button--secondary"
                >
                  Official GRIET Profile ↗
                </a>
              )}
            </div>
          </div>
        )}

        {/* View Toggle */}
        <nav className="admin-nav-tabs" role="tablist" aria-label="Faculty Schedule Views">
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'timetable'}
            className={`admin-nav-tab ${activeView === 'timetable' ? 'active' : ''}`}
            onClick={() => setActiveView('timetable')}
          >
            <span className="tab-icon" aria-hidden="true">📅</span>
            <span>Timetable Layout</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'slots'}
            className={`admin-nav-tab ${activeView === 'slots' ? 'active' : ''}`}
            onClick={() => setActiveView('slots')}
          >
            <span className="tab-icon" aria-hidden="true">⏱</span>
            <span>Timetable Slots ({slots.length})</span>
          </button>
        </nav>

        <main className="admin-tab-content" role="tabpanel">
          {slots.length === 0 ? (
            <div className="admin-empty-card">
              <h3>No classes assigned yet</h3>
              <p>You currently have no timetable slots assigned to your faculty profile.</p>
            </div>
          ) : activeView === 'timetable' ? (
            <div className="weekly-matrix-scroll">
              <table className="weekly-matrix-table" aria-label="Faculty Weekly Timetable">
                <thead>
                  <tr>
                    <th scope="col" className="matrix-th-corner">
                      <span>Day / Period</span>
                    </th>
                    {periods.map((p, pIdx) => (
                      <th key={`${p.startTime}-${p.endTime}`} scope="col" className="matrix-th-period">
                        <span className="matrix-th-period-label">
                          {`PERIOD ${p.period || pIdx + 1}`}
                        </span>
                        <span className="matrix-th-time">
                          {p.startTime} - {p.endTime}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((d) => {
                    const isToday = d.day === todayDayIndex
                    return (
                      <tr key={d.day} className={`matrix-row ${isToday ? 'matrix-row--today' : ''}`}>
                        <th scope="row" className="matrix-td-day">
                          <div className="matrix-day-cell-inner">
                            <span className="matrix-day-name">{d.name}</span>
                            {isToday && <span className="today-badge">Today</span>}
                          </div>
                        </th>
                        {periods.map((p, pIdx) => {
                          const cellSlots = slotLookup.get(`${d.day}|${p.startTime}`) || []
                          if (cellSlots.length === 0) {
                            return (
                              <td key={`${d.day}-${p.startTime}-${pIdx}`} className="matrix-td-cell matrix-td-empty">
                                <span className="matrix-empty-dash">—</span>
                              </td>
                            )
                          }
                          return (
                            <td key={`${d.day}-${p.startTime}-${pIdx}`} className="matrix-td-cell matrix-td-session">
                              {cellSlots.map((s) => (
                                <Link
                                  key={s.id}
                                  to={s.class ? `/timetable/${s.class.id}` : '#'}
                                  className="matrix-slot-btn"
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'center',
                                    gap: '0.28rem',
                                    padding: '0.55rem 0.65rem',
                                    textDecoration: 'none',
                                    color: 'inherit',
                                    borderBottom: cellSlots.length > 1 ? '1px dashed #e2d8c7' : 'none',
                                  }}
                                  title={`${s.subject?.name || s.subject?.code || 'Class'} · ${s.class?.label || ''} · Room ${s.room || 'TBA'}`}
                                >
                                  <div className="matrix-slot-subject-wrap">
                                    <span className="matrix-slot-subject">
                                      {s.subject?.code || s.subject?.name || 'Class'}
                                    </span>
                                    {s.batch !== 'All' && (
                                      <span className="elective-tag-badge" title={s.batch}>
                                        {s.batch}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className="matrix-slot-faculty-name"
                                    style={{ fontWeight: 600, color: '#2b241d' }}
                                  >
                                    {s.class
                                      ? `Y${s.class.year} · ${s.class.branch} · Sec ${s.class.section}`
                                      : 'Unassigned Class'}
                                  </span>
                                  <span style={{ fontSize: '0.73rem', color: '#7a7064' }}>
                                    {s.room ? `Room ${s.room}` : 'Room TBA'}
                                  </span>
                                </Link>
                              ))}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-table-wrapper admin-table-scroll">
              <table className="admin-table" aria-label="Assigned Timetable Slots">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Time</th>
                    <th scope="col">Year</th>
                    <th scope="col">Class / Branch</th>
                    <th scope="col">Section</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Room</th>
                    <th scope="col">Batch</th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((s) => (
                    <tr key={s.id}>
                      <td><b>{s.dayName}</b></td>
                      <td><code>{s.startTime} – {s.endTime}</code></td>
                      <td>{s.class ? `Year ${s.class.year}` : '—'}</td>
                      <td>
                        {s.class ? (
                          <Link to={`/timetable/${s.class.id}`} className="text-link">
                            {s.class.branch}
                          </Link>
                        ) : '—'}
                      </td>
                      <td>{s.class ? `Sec ${s.class.section}` : '—'}</td>
                      <td>
                        <b>{s.subject?.code || '—'}</b>
                        {s.subject?.name && s.subject.name !== s.subject.code && (
                          <span style={{ color: '#5c554c', marginLeft: '0.4rem' }}>{s.subject.name}</span>
                        )}
                      </td>
                      <td>{s.room || 'TBA'}</td>
                      <td><span className="badge-count">{s.batch}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </section>
  )
}
