import type { Candle3DPreset, Product } from '../types/store';

export const CANDLE_3D_PRESETS: Candle3DPreset[] = [
  {
    id: 'terracotta',
    name: 'Floral Terracotta Diya',
    subtitle: 'Hand-thrown clay bowl with dried marigold & rose petals',
    notes: 'Saffron · Rose · Warm Clay',
    burnTime: '28 hrs',
    waxType: '100% Soy Wax',
    vesselColor: '#b56a45',
    waxColor: '#f5efe2',
    swatchColor: '#b56a45',
    fallbackImage: '/src/assets/images/gavina_terracotta_diya_1798219083526.jpg',
  },
  {
    id: 'amber',
    name: 'Amber Apothecary Jar',
    subtitle: 'Smoked amber glass vessel with brushed antique brass lid',
    notes: 'Sandalwood · Amber · Oud',
    burnTime: '45 hrs',
    waxType: 'Coconut Soy Blend',
    vesselColor: '#7a3e13',
    waxColor: '#f2e8d5',
    swatchColor: '#9c521b',
    fallbackImage: '/src/assets/images/gavina_amber_jar_1798219079328.jpg',
  },
  {
    id: 'pillar',
    name: 'Ribbed Pillar Trio',
    subtitle: 'Sculptural fluted wax pillars in ivory and warm sandalwood',
    notes: 'White Tea · Cedar · Vanilla',
    burnTime: '52 hrs',
    waxType: 'Refined Soy Pillar Wax',
    vesselColor: '#e8dfd1',
    waxColor: '#c9a67a',
    swatchColor: '#d9ccb8',
    fallbackImage: '/src/assets/images/gavina_ribbed_pillar_1798219082357.jpg',
  },
  {
    id: 'gel',
    name: 'Botanical Gel Vessel',
    subtitle: 'Fluted crystal tumbler with suspended jasmine buds & gold leaf',
    notes: 'Mogra Jasmine · Bergamot · Musk',
    burnTime: '40 hrs',
    waxType: 'Clear Botanical Gel Wax',
    vesselColor: '#e4c475',
    waxColor: '#edd082',
    swatchColor: '#c9a24b',
    fallbackImage: '/src/assets/images/gavina_botanical_gel_1798219082092.jpg',
  },
];

export const SHOWCASE_PRODUCTS: Product[] = [
  {
    id: 'showcase-diya',
    sku: 'GAVINA-DIYA-01',
    parentSku: 'GAVINA-DIYA-01',
    name: 'Floral Terracotta Diya Candle',
    category: 'Festive Candles',
    color: 'Terracotta / Ivory',
    material: 'Hand-thrown Clay & Natural Soy Wax',
    dimensions: '11 × 11 × 5 cm',
    weight: '260g',
    netQty: 'Pack of 2',
    description:
      'Hand-poured ivory soy wax nestled in artisanal terracotta bowls, finished with delicate dried marigold, rose petals, and jasmine buds.',
    images: ['/src/assets/images/gavina_terracotta_diya_1798219083526.jpg'],
    variants: [
      { sku: 'GAVINA-DIYA-01-P2', label: 'Pack of 2', mrp: 599, price: 349, stock: 40 },
      { sku: 'GAVINA-DIYA-01-P4', label: 'Pack of 4', mrp: 1099, price: 649, stock: 25 },
    ],
  },
  {
    id: 'showcase-amber',
    sku: 'GAVINA-AMB-02',
    parentSku: 'GAVINA-AMB-02',
    name: 'Smoked Amber Apothecary Jar',
    category: 'Scented Jars',
    color: 'Smoked Amber / Antique Brass',
    material: 'Amber Glass, Brass Lid & Soy Blend',
    dimensions: '8 × 8 × 9.5 cm',
    weight: '310g',
    netQty: 'Single Jar (220g Wax)',
    description:
      'Warm notes of aged sandalwood, golden amber, and soft oud poured into a reusable amber glass vessel capped with a brushed brass lid.',
    images: ['/src/assets/images/gavina_amber_jar_1798219079328.jpg'],
    variants: [
      { sku: 'GAVINA-AMB-02-S', label: '220g Single', mrp: 799, price: 549, stock: 30 },
      { sku: 'GAVINA-AMB-02-D', label: 'Gift Duo', mrp: 1499, price: 999, stock: 18 },
    ],
  },
  {
    id: 'showcase-pillar',
    sku: 'GAVINA-PIL-03',
    parentSku: 'GAVINA-PIL-03',
    name: 'Sculptural Ribbed Pillar Set',
    category: 'Decor Pillars',
    color: 'Ivory & Sandalwood',
    material: 'Pure Soy Pillar Wax & Cotton Wick',
    dimensions: '6 × 6 × 16 cm',
    weight: '420g',
    netQty: 'Set of 3',
    description:
      'Architectural fluted silhouettes designed to elevate dining tables, mantels, and quiet reading corners with a clean, smokeless burn.',
    images: ['/src/assets/images/gavina_ribbed_pillar_1798219082357.jpg'],
    variants: [
      { sku: 'GAVINA-PIL-03-S3', label: 'Set of 3', mrp: 1199, price: 799, stock: 22 },
      { sku: 'GAVINA-PIL-03-IV', label: 'Ivory Pair', mrp: 799, price: 529, stock: 35 },
    ],
  },
  {
    id: 'showcase-gel',
    sku: 'GAVINA-GEL-04',
    parentSku: 'GAVINA-GEL-04',
    name: 'Botanical Jasmine Gel Tumbler',
    category: 'Gel Wax',
    color: 'Clear Gold / Jasmine',
    material: 'Fluted Glass & Botanical Gel Wax',
    dimensions: '8.5 × 8.5 × 9 cm',
    weight: '340g',
    netQty: 'Single Vessel',
    description:
      'Crystal-clear slow-burning gel wax illuminated from within by suspended mogra jasmine buds and delicate gold leaf flecks.',
    images: ['/src/assets/images/gavina_botanical_gel_1798219082092.jpg'],
    variants: [
      { sku: 'GAVINA-GEL-04-S', label: 'Single Vessel', mrp: 899, price: 599, stock: 28 },
      { sku: 'GAVINA-GEL-04-P2', label: 'Festive Pair', mrp: 1699, price: 1099, stock: 16 },
    ],
  },
];

export const CRAFTSMANSHIP_PILLARS = [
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
];

export const MARKETPLACES = ['Amazon', 'Flipkart', 'Meesho', 'JioMart'] as const;

export function inferPresetFromProduct(p: Product): Candle3DPreset['id'] {
  const hay = `${p.name} ${p.category ?? ''} ${p.material ?? ''} ${p.color ?? ''}`.toLowerCase();
  if (hay.includes('gel') || hay.includes('jasmine') || hay.includes('crystal')) return 'gel';
  if (hay.includes('pillar') || hay.includes('ribbed') || hay.includes('fluted')) return 'pillar';
  if (hay.includes('jar') || hay.includes('amber') || hay.includes('glass')) return 'amber';
  return 'terracotta';
}
