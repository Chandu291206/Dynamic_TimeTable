import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { uploadTimetable } from '../api/admin.js'
import { useToast } from '../components/Toast.jsx'
import useAuth from '../hooks/useAuth.js'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PREVIEW_STORAGE_KEY = 'tt_upload_preview'

function loadPreviewState() {
  try {
    const raw = sessionStorage.getItem(PREVIEW_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export default function UploadPreviewPage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const toast = useToast()
  const [previewData] = useState(loadPreviewState)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [clashes, setClashes] = useState([])

  useEffect(() => {
    document.title = 'Upload Preview · GRIET Timetable'
    if (!authLoading && (!user || (user.role !== 'ADMIN' && user.role !== 'HOD'))) {
      navigate('/login', { replace: true })
    }
  }, [authLoading, user, navigate])

  const items = previewData?.items || []
  const classesData = previewData?.classesData || []
  const fileName = previewData?.fileName || 'Excel Upload'
  const totalClashes = items.reduce((acc, p) => acc + (p.clashes?.length || 0), 0)
  const totalDuplicates = items.reduce((acc, p) => acc + (p.duplicates?.length || 0), 0)

  const handleImport = async () => {
    if (!classesData.length) return
    setSubmitting(true)
    setError('')
    setClashes([])
    try {
      const res = await uploadTimetable(classesData)
      sessionStorage.removeItem(PREVIEW_STORAGE_KEY)
      toast.success(res?.message || `Imported ${classesData.length} classes successfully.`)
      navigate('/admin/dashboard')
    } catch (err) {
      setError(err?.message || 'Failed to import timetable.')
      setClashes(Array.isArray(err?.clashes) ? err.clashes : [])
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="admin-dashboard-page" aria-labelledby="upload-preview-heading">
      <div className="admin-dashboard-wrap">
        <header className="admin-header">
          <div>
            <p className="kicker">Dry-Run Import Preview</p>
            <h1 id="upload-preview-heading">{fileName}</h1>
            <p className="admin-subtitle">
              Review added, changed, removed, and clashing slots before writing to the database.
            </p>
          </div>
          <div className="admin-header-actions">
            <Link className="button button--secondary" to="/admin/dashboard">
              ← Back to Admin Console
            </Link>
            {classesData.length > 0 && (
              <button
                type="button"
                className="button"
                onClick={handleImport}
                disabled={submitting || totalClashes > 0 || totalDuplicates > 0}
              >
                {submitting ? 'Importing…' : `Import ${classesData.length} Class${classesData.length === 1 ? '' : 'es'}`}
              </button>
            )}
          </div>
        </header>

        {error && (
          <div className="form-error-alert" role="alert" style={{ marginBottom: '1rem' }}>
            <span aria-hidden="true">⚠</span>
            <div>
              <p>{error}</p>
              {clashes.length > 0 && (
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                  {clashes.map((c, idx) => {
                    const conflictTarget = c.conflictsWith?.classLabel
                    const conflictText = conflictTarget && c.candidateClassLabel
                      ? ` (${c.candidateClassLabel} conflicts with ${conflictTarget})`
                      : ''
                    return (
                      <li key={idx}>
                        <b>{DAY_NAMES[c.day] || `Day ${c.day}`} {c.startTime}–{c.endTime}:</b> {c.message}
                        {conflictText}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {!previewData || items.length === 0 ? (
          <div className="schedule-state">
            <p className="kicker">No preview loaded</p>
            <h2>Select an Excel file from the Admin Console first.</h2>
            <Link className="button" to="/admin/dashboard">
              Go to Admin Console
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {items.map((p, idx) => {
              const hasIssues = (p.clashes?.length || 0) > 0 || (p.duplicates?.length || 0) > 0
              return (
                <div
                  key={idx}
                  className="availability-controls-card"
                  style={{
                    borderLeft: `5px solid ${hasIssues ? '#b91c1c' : '#15803d'}`,
                    marginBottom: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h2 className="section-title" style={{ margin: 0 }}>
                      Year {p.year} · {p.branch} {p.section} ({p.academicYear})
                    </h2>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {p.isNewClass && <span className="ui-badge ui-badge--success">New Class</span>}
                      <span className="ui-badge ui-badge--success">+{p.addedCount} added</span>
                      <span className="ui-badge ui-badge--warn">~{p.changedCount ?? 0} changed</span>
                      <span className="ui-badge ui-badge--warn">-{p.removedCount} removed</span>
                      <span className="ui-badge">{p.unchangedCount} unchanged</span>
                    </div>
                  </div>

                  {p.duplicates?.length > 0 && (
                    <div className="form-error-alert" role="alert" style={{ margin: 0 }}>
                      <div>
                        <strong>Duplicate slots in file:</strong>
                        <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem' }}>
                          {p.duplicates.map((d, dIdx) => (
                            <li key={dIdx}>{d}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {p.clashes?.length > 0 ? (
                    <div className="form-error-alert" role="alert" style={{ margin: 0 }}>
                      <div>
                        <strong>{p.clashes.length} Clash(es) detected:</strong>
                        <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem' }}>
                          {p.clashes.map((c, cIdx) => {
                            const ROMAN_YEAR = { 1: 'I Year', 2: 'II Year', 3: 'III Year', 4: 'IV Year' }
                            const sourceLabel = c.candidateClassLabel || `${ROMAN_YEAR[p.year] || `Year ${p.year}`} · ${p.branch} ${p.section}`.trim()
                            const conflictTarget = c.conflictsWith?.classLabel
                            return (
                              <li key={cIdx}>
                                <b>{DAY_NAMES[c.day] || `Day ${c.day}`} {c.startTime}–{c.endTime}:</b> {c.message}
                                {conflictTarget ? ` (${sourceLabel} conflicts with ${conflictTarget})` : ''}
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, color: '#15803d', fontWeight: 600 }}>
                      ✓ No clashes detected for this class.
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
