import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Footer from './components/Footer.jsx'
import Navbar from './components/Navbar.jsx'
import { ToastProvider } from './components/Toast.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import useAuth from './hooks/useAuth.js'
import AdminLogin from './pages/AdminLogin.jsx'
import HomePage from './pages/HomePage.jsx'

const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'))
const AllTimetablesPage = lazy(() => import('./pages/AllTimetablesPage.jsx'))
const AvailabilitySearchPage = lazy(() => import('./pages/AvailabilitySearchPage.jsx'))
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage.jsx'))
const DesignerPage = lazy(() => import('./pages/DesignerPage.jsx'))
const LiveMonitorPage = lazy(() => import('./pages/LiveMonitorPage.jsx'))
const UploadPreviewPage = lazy(() => import('./pages/UploadPreviewPage.jsx'))
const CRDashboard = lazy(() => import('./pages/CRDashboard.jsx'))
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard.jsx'))
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage.jsx'))
const TimetablePage = lazy(() => import('./pages/TimetablePage.jsx'))

function MustChangePasswordGuard() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (user?.mustChangePassword && location.pathname !== '/change-password') {
      navigate('/change-password', { replace: true })
    }
  }, [user, location.pathname, navigate])

  return null
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <MustChangePasswordGuard />
          <div className="site-shell">
            <a href="#main-content" className="skip-link">Skip to main content</a>
            <Navbar />
            <main id="main-content" tabIndex="-1">
              <ErrorBoundary>
                <Suspense fallback={<div className="schedule-state" role="status">Loading…</div>}>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/timetables" element={<AllTimetablesPage />} />
                    <Route path="/search" element={<AvailabilitySearchPage />} />
                    <Route path="/timetable/:classId" element={<TimetablePage />} />
                    <Route path="/login" element={<AdminLogin />} />
                    <Route path="/cr/login" element={<Navigate to="/login" replace />} />
                    <Route path="/cr/dashboard" element={<CRDashboard />} />
                    <Route path="/faculty/dashboard" element={<FacultyDashboard />} />
                    <Route path="/admin/login" element={<Navigate to="/login" replace />} />
                    <Route path="/change-password" element={<ChangePasswordPage />} />
                    <Route path="/admin/dashboard" element={<AdminDashboard />} />
                    <Route path="/admin/designer" element={<DesignerPage />} />
                    <Route path="/admin/designer/:classId" element={<DesignerPage />} />
                    <Route path="/admin/live-monitor" element={<LiveMonitorPage />} />
                    <Route path="/admin/monitor" element={<LiveMonitorPage />} />
                    <Route path="/admin/upload-preview" element={<UploadPreviewPage />} />
                    <Route path="*" element={<PlaceholderPage kind="notFound" />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </main>
            <Footer />
          </div>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
