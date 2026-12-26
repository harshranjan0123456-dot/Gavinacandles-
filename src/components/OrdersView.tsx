import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query as fsQuery,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Package,
  Search,
  Star,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { resolveOrderProductsForReview } from '../lib/reviewMedia';
import type { OrderRecord, Product, ProductReview, StoreUser } from '../types/store';
import { ORDER_STEPS } from '../types/store';
import ReviewModal, { type ReviewTargetProduct } from './ReviewModal';

const CANCEL_REASONS = [
  'Changed my mind',
  'Ordered by mistake',
  'Wrong address or phone number',
  'Want to order a different candle',
  'Other',
];

const REFUND_POLICY_TEXT =
  'Orders can be cancelled before shipping. Refunds are processed back to the original payment method within 5–7 business days.';

function isCustomerCancellable(status: string): boolean {
  return status === 'Order Placed' || status === 'Packed';
}

function formatDateTime(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

interface OrdersViewProps {
  orders: OrderRecord[];
  catalog: Product[];
  reviews: ProductReview[];
  user: StoreUser | null;
  localOrderIds: string[];
  onBackToStore: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function OrdersView({
  orders,
  catalog,
  reviews,
  user,
  localOrderIds,
  onBackToStore,
  onNotify,
}: OrdersViewProps) {
  const [query, setQuery] = useState('');
  const [fetchedOrders, setFetchedOrders] = useState<OrderRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    order: OrderRecord;
    product: ReviewTargetProduct;
    existingReview?: ProductReview;
  } | null>(null);
  const [localSavedReviews, setLocalSavedReviews] = useState<Record<string, ProductReview>>({});
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useEffect(() => {
    if (!cancelTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cancelling) setCancelTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelTarget, cancelling]);

  // Privacy-safe loading: fetch only signed-in user's own orders + exact IDs placed on this device
  useEffect(() => {
    let active = true;
    const loadOwn = async () => {
      const results = new Map<string, OrderRecord>();

      // If orders prop is already populated (admin session), use it directly
      for (const o of orders) results.set(o.id, o);

      // Fetch orders placed from this device by exact document ID
      await Promise.all(
        localOrderIds.slice(0, 10).map(async (id) => {
          if (results.has(id)) return;
          try {
            const snap = await getDoc(doc(db, 'orders', id));
            if (snap.exists()) {
              results.set(snap.id, {
                ...(snap.data() as Omit<OrderRecord, 'id'>),
                id: snap.id,
              });
            }
          } catch {
            // Ignore permission/missing doc errors
          }
        }),
      );

      // Fetch orders belonging to the signed-in customer's email
      if (user?.email) {
        try {
          const snap = await getDocs(
            fsQuery(collection(db, 'orders'), where('email', '==', user.email)),
          );
          snap.docs.forEach((d) => {
            results.set(d.id, {
              ...(d.data() as Omit<OrderRecord, 'id'>),
              id: d.id,
            });
          });
        } catch {
          // Ignore if Firestore rules require index/auth
        }
      }

      if (active) {
        setFetchedOrders(Array.from(results.values()));
      }
    };

    loadOwn();
    return () => {
      active = false;
    };
  }, [orders, user, localOrderIds]);

  const handleLookupById = async () => {
    const cleanId = query.trim().toUpperCase().replace(/^#/, '');
    if (!cleanId) return;
    setSearching(true);
    try {
      const snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        const rec: OrderRecord = {
          ...(snap.data() as Omit<OrderRecord, 'id'>),
          id: snap.id,
        };
        setFetchedOrders((prev) => [rec, ...prev.filter((o) => o.id !== rec.id)]);
      }
    } catch {
      // Ignore unauthorized lookups
    } finally {
      setSearching(false);
    }
  };

  const openCancelModal = (order: OrderRecord) => {
    setCancelTarget(order);
    setCancelReason(CANCEL_REASONS[0]);
    setCancelNote('');
    setCancelError('');
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const orderDocId = cancelTarget.id || cancelTarget.orderId;
    const finalReason =
      cancelReason === 'Other'
        ? cancelNote.trim() || 'Customer requested cancellation'
        : cancelNote.trim()
          ? `${cancelReason} — ${cancelNote.trim()}`
          : cancelReason;
    const refundableAmt =
      typeof cancelTarget.advanceAmount === 'number' && Number.isFinite(cancelTarget.advanceAmount)
        ? cancelTarget.advanceAmount
        : Number(cancelTarget.total) || 0;
    const now = Date.now();
    const patch = {
      status: 'Cancelled',
      cancelledAt: now,
      cancelledBy: 'customer' as const,
      cancelReason: finalReason.slice(0, 280),
      refundStatus: (refundableAmt > 0 ? 'Pending' : 'Not Required') as
        | 'Pending'
        | 'Not Required',
      updatedAt: now,
    };

    setCancelling(true);
    setCancelError('');
    try {
      await updateDoc(doc(db, 'orders', orderDocId), patch);
      setFetchedOrders((prev) =>
        prev.map((o) => (o.id === cancelTarget.id ? { ...o, ...patch } : o)),
      );
      setCancelTarget(null);
      onNotify(
        'Order cancelled. Refunds are processed back to the original payment method within 5–7 business days.',
        'success',
      );
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'permission-denied') {
        setCancelError(
          'Unable to cancel this order online. It may have already shipped, or please ensure the latest Firestore rules are published.',
        );
      } else {
        setCancelError('Could not cancel your order right now. Please try again.');
      }
    } finally {
      setCancelling(false);
    }
  };

  // Merge orders from admin prop + private customer fetch
  const allKnown = new Map<string, OrderRecord>();
  fetchedOrders.forEach((o) => allKnown.set(o.id, o));
  orders.forEach((o) => allKnown.set(o.id, o));
  const combined = Array.from(allKnown.values()).sort(
    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0),
  );

  const trimmed = query.trim().toUpperCase().replace(/^#/, '');
  const digits = query.replace(/\D/g, '');

  const visibleOrders = combined.filter((o) => {
    if (trimmed) {
      const idMatch = (o.orderId || o.id || '').toUpperCase() === trimmed;
      const phoneMatch =
        digits.length >= 10 &&
        (o.phone || '').replace(/\D/g, '').endsWith(digits.slice(-10));
      return idMatch || phoneMatch;
    }
    const isLocal = localOrderIds.includes(o.orderId || o.id);
    const isUserOrder = user && o.email?.toLowerCase() === user.email.toLowerCase();
    return isLocal || isUserOrder;
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#e4ddd3] pb-6">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1f1a17]">
            Orders &amp; Tracking
          </h1>
          <p className="mt-1.5 text-sm text-[#6b6058]">
            {user
              ? `Showing orders linked to ${user.email}, or search by your Order ID.`
              : 'Enter your exact Order ID (e.g. GC123456) to track your parcel privately.'}
          </p>
        </div>
      </div>

      {/* Order Lookup Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleLookupById();
        }}
        className="mt-6 flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d8278]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter exact Order ID (e.g. GC123456)"
            className="w-full rounded-lg border border-[#e4ddd3] bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#b6893a] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searching || !trimmed}
          className="rounded-lg bg-[#1f1a17] px-4 py-2.5 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-50"
        >
          {searching ? 'Checking...' : 'Track'}
        </button>
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="rounded-lg border border-[#e4ddd3] px-4 py-2.5 text-sm font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
          >
            Clear
          </button>
        )}
      </form>

      {/* Orders List */}
      <div className="mt-8 space-y-5">
        {visibleOrders.length === 0 ? (
          <div className="rounded-xl border border-[#e4ddd3] bg-white p-10 text-center">
            <Package className="mx-auto h-9 w-9 text-[#b8ada1]" />
            <p className="mt-3 font-display text-2xl text-[#1f1a17]">
              {trimmed ? 'No matching order found' : 'No orders to display yet'}
            </p>
            <p className="mt-1 text-sm text-[#6b6058]">
              {trimmed
                ? 'Double-check the exact Order ID from your confirmation receipt.'
                : 'Once you place an order, its live status and Delhivery tracking will appear here.'}
            </p>
            <button
              type="button"
              onClick={onBackToStore}
              className="mt-5 rounded-lg bg-[#1f1a17] px-5 py-2.5 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27]"
            >
              Explore Candles
            </button>
          </div>
        ) : (
          visibleOrders.map((o) => {
            const curIdx = Math.max(0, ORDER_STEPS.indexOf(o.status as (typeof ORDER_STEPS)[number]));
            return (
              <div
                key={o.id}
                className="rounded-xl border border-[#e4ddd3] bg-white p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#1f1a17] tabular-nums">
                      Order #{o.orderId || o.id}
                    </h2>
                    <p className="text-xs text-[#6b6058] mt-0.5 tabular-nums">
                      Placed {o.date} · {o.paymentStatus || o.payment}
                    </p>
                  </div>
                  <span className="text-lg font-semibold text-[#1f1a17] tabular-nums">
                    ₹{o.total}
                  </span>
                </div>

                <p className="mt-3 text-sm text-[#4f4640]">{o.items}</p>

                {o.status === 'Cancelled' ? (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-800">
                        <Ban className="h-4 w-4" />
                        Order Cancelled
                      </span>
                      {o.refundStatus === 'Refunded' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2e6b3e]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Refund Completed
                          {o.advanceAmount > 0 ? ` (₹${o.advanceAmount})` : ''}
                        </span>
                      ) : o.refundStatus === 'Not Required' ? (
                        <span className="text-xs font-medium text-[#6b6058]">
                          No refund required
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9c722c]">
                          <Clock className="h-3.5 w-3.5" />
                          Refund Pending
                          {o.advanceAmount > 0 ? ` (₹${o.advanceAmount})` : ''}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#4f4640]">
                      Cancelled {o.cancelledBy === 'admin' ? 'by seller' : 'by you'}
                      {o.cancelledAt ? ` on ${formatDateTime(o.cancelledAt)}` : ''}
                      {o.cancelReason ? ` · Reason: ${o.cancelReason}` : ''}
                    </p>

                    <p className="text-xs leading-relaxed text-red-900/90 border-t border-red-200/70 pt-2">
                      {REFUND_POLICY_TEXT}
                    </p>

                    {o.paymentId && (
                      <p className="text-[11px] text-[#6b6058] tabular-nums">
                        Payment Reference: {o.paymentId}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    {/* 5-step horizontal progress tracker */}
                    <div className="mt-6 grid grid-cols-5 gap-1">
                      {ORDER_STEPS.map((step, i) => {
                        const done = i <= curIdx;
                        return (
                          <div key={step} className="flex flex-col items-center text-center">
                            <div className="relative flex w-full items-center justify-center">
                              {i > 0 && (
                                <span
                                  className={`absolute right-1/2 top-1/2 h-[2px] w-full -translate-y-1/2 ${
                                    i <= curIdx ? 'bg-[#2e6b3e]' : 'bg-[#e4ddd3]'
                                  }`}
                                />
                              )}
                              <span
                                className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold ${
                                  done
                                    ? 'border-[#2e6b3e] bg-[#2e6b3e] text-white'
                                    : 'border-[#d5cbc0] bg-white text-[#8d8278]'
                                }`}
                              >
                                {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                              </span>
                            </div>
                            <span
                              className={`mt-2 text-[10px] sm:text-xs font-medium leading-tight ${
                                done ? 'text-[#1f1a17]' : 'text-[#8d8278]'
                              }`}
                            >
                              {step}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {o.awb && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#faf8f5] border border-[#e4ddd3] px-4 py-3 text-sm">
                        <span className="text-[#1f1a17] tabular-nums">
                          <strong>Delhivery AWB:</strong> {o.awb}
                        </span>
                        <a
                          href={`https://www.delhivery.com/track/package/${o.awb}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f1a17] px-3.5 py-1.5 text-xs font-medium text-[#faf8f5] hover:bg-[#352d27]"
                        >
                          Track Parcel
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}

                    {/* Customer Cancel Option (strictly before shipping) */}
                    {isCustomerCancellable(o.status) && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4ddd3] pt-4">
                        <p className="text-[11px] text-[#6b6058] leading-snug max-w-md">
                          {REFUND_POLICY_TEXT}
                        </p>
                        <button
                          type="button"
                          onClick={() => openCancelModal(o)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel Order
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* Rate & Review prompt when order is Delivered */}
                {o.status === 'Delivered' && (() => {
                  const reviewableProducts = resolveOrderProductsForReview(o, catalog);
                  if (reviewableProducts.length === 0) return null;
                  const orderDocId = o.id || o.orderId;
                  return (
                    <div className="mt-5 rounded-xl border border-[#e4ddd3] bg-[#faf8f5] p-4">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1f1a17]">
                        <Star className="h-3.5 w-3.5 fill-[#d97706] text-[#d97706]" />
                        <span>Rate &amp; Review Your Delivery</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6b6058]">
                        Share your star rating, experience, and up to 5 photos.
                      </p>
                      <div className="mt-3 divide-y divide-[#e4ddd3]">
                        {reviewableProducts.map((prod) => {
                          const reviewId = `${orderDocId}_${prod.prodId}`;
                          const existing =
                            localSavedReviews[reviewId] ||
                            reviews.find(
                              (r) =>
                                r.id === reviewId ||
                                ((r.orderId === orderDocId || r.orderId === o.orderId) &&
                                  r.productId === prod.prodId),
                            );
                          return (
                            <div
                              key={prod.prodId}
                              className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {prod.image && (
                                  <img
                                    src={prod.image}
                                    alt={prod.name}
                                    referrerPolicy="no-referrer"
                                    className="h-10 w-10 shrink-0 rounded-lg border border-[#e4ddd3] object-cover bg-[#f2ede6]"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-[#1f1a17]">
                                    {prod.name}
                                  </p>
                                  {prod.label && (
                                    <p className="text-[11px] text-[#6b6058]">{prod.label}</p>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewTarget({
                                    order: o,
                                    product: prod,
                                    existingReview: existing,
                                  })
                                }
                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                                  existing
                                    ? 'border border-[#2e6b3e]/40 bg-white text-[#2e6b3e] hover:bg-[#2e6b3e]/5'
                                    : 'bg-[#1f1a17] text-[#faf8f5] hover:bg-[#352d27]'
                                }`}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    existing
                                      ? 'fill-[#d97706] text-[#d97706]'
                                      : 'fill-[#f59e0b] text-[#f59e0b]'
                                  }`}
                                />
                                <span>
                                  {existing ? `Reviewed (${existing.rating}★) · Edit` : 'Rate & Review'}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>

      {reviewTarget && (
        <ReviewModal
          order={reviewTarget.order}
          product={reviewTarget.product}
          existingReview={reviewTarget.existingReview}
          onClose={() => setReviewTarget(null)}
          onSaved={(saved) =>
            setLocalSavedReviews((prev) => ({
              ...prev,
              [saved.id]: saved,
            }))
          }
          onNotify={onNotify}
        />
      )}

      {/* Customer Order Cancellation Confirmation Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#14110f]/70 p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={`Cancel order ${cancelTarget.orderId || cancelTarget.id}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelling) setCancelTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmCancel}
            className="relative w-full max-w-md rounded-2xl border border-[#e4ddd3] bg-[#faf8f5] p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              disabled={cancelling}
              onClick={() => setCancelTarget(null)}
              aria-label="Close cancel dialog"
              className="absolute right-4 top-4 rounded-full p-1 text-[#6b6058] hover:bg-[#f2ede6] disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                Cancel Order
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#1f1a17] tabular-nums">
                Order #{cancelTarget.orderId || cancelTarget.id}
              </h2>
              <p className="mt-1 text-xs text-[#6b6058] line-clamp-2">{cancelTarget.items}</p>
            </div>

            {/* Refund Policy Notice (exact wording requested) */}
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50 p-3.5 text-xs leading-relaxed text-[#4f3d1d]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b6893a]" />
              <div>
                <p className="font-semibold text-[#1f1a17]">{REFUND_POLICY_TEXT}</p>
                {Number(cancelTarget.advanceAmount) > 0 && (
                  <p className="mt-1 tabular-nums">
                    Amount paid online to be refunded:{' '}
                    <strong>₹{cancelTarget.advanceAmount}</strong>
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="cust-cancel-reason"
                className="block text-xs font-semibold text-[#1f1a17] mb-1.5"
              >
                Reason for cancellation
              </label>
              <select
                id="cust-cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cust-cancel-note"
                className="block text-xs font-medium text-[#6b6058] mb-1"
              >
                Additional details (optional)
              </label>
              <textarea
                id="cust-cancel-note"
                rows={2}
                maxLength={220}
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
                placeholder="Tell us anything helpful..."
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>

            {cancelError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {cancelError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-[#e4ddd3] pt-3">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-[#e4ddd3] px-4 py-2.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6] disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60 transition-colors"
              >
                {cancelling ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <span>Confirm Cancellation</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
