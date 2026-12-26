export type AppView = 'store' | 'product' | 'checkout' | 'orders' | 'admin';

export interface ProductVariant {
  sku: string;
  label: string;
  mrp: number;
  price: number;
  stock: number;
  amazonUrl?: string;
  flipkartUrl?: string;
  meeshoUrl?: string;
  jiomartUrl?: string;
}

export interface Product {
  id: string;
  sku: string;
  parentSku?: string;
  name: string;
  category?: string;
  color?: string;
  material?: string;
  dimensions?: string;
  weight?: string;
  netQty?: string;
  description?: string;
  desc?: string;
  amazonUrl?: string;
  flipkartUrl?: string;
  meeshoUrl?: string;
  jiomartUrl?: string;
  images: string[];
  variants: ProductVariant[];
  updatedAt?: number;
}

export interface CartItem {
  prodId: string;
  sku: string;
  qty: number;
}

export interface Coupon {
  offerName: string;
  code: string;
  discountPct: number;
  showBanner: boolean;
  active?: boolean;
}

export interface OrderLineItem {
  prodId: string;
  sku: string;
  name: string;
  label: string;
  qty: number;
  price: number;
}

export interface OrderRecord {
  id: string;
  orderId: string;
  customer: string;
  email: string;
  phone: string;
  address: string;
  payment: 'PARTIAL_50' | 'PREPAID';
  paymentStatus?: string;
  paymentId?: string;
  advanceAmount: number;
  codDueAmount: number;
  couponUsed?: string;
  discount: number;
  total: number;
  items: string;
  orderItems?: OrderLineItem[];
  status: string;
  awb?: string;
  cancelledAt?: number;
  cancelledBy?: 'customer' | 'admin';
  cancelReason?: string;
  refundStatus?: 'Pending' | 'Refunded' | 'Not Required';
  refundedAt?: number;
  updatedAt?: number;
  date: string;
  createdAt: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  orderId: string;
  reviewerName: string;
  rating: number;
  title: string;
  comment: string;
  images: string[];
  verifiedPurchase: boolean;
  helpfulCount?: number;
  createdAt: number;
  updatedAt?: number;
}

export interface ReviewStats {
  average: number;
  count: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface StoreUser {
  uid: string;
  email: string;
  name: string;
}

export interface CustomerCartRecord {
  id: string;
  customer: string;
  items: CartItem[];
  updatedAt?: number;
}

export type CandleVesselId = 'terracotta' | 'amber' | 'pillar' | 'gel';

export interface Candle3DPreset {
  id: CandleVesselId;
  name: string;
  subtitle: string;
  notes: string;
  burnTime: string;
  waxType: string;
  vesselColor: string;
  waxColor: string;
  swatchColor: string;
  fallbackImage: string;
}

export type HeroDisplayMode = '3d' | 'image' | 'custom3d' | 'spin360' | 'glb';
export type CustomVesselShape = 'jar' | 'bowl' | 'pillar' | 'card';
export type CustomRimFinish = 'brass' | 'obsidian' | 'none';

export interface HeroConfig {
  eyebrow: string;
  headline: string;
  subtitle: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  displayMode: HeroDisplayMode;
  defaultVessel: CandleVesselId;
  featuredProductId: string;
  customImageUrl: string;
  featuredTitle: string;
  featuredMeta: string;
  allow3DToggle: boolean;
  // Seller 2D->3D / Video->360° / GLB options
  customPhotoUrl?: string;
  customShape?: CustomVesselShape;
  customWaxColor?: string;
  customRimFinish?: CustomRimFinish;
  spinFrames?: string[];
  glbUrl?: string;
  updatedAt?: number;
}

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  eyebrow: 'Handcrafted in India',
  headline: 'Candles sculpted for quiet light.',
  subtitle:
    'Artisanal soy wax, botanical gel wax, and kiln-fired terracotta bowls poured in small batches. Inspect our signature silhouettes in interactive 3D.',
  primaryCtaText: 'Explore Collection',
  secondaryCtaText: 'Track Order',
  displayMode: '3d',
  defaultVessel: 'terracotta',
  featuredProductId: '',
  customImageUrl: '',
  featuredTitle: '',
  featuredMeta: '',
  allow3DToggle: true,
  customShape: 'jar',
  customWaxColor: '#f4ede0',
  customRimFinish: 'brass',
  spinFrames: [],
  glbUrl: '',
};

export const ORDER_STEPS = [
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

export const WHATSAPP_NUMBER = '918863031090';
export const SUPPORT_EMAIL = 'hello@gavina.com';
