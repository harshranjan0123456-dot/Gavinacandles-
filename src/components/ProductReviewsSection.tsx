import { useEffect, useMemo, useState } from 'react';
import { doc, increment, updateDoc } from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import type { ProductReview, ReviewStats } from '../types/store';

interface ProductReviewsSectionProps {
  reviews: ProductReview[];
  stats: ReviewStats;
}

type SortMode = 'newest' | 'highest' | 'lowest';

const HELPFUL_STORAGE_KEY = 'gc_helpful_reviews';

function readHelpfulIds(): string[] {
  try {
    const raw = localStorage.getItem(HELPFUL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function formatReviewDate(ts: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function StarRow({ value, size = 'sm' }: { value: number; size?: 'sm' | 'md' }) {
  const cls = size === 'md' ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5';
  const rounded = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`${cls} ${
            s <= rounded ? 'fill-[#d97706] text-[#d97706]' : 'fill-transparent text-[#d5cbc0]'
          }`}
        />
      ))}
    </span>
  );
}

export default function ProductReviewsSection({ reviews, stats }: ProductReviewsSectionProps) {
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [helpfulIds, setHelpfulIds] = useState<string[]>(() => readHelpfulIds());
  const [localBoost, setLocalBoost] = useState<Record<string, number>>({});
  const [lightbox, setLightbox] = useState<{
    items: { src: string; caption: string }[];
    index: number;
  } | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      if (e.key === 'ArrowRight') {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length }
            : null,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const allPhotos = useMemo(() => {
    const out: { src: string; caption: string }[] = [];
    for (const r of reviews) {
      if (!Array.isArray(r.images)) continue;
      for (const src of r.images) {
        if (!src) continue;
        out.push({
          src,
          caption: `${r.reviewerName || 'Verified Buyer'} · ${r.title}`,
        });
      }
    }
    return out;
  }, [reviews]);

  const photoReviewCount = useMemo(
    () => reviews.filter((r) => Array.isArray(r.images) && r.images.length > 0).length,
    [reviews],
  );

  const visibleReviews = useMemo(() => {
    const filtered = reviews.filter((r) => {
      if (starFilter !== null && Math.round(r.rating) !== starFilter) return false;
      if (withPhotosOnly && (!Array.isArray(r.images) || r.images.length === 0)) return false;
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'highest') {
      sorted.sort((a, b) => b.rating - a.rating || (b.createdAt || 0) - (a.createdAt || 0));
    } else if (sortBy === 'lowest') {
      sorted.sort((a, b) => a.rating - b.rating || (b.createdAt || 0) - (a.createdAt || 0));
    } else {
      sorted.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return sorted;
  }, [reviews, starFilter, withPhotosOnly, sortBy]);

  const handleHelpful = async (review: ProductReview) => {
    if (helpfulIds.includes(review.id)) return;
    const next = [...helpfulIds, review.id];
    setHelpfulIds(next);
    setLocalBoost((prev) => ({ ...prev, [review.id]: (prev[review.id] || 0) + 1 }));
    try {
      localStorage.setItem(HELPFUL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    try {
      await updateDoc(doc(db, 'reviews', review.id), {
        helpfulCount: increment(1),
      });
    } catch {
      // Keep local feedback silent if rules haven't been refreshed yet
    }
  };

  return (
    <section id="reviews" className="mt-16 border-t border-[#e4ddd3] pt-12 scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">
            Customer Reviews
          </h2>
          <p className="mt-1 text-xs text-[#6b6058]">
            Verified ratings from customers whose orders have been delivered.
          </p>
        </div>
        {stats.count > 0 && (
          <p className="text-xs font-medium text-[#6b6058] tabular-nums">
            {stats.count} {stats.count === 1 ? 'review' : 'reviews'}
          </p>
        )}
      </div>

      {stats.count === 0 ? (
        <div className="mt-6 rounded-2xl border border-[#e4ddd3] bg-white px-6 py-12 text-center">
          <div className="mx-auto inline-flex items-center gap-1 text-[#d5cbc0]">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} className="h-5 w-5" />
            ))}
          </div>
          <p className="mt-3 font-display text-2xl text-[#1f1a17]">No reviews yet</p>
          <p className="mt-1 text-sm text-[#6b6058] max-w-md mx-auto">
            Once an order is delivered, customers can share a star rating, title, experience, and
            real photos right from their Orders page.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {/* Summary + Breakdown + Customer Photos */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 rounded-2xl border border-[#e4ddd3] bg-white p-6">
            {/* Average rating */}
            <div className="lg:col-span-3 flex flex-col items-start justify-center border-b lg:border-b-0 lg:border-r border-[#e4ddd3] pb-5 lg:pb-0 lg:pr-6">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="font-display text-5xl font-semibold leading-none text-[#1f1a17]">
                  {stats.average.toFixed(1)}
                </span>
                <span className="text-sm text-[#6b6058]">/ 5</span>
              </div>
              <div className="mt-2.5">
                <StarRow value={stats.average} size="md" />
              </div>
              <p className="mt-1.5 text-xs text-[#6b6058] tabular-nums">
                Based on {stats.count} verified {stats.count === 1 ? 'review' : 'reviews'}
              </p>
            </div>

            {/* Interactive 5★ -> 1★ breakdown bars */}
            <div className="lg:col-span-5 space-y-2 flex flex-col justify-center">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = stats.breakdown[star] || 0;
                const pct = stats.count > 0 ? Math.round((count / stats.count) * 100) : 0;
                const active = starFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setStarFilter((prev) => (prev === star ? null : star))}
                    className={`group flex w-full items-center gap-3 rounded-md px-2 py-1 text-left transition-colors ${
                      active ? 'bg-[#f2ede6]' : 'hover:bg-[#faf8f5]'
                    }`}
                  >
                    <span className="inline-flex w-10 shrink-0 items-center gap-1 text-xs font-medium text-[#1f1a17] tabular-nums">
                      {star}
                      <Star className="h-3 w-3 fill-[#d97706] text-[#d97706]" />
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#eee7dc]">
                      <div
                        className="h-full rounded-full bg-[#d97706] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-10 shrink-0 text-right text-xs text-[#6b6058] tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Customer photos strip */}
            <div className="lg:col-span-4 flex flex-col justify-center border-t lg:border-t-0 lg:border-l border-[#e4ddd3] pt-5 lg:pt-0 lg:pl-6">
              <div className="flex items-center justify-between mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f1a17]">
                  <Camera className="h-3.5 w-3.5 text-[#9c722c]" />
                  Customer Photos ({allPhotos.length})
                </span>
              </div>
              {allPhotos.length > 0 ? (
                <div className="grid grid-cols-4 gap-2">
                  {allPhotos.slice(0, 8).map((p, idx) => {
                    const isLastOverlay = idx === 7 && allPhotos.length > 8;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setLightbox({ items: allPhotos, index: idx })}
                        className="relative aspect-square overflow-hidden rounded-lg border border-[#e4ddd3] bg-[#f2ede6] hover:opacity-90 transition-opacity"
                        aria-label={`View customer photo ${idx + 1}`}
                      >
                        <img
                          src={p.src}
                          alt={p.caption}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {isLastOverlay && (
                          <span className="absolute inset-0 flex items-center justify-center bg-[#14110f]/65 text-xs font-semibold text-white tabular-nums">
                            +{allPhotos.length - 7}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#8d8278]">
                  No customer photos uploaded yet for this candle.
                </p>
              )}
            </div>
          </div>

          {/* Filter & Sort Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStarFilter(null);
                  setWithPhotosOnly(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  starFilter === null && !withPhotosOnly
                    ? 'bg-[#1f1a17] text-[#faf8f5]'
                    : 'bg-[#f2ede6] text-[#6b6058] hover:text-[#1f1a17]'
                }`}
              >
                All ({stats.count})
              </button>
              {photoReviewCount > 0 && (
                <button
                  type="button"
                  onClick={() => setWithPhotosOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    withPhotosOnly
                      ? 'bg-[#1f1a17] text-[#faf8f5]'
                      : 'bg-[#f2ede6] text-[#6b6058] hover:text-[#1f1a17]'
                  }`}
                >
                  <Camera className="h-3 w-3" />
                  With Photos ({photoReviewCount})
                </button>
              )}
              {starFilter !== null && (
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#b6893a] bg-[#faf8f5] px-2.5 py-1.5 text-xs font-medium text-[#1f1a17]"
                >
                  {starFilter}★ only
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="Sort reviews"
              className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-1.5 text-xs font-medium text-[#1f1a17] focus:border-[#b6893a] focus:outline-none"
            >
              <option value="newest">Sort: Most Recent</option>
              <option value="highest">Highest Rated</option>
              <option value="lowest">Lowest Rated</option>
            </select>
          </div>

          {/* Review Cards */}
          {visibleReviews.length === 0 ? (
            <div className="rounded-xl border border-[#e4ddd3] bg-white p-8 text-center text-sm text-[#6b6058]">
              No reviews match the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-[#e4ddd3] rounded-2xl border border-[#e4ddd3] bg-white">
              {visibleReviews.map((r) => {
                const imgs = Array.isArray(r.images) ? r.images.filter(Boolean) : [];
                const isHelpful = helpfulIds.includes(r.id);
                const helpfulTotal = (Number(r.helpfulCount) || 0) + (localBoost[r.id] || 0);
                return (
                  <article key={r.id} className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StarRow value={r.rating} />
                        <h3 className="text-sm sm:text-[15px] font-semibold text-[#1f1a17]">
                          {r.title}
                        </h3>
                      </div>
                      <span className="text-xs text-[#8d8278] tabular-nums">
                        {formatReviewDate(r.updatedAt || r.createdAt)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#6b6058]">
                      <span className="font-medium text-[#4f4640]">
                        {r.reviewerName || 'Verified Buyer'}
                      </span>
                      {r.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[#2e6b3e] font-medium">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified Buyer
                        </span>
                      )}
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#3f3731] whitespace-pre-line">
                      {r.comment}
                    </p>

                    {imgs.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2.5">
                        {imgs.map((src, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setLightbox({
                                items: imgs.map((s) => ({
                                  src: s,
                                  caption: `${r.reviewerName || 'Verified Buyer'} · ${r.title}`,
                                })),
                                index: idx,
                              })
                            }
                            className="h-20 w-20 sm:h-24 sm:w-24 overflow-hidden rounded-xl border border-[#e4ddd3] bg-[#f2ede6] hover:border-[#b6893a] transition-colors"
                            aria-label={`Zoom review photo ${idx + 1}`}
                          >
                            <img
                              src={src}
                              alt={`Review photo ${idx + 1} by ${r.reviewerName}`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex items-center">
                      <button
                        type="button"
                        disabled={isHelpful}
                        onClick={() => handleHelpful(r)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                          isHelpful
                            ? 'border-[#2e6b3e]/40 bg-[#2e6b3e]/5 text-[#2e6b3e]'
                            : 'border-[#e4ddd3] text-[#6b6058] hover:border-[#b6893a] hover:text-[#1f1a17]'
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        <span>
                          {isHelpful ? 'Helpful' : 'Helpful'}
                          {helpfulTotal > 0 ? ` (${helpfulTotal})` : ''}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Customer Photo Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black/92 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close photo preview"
            className="fixed right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>

          <div
            className="relative flex max-w-4xl w-full items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {lightbox.items.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index - 1 + prev.items.length) % prev.items.length,
                        }
                      : null,
                  )
                }
                aria-label="Previous photo"
                className="absolute left-2 sm:left-4 z-10 rounded-full bg-white/15 p-2 text-white hover:bg-white/30"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <img
              src={lightbox.items[lightbox.index]?.src}
              alt={lightbox.items[lightbox.index]?.caption}
              className="max-h-[82vh] max-w-full rounded-lg object-contain"
            />
            {lightbox.items.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
                  )
                }
                aria-label="Next photo"
                className="absolute right-2 sm:right-4 z-10 rounded-full bg-white/15 p-2 text-white hover:bg-white/30"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <p className="mt-3 text-xs text-white/80 text-center tabular-nums">
            {lightbox.items[lightbox.index]?.caption} · {lightbox.index + 1} /{' '}
            {lightbox.items.length}
          </p>
        </div>
      )}
    </section>
  );
}
