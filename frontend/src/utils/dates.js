const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function todayIst(now = new Date()) {
  return istDateFormatter.format(now)
}

export function istDayIndex(now = new Date()) {
  const iso = todayIst(now)
  const jsDay = new Date(`${iso}T12:00:00Z`).getUTCDay()
  return jsDay === 0 ? -1 : jsDay - 1
}

const istTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function istNowMinutes(now = new Date()) {
  const parts = istTimeFormatter.format(now).split(':').map(Number)
  return (parts[0] || 0) * 60 + (parts[1] || 0)
}
