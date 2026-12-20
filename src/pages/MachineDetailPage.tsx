import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Tractor } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { EDFScheduleSlot, Machine, Review } from '../shared/types';
import { AvailabilityCalendar } from '../components/AvailabilityCalendar';
import { bookingStatusMeta, formatINR } from '../components/StatusText';

interface MachineDetailResponse {
  machine: Machine;
  reviews: Review[];
  edf: { slots: EDFScheduleSlot[]; onTimeCount: number; lateCount: number; totalHours: number };
}

export function MachineDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [data, setData] = useState<MachineDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);

  // Booking form state
  const [startDate, setStartDate] = useState('2026-12-21');
  const [deadlineDate, setDeadlineDate] = useState('2026-12-22');
  const [rateUnit, setRateUnit] = useState<'HOUR' | 'DAY'>('HOUR');
  const [duration, setDuration] = useState(4);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingMsg, setBookingMsg] = useState('');
  const [bookingErr, setBookingErr] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .get<MachineDetailResponse>(`/machines/${id}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(extractApiError(err, 'Machine could not be loaded.')))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-96 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <p className="text-red-700 font-medium">{error || 'Machine not found.'}</p>
        <Link to="/machines" className="text-sm text-[#1E5C3A] hover:underline mt-3 inline-block">
          Back to machines
        </Link>
      </div>
    );
  }

  const { machine, reviews, edf } = data;
  const unitPrice = rateUnit === 'DAY' ? machine.ratePerDay : machine.ratePerHour;
  const estimatedTotal = unitPrice * Math.max(1, duration);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingErr('');
    setBookingMsg('');

    if (!isAuthenticated || !user) {
      navigate('/login', { state: { from: `/machines/${machine.id}` } });
      return;
    }
    if (user.role !== 'FARMER' && user.role !== 'ADMIN') {
      setBookingErr('Sign in with a Farmer account to request machinery.');
      return;
    }
    if (deadlineDate < startDate) {
      setBookingErr('Deadline date cannot be before start date.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/bookings', {
        machineId: machine.id,
        startDate,
        deadlineDate,
        durationHours: duration,
        rateUnit,
        notes,
      });
      setBookingMsg('Booking request sent. The owner will confirm soon.');
      setNotes('');
      const refreshed = await api.get<MachineDetailResponse>(`/machines/${machine.id}`);
      setData(refreshed.data);
    } catch (err) {
      setBookingErr(extractApiError(err, 'Could not submit booking request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/machines"
        className="inline-flex items-center gap-1.5 text-sm text-[#4A5A50] hover:text-[#14231A] mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to machines
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Details + Calendar + EDF + Reviews */}
        <div className="lg:col-span-7 space-y-8">
          <div className="bg-white border border-[#E1E6DE] rounded-xl overflow-hidden">
            <div className="aspect-[16/10] bg-[#EDF1EB]">
              {!imgError && machine.imageUrl ? (
                <img
                  src={machine.imageUrl}
                  alt={machine.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#58675E]">
                  <Tractor className="w-10 h-10" />
                </div>
              )}
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs text-[#58675E]">
                <span>{machine.category}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{machine.district}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{machine.village}</span>
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#14231A] mt-1">{machine.name}</h1>
              <p className="text-sm text-[#4A5A50] mt-3 leading-relaxed">{machine.description}</p>

              <dl className="mt-6 pt-5 border-t border-[#ECEFE9] grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-[#58675E] text-xs">Model</dt>
                  <dd className="font-medium text-[#14231A] mt-0.5">{machine.brandModel}</dd>
                </div>
                <div>
                  <dt className="text-[#58675E] text-xs">Specs</dt>
                  <dd className="font-medium text-[#14231A] mt-0.5">{machine.powerSpec}</dd>
                </div>
                <div>
                  <dt className="text-[#58675E] text-xs">Owner</dt>
                  <dd className="font-medium text-[#14231A] mt-0.5">{machine.ownerName}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Availability Calendar */}
          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#14231A] mb-4">Availability calendar</h2>
            <AvailabilityCalendar
              blockedDates={machine.blockedDates}
              selectedDate={startDate}
              onSelectDate={(iso) => {
                setStartDate(iso);
                if (deadlineDate < iso) setDeadlineDate(iso);
              }}
            />
          </section>

          {/* Current EDF Queue */}
          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold text-[#14231A]">Current booking queue (EDF)</h2>
              <span className="text-xs text-[#58675E] tabular-nums">
                {edf.slots.length} active · {edf.totalHours} hrs scheduled
              </span>
            </div>
            {edf.slots.length === 0 ? (
              <p className="text-sm text-[#58675E]">No queued jobs. Your request will be first.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                      <th className="py-2 pr-3 font-medium">Order</th>
                      <th className="py-2 pr-3 font-medium">Farmer</th>
                      <th className="py-2 pr-3 font-medium">Deadline</th>
                      <th className="py-2 pr-3 font-medium text-right">Hours</th>
                      <th className="py-2 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE9]">
                    {edf.slots.map((slot) => {
                      const meta = bookingStatusMeta(slot.status);
                      return (
                        <tr key={slot.bookingId}>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#1E5C3A] font-medium">
                            #{slot.priorityOrder}
                          </td>
                          <td className="py-2.5 pr-3 text-[#14231A]">{slot.farmerName}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#4A5A50]">
                            {slot.deadlineDate}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-[#14231A]">
                            {slot.durationHours}h
                          </td>
                          <td className={`py-2.5 text-right font-medium ${meta.className}`}>
                            {meta.label}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Reviews */}
          <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#14231A] mb-4">
              Farmer reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#58675E]">No reviews posted yet for this machine.</p>
            ) : (
              <div className="divide-y divide-[#ECEFE9]">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#14231A]">{rev.farmerName}</span>
                      <span className="text-xs font-mono tabular-nums text-[#1E5C3A] font-medium">
                        {rev.rating} / 5
                      </span>
                    </div>
                    <p className="text-sm text-[#4A5A50] mt-1">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Booking Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#DCE2DA] rounded-xl p-5 sm:p-6">
          <div className="pb-4 border-b border-[#ECEFE9] flex items-baseline justify-between gap-2">
            <div className="tabular-nums">
              <span className="font-mono text-2xl font-bold text-[#14231A]">
                {formatINR(machine.ratePerHour)}
              </span>
              <span className="text-sm text-[#58675E]"> / hour</span>
            </div>
            <span className="font-mono text-sm text-[#4A5A50] tabular-nums">
              {formatINR(machine.ratePerDay)} / day
            </span>
          </div>

          <form onSubmit={handleBook} className="mt-5 space-y-4">
            <div>
              <span className="block text-xs font-medium text-[#4A5A50] mb-1.5">Billing unit</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECEFE9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setRateUnit('HOUR')}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    rateUnit === 'HOUR' ? 'bg-white text-[#14231A] shadow-sm' : 'text-[#4A5A50]'
                  }`}
                >
                  Hourly
                </button>
                <button
                  type="button"
                  onClick={() => setRateUnit('DAY')}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    rateUnit === 'DAY' ? 'bg-white text-[#14231A] shadow-sm' : 'text-[#4A5A50]'
                  }`}
                >
                  Full day
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bk-start" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Start date
                </label>
                <input
                  id="bk-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 min-h-[42px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>
              <div>
                <label htmlFor="bk-deadline" className="block text-xs font-medium text-[#4A5A50] mb-1">
                  Must finish by
                </label>
                <input
                  id="bk-deadline"
                  type="date"
                  required
                  value={deadlineDate}
                  min={startDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                  className="w-full px-3 py-2 min-h-[42px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bk-duration" className="block text-xs font-medium text-[#4A5A50] mb-1">
                {rateUnit === 'DAY' ? 'Number of days' : 'Number of hours'}
              </label>
              <input
                id="bk-duration"
                type="number"
                min={1}
                max={rateUnit === 'DAY' ? 10 : 24}
                required
                value={duration}
                onChange={(e) => setDuration(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 min-h-[42px] border border-[#DCE2DA] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>

            <div>
              <label htmlFor="bk-notes" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Field notes (optional)
              </label>
              <textarea
                id="bk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Crop type, acres, road access..."
                className="w-full px-3 py-2 border border-[#DCE2DA] rounded-lg text-sm focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>

            <div className="pt-3 border-t border-[#ECEFE9] flex items-center justify-between text-sm">
              <span className="text-[#4A5A50]">Estimated total</span>
              <span className="font-mono text-lg font-bold text-[#14231A] tabular-nums">
                {formatINR(estimatedTotal)}
              </span>
            </div>

            {bookingErr && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {bookingErr}
              </p>
            )}
            {bookingMsg && (
              <div role="status" className="text-sm text-[#1E5C3A] bg-[#EDF4EF] border border-[#CBE0D1] rounded-lg p-3">
                {bookingMsg}{' '}
                <Link to="/dashboard/farmer" className="font-semibold underline">
                  Track booking
                </Link>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {!isAuthenticated
                ? 'Sign in to book'
                : submitting
                  ? 'Sending request...'
                  : 'Request booking'}
            </button>

            <p className="text-xs text-[#58675E] text-center">
              Pay after work is completed. Scheduled by earliest deadline.
            </p>
          </form>
        </aside>
      </div>
    </div>
  );
}
