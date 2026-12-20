import { useCallback, useEffect, useState } from 'react';
import { api, extractApiError } from '../lib/api';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type {
  Booking,
  BookingStatus,
  DistrictName,
  Machine,
  MachineCategory,
} from '../shared/types';
import { DashboardHeader } from '../components/DashboardHeader';
import { AvailabilityCalendar } from '../components/AvailabilityCalendar';
import { bookingStatusMeta, formatINR } from '../components/StatusText';

export function OwnerDashboard() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add machine form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MachineCategory>('TRACTOR');
  const [brandModel, setBrandModel] = useState('');
  const [powerSpec, setPowerSpec] = useState('');
  const [ratePerHour, setRatePerHour] = useState(650);
  const [ratePerDay, setRatePerDay] = useState(4400);
  const [district, setDistrict] = useState<DistrictName>('Guntur');
  const [village, setVillage] = useState('');
  const [description, setDescription] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, bRes] = await Promise.all([
        api.get<{ machines: Machine[] }>('/machines/mine'),
        api.get<{ bookings: Booking[] }>('/bookings'),
      ]);
      setMachines(mRes.data.machines);
      setBookings(bRes.data.bookings);
      if (!selectedMachineId && mRes.data.machines[0]) {
        setSelectedMachineId(mRes.data.machines[0].id);
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not load owner dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [selectedMachineId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/machines', {
        name,
        category,
        brandModel,
        powerSpec,
        ratePerHour,
        ratePerDay,
        district,
        village: village || district,
        description,
      });
      setName('');
      setBrandModel('');
      setPowerSpec('');
      setVillage('');
      setDescription('');
      setNotice('Machine listing added.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not add machine listing.'));
    }
  };

  const handleDeleteMachine = async (machineId: string) => {
    setError('');
    try {
      await api.delete(`/machines/${machineId}`);
      setNotice('Machine removed.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete machine.'));
    }
  };

  const handleToggleBlockedDate = async (machine: Machine, isoDate: string) => {
    const exists = machine.blockedDates.includes(isoDate);
    const nextDates = exists
      ? machine.blockedDates.filter((d) => d !== isoDate)
      : [...machine.blockedDates, isoDate];
    try {
      await api.put(`/machines/${machine.id}`, { blockedDates: nextDates });
      setNotice(`Updated availability for ${machine.name}.`);
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not update calendar.'));
    }
  };

  const handleToggleAvailable = async (machine: Machine) => {
    try {
      await api.put(`/machines/${machine.id}`, { available: !machine.available });
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not update machine status.'));
    }
  };

  const handleBookingTransition = async (bookingId: string, status: BookingStatus) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/bookings/${bookingId}/status`, {
        status,
        paymentMethod: status === 'PAYMENT_RECORDED' ? 'UPI' : undefined,
      });
      setNotice(`Booking updated to ${bookingStatusMeta(status).label}.`);
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not update booking status.'));
    }
  };

  const selectedMachine = machines.find((m) => m.id === selectedMachineId) || machines[0];
  const pendingRequests = bookings.filter((b) => b.status === 'REQUESTED').length;
  const totalEarned = bookings
    .filter((b) => b.status === 'PAYMENT_RECORDED')
    .reduce((sum, b) => sum + b.totalAmount, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <DashboardHeader
        title="Machinery owner dashboard"
        subtitle="Manage your fleet, update availability dates, and process bookings in Earliest Deadline First order."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-b border-[#E1E6DE]">
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{machines.length}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Listed machines</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums">{pendingRequests}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Pending requests</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{bookings.length}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Total bookings</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#1E5C3A] tabular-nums">
            {formatINR(totalEarned)}
          </p>
          <p className="text-xs text-[#58675E] mt-0.5">Payments recorded</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="mt-6 p-3.5 bg-[#EDF4EF] border border-[#CBE0D1] rounded-lg text-sm text-[#1E5C3A]">
          {notice}
        </div>
      )}

      {/* Booking Workflow Queue */}
      <section className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A] mb-4">Booking requests & job progress</h2>
        {loading ? (
          <div className="h-32 bg-[#F4F6F3] rounded-lg animate-pulse" />
        ) : bookings.length === 0 ? (
          <p className="text-sm text-[#58675E]">No booking requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                  <th className="py-2 pr-3 font-medium">EDF</th>
                  <th className="py-2 pr-3 font-medium">Farmer</th>
                  <th className="py-2 pr-3 font-medium">Machine</th>
                  <th className="py-2 pr-3 font-medium">Deadline</th>
                  <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE9]">
                {bookings.map((b) => {
                  const meta = bookingStatusMeta(b.status);
                  return (
                    <tr key={b.id}>
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#1E5C3A] tabular-nums">
                        {b.edfPriorityRank ? `#${b.edfPriorityRank}` : '—'}
                      </td>
                      <td className="py-3 pr-3 text-[#14231A]">
                        {b.farmerName}
                        <span className="block text-xs text-[#58675E]">{b.village}</span>
                      </td>
                      <td className="py-3 pr-3 text-[#14231A]">{b.machineName}</td>
                      <td className="py-3 pr-3 font-mono text-xs tabular-nums text-[#4A5A50]">
                        {b.deadlineDate}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right">
                        {formatINR(b.totalAmount)}
                      </td>
                      <td className={`py-3 pr-3 text-xs font-semibold ${meta.className}`}>
                        {meta.label}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-2">
                        {b.status === 'REQUESTED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleBookingTransition(b.id, 'CONFIRMED')}
                              className="px-2.5 py-1 bg-[#1E5C3A] text-white text-xs font-semibold rounded-md cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBookingTransition(b.id, 'CANCELLED')}
                              className="px-2.5 py-1 border border-red-300 text-red-700 text-xs font-semibold rounded-md cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {b.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            onClick={() => handleBookingTransition(b.id, 'IN_PROGRESS')}
                            className="px-2.5 py-1 bg-[#1E5C3A] text-white text-xs font-semibold rounded-md cursor-pointer"
                          >
                            Start work
                          </button>
                        )}
                        {b.status === 'IN_PROGRESS' && (
                          <button
                            type="button"
                            onClick={() => handleBookingTransition(b.id, 'COMPLETED')}
                            className="px-2.5 py-1 bg-[#1E5C3A] text-white text-xs font-semibold rounded-md cursor-pointer"
                          >
                            Mark completed
                          </button>
                        )}
                        {b.status === 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => handleBookingTransition(b.id, 'PAYMENT_RECORDED')}
                            className="px-2.5 py-1 bg-[#14231A] text-white text-xs font-semibold rounded-md cursor-pointer"
                          >
                            Record payment
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Fleet & Availability Calendar */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#14231A] mb-4">Your machines</h2>
            <div className="divide-y divide-[#ECEFE9]">
              {machines.map((m) => (
                <div
                  key={m.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-[#14231A]">{m.name}</p>
                    <p className="text-xs text-[#58675E] tabular-nums">
                      {m.category} · {m.district} · {formatINR(m.ratePerHour)}/hr · {formatINR(m.ratePerDay)}/day
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedMachineId(m.id)}
                      className="text-xs font-semibold text-[#1E5C3A] hover:underline cursor-pointer"
                    >
                      Calendar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAvailable(m)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md border cursor-pointer ${
                        m.available
                          ? 'border-[#1E5C3A]/30 text-[#1E5C3A] bg-[#EDF4EF]'
                          : 'border-amber-300 text-amber-800 bg-amber-50'
                      }`}
                    >
                      {m.available ? 'Available' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMachine(m.id)}
                      className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {selectedMachine && (
            <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
              <h2 className="text-lg font-bold text-[#14231A] mb-1">
                Availability calendar: {selectedMachine.name}
              </h2>
              <p className="text-xs text-[#58675E] mb-4">
                Block maintenance days or personal farm days.
              </p>
              <AvailabilityCalendar
                blockedDates={selectedMachine.blockedDates}
                editable
                onSelectDate={(iso) => handleToggleBlockedDate(selectedMachine, iso)}
              />
            </section>
          )}
        </div>

        {/* Add Machine Form */}
        <aside className="lg:col-span-5 bg-white border border-[#DCE2DA] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#14231A]">List a new machine</h2>
          <form onSubmit={handleAddMachine} className="mt-4 space-y-3">
            <div>
              <label htmlFor="m-name" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Machine name
              </label>
              <input
                id="m-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kubota 45HP Tractor"
                className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-cat" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Type
                </label>
                <select
                  id="m-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MachineCategory)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
                >
                  <option value="TRACTOR">Tractor</option>
                  <option value="HARVESTER">Harvester</option>
                  <option value="ROTAVATOR">Rotavator</option>
                  <option value="SPRAYER">Sprayer</option>
                  <option value="PLANTER">Planter</option>
                  <option value="THRESHER">Thresher</option>
                </select>
              </div>
              <div>
                <label htmlFor="m-dist" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  District
                </label>
                <select
                  id="m-dist"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value as DistrictName)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
                >
                  {DISTRICT_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-hr" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Rate / hour (₹)
                </label>
                <input
                  id="m-hr"
                  type="number"
                  min={50}
                  required
                  value={ratePerHour}
                  onChange={(e) => setRatePerHour(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="m-day" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Rate / day (₹)
                </label>
                <input
                  id="m-day"
                  type="number"
                  min={300}
                  required
                  value={ratePerDay}
                  onChange={(e) => setRatePerDay(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-brand" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Brand / model
                </label>
                <input
                  id="m-brand"
                  type="text"
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="m-village" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Village
                </label>
                <input
                  id="m-village"
                  type="text"
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="Tenali"
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="m-spec" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Power / width spec
              </label>
              <input
                id="m-spec"
                type="text"
                value={powerSpec}
                onChange={(e) => setPowerSpec(e.target.value)}
                placeholder="45 HP · 4WD"
                className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-desc" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Short description
              </label>
              <textarea
                id="m-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] cursor-pointer"
            >
              Add machine listing
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
