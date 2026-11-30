// Copied verbatim from frontend/src/api/faculty.js (kept in sync by src/__tests__/shared-parity.test.js).
import { apiGet, apiPost } from './client.js'

export const getFacultyDashboard = (options) => apiGet('/api/faculty/dashboard', options)
export const scrapeMyFacultyProfile = (options) => apiPost('/api/faculty/scrape-profile', {}, options)
