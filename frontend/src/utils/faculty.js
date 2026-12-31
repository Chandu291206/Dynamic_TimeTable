/** Both teachers of a lab session (or the single one of a theory class). */
export const slotFaculty = (slot) => [slot?.faculty, slot?.batchBFaculty].filter(Boolean)

export const facultyNames = (slot, fallback = 'TBA') =>
  slotFaculty(slot).map((f) => f.name).join(' & ') || fallback
