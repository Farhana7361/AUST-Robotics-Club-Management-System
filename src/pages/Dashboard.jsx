import { CalendarCog, Users, ClipboardList, FileText } from 'lucide-react'
import ModuleCard from '../../shared-features/frontend/components/ModuleCard.jsx'
import { useAuth } from '../../shared-features/frontend/auth/AuthContext.jsx'
export default function Dashboard() {
  const { user } = useAuth()
  const cards = [
    [
      CalendarCog,
      'My events',
      'Register, open your QR pass and view published results and certificates.',
      '/portal',
    ],
    [
      FileText,
      'Forms & applications',
      'Apply for recruitment, workshops and bootcamps. Track your decisions.',
      '/administration/forms',
    ],
    [
      ClipboardList,
      'Team tasks',
      'Track deadlines, submit work, review revisions and discuss assignments.',
      '/administration/tasks',
    ],
    [Users, 'Panel certificates', 'Download recognition for your executive panel service.', '/awards'],
  ]
  if (user.admin)
    cards.push(
      [
        CalendarCog,
        'Event management',
        'Configure events, registration forms, staff, services and results.',
        '/events',
      ],
      [
        Users,
        'Club administration',
        'Manage executive panels, membership, applications and campaigns.',
        '/administration',
      ],
    )
  return (
    <section>
      <p className="font-mono text-xs uppercase tracking-widest text-brand-400">AUST Robotics Club</p>
      <h1 className="my-6 text-3xl">Welcome, {user.fullName}</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        {cards.map(([icon, title, description, to]) => (
          <ModuleCard
            key={to}
            icon={icon}
            title={title}
            description={description}
            to={to}
            status="Open"
          />
        ))}
      </div>
    </section>
  )
}
