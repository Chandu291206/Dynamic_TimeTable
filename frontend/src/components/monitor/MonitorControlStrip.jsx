function midpointTime(startTime, endTime) {
  const [sh, sm] = String(startTime || '09:00').split(':').map(Number)
  const [eh, em] = String(endTime || '09:50').split(':').map(Number)
  const mid = Math.floor(((sh * 60 + sm) + (eh * 60 + em)) / 2)
  const hh = String(Math.floor(mid / 60)).padStart(2, '0')
  const mm = String(mid % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export default function MonitorControlStrip({
  isLiveMode,
  wallClock,
  selectedDate,
  selectedTime,
  dayName,
  autoRefresh,
  periods = [],
  onResetToNow,
  onSetTime,
  onToggleAutoRefresh,
}) {
  return (
    <div className="monitor-control-strip">
      <div className="monitor-clock-card">
        <div className="monitor-clock-header">
          <span className={`status-badge-live ${isLiveMode ? 'status-badge-live--active' : 'status-badge-live--sim'}`}>
            {isLiveMode ? '● REAL-TIME STREAM' : '⏱ SIMULATED OBSERVATION'}
          </span>
          <button
            type="button"
            className={`button button--mini ${isLiveMode ? 'button--disabled' : 'button--primary'}`}
            onClick={onResetToNow}
            title="Reset to current real-time clock"
            disabled={isLiveMode}
          >
            Jump to Live Now
          </button>
        </div>
        <div className="monitor-clock-display">
          <span className="clock-digits">
            {isLiveMode ? wallClock.toLocaleTimeString('en-GB') : `${selectedTime}:00`}
          </span>
          <span className="clock-sublabel">
            {isLiveMode
              ? wallClock.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
              : `${selectedDate} (${dayName || 'Day'})`}
          </span>
        </div>
      </div>

      {/* Time & Date Scrub Controls */}
      <div className="monitor-scrub-controls">
        <div className="scrub-row">
          <div className="scrub-field">
            <label htmlFor="monitor-date-input">Observe Date:</label>
            <input
              id="monitor-date-input"
              type="date"
              className="input-field"
              value={selectedDate}
              onChange={(e) => onSetTime(null, e.target.value)}
            />
          </div>

          <div className="scrub-field">
            <label htmlFor="monitor-time-input">Observe Time (HH:MM):</label>
            <input
              id="monitor-time-input"
              type="time"
              className="input-field"
              value={selectedTime}
              onChange={(e) => onSetTime(e.target.value, null)}
            />
          </div>

          <div className="scrub-field" style={{ alignSelf: 'flex-end' }}>
            <label className="checkbox-label" title="Automatically poll server every 25 seconds">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => onToggleAutoRefresh(e.target.checked)}
              />
              Auto-refresh (25s)
            </label>
          </div>
        </div>

        {/* Quick Period Buttons */}
        <div className="quick-periods-row">
          <span className="quick-periods-label">Jump to Period:</span>
          <div className="quick-period-pills">
            {periods.map((p) => {
              const midTime = midpointTime(p.startTime, p.endTime)
              const label = p.isBreak
                ? `Lunch (${p.startTime})`
                : `P${p.periodNumber || p.order} (${p.startTime})`
              return (
                <button
                  key={p.id || `${p.startTime}-${p.endTime}`}
                  type="button"
                  className={`quick-period-btn ${selectedTime === midTime ? 'active' : ''}`}
                  onClick={() => onSetTime(midTime, null)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
