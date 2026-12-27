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

export type ImageFitMode = 'cover' | 'contain';

export interface CraftPillar {
  title: string;
  detail: string;
}

export interface HeroConfig {
  eyebrow: string;
  headline: string;
  subtitle: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  trustLine?: string;
  featuredProductId: string;
  customImageUrl: string;
  imageFit?: ImageFitMode;
  featuredTitle: string;
  featuredMeta: string;
  updatedAt?: number;
}

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  eyebrow: 'Handcrafted in India',
  headline: 'Candles sculpted for quiet light.',
  subtitle:
    'Small-batch soy wax, botanical gel wax, and kiln-fired terracotta bowls hand-poured in India for warm evenings and thoughtful gifting.',
  primaryCtaText: 'Shop Collection',
  secondaryCtaText: 'Track Order',
  trustLine:
    'Free pan-India delivery · 50% partial COD available · Dispatched in 1–2 days via Delhivery',
  featuredProductId: '',
  customImageUrl: '',
  imageFit: 'cover',
  featuredTitle: '',
  featuredMeta: '',
};

export interface StorefrontSectionsConfig {
  // Section 2: Collection Header
  collectionTitle: string;
  collectionSubtitle: string;
  // Section 3: Our Craft / Brand Story
  craftEyebrow: string;
  craftHeadline: string;
  craftDescription: string;
  craftImageUrl: string;
  craftImageFit: ImageFitMode;
  craftProductId: string;
  craftPillars: CraftPillar[];
  // Section 4: Festive & Wedding Gifting Banner
  giftingEyebrow: string;
  giftingHeadline: string;
  giftingDescription: string;
  giftingImageUrl: string;
  giftingImageFit: ImageFitMode;
  giftingProductId: string;
  giftingPrimaryCtaText: string;
  giftingSecondaryCtaText: string;
  giftingWhatsappMessage: string;
  // Section 5: Marketplace Trust Row
  showMarketplaceRow: boolean;
  marketplaceLabel: string;
  updatedAt?: number;
}

export const DEFAULT_STOREFRONT_SECTIONS: StorefrontSectionsConfig = {
  collectionTitle: 'Our Candles',
  collectionSubtitle: 'handcrafted pieces',
  craftEyebrow: 'Our Craft',
  craftHeadline: 'Made to burn slowly, gifted with care.',
  craftDescription:
    'Every Gavina candle is poured in small batches using clean soy wax, botanical gel wax, and braided cotton wicks — finished in reusable clay and glass vessels made for warm, unhurried evenings.',
  craftImageUrl: '',
  craftImageFit: 'cover',
  craftProductId: '',
  craftPillars: [
    {
      title: 'Small-Batch Hand Poured',
      detail: 'Each candle is poured in limited batches to protect scent throw, smooth tops, and vessel finish.',
    },
    {
      title: 'Clean Cotton Wicks',
      detail: 'Lead-free braided cotton wicks paired with natural soy and botanical gel waxes for minimal soot.',
    },
    {
      title: 'Artisanal Reusable Vessels',
      detail: 'From kiln-fired terracotta bowls to thick amber and fluted glass designed for life after the last burn.',
    },
    {
      title: 'Pan-India Safe Packaging',
      detail: 'Double-cushioned festive boxes with 50% advance COD option and tracked Delhivery dispatch.',
    },
  ],
  giftingEyebrow: 'Festive & Wedding Gifting',
  giftingHeadline: 'Thoughtful candle boxes for every celebration.',
  giftingDescription:
    'Planning Diwali hampers, wedding return gifts, or corporate sets? Chat with us directly for custom packing and bulk pricing.',
  giftingImageUrl: '',
  giftingImageFit: 'cover',
  giftingProductId: '',
  giftingPrimaryCtaText: 'Explore Gift Sets',
  giftingSecondaryCtaText: 'Bulk Gifting Inquiry',
  giftingWhatsappMessage:
    'Hi GAVINA CANDLES, I would like to enquire about festive / bulk gifting options.',
  showMarketplaceRow: true,
  marketplaceLabel: 'Also available on marketplaces',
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
