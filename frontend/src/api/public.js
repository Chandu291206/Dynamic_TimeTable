import { apiGet } from './client.js'

export const getClasses = (options) => apiGet('/api/classes', options)
export const getApiHealth = (options) => apiGet('/api/health', options)
export const getTimetable = (classId, date, options) => apiGet(`/api/timetable/${encodeURIComponent(classId)}?date=${encodeURIComponent(date)}`, options)
export const getWeeklyTimetable = (classId, date, options) => apiGet(`/api/timetable/${encodeURIComponent(classId)}/weekly?date=${encodeURIComponent(date)}`, options)
export const getTimetableJson = (classId, options) => apiGet(`/api/timetable/${encodeURIComponent(classId)}/json`, options)
export const searchAvailability = (date, time, q = '', options) => {
  const params = new URLSearchParams()
  if (date) params.set('date', date)
  if (time) params.set('time', time)
  if (q) params.set('q', q)
  return apiGet(`/api/search/availability?${params.toString()}`, options)
}
