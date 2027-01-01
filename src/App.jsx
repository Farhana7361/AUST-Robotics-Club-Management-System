import AppRoutes from './routes/AppRoutes.jsx'
import { ToastProvider } from '../shared-features/frontend/components/Toast.jsx'

function App() {
  return (
    <ToastProvider>
      <AppRoutes />
    </ToastProvider>
  )
}

export default App
