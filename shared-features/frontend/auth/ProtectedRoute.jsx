import { Navigate, Outlet, useLocation } from 'react-router-dom'
import Loader from '../components/Loader.jsx'
import { useAuth } from './AuthContext.jsx'

/**
 * UX-level route guard only. Backend endpoints independently enforce
 * authentication and permissions.
 */
function ProtectedRoute() {
  const { isAuthenticated, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <Loader label="Checking session" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}

export default ProtectedRoute
