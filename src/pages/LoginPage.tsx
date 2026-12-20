import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, claimAdmin, getDashboardPath } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from;

  const [mode, setMode] = useState<'login' | 'admin-claim'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminName, setAdminName] = useState('AgriSync Admin');
  const [adminEmail, setAdminEmail] = useState('admin@agrisync.in');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get<{ adminConfigured: boolean }>('/auth/admin-status')
      .then(({ data }) => setAdminConfigured(data.adminConfigured))
      .catch(() => setAdminConfigured(true));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const signedIn = await login(email, password);
      navigate(fromPath || getDashboardPath(signedIn.role), { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const admin = await claimAdmin(adminName, adminEmail, adminPassword);
      navigate(getDashboardPath(admin.role), { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Could not provision admin account.'));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('AgriDemo@123');
    setError('');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-14">
      <div className="bg-white border border-[#DCE2DA] rounded-2xl p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[#14231A]">
          {mode === 'login' ? 'Sign in to AgriSync' : 'First-run Admin setup'}
        </h1>
        <p className="text-sm text-[#58675E] mt-1">
          {mode === 'login'
            ? 'Access your bookings, machines, vehicles, or schedule.'
            : 'Provision the separate administrator account once. Public signup cannot create admins.'}
        </p>

        {!adminConfigured && (
          <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-[#ECEFE9] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#14231A] shadow-sm' : 'text-[#4A5A50]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin-claim');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                mode === 'admin-claim' ? 'bg-white text-[#14231A] shadow-sm' : 'text-[#4A5A50]'
              }`}
            >
              Admin setup
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.in"
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleClaimAdmin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-name" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Admin name
              </label>
              <input
                id="admin-name"
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Admin email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
            <div>
              <label htmlFor="admin-pass" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Choose admin password (min 8 chars)
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={8}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] bg-[#14231A] text-white text-sm font-semibold rounded-lg hover:bg-[#1F3528] cursor-pointer"
            >
              {loading ? 'Provisioning...' : 'Claim Admin Access'}
            </button>
          </form>
        )}

        {/* Quick demo fills */}
        <div className="mt-7 pt-5 border-t border-[#ECEFE9]">
          <p className="text-xs font-medium text-[#58675E] mb-2.5">Fill a demo account</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('farmer@agrisync.in')}
              className="py-2 px-2.5 text-xs font-semibold text-[#1E5C3A] bg-[#EDF4EF] rounded-lg hover:bg-[#E1EDE4] cursor-pointer"
            >
              Farmer
            </button>
            <button
              type="button"
              onClick={() => fillDemo('owner@agrisync.in')}
              className="py-2 px-2.5 text-xs font-semibold text-[#1E5C3A] bg-[#EDF4EF] rounded-lg hover:bg-[#E1EDE4] cursor-pointer"
            >
              Machine Owner
            </button>
            <button
              type="button"
              onClick={() => fillDemo('vehicle@agrisync.in')}
              className="py-2 px-2.5 text-xs font-semibold text-[#1E5C3A] bg-[#EDF4EF] rounded-lg hover:bg-[#E1EDE4] cursor-pointer"
            >
              Vehicle Owner
            </button>
          </div>
        </div>

        <p className="mt-5 text-sm text-[#58675E] text-center">
          New to AgriSync?{' '}
          <Link to="/register" className="font-semibold text-[#1E5C3A] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
