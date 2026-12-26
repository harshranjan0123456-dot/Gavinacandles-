import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { AppView, Coupon, StoreUser } from '../types/store';

interface HeaderProps {
  view: AppView;
  cartCount: number;
  wishlistCount: number;
  user: StoreUser | null;
  bannerCoupons: Coupon[];
  onNavigate: (view: AppView) => void;
  onScrollToCollection: () => void;
  onScrollToStudio: () => void;
  onOpenCart: () => void;
  onOpenAuth: () => void;
}

export default function Header({
  view,
  cartCount,
  wishlistCount,
  user,
  bannerCoupons,
  onNavigate,
  onScrollToCollection,
  onScrollToStudio,
  onOpenCart,
  onOpenAuth,
}: HeaderProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showBanner = bannerCoupons.length > 0 && !bannerDismissed;
  const marqueeContent = bannerCoupons.map((c) => `${c.offerName} — ${c.discountPct}% off with code ${c.code}`);

  const handleNav = (action: () => void) => {
    setMobileMenuOpen(false);
    action();
  };

  return (
    <div className="sticky top-0 z-50">
      {showBanner && (
        <div className="relative flex h-9 items-center overflow-hidden bg-[#14110f] text-[#f3e6cf] border-b border-white/10">
          <div className="gc-marquee-track text-xs tracking-wide">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-10 pr-10 shrink-0">
                {marqueeContent.map((text, idx) => (
                  <span key={`${dup}-${idx}`} className="whitespace-nowrap">
                    {text}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss offer banner"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#c9beb2] bg-[#14110f] hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="border-b border-[#e4ddd3] bg-[#faf8f5]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 lg:gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => handleNav(() => onNavigate('store'))}
            className="font-display text-xl lg:text-2xl font-semibold tracking-[0.06em] text-[#1f1a17] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Gavina Candles
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-7 text-sm font-medium text-[#6b6058] min-w-0"
          >
            <button
              type="button"
              onClick={onScrollToCollection}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1f1a17] ${
                view === 'store' ? 'text-[#1f1a17]' : ''
              }`}
            >
              Collection
            </button>
            <button
              type="button"
              onClick={onScrollToStudio}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#1f1a17]"
            >
              3D Studio
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1f1a17] ${
                view === 'orders' ? 'text-[#1f1a17]' : ''
              }`}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#1f1a17] max-w-[96px] lg:max-w-[140px] truncate"
            >
              {user ? user.name.split(' ')[0] : 'Account'}
            </button>
            {wishlistCount > 0 && (
              <button
                type="button"
                onClick={onScrollToCollection}
                className="whitespace-nowrap shrink-0 text-[#6b6058] transition-colors hover:text-[#1f1a17] tabular-nums"
              >
                Saved ({wishlistCount})
              </button>
            )}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1f1a17] px-4 py-2 text-xs font-medium text-[#faf8f5] hover:bg-[#352d27] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Bag ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-[#e4ddd3] p-2 text-[#1f1a17] hover:bg-[#f2ede6] transition-colors"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation sheet */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#e4ddd3] bg-[#faf8f5] px-4 py-3 animate-fade-in">
            <div className="flex flex-col gap-1 text-sm font-medium text-[#1f1a17]">
              <button
                type="button"
                onClick={() => handleNav(onScrollToCollection)}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-[#f2ede6] transition-colors"
              >
                Collection
              </button>
              <button
                type="button"
                onClick={() => handleNav(onScrollToStudio)}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-[#f2ede6] transition-colors"
              >
                3D Studio
              </button>
              <button
                type="button"
                onClick={() => handleNav(() => onNavigate('orders'))}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-[#f2ede6] transition-colors"
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => handleNav(onOpenAuth)}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-[#f2ede6] transition-colors"
              >
                {user ? `Account (${user.name.split(' ')[0]})` : 'Sign In / Register'}
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
