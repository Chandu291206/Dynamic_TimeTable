import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getClasses } from '../api/public.js'
import { getDefaultClassId, setDefaultClassId } from '../utils/defaultClass.js'

const PICKER_STORAGE_KEY = 'tt_home_picker'

function loadSavedPicker() {
  try {
    const raw = localStorage.getItem(PICKER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export default function HomePage() {
  const navigate = useNavigate()
  const [classes, setClasses] = useState([])
  const [status, setStatus] = useState('loading')
  const defaultClassId = getDefaultClassId()
  const savedPicker = useMemo(() => loadSavedPicker(), [])

  const [selectedYear, setSelectedYear] = useState(() => savedPicker?.year || '')
  const [selectedBranch, setSelectedBranch] = useState(() => savedPicker?.branch || '')
  const [selectedSection, setSelectedSection] = useState(() => savedPicker?.section || '')

  useEffect(() => {
    document.title = 'GRIET Timetable'
    if (defaultClassId && !sessionStorage.getItem('tt_default_redirected')) {
      sessionStorage.setItem('tt_default_redirected', '1')
      navigate(`/timetable/${defaultClassId}`, { replace: true })
      return
    }

    const controller = new AbortController()
    getClasses({ signal: controller.signal })
      .then((resData) => {
        const availableClasses = Array.isArray(resData) ? resData : (Array.isArray(resData?.data) ? resData.data : [])
        setClasses(availableClasses)

        if (!selectedYear && defaultClassId) {
          const def = availableClasses.find((c) => String(c.id) === String(defaultClassId))
          if (def) {
            setSelectedYear(String(def.year))
            setSelectedBranch(def.branch)
            setSelectedSection(def.section)
          }
        }
        setStatus('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('ready')
      })
    return () => controller.abort()
  }, [defaultClassId, navigate, selectedYear])

  const years = useMemo(
    () => [...new Set(classes.map((c) => String(c.year)))].sort((a, b) => Number(a) - Number(b)),
    [classes],
  )

  const branches = useMemo(() => {
    if (!selectedYear) return []
    return [...new Set(classes.filter((c) => String(c.year) === selectedYear).map((c) => c.branch))].sort()
  }, [classes, selectedYear])

  const sections = useMemo(() => {
    if (!selectedYear || !selectedBranch) return []
    return [
      ...new Set(
        classes
          .filter((c) => String(c.year) === selectedYear && c.branch === selectedBranch)
          .map((c) => c.section),
      ),
    ].sort()
  }, [classes, selectedYear, selectedBranch])

  const matchedClass = useMemo(
    () =>
      classes.find(
        (c) =>
          String(c.year) === selectedYear &&
          c.branch === selectedBranch &&
          c.section === selectedSection,
      ) || null,
    [classes, selectedYear, selectedBranch, selectedSection],
  )

  const handleOpenSelected = (e) => {
    e.preventDefault()
    if (!matchedClass) return
    try {
      localStorage.setItem(
        PICKER_STORAGE_KEY,
        JSON.stringify({ year: selectedYear, branch: selectedBranch, section: selectedSection }),
      )
    } catch {
      // ignore storage errors
    }
    setDefaultClassId(matchedClass.id)
    navigate(`/timetable/${matchedClass.id}`)
  }

  return (
    <section className="home" aria-labelledby="welcome-heading">
      <div className="home-inner">
        <p className="kicker">GRIET · Academic rhythm</p>
        <h1 id="welcome-heading">
          Your day, <em>on time.</em>
        </h1>
        <p className="lede">
          A clear view of the timetable for the class you belong to—built for focused mornings, smoother transitions, and fewer missed periods.
        </p>

        <form className="selector-panel home-picker-panel" onSubmit={handleOpenSelected}>
          <div className="home-picker-fields">
            <div className="home-picker-field">
              <label htmlFor="home-year" className="field-label">Year</label>
              <select
                id="home-year"
                className="select-input"
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(e.target.value)
                  setSelectedBranch('')
                  setSelectedSection('')
                }}
              >
                <option value="">Select year</option>
                {years.map((y) => (
                  <option key={y} value={y}>Year {y}</option>
                ))}
              </select>
            </div>

            <div className="home-picker-field">
              <label htmlFor="home-branch" className="field-label">Branch</label>
              <select
                id="home-branch"
                className="select-input"
                value={selectedBranch}
                disabled={!selectedYear}
                onChange={(e) => {
                  setSelectedBranch(e.target.value)
                  setSelectedSection('')
                }}
              >
                <option value="">Select branch</option>
                {branches.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>

            <div className="home-picker-field">
              <label htmlFor="home-section" className="field-label">Section</label>
              <select
                id="home-section"
                className="select-input"
                value={selectedSection}
                disabled={!selectedBranch}
                onChange={(e) => setSelectedSection(e.target.value)}
              >
                <option value="">Select section</option>
                {sections.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="home-picker-actions">
            <button
              type="submit"
              className="button button--cta"
              disabled={!matchedClass}
            >
              Open timetable <span aria-hidden="true">→</span>
            </button>
            <Link className="text-link" to="/timetables" style={{ fontSize: '0.9rem' }}>
              View all {status === 'ready' && classes.length > 0 ? `${classes.length} ` : ''}timetables →
            </Link>
          </div>
        </form>

        <div className="fact-strip" aria-label="Service highlights">
          <span><b>01</b> Live class list</span>
          <span><b>02</b> Daily & weekly view</span>
          <span><b>03</b> Verified faculty profiles</span>
        </div>
      </div>
    </section>
  )
}
