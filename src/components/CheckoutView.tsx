import { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, Lock, Minus, Plus, ShieldCheck, Tag, Trash2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { getRazorpayKeyId, loadRazorpayScript } from '../lib/razorpay';
import type {
  CartItem,
  Coupon,
  OrderRecord,
  Product,
  ProductVariant,
  StoreUser,
} from '../types/store';

interface ResolvedCartLine {
  item: CartItem;
  product: Product;
  variant: ProductVariant;
}

interface CheckoutViewProps {
  lines: ResolvedCartLine[];
  coupons: Coupon[];
  appliedCoupon: string;
  user: StoreUser | null;
  onApplyCoupon: (code: string) => void;
  onUpdateQty: (prodId: string, sku: string, delta: number) => void;
  onRemove: (prodId: string, sku: string) => void;
  onOrderComplete: (order: OrderRecord) => void;
  onBackToStore: () => void;
  onViewOrders: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CheckoutView({
  lines,
  coupons,
  appliedCoupon,
  user,
  onApplyCoupon,
  onUpdateQty,
  onRemove,
  onOrderComplete,
  onBackToStore,
  onViewOrders,
  onNotify,
}: CheckoutViewProps) {
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [addr1, setAddr1] = useState('');
  const [landmark, setLandmark] = useState('');
  const [payMode, setPayMode] = useState<'PARTIAL_50' | 'PREPAID'>('PARTIAL_50');
  const [couponInput, setCouponInput] = useState(appliedCoupon);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const subtotal = lines.reduce((sum, l) => sum + l.variant.price * l.item.qty, 0);
  const activeCoupons = coupons.filter((c) => c.active !== false);
  const matched = activeCoupons.find(
    (c) => c.code.toUpperCase() === appliedCoupon.trim().toUpperCase(),
  );
  const discount = matched ? Math.round((subtotal * Number(matched.discountPct)) / 100) : 0;
  const finalTotal = Math.max(0, subtotal - discount);
  const advanceAmount = payMode === 'PARTIAL_50' ? Math.ceil(finalTotal / 2) : finalTotal;
  const codDueAmount = finalTotal - advanceAmount;

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-[#e4ddd3] bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#2e6b3e]" />
          <h1 className="mt-4 font-display text-4xl font-semibold text-[#1f1a17]">
            Order Confirmed
          </h1>
          <p className="mt-2 text-sm text-[#6b6058]">
            Order <strong className="text-[#1f1a17] tabular-nums">#{confirmedOrder.orderId}</strong> has been received and is being prepared for dispatch.
          </p>

          <div className="mt-6 rounded-xl bg-[#faf8f5] p-5 text-left text-sm space-y-2 border border-[#e4ddd3]">
            <div className="flex justify-between">
              <span className="text-[#6b6058]">Items</span>
              <span className="text-right font-medium text-[#1f1a17] max-w-[65%]">
                {confirmedOrder.items}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6b6058]">Deliver to</span>
              <span className="text-right text-[#1f1a17] max-w-[65%]">
                {confirmedOrder.customer} · {confirmedOrder.address}
              </span>
            </div>
            <div className="flex justify-between tabular-nums">
              <span className="text-[#6b6058]">Payment</span>
              <span className="font-medium text-[#2e6b3e]">
                {confirmedOrder.paymentStatus} (₹{confirmedOrder.advanceAmount} paid)
              </span>
            </div>
            {confirmedOrder.codDueAmount > 0 && (
              <div className="flex justify-between tabular-nums">
                <span className="text-[#6b6058]">Due on delivery</span>
                <span className="font-medium text-[#1f1a17]">₹{confirmedOrder.codDueAmount}</span>
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onViewOrders}
              className="rounded-lg bg-[#1f1a17] px-6 py-3 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27]"
            >
              Track My Order
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="rounded-lg border border-[#e4ddd3] px-6 py-3 text-sm font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-4xl font-semibold text-[#1f1a17]">Your bag is empty</h1>
        <p className="mt-2 text-sm text-[#6b6058]">
          Add a handcrafted candle from our collection before checking out.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="mt-6 rounded-lg bg-[#1f1a17] px-6 py-3 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27]"
        >
          Browse Collection
        </button>
      </div>
    );
  }

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanPin = pincode.replace(/\D/g, '');

    if (!name.trim() || cleanPhone.length < 10 || cleanPin.length !== 6 || !city.trim() || !stateName.trim() || !addr1.trim()) {
      onNotify('Please complete name, 10-digit phone, 6-digit pincode, city, state, and address.', 'error');
      return;
    }

    setSubmitting(true);
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setSubmitting(false);
      onNotify('Could not load Razorpay checkout. Please check your connection and try again.', 'error');
      return;
    }

    const orderId = 'GC' + Date.now().toString().slice(-6);
    const address = [addr1.trim(), landmark.trim() ? `Near: ${landmark.trim()}` : '', `${city.trim()}, ${stateName.trim()} - ${cleanPin}`]
      .filter(Boolean)
      .join(', ');

    const orderPayload: OrderRecord = {
      id: orderId,
      orderId,
      customer: name.trim(),
      email: email.trim() || user?.email || 'Guest',
      phone: cleanPhone,
      address,
      payment: payMode,
      advanceAmount,
      codDueAmount,
      couponUsed: matched?.code || '',
      discount,
      total: finalTotal,
      items: lines
        .map((l) => `${l.product.name} [${l.variant.label}] x${l.item.qty}`)
        .join(', '),
      status: 'Order Placed',
      date: new Date().toLocaleDateString('en-IN'),
      createdAt: Date.now(),
    };

    try {
      const rzp = new window.Razorpay({
        key: getRazorpayKeyId(),
        amount: Math.round(advanceAmount * 100),
        currency: 'INR',
        name: 'GAVINA CANDLES',
        description:
          payMode === 'PARTIAL_50' ? `Order #${orderId} (50% Advance)` : `Order #${orderId}`,
        prefill: {
          name: orderPayload.customer,
          email: orderPayload.email !== 'Guest' ? orderPayload.email : '',
          contact: orderPayload.phone,
        },
        theme: { color: '#1f1a17' },
        handler: async (resp: { razorpay_payment_id?: string }) => {
          const finalOrder: OrderRecord = {
            ...orderPayload,
            paymentId: resp.razorpay_payment_id || '',
            paymentStatus: payMode === 'PARTIAL_50' ? '50% Paid Online' : 'Fully Paid',
          };
          try {
            await setDoc(doc(db, 'orders', orderId), finalOrder);
          } catch {
            // Still record confirmation locally so customer doesn't lose their receipt
          }
          setConfirmedOrder(finalOrder);
          onOrderComplete(finalOrder);
          setSubmitting(false);
          onNotify(`Payment confirmed! Order #${orderId} placed.`, 'success');
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      });
      rzp.on('payment.failed', (r) => {
        setSubmitting(false);
        onNotify(r.error?.description || 'Payment failed. Please try again.', 'error');
      });
      rzp.open();
    } catch {
      setSubmitting(false);
      onNotify('Unable to start payment window. Please try again.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBackToStore}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6b6058] hover:text-[#1f1a17] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to collection
      </button>

      <h1 className="mt-4 font-display text-4xl font-semibold text-[#1f1a17]">Checkout</h1>

      <form onSubmit={handlePay} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Shipping & Payment Form */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-[#e4ddd3] bg-white p-6">
            <h2 className="text-lg font-semibold text-[#1f1a17]">Delivery Details</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="10-digit mobile"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-email" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Email (optional, for order updates)
                </label>
                <input
                  id="chk-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-pin" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Pincode *
                </label>
                <input
                  id="chk-pin"
                  type="text"
                  required
                  maxLength={6}
                  placeholder="6-digit pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  City *
                </label>
                <input
                  id="chk-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-addr" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  House / Flat / Street Address *
                </label>
                <input
                  id="chk-addr"
                  type="text"
                  required
                  value={addr1}
                  onChange={(e) => setAddr1(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-state" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  State *
                </label>
                <input
                  id="chk-state"
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-landmark" className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                  Landmark (optional)
                </label>
                <input
                  id="chk-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e4ddd3] bg-white p-6">
            <h2 className="text-lg font-semibold text-[#1f1a17]">Payment Method</h2>
            <div className="mt-4 space-y-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  payMode === 'PARTIAL_50'
                    ? 'border-[#1f1a17] bg-[#faf8f5]'
                    : 'border-[#e4ddd3] hover:bg-[#faf8f5]/60'
                }`}
              >
                <input
                  type="radio"
                  name="payMode"
                  checked={payMode === 'PARTIAL_50'}
                  onChange={() => setPayMode('PARTIAL_50')}
                  className="mt-1 accent-[#1f1a17]"
                />
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-[#1f1a17]">
                    50% Advance Online + 50% Cash on Delivery
                  </p>
                  <p className="mt-0.5 text-xs text-[#6b6058] tabular-nums">
                    Pay ₹{Math.ceil(finalTotal / 2)} now via Razorpay, balance ₹{finalTotal - Math.ceil(finalTotal / 2)} at delivery.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  payMode === 'PREPAID'
                    ? 'border-[#1f1a17] bg-[#faf8f5]'
                    : 'border-[#e4ddd3] hover:bg-[#faf8f5]/60'
                }`}
              >
                <input
                  type="radio"
                  name="payMode"
                  checked={payMode === 'PREPAID'}
                  onChange={() => setPayMode('PREPAID')}
                  className="mt-1 accent-[#1f1a17]"
                />
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-[#1f1a17]">Full Prepaid Online</p>
                  <p className="mt-0.5 text-xs text-[#6b6058] tabular-nums">
                    Pay ₹{finalTotal} securely using UPI, Card, or Netbanking.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5 rounded-xl border border-[#e4ddd3] bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-semibold text-[#1f1a17]">Order Summary</h2>
          <ul className="mt-4 divide-y divide-[#e4ddd3]">
            {lines.map(({ item, product, variant }) => (
              <li key={`${item.prodId}-${item.sku}`} className="flex gap-3 py-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#f2ede6]">
                  {product.images?.[0] && (
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-[#1f1a17]">{product.name}</p>
                  <p className="text-xs text-[#6b6058]">{variant.label}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="inline-flex items-center rounded border border-[#e4ddd3]">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.prodId, item.sku, -1)}
                        className="p-1 hover:bg-[#f2ede6]"
                        aria-label="Decrease"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-2 text-xs tabular-nums">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.prodId, item.sku, 1)}
                        className="p-1 hover:bg-[#f2ede6]"
                        aria-label="Increase"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(item.prodId, item.sku)}
                      className="text-xs text-[#8d8278] hover:text-red-700"
                      aria-label="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <span className="text-sm font-semibold text-[#1f1a17] tabular-nums">
                  ₹{variant.price * item.qty}
                </span>
              </li>
            ))}
          </ul>

          {/* Coupons */}
          {activeCoupons.length > 0 && (
            <div className="mt-4 border-t border-[#e4ddd3] pt-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="flex-1 rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onApplyCoupon(couponInput)}
                  className="rounded-lg border border-[#1f1a17] px-3 py-2 text-xs font-medium hover:bg-[#f2ede6]"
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
                    className="inline-flex items-center gap-1 rounded border border-[#e4ddd3] px-2 py-1 text-[11px] font-medium text-[#6b6058] hover:border-[#b6893a] hover:text-[#1f1a17]"
                  >
                    <Tag className="h-3 w-3" />
                    {c.code} · {c.discountPct}% off
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Totals */}
          <div className="mt-4 space-y-2 border-t border-[#e4ddd3] pt-4 text-sm tabular-nums">
            <div className="flex justify-between text-[#6b6058]">
              <span>Subtotal</span>
              <span>₹{subtotal}</span>
            </div>
            {discount > 0 && matched && (
              <div className="flex justify-between text-[#2e6b3e]">
                <span>Coupon ({matched.code})</span>
                <span>−₹{discount}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-[#1f1a17] pt-2 border-t border-[#e4ddd3]">
              <span>Order Total</span>
              <span>₹{finalTotal}</span>
            </div>
            {codDueAmount > 0 && (
              <div className="flex justify-between text-xs text-[#6b6058]">
                <span>Due on Delivery (COD)</span>
                <span>₹{codDueAmount}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#b6893a] py-3.5 text-sm font-semibold text-white hover:bg-[#9c722c] disabled:opacity-60 transition-colors"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Opening Razorpay...' : `Pay ₹${advanceAmount} Securely`}</span>
          </button>

          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#6b6058]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2e6b3e]" />
            Secured by Razorpay · Tracked Delhivery dispatch
          </p>
        </div>
      </form>
    </div>
  );
}
