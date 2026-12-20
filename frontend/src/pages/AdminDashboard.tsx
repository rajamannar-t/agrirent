import { useCallback, useEffect, useState } from 'react';
import { api, extractApiError } from '../lib/api';
import type { Booking, Machine, PublicUser } from '../shared/types';
import { DashboardHeader } from '../components/DashboardHeader';
import { bookingStatusMeta, formatINR, roleLabel } from '../components/StatusText';

interface AdminOverviewResponse {
  counts: {
    users: number;
    farmers: number;
    machineryOwners: number;
    vehicleOwners: number;
    machines: number;
    vehicles: number;
    bookings: number;
    activeBookings: number;
    transportLoads: number;
    revenueRecorded: number;
    tripsSavedByFFD: number;
  };
  users: PublicUser[];
  machines: Machine[];
  bookings: Booking[];
}

export function AdminDashboard() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminOverviewResponse>('/admin/overview');
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err, 'Could not load admin overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleToggleUser = async (userId: string) => {
    setError('');
    try {
      await api.patch(`/admin/users/${userId}/toggle`);
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not toggle user status.'));
    }
  };

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-64 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <DashboardHeader
        title="Admin console"
        subtitle="Manage registered accounts, machinery listings, bookings, and shared transport savings."
      />

      {error && (
        <div role="alert" className="mt-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-b border-[#E1E6DE]">
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{data.counts.users}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Total users</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{data.counts.machines}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Machines listed</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#1E5C3A] tabular-nums">
            {formatINR(data.counts.revenueRecorded)}
          </p>
          <p className="text-xs text-[#58675E] mt-0.5">Payments recorded</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#1E5C3A] tabular-nums">
            {data.counts.tripsSavedByFFD}
          </p>
          <p className="text-xs text-[#58675E] mt-0.5">Trips saved (FFD)</p>
        </div>
      </div>

      {/* Users Table */}
      <section className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A] mb-4">Users ({data.users.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Email</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 pr-4 font-medium">District</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFE9]">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium text-[#14231A]">{u.fullName}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[#4A5A50]">{u.email}</td>
                  <td className="py-2.5 pr-4 text-[#4A5A50]">{roleLabel(u.role)}</td>
                  <td className="py-2.5 pr-4 text-[#4A5A50]">{u.district}</td>
                  <td className={`py-2.5 pr-4 text-xs font-semibold ${u.active ? 'text-[#1E5C3A]' : 'text-red-700'}`}>
                    {u.active ? 'Active' : 'Disabled'}
                  </td>
                  <td className="py-2.5 text-right">
                    {u.role !== 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u.id)}
                        className="text-xs font-semibold text-[#1E5C3A] hover:underline cursor-pointer"
                      >
                        {u.active ? 'Disable' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bookings Overview */}
      <section className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A] mb-4">All bookings ({data.bookings.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                <th className="py-2 pr-4 font-medium">Machine</th>
                <th className="py-2 pr-4 font-medium">Farmer</th>
                <th className="py-2 pr-4 font-medium">Owner</th>
                <th className="py-2 pr-4 font-medium text-right">Amount</th>
                <th className="py-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFE9]">
              {data.bookings.map((b) => {
                const meta = bookingStatusMeta(b.status);
                return (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-medium text-[#14231A]">{b.machineName}</td>
                    <td className="py-2.5 pr-4 text-[#4A5A50]">{b.farmerName}</td>
                    <td className="py-2.5 pr-4 text-[#4A5A50]">{b.ownerName}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-right">
                      {formatINR(b.totalAmount)}
                    </td>
                    <td className={`py-2.5 text-right text-xs font-semibold ${meta.className}`}>
                      {meta.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
