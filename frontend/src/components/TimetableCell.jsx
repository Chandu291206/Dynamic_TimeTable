import FacultyAvatar from './FacultyAvatar.jsx'
import { facultyNames, slotFaculty } from '../utils/faculty.js'
import { formatRoom } from '../utils/roomUtils.js'

export default function TimetableCell({ slot, onOpen, isCurrent = false }) {
  const isLunch = Boolean(slot.isBreak || slot.subject?.isBreak || slot.subject?.code === 'LUNCH' || slot.subject?.name?.trim().toUpperCase() === 'LUNCH')
  const subject = isLunch ? 'LUNCH ' : (slot.subject?.code || slot.subject?.name || '---')
  const subjectFullName = isLunch ? 'Lunch Break' : (slot.subject?.name || slot.subject?.code || '')
  const faculty = isLunch ? '' : facultyNames(slot)
  const teachers = slotFaculty(slot)
  const time = `${slot.startTime} – ${slot.endTime}`
  const roomLabel = isLunch ? '' : formatRoom(slot.room, 'TBA')

  return (
    <button
      type="button"
      className={`timetable-cell${slot.isOverride ? ' is-override' : ''}${isCurrent ? ' is-current' : ''}${isLunch ? ' is-lunch' : ''}`}
      onClick={() => (!isLunch && onOpen ? onOpen(slot) : undefined)}
      disabled={isLunch}
      title={subjectFullName}
      aria-label={`${isCurrent ? 'Now in session: ' : ''}${time}, ${subjectFullName || subject}${roomLabel ? `, ${roomLabel}` : ''}, ${faculty}.${isLunch ? '' : ' View class details'}`}
    >
      <div className={`timetable-cell-avatar-wrap${isLunch ? ' timetable-cell-avatar-wrap--lunch' : ''}`}>
        {isLunch ? (
          <span className="cell-lunch-glyph" role="img" aria-label="Lunch">
            🍽️
          </span>
        ) : (
          (teachers.length ? teachers : [null]).map((f, i) => <FacultyAvatar key={i} faculty={f} size="cell" />)
        )}
      </div>
      <div className="timetable-cell-beside">
        <div className="cell-top-meta">
          <span className="cell-time-tag">{time}</span>
          <div className="cell-badges">
            {isCurrent && <span className="current-badge">Now</span>}
            {slot.isOverride && <span className="override-badge">Override</span>}
          </div>
        </div>
        <div className="cell-subject-wrap">
          <span className="cell-subject">{subject}</span>
          {slot.subject?.electiveTag && (
            <span className="elective-tag-badge" title={`Elective Track: ${slot.subject.electiveTag}`}>
              {slot.subject.electiveTag}
            </span>
          )}
        </div>
        <div className="cell-meta-row">
          <span className="cell-faculty-name">{faculty}</span>
          {!isLunch && <span className="cell-room-tag">{roomLabel}</span>}
        </div>
      </div>
      {!isLunch && <span className="cell-arrow" aria-hidden="true">↗</span>}
    </button>
  )
}
