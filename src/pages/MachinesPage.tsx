import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type { Machine, MachineCategory } from '../shared/types';
import { MachineCard } from '../components/MachineCard';

const CATEGORIES: Array<{ value: 'ALL' | MachineCategory; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'TRACTOR', label: 'Tractors' },
  { value: 'HARVESTER', label: 'Harvesters' },
  { value: 'ROTAVATOR', label: 'Rotavators' },
  { value: 'SPRAYER', label: 'Sprayers' },
];

export function MachinesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [district, setDistrict] = useState(searchParams.get('district') || 'Guntur');
  const [category, setCategory] = useState<'ALL' | MachineCategory>('ALL');
  const [sortBy, setSortBy] = useState<'distance' | 'price' | 'availability'>('distance');
  const [search, setSearch] = useState('');
  const [allLocations, setAllLocations] = useState(searchParams.get('all') === 'true');
  const [machines, setMachines] = useState<Machine[]>([]);
  const [routingSource, setRoutingSource] = useState<'openrouteservice' | 'road_estimate'>('road_estimate');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMachines = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<{
        machines: Machine[];
        routingSource: 'openrouteservice' | 'road_estimate';
      }>('/machines', {
        params: {
          district,
          category,
          sortBy,
          search: search.trim() || undefined,
          maxKm: 30,
          all: allLocations ? 'true' : undefined,
        },
      });
      setMachines(data.machines);
      setRoutingSource(data.routingSource);
    } catch (err) {
      setError(extractApiError(err, 'Could not load nearby machines.'));
    } finally {
      setLoading(false);
    }
  }, [district, category, sortBy, search, allLocations]);

  useEffect(() => {
    loadMachines();
  }, [loadMachines]);

  const handleDistrictChange = (next: string) => {
    setDistrict(next);
    setAllLocations(false);
    setSearchParams({ district: next, maxKm: '30' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E1E6DE]">
        <div>
          <h1 className="text-3xl font-bold text-[#14231A]">Farm machines</h1>
          <p className="text-sm text-[#58675E] mt-1">
            {allLocations
              ? 'Showing machines across all five Andhra Pradesh districts.'
              : `Only showing machines within 30 km road distance of ${district}.`}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>
              {routingSource === 'openrouteservice' ? 'Live OpenRouteService routing' : 'Estimated AP road distance'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAllLocations(false)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !allLocations
                ? 'bg-[#1E5C3A] text-white border-[#1E5C3A]'
                : 'bg-white text-[#4A5A50] border-[#DCE2DA] hover:border-[#1E5C3A]'
            }`}
          >
            Within 30 km
          </button>
          <button
            type="button"
            onClick={() => setAllLocations(true)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              allLocations
                ? 'bg-[#1E5C3A] text-white border-[#1E5C3A]'
                : 'bg-white text-[#4A5A50] border-[#DCE2DA] hover:border-[#1E5C3A]'
            }`}
          >
            All districts
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="py-5 flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ECEFE9] rounded-lg w-fit">
          {CATEGORIES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setCategory(item.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === item.value
                  ? 'bg-white text-[#14231A] shadow-sm'
                  : 'text-[#4A5A50] hover:text-[#14231A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7A70] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search machines by name or village"
              placeholder="Search tractor, Tenali..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-2 min-h-[40px] w-full sm:w-52 bg-white border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
            />
          </div>

          <select
            aria-label="District"
            value={district}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="px-3 py-2 min-h-[40px] bg-white border border-[#DCE2DA] rounded-lg text-sm font-medium focus:outline-none focus:border-[#1E5C3A]"
          >
            {DISTRICT_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort machines"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'distance' | 'price' | 'availability')}
            className="px-3 py-2 min-h-[40px] bg-white border border-[#DCE2DA] rounded-lg text-sm font-medium focus:outline-none focus:border-[#1E5C3A]"
          >
            <option value="distance">Sort: Closest</option>
            <option value="price">Sort: Lowest price</option>
            <option value="availability">Sort: Available first</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : machines.length === 0 ? (
        <div className="bg-white border border-[#E1E6DE] rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-[#14231A]">No machines match your filter</p>
          <p className="text-sm text-[#58675E] mt-1">
            Expand to all districts or switch the machine type.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('ALL');
              setSearch('');
              setAllLocations(true);
            }}
            className="mt-4 px-4 py-2 bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Show all machines
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {machines.map((machine) => (
            <MachineCard key={machine.id} machine={machine} />
          ))}
        </div>
      )}
    </div>
  );
}
