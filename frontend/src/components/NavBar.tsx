import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

interface NavLink {
  to: string;
  label: string;
  /** Роут вважається активним лише як точний збіг, якщо не вказано exact: false. */
  exact?: boolean;
}

const asuLinks: NavLink[] = [
  { to: '/asu', label: 'Імпорт', exact: false },
  { to: '/asu/coefficients', label: 'Коефіцієнти' },
  { to: '/asu/constructor', label: 'Конструктор звітів' },
  { to: '/asu/aggregate', label: 'Зведені звіти' },
];

const hrLinks: NavLink[] = [
  { to: '/hr', label: 'Відділення та лікарі', exact: false },
  { to: '/hr/professions', label: 'Професії' },
  { to: '/hr/plan', label: 'План' },
];

export default function NavBar() {
  const { logout, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => { logout(); navigate('/login'); };

  // ADMIN бачить той розділ, у якому зараз перебуває.
  const isHrSection = location.pathname.startsWith('/hr');
  const links = isHrSection ? hrLinks : asuLinks;
  const brand = isHrSection ? 'FinStat — Кадри' : 'FinStat — АСУ';

  const isActiveLink = ({ to, exact }: NavLink) => {
    if (exact === false) {
      // Кореневий роут розділу: активний лише коли не відкрито жоден під-роут.
      const subRoutes = links.filter((l) => l.to !== to).map((l) => l.to);
      return location.pathname.startsWith(to) && !subRoutes.some((s) => location.pathname.startsWith(s));
    }
    return location.pathname === to;
  };

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-6">
        <span className="text-sm font-semibold text-gray-700">{brand}</span>
        {links.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className={`text-xs font-medium transition-colors ${
              isActiveLink(link)
                ? 'text-blue-600 border-b-2 border-blue-600 pb-0.5'
                : 'text-gray-500 hover:text-blue-600'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-4">
        {role === 'ADMIN' && (
          <Link
            to={isHrSection ? '/asu' : '/hr'}
            className="text-xs text-gray-400 hover:text-blue-600 transition-colors"
          >
            {isHrSection ? 'До АСУ' : 'До Кадрів'}
          </Link>
        )}
        <button
          onClick={handleLogout}
          className="text-xs text-gray-400 hover:text-red-500 transition-colors"
        >
          Вийти
        </button>
      </div>
    </header>
  );
}
