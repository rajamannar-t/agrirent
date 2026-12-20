import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Booking, TransportLoad } from '../shared/types';
import { DashboardHeader } from '../components/DashboardHeader';
import { bookingStatusMeta, formatINR, loadStatusMeta } from '../components/StatusText';

export function FarmerDashboard() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loads, setLoads] = useState<TransportLoad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Inline review modal state
  const [reviewingBookingId, setReviewingBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [bkRes, ldRes] = await Promise.all([
        api.get<{ bookings: Booking[] }>('/bookings'),
        api.get<{ loads: TransportLoad[] }>('/transport/loads'),
      ]);
      setBookings(bkRes.data.bookings);
      setLoads(ldRes.data.loads.filter((l) => l.farmerId === user?.id));
    } catch (err) {
      setError(extractApiError(err, 'Could not load your bookings.'));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleCancelBooking = async (bookingId: string) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/bookings/${bookingId}/status`, { status: 'CANCELLED' });
      setNotice('Booking cancelled.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not cancel booking.'));
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingBookingId) return;
    setError('');
    setNotice('');
    try {
      await api.post('/reviews', {
        bookingId: reviewingBookingId,
        rating,
        comment,
      });
      setReviewingBookingId(null);
      setComment('');
      setRating(5);
      setNotice('Thank you! Your review has been published.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not submit review.'));
    }
  };

  const handleCancelLoad = async (loadId: string) => {
    setError('');
    try {
      await api.patch(`/transport/loads/${loadId}/status`, { status: 'CANCELLED' });
      setNotice('Transport load cancelled.');
      await refresh();
    } catch (err) {
      setError(extractApiError(err, 'Could not cancel load.'));
    }
  };

  const activeCount = bookings.filter((b) =>
    ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status),
  ).length;
  const completedCount = bookings.filter((b) =>
    ['COMPLETED', 'PAYMENT_RECORDED'].includes(b.status),
  ).length;
  const totalSpent = bookings
    .filter((b) => b.status === 'PAYMENT_RECORDED')
    .reduce((sum, b) => sum + b.totalAmount, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <DashboardHeader
        title="Farmer dashboard"
        subtitle="Track machine rentals, pay after work finishes, and check shared transport loads."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-b border-[#E1E6DE]">
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{activeCount}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Active rentals</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{completedCount}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Completed jobs</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#14231A] tabular-nums">{loads.length}</p>
          <p className="text-xs text-[#58675E] mt-0.5">Transport loads</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-bold text-[#1E5C3A] tabular-nums">
            {formatINR(totalSpent)}
          </p>
          <p className="text-xs text-[#58675E] mt-0.5">Total paid</p>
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

      {/* Quick Actions */}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          to="/machines"
          className="px-4 py-2.5 bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg hover:bg-[#17482D]"
        >
          Book a machine
        </Link>
        <Link
          to="/transport"
          className="px-4 py-2.5 bg-white border border-[#DCE2DA] text-[#14231A] text-sm font-semibold rounded-lg hover:border-[#1E5C3A]"
        >
          Add produce load
        </Link>
      </div>

      {/* Bookings Table */}
      <section className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A] mb-4">Your machinery bookings</h2>

        {loading ? (
          <div className="h-32 bg-[#F4F6F3] rounded-lg animate-pulse" />
        ) : bookings.length === 0 ? (
          <p className="text-sm text-[#58675E]">
            No bookings yet. Search nearby machines within 30 km to place your first request.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                  <th className="py-2 pr-4 font-medium">Machine</th>
                  <th className="py-2 pr-4 font-medium">Dates</th>
                  <th className="py-2 pr-4 font-medium">EDF Order</th>
                  <th className="py-2 pr-4 font-medium text-right">Total</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE9]">
                {bookings.map((b) => {
                  const meta = bookingStatusMeta(b.status);
                  const canCancel = ['REQUESTED', 'CONFIRMED'].includes(b.status);
                  const canReview =
                    (b.status === 'COMPLETED' || b.status === 'PAYMENT_RECORDED') && !b.reviewId;

                  return (
                    <tr key={b.id}>
                      <td className="py-3 pr-4">
                        <Link
                          to={`/machines/${b.machineId}`}
                          className="font-semibold text-[#14231A] hover:text-[#1E5C3A]"
                        >
                          {b.machineName}
                        </Link>
                        <span className="block text-xs text-[#58675E]">{b.ownerName}</span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#4A5A50]">
                        {b.startDate}
                        <span className="block text-[#6D7C72]">Due {b.deadlineDate}</span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#1E5C3A]">
                        {b.edfPriorityRank ? `#${b.edfPriorityRank}` : '—'}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-right font-medium text-[#14231A]">
                        {formatINR(b.totalAmount)}
                      </td>
                      <td className={`py-3 pr-4 text-xs font-semibold ${meta.className}`}>
                        {meta.label}
                        {b.paymentReference && (
                          <span className="block font-mono text-[11px] font-normal text-[#58675E]">
                            {b.paymentMethod} · {b.paymentReference}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b.id)}
                            className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {canReview && (
                          <button
                            type="button"
                            onClick={() => setReviewingBookingId(b.id)}
                            className="text-xs font-semibold text-[#1E5C3A] hover:underline cursor-pointer"
                          >
                            Rate & review
                          </button>
                        )}
                        {b.reviewId && (
                          <span className="text-xs text-[#58675E]">Reviewed</span>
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

      {/* Review Form Panel */}
      {reviewingBookingId && (
        <section className="mt-6 bg-white border border-[#1E5C3A]/40 rounded-xl p-5 sm:p-6 max-w-lg">
          <h3 className="text-base font-bold text-[#14231A]">Rate completed work</h3>
          <form onSubmit={handleSubmitReview} className="mt-4 space-y-3">
            <div>
              <label htmlFor="rev-rating" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Rating (1 to 5)
              </label>
              <select
                id="rev-rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#DCE2DA] rounded-lg text-sm"
              >
                <option value={5}>5 — Excellent</option>
                <option value={4}>4 — Good</option>
                <option value={3}>3 — Satisfactory</option>
                <option value={2}>2 — Needs improvement</option>
                <option value={1}>1 — Poor</option>
              </select>
            </div>
            <div>
              <label htmlFor="rev-comment" className="block text-xs font-medium text-[#4A5A50] mb-1">
                Short feedback
              </label>
              <textarea
                id="rev-comment"
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Was the machine on time and well maintained?"
                className="w-full px-3 py-2 border border-[#DCE2DA] rounded-lg text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-[#1E5C3A] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Submit review
              </button>
              <button
                type="button"
                onClick={() => setReviewingBookingId(null)}
                className="px-4 py-2 border border-[#DCE2DA] text-sm rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Transport Loads */}
      <section className="mt-8 bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A] mb-4">Your transport loads</h2>
        {loads.length === 0 ? (
          <p className="text-sm text-[#58675E]">No transport requests added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E1E6DE] text-left text-xs text-[#58675E]">
                  <th className="py-2 pr-4 font-medium">Commodity</th>
                  <th className="py-2 pr-4 font-medium">Drop market</th>
                  <th className="py-2 pr-4 font-medium text-right">Weight</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE9]">
                {loads.map((ld) => {
                  const meta = loadStatusMeta(ld.status);
                  return (
                    <tr key={ld.id}>
                      <td className="py-3 pr-4 font-medium text-[#14231A]">{ld.commodity}</td>
                      <td className="py-3 pr-4 text-[#4A5A50]">{ld.dropMarket}</td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-right">{ld.weightKg} kg</td>
                      <td className={`py-3 pr-4 text-xs font-semibold ${meta.className}`}>
                        {meta.label}
                        {ld.estimatedShareCost && (
                          <span className="block font-mono font-normal text-[#4A5A50]">
                            Est. {formatINR(ld.estimatedShareCost)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {ld.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleCancelLoad(ld.id)}
                            className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            Cancel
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
    </div>
  );
}
