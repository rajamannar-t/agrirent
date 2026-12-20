import { useMemo } from 'react';

interface AvailabilityCalendarProps {
  blockedDates: string[];
  selectedDate?: string;
  onSelectDate?: (isoDate: string) => void;
  editable?: boolean;
  days?: number;
}

export function AvailabilityCalendar({
  blockedDates,
  selectedDate,
  onSelectDate,
  editable = false,
  days = 14,
}: AvailabilityCalendarProps) {
  const dateList = useMemo(() => {
    const start = new Date('2026-12-19T00:00:00Z');
    return Array.from({ length: days }, (_, idx) => {
      const d = new Date(start.getTime() + idx * 86_400_000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
      const dayNum = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
      return { iso, label, dayNum };
    });
  }, [days]);

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
        {dateList.map(({ iso, label, dayNum }) => {
          const isBlocked = blockedDates.includes(iso);
          const isSelected = selectedDate === iso;

          return (
            <button
              key={iso}
              type="button"
              disabled={!editable && isBlocked}
              onClick={() => onSelectDate?.(iso)}
              aria-pressed={editable ? isBlocked : isSelected}
              aria-label={`${dayNum}, ${isBlocked ? 'unavailable' : 'open'}`}
              className={`min-h-[56px] px-2 py-2 rounded-lg border text-left transition-colors ${
                isSelected && !editable
                  ? 'bg-[#1E5C3A] text-white border-[#1E5C3A]'
                  : isBlocked
                    ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40'
                    : 'bg-white text-[#14231A] border-[#E1E6DE] hover:border-[#1E5C3A]'
              } ${!editable && isBlocked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'}`}
            >
              <span
                className={`block text-[11px] ${
                  isSelected && !editable ? 'text-white/80' : 'text-[#58675E]'
                }`}
              >
                {label}
              </span>
              <span className="block text-xs font-mono font-medium tabular-nums mt-0.5">
                {dayNum}
              </span>
              <span
                className={`block text-[10px] mt-0.5 font-medium ${
                  isSelected && !editable
                    ? 'text-white/90'
                    : isBlocked
                      ? 'text-[#92400E]'
                      : 'text-[#1E5C3A]'
                }`}
              >
                {isBlocked ? 'Blocked' : 'Open'}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[#58675E] mt-3">
        {editable
          ? 'Tap any date to mark it blocked or open.'
          : 'Open dates can be requested right away. Blocked dates are reserved by the owner.'}
      </p>
    </div>
  );
}
