import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tractor } from 'lucide-react';
import type { Machine } from '../shared/types';
import { formatINR } from './StatusText';

export function MachineCard({ machine }: { machine: Machine }) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="bg-white border border-[#E1E6DE] rounded-xl overflow-hidden flex flex-col transition-colors hover:border-[#BFCAC0]">
      <div className="aspect-[4/3] w-full bg-[#EDF1EB] relative overflow-hidden">
        {!imgError && machine.imageUrl ? (
          <img
            src={machine.imageUrl}
            alt={machine.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#4E6155] bg-gradient-to-br from-[#EDF1EB] to-[#E1E8DF]">
            <Tractor className="w-8 h-8" />
            <span className="text-xs font-medium">{machine.category}</span>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        <p className="text-xs text-[#58675E] mb-1.5">
          <span>{machine.category.charAt(0) + machine.category.slice(1).toLowerCase()}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{machine.district}</span>
          {typeof machine.distanceKm === 'number' && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#1E5C3A] font-medium">
                {machine.distanceKm.toFixed(1)} km
              </span>
            </>
          )}
        </p>

        <h3 className="text-base font-semibold text-[#14231A] leading-snug">
          <Link to={`/machines/${machine.id}`} className="hover:text-[#1E5C3A] transition-colors">
            {machine.name}
          </Link>
        </h3>

        <p className="text-sm text-[#58675E] mt-1">{machine.village}</p>

        <div className="mt-4 pt-3.5 border-t border-[#ECEFE9] flex items-baseline justify-between gap-2">
          <div className="tabular-nums">
            <span className="font-mono text-base font-semibold text-[#14231A]">
              {formatINR(machine.ratePerHour)}
            </span>
            <span className="text-xs text-[#58675E]"> / hr</span>
            <span className="mx-1.5 text-[#C5CEC7]" aria-hidden="true">·</span>
            <span className="text-xs text-[#58675E] font-mono">
              {formatINR(machine.ratePerDay)}/day
            </span>
          </div>
          <span
            className={`text-xs font-medium shrink-0 ${
              machine.available ? 'text-[#1E5C3A]' : 'text-amber-700'
            }`}
          >
            {machine.available ? 'Available' : 'Booked'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-[#58675E] tabular-nums">
            {machine.reviewCount > 0
              ? `${machine.avgRating.toFixed(1)} / 5 (${machine.reviewCount})`
              : 'No reviews yet'}
          </span>
          <Link
            to={`/machines/${machine.id}`}
            className="text-sm font-semibold text-[#1E5C3A] hover:underline whitespace-nowrap shrink-0"
          >
            View & book
          </Link>
        </div>
      </div>
    </article>
  );
}
