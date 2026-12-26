import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Box,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  ImagePlus,
  LogOut,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { CANDLE_3D_PRESETS, inferPresetFromProduct } from '../data/showcase';
import type {
  CandleVesselId,
  Coupon,
  CustomerCartRecord,
  HeroConfig,
  OrderRecord,
  Product,
  ProductReview,
  ProductVariant,
} from '../types/store';
import { DEFAULT_HERO_CONFIG, ORDER_STEPS } from '../types/store';
import Converter3DTab from './Converter3DTab';

interface AdminPanelProps {
  products: Product[];
  coupons: Coupon[];
  orders: OrderRecord[];
  reviews: ProductReview[];
  heroConfig: HeroConfig;
  onBackToStore: () => void;
  onSignOut?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type AdminTab =
  | 'hero'
  | 'converter'
  | 'products'
  | 'offers'
  | 'orders'
  | 'delivered'
  | 'cancelled'
  | 'reviews'
  | 'carts';

const ADMIN_CANCEL_REASONS = [
  'Delivery not serviceable at this pincode',
  'Product out of stock',
  'Customer requested cancellation',
  'Duplicate or invalid order',
  'Other',
];

function formatAdminDateTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function getRefundableAmount(order: OrderRecord): number {
  if (typeof order.advanceAmount === 'number' && Number.isFinite(order.advanceAmount)) {
    return Math.max(0, order.advanceAmount);
  }
  return Math.max(0, Number(order.total) || 0);
}

function buildCancelWhatsAppUrl(order: OrderRecord): string | null {
  const digits = (order.phone || '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return null;
  const id = order.orderId || order.id;
  const amt = getRefundableAmount(order);
  const statusLine =
    order.refundStatus === 'Refunded'
      ? `Your refund of ₹${amt} has been processed and should reflect within 5–7 business days.`
      : amt > 0
        ? `Your refund of ₹${amt} will be processed back to the original payment method within 5–7 business days.`
        : 'Please reach out if you have any questions.';
  const text = `Hi ${order.customer || 'Customer'}, update regarding your GAVINA CANDLES order #${id}: your order has been cancelled${
    order.cancelReason ? ` (${order.cancelReason})` : ''
  }. ${statusLine}`;
  return `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 800;
        let w = img.width;
        let h = img.height;
        if (w > max || h > max) {
          if (w > h) {
            h = Math.round((h * max) / w);
            w = max;
          } else {
            w = Math.round((w * max) / h);
            h = max;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.72));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

export default function AdminPanel({
  products,
  coupons,
  orders,
  reviews,
  heroConfig,
  onBackToStore,
  onSignOut,
  onNotify,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('hero');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  // Homepage Hero customizer state
  const [heroDraft, setHeroDraft] = useState<HeroConfig>(heroConfig);
  const [savingHero, setSavingHero] = useState(false);

  useEffect(() => {
    setHeroDraft(heroConfig);
  }, [heroConfig]);

  // Product form state
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [color, setColor] = useState('');
  const [material, setMaterial] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [weight, setWeight] = useState('');
  const [netQty, setNetQty] = useState('');
  const [amazonUrl, setAmazonUrl] = useState('');
  const [flipkartUrl, setFlipkartUrl] = useState('');
  const [meeshoUrl, setMeeshoUrl] = useState('');
  const [jiomartUrl, setJiomartUrl] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [mrp, setMrp] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [quickStockDrafts, setQuickStockDrafts] = useState<Record<string, string>>({});
  const [savingStockKey, setSavingStockKey] = useState<string | null>(null);

  // Coupon form state
  const [offerName, setOfferName] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('');
  const [showBanner, setShowBanner] = useState(true);

  // Orders AWB edits & cancellation/refunds
  const [awbDrafts, setAwbDrafts] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [cancelModalOrder, setCancelModalOrder] = useState<OrderRecord | null>(null);
  const [adminCancelReason, setAdminCancelReason] = useState(ADMIN_CANCEL_REASONS[0]);
  const [adminCancelNote, setAdminCancelNote] = useState('');
  const [cancelFilter, setCancelFilter] = useState<'all' | 'pending' | 'refunded'>('all');

  // Customer carts & review deletion
  const [carts, setCarts] = useState<CustomerCartRecord[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'carts') return;
    getDocs(collection(db, 'carts'))
      .then((snap) => {
        setCarts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CustomerCartRecord, 'id'>),
          })),
        );
      })
      .catch(() => {
        onNotify('Could not load customer carts.', 'error');
      });
  }, [tab, onNotify]);

  // Derived order partitions & analytics summary
  const activeOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Delivered');
  const deliveredOrders = orders
    .filter((o) => o.status === 'Delivered')
    .sort(
      (a, b) =>
        (Number((b as OrderRecord & { deliveredAt?: number }).deliveredAt) ||
          b.updatedAt ||
          b.createdAt ||
          0) -
        (Number((a as OrderRecord & { deliveredAt?: number }).deliveredAt) ||
          a.updatedAt ||
          a.createdAt ||
          0),
    );
  const deliveredRevenue = deliveredOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const cancelledOrders = orders
    .filter((o) => o.status === 'Cancelled')
    .sort((a, b) => (b.cancelledAt || b.updatedAt || b.createdAt || 0) - (a.cancelledAt || a.updatedAt || a.createdAt || 0));
  const pendingRefundOrders = cancelledOrders.filter(
    (o) => o.refundStatus !== 'Refunded' && o.refundStatus !== 'Not Required',
  );
  const refundedOrders = cancelledOrders.filter((o) => o.refundStatus === 'Refunded');
  const pendingRefundAmount = pendingRefundOrders.reduce(
    (s, o) => s + getRefundableAmount(o),
    0,
  );
  const refundedAmount = refundedOrders.reduce(
    (s, o) => s + getRefundableAmount(o),
    0,
  );
  const totalRevenue = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((s, o) => s + (Number(o.total) || 0), 0);

  useEffect(() => {
    if (!cancelModalOrder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && savingOrderId !== cancelModalOrder.id) {
        setCancelModalOrder(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelModalOrder, savingOrderId]);
  const lowStockCount = products.reduce(
    (s, p) =>
      s + (p.variants || []).filter((v) => typeof v.stock === 'number' && v.stock <= 5).length,
    0,
  );

  const resetProductForm = () => {
    setSku('');
    setName('');
    setCategory('');
    setColor('');
    setMaterial('');
    setDimensions('');
    setWeight('');
    setNetQty('');
    setAmazonUrl('');
    setFlipkartUrl('');
    setMeeshoUrl('');
    setJiomartUrl('');
    setDescription('');
    setImages([]);
    setMrp('');
    setPrice('');
    setStock('');
    setVariants([]);
    setEditingDocId(null);
    setStep(1);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (images.length >= 6) {
      onNotify('Maximum 6 photos per product.', 'info');
      return;
    }
    const allowed = files.slice(0, 6 - images.length);
    try {
      const compressed = await Promise.all(allowed.map(compressImageFile));
      setImages((prev) => [...prev, ...compressed].slice(0, 6));
      onNotify(`Added ${compressed.length} optimized photo(s).`, 'success');
    } catch {
      onNotify('Failed to process selected image(s).', 'error');
    }
  };

  const moveImage = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const sanitizeStock = (val: unknown): number => {
    const n = Math.floor(Number(val));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const handleSaveProduct = async () => {
    const cleanSku = sku.trim();
    const cleanName = name.trim();
    if (!cleanSku || !cleanName) {
      setStep(1);
      onNotify('Enter SKU and product name first.', 'error');
      return;
    }
    const baseMrp = Number(mrp) || 0;
    const basePrice = Number(price) || 0;
    const baseStock = sanitizeStock(stock);
    const hasStep2Stock = stock.trim() !== '';

    let finalVariants: ProductVariant[];

    if (variants.length === 1) {
      // Single-variant product: always let Step 2 price/MRP/stock apply so editing in Step 2 saves cleanly
      const v0 = variants[0];
      const resolvedPrice = basePrice > 0 ? basePrice : Number(v0.price) || 0;
      const resolvedMrp = baseMrp > 0 ? baseMrp : Number(v0.mrp) || resolvedPrice;
      const resolvedStock = hasStep2Stock ? baseStock : sanitizeStock(v0.stock);
      finalVariants =
        resolvedPrice > 0
          ? [
              {
                ...v0,
                sku: (v0.sku || cleanSku).trim(),
                label: (v0.label || netQty.trim() || 'Standard').trim(),
                mrp: resolvedMrp || resolvedPrice,
                price: resolvedPrice,
                stock: resolvedStock,
              },
            ]
          : [];
    } else if (variants.length > 1) {
      finalVariants = variants
        .map((v) => ({
          ...v,
          sku: (v.sku || cleanSku).trim(),
          label: (v.label || 'Standard').trim(),
          mrp: Number(v.mrp) || baseMrp || basePrice,
          price: Number(v.price) || basePrice,
          stock: sanitizeStock(v.stock),
        }))
        .filter((v) => v.price > 0);
    } else {
      finalVariants = [];
    }

    if (finalVariants.length === 0) {
      if (basePrice <= 0) {
        setStep(2);
        onNotify('Enter a valid selling price.', 'error');
        return;
      }
      finalVariants = [
        {
          sku: cleanSku,
          label: netQty.trim() || 'Standard',
          mrp: baseMrp || basePrice,
          price: basePrice,
          stock: baseStock,
        },
      ];
    }

    const targetDocId = editingDocId || cleanSku;
    setSaving(true);
    try {
      await setDoc(doc(db, 'products', targetDocId), {
        sku: cleanSku,
        parentSku: cleanSku,
        name: cleanName,
        category: category.trim(),
        color: color.trim(),
        material: material.trim(),
        dimensions: dimensions.trim(),
        weight: weight.trim(),
        netQty: netQty.trim(),
        amazonUrl: amazonUrl.trim(),
        flipkartUrl: flipkartUrl.trim(),
        meeshoUrl: meeshoUrl.trim(),
        jiomartUrl: jiomartUrl.trim(),
        description: description.trim(),
        images: images.slice(0, 6),
        variants: finalVariants,
        updatedAt: Date.now(),
      });
      onNotify(`Saved "${cleanName}" and pushed live.`, 'success');
      resetProductForm();
    } catch {
      onNotify('Could not save product. Check Firestore permissions.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveStock = async (p: Product, variantIdx: number) => {
    const key = `${p.id}__${variantIdx}`;
    const currentVariant = p.variants?.[variantIdx];
    if (!currentVariant) return;
    const rawDraft = quickStockDrafts[key];
    const nextQty = sanitizeStock(rawDraft !== undefined ? rawDraft : currentVariant.stock);
    const updatedVariants = (p.variants || []).map((v, idx) =>
      idx === variantIdx ? { ...v, stock: nextQty } : { ...v },
    );
    setSavingStockKey(key);
    try {
      await updateDoc(doc(db, 'products', p.id), {
        variants: updatedVariants,
        updatedAt: Date.now(),
      });
      setQuickStockDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      onNotify(`Stock updated to ${nextQty} for "${p.name}".`, 'success');
    } catch {
      onNotify('Could not update stock. Check Firestore permissions.', 'error');
    } finally {
      setSavingStockKey(null);
    }
  };

  const handleEditProduct = (p: Product) => {
    setEditingDocId(p.id);
    setSku(p.parentSku || p.sku || p.id);
    setName(p.name || '');
    setCategory(p.category || '');
    setColor(p.color || '');
    setMaterial(p.material || '');
    setDimensions(p.dimensions || '');
    setWeight(p.weight || '');
    setNetQty(p.netQty || '');
    setAmazonUrl(p.amazonUrl || '');
    setFlipkartUrl(p.flipkartUrl || '');
    setMeeshoUrl(p.meeshoUrl || '');
    setJiomartUrl(p.jiomartUrl || '');
    setDescription(p.description || p.desc || '');
    setImages(Array.isArray(p.images) ? [...p.images] : []);
    const v0 = p.variants?.[0];
    setMrp(v0?.mrp ? String(v0.mrp) : '');
    setPrice(v0?.price ? String(v0.price) : '');
    setStock(v0?.stock !== undefined ? String(sanitizeStock(v0.stock)) : '0');
    setVariants(
      Array.isArray(p.variants)
        ? p.variants.map((v) => ({ ...v, stock: sanitizeStock(v.stock) }))
        : [],
    );
    setStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      setConfirmDeleteId(null);
      onNotify('Product removed.', 'success');
    } catch {
      onNotify('Could not delete product.', 'error');
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    const pct = Number(couponPct);
    if (!offerName.trim() || !code || pct <= 0 || pct > 90) {
      onNotify('Enter offer name, code, and discount (1–90%).', 'error');
      return;
    }
    const next = coupons.filter((c) => c.code !== code);
    next.push({ offerName: offerName.trim(), code, discountPct: pct, showBanner, active: true });
    try {
      await setDoc(doc(db, 'settings', 'coupons'), { list: next });
      setOfferName('');
      setCouponCode('');
      setCouponPct('');
      onNotify(`Coupon ${code} saved.`, 'success');
    } catch {
      onNotify('Could not save coupon.', 'error');
    }
  };

  const handleToggleBanner = async (code: string) => {
    const next = coupons.map((c) => (c.code === code ? { ...c, showBanner: !c.showBanner } : c));
    try {
      await setDoc(doc(db, 'settings', 'coupons'), { list: next });
    } catch {
      onNotify('Could not update banner toggle.', 'error');
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    const next = coupons.filter((c) => c.code !== code);
    try {
      await setDoc(doc(db, 'settings', 'coupons'), { list: next });
      onNotify(`Removed coupon ${code}.`, 'success');
    } catch {
      onNotify('Could not delete coupon.', 'error');
    }
  };

  const formatOrderWriteError = (err: unknown, fallback: string): string => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied') {
      return 'Permission denied: verify your admin email in Firebase Auth and publish firestore.rules.';
    }
    if (code === 'not-found') {
      return 'Order document not found in Firestore.';
    }
    return code ? `${fallback} (${code})` : fallback;
  };

  const handleSaveAwb = async (orderId: string, existingAwb?: string) => {
    const val = (awbDrafts[orderId] ?? existingAwb ?? '').trim();
    setSavingOrderId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), { awb: val, updatedAt: Date.now() });
      setAwbDrafts((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      onNotify(val ? `AWB ${val} saved.` : 'AWB cleared.', 'success');
    } catch (err) {
      onNotify(formatOrderWriteError(err, 'Could not save AWB.'), 'error');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleStatusChange = async (orderId: string, status: string) => {
    setSavingOrderId(orderId);
    const now = Date.now();
    try {
      const payload: Record<string, unknown> = { status, updatedAt: now };
      if (status === 'Delivered') {
        payload.deliveredAt = now;
      }
      await updateDoc(doc(db, 'orders', orderId), payload);
      if (status === 'Delivered') {
        onNotify('Order marked Delivered & moved to the Delivered tab.', 'success');
      } else {
        onNotify(`Order status updated to ${status}.`, 'success');
      }
    } catch (err) {
      onNotify(formatOrderWriteError(err, 'Could not update order status.'), 'error');
    } finally {
      setSavingOrderId(null);
    }
  };

  const openAdminCancelModal = (order: OrderRecord) => {
    setCancelModalOrder(order);
    setAdminCancelReason(ADMIN_CANCEL_REASONS[0]);
    setAdminCancelNote('');
  };

  const handleConfirmAdminCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalOrder) return;
    const orderId = cancelModalOrder.id;
    const finalReason =
      adminCancelReason === 'Other'
        ? adminCancelNote.trim() || 'Cancelled by seller'
        : adminCancelNote.trim()
          ? `${adminCancelReason} — ${adminCancelNote.trim()}`
          : adminCancelReason;
    const refundableAmt = getRefundableAmount(cancelModalOrder);
    setSavingOrderId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'Cancelled',
        cancelledAt: Date.now(),
        cancelledBy: 'admin',
        cancelReason: finalReason.slice(0, 280),
        refundStatus: refundableAmt > 0 ? 'Pending' : 'Not Required',
        updatedAt: Date.now(),
      });
      setCancelModalOrder(null);
      onNotify(
        `Order #${cancelModalOrder.orderId || orderId} cancelled & moved to Cancelled Orders.`,
        'success',
      );
    } catch (err) {
      onNotify(formatOrderWriteError(err, 'Could not cancel order.'), 'error');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleSetRefundStatus = async (
    order: OrderRecord,
    nextStatus: 'Pending' | 'Refunded',
  ) => {
    setSavingOrderId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        refundStatus: nextStatus,
        refundedAt: nextStatus === 'Refunded' ? Date.now() : 0,
        updatedAt: Date.now(),
      });
      onNotify(
        nextStatus === 'Refunded'
          ? `Refund marked complete for #${order.orderId || order.id}.`
          : `Refund set back to Pending for #${order.orderId || order.id}.`,
        'success',
      );
    } catch (err) {
      onNotify(formatOrderWriteError(err, 'Could not update refund status.'), 'error');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`, 'success');
    } catch {
      onNotify(`Could not copy ${label}.`, 'error');
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      setConfirmDeleteReviewId(null);
      onNotify('Review removed.', 'success');
    } catch (err) {
      onNotify(formatOrderWriteError(err, 'Could not delete review.'), 'error');
    }
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setHeroDraft((prev) => ({
        ...prev,
        customImageUrl: compressed,
        displayMode: 'image',
      }));
      onNotify('Hero image compressed & ready. Click Save Hero Changes.', 'info');
    } catch {
      onNotify('Could not process hero image.', 'error');
    }
  };

  const handleSaveHero = async (nextConfig?: HeroConfig) => {
    const payload: HeroConfig = {
      ...(nextConfig ?? heroDraft),
      updatedAt: Date.now(),
    };
    setSavingHero(true);
    try {
      await setDoc(doc(db, 'settings', 'hero'), payload);
      setHeroDraft(payload);
      onNotify('Homepage hero updated live!', 'success');
    } catch {
      onNotify('Could not save hero settings. Check Firestore permissions.', 'error');
    } finally {
      setSavingHero(false);
    }
  };

  const handlePinProductToHero = async (p: Product) => {
    const v0 = p.variants?.[0];
    const metaParts = [
      p.category || 'New Launch',
      p.material || '',
      v0?.price ? `₹${v0.price}` : '',
    ].filter(Boolean);
    const nextConfig: HeroConfig = {
      ...heroDraft,
      eyebrow: 'New Arrival',
      headline: p.name,
      subtitle: (p.description || p.desc || heroDraft.subtitle).slice(0, 180),
      primaryCtaText: 'Shop This Candle',
      displayMode: p.images?.[0] ? 'image' : '3d',
      defaultVessel: inferPresetFromProduct(p),
      featuredProductId: p.id,
      customImageUrl: '',
      featuredTitle: p.name,
      featuredMeta: metaParts.join(' · '),
      allow3DToggle: true,
    };
    await handleSaveHero(nextConfig);
  };

  const linkedHeroProduct = products.find((p) => p.id === heroDraft.featuredProductId);
  const heroPreviewImg =
    heroDraft.customImageUrl ||
    linkedHeroProduct?.images?.[0] ||
    CANDLE_3D_PRESETS.find((v) => v.id === heroDraft.defaultVessel)?.fallbackImage ||
    '';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4ddd3] pb-6">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1f1a17]">Seller Panel</h1>
          <p className="mt-1 text-sm text-[#6b6058]">
            Manage products, variants, coupons, orders, and Delhivery tracking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="rounded-lg border border-[#e4ddd3] px-4 py-2 text-sm font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
          >
            Back to Storefront
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Lock &amp; Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-xs text-[#6b6058]">Order Revenue</p>
          <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-xs text-[#6b6058]">Active Orders</p>
          <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">
            {activeOrders.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-xs text-[#6b6058]">Live Products</p>
          <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">{products.length}</p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-xs text-[#6b6058]">Low Stock Variants</p>
          <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">{lowStockCount}</p>
        </div>
      </div>

      {/* Segmented tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-xl bg-[#f2ede6] p-1 w-fit">
        {(
          [
            { id: 'hero', label: 'Homepage Hero' },
            { id: 'converter', label: '3D Converter' },
            { id: 'products', label: 'Products & Variants' },
            { id: 'offers', label: 'Coupons & Banner' },
            { id: 'orders', label: `Orders (${activeOrders.length})` },
            { id: 'delivered', label: `Delivered (${deliveredOrders.length})` },
            {
              id: 'cancelled',
              label:
                pendingRefundOrders.length > 0
                  ? `Cancelled (${cancelledOrders.length} · ${pendingRefundOrders.length} pending)`
                  : `Cancelled (${cancelledOrders.length})`,
            },
            { id: 'reviews', label: `Reviews (${reviews.length})` },
            { id: 'carts', label: 'Customer Carts' },
          ] as { id: AdminTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-white text-[#1f1a17] shadow-sm'
                : 'text-[#6b6058] hover:text-[#1f1a17]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: 2D PHOTO & VIDEO -> 3D CONVERTER */}
      {tab === 'converter' && (
        <Converter3DTab
          products={products}
          heroConfig={heroDraft}
          onPublishHero={handleSaveHero}
          onNotify={onNotify}
        />
      )}

      {/* TAB 0: HOMEPAGE HERO CUSTOMIZER */}
      {tab === 'hero' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-xl border border-[#e4ddd3] bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f1a17]">
                  Customize Front Hero Banner
                </h2>
                <p className="text-xs text-[#6b6058] mt-0.5">
                  Change headline, featured product, or swap between 3D candle &amp; new launch photo anytime — updates live instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHeroDraft(DEFAULT_HERO_CONFIG)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4ddd3] px-3 py-1.5 text-xs font-medium text-[#6b6058] hover:text-[#1f1a17]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
            </div>

            {/* Display Mode */}
            <div>
              <p className="text-xs font-medium text-[#1f1a17] mb-2">Hero Stage Display Mode</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHeroDraft((prev) => ({ ...prev, displayMode: '3d' }))}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                    heroDraft.displayMode === '3d'
                      ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                      : 'border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]'
                  }`}
                >
                  <Box className="h-4 w-4" />
                  Interactive 3D Candle
                </button>
                <button
                  type="button"
                  onClick={() => setHeroDraft((prev) => ({ ...prev, displayMode: 'image' }))}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                    heroDraft.displayMode === 'image'
                      ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                      : 'border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]'
                  }`}
                >
                  <ImageIcon className="h-4 w-4" />
                  Product / Launch Photo
                </button>
              </div>
            </div>

            {/* Linked Live Product */}
            <div>
              <label className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                Link Featured Product (optional)
              </label>
              <select
                value={heroDraft.featuredProductId}
                onChange={(e) => {
                  const id = e.target.value;
                  const picked = products.find((p) => p.id === id);
                  if (picked) {
                    const v0 = picked.variants?.[0];
                    setHeroDraft((prev) => ({
                      ...prev,
                      featuredProductId: id,
                      featuredTitle: picked.name,
                      featuredMeta: [picked.category, picked.material, v0?.price ? `₹${v0.price}` : '']
                        .filter(Boolean)
                        .join(' · '),
                      defaultVessel: inferPresetFromProduct(picked),
                    }));
                  } else {
                    setHeroDraft((prev) => ({
                      ...prev,
                      featuredProductId: '',
                      featuredTitle: '',
                      featuredMeta: '',
                    }));
                  }
                }}
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              >
                <option value="">None (use default 3D showcase)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.parentSku || p.sku})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#6b6058]">
                Linking a live product makes the primary button open that candle directly and uses its photo when in Photo Mode.
              </p>
            </div>

            {/* Default 3D vessel selector OR Custom Hero Banner upload */}
            {heroDraft.displayMode === '3d' ? (
              <div>
                <p className="text-xs font-medium text-[#1f1a17] mb-2">
                  Default 3D Candle Shown First
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CANDLE_3D_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setHeroDraft((prev) => ({
                          ...prev,
                          defaultVessel: preset.id as CandleVesselId,
                        }))
                      }
                      className={`rounded-lg border p-2 text-left transition-colors ${
                        heroDraft.defaultVessel === preset.id
                          ? 'border-[#b6893a] bg-[#faf8f5]'
                          : 'border-[#e4ddd3] hover:bg-[#faf8f5]'
                      }`}
                    >
                      <span
                        className="block h-3 w-full rounded-sm mb-1.5"
                        style={{ backgroundColor: preset.swatchColor }}
                      />
                      <span className="block text-[11px] font-medium text-[#1f1a17] truncate">
                        {preset.name.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Custom Hero Launch Photo (optional — overrides linked product photo)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#b6893a] bg-[#faf8f5] px-4 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]">
                    <ImagePlus className="h-4 w-4 text-[#b6893a]" />
                    <span>Upload Banner Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleHeroImageUpload}
                      className="hidden"
                    />
                  </label>
                  {heroDraft.customImageUrl && (
                    <button
                      type="button"
                      onClick={() => setHeroDraft((prev) => ({ ...prev, customImageUrl: '' }))}
                      className="text-xs text-red-700 hover:underline"
                    >
                      Remove custom photo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Text Copy Fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Small Eyebrow Text
                </label>
                <input
                  type="text"
                  value={heroDraft.eyebrow}
                  onChange={(e) => setHeroDraft((prev) => ({ ...prev, eyebrow: e.target.value }))}
                  placeholder="Handcrafted in India"
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Main Hero Headline
                </label>
                <input
                  type="text"
                  value={heroDraft.headline}
                  onChange={(e) => setHeroDraft((prev) => ({ ...prev, headline: e.target.value }))}
                  placeholder="Candles sculpted for quiet light."
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Subtitle / Short Description
                </label>
                <textarea
                  rows={3}
                  value={heroDraft.subtitle}
                  onChange={(e) => setHeroDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Featured Label (Title)
                </label>
                <input
                  type="text"
                  value={heroDraft.featuredTitle}
                  onChange={(e) =>
                    setHeroDraft((prev) => ({ ...prev, featuredTitle: e.target.value }))
                  }
                  placeholder="Auto from selected candle"
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Notes / Burn Time / Price Line
                </label>
                <input
                  type="text"
                  value={heroDraft.featuredMeta}
                  onChange={(e) =>
                    setHeroDraft((prev) => ({ ...prev, featuredMeta: e.target.value }))
                  }
                  placeholder="Saffron · Rose · 28 hrs"
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Primary Button Text
                </label>
                <input
                  type="text"
                  value={heroDraft.primaryCtaText}
                  onChange={(e) =>
                    setHeroDraft((prev) => ({ ...prev, primaryCtaText: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Secondary Button Text
                </label>
                <input
                  type="text"
                  value={heroDraft.secondaryCtaText}
                  onChange={(e) =>
                    setHeroDraft((prev) => ({ ...prev, secondaryCtaText: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1f1a17] cursor-pointer">
              <input
                type="checkbox"
                checked={heroDraft.allow3DToggle}
                onChange={(e) =>
                  setHeroDraft((prev) => ({ ...prev, allow3DToggle: e.target.checked }))
                }
                className="accent-[#1f1a17]"
              />
              Show &ldquo;Switch to 3D / Photo&rdquo; button on the homepage hero
            </label>

            <div className="pt-2">
              <button
                type="button"
                disabled={savingHero}
                onClick={() => handleSaveHero()}
                className="rounded-lg bg-[#b6893a] px-6 py-3 text-sm font-semibold text-white hover:bg-[#9c722c] disabled:opacity-60 transition-colors"
              >
                {savingHero ? 'Publishing...' : 'Save Hero Changes Live'}
              </button>
            </div>
          </div>

          {/* Live Preview Card */}
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-[#e4ddd3] bg-[#14110f] text-[#faf8f5] lg:sticky lg:top-24">
            <div className="px-4 py-2.5 border-b border-white/10 text-[11px] font-medium text-[#c9beb2] flex items-center justify-between">
              <span>Live Storefront Preview</span>
              <span>{heroDraft.displayMode === '3d' ? '3D Mode' : 'Photo Mode'}</span>
            </div>
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1a1512]">
              {heroPreviewImg && (
                <img
                  src={heroPreviewImg}
                  alt="Hero preview"
                  className="h-full w-full object-cover opacity-80"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#14110f] via-[#14110f]/35 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4">
                <p className="text-[11px] font-medium text-[#d6b07c]">
                  {heroDraft.eyebrow || 'Handcrafted in India'}
                </p>
                <p className="font-display text-2xl leading-tight font-semibold mt-0.5">
                  {heroDraft.headline || 'Candles sculpted for quiet light.'}
                </p>
              </div>
            </div>
            <div className="p-4 space-y-2">
              <p className="text-xs text-[#cfc5b9] line-clamp-2">{heroDraft.subtitle}</p>
              <div className="pt-2 border-t border-white/10">
                <p className="text-xs font-semibold text-[#faf8f5]">
                  {heroDraft.featuredTitle ||
                    CANDLE_3D_PRESETS.find((v) => v.id === heroDraft.defaultVessel)?.name}
                </p>
                <p className="text-[11px] text-[#b8ada1] mt-0.5">
                  {heroDraft.featuredMeta ||
                    CANDLE_3D_PRESETS.find((v) => v.id === heroDraft.defaultVessel)?.notes}
                </p>
              </div>
              <div className="pt-2 flex gap-2">
                <span className="inline-block rounded-md bg-[#b6893a] px-3 py-1.5 text-[11px] font-semibold text-[#14110f]">
                  {heroDraft.primaryCtaText || 'Explore Collection'}
                </span>
                <span className="inline-block rounded-md border border-white/20 px-3 py-1.5 text-[11px] font-medium text-[#faf8f5]">
                  {heroDraft.secondaryCtaText || 'Track Order'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: PRODUCTS */}
      {tab === 'products' && (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-[#e4ddd3] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-[#1f1a17]">Add / Edit Product</h2>
              <button
                type="button"
                onClick={resetProductForm}
                className="text-xs font-medium text-[#6b6058] hover:text-[#1f1a17]"
              >
                Clear Form
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStep(n)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    step === n
                      ? 'bg-[#1f1a17] text-[#faf8f5]'
                      : 'border border-[#e4ddd3] text-[#6b6058] hover:text-[#1f1a17]'
                  }`}
                >
                  {n === 1 ? '1. Details & Photos' : n === 2 ? '2. Price & Stock' : '3. Variants (Optional)'}
                </button>
              ))}
            </div>

            {step === 1 && (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    { label: 'Product / Style SKU *', val: sku, set: setSku, ph: 'GAVINA-DIYA-01' },
                    { label: 'Product Name *', val: name, set: setName, ph: 'Floral Terracotta Diya' },
                    { label: 'Category', val: category, set: setCategory, ph: 'Festive Candles' },
                    { label: 'Color', val: color, set: setColor, ph: 'Terracotta / Ivory' },
                    { label: 'Material', val: material, set: setMaterial, ph: 'Soy Wax & Clay' },
                    { label: 'Dimensions', val: dimensions, set: setDimensions, ph: '11 × 11 × 5 cm' },
                    { label: 'Weight', val: weight, set: setWeight, ph: '250g' },
                    { label: 'Net Quantity', val: netQty, set: setNetQty, ph: 'Pack of 2' },
                    { label: 'Amazon URL', val: amazonUrl, set: setAmazonUrl, ph: 'https://amazon.in/...' },
                    { label: 'Flipkart URL', val: flipkartUrl, set: setFlipkartUrl, ph: 'https://flipkart.com/...' },
                    { label: 'Meesho URL', val: meeshoUrl, set: setMeeshoUrl, ph: 'https://meesho.com/...' },
                    { label: 'JioMart URL', val: jiomartUrl, set: setJiomartUrl, ph: 'https://jiomart.com/...' },
                  ].map((f) => (
                    <div key={f.label}>
                      <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                        {f.label}
                      </label>
                      <input
                        type="text"
                        value={f.val}
                        onChange={(e) => f.set(e.target.value)}
                        placeholder={f.ph}
                        className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                    Upload Photos (auto-compressed WebP, max 6)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#b6893a] bg-[#faf8f5] px-4 py-2.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]">
                    <ImagePlus className="h-4 w-4 text-[#b6893a]" />
                    <span>Select Images ({images.length}/6)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {images.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-3">
                      {images.map((src, i) => (
                        <div
                          key={i}
                          className={`rounded-lg border-2 p-1 bg-white ${
                            i === 0 ? 'border-[#2e6b3e]' : 'border-[#e4ddd3]'
                          }`}
                        >
                          <img
                            src={src}
                            alt=""
                            className="h-16 w-16 rounded object-cover"
                          />
                          <div className="mt-1 flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveImage(i, -1)}
                              className="p-0.5 text-[#6b6058] hover:text-[#1f1a17]"
                              aria-label="Move left"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveImage(i, 1)}
                              className="p-0.5 text-[#6b6058] hover:text-[#1f1a17]"
                              aria-label="Move right"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                              className="p-0.5 text-red-600 hover:text-red-800"
                              aria-label="Remove image"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Handmade scented wax candle..."
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg bg-[#b6893a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9c722c]"
                >
                  Next: Price &amp; Stock
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1f1a17] mb-1">MRP (₹) *</label>
                    <input
                      type="number"
                      min={0}
                      value={mrp}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMrp(val);
                        if (variants.length === 1) {
                          setVariants((prev) => [{ ...prev[0], mrp: Number(val) || 0 }]);
                        }
                      }}
                      className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                      Selling Price (₹) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={price}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPrice(val);
                        if (variants.length === 1) {
                          setVariants((prev) => [{ ...prev[0], price: Number(val) || 0 }]);
                        }
                      }}
                      className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1f1a17] mb-1">
                      {variants.length > 1 ? 'Base Stock Qty' : 'Stock Qty *'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={stock}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStock(val);
                        if (variants.length === 1) {
                          setVariants((prev) => [{ ...prev[0], stock: sanitizeStock(val) }]);
                        }
                      }}
                      className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>

                {variants.length > 1 && (
                  <div className="rounded-lg border border-[#e4ddd3] bg-[#faf8f5] p-3.5 space-y-2.5">
                    <p className="text-xs font-medium text-[#1f1a17]">
                      This product has {variants.length} variants — update each variant&apos;s stock directly below:
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {variants.map((v, idx) => (
                        <div
                          key={`${v.sku}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#e4ddd3] bg-white px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#1f1a17]">
                              {v.label || `Variant ${idx + 1}`}
                            </p>
                            <p className="text-[11px] text-[#6b6058] tabular-nums">₹{v.price}</p>
                          </div>
                          <input
                            type="number"
                            min={0}
                            aria-label={`Stock for ${v.label}`}
                            value={Number.isFinite(v.stock) ? String(v.stock) : '0'}
                            onChange={(e) => {
                              const nextQty = sanitizeStock(e.target.value);
                              setVariants((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, stock: nextQty } : row)),
                              );
                            }}
                            className="w-20 rounded border border-[#e4ddd3] px-2 py-1 text-xs tabular-nums focus:border-[#b6893a] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-lg border border-[#e4ddd3] px-4 py-2 text-xs font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-lg border border-[#1f1a17] px-4 py-2 text-xs font-medium"
                  >
                    Add Variants
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveProduct}
                    className="rounded-lg bg-[#1f1a17] px-5 py-2 text-xs font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save & Publish'}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="mt-5 space-y-3">
                {variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-2 sm:grid-cols-6 items-center"
                  >
                    <input
                      type="text"
                      placeholder="Child SKU"
                      value={v.sku}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row)),
                        )
                      }
                      className="rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Label (e.g. Pack of 2)"
                      value={v.label}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)),
                        )
                      }
                      className="rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="MRP"
                      value={v.mrp || ''}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, mrp: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      className="rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      placeholder="Price"
                      value={v.price || ''}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, price: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      className="rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Stock"
                      value={Number.isFinite(v.stock) ? String(v.stock) : '0'}
                      onChange={(e) => {
                        const nextQty = sanitizeStock(e.target.value);
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, stock: nextQty } : row)),
                        );
                        if (idx === 0) setStock(String(nextQty));
                      }}
                      className="rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                      className="justify-self-start rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                      aria-label="Remove variant"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => [
                      ...prev,
                      { sku: `${sku || 'SKU'}-${prev.length + 1}`, label: '', mrp: 0, price: 0, stock: 0 },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#b6893a] px-3.5 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Variant
                </button>

                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-lg border border-[#e4ddd3] px-4 py-2 text-xs font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveProduct}
                    className="rounded-lg bg-[#1f1a17] px-5 py-2 text-xs font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save & Publish'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3">Photo</th>
                  <th className="px-4 py-3">SKU &amp; Product</th>
                  <th className="px-4 py-3">Variants</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3]">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#6b6058]">
                      No live Firestore products yet. Add your first candle above.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <img
                          src={p.images?.[0] || ''}
                          alt=""
                          className="h-12 w-12 rounded-lg bg-[#f2ede6] object-cover"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1f1a17]">{p.name}</p>
                        <p className="text-xs text-[#6b6058] tabular-nums">{p.parentSku || p.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4f4640] tabular-nums">
                        <div className="space-y-1.5 min-w-[230px]">
                          {(p.variants || []).map((v, vIdx) => {
                            const key = `${p.id}__${vIdx}`;
                            const draftVal =
                              quickStockDrafts[key] !== undefined
                                ? quickStockDrafts[key]
                                : String(sanitizeStock(v.stock));
                            const isDirty =
                              quickStockDrafts[key] !== undefined &&
                              sanitizeStock(quickStockDrafts[key]) !== sanitizeStock(v.stock);
                            const isOut = sanitizeStock(v.stock) <= 0;
                            return (
                              <div key={v.sku || vIdx} className="flex items-center gap-2">
                                <span className="min-w-[84px] truncate font-medium text-[#1f1a17]">
                                  {v.label} · ₹{v.price}
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={draftVal}
                                  aria-label={`Stock for ${p.name} ${v.label}`}
                                  onChange={(e) =>
                                    setQuickStockDrafts((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                  className={`w-16 rounded border px-1.5 py-1 text-xs tabular-nums focus:border-[#b6893a] focus:outline-none ${
                                    isOut
                                      ? 'border-red-300 bg-red-50 text-red-700'
                                      : 'border-[#e4ddd3] bg-white text-[#1f1a17]'
                                  }`}
                                />
                                <button
                                  type="button"
                                  disabled={!isDirty || savingStockKey === key}
                                  onClick={() => handleQuickSaveStock(p, vIdx)}
                                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                                    isDirty
                                      ? 'bg-[#1f1a17] text-[#faf8f5] hover:bg-[#352d27]'
                                      : 'border border-[#e4ddd3] text-[#8d8278] opacity-60 cursor-default'
                                  }`}
                                >
                                  {savingStockKey === key ? '...' : 'Update'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handlePinProductToHero(p)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium mr-1.5 transition-colors ${
                            heroDraft.featuredProductId === p.id
                              ? 'border-[#b6893a] bg-[#b6893a] text-white'
                              : 'border-[#b6893a]/60 text-[#8a6523] hover:bg-[#faf8f5]'
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                          {heroDraft.featuredProductId === p.id ? 'On Hero' : 'Pin to Hero'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditProduct(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#e4ddd3] px-2.5 py-1.5 text-xs font-medium hover:bg-[#f2ede6] mr-1.5"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        {confirmDeleteId === p.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: COUPONS */}
      {tab === 'offers' && (
        <div className="mt-6 space-y-6">
          <form onSubmit={handleAddCoupon} className="rounded-xl border border-[#e4ddd3] bg-white p-6">
            <h2 className="text-lg font-semibold text-[#1f1a17]">Create Coupon / Offer</h2>
            <p className="mt-1 text-xs text-[#6b6058]">
              Offers toggled ON for Top Banner scroll along the top of the storefront. Turn all OFF to hide the banner automatically.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Offer name (e.g. Festive Sale)"
                value={offerName}
                onChange={(e) => setOfferName(e.target.value)}
                className="rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Code (e.g. GAVINA10)"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                className="rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={90}
                placeholder="Discount %"
                value={couponPct}
                onChange={(e) => setCouponPct(e.target.value)}
                className="rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1f1a17] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBanner}
                  onChange={(e) => setShowBanner(e.target.checked)}
                  className="accent-[#1f1a17]"
                />
                Show in top scrolling banner
              </label>
              <button
                type="submit"
                className="rounded-lg bg-[#b6893a] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9c722c]"
              >
                Save Coupon
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3">Offer</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Top Banner</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3]">
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#6b6058]">
                      No coupons configured yet.
                    </td>
                  </tr>
                ) : (
                  coupons.map((c) => (
                    <tr key={c.code}>
                      <td className="px-4 py-3 font-medium">{c.offerName}</td>
                      <td className="px-4 py-3 tabular-nums">{c.code}</td>
                      <td className="px-4 py-3 tabular-nums">{c.discountPct}% off</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleBanner(c.code)}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                            c.showBanner
                              ? 'bg-[#b6893a] text-white'
                              : 'border border-[#e4ddd3] text-[#6b6058]'
                          }`}
                        >
                          {c.showBanner ? 'ON' : 'OFF'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.code)}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ACTIVE ORDERS */}
      {tab === 'orders' && (
        <div className="mt-6 rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Delhivery AWB</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4ddd3]">
              {activeOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#6b6058]">
                    No active orders right now.
                  </td>
                </tr>
              ) : (
                activeOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-medium tabular-nums">
                      #{o.orderId || o.id}
                      <p className="text-[11px] font-normal text-[#8d8278]">{o.date}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1f1a17]">{o.customer}</p>
                      <p className="text-xs text-[#6b6058] tabular-nums">{o.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4f4640] max-w-xs">{o.items}</td>
                    <td className="px-4 py-3 tabular-nums">
                      <p className="font-semibold">₹{o.total}</p>
                      <p className="text-xs text-[#6b6058]">{o.paymentStatus || o.payment}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={awbDrafts[o.id] ?? o.awb ?? ''}
                          onChange={(e) =>
                            setAwbDrafts((prev) => ({ ...prev, [o.id]: e.target.value }))
                          }
                          placeholder="AWB"
                          className="w-28 rounded border border-[#e4ddd3] px-2 py-1 text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={savingOrderId === o.id}
                          onClick={() => handleSaveAwb(o.id, o.awb)}
                          className="rounded bg-[#b6893a] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#9c722c] disabled:opacity-60 transition-colors"
                        >
                          {savingOrderId === o.id ? '...' : 'Save'}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={o.status}
                        disabled={savingOrderId === o.id}
                        onChange={(e) => handleStatusChange(o.id, e.target.value)}
                        className="rounded border border-[#e4ddd3] bg-white px-2 py-1 text-xs disabled:opacity-60"
                      >
                        {ORDER_STEPS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {o.status !== 'Delivered' ? (
                        <button
                          type="button"
                          disabled={savingOrderId === o.id}
                          onClick={() => openAdminCancelModal(o)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Ban className="h-3 w-3" />
                          Cancel
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#8d8278]">Completed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: DELIVERED ORDERS */}
      {tab === 'delivered' && (() => {
        const reviewedOrderIds = new Set(reviews.map((r) => r.orderId));
        const reviewedDeliveredCount = deliveredOrders.filter(
          (o) => reviewedOrderIds.has(o.id) || reviewedOrderIds.has(o.orderId),
        ).length;

        return (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#2e6b3e]/25 bg-[#2e6b3e]/5 p-4">
                <p className="text-xs font-medium text-[#2e6b3e]">Delivered Orders</p>
                <p className="mt-1 text-2xl font-semibold text-[#2e6b3e] tabular-nums">
                  {deliveredOrders.length}
                </p>
              </div>
              <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
                <p className="text-xs text-[#6b6058]">Delivered Revenue</p>
                <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">
                  ₹{deliveredRevenue.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
                <p className="text-xs text-[#6b6058]">Orders With Reviews</p>
                <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">
                  {reviewedDeliveredCount} / {deliveredOrders.length}
                </p>
              </div>
            </div>

            {deliveredOrders.length === 0 ? (
              <div className="rounded-xl border border-[#e4ddd3] bg-white p-10 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-[#b8ada1]" />
                <p className="mt-2 font-display text-2xl text-[#1f1a17]">No delivered orders yet</p>
                <p className="mt-1 text-xs text-[#6b6058]">
                  When you mark an order as Delivered in the Orders tab, it will automatically move here.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
                    <tr>
                      <th className="px-4 py-3">Order &amp; Delivered</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Items</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Delhivery AWB</th>
                      <th className="px-4 py-3">Review</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4ddd3]">
                    {deliveredOrders.map((o) => {
                      const deliveredTs =
                        (o as OrderRecord & { deliveredAt?: number }).deliveredAt || o.updatedAt;
                      const orderReviews = reviews.filter(
                        (r) => r.orderId === o.id || r.orderId === o.orderId,
                      );
                      return (
                        <tr key={o.id} className="align-top">
                          <td className="px-4 py-4 whitespace-nowrap">
                            <p className="font-semibold text-[#1f1a17] tabular-nums">
                              #{o.orderId || o.id}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8d8278] tabular-nums">
                              Ordered: {o.date}
                            </p>
                            {deliveredTs ? (
                              <p className="mt-1 text-[11px] font-medium text-[#2e6b3e] tabular-nums">
                                Delivered: {formatAdminDateTime(deliveredTs)}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-4 min-w-[170px]">
                            <p className="font-medium text-[#1f1a17]">{o.customer}</p>
                            <p className="text-xs text-[#6b6058] tabular-nums">{o.phone}</p>
                            <p className="mt-1 text-[11px] text-[#6b6058] line-clamp-2 max-w-[220px]">
                              {o.address}
                            </p>
                          </td>
                          <td className="px-4 py-4 text-xs text-[#4f4640] max-w-xs">{o.items}</td>
                          <td className="px-4 py-4 tabular-nums whitespace-nowrap">
                            <p className="font-semibold text-[#1f1a17]">₹{o.total}</p>
                            <p className="text-xs text-[#6b6058]">{o.paymentStatus || o.payment}</p>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {o.awb ? (
                              <a
                                href={`https://www.delhivery.com/track/package/${o.awb}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-[#e4ddd3] bg-[#faf8f5] px-2.5 py-1 text-xs font-medium text-[#1f1a17] hover:border-[#b6893a] tabular-nums"
                              >
                                {o.awb}
                                <ExternalLink className="h-3 w-3 text-[#6b6058]" />
                              </a>
                            ) : (
                              <span className="text-xs text-[#8d8278]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {orderReviews.length > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs font-semibold text-[#8a5a10] tabular-nums">
                                <Star className="h-3 w-3 fill-[#d97706] text-[#d97706]" />
                                {orderReviews.length} reviewed
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#8d8278]">Awaiting review</span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-right whitespace-nowrap">
                            <select
                              value={o.status}
                              disabled={savingOrderId === o.id}
                              onChange={(e) => handleStatusChange(o.id, e.target.value)}
                              className="rounded border border-[#2e6b3e]/40 bg-[#2e6b3e]/5 px-2 py-1 text-xs font-medium text-[#2e6b3e] disabled:opacity-60"
                            >
                              {ORDER_STEPS.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: CANCELLED ORDERS & REFUND TRACKER */}
      {tab === 'cancelled' && (() => {
        const visibleCancelled = cancelledOrders.filter((o) => {
          if (cancelFilter === 'pending') {
            return o.refundStatus !== 'Refunded' && o.refundStatus !== 'Not Required';
          }
          if (cancelFilter === 'refunded') {
            return o.refundStatus === 'Refunded';
          }
          return true;
        });

        return (
          <div className="mt-6 space-y-5">
            {/* Refund Summary Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
                <p className="text-xs text-[#6b6058]">Total Cancelled</p>
                <p className="mt-1 text-2xl font-semibold text-[#1f1a17] tabular-nums">
                  {cancelledOrders.length}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <p className="text-xs font-medium text-[#8a5a10]">Refunds Pending</p>
                <p className="mt-1 text-2xl font-semibold text-[#8a5a10] tabular-nums">
                  {pendingRefundOrders.length} · ₹{pendingRefundAmount.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl border border-[#2e6b3e]/25 bg-[#2e6b3e]/5 p-4">
                <p className="text-xs font-medium text-[#2e6b3e]">Refunds Completed</p>
                <p className="mt-1 text-2xl font-semibold text-[#2e6b3e] tabular-nums">
                  {refundedOrders.length} · ₹{refundedAmount.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Filter + Razorpay Shortcut */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `All (${cancelledOrders.length})` },
                    { id: 'pending', label: `Refund Pending (${pendingRefundOrders.length})` },
                    { id: 'refunded', label: `Refunded (${refundedOrders.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCancelFilter(f.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      cancelFilter === f.id
                        ? 'bg-[#1f1a17] text-[#faf8f5]'
                        : 'bg-[#f2ede6] text-[#6b6058] hover:text-[#1f1a17]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <a
                href="https://dashboard.razorpay.com/app/payments"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4ddd3] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f1a17] hover:border-[#b6893a] hover:bg-[#faf8f5] transition-colors"
              >
                Open Razorpay Dashboard
                <ExternalLink className="h-3.5 w-3.5 text-[#6b6058]" />
              </a>
            </div>

            {visibleCancelled.length === 0 ? (
              <div className="rounded-xl border border-[#e4ddd3] bg-white p-10 text-center">
                <Ban className="mx-auto h-8 w-8 text-[#b8ada1]" />
                <p className="mt-2 font-display text-2xl text-[#1f1a17]">
                  {cancelledOrders.length === 0
                    ? 'No cancelled orders'
                    : 'No orders in this filter'}
                </p>
                <p className="mt-1 text-xs text-[#6b6058]">
                  Cancelled orders and their refund tracking status will appear here.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
                    <tr>
                      <th className="px-4 py-3">Order &amp; Cancelled</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Order Details</th>
                      <th className="px-4 py-3">Amount &amp; Payment ID</th>
                      <th className="px-4 py-3 text-right">Refund Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4ddd3]">
                    {visibleCancelled.map((o) => {
                      const isRefunded = o.refundStatus === 'Refunded';
                      const refundableAmt = getRefundableAmount(o);
                      const waUrl = buildCancelWhatsAppUrl(o);
                      return (
                        <tr key={o.id} className="align-top">
                          <td className="px-4 py-4 whitespace-nowrap">
                            <p className="font-semibold text-[#1f1a17] tabular-nums">
                              #{o.orderId || o.id}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8d8278] tabular-nums">
                              Ordered: {o.date}
                            </p>
                            <p className="mt-1 text-[11px] font-medium text-red-700 tabular-nums">
                              Cancelled: {formatAdminDateTime(o.cancelledAt)}
                            </p>
                            <span className="mt-1 inline-block text-[11px] text-[#6b6058]">
                              By: {o.cancelledBy === 'admin' ? 'Seller' : 'Customer'}
                            </span>
                          </td>

                          <td className="px-4 py-4 min-w-[170px]">
                            <p className="font-medium text-[#1f1a17]">{o.customer}</p>
                            <p className="text-xs text-[#6b6058] tabular-nums">{o.phone}</p>
                            {o.email && o.email !== 'Guest' && (
                              <p className="text-[11px] text-[#8d8278] truncate max-w-[200px]">
                                {o.email}
                              </p>
                            )}
                            <p className="mt-1 text-[11px] text-[#6b6058] line-clamp-2 max-w-[220px]">
                              {o.address}
                            </p>
                          </td>

                          <td className="px-4 py-4 min-w-[190px] max-w-xs">
                            <p className="text-xs text-[#1f1a17]">{o.items}</p>
                            {o.cancelReason && (
                              <p className="mt-1.5 rounded bg-red-50/70 px-2 py-1 text-[11px] text-red-800">
                                <strong>Reason:</strong> {o.cancelReason}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-4 tabular-nums whitespace-nowrap">
                            <p className="text-xs text-[#6b6058]">Order Total: ₹{o.total}</p>
                            <p className="mt-0.5 text-sm font-semibold text-[#1f1a17]">
                              Paid: ₹{refundableAmt}
                            </p>
                            <p className="text-[11px] text-[#6b6058]">
                              {o.paymentStatus || o.payment}
                            </p>
                            {o.paymentId && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(o.paymentId || '', 'Payment ID')}
                                className="mt-1.5 inline-flex items-center gap-1 rounded border border-[#e4ddd3] bg-[#faf8f5] px-2 py-0.5 text-[11px] text-[#4f4640] hover:border-[#b6893a]"
                                title="Copy Razorpay Payment ID"
                              >
                                <span className="max-w-[120px] truncate">{o.paymentId}</span>
                                <Copy className="h-3 w-3 shrink-0" />
                              </button>
                            )}
                          </td>

                          <td className="px-4 py-4 text-right whitespace-nowrap">
                            {o.refundStatus === 'Not Required' ? (
                              <span className="text-xs text-[#8d8278]">No refund needed</span>
                            ) : isRefunded ? (
                              <div className="flex flex-col items-end gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-lg bg-[#2e6b3e]/10 px-3 py-1.5 text-xs font-semibold text-[#2e6b3e]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Refunded
                                </span>
                                {o.refundedAt ? (
                                  <span className="text-[10px] text-[#8d8278] tabular-nums">
                                    {formatAdminDateTime(o.refundedAt)}
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={savingOrderId === o.id}
                                  onClick={() => handleSetRefundStatus(o, 'Pending')}
                                  className="text-[11px] text-[#6b6058] underline hover:text-[#1f1a17] disabled:opacity-50"
                                >
                                  Mark Pending
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-end gap-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9c722c]">
                                  <Clock className="h-3 w-3" />
                                  Refund Pending
                                </span>
                                <button
                                  type="button"
                                  disabled={savingOrderId === o.id}
                                  onClick={() => handleSetRefundStatus(o, 'Refunded')}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2e6b3e] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#245732] disabled:opacity-60 transition-colors"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {savingOrderId === o.id ? 'Saving...' : 'Mark Refunded'}
                                </button>
                              </div>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#e4ddd3] bg-[#faf8f5] px-2.5 py-1 text-[11px] font-medium text-[#1f1a17] hover:border-[#2e6b3e] hover:text-[#2e6b3e] transition-colors"
                              >
                                <MessageCircle className="h-3 w-3" />
                                WhatsApp Customer
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: REVIEWS MODERATION */}
      {tab === 'reviews' && (
        <div className="mt-6 space-y-4">
          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#e4ddd3] bg-white p-10 text-center">
              <Star className="mx-auto h-8 w-8 text-[#b8ada1]" />
              <p className="mt-2 font-display text-2xl text-[#1f1a17]">No customer reviews yet</p>
              <p className="mt-1 text-xs text-[#6b6058]">
                Once you mark an order as Delivered, customers can submit ratings, descriptions, and photos.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#e4ddd3] rounded-xl border border-[#e4ddd3] bg-white">
              {[...reviews]
                .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
                .map((r) => {
                  const prodName =
                    products.find((p) => p.id === r.productId)?.name || r.productId;
                  const imgs = Array.isArray(r.images) ? r.images.filter(Boolean) : [];
                  return (
                    <div
                      key={r.id}
                      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-0.5 tabular-nums text-xs font-semibold text-[#1f1a17]">
                            <Star className="h-3.5 w-3.5 fill-[#d97706] text-[#d97706]" />
                            {r.rating}.0
                          </span>
                          <span className="text-sm font-semibold text-[#1f1a17]">{r.title}</span>
                          <span className="text-xs text-[#6b6058]">· {prodName}</span>
                        </div>
                        <p className="text-xs text-[#6b6058] tabular-nums">
                          {r.reviewerName} · Order #{r.orderId}
                        </p>
                        <p className="text-sm text-[#3f3731] whitespace-pre-line">{r.comment}</p>
                        {imgs.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {imgs.map((src, idx) => (
                              <img
                                key={idx}
                                src={src}
                                alt=""
                                className="h-14 w-14 rounded-lg border border-[#e4ddd3] object-cover"
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {confirmDeleteReviewId === r.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(r.id)}
                              className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReviewId(null)}
                              className="rounded-md border border-[#e4ddd3] px-3 py-1.5 text-xs font-medium text-[#1f1a17]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(r.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CARTS */}
      {tab === 'carts' && (
        <div className="mt-6 rounded-xl border border-[#e4ddd3] bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] text-xs font-semibold text-[#6b6058]">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Saved Items</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4ddd3]">
              {carts.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-8 text-center text-sm text-[#6b6058]">
                    No active customer carts right now.
                  </td>
                </tr>
              ) : (
                carts.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium">{c.customer}</td>
                    <td className="px-4 py-3 text-xs text-[#4f4640] tabular-nums">
                      {(c.items || []).map((i) => `${i.sku} ×${i.qty}`).join(', ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Cancel Order Modal */}
      {cancelModalOrder && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#14110f]/70 p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={`Cancel order ${cancelModalOrder.orderId || cancelModalOrder.id}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && savingOrderId !== cancelModalOrder.id) {
              setCancelModalOrder(null);
            }
          }}
        >
          <form
            onSubmit={handleConfirmAdminCancel}
            className="relative w-full max-w-md rounded-2xl border border-[#e4ddd3] bg-[#faf8f5] p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              disabled={savingOrderId === cancelModalOrder.id}
              onClick={() => setCancelModalOrder(null)}
              aria-label="Close cancel modal"
              className="absolute right-4 top-4 rounded-full p-1 text-[#6b6058] hover:bg-[#f2ede6]"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                Seller Cancellation
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#1f1a17] tabular-nums">
                Cancel #{cancelModalOrder.orderId || cancelModalOrder.id}
              </h2>
              <p className="mt-0.5 text-xs text-[#6b6058]">
                {cancelModalOrder.customer} · ₹{cancelModalOrder.total} (Paid ₹
                {cancelModalOrder.advanceAmount || cancelModalOrder.total})
              </p>
            </div>

            <div>
              <label
                htmlFor="adm-cancel-reason"
                className="block text-xs font-semibold text-[#1f1a17] mb-1.5"
              >
                Reason
              </label>
              <select
                id="adm-cancel-reason"
                value={adminCancelReason}
                onChange={(e) => setAdminCancelReason(e.target.value)}
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              >
                {ADMIN_CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="adm-cancel-note"
                className="block text-xs font-medium text-[#6b6058] mb-1"
              >
                Extra note (optional, visible to customer)
              </label>
              <textarea
                id="adm-cancel-note"
                rows={2}
                maxLength={220}
                value={adminCancelNote}
                onChange={(e) => setAdminCancelNote(e.target.value)}
                placeholder="e.g. Delhivery courier service unavailable for this area"
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>

            <p className="text-[11px] leading-relaxed text-[#6b6058]">
              This order will move to the <strong>Cancelled</strong> tab with refund status set to{' '}
              <strong>Pending</strong> so you can process it in Razorpay and track completion.
            </p>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#e4ddd3] pt-3">
              <button
                type="button"
                disabled={savingOrderId === cancelModalOrder.id}
                onClick={() => setCancelModalOrder(null)}
                className="rounded-lg border border-[#e4ddd3] px-4 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
              >
                Keep Active
              </button>
              <button
                type="submit"
                disabled={savingOrderId === cancelModalOrder.id}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {savingOrderId === cancelModalOrder.id ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
