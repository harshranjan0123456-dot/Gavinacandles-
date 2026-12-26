import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, query as fsQuery, where } from 'firebase/firestore';
import { Check, ExternalLink, Package, Search, Star } from 'lucide-react';
import { db } from '../lib/firebase';
import { resolveOrderProductsForReview } from '../lib/reviewMedia';
import type { OrderRecord, Product, ProductReview, StoreUser } from '../types/store';
import { ORDER_STEPS } from '../types/store';
import ReviewModal, { type ReviewTargetProduct } from './ReviewModal';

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
    </div>
  );
}
