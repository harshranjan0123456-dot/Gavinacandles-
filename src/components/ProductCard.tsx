import { useState } from 'react';
import { Flame, Heart, Plus, Star } from 'lucide-react';
import type { Product, ReviewStats } from '../types/store';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  ratingStats?: ReviewStats;
  onOpen: (product: Product) => void;
  onQuickAdd: (productId: string, sku: string) => void;
  onToggleWishlist: (productId: string) => void;
}

export default function ProductCard({
  product,
  isWishlisted,
  ratingStats,
  onOpen,
  onQuickAdd,
  onToggleWishlist,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const v0 = product.variants?.[0] ?? {
    sku: product.parentSku || product.sku,
    label: 'Standard',
    price: 0,
    mrp: 0,
    stock: 10,
  };
  const off = v0.mrp > v0.price ? Math.round(((v0.mrp - v0.price) / v0.mrp) * 100) : 0;
  const primaryImg = product.images?.[0];
  const parsedStock =
    v0.stock === undefined || v0.stock === null || String(v0.stock).trim() === ''
      ? null
      : Number(v0.stock);
  const outOfStock = parsedStock !== null && Number.isFinite(parsedStock) && parsedStock <= 0;

  return (
    <article className="group flex flex-col">
      {/* Uniform square studio frame — full candle visible without cropping */}
      <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-[#e4ddd3]/70 bg-white">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="flex h-full w-full items-center justify-center bg-white text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b6893a]"
          aria-label={`View ${product.name}`}
        >
          {primaryImg && !imgError ? (
            <img
              src={primaryImg}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#ede5da] to-[#dfd4c5] px-4 text-center">
              <Flame className="h-7 w-7 text-[#9c722c]" />
              <span className="text-xs font-medium text-[#6b6058]">{product.name}</span>
            </div>
          )}
        </button>

        {/* Wishlist toggle */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? 'Remove from saved' : 'Save candle'}
          className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
            isWishlisted
              ? 'border-[#b6893a] bg-[#1f1a17] text-[#e5c27b]'
              : 'border-[#e4ddd3] bg-[#faf8f5]/95 text-[#6b6058] hover:text-[#1f1a17]'
          }`}
        >
          <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Quick add button */}
        <button
          type="button"
          disabled={outOfStock}
          onClick={() => onQuickAdd(product.id, v0.sku)}
          aria-label={`Quick add ${product.name}`}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1f1a17] px-3 py-2 text-xs font-medium text-[#faf8f5] transition-all duration-200 hover:bg-[#352d27] disabled:bg-[#8d8278] disabled:cursor-not-allowed sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{outOfStock ? 'Sold Out' : 'Quick Add'}</span>
        </button>
      </div>

      {/* Clean unboxed editorial metadata */}
      <div className="flex flex-1 flex-col pt-3.5">
        <div className="flex items-center gap-2 text-xs text-[#6b6058]">
          <span className="truncate">{product.category || 'Handcrafted Candle'}</span>
          {product.variants && product.variants.length > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums shrink-0">{product.variants.length} variants</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpen(product)}
          className="mt-1 text-left text-[16px] font-semibold leading-snug text-[#1f1a17] transition-colors hover:text-[#9c722c]"
        >
          {product.name}
        </button>

        {ratingStats && ratingStats.count > 0 && (
          <div className="mt-1 flex items-center gap-1 text-xs tabular-nums">
            <Star className="h-3.5 w-3.5 fill-[#d97706] text-[#d97706]" />
            <span className="font-semibold text-[#1f1a17]">
              {ratingStats.average.toFixed(1)}
            </span>
            <span className="text-[#8d8278]">({ratingStats.count})</span>
          </div>
        )}

        <div className="mt-auto pt-2 flex items-baseline gap-2.5 tabular-nums">
          <span className="text-[15px] font-semibold text-[#1f1a17]">₹{v0.price}</span>
          {v0.mrp > v0.price && (
            <span className="text-xs text-[#8d8278] line-through">₹{v0.mrp}</span>
          )}
          {off > 0 && (
            <span className="text-xs font-medium text-[#2e6b3e]">{off}% off</span>
          )}
        </div>
      </div>
    </article>
  );
}
