import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, logout, getDashboardPath } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { to: '/machines', label: 'Machines' },
    { to: '/transport', label: 'Transport' },
    { to: '/schedule', label: 'Schedule' },
    { to: '/docs', label: 'API Docs' },
  ];

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9F7] text-[#14231A]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E3E7E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-[#14231A] whitespace-nowrap shrink-0"
          >
            AgriSync
          </Link>

          {/* Zone 2: 4 single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5A50]"
          >
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  isActive(link.to)
                    ? 'text-[#1E5C3A] border-[#1E5C3A]'
                    : 'border-transparent hover:text-[#14231A]'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            {isAuthenticated && user ? (
              <Link
                to={getDashboardPath(user.role)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1E5C3A] rounded-lg hover:bg-[#17482D] transition-colors whitespace-nowrap shrink-0"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1E5C3A] rounded-lg hover:bg-[#17482D] transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 -mr-2 text-[#14231A] rounded-lg hover:bg-[#EEF1EC] min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile menu drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#E3E7E1] bg-white px-4 py-3 space-y-1"
          >
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive(link.to)
                    ? 'bg-[#EDF4EF] text-[#1E5C3A]'
                    : 'text-[#314137] hover:bg-[#F3F5F2]'
                }`}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 mt-2 border-t border-[#E3E7E1] flex flex-col gap-2">
              {isAuthenticated && user ? (
                <>
                  <Link
                    to={getDashboardPath(user.role)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#1E5C3A]"
                  >
                    Open Dashboard ({user.fullName})
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-4 py-2.5 rounded-lg text-sm font-medium text-[#4A5A50] border border-[#D4DAD2]"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#1E5C3A]"
                >
                  Sign in
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#E3E7E1] bg-white mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#58675E]">
          <div>
            <span className="font-display font-semibold text-[#14231A]">AgriSync</span>
            <span className="mx-2 text-[#B8C2BA]" aria-hidden="true">·</span>
            <span>Palnadu, Guntur, Kakinada, Konaseema, East Godavari</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/machines" className="hover:text-[#14231A]">Machines</Link>
            <Link to="/transport" className="hover:text-[#14231A]">Transport</Link>
            <Link to="/schedule" className="hover:text-[#14231A]">Schedule</Link>
            <Link to="/docs" className="hover:text-[#14231A]">API Docs</Link>
            <Link to="/register" className="hover:text-[#14231A]">Create Account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
