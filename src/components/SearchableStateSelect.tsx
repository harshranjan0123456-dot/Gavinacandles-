import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { INDIA_REGIONS, type IndiaRegion } from '../data/indiaRegions';

interface SearchableStateSelectProps {
  id?: string;
  value: string;
  onChange: (regionName: string) => void;
  hasError?: boolean;
}

export default function SearchableStateSelect({
  id = 'chk-state',
  value,
  onChange,
  hasError = false,
}: SearchableStateSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo<IndiaRegion[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...INDIA_REGIONS];
    return INDIA_REGIONS.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase() === q ||
        r.type.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Focus search box when opening
  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
    } else {
      setQuery('');
    }
  }, [open]);

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const handleSelect = (regionName: string) => {
    onChange(regionName);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIndex]) {
        handleSelect(filtered[activeIndex].name);
      }
    }
  };

  // Scroll highlighted keyboard option into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const states = filtered.filter((r) => r.type === 'State');
  const uts = filtered.filter((r) => r.type === 'Union Territory');

  const renderOption = (region: IndiaRegion, idx: number) => {
    const selected = value === region.name;
    const highlighted = idx === activeIndex;
    return (
      <button
        key={region.name}
        type="button"
        role="option"
        aria-selected={selected}
        data-idx={idx}
        onMouseEnter={() => setActiveIndex(idx)}
        onClick={() => handleSelect(region.name)}
        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
          highlighted ? 'bg-[#f2ede6] text-[#1f1a17]' : 'text-[#1f1a17]'
        } ${selected ? 'font-semibold' : 'font-normal'}`}
      >
        <span className="truncate">{region.name}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] text-[#8d8278]">{region.code}</span>
          {selected && <Check className="h-3.5 w-3.5 text-[#2e6b3e]" />}
        </span>
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2.5 text-left text-sm transition-colors focus:outline-none ${
          hasError
            ? 'border-red-400 focus:border-red-500'
            : open
              ? 'border-[#b6893a]'
              : 'border-[#e4ddd3] hover:border-[#c9beb2]'
        }`}
      >
        <span className={value ? 'text-[#1f1a17] truncate' : 'text-[#8d8278] truncate'}>
          {value || 'Select State / Union Territory'}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#6b6058] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#e4ddd3] bg-white shadow-xl"
          role="listbox"
        >
          {/* Search input inside dropdown */}
          <div className="relative border-b border-[#e4ddd3] p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8d8278]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search state or UT (e.g. Bihar, DL, MH)..."
              aria-label="Search Indian state or union territory"
              className="w-full rounded-lg border border-[#e4ddd3] bg-[#faf8f5] py-2 pl-8 pr-8 text-xs text-[#1f1a17] focus:border-[#b6893a] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8d8278] hover:text-[#1f1a17]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div ref={listRef} className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[#6b6058]">
                No state or union territory matches &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <>
                {states.length > 0 && (
                  <div>
                    <p className="sticky top-0 bg-[#faf8f5] px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#6b6058] border-b border-[#e4ddd3]/70">
                      States ({states.length})
                    </p>
                    {states.map((r) => renderOption(r, filtered.indexOf(r)))}
                  </div>
                )}
                {uts.length > 0 && (
                  <div>
                    <p className="sticky top-0 bg-[#faf8f5] px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#6b6058] border-y border-[#e4ddd3]/70">
                      Union Territories ({uts.length})
                    </p>
                    {uts.map((r) => renderOption(r, filtered.indexOf(r)))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
