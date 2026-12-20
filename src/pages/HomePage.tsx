import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { DISTRICT_OPTIONS } from '../shared/locations';
import type { DistrictName, Machine } from '../shared/types';
import { MachineCard } from '../components/MachineCard';

const HERO_IMAGE = '/src/assets/images/hero_ap_farmland_1797737224545.jpg';

export function HomePage() {
  const navigate = useNavigate();
  const [district, setDistrict] = useState<DistrictName>('Guntur');
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroError, setHeroError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<{ machines: Machine[] }>('/machines', {
        params: { district, maxKm: 30, sortBy: 'distance' },
      })
      .then(({ data }) => {
        if (active) setMachines(data.machines.slice(0, 3));
      })
      .catch(() => {
        if (active) setMachines([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [district]);

  const handleFindMachines = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/machines?district=${encodeURIComponent(district)}&maxKm=30`);
  };

  return (
    <div>
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#14231A] leading-[1.1]">
              Rent farm machines near your field.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#4A5A50] max-w-xl leading-relaxed">
              Book tractors, harvesters, rotavators, and sprayers within 30 km by the hour or day. Share transport trips to cut mandi delivery costs.
            </p>

            <form
              onSubmit={handleFindMachines}
              className="mt-7 p-2 bg-white border border-[#DCE2DA] rounded-xl flex flex-col sm:flex-row gap-2 max-w-lg"
            >
              <label htmlFor="hero-district" className="sr-only">
                Select your district
              </label>
              <div className="flex-1 flex items-center gap-2 px-3 min-h-[44px]">
                <MapPin className="w-4 h-4 text-[#1E5C3A] shrink-0" />
                <select
                  id="hero-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value as DistrictName)}
                  className="w-full bg-transparent text-sm font-medium text-[#14231A] focus:outline-none cursor-pointer"
                >
                  {DISTRICT_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}, Andhra Pradesh
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-5 min-h-[44px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Find within 30 km
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-5 text-sm">
              <Link
                to="/register"
                className="font-semibold text-[#1E5C3A] hover:underline inline-flex items-center gap-1"
              >
                List your machine or vehicle
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/transport" className="text-[#4A5A50] hover:text-[#14231A] hover:underline">
                Share produce transport
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full h-full min-h-[260px] lg:min-h-[380px] rounded-2xl overflow-hidden bg-[#E5EAE2]">
              {!heroError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Red utility tractor working across green paddy fields in Andhra Pradesh"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#3A4D41] p-8 text-center">
                  Andhra Pradesh paddy fields
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-width 4-column plain KPI strip below hero split */}
        <div className="mt-10 pt-8 border-t border-[#E1E6DE] grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#14231A] tabular-nums">30 km</p>
            <p className="text-sm text-[#58675E] mt-1">Road distance search radius</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#14231A] tabular-nums">5 Districts</p>
            <p className="text-sm text-[#58675E] mt-1">Palnadu to East Godavari</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#14231A] tabular-nums">EDF</p>
            <p className="text-sm text-[#58675E] mt-1">Earliest deadline scheduling</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#14231A] tabular-nums">FFD</p>
            <p className="text-sm text-[#58675E] mt-1">Shared load bin packing</p>
          </div>
        </div>
      </section>

      {/* Nearby Machines Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#14231A]">
              Nearby in {district}
            </h2>
            <p className="text-sm text-[#58675E] mt-1">
              Machines within 30 km road distance, sorted closest first.
            </p>
          </div>
          <Link
            to={`/machines?district=${encodeURIComponent(district)}`}
            className="text-sm font-semibold text-[#1E5C3A] hover:underline whitespace-nowrap shrink-0"
          >
            Browse all machines
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-[#E1E6DE] rounded-xl h-80 animate-pulse" />
            ))}
          </div>
        ) : machines.length === 0 ? (
          <div className="bg-white border border-[#E1E6DE] rounded-xl p-8 text-center">
            <p className="text-sm text-[#4A5A50]">
              No machines found within 30 km of {district}. Try viewing all districts.
            </p>
            <Link
              to="/machines?all=true"
              className="inline-block mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#1E5C3A] rounded-lg"
            >
              Show all locations
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {machines.map((machine) => (
              <MachineCard key={machine.id} machine={machine} />
            ))}
          </div>
        )}
      </section>

      {/* How AgriSync Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#E1E6DE] rounded-2xl p-6 sm:p-10">
          <h2 className="text-2xl font-bold text-[#14231A]">Built for small farms</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-6">
            <div>
              <p className="font-mono text-xs text-[#1E5C3A] font-medium">01. Pay per use</p>
              <h3 className="text-lg font-semibold text-[#14231A] mt-1">No ownership debt</h3>
              <p className="text-sm text-[#4A5A50] mt-2 leading-relaxed">
                Hire tractors, harvesters, rotavators, or sprayers only for the hours your land needs. Compare nearby prices clearly before booking.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#1E5C3A] font-medium">02. Fair scheduling</p>
              <h3 className="text-lg font-semibold text-[#14231A] mt-1">Earliest deadline first</h3>
              <p className="text-sm text-[#4A5A50] mt-2 leading-relaxed">
                When multiple farmers request the same machine, bookings are ordered by harvest or irrigation deadline so urgent plots finish on time.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#1E5C3A] font-medium">03. Shared transport</p>
              <h3 className="text-lg font-semibold text-[#14231A] mt-1">Pack loads together</h3>
              <p className="text-sm text-[#4A5A50] mt-2 leading-relaxed">
                Small grain and chilli loads are grouped into fewer mini-truck trips using First Fit Decreasing, splitting fare fairly by weight.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
