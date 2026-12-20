import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractApiError } from '../lib/api';
import type { EDFScheduleSlot } from '../shared/types';
import { bookingStatusMeta } from '../components/StatusText';

interface MachineSchedule {
  machineId: string;
  machineName: string;
  district: string;
  ownerName: string;
  slots: EDFScheduleSlot[];
  onTimeCount: number;
  lateCount: number;
  totalHours: number;
}

export function SchedulePage() {
  const [schedules, setSchedules] = useState<MachineSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<{ schedules: MachineSchedule[] }>('/bookings/schedule/edf')
      .then(({ data }) => setSchedules(data.schedules))
      .catch((err) => setError(extractApiError(err, 'Could not load schedules.')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="pb-6 border-b border-[#E1E6DE]">
        <h1 className="text-3xl font-bold text-[#14231A]">Machinery schedule</h1>
        <p className="text-sm sm:text-base text-[#4A5A50] mt-2 max-w-2xl">
          Competing booking requests on the same machine are automatically ordered by Earliest Deadline First (EDF), assuming an 8-hour workday.
        </p>
      </div>

      {error && (
        <div role="alert" className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 h-64 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
      ) : schedules.length === 0 ? (
        <div className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-[#14231A]">No active queued bookings</p>
          <p className="text-sm text-[#58675E] mt-1">
            When farmers request machinery, their deadline-ordered slots appear here.
          </p>
          <Link
            to="/machines"
            className="inline-block mt-4 px-4 py-2 bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg"
          >
            Browse machines
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {schedules.map((sched) => {
            const maxHour = Math.max(8, sched.totalHours, ...sched.slots.map((s) => s.scheduledEndOffsetHours));
            return (
              <section key={sched.machineId} className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#ECEFE9]">
                  <div>
                    <p className="text-xs text-[#58675E]">
                      {sched.district}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {sched.ownerName}
                    </p>
                    <h2 className="text-xl font-bold text-[#14231A]">
                      <Link to={`/machines/${sched.machineId}`} className="hover:text-[#1E5C3A]">
                        {sched.machineName}
                      </Link>
                    </h2>
                  </div>
                  <div className="text-xs text-[#4A5A50] tabular-nums">
                    <span className="font-mono font-semibold text-[#1E5C3A]">{sched.onTimeCount} on time</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span className={sched.lateCount > 0 ? 'font-mono font-semibold text-red-700' : 'font-mono'}>
                      {sched.lateCount} late
                    </span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span className="font-mono">{sched.totalHours} hrs total</span>
                  </div>
                </div>

                {/* Visual EDF Gantt Timeline */}
                <div className="mt-5 space-y-3">
                  {sched.slots.map((slot) => {
                    const leftPct = (slot.scheduledStartOffsetHours / maxHour) * 100;
                    const widthPct = Math.max(8, (slot.durationHours / maxHour) * 100);
                    const meta = bookingStatusMeta(slot.status);

                    return (
                      <div key={slot.bookingId} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-4 text-sm">
                          <span className="font-mono text-xs font-semibold text-[#1E5C3A] mr-2">
                            #{slot.priorityOrder}
                          </span>
                          <span className="font-medium text-[#14231A]">{slot.farmerName}</span>
                          <span className="block text-xs text-[#58675E] font-mono tabular-nums">
                            Due {slot.deadlineDate} · {slot.durationHours}h · {meta.label}
                          </span>
                        </div>
                        <div className="sm:col-span-8">
                          <div className="relative h-8 bg-[#F1F4EF] rounded-md overflow-hidden">
                            <div
                              className={`absolute top-1 bottom-1 rounded flex items-center px-2 text-[11px] font-mono font-medium text-white ${
                                slot.onTime ? 'bg-[#1E5C3A]' : 'bg-red-700'
                              }`}
                              style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                            >
                              {slot.scheduledStartOffsetHours}–{slot.scheduledEndOffsetHours}h
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
