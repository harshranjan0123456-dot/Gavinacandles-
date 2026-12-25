import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Heart,
  Image as ImageIcon,
  Minus,
  Plus,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Product } from '../types/store';
import { inferPresetFromProduct } from '../data/showcase';

const CandleScene3D = lazy(() => import('./CandleScene3D'));

interface ProductModalProps {
  product: Product | null;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToCart: (prodId: string, sku: string, qty: number) => void;
  onBuyNow: (prodId: string, sku: string, qty: number) => void;
  onToggleWishlist: (prodId: string) => void;
}

export default function ProductModal({
  product,
  isWishlisted,
  onClose,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
}: ProductModalProps) {
  const [selectedSku, setSelectedSku] = useState('');
  const [qty, setQty] = useState(1);
  const [slideIdx, setSlideIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'photos' | '3d'>('photos');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (product) {
      setSelectedSku(product.variants?.[0]?.sku || product.sku);
      setQty(1);
      setSlideIdx(0);
      setViewMode('photos');
      setZoomSrc(null);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomSrc) setZoomSrc(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, zoomSrc, onClose]);

  const activeVariant = useMemo(() => {
    if (!product) return null;
    return product.variants?.find((v) => v.sku === selectedSku) ?? product.variants?.[0] ?? null;
  }, [product, selectedSku]);

  if (!product || !activeVariant) return null;

  const imgs = product.images?.length ? product.images : [];
  const off =
    activeVariant.mrp > activeVariant.price
      ? Math.round(((activeVariant.mrp - activeVariant.price) / activeVariant.mrp) * 100)
      : 0;
  const maxStock = typeof activeVariant.stock === 'number' && activeVariant.stock > 0 ? activeVariant.stock : 99;
  const outOfStock = typeof activeVariant.stock === 'number' && activeVariant.stock <= 0;

  const marketplaceLinks = [
    { label: 'Amazon', url: activeVariant.amazonUrl || product.amazonUrl },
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

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#14110f]/65 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-full w-full flex-col bg-[#faf8f5] sm:h-auto sm:max-h-[92vh] sm:max-w-5xl sm:rounded-2xl overflow-hidden shadow-2xl">
        {/* Top bar inside modal */}
        <div className="flex items-center justify-between border-b border-[#e4ddd3] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-[#f2ede6] p-1">
            <button
              type="button"
              onClick={() => setViewMode('photos')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-[#faf8f5] text-[#1f1a17] shadow-sm'
                  : 'text-[#6b6058] hover:text-[#1f1a17]'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D View
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-6 pb-28 sm:px-8 sm:pb-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 items-start">
            {/* Left column: Swipeable Gallery OR Interactive 3D Vessel Preview */}
            <div>
              {viewMode === '3d' ? (
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#14110f] border border-[#e4ddd3]">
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
                <div>
                  <div className="relative overflow-hidden rounded-xl bg-[#f2ede6]">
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
                          className="relative aspect-[4/3] w-full shrink-0 snap-center cursor-zoom-in"
                          aria-label="Zoom image"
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
                          className="absolute left-3 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]/90 text-[#1f1a17] disabled:opacity-40"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToSlide(slideIdx + 1)}
                          disabled={slideIdx === imgs.length - 1}
                          aria-label="Next image"
                          className="absolute right-3 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]/90 text-[#1f1a17] disabled:opacity-40"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#14110f]/75 px-2.5 py-1 text-[11px] font-medium text-[#faf8f5] tabular-nums">
                      <ZoomIn className="h-3 w-3" />
                      {slideIdx + 1} / {imgs.length}
                    </span>
                  </div>

                  {imgs.length > 1 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {imgs.map((src, i) => (
                        <button
                          key={`thumb-${i}`}
                          type="button"
                          onClick={() => jumpToSlide(i)}
                          className={`h-14 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                            slideIdx === i ? 'border-[#b6893a]' : 'border-transparent opacity-70 hover:opacity-100'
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
                </div>
              ) : (
                <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#f2ede6] text-[#6b6058]">
                  <Flame className="h-8 w-8 text-[#b6893a]" />
                  <span className="text-xs">Switch to 3D View to inspect this vessel</span>
                </div>
              )}
              <p className="mt-3 text-xs text-[#6b6058]">
                3D View showcases a matching artisanal vessel profile with interactive lighting.
              </p>
            </div>

            {/* Right column: Contiguous Purchase Module */}
            <div className="flex flex-col">
              <div className="flex items-center gap-2 text-xs text-[#6b6058]">
                <span>{product.category || 'Handcrafted Candle'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">SKU {activeVariant.sku}</span>
              </div>

              <h2
                id="pdp-title"
                className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#1f1a17]"
              >
                {product.name}
              </h2>

              <div className="mt-4 flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-semibold text-[#1f1a17]">
                  ₹{activeVariant.price}
                </span>
                {activeVariant.mrp > activeVariant.price && (
                  <span className="text-sm text-[#8d8278] line-through">
                    ₹{activeVariant.mrp}
                  </span>
                )}
                {off > 0 && (
                  <span className="text-xs font-semibold text-[#2e6b3e]">{off}% off</span>
                )}
                <span className="ml-auto text-xs text-[#6b6058]">
                  {outOfStock ? 'Out of stock' : `${activeVariant.stock > 0 ? activeVariant.stock : 'In'} stock`}
                </span>
              </div>

              {/* Variants */}
              {product.variants && product.variants.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-semibold text-[#1f1a17]">Select Variant</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.variants.map((v) => {
                      const active = v.sku === activeVariant.sku;
                      return (
                        <button
                          key={v.sku}
                          type="button"
                          onClick={() => {
                            setSelectedSku(v.sku);
                            setQty(1);
                          }}
                          className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                            active
                              ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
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

              {/* Quantity stepper + desktop actions */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-lg border border-[#e4ddd3] bg-[#faf8f5]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-[#1f1a17] hover:bg-[#f2ede6] rounded-l-lg transition-colors"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-9 text-center text-sm font-medium tabular-nums">{qty}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                    className="p-2.5 text-[#1f1a17] hover:bg-[#f2ede6] rounded-r-lg transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    isWishlisted
                      ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                      : 'border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
                  {isWishlisted ? 'Saved' : 'Save'}
                </button>
              </div>

              <div className="mt-4 hidden sm:grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onAddToCart(product.id, activeVariant.sku, qty);
                    onClose();
                  }}
                  className="rounded-lg border border-[#1f1a17] px-4 py-3 text-sm font-medium text-[#1f1a17] hover:bg-[#f2ede6] disabled:opacity-50 transition-colors"
                >
                  Add to Bag
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onBuyNow(product.id, activeVariant.sku, qty);
                    onClose();
                  }}
                  className="rounded-lg bg-[#1f1a17] px-4 py-3 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-50 transition-colors"
                >
                  Buy Now
                </button>
              </div>

              {/* All 4 marketplace links */}
              {marketplaceLinks.length > 0 && (
                <div className="mt-5 border-t border-[#e4ddd3] pt-4">
                  <p className="text-xs font-medium text-[#6b6058]">Also available on</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {marketplaceLinks.map((m) => (
                      <a
                        key={m.label}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4ddd3] px-3 py-1.5 text-xs font-medium text-[#1f1a17] hover:border-[#b6893a] hover:bg-[#f2ede6] transition-colors"
                      >
                        {m.label}
                        <ExternalLink className="h-3 w-3 text-[#6b6058]" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Specs & Description */}
              {(specs.length > 0 || description) && (
                <div className="mt-6 border-t border-[#e4ddd3] pt-5">
                  <h3 className="text-sm font-semibold text-[#1f1a17]">Details &amp; Specifications</h3>
                  {specs.length > 0 && (
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                      {specs.map((s) => (
                        <div key={s.label}>
                          <dt className="text-[#6b6058]">{s.label}</dt>
                          <dd className="font-medium text-[#1f1a17] mt-0.5">{s.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {description && (
                    <p className="mt-4 text-sm leading-relaxed text-[#4f4640] whitespace-pre-line">
                      {description}
                    </p>
                  )}
                </div>
              )}

              {/* Burn & Care Note */}
              <div className="mt-5 border-t border-[#e4ddd3] pt-4 text-xs leading-relaxed text-[#6b6058]">
                <span className="font-semibold text-[#1f1a17]">Care note: </span>
                Trim wick to 5 mm before each burn. Let the first burn melt evenly to the edge for a longer, cleaner glow.
              </div>
            </div>
          </div>
        </div>

        {/* Mobile sticky bottom buy bar */}
        <div className="sm:hidden fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t border-[#e4ddd3] bg-[#faf8f5] px-4 py-3 shadow-lg">
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => {
              onAddToCart(product.id, activeVariant.sku, qty);
              onClose();
            }}
            className="flex-1 rounded-lg border border-[#1f1a17] px-3 py-3 text-xs font-semibold text-[#1f1a17] disabled:opacity-50"
          >
            Add to Bag
          </button>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => {
              onBuyNow(product.id, activeVariant.sku, qty);
              onClose();
            }}
            className="flex-1 rounded-lg bg-[#1f1a17] px-3 py-3 text-xs font-semibold text-[#faf8f5] disabled:opacity-50"
          >
            Buy Now · ₹{activeVariant.price * qty}
          </button>
        </div>
      </div>

      {/* Fullscreen Image Zoom */}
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
