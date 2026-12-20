import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from './StatusText';

export function DashboardHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E1E6DE]">
      <div>
        {user && (
          <p className="text-xs text-[#58675E] mb-1">
            <span>{roleLabel(user.role)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{user.fullName}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{user.district}</span>
          </p>
        )}
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14231A]">{title}</h1>
        <p className="text-sm text-[#4A5A50] mt-1">{subtitle}</p>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="self-start sm:self-auto px-4 py-2 text-sm font-medium text-[#4A5A50] bg-white border border-[#DCE2DA] rounded-lg hover:text-[#14231A] hover:border-[#9CA9A0] whitespace-nowrap shrink-0 cursor-pointer"
      >
        Sign out
      </button>
    </div>
  );
}
