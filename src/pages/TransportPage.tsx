import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type { DistrictName, FFDOptimizationResult } from '../shared/types';
import { formatINR } from '../components/StatusText';

const VEHICLE_IMAGE = '/src/assets/images/vehicle_transport_1797737226927.jpg';

export function TransportPage() {
  const { user, isAuthenticated } = useAuth();
  const [district, setDistrict] = useState('All');
  const [plan, setPlan] = useState<FFDOptimizationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imgError, setImgError] = useState(false);

  // Add load request form
  const [commodity, setCommodity] = useState('');
  const [weightKg, setWeightKg] = useState(400);
  const [pickupDistrict, setPickupDistrict] = useState<DistrictName>('Guntur');
  const [pickupVillage, setPickupVillage] = useState('Tenali');
  const [dropMarket, setDropMarket] = useState('Guntur Agricultural Market Yard');
  const [neededByDate, setNeededByDate] = useState('2026-12-22');
  const [submitting, setSubmitting] = useState(false);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<FFDOptimizationResult>('/transport/optimize', {
        params: { district },
      });
      setPlan(data);
    } catch (err) {
      setError(extractApiError(err, 'Could not optimize transport loads.'));
    } finally {
      setLoading(false);
    }
  }, [district]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  const handleAddLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (!commodity.trim() || !dropMarket.trim()) {
      setError('Enter commodity and drop market.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/transport/loads', {
        commodity,
        weightKg,
        pickupDistrict,
        pickupVillage,
        dropMarket,
        neededByDate,
      });
      setCommodity('');
      setNotice('Load added and packed using First Fit Decreasing.');
      await loadPlan();
    } catch (err) {
      setError(extractApiError(err, 'Could not add transport load.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptTrip = async (tripId: string, vehicleId: string, loadIds: string[]) => {
    setError('');
    setNotice('');
    try {
      await api.post('/transport/trips/accept', { tripId, vehicleId, loadIds });
      setNotice('Grouped trip accepted and assigned to vehicle.');
      await loadPlan();
    } catch (err) {
      setError(extractApiError(err, 'Could not accept this trip.'));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-8 border-b border-[#E1E6DE]">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <h1 className="text-3xl font-bold text-[#14231A]">Shared farm transport</h1>
          <p className="text-sm sm:text-base text-[#4A5A50] mt-2 max-w-2xl leading-relaxed">
            Multiple farmers&apos; produce and fertilizer loads are grouped into fewer vehicle trips using First Fit Decreasing bin packing. Every farmer pays only for their weight share.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {['All', ...DISTRICT_OPTIONS].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDistrict(d)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  district === d
                    ? 'bg-[#1E5C3A] text-white border-[#1E5C3A]'
                    : 'bg-white text-[#4A5A50] border-[#DCE2DA] hover:border-[#1E5C3A]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="aspect-[16/9] lg:aspect-auto lg:h-full rounded-xl overflow-hidden bg-[#E5EAE2]">
            {!imgError ? (
              <img
                src={VEHICLE_IMAGE}
                alt="Mini cargo truck loaded with paddy sacks in Andhra Pradesh"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#58675E]">
                <Truck className="w-10 h-10" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary metrics */}
      {plan && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-b border-[#E1E6DE]">
          <div>
            <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{plan.trips.length}</p>
            <p className="text-xs text-[#58675E] mt-0.5">Grouped vehicle trips</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-bold text-[#1E5C3A] tabular-nums">
              {plan.tripsSavedComparedToSolo}
            </p>
            <p className="text-xs text-[#58675E] mt-0.5">Solo trips saved</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">
              {plan.totalCapacityUsedPercent.toFixed(1)}%
            </p>
            <p className="text-xs text-[#58675E] mt-0.5">Average load factor</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">
              {plan.totalWeightKg.toLocaleString('en-IN')} kg
            </p>
            <p className="text-xs text-[#58675E] mt-0.5">Total cargo packed</p>
          </div>
        </div>
      )}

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

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Packed Trips List */}
        <div className="lg:col-span-8 space-y-5">
          <h2 className="text-xl font-bold text-[#14231A]">Optimized vehicle trips</h2>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-44 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : !plan || plan.trips.length === 0 ? (
            <div className="bg-white border border-[#E1E6DE] rounded-xl p-8 text-center">
              <p className="text-sm text-[#4A5A50]">No pending loads to pack in {district}.</p>
            </div>
          ) : (
            plan.trips.map((trip) => (
              <section key={trip.tripId} className="bg-white border border-[#E1E6DE] rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#ECEFE9]">
                  <div>
                    <p className="text-xs text-[#58675E]">
                      <span>{trip.district}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{trip.registrationNumber}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{trip.farmerCount} farmer{trip.farmerCount > 1 ? 's' : ''}</span>
                    </p>
                    <h3 className="text-lg font-bold text-[#14231A] mt-0.5">{trip.vehicleName}</h3>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-mono text-base font-bold text-[#14231A] tabular-nums">
                      {formatINR(trip.totalTripCost)} trip
                    </p>
                    <p
                      className={`text-xs font-medium mt-0.5 ${
                        trip.status === 'ACCEPTED' ? 'text-[#1E5C3A]' : 'text-amber-700'
                      }`}
                    >
                      {trip.status === 'ACCEPTED' ? 'Accepted' : 'Ready to confirm'}
                    </p>
                  </div>
                </div>

                {/* Capacity Bar */}
                <div className="py-3.5">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#4A5A50]">Capacity used</span>
                    <span className="font-mono tabular-nums text-[#14231A] font-medium">
                      {trip.usedKg} / {trip.capacityKg} kg ({trip.utilizationPercent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#ECEFE9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1E5C3A] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, trip.utilizationPercent)}%` }}
                    />
                  </div>
                </div>

                {/* Loads Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                        <th className="py-2 pr-3 font-medium">Commodity</th>
                        <th className="py-2 pr-3 font-medium">Farmer</th>
                        <th className="py-2 pr-3 font-medium">Drop market</th>
                        <th className="py-2 pr-3 font-medium text-right">Weight</th>
                        <th className="py-2 font-medium text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE9]">
                      {trip.loads.map((load) => (
                        <tr key={load.id}>
                          <td className="py-2.5 pr-3 text-[#14231A] font-medium">{load.commodity}</td>
                          <td className="py-2.5 pr-3 text-[#4A5A50]">{load.farmerName}</td>
                          <td className="py-2.5 pr-3 text-[#4A5A50]">{load.dropMarket}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-[#14231A]">
                            {load.weightKg} kg
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-right font-semibold text-[#1E5C3A]">
                            {formatINR(load.shareCost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {trip.status === 'PROPOSED' &&
                  (user?.role === 'VEHICLE_OWNER' || user?.role === 'ADMIN') && (
                    <div className="mt-4 pt-3 border-t border-[#ECEFE9] flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          handleAcceptTrip(
                            trip.tripId,
                            trip.vehicleId,
                            trip.loads.map((l) => l.id),
                          )
                        }
                        className="px-4 py-2 bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] cursor-pointer"
                      >
                        Accept grouped trip
                      </button>
                    </div>
                  )}
              </section>
            ))
          )}

          {plan && plan.unassignedLoads.length > 0 && (
            <section className="bg-amber-50 border border-amber-200 rounded-xl p-5">
              <h3 className="text-base font-bold text-amber-900">Unassigned loads</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-amber-900">
                {plan.unassignedLoads.map((u) => (
                  <li key={u.id}>
                    {u.commodity} ({u.weightKg} kg, {u.pickupDistrict}) — {u.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Add Load Request Form */}
        <aside className="lg:col-span-4 bg-white border border-[#DCE2DA] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#14231A]">Add produce load</h2>
          <p className="text-xs text-[#58675E] mt-1">
            Add your bags or crates to join the next shared trip.
          </p>

          {!isAuthenticated ? (
            <div className="mt-5 p-4 bg-[#F3F6F2] rounded-lg text-sm text-[#4A5A50]">
              Sign in as a Farmer to add a load request.
              <Link
                to="/login"
                className="block mt-3 text-center px-4 py-2.5 bg-[#1E5C3A] text-white font-semibold rounded-lg"
              >
                Sign in
              </Link>
            </div>
          ) : user?.role !== 'FARMER' && user?.role !== 'ADMIN' ? (
            <p className="mt-5 text-sm text-[#58675E]">
              Logged in as {user?.role.replace('_', ' ')}. Use your dashboard to manage vehicles or bookings.
            </p>
          ) : (
            <form onSubmit={handleAddLoad} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="ld-commodity" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Produce or input
                </label>
                <input
                  id="ld-commodity"
                  type="text"
                  required
                  value={commodity}
                  onChange={(e) => setCommodity(e.target.value)}
                  placeholder="Paddy bags, chillies, urea..."
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ld-weight" className="block text-xs font-medium text-[#4A5A50] mb-1">
                    Weight (kg)
                  </label>
                  <input
                    id="ld-weight"
                    type="number"
                    min={25}
                    max={5000}
                    required
                    value={weightKg}
                    onChange={(e) => setWeightKg(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1E5C3A]"
                  />
                </div>
                <div>
                  <label htmlFor="ld-district" className="block text-xs font-medium text-[#4A5A50] mb-1">
                    District
                  </label>
                  <select
                    id="ld-district"
                    value={pickupDistrict}
                    onChange={(e) => setPickupDistrict(e.target.value as DistrictName)}
                    className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
                  >
                    {DISTRICT_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ld-village" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Pickup village
                </label>
                <input
                  id="ld-village"
                  type="text"
                  required
                  value={pickupVillage}
                  onChange={(e) => setPickupVillage(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <div>
                <label htmlFor="ld-drop" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Drop market / mill
                </label>
                <input
                  id="ld-drop"
                  type="text"
                  required
                  value={dropMarket}
                  onChange={(e) => setDropMarket(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <div>
                <label htmlFor="ld-date" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Needed by date
                </label>
                <input
                  id="ld-date"
                  type="date"
                  required
                  value={neededByDate}
                  onChange={(e) => setNeededByDate(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Packing load...' : 'Add load to shared pool'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
