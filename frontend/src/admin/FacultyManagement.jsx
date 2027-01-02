import { useEffect, useMemo, useState } from 'react'
import {
  createFaculty,
  deleteFaculty,
  getAdminFaculty,
  scrapeFacultyWeb,
  triggerFacultySync,
  updateFaculty,
} from '../api/admin.js'
import FacultyAvatar from '../components/FacultyAvatar.jsx'
import { listStoredBrowserPdfs, processPdfQueue } from '../utils/facultyPdfStorage.js'

export default function FacultyManagement() {
  const [facultyList, setFacultyList] = useState([])
  const [syncStatus, setSyncStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [scrapingWeb, setScrapingWeb] = useState(false)
  const [scrapingId, setScrapingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [storedPdfIds, setStoredPdfIds] = useState([])

  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [profileFilter, setProfileFilter] = useState('ALL')

  // Form states
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    department: '',
    designation: '',
    qualification: '',
    staffId: '',
    email: '',
  })
  const [submitting, setSubmitting] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [facRes, browserPdfs] = await Promise.all([
        getAdminFaculty(),
        listStoredBrowserPdfs().catch(() => []),
      ])
      setFacultyList(facRes.data || [])
      setStoredPdfIds(browserPdfs.map((p) => p.facultyId))
    } catch (err) {
      setError(err.message || 'Failed to load faculty records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const departmentOptions = useMemo(() => {
    const set = new Set()
    for (const f of facultyList) {
      if (f.department && f.department.trim()) {
        set.add(f.department.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [facultyList])

  const filteredFaculty = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return facultyList.filter((f) => {
      if (departmentFilter !== 'ALL' && (f.department || '').trim() !== departmentFilter) {
        return false
      }
      if (profileFilter === 'HAS_PHOTO' && !f.imageSourceUrl && !f.imageUrl) {
        return false
      }
      if (profileFilter === 'NO_PHOTO' && (f.imageSourceUrl || f.imageUrl)) {
        return false
      }
      if (profileFilter === 'HAS_PROFILE' && !f.profileSourceUrl) {
        return false
      }
      if (profileFilter === 'NO_PROFILE' && f.profileSourceUrl) {
        return false
      }
      if (q) {
        const haystack = [
          f.name,
          f.staffId,
          f.email,
          f.department,
          f.designation,
          f.qualification,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [facultyList, searchQuery, departmentFilter, profileFilter])

  const hasActiveFilters = searchQuery.trim() !== '' || departmentFilter !== 'ALL' || profileFilter !== 'ALL'

  const handleSync = async () => {
    setSyncing(true)
    setSyncStatus(null)
    setError('')
    setSuccess('')
    try {
      const res = await triggerFacultySync()
      setSyncStatus(res?.data || null)
      setSuccess(`Faculty synchronization completed: ${res.data?.created ?? 0} created, ${res.data?.updated ?? 0} updated, ${res.data?.unchanged ?? 0} unchanged.`)
      await loadData()
    } catch (err) {
      setError(err.message || 'Faculty synchronization failed.')
      // Refresh the bar so it shows this run and its reason, not the previous one.
      const latest = await getAdminFacultySyncStatus().catch(() => null)
      if (latest?.data) setSyncStatus(latest.data)
    } finally {
      setSyncing(false)
    }
  }

  const handleScrapeWeb = async (id = null) => {
    if (id) {
      setScrapingId(id)
    } else {
      setScrapingWeb(true)
    }
    setError('')
    setSuccess('')
    try {
      const res = await scrapeFacultyWeb(id)
      const matched = res.data?.matchedCount ?? 0
      const updated = res.data?.updatedCount ?? 0
      const assigned = res.data?.imageUrlsAssigned ?? 0
      const pdfQueue = res.data?.pdfQueue ?? []

      if (pdfQueue.length > 0) {
        setSuccess(
          `HTML scraping complete (matched ${matched}, updated ${updated}). Now continuing with ${pdfQueue.length} queued PDF profile(s) into local browser storage...`
        )
        const pdfResult = await processPdfQueue(pdfQueue, (p) => {
          setSuccess(
            `Processing queued PDF profiles in browser storage (${p.current}/${p.total}): ${p.item.name}...`
          )
        })
        setSuccess(
          `Web scraping finished: matched ${matched} faculty, updated ${updated} records, assigned ${assigned} image URLs. Processed ${pdfResult.total} queued PDF profile(s) (synchronized ${pdfResult.valuesSent} extracted values and cleaned up temporary local browser storage).`
        )
      } else {
        setSuccess(
          `Web profile scraping finished: matched ${matched} faculty, updated ${updated} records, assigned ${assigned} image URLs.`
        )
      }
      await loadData()
    } catch (err) {
      setError(err.message || 'Web scraping failed.')
    } finally {
      setScrapingWeb(false)
      setScrapingId(null)
    }
  }

  const handleOpenAdd = () => {
    setEditingId(null)
    setFormData({
      name: '',
      department: '',
      designation: '',
      qualification: '',
      staffId: '',
      email: '',
    })
    setShowForm(true)
  }

  const handleOpenEdit = (faculty) => {
    setEditingId(faculty.id)
    setFormData({
      name: faculty.name || '',
      department: faculty.department || '',
      designation: faculty.designation || '',
      qualification: faculty.qualification || '',
      staffId: faculty.staffId || '',
      email: faculty.email || '',
    })
    setShowForm(true)
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (!formData.name.trim()) {
      setError('Faculty name is required.')
      return
    }
    if (!formData.staffId.trim()) {
      setError('Staff ID is required.')
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      if (editingId) {
        await updateFaculty(editingId, formData)
        setSuccess(`Faculty '${formData.name}' updated successfully.`)
      } else {
        await createFaculty(formData)
        setSuccess(`Faculty '${formData.name}' added successfully.`)
      }
      setShowForm(false)
      await loadData()
    } catch (err) {
      setError(err.message || 'Could not save faculty record.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete '${name}'? This cannot be undone.`)) {
      return
    }
    setError('')
    setSuccess('')
    try {
      await deleteFaculty(id)
      setSuccess(`Faculty '${name}' removed.`)
      await loadData()
    } catch (err) {
      setError(err.message || 'Could not delete faculty member. They may be referenced in scheduled slots.')
    }
  }

  return (
    <div className="admin-section">
      <header className="admin-section-header">
        <div>
          <h2 className="admin-title">Faculty Management</h2>
          <p className="admin-subtitle">
            Manage institutional faculty records or synchronize live details from the official college staff database.
          </p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="button button--secondary"
            onClick={() => handleScrapeWeb(null)}
            disabled={scrapingWeb || syncing}
            title="Scrape faculty profiles, images, and emails from online department directories"
          >
            {scrapingWeb ? 'Scraping Web…' : '🌐 Scrape Web Profiles & Photos'}
          </button>
          <button
            type="button"
            className="button button--secondary"
            onClick={handleSync}
            disabled={syncing || scrapingWeb}
          >
            {syncing ? 'Synchronizing…' : '↻ Sync From Official GRIET Website'}
          </button>
          <button type="button" className="button" onClick={handleOpenAdd}>
            + Add Faculty
          </button>
        </div>
      </header>

      {/* Sync Status Banner */}
      {syncStatus && (
        <>
          <div className="sync-status-strip">
            <span className="sync-dot" data-status={syncStatus.status} />
            <span>
              <b>Last official sync:</b> {syncStatus.status}
              {syncStatus.finishedAt && ` · ${new Date(syncStatus.finishedAt).toLocaleString()}`}
            </span>
            {syncStatus.status === 'FAILED' ? (
              <span className="sync-error">{syncStatus.error || 'No reason was recorded.'}</span>
            ) : (
              <span className="sync-counts">
                Created: <b>{syncStatus.created ?? 0}</b> | Updated: <b>{syncStatus.updated ?? 0}</b> | Unchanged: <b>{syncStatus.unchanged ?? 0}</b> | Skipped: <b>{syncStatus.skipped ?? 0}</b> | Failed: <b>{syncStatus.failed ?? 0}</b>
              </span>
            )}
          </div>
          {syncStatus?.issues && syncStatus.issues.length > 0 && (
            <div className="form-warning-alert" role="status" style={{ margin: '0.75rem 0', padding: '0.75rem 1rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px' }}>
              <b>⚠ Sync Review Notice:</b> {syncStatus.issues.length} item(s) skipped or flagged during last sync:
              <ul style={{ margin: '0.5rem 0 0 1.25rem', fontSize: '0.875rem' }}>
                {syncStatus.issues.slice(0, 5).map((issue, idx) => (
                  <li key={idx}>
                    <code>{issue.type}</code>: {issue.name || issue.staffId || 'Unknown'} — {issue.reason || issue.error || 'Review needed'}
                  </li>
                ))}
                {syncStatus.issues.length > 5 && (
                  <li>...and {syncStatus.issues.length - 5} more issues.</li>
                )}
              </ul>
            </div>
          )}
        </>
      )}

      {error && (
        <div className="form-error-alert" role="alert">
          <span aria-hidden="true">⚠</span>
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="form-success-alert" role="status">
          <span aria-hidden="true">✓</span>
          <p>{success}</p>
        </div>
      )}

      {/* Faculty Add / Edit Modal / Form Drawer */}
      {showForm && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal-card">
            <header className="admin-modal-header">
              <h3>{editingId ? 'Edit Faculty Member' : 'Add New Faculty Member'}</h3>
              <button
                type="button"
                className="dialog-close"
                onClick={() => setShowForm(false)}
                aria-label="Close form"
              >
                ×
              </button>
            </header>
            <form onSubmit={handleSave} className="admin-form">
              <div className="form-grid">
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-name">Full Name *</label>
                  <input
                    id="fac-name"
                    type="text"
                    className="text-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-dept">Department</label>
                  <input
                    id="fac-dept"
                    type="text"
                    className="text-input"
                    placeholder="e.g. CSE-AIML"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-desig">Designation</label>
                  <input
                    id="fac-desig"
                    type="text"
                    className="text-input"
                    placeholder="e.g. Assistant Professor"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-qual">Qualification</label>
                  <input
                    id="fac-qual"
                    type="text"
                    className="text-input"
                    placeholder="e.g. M.Tech, Ph.D"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-staffid">Staff ID *</label>
                  <input
                    id="fac-staffid"
                    type="text"
                    className="text-input"
                    placeholder="e.g. 1542"
                    value={formData.staffId}
                    onChange={(e) => setFormData({ ...formData, staffId: e.target.value })}
                    required
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label className="field-label" htmlFor="fac-email">Email</label>
                  <input
                    id="fac-email"
                    type="email"
                    className="text-input"
                    placeholder="name@griet.ac.in"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => setShowForm(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="button" disabled={submitting}>
                  {submitting ? 'Saving…' : editingId ? 'Update Faculty' : 'Create Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      {!loading && facultyList.length > 0 && (
        <div className="faculty-filter-bar" role="search" aria-label="Filter faculty directory">
          <div className="faculty-filter-search">
            <input
              type="search"
              className="text-input"
              placeholder="Search by name, staff ID, email, or designation…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search faculty"
            />
          </div>
          <div className="faculty-filter-select">
            <select
              className="select-input"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
            >
              <option value="ALL">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>
          <div className="faculty-filter-select">
            <select
              className="select-input"
              value={profileFilter}
              onChange={(e) => setProfileFilter(e.target.value)}
              aria-label="Filter by photo or profile status"
            >
              <option value="ALL">All Profiles</option>
              <option value="HAS_PHOTO">With Photo</option>
              <option value="NO_PHOTO">Missing Photo</option>
              <option value="HAS_PROFILE">With Web Profile</option>
              <option value="NO_PROFILE">Missing Web Profile</option>
            </select>
          </div>
          <div className="faculty-filter-meta">
            <span className="badge-count">
              {filteredFaculty.length} / {facultyList.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setSearchQuery('')
                  setDepartmentFilter('ALL')
                  setProfileFilter('ALL')
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Table of Faculty Records */}
      {loading ? (
        <div className="schedule-state schedule-loading">
          <span className="loading-rule" aria-hidden="true" />
          <p>Loading faculty records…</p>
        </div>
      ) : facultyList.length === 0 ? (
        <div className="admin-empty-card">
          <h3>No faculty records</h3>
          <p>You can add faculty records manually or click "Sync From Official GRIET Website" to import them automatically.</p>
        </div>
      ) : filteredFaculty.length === 0 ? (
        <div className="admin-empty-card">
          <h3>No matching faculty found</h3>
          <p>Try adjusting your search query or clearing the active filters.</p>
        </div>
      ) : (
        <div className="admin-table-wrapper admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Avatar</th>
                <th scope="col">Name</th>
                <th scope="col">Department</th>
                <th scope="col">Designation</th>
                <th scope="col">Staff ID</th>
                <th scope="col">Email</th>
                <th scope="col">Web Profile</th>
                <th scope="col" className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredFaculty.map((faculty) => (
                <tr key={faculty.id}>
                  <td>
                    <FacultyAvatar faculty={faculty} size="small" />
                  </td>
                  <td><b>{faculty.name}</b></td>
                  <td>{faculty.department || '—'}</td>
                  <td>{faculty.designation || '—'}</td>
                  <td><code>{faculty.staffId || '—'}</code></td>
                  <td>{faculty.email ? <a href={`mailto:${faculty.email}`} className="text-link">{faculty.email}</a> : '—'}</td>
                  <td>
                    {faculty.profileSourceUrl ? (
                      faculty.profileSourceUrl.toLowerCase().endsWith('.pdf') ? (
                        <a
                          href={faculty.profileSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="badge-profile-link"
                          title={
                            storedPdfIds.includes(faculty.id)
                              ? `Official PDF profile for ${faculty.name} (Stored in browser local storage)`
                              : `Official PDF profile for ${faculty.name}`
                          }
                        >
                          📄 PDF Profile {storedPdfIds.includes(faculty.id) ? '✓ (Browser Stored)' : '↗'}
                        </a>
                      ) : (
                        <a
                          href={faculty.profileSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="badge-profile-link"
                          title={`Open official web profile for ${faculty.name}`}
                        >
                          🔗 Official Profile ↗
                        </a>
                      )
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="text-right table-actions">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => handleScrapeWeb(faculty.id)}
                      disabled={scrapingId === faculty.id || scrapingWeb}
                      title="Scrape web profile and photo for this faculty member"
                    >
                      {scrapingId === faculty.id ? 'Scraping…' : '🌐 Scrape'}
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => handleOpenEdit(faculty)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-button text-button--danger"
                      onClick={() => handleDelete(faculty.id, faculty.name)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
