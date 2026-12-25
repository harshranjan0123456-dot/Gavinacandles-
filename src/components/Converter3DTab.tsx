import { lazy, Suspense, useState } from 'react';
import {
  Box,
  Film,
  ImagePlus,
  Link2,
  Loader2,
  Upload,
} from 'lucide-react';
import {
  compressPhotoToWebP,
  estimateDataUrlsKB,
  extractSpinFramesFromVideo,
} from '../lib/media3d';
import type {
  CustomRimFinish,
  CustomVesselShape,
  HeroConfig,
  Product,
} from '../types/store';
import SpinViewer360 from './SpinViewer360';

const Custom3DCandle = lazy(() => import('./Custom3DCandle'));

interface Converter3DTabProps {
  products: Product[];
  heroConfig: HeroConfig;
  onPublishHero: (next: HeroConfig) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type ConverterMode = 'photo' | 'video' | 'glb';

const WAX_SWATCHES = [
  { label: 'Ivory', hex: '#f4ede0' },
  { label: 'Sandalwood', hex: '#c9a67a' },
  { label: 'Blush Rose', hex: '#dfa8a0' },
  { label: 'Amber', hex: '#d49446' },
  { label: 'Sage', hex: '#a9b59d' },
  { label: 'Charcoal', hex: '#383330' },
];

export default function Converter3DTab({
  products,
  heroConfig,
  onPublishHero,
  onNotify,
}: Converter3DTabProps) {
  const [mode, setMode] = useState<ConverterMode>('photo');

  // Photo -> 3D state
  const [photoUrl, setPhotoUrl] = useState<string>(heroConfig.customPhotoUrl || '');
  const [shape, setShape] = useState<CustomVesselShape>(heroConfig.customShape || 'jar');
  const [waxColor, setWaxColor] = useState<string>(heroConfig.customWaxColor || '#f4ede0');
  const [rimFinish, setRimFinish] = useState<CustomRimFinish>(
    heroConfig.customRimFinish || 'brass',
  );
  const [selectedProdId, setSelectedProdId] = useState<string>(heroConfig.featuredProductId || '');

  // Video -> 360° state
  const [spinFrames, setSpinFrames] = useState<string[]>(heroConfig.spinFrames || []);
  const [extractPct, setExtractPct] = useState(0);
  const [extracting, setExtracting] = useState(false);

  // External GLB state
  const [glbUrl, setGlbUrl] = useState(heroConfig.glbUrl || '');
  const [publishing, setPublishing] = useState(false);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressPhotoToWebP(file, 640, 0.72);
      setPhotoUrl(compressed);
      onNotify('Photo loaded into 3D builder.', 'success');
    } catch {
      onNotify('Could not read that image.', 'error');
    }
  };

  const handlePickProductPhoto = async (prod: Product) => {
    const src = prod.images?.[0];
    if (!src) return;
    try {
      const compressed = await compressPhotoToWebP(src, 640, 0.72);
      setPhotoUrl(compressed);
      setSelectedProdId(prod.id);
      onNotify(`Loaded "${prod.name}" photo into 3D builder.`, 'info');
    } catch {
      setPhotoUrl(src);
      setSelectedProdId(prod.id);
    }
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExtracting(true);
    setExtractPct(0);
    try {
      const { frames, totalKB } = await extractSpinFramesFromVideo(file, 14, setExtractPct);
      setSpinFrames(frames);
      onNotify(`Extracted ${frames.length} 360° frames (${totalKB} KB total).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video extraction failed.';
      onNotify(msg, 'error');
    } finally {
      setExtracting(false);
    }
  };

  const publishCustom3D = async () => {
    if (!photoUrl) {
      onNotify('Upload a 2D candle photo first.', 'error');
      return;
    }
    const kb = estimateDataUrlsKB([photoUrl]);
    if (kb > 760) {
      onNotify('Photo is too large. Please try a smaller image.', 'error');
      return;
    }
    setPublishing(true);
    try {
      const linked = products.find((p) => p.id === selectedProdId);
      await onPublishHero({
        ...heroConfig,
        displayMode: 'custom3d',
        customPhotoUrl: photoUrl,
        customShape: shape,
        customWaxColor: waxColor,
        customRimFinish: rimFinish,
        featuredProductId: selectedProdId || heroConfig.featuredProductId,
        featuredTitle: linked?.name || heroConfig.featuredTitle,
        featuredMeta: linked
          ? [linked.category, linked.material, linked.variants?.[0]?.price ? `₹${linked.variants[0].price}` : '']
              .filter(Boolean)
              .join(' · ')
          : heroConfig.featuredMeta,
        allow3DToggle: true,
      });
    } finally {
      setPublishing(false);
    }
  };

  const publishSpin360 = async () => {
    if (spinFrames.length < 4) {
      onNotify('Upload a short video to extract 360° frames first.', 'error');
      return;
    }
    const kb = estimateDataUrlsKB(spinFrames);
    if (kb > 850) {
      onNotify(`Frames (${kb} KB) are too large for Firestore. Try a shorter clip.`, 'error');
      return;
    }
    setPublishing(true);
    try {
      await onPublishHero({
        ...heroConfig,
        displayMode: 'spin360',
        spinFrames,
        allow3DToggle: true,
      });
    } finally {
      setPublishing(false);
    }
  };

  const publishGlb = async () => {
    if (!glbUrl.trim().startsWith('http')) {
      onNotify('Enter a valid https:// URL to your .glb 3D model file.', 'error');
      return;
    }
    setPublishing(true);
    try {
      await onPublishHero({
        ...heroConfig,
        displayMode: 'glb',
        glbUrl: glbUrl.trim(),
        allow3DToggle: true,
      });
    } finally {
      setPublishing(false);
    }
  };

  const spinKB = estimateDataUrlsKB(spinFrames);

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Controls */}
      <div className="lg:col-span-6 rounded-xl border border-[#e4ddd3] bg-white p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-[#1f1a17]">
            2D Photo &amp; Video → 3D Converter
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6b6058]">
            No paid AI API needed. Convert any phone photo into a live 3D candle, turn a short 3–10s spin video into a real 360° turntable, or paste a scanned .GLB model link.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#f2ede6] p-1">
          {(
            [
              { id: 'photo', label: 'Photo → 3D', icon: Box },
              { id: 'video', label: 'Video → 360°', icon: Film },
              { id: 'glb', label: '.GLB Model', icon: Link2 },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === m.id
                    ? 'bg-white text-[#1f1a17] shadow-sm'
                    : 'text-[#6b6058] hover:text-[#1f1a17]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        {mode === 'photo' && (
          <div className="space-y-4">
            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#b6893a] bg-[#faf8f5] px-4 py-2.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]">
                <ImagePlus className="h-4 w-4 text-[#b6893a]" />
                <span>{photoUrl ? 'Replace 2D Candle Photo' : 'Upload 2D Candle Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>

              {products.length > 0 && (
                <div className="mt-3">
                  <p className="text-[11px] font-medium text-[#6b6058] mb-1.5">
                    Or pick from your live products:
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {products
                      .filter((p) => p.images?.[0])
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handlePickProductPhoto(p)}
                          className={`shrink-0 rounded-lg border p-1 bg-[#faf8f5] transition-colors ${
                            selectedProdId === p.id ? 'border-[#b6893a]' : 'border-[#e4ddd3]'
                          }`}
                          title={p.name}
                        >
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="h-12 w-12 rounded object-cover"
                          />
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#1f1a17] mb-2">3D Vessel Shape</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'jar', label: 'Glass Jar' },
                    { id: 'bowl', label: 'Clay Bowl' },
                    { id: 'pillar', label: 'Pillar' },
                    { id: 'card', label: '3D Plaque' },
                  ] as { id: CustomVesselShape; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setShape(s.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      shape === s.id
                        ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                        : 'border-[#e4ddd3] text-[#1f1a17] hover:bg-[#f2ede6]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#1f1a17] mb-2">Wax Color</p>
              <div className="flex flex-wrap gap-2">
                {WAX_SWATCHES.map((w) => (
                  <button
                    key={w.hex}
                    type="button"
                    onClick={() => setWaxColor(w.hex)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                      waxColor === w.hex
                        ? 'border-[#1f1a17] bg-[#faf8f5]'
                        : 'border-[#e4ddd3] text-[#6b6058]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: w.hex }}
                    />
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#1f1a17] mb-2">Lid / Rim Finish</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'brass', label: 'Antique Brass' },
                    { id: 'obsidian', label: 'Matte Black' },
                    { id: 'none', label: 'None' },
                  ] as { id: CustomRimFinish; label: string }[]
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRimFinish(r.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                      rimFinish === r.id
                        ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                        : 'border-[#e4ddd3] text-[#1f1a17]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={publishing || !photoUrl}
              onClick={publishCustom3D}
              className="w-full rounded-lg bg-[#b6893a] py-3 text-sm font-semibold text-white hover:bg-[#9c722c] disabled:opacity-50 transition-colors"
            >
              {publishing ? 'Publishing...' : 'Publish 3D Candle to Homepage Hero'}
            </button>
          </div>
        )}

        {mode === 'video' && (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#faf8f5] border border-[#e4ddd3] p-3.5 text-xs text-[#4f4640] leading-relaxed">
              <strong className="text-[#1f1a17]">Best tip:</strong> Candle ko ek plain table par rakhein aur phone se 360° ghum kar <strong>4–8 second ka short video</strong> record karein. Ye exact real candle ka smooth drag-to-spin bana deta hai (Amazon jaisa!).
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#b6893a] bg-[#faf8f5] px-4 py-2.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]">
              {extracting ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#b6893a]" />
              ) : (
                <Upload className="h-4 w-4 text-[#b6893a]" />
              )}
              <span>
                {extracting
                  ? `Extracting frames... ${extractPct}%`
                  : spinFrames.length > 0
                    ? 'Upload Another Short Video'
                    : 'Upload Short Video (MP4 / WebM)'}
              </span>
              <input
                type="file"
                accept="video/*"
                disabled={extracting}
                onChange={handleVideoSelect}
                className="hidden"
              />
            </label>

            {extracting && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e4ddd3]">
                <div
                  className="h-full bg-[#b6893a] transition-all duration-150"
                  style={{ width: `${extractPct}%` }}
                />
              </div>
            )}

            {spinFrames.length > 0 && (
              <div className="flex items-center justify-between text-xs text-[#6b6058] tabular-nums">
                <span>{spinFrames.length} frames ready</span>
                <span className={spinKB > 800 ? 'text-red-700 font-medium' : 'text-[#2e6b3e]'}>
                  Size: {spinKB} KB / 850 KB safe limit
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={publishing || spinFrames.length < 4}
              onClick={publishSpin360}
              className="w-full rounded-lg bg-[#b6893a] py-3 text-sm font-semibold text-white hover:bg-[#9c722c] disabled:opacity-50 transition-colors"
            >
              {publishing ? 'Publishing...' : 'Publish 360° Spin to Homepage Hero'}
            </button>
          </div>
        )}

        {mode === 'glb' && (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#faf8f5] border border-[#e4ddd3] p-3.5 text-xs text-[#4f4640] leading-relaxed">
              <strong className="text-[#1f1a17]">True Photogrammetry 3D Mesh:</strong> Phone ke free apps jaise <strong>Polycam</strong>, <strong>Kiri Engine</strong>, ya <strong>Luma AI</strong> se apne candle ko scan karke <code>.glb</code> file export karein, use host karein (Cloudflare R2 / Firebase Storage / GitHub), aur yahan direct HTTPS link paste karein.
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1f1a17] mb-1.5">
                Hosted .GLB Model URL (HTTPS)
              </label>
              <input
                type="url"
                value={glbUrl}
                onChange={(e) => setGlbUrl(e.target.value)}
                placeholder="https://example.com/my-candle.glb"
                className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={publishing || !glbUrl.trim().startsWith('http')}
              onClick={publishGlb}
              className="w-full rounded-lg bg-[#b6893a] py-3 text-sm font-semibold text-white hover:bg-[#9c722c] disabled:opacity-50 transition-colors"
            >
              {publishing ? 'Publishing...' : 'Publish .GLB Model to Homepage Hero'}
            </button>
          </div>
        )}
      </div>

      {/* Right Interactive Preview */}
      <div className="lg:col-span-6 rounded-xl overflow-hidden border border-[#e4ddd3] bg-[#14110f] lg:sticky lg:top-24">
        <div className="px-4 py-2.5 border-b border-white/10 text-[11px] font-medium text-[#c9beb2] flex items-center justify-between">
          <span>Interactive Preview</span>
          <span>
            {mode === 'photo'
              ? `3D ${shape.toUpperCase()}`
              : mode === 'video'
                ? '360° Turntable'
                : 'GLB Mesh'}
          </span>
        </div>
        <div className="aspect-[4/3] w-full bg-[#14110f]">
          {mode === 'video' ? (
            spinFrames.length > 0 ? (
              <SpinViewer360 frames={spinFrames} alt="360 candle preview" compact />
            ) : (
              <div className="flex h-full w-full items-center justify-center px-6 text-center text-xs text-[#a89d91]">
                Upload a short 360° video on the left to preview your interactive turntable spin.
              </div>
            )
          ) : (
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center text-xs text-[#a89d91]">
                  Loading 3D preview...
                </div>
              }
            >
              <Custom3DCandle
                photoUrl={mode === 'photo' ? photoUrl || undefined : undefined}
                shape={shape}
                waxColor={waxColor}
                rimFinish={rimFinish}
                glbUrl={mode === 'glb' ? glbUrl : undefined}
                compact
              />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
