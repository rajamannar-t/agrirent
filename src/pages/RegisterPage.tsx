import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type { DistrictName, UserRole } from '../shared/types';

export function RegisterPage() {
  const { register, getDashboardPath } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<Exclude<UserRole, 'ADMIN'>>('FARMER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [district, setDistrict] = useState<DistrictName>('Guntur');
  const [village, setVillage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await register({
        fullName,
        email,
        phone,
        password,
        role,
        district,
        village: village || district,
      });
      navigate(getDashboardPath(user.role), { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Registration failed. Please check your details.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-12">
      <div className="bg-white border border-[#DCE2DA] rounded-2xl p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[#14231A]">Create your AgriSync account</h1>
        <p className="text-sm text-[#58675E] mt-1">
          Choose your role below. Admin accounts are provisioned separately.
        </p>

        {error && (
          <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <span className="block text-xs font-medium text-[#4A5A50] mb-1.5">I am joining as</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#ECEFE9] rounded-lg">
              {(
                [
                  { id: 'FARMER', label: 'Farmer' },
                  { id: 'MACHINERY_OWNER', label: 'Machine Owner' },
                  { id: 'VEHICLE_OWNER', label: 'Vehicle Owner' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(item.id)}
                  className={`py-2 px-1 text-xs font-semibold rounded-md cursor-pointer ${
                    role === item.id ? 'bg-white text-[#14231A] shadow-sm' : 'text-[#4A5A50]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-[#4A5A50] mb-1">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Lakshmi Devi"
              className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
            <div>
              <label htmlFor="reg-phone" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Phone number
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98480..."
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-district" className="block text-xs font-medium text-[#4A5A50] mb-1">
                District
              </label>
              <select
                id="reg-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value as DistrictName)}
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              >
                {DISTRICT_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-village" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Village / town
              </label>
              <input
                id="reg-village"
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Tenali"
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-[#4A5A50] mb-1">
              Password (min 8 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[44px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-sm text-[#58675E] text-center">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#1E5C3A] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
