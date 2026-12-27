import { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  ImagePlus,
  Link2,
  MousePointerClick,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { EDITORIAL_ASSETS, MARKETPLACES } from '../data/showcase';
import type {
  HeroConfig,
  ImageFitMode,
  Product,
  StorefrontSectionsConfig,
} from '../types/store';
import { DEFAULT_HERO_CONFIG, DEFAULT_STOREFRONT_SECTIONS } from '../types/store';

interface FrontviewEditorTabProps {
  products: Product[];
  heroConfig: HeroConfig;
  sectionsConfig: StorefrontSectionsConfig;
  onPublishAll: (hero: HeroConfig, sections: StorefrontSectionsConfig) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type EditorSection = 'hero' | 'collection' | 'craft' | 'gifting' | 'trust';
type FocusTarget =
  | 'hero-image'
  | 'hero-text'
  | 'collection'
  | 'craft-image'
  | 'craft-text'
  | 'craft-pillar-0'
  | 'craft-pillar-1'
  | 'craft-pillar-2'
  | 'craft-pillar-3'
  | 'gifting-image'
  | 'gifting-text'
  | 'trust';

async function optimizeBannerImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 960;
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
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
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

function ProductLinkControl({
  label,
  helper,
  products,
  selectedProductId,
  customImageUrl,
  imageFit,
  onSelectProduct,
  onUploadImage,
  onUseProductImage,
  onClearCustomImage,
  onChangeFit,
}: {
  label: string;
  helper: string;
  products: Product[];
  selectedProductId: string;
  customImageUrl: string;
  imageFit: ImageFitMode;
  onSelectProduct: (productId: string) => void;
  onUploadImage: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUseProductImage: (imgUrl: string) => void;
  onClearCustomImage: () => void;
  onChangeFit: (fit: ImageFitMode) => void;
}) {
  const linked = products.find((p) => p.id === selectedProductId);
  const linkedImg = linked?.images?.[0] || '';

  return (
    <div className="space-y-3 rounded-xl border border-[#e4ddd3] bg-[#faf8f5] p-3.5">
      <p className="text-xs font-semibold text-[#1f1a17]">{label}</p>

      {/* Upload / clear image */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#b6893a] bg-white px-3 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6] transition-colors">
          <ImagePlus className="h-3.5 w-3.5 text-[#b6893a]" />
          <span>Upload Custom Photo</span>
          <input type="file" accept="image/*" onChange={onUploadImage} className="hidden" />
        </label>
        {customImageUrl && (
          <button
            type="button"
            onClick={onClearCustomImage}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-2 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3 w-3" />
            Remove
          </button>
        )}
      </div>

      {/* Image fit mode */}
      <div>
        <span className="block text-[11px] font-medium text-[#6b6058] mb-1">
          Image Display Style
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeFit('contain')}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              imageFit === 'contain'
                ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                : 'border-[#e4ddd3] bg-white text-[#4f4640] hover:bg-[#f2ede6]'
            }`}
          >
            Full Fit (No Crop)
          </button>
          <button
            type="button"
            onClick={() => onChangeFit('cover')}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              imageFit === 'cover'
                ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                : 'border-[#e4ddd3] bg-white text-[#4f4640] hover:bg-[#f2ede6]'
            }`}
          >
            Cover Fill
          </button>
        </div>
      </div>

      {/* Product click link */}
      <div>
        <label className="flex items-center gap-1 text-[11px] font-semibold text-[#1f1a17] mb-1">
          <Link2 className="h-3 w-3 text-[#9c722c]" />
          Link to Product (opens on click)
        </label>
        <select
          value={selectedProductId}
          onChange={(e) => onSelectProduct(e.target.value)}
          className="w-full rounded-lg border border-[#e4ddd3] bg-white px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
        >
          <option value="">No product link (default action)</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.variants?.[0]?.price ? `₹${p.variants[0].price}` : p.sku})
            </option>
          ))}
        </select>
        <p className="mt-1 text-[11px] text-[#6b6058]">{helper}</p>
      </div>

      {/* Linked product preview card */}
      {linked && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#b6893a]/40 bg-white p-2">
          {linkedImg ? (
            <img
              src={linkedImg}
              alt=""
              className="h-10 w-10 rounded-md border border-[#e4ddd3] object-contain bg-white shrink-0"
            />
          ) : (
            <div className="h-10 w-10 rounded-md bg-[#f2ede6] shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#1f1a17] truncate">{linked.name}</p>
            <p className="text-[11px] text-[#6b6058] tabular-nums">
              ₹{linked.variants?.[0]?.price ?? 0} · Click opens product page
            </p>
          </div>
          {linkedImg && customImageUrl && (
            <button
              type="button"
              onClick={() => onUseProductImage(linkedImg)}
              className="shrink-0 rounded-md border border-[#e4ddd3] px-2 py-1 text-[10px] font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
            >
              Use Photo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function FrontviewEditorTab({
  products,
  heroConfig,
  sectionsConfig,
  onPublishAll,
  onNotify,
}: FrontviewEditorTabProps) {
  const [heroDraft, setHeroDraft] = useState<HeroConfig>(heroConfig);
  const [sectionsDraft, setSectionsDraft] = useState<StorefrontSectionsConfig>(sectionsConfig);
  const [activeSection, setActiveSection] = useState<EditorSection>('hero');
  const [focusTarget, setFocusTarget] = useState<FocusTarget>('hero-image');
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setHeroDraft(heroConfig);
    }
  }, [heroConfig, dirty]);

  useEffect(() => {
    if (!dirty) {
      setSectionsDraft(sectionsConfig);
    }
  }, [sectionsConfig, dirty]);

  const selectTarget = (section: EditorSection, target: FocusTarget) => {
    setActiveSection(section);
    setFocusTarget(target);
  };

  const updateHero = (patch: Partial<HeroConfig>) => {
    setHeroDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const updateSections = (patch: Partial<StorefrontSectionsConfig>) => {
    setSectionsDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const updatePillar = (idx: number, field: 'title' | 'detail', val: string) => {
    setSectionsDraft((prev) => {
      const next = [...prev.craftPillars];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, craftPillars: next };
    });
    setDirty(true);
  };

  const handleUploadFor =
    (slot: 'hero' | 'craft' | 'gifting') => async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const compressed = await optimizeBannerImage(file);
        if (slot === 'hero') updateHero({ customImageUrl: compressed });
        if (slot === 'craft') updateSections({ craftImageUrl: compressed });
        if (slot === 'gifting') updateSections({ giftingImageUrl: compressed });
        onNotify('Photo updated in preview. Click "Publish Live" to save.', 'info');
      } catch {
        onNotify('Could not process this image file.', 'error');
      }
    };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishAll(heroDraft, sectionsDraft);
      setDirty(false);
    } finally {
      setPublishing(false);
    }
  };

  const handleResetDefaults = () => {
    setHeroDraft(DEFAULT_HERO_CONFIG);
    setSectionsDraft(DEFAULT_STOREFRONT_SECTIONS);
    setDirty(true);
    onNotify('Reset preview to default layout. Click "Publish Live" to apply.', 'info');
  };

  // Resolve live preview images & linked product names
  const heroProduct = products.find((p) => p.id === heroDraft.featuredProductId);
  const craftProduct = products.find((p) => p.id === sectionsDraft.craftProductId);
  const giftingProduct = products.find((p) => p.id === sectionsDraft.giftingProductId);

  const heroPreviewImg =
    heroDraft.customImageUrl || heroProduct?.images?.[0] || EDITORIAL_ASSETS.hero;
  const craftPreviewImg =
    sectionsDraft.craftImageUrl || craftProduct?.images?.[0] || EDITORIAL_ASSETS.craft;
  const giftingPreviewImg =
    sectionsDraft.giftingImageUrl || giftingProduct?.images?.[0] || EDITORIAL_ASSETS.gifting;

  const ringClass = (isActive: boolean) =>
    isActive
      ? 'ring-2 ring-[#b6893a] ring-offset-2 ring-offset-transparent'
      : 'hover:ring-2 hover:ring-[#b6893a]/70';

  return (
    <div className="mt-6 space-y-5">
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e4ddd3] bg-white px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold text-[#1f1a17]">Live Frontview Editor</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                dirty
                  ? 'bg-amber-50 text-[#8a5a10] border border-amber-200'
                  : 'bg-[#2e6b3e]/10 text-[#2e6b3e]'
              }`}
            >
              {dirty ? 'Unsaved changes' : (
                <>
                  <Check className="h-3 w-3" /> Live
                </>
              )}
            </span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6b6058]">
            <MousePointerClick className="h-3.5 w-3.5 text-[#9c722c] shrink-0" />
            Click any photo, heading, button, or card on the storefront preview below to edit &amp;
            link it to a product.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4ddd3] px-3.5 py-2 text-xs font-medium text-[#6b6058] hover:bg-[#faf8f5] hover:text-[#1f1a17]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#b6893a] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9c722c] disabled:opacity-60 transition-colors shadow-sm"
          >
            <Save className="h-3.5 w-3.5" />
            {publishing ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Main 2-column Editor Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* LEFT: Interactive Frontview Storefront Canvas */}
        <div className="xl:col-span-8 overflow-hidden rounded-2xl border border-[#e4ddd3] bg-[#faf8f5] shadow-sm">
          {/* Faux browser top bar */}
          <div className="flex items-center justify-between gap-3 border-b border-[#e4ddd3] bg-[#f2ede6] px-4 py-2 text-[11px] text-[#6b6058]">
            <span className="font-semibold text-[#1f1a17]">Gavina Candles — Homepage Preview</span>
            <span className="hidden sm:inline">Click any block to edit</span>
          </div>

          <div className="divide-y divide-[#e4ddd3]">
            {/* 1. HERO BANNER */}
            <div className="bg-[#14110f] text-[#faf8f5]">
              <div className="grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[280px]">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => selectTarget('hero', 'hero-text')}
                  onKeyDown={(e) => e.key === 'Enter' && selectTarget('hero', 'hero-text')}
                  className={`md:col-span-5 flex flex-col justify-center p-6 cursor-pointer transition-all ${ringClass(
                    activeSection === 'hero' && focusTarget === 'hero-text',
                  )}`}
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#d6b07c]">
                    {heroDraft.eyebrow || DEFAULT_HERO_CONFIG.eyebrow}
                  </p>
                  <h3 className="mt-2 font-display text-2xl sm:text-3xl font-semibold leading-tight text-[#faf8f5]">
                    {heroDraft.headline || DEFAULT_HERO_CONFIG.headline}
                  </h3>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#cfc5b9] line-clamp-3">
                    {heroDraft.subtitle || DEFAULT_HERO_CONFIG.subtitle}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-md bg-[#b6893a] px-3 py-1.5 text-[11px] font-semibold text-[#14110f]">
                      {heroDraft.primaryCtaText || 'Shop Collection'}
                    </span>
                    <span className="rounded-md border border-white/25 px-3 py-1.5 text-[11px] font-medium text-[#faf8f5]">
                      {heroDraft.secondaryCtaText || 'Track Order'}
                    </span>
                  </div>
                  <p className="mt-4 border-t border-white/10 pt-2.5 text-[10px] text-[#b8ada1] line-clamp-2">
                    {heroDraft.trustLine || DEFAULT_HERO_CONFIG.trustLine}
                  </p>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => selectTarget('hero', 'hero-image')}
                  onKeyDown={(e) => e.key === 'Enter' && selectTarget('hero', 'hero-image')}
                  className={`md:col-span-7 relative min-h-[220px] cursor-pointer overflow-hidden transition-all ${
                    heroDraft.imageFit === 'contain' ? 'bg-white' : 'bg-[#1a1512]'
                  } ${ringClass(activeSection === 'hero' && focusTarget === 'hero-image')}`}
                >
                  <img
                    src={heroPreviewImg}
                    alt="Hero banner preview"
                    className={`h-full w-full ${
                      heroDraft.imageFit === 'contain' ? 'object-contain p-3' : 'object-cover'
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#14110f]/75 via-transparent to-transparent" />
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#14110f]/80 px-2.5 py-1 text-[10px] font-medium text-[#faf8f5]">
                    {heroProduct ? (
                      <>
                        <ExternalLink className="h-3 w-3 text-[#d6b07c]" />
                        Opens: {heroProduct.name}
                      </>
                    ) : (
                      'Click to edit photo / link'
                    )}
                  </span>
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#faf8f5]">
                        {heroDraft.featuredTitle || heroProduct?.name || 'Signature Autumn Collection'}
                      </p>
                      <p className="text-[10px] text-[#d6cbbe]">
                        {heroDraft.featuredMeta || 'Amber Apothecary · Terracotta Diyas · Pillars'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-[#faf8f5] px-2.5 py-1 text-[10px] font-semibold text-[#14110f]">
                      {heroProduct ? 'View' : 'Shop'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. COLLECTION HEADER */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectTarget('collection', 'collection')}
              onKeyDown={(e) => e.key === 'Enter' && selectTarget('collection', 'collection')}
              className={`p-5 cursor-pointer bg-[#faf8f5] transition-all ${ringClass(
                activeSection === 'collection',
              )}`}
            >
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e4ddd3] pb-3">
                <div>
                  <h3 className="font-display text-2xl font-semibold text-[#1f1a17]">
                    {sectionsDraft.collectionTitle || 'Our Candles'}
                  </h3>
                  <p className="text-xs text-[#6b6058]">
                    {products.length || 4} {sectionsDraft.collectionSubtitle || 'handcrafted pieces'}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[#9c722c]">
                  Click to edit heading
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5 opacity-60 pointer-events-none">
                {[0, 1, 2].map((i) => {
                  const p = products[i];
                  return (
                    <div
                      key={i}
                      className="rounded-lg border border-[#e4ddd3] bg-white p-2 flex items-center gap-2"
                    >
                      {p?.images?.[0] ? (
                        <img
                          src={p.images[0]}
                          alt=""
                          className="h-9 w-9 rounded object-contain bg-white shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded bg-[#f2ede6] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="h-2.5 w-20 rounded bg-[#e4ddd3]" />
                        <div className="mt-1.5 h-2 w-10 rounded bg-[#e4ddd3]" />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[10px] text-[#8d8278]">
                Product cards are managed automatically from the Products &amp; Variants tab.
              </p>
            </div>

            {/* 3. OUR CRAFT STORY */}
            <div className="p-5 bg-[#faf8f5]">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => selectTarget('craft', 'craft-image')}
                  onKeyDown={(e) => e.key === 'Enter' && selectTarget('craft', 'craft-image')}
                  className={`md:col-span-5 relative overflow-hidden rounded-xl border border-[#e4ddd3] cursor-pointer transition-all ${
                    sectionsDraft.craftImageFit === 'contain' ? 'bg-white' : 'bg-[#f2ede6]'
                  } ${ringClass(activeSection === 'craft' && focusTarget === 'craft-image')}`}
                >
                  <img
                    src={craftPreviewImg}
                    alt="Craft story preview"
                    className={`aspect-[4/3] w-full ${
                      sectionsDraft.craftImageFit === 'contain'
                        ? 'object-contain p-2'
                        : 'object-cover'
                    }`}
                  />
                  <span className="absolute bottom-2 left-2 right-2 inline-flex items-center justify-center gap-1 rounded-md bg-[#14110f]/80 px-2 py-1 text-[10px] font-medium text-[#faf8f5] truncate">
                    {craftProduct ? (
                      <>
                        <ExternalLink className="h-3 w-3 text-[#d6b07c] shrink-0" />
                        Opens: {craftProduct.name}
                      </>
                    ) : (
                      'Click to change photo / link product'
                    )}
                  </span>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => selectTarget('craft', 'craft-text')}
                    onKeyDown={(e) => e.key === 'Enter' && selectTarget('craft', 'craft-text')}
                    className={`rounded-lg p-2 -m-2 cursor-pointer transition-all ${ringClass(
                      activeSection === 'craft' && focusTarget === 'craft-text',
                    )}`}
                  >
                    <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#9c722c]">
                      {sectionsDraft.craftEyebrow || 'Our Craft'}
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-[#1f1a17]">
                      {sectionsDraft.craftHeadline || 'Made to burn slowly, gifted with care.'}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4f4640] line-clamp-3">
                      {sectionsDraft.craftDescription}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 border-t border-[#e4ddd3] pt-3">
                    {sectionsDraft.craftPillars.map((pillar, idx) => {
                      const target = `craft-pillar-${idx}` as FocusTarget;
                      return (
                        <div
                          key={idx}
                          role="button"
                          tabIndex={0}
                          onClick={() => selectTarget('craft', target)}
                          onKeyDown={(e) => e.key === 'Enter' && selectTarget('craft', target)}
                          className={`rounded-lg border border-[#e4ddd3]/70 bg-white p-2.5 cursor-pointer transition-all ${ringClass(
                            activeSection === 'craft' && focusTarget === target,
                          )}`}
                        >
                          <p className="text-[10px] font-medium text-[#9c722c] tabular-nums">
                            0{idx + 1}.
                          </p>
                          <p className="text-[11px] font-semibold text-[#1f1a17] truncate">
                            {pillar.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[#6b6058] line-clamp-2">
                            {pillar.detail}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 4. GIFTING BANNER */}
            <div className="p-5 bg-[#faf8f5]">
              <div className="relative overflow-hidden rounded-xl bg-[#14110f] text-[#faf8f5]">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => selectTarget('gifting', 'gifting-image')}
                  onKeyDown={(e) => e.key === 'Enter' && selectTarget('gifting', 'gifting-image')}
                  className={`relative cursor-pointer ${
                    sectionsDraft.giftingImageFit === 'contain' ? 'bg-white' : 'bg-[#14110f]'
                  } ${ringClass(activeSection === 'gifting' && focusTarget === 'gifting-image')}`}
                >
                  <img
                    src={giftingPreviewImg}
                    alt="Gifting banner preview"
                    className={`aspect-[21/9] w-full ${
                      sectionsDraft.giftingImageFit === 'contain'
                        ? 'object-contain p-3'
                        : 'object-cover opacity-70'
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#14110f]/92 via-[#14110f]/60 to-transparent" />
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#14110f]/85 px-2.5 py-1 text-[10px] font-medium text-[#faf8f5]">
                    {giftingProduct ? (
                      <>
                        <ExternalLink className="h-3 w-3 text-[#d6b07c]" />
                        Opens: {giftingProduct.name}
                      </>
                    ) : (
                      'Click banner to edit photo / link'
                    )}
                  </span>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectTarget('gifting', 'gifting-text');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.stopPropagation();
                      selectTarget('gifting', 'gifting-text');
                    }
                  }}
                  className={`absolute inset-y-0 left-0 flex flex-col justify-center p-5 sm:p-7 max-w-md cursor-pointer rounded-l-xl transition-all ${ringClass(
                    activeSection === 'gifting' && focusTarget === 'gifting-text',
                  )}`}
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#d6b07c]">
                    {sectionsDraft.giftingEyebrow || 'Festive & Wedding Gifting'}
                  </p>
                  <h3 className="mt-1 font-display text-xl sm:text-2xl font-semibold leading-tight text-[#faf8f5]">
                    {sectionsDraft.giftingHeadline}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-[#d6cbbe] line-clamp-2 hidden sm:block">
                    {sectionsDraft.giftingDescription}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded bg-[#b6893a] px-2.5 py-1 text-[10px] font-semibold text-[#14110f]">
                      {sectionsDraft.giftingPrimaryCtaText || 'Explore Gift Sets'}
                    </span>
                    <span className="rounded border border-white/25 px-2.5 py-1 text-[10px] font-medium text-[#faf8f5]">
                      {sectionsDraft.giftingSecondaryCtaText || 'Bulk Gifting Inquiry'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. MARKETPLACE TRUST ROW */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectTarget('trust', 'trust')}
              onKeyDown={(e) => e.key === 'Enter' && selectTarget('trust', 'trust')}
              className={`px-5 py-4 bg-[#faf8f5] cursor-pointer transition-all ${ringClass(
                activeSection === 'trust',
              )} ${!sectionsDraft.showMarketplaceRow ? 'opacity-45' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-medium text-[#1f1a17]">
                  {sectionsDraft.marketplaceLabel || 'Also available on marketplaces'}
                  {!sectionsDraft.showMarketplaceRow ? ' (Hidden)' : ''}
                </span>
                <div className="flex flex-wrap items-center gap-4 text-[#6b6058] font-medium">
                  {MARKETPLACES.map((mp) => (
                    <span key={mp}>{mp}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Contextual Inspector Panel */}
        <div className="xl:col-span-4 rounded-2xl border border-[#e4ddd3] bg-white p-5 space-y-5 xl:sticky xl:top-24 shadow-sm">
          {/* Quick Section Tabs */}
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#f2ede6] p-1">
            {(
              [
                { id: 'hero', label: 'Hero', target: 'hero-image' },
                { id: 'collection', label: 'Collection', target: 'collection' },
                { id: 'craft', label: 'Craft', target: 'craft-image' },
                { id: 'gifting', label: 'Gifting', target: 'gifting-image' },
                { id: 'trust', label: 'Trust', target: 'trust' },
              ] as { id: EditorSection; label: string; target: FocusTarget }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTarget(item.id, item.target)}
                className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activeSection === item.id
                    ? 'bg-white text-[#1f1a17] shadow-sm'
                    : 'text-[#6b6058] hover:text-[#1f1a17]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* INSPECTOR: HERO */}
          {activeSection === 'hero' && (
            <div className="space-y-4">
              <ProductLinkControl
                label="Hero Banner Photo & Product Link"
                helper="Customer jab hero image ya primary button par click karega to seedha isi product page par chala jayega."
                products={products}
                selectedProductId={heroDraft.featuredProductId}
                customImageUrl={heroDraft.customImageUrl}
                imageFit={heroDraft.imageFit || 'cover'}
                onSelectProduct={(pid) => {
                  const picked = products.find((p) => p.id === pid);
                  if (picked) {
                    const v0 = picked.variants?.[0];
                    updateHero({
                      featuredProductId: pid,
                      featuredTitle: picked.name,
                      featuredMeta: [picked.category, picked.material, v0?.price ? `₹${v0.price}` : '']
                        .filter(Boolean)
                        .join(' · '),
                    });
                  } else {
                    updateHero({ featuredProductId: '', featuredTitle: '', featuredMeta: '' });
                  }
                }}
                onUploadImage={handleUploadFor('hero')}
                onUseProductImage={() => updateHero({ customImageUrl: '' })}
                onClearCustomImage={() => updateHero({ customImageUrl: '' })}
                onChangeFit={(fit) => updateHero({ imageFit: fit })}
              />

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Eyebrow Text
                  </label>
                  <input
                    type="text"
                    value={heroDraft.eyebrow}
                    onChange={(e) => updateHero({ eyebrow: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Main Headline
                  </label>
                  <input
                    type="text"
                    value={heroDraft.headline}
                    onChange={(e) => updateHero({ headline: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Subtitle
                  </label>
                  <textarea
                    rows={3}
                    value={heroDraft.subtitle}
                    onChange={(e) => updateHero({ subtitle: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      Primary Button
                    </label>
                    <input
                      type="text"
                      value={heroDraft.primaryCtaText}
                      onChange={(e) => updateHero({ primaryCtaText: e.target.value })}
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      Secondary Button
                    </label>
                    <input
                      type="text"
                      value={heroDraft.secondaryCtaText}
                      onChange={(e) => updateHero({ secondaryCtaText: e.target.value })}
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      Photo Caption Title
                    </label>
                    <input
                      type="text"
                      value={heroDraft.featuredTitle}
                      onChange={(e) => updateHero({ featuredTitle: e.target.value })}
                      placeholder="Signature Collection"
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      Photo Meta Line
                    </label>
                    <input
                      type="text"
                      value={heroDraft.featuredMeta}
                      onChange={(e) => updateHero({ featuredMeta: e.target.value })}
                      placeholder="Soy Wax · Brass"
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Bottom Trust Strip
                  </label>
                  <input
                    type="text"
                    value={heroDraft.trustLine || ''}
                    onChange={(e) => updateHero({ trustLine: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* INSPECTOR: COLLECTION */}
          {activeSection === 'collection' && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#1f1a17]">Collection Header</h3>
              <div>
                <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                  Section Heading
                </label>
                <input
                  type="text"
                  value={sectionsDraft.collectionTitle}
                  onChange={(e) => updateSections({ collectionTitle: e.target.value })}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                  Count Subtitle Label
                </label>
                <input
                  type="text"
                  value={sectionsDraft.collectionSubtitle}
                  onChange={(e) => updateSections({ collectionSubtitle: e.target.value })}
                  placeholder="handcrafted pieces"
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* INSPECTOR: OUR CRAFT */}
          {activeSection === 'craft' && (
            <div className="space-y-4">
              <ProductLinkControl
                label="Our Craft Photo & Product Link"
                helper="Customer jab is Craft photo par click karega to seedha linked candle open hoga."
                products={products}
                selectedProductId={sectionsDraft.craftProductId}
                customImageUrl={sectionsDraft.craftImageUrl}
                imageFit={sectionsDraft.craftImageFit}
                onSelectProduct={(pid) => updateSections({ craftProductId: pid })}
                onUploadImage={handleUploadFor('craft')}
                onUseProductImage={() => updateSections({ craftImageUrl: '' })}
                onClearCustomImage={() => updateSections({ craftImageUrl: '' })}
                onChangeFit={(fit) => updateSections({ craftImageFit: fit })}
              />

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Eyebrow
                  </label>
                  <input
                    type="text"
                    value={sectionsDraft.craftEyebrow}
                    onChange={(e) => updateSections({ craftEyebrow: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    value={sectionsDraft.craftHeadline}
                    onChange={(e) => updateSections({ craftHeadline: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={sectionsDraft.craftDescription}
                    onChange={(e) => updateSections({ craftDescription: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-[#e4ddd3] pt-3 space-y-2.5">
                <p className="text-xs font-semibold text-[#1f1a17]">4 Craftsmanship Pillars</p>
                {sectionsDraft.craftPillars.map((pillar, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-2.5 space-y-1.5 ${
                      focusTarget === `craft-pillar-${idx}`
                        ? 'border-[#b6893a] bg-[#faf8f5]'
                        : 'border-[#e4ddd3]'
                    }`}
                  >
                    <input
                      type="text"
                      value={pillar.title}
                      onChange={(e) => updatePillar(idx, 'title', e.target.value)}
                      placeholder={`Pillar 0${idx + 1} title`}
                      className="w-full rounded border border-[#e4ddd3] bg-white px-2 py-1 text-xs font-medium focus:border-[#b6893a] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={pillar.detail}
                      onChange={(e) => updatePillar(idx, 'detail', e.target.value)}
                      placeholder="Short description"
                      className="w-full rounded border border-[#e4ddd3] bg-white px-2 py-1 text-[11px] focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* INSPECTOR: GIFTING BANNER */}
          {activeSection === 'gifting' && (
            <div className="space-y-4">
              <ProductLinkControl
                label="Gifting Banner Photo & Product Link"
                helper="Customer jab Gifting banner photo ya primary button par click karega to seedha linked gift/candle product open hoga."
                products={products}
                selectedProductId={sectionsDraft.giftingProductId}
                customImageUrl={sectionsDraft.giftingImageUrl}
                imageFit={sectionsDraft.giftingImageFit}
                onSelectProduct={(pid) => updateSections({ giftingProductId: pid })}
                onUploadImage={handleUploadFor('gifting')}
                onUseProductImage={() => updateSections({ giftingImageUrl: '' })}
                onClearCustomImage={() => updateSections({ giftingImageUrl: '' })}
                onChangeFit={(fit) => updateSections({ giftingImageFit: fit })}
              />

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Eyebrow
                  </label>
                  <input
                    type="text"
                    value={sectionsDraft.giftingEyebrow}
                    onChange={(e) => updateSections({ giftingEyebrow: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    value={sectionsDraft.giftingHeadline}
                    onChange={(e) => updateSections({ giftingHeadline: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={sectionsDraft.giftingDescription}
                    onChange={(e) => updateSections({ giftingDescription: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      Primary Button
                    </label>
                    <input
                      type="text"
                      value={sectionsDraft.giftingPrimaryCtaText}
                      onChange={(e) => updateSections({ giftingPrimaryCtaText: e.target.value })}
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                      WhatsApp Button
                    </label>
                    <input
                      type="text"
                      value={sectionsDraft.giftingSecondaryCtaText}
                      onChange={(e) => updateSections({ giftingSecondaryCtaText: e.target.value })}
                      className="w-full rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                    WhatsApp Pre-filled Inquiry Message
                  </label>
                  <textarea
                    rows={2}
                    value={sectionsDraft.giftingWhatsappMessage}
                    onChange={(e) => updateSections({ giftingWhatsappMessage: e.target.value })}
                    className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* INSPECTOR: TRUST / MARKETPLACE */}
          {activeSection === 'trust' && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#1f1a17]">Marketplace Trust Row</h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1f1a17] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sectionsDraft.showMarketplaceRow}
                  onChange={(e) => updateSections({ showMarketplaceRow: e.target.checked })}
                  className="accent-[#1f1a17]"
                />
                Show &ldquo;Also available on marketplaces&rdquo; row on homepage
              </label>
              <div>
                <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                  Row Label Text
                </label>
                <input
                  type="text"
                  value={sectionsDraft.marketplaceLabel}
                  onChange={(e) => updateSections({ marketplaceLabel: e.target.value })}
                  className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs focus:border-[#b6893a] focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1f1a17] px-4 py-3 text-xs font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {publishing ? 'Publishing changes...' : 'Save & Publish Live'}
          </button>
        </div>
      </div>
    </div>
  );
}
