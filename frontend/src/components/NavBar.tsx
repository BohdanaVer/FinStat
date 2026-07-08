import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const links = [
  { to: '/asu', label: 'Імпорт' },
  { to: '/asu/coefficients', label: 'Коефіцієнти' },
  { to: '/asu/constructor', label: 'Конструктор звітів' },
];

export default function NavBar() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-6">
        <span className="text-sm font-semibold text-gray-700">FinStat — АСУ</span>
        {links.map(({ to, label }) => {
          const isActive = to === '/asu'
            ? location.pathname.startsWith('/asu') && !location.pathname.startsWith('/asu/coefficients') && !location.pathname.startsWith('/asu/constructor')
            : location.pathname === to;
          return (
            <Link
              key={to}
              to={to}
              className={`text-xs font-medium transition-colors ${
                isActive
                  ? 'text-blue-600 border-b-2 border-blue-600 pb-0.5'
                  : 'text-gray-500 hover:text-blue-600'
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>
      <button
        onClick={handleLogout}
        className="text-xs text-gray-400 hover:text-red-500 transition-colors"
      >
        Вийти
      </button>
    </header>
  );
}
