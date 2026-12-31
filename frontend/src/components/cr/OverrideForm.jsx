import { useEffect, useState } from 'react'
import { createCROverride } from '../../api/cr.js'
import { todayIst } from '../../utils/dates.js'
import { formatRoom } from '../../utils/roomUtils.js'

const standardTimeSlots = [
  { label: '09:00', value: '09:00' },
  { label: '09:50', value: '09:50' },
  { label: '10:40', value: '10:40' },
  { label: '11:30', value: '11:30' },
  { label: '12:20', value: '12:20' },
  { label: '13:10', value: '13:10' },
  { label: '14:00', value: '14:00' },
  { label: '14:50', value: '14:50' },
  { label: '15:40', value: '15:40' },
  { label: '16:30', value: '16:30' },
]

export default function OverrideForm({ subjects = [], faculty = [], prefillSlot = null, onClearPrefill, onCreated }) {
  const [date, setDate] = useState(todayIst)
  const [actionType, setActionType] = useState('substitute') // 'substitute' | 'room' | 'cancel'
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('09:50')
  const [subjectId, setSubjectId] = useState('')
  const [facultyId, setFacultyId] = useState('')
  const [room, setRoom] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [clientErrors, setClientErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [apiClashes, setApiClashes] = useState([])
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (!prefillSlot) return
    setDate(todayIst())
    setStartTime(prefillSlot.startTime || '09:00')
    setEndTime(prefillSlot.endTime || '09:50')
    setSubjectId(prefillSlot.subject?.id ? String(prefillSlot.subject.id) : '')
    setFacultyId(prefillSlot.faculty?.id ? String(prefillSlot.faculty.id) : '')
    setRoom(prefillSlot.room || '')
    setActionType('substitute')
    setApiError('')
    setApiClashes([])
    setSuccessMessage('')
  }, [prefillSlot])

  const validate = () => {
    const errors = {}
    if (!date) {
      errors.date = 'Date is required.'
    } else {
      const day = new Date(`${date}T12:00:00`).getDay()
      if (day === 0) {
        errors.date = 'Sundays have no teaching slots to override.'
      }
    }

    if (!startTime) {
      errors.startTime = 'Start time is required.'
    }
    if (!endTime) {
      errors.endTime = 'End time is required.'
    }
    if (startTime && endTime && startTime >= endTime) {
      errors.endTime = 'End time must be later than start time.'
    }

    setClientErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setApiError('')
    setApiClashes([])
    setSuccessMessage('')

    if (!validate()) return

    setSubmitting(true)
    try {
      const payload = actionType === 'cancel'
        ? { date, startTime, endTime, room: null, subjectId: null, facultyId: null }
        : {
            date,
            startTime,
            endTime,
            room: room.trim() || null,
            subjectId: subjectId ? Number(subjectId) : null,
            facultyId: facultyId ? Number(facultyId) : null,
          }

      const created = await createCROverride(payload)
      setSuccessMessage(`Override created successfully for ${created.date} (${created.startTime} – ${created.endTime}).`)
      if (onCreated) {
        onCreated(created)
      }
    } catch (err) {
      setApiError(err.message || 'Failed to create override.')
      setApiClashes(Array.isArray(err.clashes) ? err.clashes : [])
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="override-form-card">
      <header className="override-form-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <h2 className="section-title">Create Timetable Override</h2>
          {prefillSlot && onClearPrefill && (
            <button type="button" className="text-button" onClick={onClearPrefill}>
              Clear selected session
            </button>
          )}
        </div>
        <p className="section-subtitle">
          Tap a session from Today’s Timetable below or choose an action: substitute, room change, or cancel.
        </p>
      </header>

      <div className="override-action-pills" role="group" aria-label="Override action type">
        {[
          { id: 'substitute', label: 'Substitute / Change' },
          { id: 'room', label: 'Room Change' },
          { id: 'cancel', label: 'Cancel / Free Period' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`quick-period-btn ${actionType === opt.id ? 'active' : ''}`}
            onClick={() => setActionType(opt.id)}
            disabled={submitting}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {successMessage && (
        <div className="form-success-alert" role="status">
          <span aria-hidden="true">✓</span>
          <p>{successMessage}</p>
        </div>
      )}

      {apiError && (
        <div className="form-error-alert" role="alert">
          <span aria-hidden="true">⚠</span>
          <div>
            <p>{apiError}</p>
            {apiClashes.length > 0 && (
              <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                {apiClashes.map((c, idx) => (
                  <li key={idx}>{c.message}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="cr-form" noValidate>
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="override-date" className="field-label">Date *</label>
            <input
              id="override-date"
              type="date"
              className="text-input"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setClientErrors((prev) => ({ ...prev, date: '' }))
              }}
              required
              disabled={submitting}
            />
            {clientErrors.date && <p className="field-error">{clientErrors.date}</p>}
          </div>

          <div className="form-group time-group">
            <label htmlFor="override-start-time" className="field-label">Start Time *</label>
            <input
              id="override-start-time"
              type="time"
              className="text-input"
              value={startTime}
              list="common-times"
              onChange={(e) => {
                setStartTime(e.target.value)
                setClientErrors((prev) => ({ ...prev, startTime: '', endTime: '' }))
              }}
              required
              disabled={submitting}
            />
            {clientErrors.startTime && <p className="field-error">{clientErrors.startTime}</p>}
          </div>

          <div className="form-group time-group">
            <label htmlFor="override-end-time" className="field-label">End Time *</label>
            <input
              id="override-end-time"
              type="time"
              className="text-input"
              value={endTime}
              list="common-times"
              onChange={(e) => {
                setEndTime(e.target.value)
                setClientErrors((prev) => ({ ...prev, endTime: '' }))
              }}
              required
              disabled={submitting}
            />
            {clientErrors.endTime && <p className="field-error">{clientErrors.endTime}</p>}
          </div>

          <datalist id="common-times">
            {standardTimeSlots.map((slot) => (
              <option key={slot.value} value={slot.value} />
            ))}
          </datalist>

          {actionType !== 'cancel' && (
            <>
              <div className="form-group">
                <label htmlFor="override-subject" className="field-label">
                  Subject <span className="field-hint">(Optional)</span>
                </label>
                <select
                  id="override-subject"
                  className="select-input"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={submitting || actionType === 'room'}
                >
                  <option value="">-- No subject / Self-study --</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code ? `${sub.code} — ${sub.name}` : sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="override-faculty" className="field-label">
                  Faculty <span className="field-hint">(Optional)</span>
                </label>
                <select
                  id="override-faculty"
                  className="select-input"
                  value={facultyId}
                  onChange={(e) => setFacultyId(e.target.value)}
                  disabled={submitting || actionType === 'room'}
                >
                  <option value="">-- No faculty / TBA --</option>
                  {faculty.map((fac) => (
                    <option key={fac.id} value={fac.id}>
                      {fac.name} {fac.staffId ? `— ${fac.staffId}` : ''} {fac.department ? `(${fac.department})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="override-room" className="field-label">
                  Room <span className="field-hint">(Optional)</span>
                </label>
                <input
                  id="override-room"
                  type="text"
                  className="text-input"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="e.g. 1302"
                  disabled={submitting}
                />
              </div>
            </>
          )}
        </div>

        <div className="override-preview-box" role="region" aria-label="Override preview">
          <strong>Preview:</strong>{' '}
          {date} · {startTime}–{endTime} ·{' '}
          {actionType === 'cancel'
            ? 'Cancelled / Free period'
            : `${subjects.find((s) => String(s.id) === String(subjectId))?.name || 'Self-study'} · ${faculty.find((f) => String(f.id) === String(facultyId))?.name || 'TBA'} · ${formatRoom(room, 'TBA')}`}
        </div>

        <div className="form-actions">
          <button type="submit" className="button override-submit-btn" disabled={submitting}>
            {submitting ? 'Creating override…' : 'Create Override'}
          </button>
        </div>
      </form>
    </div>
  )
}
