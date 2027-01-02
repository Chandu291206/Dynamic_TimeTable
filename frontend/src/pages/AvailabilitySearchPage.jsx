import { useEffect, useState } from 'react'
import { searchAvailability } from '../api/public.js'
import { todayIst } from '../utils/dates.js'
import { formatRoom } from '../utils/roomUtils.js'

function nowIstTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())
}

export default function AvailabilitySearchPage() {
  const [date, setDate] = useState(todayIst)
  const [time, setTime] = useState(nowIstTime)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('faculty') // 'faculty' | 'rooms'
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Find Faculty & Free Rooms · GRIET Timetable'
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    searchAvailability(date, time, query.trim(), { signal: controller.signal })
      .then((res) => {
        setError('')
        setData(res?.data || null)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message || 'Failed to search availability.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [date, time, query])

  const facultyList = data?.faculty || []
  const roomList = data?.rooms || []

  return (
    <section className="admin-dashboard-page" aria-labelledby="availability-heading">
      <div className="admin-dashboard-wrap">
        <header className="admin-header">
          <div>
            <p className="kicker">Campus Availability</p>
            <h1 id="availability-heading">Find Faculty & Free Rooms</h1>
          </div>
        </header>

        <div className="availability-controls-card">
          <div className="availability-filters-grid">
            <div className="availability-field">
              <label htmlFor="avail-date" className="field-label">Date</label>
              <input id="avail-date" type="date" className="text-input availability-input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="availability-field">
              <label htmlFor="avail-time" className="field-label">Time (IST)</label>
              <input id="avail-time" type="time" className="text-input availability-input" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="availability-field availability-field--search">
              <label htmlFor="avail-query" className="field-label">Search</label>
              <input
                id="avail-query"
                type="search"
                className="text-input availability-input"
                placeholder="Name, department, or room…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="override-action-pills" role="tablist" aria-label="Availability view" style={{ marginBottom: 0 }}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'faculty'}
              className={`quick-period-btn ${tab === 'faculty' ? 'active' : ''}`}
              onClick={() => setTab('faculty')}
            >
              Faculty ({facultyList.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rooms'}
              className={`quick-period-btn ${tab === 'rooms' ? 'active' : ''}`}
              onClick={() => setTab('rooms')}
            >
              Free Rooms ({roomList.filter((r) => r.status === 'FREE').length}/{roomList.length})
            </button>
          </div>
        </div>

        {error && (
          <div className="form-error-alert" role="alert">
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <div className="schedule-state" role="status">Checking live schedule…</div>
        ) : tab === 'faculty' ? (
          <div className="availability-scroll-box">
            <table className="directory-table">
              <thead>
                <tr>
                  <th scope="col">Faculty</th>
                  <th scope="col">Department</th>
                  <th scope="col">Status</th>
                  <th scope="col">Current Session</th>
                </tr>
              </thead>
              <tbody>
                {facultyList.length === 0 ? (
                  <tr><td colSpan="4" className="directory-empty">No matching faculty found.</td></tr>
                ) : facultyList.map((f) => (
                  <tr key={f.id}>
                    <td><strong>{f.name}</strong>{f.designation ? ` · ${f.designation}` : ''}</td>
                    <td>{f.department || '—'}</td>
                    <td>
                      <span className={`ui-badge ${f.status === 'FREE' ? 'ui-badge--success' : 'ui-badge--warn'}`}>
                        {f.status === 'FREE' ? 'Free' : 'In Class'}
                      </span>
                    </td>
                    <td>
                      {f.currentSession
                        ? `${f.currentSession.subject} · ${f.currentSession.classLabel} (${formatRoom(f.currentSession.room, 'TBA')})`
                        : 'Available'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="availability-scroll-box">
            <table className="directory-table">
              <thead>
                <tr>
                  <th scope="col">Room</th>
                  <th scope="col">Status</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {roomList.length === 0 ? (
                  <tr><td colSpan="3" className="directory-empty">No matching rooms found.</td></tr>
                ) : roomList.map((r) => (
                  <tr key={r.room}>
                    <td><strong>{formatRoom(r.room)}</strong></td>
                    <td>
                      <span className={`ui-badge ${r.status === 'FREE' ? 'ui-badge--success' : 'ui-badge--warn'}`}>
                        {r.status === 'FREE' ? 'Free' : 'Occupied'}
                      </span>
                    </td>
                    <td>
                      {r.occupiedBy ? `${r.occupiedBy.subject} · ${r.occupiedBy.classLabel}` : 'Available'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
