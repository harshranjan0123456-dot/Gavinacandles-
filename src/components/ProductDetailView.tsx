import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Heart,
  Image as ImageIcon,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Product, ProductReview, ReviewStats } from '../types/store';
import { inferPresetFromProduct } from '../data/showcase';
import ProductCard from './ProductCard';
import DeliveryEstimator from './DeliveryEstimator';
import ProductReviewsSection from './ProductReviewsSection';

const CandleScene3D = lazy(() => import('./CandleScene3D'));

interface ProductDetailViewProps {
  product: Product;
  relatedProducts: Product[];
  reviews: ProductReview[];
  ratingStats: ReviewStats;
  reviewStatsByProduct: Record<string, ReviewStats>;
  wishlist: string[];
  onBack: () => void;
  onOpenProduct: (product: Product) => void;
  onAddToCart: (prodId: string, sku: string, qty: number) => void;
  onBuyNow: (prodId: string, sku: string, qty: number) => void;
  onToggleWishlist: (prodId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function parseStock(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

export default function ProductDetailView({
  product,
  relatedProducts,
  reviews,
  ratingStats,
  reviewStatsByProduct,
  wishlist,
  onBack,
  onOpenProduct,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotify,
}: ProductDetailViewProps) {
  const [selectedSku, setSelectedSku] = useState(product.variants?.[0]?.sku || product.sku);
  const [qty, setQty] = useState(1);
  const [slideIdx, setSlideIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'photos' | '3d'>('photos');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const sliderRef = useRef<HTMLDivElement | null>(null);

  // Reset local gallery & selection when navigating to another candle
  useEffect(() => {
    setSelectedSku(product.variants?.[0]?.sku || product.sku);
    setQty(1);
    setSlideIdx(0);
    setViewMode('photos');
    setZoomSrc(null);
    if (sliderRef.current) {
      sliderRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [product.id]);

  // Close zoom lightbox on Escape
  useEffect(() => {
    if (!zoomSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomSrc]);

  const activeVariant = useMemo(
    () => product.variants?.find((v) => v.sku === selectedSku) ?? product.variants?.[0] ?? null,
    [product, selectedSku],
  );

  if (!activeVariant) return null;

  const isWishlisted = wishlist.includes(product.id);
  const imgs = product.images?.length ? product.images : [];
  const off =
    activeVariant.mrp > activeVariant.price
      ? Math.round(((activeVariant.mrp - activeVariant.price) / activeVariant.mrp) * 100)
      : 0;

  const stockNum = parseStock(activeVariant.stock);
  const outOfStock = stockNum !== null && stockNum <= 0;
  const maxStock = stockNum !== null && stockNum > 0 ? stockNum : 99;
  const isLowStock = stockNum !== null && stockNum > 0 && stockNum <= 5;

  const amazonLink = activeVariant.amazonUrl || product.amazonUrl;
  const hasAmazon = Boolean(amazonLink && amazonLink.startsWith('http'));
  const otherMarketplaces = [
    { label: 'Flipkart', url: activeVariant.flipkartUrl || product.flipkartUrl },
    { label: 'Meesho', url: activeVariant.meeshoUrl || product.meeshoUrl },
    { label: 'JioMart', url: activeVariant.jiomartUrl || product.jiomartUrl },
  ].filter((m) => m.url && m.url.startsWith('http'));

  const specs = [
    { label: 'Category', value: product.category },
    { label: 'Color', value: product.color },
    { label: 'Material', value: product.material },
    { label: 'Dimensions', value: product.dimensions },
    { label: 'Weight', value: product.weight },
    { label: 'Net Quantity', value: product.netQty },
  ].filter((s) => s.value);

  const description = product.description || product.desc || '';
  const preset3D = inferPresetFromProduct(product);

  const jumpToSlide = (idx: number) => {
    const clamped = Math.max(0, Math.min(idx, imgs.length - 1));
    setSlideIdx(clamped);
    if (sliderRef.current) {
      sliderRef.current.scrollTo({
        left: clamped * sliderRef.current.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleScroll = () => {
    if (!sliderRef.current) return;
    const idx = Math.round(sliderRef.current.scrollLeft / Math.max(1, sliderRef.current.clientWidth));
    if (idx !== slideIdx) setSlideIdx(idx);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}?product=${encodeURIComponent(
      product.id,
    )}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onNotify('Product link copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not copy link.', 'info');
    }
  };

  return (
    <div className="bg-[#faf8f5] pb-28 sm:pb-20">
      {/* Top editorial breadcrumb bar */}
      <div className="border-b border-[#e4ddd3] bg-[#faf8f5]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#e4ddd3] bg-white px-3 py-1.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex items-center gap-2 text-xs text-[#6b6058] truncate"
            >
              <button type="button" onClick={onBack} className="hover:text-[#1f1a17]">
                Collection
              </button>
              <span aria-hidden="true">/</span>
              {product.category && (
                <>
                  <span className="truncate">{product.category}</span>
                  <span aria-hidden="true">/</span>
                </>
              )}
              <span className="font-medium text-[#1f1a17] truncate">{product.name}</span>
            </nav>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#e4ddd3] bg-white px-3 py-1.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6] transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#2e6b3e]" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Main full-page showcase */}
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          {/* LEFT: Spacious Gallery & Interactive 3D Stage */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#f2ede6] p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('photos')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'photos'
                      ? 'bg-[#faf8f5] text-[#1f1a17] shadow-sm'
                      : 'text-[#6b6058] hover:text-[#1f1a17]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Photos ({imgs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === '3d'
                      ? 'bg-[#faf8f5] text-[#1f1a17] shadow-sm'
                      : 'text-[#6b6058] hover:text-[#1f1a17]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  3D View
                </button>
              </div>

              {viewMode === 'photos' && imgs.length > 0 && (
                <span className="text-xs text-[#6b6058] tabular-nums">
                  Tap photo to zoom · {slideIdx + 1} / {imgs.length}
                </span>
              )}
            </div>

            {viewMode === '3d' ? (
              <div className="aspect-[4/3] lg:aspect-[5/4] w-full overflow-hidden rounded-2xl bg-[#14110f] border border-[#e4ddd3]">
                <Suspense
                  fallback={
                    <div className="flex h-full w-full items-center justify-center text-xs text-[#c9beb2]">
                      Loading 3D studio...
                    </div>
                  }
                >
                  <CandleScene3D activePreset={preset3D} compact showDock />
                </Suspense>
              </div>
            ) : imgs.length > 0 ? (
              <>
                <div className="relative overflow-hidden rounded-2xl bg-[#f2ede6] border border-[#e4ddd3]/70">
                  <div
                    ref={sliderRef}
                    onScroll={handleScroll}
                    className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
                  >
                    {imgs.map((src, i) => (
                      <button
                        key={`${src}-${i}`}
                        type="button"
                        onClick={() => setZoomSrc(src)}
                        className="relative aspect-[4/3] lg:aspect-[5/4] w-full shrink-0 snap-center cursor-zoom-in"
                        aria-label={`Zoom image ${i + 1}`}
                      >
                        <img
                          src={src}
                          alt={`${product.name} view ${i + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>

                  {imgs.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => jumpToSlide(slideIdx - 1)}
                        disabled={slideIdx === 0}
                        aria-label="Previous image"
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-[#faf8f5]/92 text-[#1f1a17] shadow-sm disabled:opacity-40 transition-opacity"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToSlide(slideIdx + 1)}
                        disabled={slideIdx === imgs.length - 1}
                        aria-label="Next image"
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-[#faf8f5]/92 text-[#1f1a17] shadow-sm disabled:opacity-40 transition-opacity"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}

                  <span className="pointer-events-none absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-lg bg-[#14110f]/75 px-3 py-1.5 text-xs font-medium text-[#faf8f5]">
                    <ZoomIn className="h-3.5 w-3.5" />
                    Zoom
                  </span>
                </div>

                {imgs.length > 1 && (
                  <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                    {imgs.map((src, i) => (
                      <button
                        key={`thumb-${i}`}
                        type="button"
                        onClick={() => jumpToSlide(i)}
                        className={`h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                          slideIdx === i
                            ? 'border-[#b6893a] shadow-sm'
                            : 'border-transparent opacity-65 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={src}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl bg-[#f2ede6] text-[#6b6058]">
                <Flame className="h-10 w-10 text-[#b6893a]" />
                <span className="text-sm">Switch to 3D View to inspect this vessel</span>
              </div>
            )}

            <p className="text-xs text-[#6b6058]">
              3D View showcases a matching artisanal vessel profile with interactive lighting.
            </p>
          </div>

          {/* RIGHT: Sticky Purchase Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-[#e4ddd3] bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-2 text-xs text-[#6b6058]">
                <span>{product.category || 'Handcrafted Candle'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">SKU {activeVariant.sku}</span>
              </div>

              <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold leading-[1.08] text-[#1f1a17]">
                {product.name}
              </h1>

              {ratingStats.count > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#6b6058] hover:text-[#1f1a17] transition-colors tabular-nums"
                >
                  <Star className="h-3.5 w-3.5 fill-[#d97706] text-[#d97706]" />
                  <span className="font-semibold text-[#1f1a17]">
                    {ratingStats.average.toFixed(1)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="underline decoration-[#d5cbc0] underline-offset-2">
                    {ratingStats.count} {ratingStats.count === 1 ? 'review' : 'reviews'}
                  </span>
                </button>
              )}

              {/* Price & Live Stock Row */}
              <div className="mt-5 flex flex-wrap items-baseline gap-3 border-b border-[#e4ddd3] pb-5 tabular-nums">
                <span className="text-3xl font-semibold text-[#1f1a17]">
                  ₹{activeVariant.price}
                </span>
                {activeVariant.mrp > activeVariant.price && (
                  <span className="text-base text-[#8d8278] line-through">
                    ₹{activeVariant.mrp}
                  </span>
                )}
                {off > 0 && (
                  <span className="text-xs font-semibold text-[#2e6b3e]">{off}% off</span>
                )}
                <span
                  className={`ml-auto text-xs font-medium ${
                    outOfStock
                      ? 'text-red-700'
                      : isLowStock
                        ? 'text-[#9c722c]'
                        : 'text-[#2e6b3e]'
                  }`}
                >
                  {outOfStock
                    ? 'Out of stock'
                    : stockNum !== null
                      ? isLowStock
                        ? `Only ${stockNum} left`
                        : `${stockNum} in stock`
                      : 'In stock'}
                </span>
              </div>

              {/* Variants */}
              {product.variants && product.variants.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold text-[#1f1a17]">Select Variant</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {product.variants.map((v) => {
                      const active = v.sku === activeVariant.sku;
                      const vStock = parseStock(v.stock);
                      const vOut = vStock !== null && vStock <= 0;
                      return (
                        <button
                          key={v.sku}
                          type="button"
                          onClick={() => {
                            setSelectedSku(v.sku);
                            setQty(1);
                          }}
                          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                            active
                              ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                              : vOut
                                ? 'border-[#e4ddd3] bg-[#faf8f5] text-[#8d8278] line-through hover:border-[#b6893a]'
                                : 'border-[#e4ddd3] bg-[#faf8f5] text-[#1f1a17] hover:border-[#b6893a]'
                          }`}
                        >
                          {v.label} · ₹{v.price}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity stepper + Save */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-lg border border-[#e4ddd3] bg-[#faf8f5]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={outOfStock}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-3 text-[#1f1a17] hover:bg-[#f2ede6] rounded-l-lg disabled:opacity-40 transition-colors"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm font-medium tabular-nums">{qty}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={outOfStock}
                    onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                    className="p-3 text-[#1f1a17] hover:bg-[#f2ede6] rounded-r-lg disabled:opacity-40 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                    isWishlisted
                      ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                      : 'border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
                  {isWishlisted ? 'Saved' : 'Save'}
                </button>
              </div>

              {/* Primary CTAs (Desktop / Tablet) */}
              <div className="mt-5 hidden sm:grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddToCart(product.id, activeVariant.sku, qty)}
                  className="rounded-lg border border-[#1f1a17] px-4 py-3.5 text-sm font-semibold text-[#1f1a17] hover:bg-[#f2ede6] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {outOfStock ? 'Sold Out' : 'Add to Bag'}
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onBuyNow(product.id, activeVariant.sku, qty)}
                  className="rounded-lg bg-[#1f1a17] px-4 py-3.5 text-sm font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {outOfStock ? 'Unavailable' : 'Buy Now'}
                </button>
              </div>

              {/* Delivery & Trust highlights */}
              <div className="mt-6 space-y-2.5 border-t border-[#e4ddd3] pt-5 text-xs text-[#4f4640]">
                <div className="flex items-center gap-2.5">
                  <Truck className="h-4 w-4 text-[#2e6b3e] shrink-0" />
                  <span className="font-semibold text-[#1f1a17]">
                    Free delivery on all orders · Pan-India shipping
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#9c722c] shrink-0" />
                  <span>Prepaid &amp; 50% Partial COD checkout available via Razorpay</span>
                </div>
              </div>

              {/* Pincode-wise Delivery Date Estimator (Origin: 811101 via Delhivery One) */}
              <DeliveryEstimator />

              {/* Highlighted Trusted Marketplace Buy Box */}
              {(hasAmazon || otherMarketplaces.length > 0) && (
                <div className="mt-6 pt-5 border-t border-[#e4ddd3]">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="h-px flex-1 bg-[#e4ddd3]" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b6058]">
                      Prefer a trusted marketplace?
                    </span>
                    <span className="h-px flex-1 bg-[#e4ddd3]" />
                  </div>

                  {hasAmazon && (
                    <a
                      href={amazonLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-[#e08b00] bg-[#ff9900] px-4 py-3.5 text-[#14110f] shadow-sm transition-all hover:bg-[#f29100] hover:shadow-md"
                    >
                      <div className="min-w-0 text-left">
                        <span className="block text-sm font-bold leading-tight">
                          Buy on Amazon
                        </span>
                        <span className="mt-0.5 block text-[11px] font-medium text-[#2c2112]">
                          Verified marketplace checkout &amp; buyer protection
                        </span>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </a>
                  )}

                  {otherMarketplaces.length > 0 && (
                    <div
                      className={`grid gap-2 ${
                        otherMarketplaces.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                      } ${hasAmazon ? 'mt-2.5' : ''}`}
                    >
                      {otherMarketplaces.map((m) => (
                        <a
                          key={m.label}
                          href={m.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1f1a17]/20 bg-[#faf8f5] px-3.5 py-2.5 text-xs font-semibold text-[#1f1a17] hover:border-[#b6893a] hover:bg-[#f2ede6] transition-colors"
                        >
                          <span>Buy on {m.label}</span>
                          <ExternalLink className="h-3.5 w-3.5 text-[#6b6058]" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Below-the-fold: Description, Specifications & Care */}
        <section className="mt-16 grid grid-cols-1 gap-10 border-t border-[#e4ddd3] pt-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">
              About This Candle
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#4f4640] whitespace-pre-line">
              {description ||
                'Hand-poured in small batches using clean-burning wax and warm botanical notes for a calm, steady glow.'}
            </p>
            <div className="rounded-xl border border-[#e4ddd3] bg-[#f2ede6]/60 p-4 text-xs leading-relaxed text-[#4f4640]">
              <span className="font-semibold text-[#1f1a17]">Candle Care Note: </span>
              Trim the wick to 5 mm before each burn. Let the first burn melt evenly across the
              surface to prevent tunneling and extend burn life.
            </div>
          </div>

          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">
              Specifications
            </h2>
            {specs.length > 0 ? (
              <dl className="mt-4 divide-y divide-[#e4ddd3] border-y border-[#e4ddd3] text-sm">
                {specs.map((s) => (
                  <div key={s.label} className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#6b6058]">{s.label}</dt>
                    <dd className="text-right font-medium text-[#1f1a17]">{s.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-4 text-sm text-[#6b6058]">
                Handcrafted artisanal candle poured in India.
              </p>
            )}
          </div>
        </section>

        {/* Verified Customer Reviews */}
        <ProductReviewsSection reviews={reviews} stats={ratingStats} />

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-20 border-t border-[#e4ddd3] pt-12">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">
                You May Also Like
              </h2>
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-semibold text-[#9c722c] hover:text-[#1f1a17] transition-colors"
              >
                View all candles
              </button>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProducts.map((rp) => (
                <ProductCard
                  key={rp.id}
                  product={rp}
                  ratingStats={reviewStatsByProduct[rp.id]}
                  isWishlisted={wishlist.includes(rp.id)}
                  onOpen={onOpenProduct}
                  onQuickAdd={(id, sku) => onAddToCart(id, sku, 1)}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Buy Bar */}
      <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-[#e4ddd3] bg-[#faf8f5]/95 px-4 py-3 shadow-lg">
        <button
          type="button"
          disabled={outOfStock}
          onClick={() => onAddToCart(product.id, activeVariant.sku, qty)}
          className="flex-1 rounded-lg border border-[#1f1a17] px-3 py-3 text-xs font-semibold text-[#1f1a17] disabled:opacity-50"
        >
          {outOfStock ? 'Sold Out' : 'Add to Bag'}
        </button>
        <button
          type="button"
          disabled={outOfStock}
          onClick={() => onBuyNow(product.id, activeVariant.sku, qty)}
          className="flex-1 rounded-lg bg-[#1f1a17] px-3 py-3 text-xs font-semibold text-[#faf8f5] disabled:opacity-50 tabular-nums"
        >
          {outOfStock ? 'Unavailable' : `Buy Now · ₹${activeVariant.price * qty}`}
        </button>
      </div>

      {/* Fullscreen Image Zoom Lightbox */}
      {zoomSrc && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/92 p-4 cursor-zoom-out"
          onClick={() => setZoomSrc(null)}
        >
          <button
            type="button"
            onClick={() => setZoomSrc(null)}
            aria-label="Close zoom"
            className="fixed right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomSrc}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-h-[92vh] max-w-[95vw] rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}
