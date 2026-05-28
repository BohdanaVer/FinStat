import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function HrPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
      <div className="bg-white rounded-2xl shadow-md p-10 text-center">
        <h1 className="text-xl font-semibold text-gray-800">Ви увійшли як Відділ Кадрів</h1>
        <p className="text-sm text-gray-400 mt-2">Функціонал модуля в розробці</p>
      </div>
      <button
        onClick={handleLogout}
        className="text-sm text-gray-500 hover:text-red-600 transition-colors"
      >
        Вийти
      </button>
    </div>
  );
}
