import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { ArrowDownRight, Box, Heart, Image as ImageIcon, Lock, Search, X } from 'lucide-react';
import { auth, db } from './lib/firebase';
import { computeReviewStats } from './lib/reviewMedia';
import {
  CANDLE_3D_PRESETS,
  CRAFTSMANSHIP_PILLARS,
  MARKETPLACES,
  SHOWCASE_PRODUCTS,
} from './data/showcase';
import type {
  AppView,
  CandleVesselId,
  CartItem,
  Coupon,
  HeroConfig,
  OrderRecord,
  Product,
  ProductReview,
  ReviewStats,
  StoreUser,
} from './types/store';
import { DEFAULT_HERO_CONFIG } from './types/store';
import Header from './components/Header';
import ProductCard from './components/ProductCard';
import ProductDetailView from './components/ProductDetailView';
import CartDrawer from './components/CartDrawer';
import CheckoutView from './components/CheckoutView';
import OrdersView from './components/OrdersView';
import AuthModal from './components/AuthModal';
import Footer from './components/Footer';
import ToastContainer, { type ToastItem } from './components/Toast';

// Lazy-load heavy 3D studio and seller dashboard so initial storefront paints instantaneously
const CandleScene3D = lazy(() => import('./components/CandleScene3D'));
const Custom3DCandle = lazy(() => import('./components/Custom3DCandle'));
const SpinViewer360 = lazy(() => import('./components/SpinViewer360'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));

const ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAIL || 'harshranjan0123456@gmail.com')
  .split(',')
  .map((e: string) => e.trim().toLowerCase())
  .filter(Boolean);

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

const CART_STORAGE_KEY = 'gc_v4_cart';
const LEGACY_CART_STORAGE_KEY = 'gc_v3_cart';
const WISHLIST_STORAGE_KEY = 'gc_wishlist';
const PRODUCTS_CACHE_KEY = 'gc_products_cache';
const COUPONS_CACHE_KEY = 'gc_coupons_cache';
const HERO_CACHE_KEY = 'gc_hero_cache';
const LOCAL_ORDERS_KEY = 'gc_local_order_ids';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'discount';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('store');
  const [heroConfig, setHeroConfig] = useState<HeroConfig>(() => ({
    ...DEFAULT_HERO_CONFIG,
    ...readStorage<Partial<HeroConfig>>(HERO_CACHE_KEY, {}),
  }));
  const [activePreset, setActivePreset] = useState<CandleVesselId>(() => {
    const cached = readStorage<Partial<HeroConfig>>(HERO_CACHE_KEY, {});
    return cached.defaultVessel || DEFAULT_HERO_CONFIG.defaultVessel;
  });
  const [presetTouched, setPresetTouched] = useState(false);
  const [heroModeOverride, setHeroModeOverride] = useState<'3d' | 'image' | null>(null);

  const [liveProducts, setLiveProducts] = useState<Product[]>(() =>
    readStorage<Product[]>(PRODUCTS_CACHE_KEY, []),
  );
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    readStorage<Coupon[]>(COUPONS_CACHE_KEY, []),
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [user, setUser] = useState<StoreUser | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      // Remove stale cart saved by the previous version of the site
      if (localStorage.getItem(LEGACY_CART_STORAGE_KEY) !== null) {
        localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    const saved = readStorage<unknown>(CART_STORAGE_KEY, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof (item as CartItem).prodId === 'string' &&
        typeof (item as CartItem).sku === 'string' &&
        typeof (item as CartItem).qty === 'number' &&
        (item as CartItem).qty > 0,
    );
  });
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readStorage<string[]>(WISHLIST_STORAGE_KEY, []),
  );
  const [localOrderIds, setLocalOrderIds] = useState<string[]>(() =>
    readStorage<string[]>(LOCAL_ORDERS_KEY, []),
  );
  const [appliedCoupon, setAppliedCoupon] = useState('');

  // Storefront filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  // Full-page product detail & Drawers
  const [activeProductId, setActiveProductId] = useState<string | null>(() => {
    const pid = new URLSearchParams(window.location.search).get('product');
    return pid || null;
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState('');

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeqRef = useRef(0);

  const studioRef = useRef<HTMLElement | null>(null);
  const collectionRef = useRef<HTMLElement | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Real-time Firestore listeners (cached first for instant 0ms paint)
  useEffect(() => {
    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<Product, 'id'>),
          id: d.id,
        }));
        setLiveProducts(list);
        setProductsLoaded(true);
        try {
          localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(list.slice(0, 24)));
        } catch {
          // Ignore quota errors on large base64 images
        }
      },
      () => {
        setProductsLoaded(true);
      },
    );

    const unsubCoupons = onSnapshot(
      doc(db, 'settings', 'coupons'),
      (snap) => {
        const list =
          snap.exists() && Array.isArray(snap.data().list)
            ? (snap.data().list as Coupon[])
            : [];
        setCoupons(list);
        try {
          localStorage.setItem(COUPONS_CACHE_KEY, JSON.stringify(list));
        } catch {
          // Ignore storage errors
        }
      },
      () => {},
    );

    const unsubHero = onSnapshot(
      doc(db, 'settings', 'hero'),
      (snap) => {
        if (snap.exists()) {
          const merged: HeroConfig = {
            ...DEFAULT_HERO_CONFIG,
            ...(snap.data() as Partial<HeroConfig>),
          };
          setHeroConfig(merged);
          setActivePreset(merged.defaultVessel || 'terracotta');
          setPresetTouched(false);
          setHeroModeOverride(null);
          try {
            localStorage.setItem(HERO_CACHE_KEY, JSON.stringify(merged));
          } catch {
            // Ignore storage quota errors
          }
        }
      },
      () => {},
    );

    const unsubReviews = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        setReviews(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<ProductReview, 'id'>),
            id: d.id,
          })),
        );
      },
      () => {},
    );

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setUser(
        fbUser
          ? {
              uid: fbUser.uid,
              email: fbUser.email || '',
              name: fbUser.displayName || (fbUser.email || '').split('@')[0] || 'Customer',
            }
          : null,
      );
      if (!fbUser || !isAdminEmail(fbUser.email)) {
        setView((prev) => (prev === 'admin' ? 'store' : prev));
        setOrders([]);
      }
    });

    const params = new URLSearchParams(window.location.search);
    const initialPid = params.get('product');
    try {
      if (initialPid) {
        // Ensure a base storefront entry exists so Back from a direct product link returns home
        const baseUrl = new URL(window.location.href);
        baseUrl.searchParams.delete('product');
        const productUrl = new URL(window.location.href);
        productUrl.searchParams.set('product', initialPid);
        window.history.replaceState(
          { gavinaView: 'store', productId: null },
          '',
          `${baseUrl.pathname}${baseUrl.search}${baseUrl.hash}`,
        );
        window.history.pushState(
          { gavinaView: 'product', productId: initialPid },
          '',
          `${productUrl.pathname}${productUrl.search}${productUrl.hash}`,
        );
        setActiveProductId(initialPid);
        setView('product');
      } else {
        window.history.replaceState(
          { gavinaView: 'store', productId: null },
          '',
          `${window.location.pathname}${window.location.search}${window.location.hash}`,
        );
      }
    } catch {
      if (initialPid) {
        setActiveProductId(initialPid);
        setView('product');
      }
    }

    const onPopState = (event: PopStateEvent) => {
      const state = event.state as { gavinaView?: AppView; productId?: string | null } | null;
      const pidFromUrl = new URLSearchParams(window.location.search).get('product');

      if (state?.gavinaView) {
        if (state.gavinaView === 'product') {
          const resolvedId = state.productId || pidFromUrl;
          if (resolvedId) {
            setActiveProductId(resolvedId);
            setView('product');
            return;
          }
        }
        setActiveProductId(null);
        setView(state.gavinaView === 'admin' ? 'store' : state.gavinaView);
        return;
      }

      if (pidFromUrl) {
        setActiveProductId(pidFromUrl);
        setView('product');
      } else {
        setActiveProductId(null);
        setView('store');
      }
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      unsubProducts();
      unsubCoupons();
      unsubHero();
      unsubReviews();
      unsubAuth();
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const adminUnlocked = Boolean(user && isAdminEmail(user.email));

  // Only subscribe to the full orders collection when verified admin is signed in
  useEffect(() => {
    if (!adminUnlocked) {
      setOrders([]);
      return;
    }
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<OrderRecord, 'id'>),
            id: d.id,
          })),
        );
      },
      (err) => {
        notify(
          err?.code === 'permission-denied'
            ? 'Orders access denied. Check Firestore Rules for your admin email.'
            : 'Could not sync orders right now.',
          'error',
        );
      },
    );
    return () => unsubOrders();
  }, [adminUnlocked]);

  // Persist cart & sync to Firestore when signed in
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
    if (user) {
      setDoc(
        doc(db, 'carts', user.uid),
        { customer: user.email, items: cart, updatedAt: Date.now() },
        { merge: true },
      ).catch(() => {});
    }
  }, [cart, user]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // Ignore storage errors
    }
  }, [wishlist]);

  // Display live Firestore products when available; otherwise show curated showcase candles
  const catalog = liveProducts.length > 0 ? liveProducts : SHOWCASE_PRODUCTS;

  const activeProduct = useMemo(
    () => (activeProductId ? catalog.find((p) => p.id === activeProductId) ?? null : null),
    [catalog, activeProductId],
  );

  const reviewsByProduct = useMemo(() => {
    const map: Record<string, ProductReview[]> = {};
    for (const r of reviews) {
      if (!r.productId) continue;
      if (!map[r.productId]) map[r.productId] = [];
      map[r.productId].push(r);
    }
    return map;
  }, [reviews]);

  const reviewStatsByProduct = useMemo(() => {
    const stats: Record<string, ReviewStats> = {};
    for (const [pid, list] of Object.entries(reviewsByProduct)) {
      stats[pid] = computeReviewStats(list);
    }
    return stats;
  }, [reviewsByProduct]);

  const emptyReviewStats: ReviewStats = useMemo(() => computeReviewStats([]), []);

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    const sameCat = catalog.filter(
      (p) => p.id !== activeProduct.id && p.category && p.category === activeProduct.category,
    );
    const others = catalog.filter(
      (p) => p.id !== activeProduct.id && (!p.category || p.category !== activeProduct.category),
    );
    return [...sameCat, ...others].slice(0, 3);
  }, [catalog, activeProduct]);

  const bannerCoupons = useMemo(
    () => coupons.filter((c) => c.showBanner && c.active !== false),
    [coupons],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    catalog.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [catalog]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = catalog.filter((p) => {
      if (showSavedOnly && !wishlist.includes(p.id)) return false;
      if (selectedCategory !== 'All' && (p.category || '') !== selectedCategory) return false;
      if (q) {
        const hay = `${p.name} ${p.category || ''} ${p.material || ''} ${p.color || ''} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => (a.variants?.[0]?.price || 0) - (b.variants?.[0]?.price || 0));
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => (b.variants?.[0]?.price || 0) - (a.variants?.[0]?.price || 0));
    } else if (sortBy === 'discount') {
      const pct = (p: Product) => {
        const v = p.variants?.[0];
        return v && v.mrp > v.price ? (v.mrp - v.price) / v.mrp : 0;
      };
      sorted.sort((a, b) => pct(b) - pct(a));
    }
    return sorted;
  }, [catalog, searchQuery, selectedCategory, sortBy, showSavedOnly, wishlist]);

  const resolvedCartLines = useMemo(() => {
    return cart
      .map((item) => {
        const product = catalog.find((p) => p.id === item.prodId);
        if (!product) return null;
        const variant =
          product.variants?.find((v) => v.sku === item.sku) || product.variants?.[0];
        if (!variant) return null;
        return { item, product, variant };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, catalog]);

  const cartCount = resolvedCartLines.reduce((sum, l) => sum + l.item.qty, 0);

  const addToCart = (prodId: string, sku: string, qty = 1, openDrawer = true) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.prodId === prodId && i.sku === sku);
      if (existing) {
        return prev.map((i) =>
          i.prodId === prodId && i.sku === sku ? { ...i, qty: i.qty + qty } : i,
        );
      }
      return [...prev, { prodId, sku, qty }];
    });
    if (openDrawer) setCartOpen(true);
    notify('Added to bag.', 'success');
  };

  const buyNow = (prodId: string, sku: string, qty = 1) => {
    addToCart(prodId, sku, qty, false);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const updateCartQty = (prodId: string, sku: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.prodId === prodId && i.sku === sku ? { ...i, qty: i.qty + delta } : i,
        )
        .filter((i) => i.qty > 0),
    );
  };

  const removeFromCart = (prodId: string, sku: string) => {
    setCart((prev) => prev.filter((i) => !(i.prodId === prodId && i.sku === sku)));
    notify('Removed from bag.', 'info');
  };

  const toggleWishlist = (prodId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(prodId);
      notify(exists ? 'Removed from saved.' : 'Saved to your wishlist.', 'info');
      return exists ? prev.filter((id) => id !== prodId) : [...prev, prodId];
    });
  };

  const handleApplyCoupon = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon('');
      return;
    }
    const found = coupons.find((c) => c.active !== false && c.code.toUpperCase() === clean);
    if (!found) {
      notify(`Coupon "${clean}" is not active.`, 'error');
      return;
    }
    setAppliedCoupon(found.code);
    notify(`Applied ${found.code} (${found.discountPct}% off).`, 'success');
  };

  const handleOrderComplete = (order: OrderRecord) => {
    setCart([]);
    setAppliedCoupon('');
    setLocalOrderIds((prev) => {
      const next = [order.orderId, ...prev.filter((id) => id !== order.orderId)].slice(0, 20);
      try {
        localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const pushViewHistory = (
    nextView: AppView,
    productId: string | null,
    mode: 'push' | 'replace' = 'push',
  ) => {
    try {
      const url = new URL(window.location.href);
      if (nextView === 'product' && productId) {
        url.searchParams.set('product', productId);
      } else {
        url.searchParams.delete('product');
      }
      const relative = `${url.pathname}${url.search}${url.hash}`;
      const state = { gavinaView: nextView, productId: nextView === 'product' ? productId : null };
      if (mode === 'replace') {
        window.history.replaceState(state, '', relative);
      } else {
        window.history.pushState(state, '', relative);
      }
    } catch {
      // Ignore history API errors in restricted iframes
    }
  };

  const openProduct = (product: Product) => {
    const mode = view === 'product' ? 'replace' : 'push';
    setActiveProductId(product.id);
    setView('product');
    pushViewHistory('product', product.id, mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (nextView: AppView) => {
    if (nextView === 'admin' && !adminUnlocked) {
      setAdminLoginOpen(true);
      return;
    }
    if (nextView === 'store' && view === 'product') {
      const st = window.history.state as { gavinaView?: AppView } | null;
      if (st?.gavinaView === 'product') {
        window.history.back();
        return;
      }
    }
    if (nextView !== 'product') {
      setActiveProductId(null);
    }
    if (nextView !== view) {
      pushViewHistory(nextView, null, nextView === 'store' ? 'replace' : 'push');
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToCollection = () => {
    if (view !== 'store') {
      setActiveProductId(null);
      pushViewHistory('store', null, 'replace');
      setView('store');
      window.setTimeout(() => {
        collectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      collectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToStudio = () => {
    if (view !== 'store') {
      setActiveProductId(null);
      pushViewHistory('store', null, 'replace');
      setView('store');
      window.setTimeout(() => {
        studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const verifyAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailClean = adminEmailInput.trim().toLowerCase();
    if (!emailClean || !adminPassInput) {
      setAdminAuthError('Enter your authorized admin email and password.');
      return;
    }
    if (!isAdminEmail(emailClean)) {
      setAdminAuthError('This email is not authorized for Seller Panel access.');
      return;
    }
    setAdminAuthLoading(true);
    setAdminAuthError('');
    try {
      await signInWithEmailAndPassword(auth, emailClean, adminPassInput);
      setAdminLoginOpen(false);
      setAdminPassInput('');
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Seller panel unlocked securely.', 'success');
    } catch {
      setAdminAuthError('Invalid email or password. Please verify your Firebase Auth credentials.');
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const openSellerAccess = () => {
    setAdminAuthError('');
    if (adminUnlocked) {
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setAdminLoginOpen(true);
  };

  const handleLockAdmin = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out errors
    }
    setView('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('Seller panel locked and signed out.', 'info');
  };

  const activePresetMeta =
    CANDLE_3D_PRESETS.find((p) => p.id === activePreset) ?? CANDLE_3D_PRESETS[0];

  const featuredHeroProduct = useMemo(
    () =>
      heroConfig.featuredProductId
        ? catalog.find((p) => p.id === heroConfig.featuredProductId) ?? null
        : null,
    [catalog, heroConfig.featuredProductId],
  );

  const effectiveHeroMode = heroModeOverride ?? heroConfig.displayMode;
  const heroLaunchImage =
    heroConfig.customImageUrl ||
    featuredHeroProduct?.images?.[0] ||
    activePresetMeta.fallbackImage;

  const displayFeaturedTitle =
    presetTouched && effectiveHeroMode === '3d'
      ? activePresetMeta.name
      : heroConfig.featuredTitle || featuredHeroProduct?.name || activePresetMeta.name;

  const displayFeaturedMeta =
    presetTouched && effectiveHeroMode === '3d'
      ? `${activePresetMeta.notes} · ${activePresetMeta.burnTime} · ${activePresetMeta.waxType}`
      : heroConfig.featuredMeta ||
        (featuredHeroProduct
          ? [
              featuredHeroProduct.category,
              featuredHeroProduct.material,
              featuredHeroProduct.variants?.[0]?.price
                ? `₹${featuredHeroProduct.variants[0].price}`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : `${activePresetMeta.notes} · ${activePresetMeta.burnTime} · ${activePresetMeta.waxType}`);

  const handleHeroPrimaryCta = () => {
    if (featuredHeroProduct) {
      openProduct(featuredHeroProduct);
    } else {
      scrollToCollection();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#faf8f5] text-[#1f1a17]">
      <Header
        view={view}
        cartCount={cartCount}
        wishlistCount={wishlist.length}
        user={user}
        bannerCoupons={bannerCoupons}
        onNavigate={navigate}
        onScrollToCollection={scrollToCollection}
        onScrollToStudio={scrollToStudio}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <main className="flex-1">
        {view === 'store' && (
          <>
            {/* SECTION 1: Seller-Customizable 3D / Launch Hero */}
            <section
              ref={studioRef}
              className="bg-[#14110f] text-[#faf8f5] border-b border-white/10"
            >
              <div className="mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-12 items-stretch min-h-[540px] lg:min-h-[600px]">
                {/* Editorial Left Copy */}
                <div className="lg:col-span-5 flex flex-col justify-center px-5 py-12 sm:px-8 lg:py-16 lg:pr-10">
                  <p className="text-xs font-medium tracking-[0.14em] text-[#d6b07c]">
                    {heroConfig.eyebrow || DEFAULT_HERO_CONFIG.eyebrow}
                  </p>
                  <h1 className="mt-4 font-display text-[clamp(2.5rem,4.4vw,3.9rem)] font-semibold leading-[1.06] text-[#faf8f5]">
                    {heroConfig.headline || DEFAULT_HERO_CONFIG.headline}
                  </h1>
                  <p className="mt-5 max-w-md text-sm sm:text-[15px] leading-relaxed text-[#cfc5b9]">
                    {heroConfig.subtitle || DEFAULT_HERO_CONFIG.subtitle}
                  </p>

                  {/* Live Featured Candle Details */}
                  <div className="mt-7 border-t border-white/12 pt-5">
                    <p className="text-sm font-semibold text-[#faf8f5]">
                      {displayFeaturedTitle}
                    </p>
                    <p className="mt-1 text-xs text-[#b8ada1] tabular-nums">
                      {displayFeaturedMeta}
                    </p>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleHeroPrimaryCta}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#b6893a] px-6 py-3 text-sm font-semibold text-[#14110f] hover:bg-[#c89a49] transition-colors whitespace-nowrap"
                    >
                      {heroConfig.primaryCtaText || DEFAULT_HERO_CONFIG.primaryCtaText}
                      <ArrowDownRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        featuredHeroProduct ? scrollToCollection() : navigate('orders')
                      }
                      className="rounded-lg border border-white/20 px-5 py-3 text-sm font-medium text-[#faf8f5] hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      {heroConfig.secondaryCtaText || DEFAULT_HERO_CONFIG.secondaryCtaText}
                    </button>
                  </div>
                </div>

                {/* Interactive 3D Viewport / Custom 3D / 360° Spin / Launch Photo Right */}
                <div className="lg:col-span-7 relative min-h-[380px] sm:min-h-[440px] lg:min-h-full bg-[#14110f]">
                  {heroConfig.allow3DToggle && (
                    <div className="absolute top-4 left-4 z-20 inline-flex items-center rounded-md border border-white/15 bg-[#14110f]/82 p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() =>
                          setHeroModeOverride(heroConfig.displayMode === 'image' ? '3d' : null)
                        }
                        className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
                          effectiveHeroMode !== 'image'
                            ? 'bg-[#b6893a] text-[#14110f]'
                            : 'text-[#ded4c8] hover:text-white'
                        }`}
                      >
                        <Box className="h-3 w-3" />
                        {heroConfig.displayMode === 'spin360'
                          ? '360° Spin'
                          : heroConfig.displayMode === 'custom3d'
                            ? 'Custom 3D'
                            : heroConfig.displayMode === 'glb'
                              ? '3D Model'
                              : '3D Studio'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroModeOverride('image')}
                        className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
                          effectiveHeroMode === 'image'
                            ? 'bg-[#b6893a] text-[#14110f]'
                            : 'text-[#ded4c8] hover:text-white'
                        }`}
                      >
                        <ImageIcon className="h-3 w-3" />
                        Photo
                      </button>
                    </div>
                  )}

                  {effectiveHeroMode === 'image' ? (
                    <button
                      type="button"
                      onClick={handleHeroPrimaryCta}
                      className="group relative block h-full w-full overflow-hidden bg-[#14110f] text-left"
                      aria-label={`View ${displayFeaturedTitle}`}
                    >
                      <img
                        src={heroLaunchImage}
                        alt={displayFeaturedTitle}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#14110f]/85 via-transparent to-transparent" />
                      <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-[#faf8f5]">
                            {displayFeaturedTitle}
                          </p>
                          <p className="text-xs text-[#d6cbbe] mt-0.5 tabular-nums">
                            {displayFeaturedMeta}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#faf8f5] px-3.5 py-2 text-xs font-semibold text-[#14110f]">
                          View
                        </span>
                      </div>
                    </button>
                  ) : effectiveHeroMode === 'spin360' &&
                    heroConfig.spinFrames &&
                    heroConfig.spinFrames.length > 0 ? (
                    <Suspense
                      fallback={
                        <div className="flex h-full w-full items-center justify-center bg-[#14110f] text-xs text-[#f3e6cf]">
                          Loading 360° view...
                        </div>
                      }
                    >
                      <SpinViewer360
                        frames={heroConfig.spinFrames}
                        alt={displayFeaturedTitle}
                      />
                    </Suspense>
                  ) : effectiveHeroMode === 'custom3d' || effectiveHeroMode === 'glb' ? (
                    <Suspense
                      fallback={
                        <div className="flex h-full w-full items-center justify-center bg-[#14110f] text-xs text-[#f3e6cf]">
                          Preparing custom 3D view...
                        </div>
                      }
                    >
                      <Custom3DCandle
                        photoUrl={
                          effectiveHeroMode === 'custom3d'
                            ? heroConfig.customPhotoUrl || heroLaunchImage
                            : undefined
                        }
                        shape={heroConfig.customShape || 'jar'}
                        waxColor={heroConfig.customWaxColor || '#f4ede0'}
                        rimFinish={heroConfig.customRimFinish || 'brass'}
                        glbUrl={effectiveHeroMode === 'glb' ? heroConfig.glbUrl : undefined}
                      />
                    </Suspense>
                  ) : (
                    <Suspense
                      fallback={
                        <div className="relative h-full w-full overflow-hidden bg-[#14110f]">
                          <img
                            src={activePresetMeta.fallbackImage}
                            alt={activePresetMeta.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-80"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-[#14110f]/35 text-xs tracking-wide text-[#f3e6cf]">
                            Preparing 3D studio...
                          </div>
                        </div>
                      }
                    >
                      <CandleScene3D
                        activePreset={activePreset}
                        onSelectPreset={(id) => {
                          setActivePreset(id);
                          setPresetTouched(true);
                        }}
                        showDock
                      />
                    </Suspense>
                  )}
                </div>
              </div>
            </section>

            {/* SECTION 2: Featured Collection with Search, Category Filter & Sort */}
            <section
              ref={collectionRef}
              id="collection"
              className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8"
            >
              <div className="flex flex-col gap-5 border-b border-[#e4ddd3] pb-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1f1a17]">
                    Our Candles
                  </h2>
                  <p className="mt-1.5 text-sm text-[#6b6058] tabular-nums">
                    {filteredProducts.length} handcrafted pieces
                    {!productsLoaded && liveProducts.length === 0 ? ' · Syncing catalog...' : ''}
                  </p>
                </div>

                {/* Search + Sort controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[200px] sm:flex-initial sm:w-60">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d8278]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search candles..."
                      className="w-full rounded-lg border border-[#e4ddd3] bg-white py-2 pl-9 pr-8 text-sm focus:border-[#b6893a] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8d8278] hover:text-[#1f1a17]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort candles"
                    className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm text-[#1f1a17] focus:border-[#b6893a] focus:outline-none"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="discount">Biggest Discount</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowSavedOnly((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      showSavedOnly
                        ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                        : 'border-[#e4ddd3] bg-white text-[#1f1a17] hover:bg-[#f2ede6]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${showSavedOnly ? 'fill-current' : ''}`} />
                    Saved
                  </button>
                </div>
              </div>

              {/* Category segmented filter bar */}
              {categories.length > 2 && (
                <div className="mt-5 flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        selectedCategory === cat
                          ? 'bg-[#1f1a17] text-[#faf8f5]'
                          : 'bg-[#f2ede6] text-[#6b6058] hover:text-[#1f1a17]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {/* Product Grid: 3-col desktop, 2-col tablet, 1-col mobile */}
              {filteredProducts.length === 0 ? (
                <div className="mt-10 rounded-xl border border-[#e4ddd3] bg-white p-12 text-center">
                  <p className="font-display text-2xl text-[#1f1a17]">No candles match your filter</p>
                  <p className="mt-1.5 text-sm text-[#6b6058]">
                    Try clearing your search or switching back to all categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setShowSavedOnly(false);
                    }}
                    className="mt-5 rounded-lg bg-[#1f1a17] px-5 py-2.5 text-sm font-medium text-[#faf8f5]"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      ratingStats={reviewStatsByProduct[p.id]}
                      isWishlisted={wishlist.includes(p.id)}
                      onOpen={openProduct}
                      onQuickAdd={(id, sku) => addToCart(id, sku, 1, true)}
                      onToggleWishlist={toggleWishlist}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* SECTION 3: Craftsmanship & Marketplace Trust */}
            <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
              <div className="border-t border-[#e4ddd3] pt-14">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1f1a17]">
                  Made to burn slowly, gifted with care.
                </h2>
                <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
                  {CRAFTSMANSHIP_PILLARS.map((pillar, idx) => (
                    <div key={pillar.title} className="space-y-2">
                      <p className="text-xs font-medium text-[#9c722c] tabular-nums">
                        0{idx + 1}.
                      </p>
                      <h3 className="text-base font-semibold text-[#1f1a17]">{pillar.title}</h3>
                      <p className="text-sm leading-relaxed text-[#6b6058]">{pillar.detail}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#e4ddd3] pt-6 text-xs text-[#6b6058]">
                  <span className="font-medium text-[#1f1a17]">Also available on marketplaces</span>
                  <div className="flex flex-wrap items-center gap-6 font-medium text-[#4f4640]">
                    {MARKETPLACES.map((mp) => (
                      <span key={mp}>{mp}</span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {view === 'product' && activeProduct && (
          <ProductDetailView
            product={activeProduct}
            relatedProducts={relatedProducts}
            reviews={reviewsByProduct[activeProduct.id] || []}
            ratingStats={reviewStatsByProduct[activeProduct.id] || emptyReviewStats}
            reviewStatsByProduct={reviewStatsByProduct}
            wishlist={wishlist}
            onBack={() => navigate('store')}
            onOpenProduct={openProduct}
            onAddToCart={(id, sku, qty) => addToCart(id, sku, qty, true)}
            onBuyNow={buyNow}
            onToggleWishlist={toggleWishlist}
            onNotify={notify}
          />
        )}

        {view === 'product' && !activeProduct && (
          <div className="mx-auto max-w-xl px-4 py-24 text-center">
            <h1 className="font-display text-3xl font-semibold text-[#1f1a17]">
              {productsLoaded ? 'Candle not found' : 'Loading candle...'}
            </h1>
            {productsLoaded && (
              <>
                <p className="mt-2 text-sm text-[#6b6058]">
                  This product may have been removed or updated.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('store')}
                  className="mt-6 rounded-lg bg-[#1f1a17] px-5 py-2.5 text-sm font-medium text-[#faf8f5]"
                >
                  Back to Collection
                </button>
              </>
            )}
          </div>
        )}

        {view === 'checkout' && (
          <CheckoutView
            lines={resolvedCartLines}
            coupons={coupons}
            appliedCoupon={appliedCoupon}
            user={user}
            onApplyCoupon={handleApplyCoupon}
            onUpdateQty={updateCartQty}
            onRemove={removeFromCart}
            onOrderComplete={handleOrderComplete}
            onBackToStore={() => navigate('store')}
            onViewOrders={() => navigate('orders')}
            onNotify={notify}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            orders={orders}
            catalog={catalog}
            reviews={reviews}
            user={user}
            localOrderIds={localOrderIds}
            onBackToStore={() => navigate('store')}
            onNotify={notify}
          />
        )}

        {view === 'admin' && adminUnlocked && (
          <Suspense
            fallback={
              <div className="mx-auto max-w-7xl px-4 py-20 text-center text-sm text-[#6b6058]">
                Loading seller dashboard...
              </div>
            }
          >
            <AdminPanel
              products={liveProducts}
              coupons={coupons}
              orders={orders}
              reviews={reviews}
              heroConfig={heroConfig}
              onBackToStore={() => navigate('store')}
              onSignOut={handleLockAdmin}
              onNotify={notify}
            />
          </Suspense>
        )}
      </main>

      <Footer
        onNavigate={navigate}
        onSecretAdminTrigger={openSellerAccess}
      />

      {/* Slide-Over Shopping Bag Drawer */}
      <CartDrawer
        open={cartOpen}
        lines={resolvedCartLines}
        coupons={coupons}
        appliedCoupon={appliedCoupon}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        onApplyCoupon={handleApplyCoupon}
        onCheckout={() => {
          setCartOpen(false);
          setView('checkout');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Customer Account Modal */}
      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onSignOut={() => {
          signOut(auth).catch(() => {});
          notify('Signed out.', 'info');
        }}
        onNotify={notify}
      />

      {/* Secret Seller Unlock Modal (Server-Verified Firebase Auth) */}
      {adminLoginOpen && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center bg-[#14110f]/65 p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Seller login"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdminLoginOpen(false);
          }}
        >
          <form
            onSubmit={verifyAdminLogin}
            className="relative w-full max-w-sm rounded-2xl border border-[#e4ddd3] bg-[#faf8f5] p-6 shadow-2xl space-y-3"
          >
            <button
              type="button"
              onClick={() => setAdminLoginOpen(false)}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-full p-1 text-[#6b6058] hover:bg-[#f2ede6]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-[#1f1a17]">
              <Lock className="h-4 w-4 text-[#b6893a]" />
              <h2 className="font-display text-2xl font-semibold">Seller Sign In</h2>
            </div>
            <p className="text-xs text-[#6b6058]">
              Sign in with your authorized Firebase admin account to manage products, orders, and storefront settings.
            </p>
            <div>
              <label htmlFor="adm-email" className="block text-xs font-medium text-[#1f1a17] mb-1">
                Admin Email
              </label>
              <input
                id="adm-email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                placeholder="you@gavinacandles.com"
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="adm-pass" className="block text-xs font-medium text-[#1f1a17] mb-1">
                Password
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                autoComplete="current-password"
                value={adminPassInput}
                onChange={(e) => setAdminPassInput(e.target.value)}
                placeholder="Firebase account password"
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>
            {adminAuthError && (
              <p className="text-xs text-red-700">{adminAuthError}</p>
            )}
            <button
              type="submit"
              disabled={adminAuthLoading}
              className="w-full rounded-lg bg-[#1f1a17] py-2.5 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60 transition-colors"
            >
              {adminAuthLoading ? 'Verifying...' : 'Sign In Securely'}
            </button>
          </form>
        </div>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
