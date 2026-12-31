import { useEffect, useId, useRef } from 'react'
import FacultyAvatar from './FacultyAvatar.jsx'

const facultyFields = (faculty) =>
  [
    ['Staff ID', faculty?.staffId],
    ['Designation', faculty?.designation],
    ['Department', faculty?.department],
    ['Qualification', faculty?.qualification],
    ['Email', faculty?.email],
  ].filter(([, value]) => value)

export default function FacultyDetailsDialog({ slot, day, onClose, triggerRef }) {
  const dialogRef = useRef(null)
  const titleId = useId()

  useEffect(() => {
    if (!slot) return undefined
    const triggeringElement = triggerRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      triggeringElement?.focus()
    }
  }, [slot, onClose, triggerRef])

  if (!slot) return null
  const teachers = [slot.faculty, slot.batchBFaculty].filter(Boolean)
  if (teachers.length === 0) teachers.push(null)
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="faculty-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex="-1" ref={dialogRef}>
      <button type="button" className="dialog-close" onClick={onClose} aria-label="Close class details">×</button>
      <p className="dialog-eyebrow">Faculty & session</p>
      {teachers.map((faculty, i) => (
        <div key={i}>
          <div className="dialog-profile"><FacultyAvatar faculty={faculty} size="large" /><div><h2 id={i === 0 ? titleId : undefined}>{faculty?.name || 'Faculty to be announced'}</h2>{faculty?.designation && <p>{faculty.designation}</p>}</div></div>
          <dl className="dialog-details">
            {facultyFields(faculty).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            {faculty?.profileSourceUrl && (
              <div>
                <dt>Web Profile</dt>
                <dd>
                  <a
                    href={faculty.profileSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="badge-profile-link"
                  >
                    🔗 View Official Web Profile ↗
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </div>
      ))}
      <dl className="dialog-details">
        <div><dt>Subject</dt><dd>{slot.subject?.name || '---'}</dd></div>
        <div><dt>Session</dt><dd>{day} · {slot.startTime} – {slot.endTime}</dd></div>
        {slot.isOverride && <div className="dialog-override"><dt>Schedule note</dt><dd><span className="override-badge">Override</span> Updated for this date</dd></div>}
      </dl>
    </section>
  </div>
}
