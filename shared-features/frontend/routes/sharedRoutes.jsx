import { Route } from 'react-router-dom'
import ProfilePage from '../pages/ProfilePage.jsx'
import UserManagement from '../pages/UserManagement.jsx'
import RbacManagement from '../pages/RbacManagement.jsx'
import FileManager from '../pages/FileManager.jsx'
import DocumentTemplates from '../pages/DocumentTemplates.jsx'
import EmailCenter from '../pages/EmailCenter.jsx'
import AuditLogs from '../pages/AuditLogs.jsx'

const sharedRoutes = [
  <Route key="shared-profile" path="profile" element={<ProfilePage />} />,
  <Route key="shared-users" path="admin/users" element={<UserManagement />} />,
  <Route key="shared-rbac" path="admin/rbac" element={<RbacManagement />} />,
  <Route key="shared-files" path="admin/files" element={<FileManager />} />,
  <Route key="shared-documents" path="admin/documents" element={<DocumentTemplates />} />,
  <Route key="shared-emails" path="admin/emails" element={<EmailCenter />} />,
  <Route key="shared-audit" path="admin/audit-logs" element={<AuditLogs />} />,
]

export default sharedRoutes
