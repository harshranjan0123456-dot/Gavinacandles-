import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, Truck, X } from 'lucide-react';
import type { CartItem, Coupon, Product, ProductVariant } from '../types/store';
import { FREE_DELIVERY_THRESHOLD } from '../types/store';

interface ResolvedCartLine {
  item: CartItem;
  product: Product;
  variant: ProductVariant;
}

interface CartDrawerProps {
  open: boolean;
  lines: ResolvedCartLine[];
  coupons: Coupon[];
  appliedCoupon: string;
  onClose: () => void;
  onUpdateQty: (prodId: string, sku: string, delta: number) => void;
  onRemove: (prodId: string, sku: string) => void;
  onApplyCoupon: (code: string) => void;
  onCheckout: () => void;
}

export default function CartDrawer({
  open,
  lines,
  coupons,
  appliedCoupon,
  onClose,
  onUpdateQty,
  onRemove,
  onApplyCoupon,
  onCheckout,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState(appliedCoupon);

  useEffect(() => {
    setCouponInput(appliedCoupon);
  }, [appliedCoupon]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const subtotal = lines.reduce((sum, l) => sum + l.variant.price * l.item.qty, 0);
  const activeCoupons = coupons.filter((c) => c.active !== false);
  const matched = activeCoupons.find(
    (c) => c.code.toUpperCase() === appliedCoupon.trim().toUpperCase(),
  );
  const discount = matched ? Math.round((subtotal * Number(matched.discountPct)) / 100) : 0;
  const total = Math.max(0, subtotal - discount);
  const remaining = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100));

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-[#14110f]/55 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#faf8f5] shadow-2xl animate-slide-right">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e4ddd3] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#1f1a17]" />
            <h2 className="font-display text-2xl font-semibold text-[#1f1a17]">
              Your Bag
            </h2>
            <span className="text-xs text-[#6b6058] tabular-nums">
              ({lines.reduce((s, l) => s + l.item.qty, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Free shipping progress */}
        {lines.length > 0 && (
          <div className="border-b border-[#e4ddd3] bg-[#f2ede6]/60 px-5 py-3">
            <div className="flex items-center gap-2 text-xs text-[#1f1a17]">
              <Truck className="h-3.5 w-3.5 text-[#9c722c] shrink-0" />
              {remaining > 0 ? (
                <span className="tabular-nums">
                  Add <strong className="font-semibold">₹{remaining}</strong> more for free shipping across India.
                </span>
              ) : (
                <span className="font-medium text-[#2e6b3e]">
                  Complimentary shipping unlocked on your order.
                </span>
              )}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e4ddd3]">
              <div
                className="h-full bg-[#b6893a] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Line items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-6">
              <ShoppingBag className="h-10 w-10 text-[#b8ada1]" />
              <p className="mt-4 font-display text-2xl text-[#1f1a17]">Your bag is empty</p>
              <p className="mt-1 text-sm text-[#6b6058]">
                Explore handcrafted soy, gel, and terracotta candles to add your favorites.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 rounded-lg bg-[#1f1a17] px-5 py-2.5 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27]"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#e4ddd3]">
              {lines.map(({ item, product, variant }) => (
                <li key={`${item.prodId}-${item.sku}`} className="flex gap-4 py-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#f2ede6]">
                    {product.images?.[0] && (
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1f1a17]">
                          {product.name}
                        </p>
                        <p className="text-xs text-[#6b6058] mt-0.5 truncate">
                          {variant.label}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.prodId, item.sku)}
                        aria-label={`Remove ${product.name}`}
                        className="text-[#8d8278] hover:text-red-700 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-auto pt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-md border border-[#e4ddd3] bg-[#faf8f5]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.prodId, item.sku, -1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-[#1f1a17] hover:bg-[#f2ede6]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-medium tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.prodId, item.sku, 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-[#1f1a17] hover:bg-[#f2ede6]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#1f1a17] tabular-nums">
                        ₹{variant.price * item.qty}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer totals & coupon */}
        {lines.length > 0 && (
          <div className="border-t border-[#e4ddd3] bg-[#faf8f5] px-5 py-4 space-y-3">
            {activeCoupons.length > 0 && (
              <div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code"
                    className="flex-1 rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onApplyCoupon(couponInput)}
                    className="rounded-lg border border-[#1f1a17] px-3.5 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
                  >
                    Apply
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeCoupons.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setCouponInput(c.code);
                        onApplyCoupon(c.code);
                      }}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        matched?.code === c.code
                          ? 'border-[#b6893a] bg-[#b6893a]/15 text-[#1f1a17]'
                          : 'border-[#e4ddd3] bg-white text-[#6b6058] hover:border-[#b6893a]'
                      }`}
                    >
                      <Tag className="h-3 w-3" />
                      {c.code} ({c.discountPct}% off)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-[#6b6058]">
                <span>Subtotal</span>
                <span>₹{subtotal}</span>
              </div>
              {discount > 0 && matched && (
                <div className="flex justify-between text-[#2e6b3e]">
                  <span>Discount ({matched.code})</span>
                  <span>−₹{discount}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold text-[#1f1a17] pt-1 border-t border-[#e4ddd3]">
                <span>Total</span>
                <span>₹{total}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full rounded-lg bg-[#1f1a17] py-3.5 text-sm font-semibold text-[#faf8f5] hover:bg-[#352d27] transition-colors"
            >
              Proceed to Checkout · ₹{total}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
