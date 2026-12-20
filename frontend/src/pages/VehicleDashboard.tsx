import { useCallback, useEffect, useState } from 'react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type { DistrictName, FFDOptimizationResult, Vehicle, VehicleType } from '../shared/types';
import { DashboardHeader } from '../components/DashboardHeader';
import { formatINR } from '../components/StatusText';

export function VehicleDashboard() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [plan, setPlan] = useState<FFDOptimizationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add vehicle form
  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [type, setType] = useState<VehicleType>('MINI_TRUCK');
  const [capacityKg, setCapacityKg] = useState(1500);
  const [ratePerTrip, setRatePerTrip] = useState(1700);
  const [district, setDistrict] = useState<DistrictName>('Guntur');
  const [village, setVillage] = useState('Guntur');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, optRes] = await Promise.all([
        api.get<{ vehicles: Vehicle[] }>('/vehicles'),
        api.get<FFDOptimizationResult>('/transport/optimize', { params: { district: 'All' } }),
      ]);
      const mine =
        user?.role === 'ADMIN'
          ? vRes.data.vehicles
          : vRes.data.vehicles.filter((v) => v.ownerId === user?.id);
      setVehicles(mine);
      setPlan(optRes.data);
    } catch (err) {
      setError(extractApiError(err, 'Could not load vehicle dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/vehicles', {
        name,
        registrationNumber,
        type,
        capacityKg,
        ratePerTrip,
        district,
        village,
      });
      setName('');
      setRegistrationNumber('');
      setNotice('Vehicle added to your fleet.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not add vehicle.'));
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    setError('');
    try {
      await api.delete(`/vehicles/${vehicleId}`);
      setNotice('Vehicle removed.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not remove vehicle.'));
    }
  };

  const handleAcceptTrip = async (tripId: string, vehicleId: string, loadIds: string[]) => {
    setError('');
    setNotice('');
    try {
      await api.post('/transport/trips/accept', { tripId, vehicleId, loadIds });
      setNotice('Grouped trip accepted and assigned.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not accept trip.'));
    }
  };

  const myTrips = plan?.trips.filter((t) => user?.role === 'ADMIN' || t.vehicleOwnerId === user?.id) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <DashboardHeader
        title="Vehicle owner dashboard"
        subtitle="Manage your cargo vehicles and accept First Fit Decreasing shared trips across districts."
      />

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
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#14231A] mb-4">Grouped transport requests</h2>
            {loading ? (
              <div className="h-32 bg-[#F4F6F3] rounded-lg animate-pulse" />
            ) : myTrips.length === 0 ? (
              <p className="text-sm text-[#58675E]">No grouped trips matched to your vehicles yet.</p>
            ) : (
              <div className="space-y-4">
                {myTrips.map((trip) => (
                  <article key={trip.tripId} className="border border-[#ECEFE9] rounded-lg p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#14231A]">{trip.vehicleName}</p>
                        <p className="text-xs text-[#58675E] tabular-nums">
                          {trip.district} · {trip.farmerCount} farmers · {trip.usedKg}/{trip.capacityKg} kg ({trip.utilizationPercent}%)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-[#14231A] tabular-nums">
                          {formatINR(trip.totalTripCost)}
                        </p>
                        {trip.status === 'ACCEPTED' ? (
                          <span className="text-xs font-semibold text-[#1E5C3A]">Accepted</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleAcceptTrip(
                                trip.tripId,
                                trip.vehicleId,
                                trip.loads.map((l) => l.id),
                              )
                            }
                            className="mt-1 px-3 py-1 bg-[#1E5C3A] text-white text-xs font-semibold rounded-md cursor-pointer"
                          >
                            Accept trip
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#14231A] mb-4">Your vehicles ({vehicles.length})</h2>
            <div className="divide-y divide-[#ECEFE9]">
              {vehicles.map((v) => (
                <div key={v.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#14231A]">{v.name}</p>
                    <p className="text-xs text-[#58675E] font-mono tabular-nums">
                      {v.registrationNumber} · {v.capacityKg} kg · {formatINR(v.ratePerTrip)}/trip · {v.district}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteVehicle(v.id)}
                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#DCE2DA] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#14231A]">Add a vehicle</h2>
          <form onSubmit={handleAddVehicle} className="mt-4 space-y-3">
            <div>
              <label htmlFor="v-name" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Vehicle name
              </label>
              <input
                id="v-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mahindra Bolero Pik-Up"
                className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="v-reg" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Registration number
              </label>
              <input
                id="v-reg"
                type="text"
                required
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                placeholder="AP07 XX 1234"
                className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="v-type" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Type
                </label>
                <select
                  id="v-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as VehicleType)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
                >
                  <option value="MINI_TRUCK">Mini Truck</option>
                  <option value="PICKUP_VAN">Pickup Van</option>
                  <option value="TRACTOR_TROLLEY">Tractor Trolley</option>
                  <option value="LORRY">Lorry</option>
                </select>
              </div>
              <div>
                <label htmlFor="v-dist" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  District
                </label>
                <select
                  id="v-dist"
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
                <label htmlFor="v-cap" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Capacity (kg)
                </label>
                <input
                  id="v-cap"
                  type="number"
                  min={200}
                  required
                  value={capacityKg}
                  onChange={(e) => setCapacityKg(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="v-rate" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Rate / trip (₹)
                </label>
                <input
                  id="v-rate"
                  type="number"
                  min={300}
                  required
                  value={ratePerTrip}
                  onChange={(e) => setRatePerTrip(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="v-village" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Base town / village
              </label>
              <input
                id="v-village"
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full px-3 py-2 min-h-[40px] border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] cursor-pointer"
            >
              Add vehicle
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
