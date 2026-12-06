import React, { useRef, useState } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  MapPin,
  DollarSign,
  Star,
  Sparkles,
  Check,
  Minus,
  Plus,
} from 'lucide-react';

export const AVAILABLE_HOTEL_AMENITIES = [
  'Free WiFi',
  'Sauna & Spa',
  'Daily full courses',
  'Gym and Personal Trainer',
  'Infinity Pool',
] as const;

export interface HotelSearchFilters {
  minPrice: number;
  maxPrice: number;
  maxDistanceKm: number;
  minRating: number;
  requiredAmenities: string[];
}

export const DEFAULT_HOTEL_FILTERS: HotelSearchFilters = {
  minPrice: 0,
  maxPrice: 3000,
  maxDistanceKm: 10,
  minRating: 0,
  requiredAmenities: [],
};

interface BookingHotelFiltersProps {
  filters: HotelSearchFilters;
  onChange: (next: HotelSearchFilters) => void;
  onReset: () => void;
  totalCount: number;
  matchedCount: number;
  currencyCode: string;
  formatConverted: (audAmount: number) => string;
}

const PRICE_MIN_LIMIT = 0;
const PRICE_MAX_LIMIT = 3000;
const PRICE_STEP = 50;

const DIST_MIN_LIMIT = 0.5;
const DIST_MAX_LIMIT = 10;
const DIST_STEP = 0.5;

const PRICE_PRESETS: Array<{ label: string; min: number; max: number }> = [
  { label: 'All Prices', min: 0, max: 3000 },
  { label: 'Under $800', min: 0, max: 800 },
  { label: '$800 – $1,600', min: 800, max: 1600 },
  { label: '$1,600+', min: 1600, max: 3000 },
];

const DISTANCE_PRESETS: Array<{ label: string; maxKm: number }> = [
  { label: 'Any', maxKm: 10 },
  { label: '≤ 1 km', maxKm: 1 },
  { label: '≤ 2 km', maxKm: 2 },
  { label: '≤ 5 km', maxKm: 5 },
];

const PRICE_TICKS = [0, 750, 1500, 2250, 3000];
const DISTANCE_TICKS = [0.5, 2, 5, 7.5, 10];

export function BookingHotelFilters({
  filters,
  onChange,
  onReset,
  totalCount,
  matchedCount,
  currencyCode,
  formatConverted,
}: BookingHotelFiltersProps) {
  const selectedAmenities = filters.requiredAmenities || [];
  const priceTrackRef = useRef<HTMLDivElement>(null);
  const distTrackRef = useRef<HTMLDivElement>(null);

  const [draggingPriceThumb, setDraggingPriceThumb] = useState<'min' | 'max' | null>(null);
  const [focusedPriceThumb, setFocusedPriceThumb] = useState<'min' | 'max' | null>(null);
  const [draggingDistance, setDraggingDistance] = useState(false);
  const [focusedDistance, setFocusedDistance] = useState(false);

  const isModified =
    filters.minPrice !== DEFAULT_HOTEL_FILTERS.minPrice ||
    filters.maxPrice !== DEFAULT_HOTEL_FILTERS.maxPrice ||
    filters.maxDistanceKm !== DEFAULT_HOTEL_FILTERS.maxDistanceKm ||
    filters.minRating !== DEFAULT_HOTEL_FILTERS.minRating ||
    selectedAmenities.length > 0;

  const updatePriceMin = (value: number) => {
    const snapped = Math.round(value / PRICE_STEP) * PRICE_STEP;
    const clamped = Math.max(PRICE_MIN_LIMIT, Math.min(snapped, filters.maxPrice - PRICE_STEP));
    if (clamped !== filters.minPrice) {
      onChange({ ...filters, minPrice: clamped });
    }
  };

  const updatePriceMax = (value: number) => {
    const snapped = Math.round(value / PRICE_STEP) * PRICE_STEP;
    const clamped = Math.min(PRICE_MAX_LIMIT, Math.max(snapped, filters.minPrice + PRICE_STEP));
    if (clamped !== filters.maxPrice) {
      onChange({ ...filters, maxPrice: clamped });
    }
  };

  const updateDistance = (value: number) => {
    const snapped = Math.round(value / DIST_STEP) * DIST_STEP;
    const clamped = Math.max(DIST_MIN_LIMIT, Math.min(DIST_MAX_LIMIT, snapped));
    if (clamped !== filters.maxDistanceKm) {
      onChange({ ...filters, maxDistanceKm: clamped });
    }
  };

  const toggleAmenity = (amenity: string) => {
    const exists = selectedAmenities.includes(amenity);
    const nextAmenities = exists
      ? selectedAmenities.filter((a) => a !== amenity)
      : [...selectedAmenities, amenity];
    onChange({ ...filters, requiredAmenities: nextAmenities });
  };

  // Pointer calculation helpers for interactive slider tracks
  const getPriceFromClientX = (clientX: number): number => {
    const el = priceTrackRef.current;
    if (!el) return filters.minPrice;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round((ratio * PRICE_MAX_LIMIT) / PRICE_STEP) * PRICE_STEP;
  };

  const handlePricePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rawVal = getPriceFromClientX(e.clientX);
    const distToMin = Math.abs(rawVal - filters.minPrice);
    const distToMax = Math.abs(rawVal - filters.maxPrice);

    // Choose nearest thumb; if tied, move outward if above max or inward cleanly
    const targetThumb: 'min' | 'max' =
      distToMin < distToMax
        ? 'min'
        : distToMax < distToMin
        ? 'max'
        : rawVal <= filters.minPrice
        ? 'min'
        : 'max';

    setDraggingPriceThumb(targetThumb);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (targetThumb === 'min') {
      updatePriceMin(rawVal);
    } else {
      updatePriceMax(rawVal);
    }
  };

  const handlePricePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPriceThumb) return;
    const rawVal = getPriceFromClientX(e.clientX);
    if (draggingPriceThumb === 'min') {
      updatePriceMin(rawVal);
    } else {
      updatePriceMax(rawVal);
    }
  };

  const handlePricePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPriceThumb) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingPriceThumb(null);
  };

  const getDistanceFromClientX = (clientX: number): number => {
    const el = distTrackRef.current;
    if (!el) return filters.maxDistanceKm;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const val = DIST_MIN_LIMIT + ratio * (DIST_MAX_LIMIT - DIST_MIN_LIMIT);
    return Math.round(val / DIST_STEP) * DIST_STEP;
  };

  const handleDistancePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingDistance(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateDistance(getDistanceFromClientX(e.clientX));
  };

  const handleDistancePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingDistance) return;
    updateDistance(getDistanceFromClientX(e.clientX));
  };

  const handleDistancePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingDistance) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingDistance(false);
  };

  // Safe percentages padded smoothly within SVG track viewBox (4%..96% keeps circular thumbs never clipped)
  const TRACK_PAD_PCT = 3.5;
  const toTrackPct = (fraction: number) =>
    TRACK_PAD_PCT + Math.max(0, Math.min(1, fraction)) * (100 - TRACK_PAD_PCT * 2);

  const minPricePct = toTrackPct(filters.minPrice / PRICE_MAX_LIMIT);
  const maxPricePct = toTrackPct(filters.maxPrice / PRICE_MAX_LIMIT);
  const distPct = toTrackPct(
    (filters.maxDistanceKm - DIST_MIN_LIMIT) / (DIST_MAX_LIMIT - DIST_MIN_LIMIT)
  );

  return (
    <section
      aria-label="Hotel search filters"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-5"
    >
      {/* Top Row: Title, Count, Rating Segmented Filter & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="w-4 h-4 text-[#003580] shrink-0" aria-hidden="true" />
          <h4 className="text-sm font-bold text-slate-900">Filter Stays</h4>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            <span aria-hidden="true">·</span> {matchedCount} of {totalCount} properties
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Minimum rating filter"
          >
            <button
              type="button"
              onClick={() => onChange({ ...filters, minRating: 0 })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.minRating === 0
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Ratings
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filters, minRating: 4.8 })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.minRating === 4.8
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              4.8+ Rated
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filters, minRating: 4.9 })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                filters.minRating >= 4.9
                  ? 'bg-[#003580] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Star className="w-3 h-3 fill-current" aria-hidden="true" />
              4.9+ Luxury
            </button>
          </div>

          {isModified && (
            <button
              type="button"
              id="reset-hotel-filters-btn"
              onClick={onReset}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Controls Grid: Dual-Thumb Price Range (Cobalt) & Distance Radius (Teal) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-0 lg:divide-x lg:divide-slate-200">
        {/* 1. PRICE RANGE DUAL SLIDER (Cobalt #003580 identity) */}
        <div className="lg:pr-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#003580] flex items-center justify-center shrink-0">
                <DollarSign className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Nightly Price Range
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Drag either handle or enter exact bounds
                </span>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-[#003580] tabular-nums whitespace-nowrap">
              {currencyCode} {formatConverted(filters.minPrice)} – {currencyCode}{' '}
              {formatConverted(filters.maxPrice)}
            </span>
          </div>

          {/* Interactive Dual-Thumb SVG Track */}
          <div className="pt-1">
            <div
              ref={priceTrackRef}
              onPointerDown={handlePricePointerDown}
              onPointerMove={handlePricePointerMove}
              onPointerUp={handlePricePointerUp}
              onPointerCancel={handlePricePointerUp}
              className="relative h-11 w-full cursor-pointer select-none touch-none flex items-center"
            >
              <svg
                className="w-full h-11 overflow-visible"
                aria-hidden="true"
              >
                {/* Unselected Track */}
                <rect
                  x={`${TRACK_PAD_PCT}%`}
                  y="18"
                  width={`${100 - TRACK_PAD_PCT * 2}%`}
                  height="8"
                  rx="4"
                  fill="#e2e8f0"
                />
                {/* Selected Cobalt Range Bar */}
                <rect
                  x={`${minPricePct}%`}
                  y="18"
                  width={`${Math.max(0.5, maxPricePct - minPricePct)}%`}
                  height="8"
                  rx="4"
                  fill="#003580"
                />
                {/* Scale Tick Dots */}
                {PRICE_TICKS.map((tick) => {
                  const tx = toTrackPct(tick / PRICE_MAX_LIMIT);
                  const inside = tick >= filters.minPrice && tick <= filters.maxPrice;
                  return (
                    <circle
                      key={tick}
                      cx={`${tx}%`}
                      cy="22"
                      r="2"
                      fill={inside ? '#93c5fd' : '#cbd5e1'}
                    />
                  );
                })}

                {/* Min Price Thumb */}
                {(draggingPriceThumb === 'min' || focusedPriceThumb === 'min') && (
                  <circle
                    cx={`${minPricePct}%`}
                    cy="22"
                    r="16"
                    fill="#003580"
                    fillOpacity="0.18"
                  />
                )}
                <circle
                  cx={`${minPricePct}%`}
                  cy="22"
                  r={draggingPriceThumb === 'min' ? '12' : '11'}
                  fill="#ffffff"
                  stroke="#003580"
                  strokeWidth="3.5"
                />
                <circle
                  cx={`${minPricePct}%`}
                  cy="22"
                  r="3.5"
                  fill="#003580"
                />

                {/* Max Price Thumb */}
                {(draggingPriceThumb === 'max' || focusedPriceThumb === 'max') && (
                  <circle
                    cx={`${maxPricePct}%`}
                    cy="22"
                    r="16"
                    fill="#003580"
                    fillOpacity="0.18"
                  />
                )}
                <circle
                  cx={`${maxPricePct}%`}
                  cy="22"
                  r={draggingPriceThumb === 'max' ? '12' : '11'}
                  fill="#ffffff"
                  stroke="#003580"
                  strokeWidth="3.5"
                />
                <circle
                  cx={`${maxPricePct}%`}
                  cy="22"
                  r="3.5"
                  fill="#003580"
                />
              </svg>

              {/* Accessible keyboard-navigable range inputs synced to SVG handles */}
              <input
                id="hotel-filter-min-price"
                type="range"
                aria-label="Minimum nightly price"
                min={PRICE_MIN_LIMIT}
                max={PRICE_MAX_LIMIT - PRICE_STEP}
                step={PRICE_STEP}
                value={filters.minPrice}
                onChange={(e) => updatePriceMin(Number(e.target.value))}
                onFocus={() => setFocusedPriceThumb('min')}
                onBlur={() => setFocusedPriceThumb(null)}
                className="sr-only"
              />
              <input
                id="hotel-filter-max-price"
                type="range"
                aria-label="Maximum nightly price"
                min={PRICE_MIN_LIMIT + PRICE_STEP}
                max={PRICE_MAX_LIMIT}
                step={PRICE_STEP}
                value={filters.maxPrice}
                onChange={(e) => updatePriceMax(Number(e.target.value))}
                onFocus={() => setFocusedPriceThumb('max')}
                onBlur={() => setFocusedPriceThumb(null)}
                className="sr-only"
              />
            </div>

            {/* Scale Ticks */}
            <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums px-1">
              {PRICE_TICKS.map((tick) => (
                <span key={tick}>{tick === 3000 ? '$3,000+' : `$${tick.toLocaleString()}`}</span>
              ))}
            </div>
          </div>

          {/* Direct Min / Max Fine Steppers */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <span className="text-[11px] font-medium text-slate-500">Min</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease minimum price"
                  onClick={() => updatePriceMin(filters.minPrice - PRICE_STEP)}
                  className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-bold text-slate-900 tabular-nums min-w-[54px] text-center">
                  ${filters.minPrice}
                </span>
                <button
                  type="button"
                  aria-label="Increase minimum price"
                  onClick={() => updatePriceMin(filters.minPrice + PRICE_STEP)}
                  className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <span className="text-[11px] font-medium text-slate-500">Max</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease maximum price"
                  onClick={() => updatePriceMax(filters.maxPrice - PRICE_STEP)}
                  className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-bold text-slate-900 tabular-nums min-w-[54px] text-center">
                  ${filters.maxPrice}
                </span>
                <button
                  type="button"
                  aria-label="Increase maximum price"
                  onClick={() => updatePriceMax(filters.maxPrice + PRICE_STEP)}
                  className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRICE_PRESETS.map((preset) => {
              const active = filters.minPrice === preset.min && filters.maxPrice === preset.max;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChange({ ...filters, minPrice: preset.min, maxPrice: preset.max })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#003580] text-white border-[#003580]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. DISTANCE FROM CITY CENTER SLIDER (Distinct Teal #0f766e identity) */}
        <div className="lg:pl-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <label htmlFor="hotel-filter-distance" className="text-xs font-bold text-slate-900 block">
                  Distance from City Center
                </label>
                <span className="text-[11px] text-slate-500 block">
                  Filter properties by proximity radius
                </span>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-teal-700 tabular-nums whitespace-nowrap">
              {filters.maxDistanceKm >= DIST_MAX_LIMIT
                ? 'Any (≤ 10.0 km)'
                : `Within ${filters.maxDistanceKm.toFixed(1)} km`}
            </span>
          </div>

          {/* Interactive Single-Thumb Distance SVG Track */}
          <div className="pt-1">
            <div
              ref={distTrackRef}
              onPointerDown={handleDistancePointerDown}
              onPointerMove={handleDistancePointerMove}
              onPointerUp={handleDistancePointerUp}
              onPointerCancel={handleDistancePointerUp}
              className="relative h-11 w-full cursor-pointer select-none touch-none flex items-center"
            >
              <svg
                className="w-full h-11 overflow-visible"
                aria-hidden="true"
              >
                {/* Unselected Track */}
                <rect
                  x={`${TRACK_PAD_PCT}%`}
                  y="18"
                  width={`${100 - TRACK_PAD_PCT * 2}%`}
                  height="8"
                  rx="4"
                  fill="#e2e8f0"
                />
                {/* Active Teal Radius Bar */}
                <rect
                  x={`${TRACK_PAD_PCT}%`}
                  y="18"
                  width={`${Math.max(0.5, distPct - TRACK_PAD_PCT)}%`}
                  height="8"
                  rx="4"
                  fill="#0f766e"
                />
                {/* Clickable Radius Tick Markers */}
                {DISTANCE_TICKS.map((tick) => {
                  const tx = toTrackPct(
                    (tick - DIST_MIN_LIMIT) / (DIST_MAX_LIMIT - DIST_MIN_LIMIT)
                  );
                  const covered = tick <= filters.maxDistanceKm;
                  return (
                    <circle
                      key={tick}
                      cx={`${tx}%`}
                      cy="22"
                      r="2"
                      fill={covered ? '#99f6e4' : '#cbd5e1'}
                    />
                  );
                })}

                {/* Distance Thumb */}
                {(draggingDistance || focusedDistance) && (
                  <circle
                    cx={`${distPct}%`}
                    cy="22"
                    r="16"
                    fill="#0f766e"
                    fillOpacity="0.18"
                  />
                )}
                <circle
                  cx={`${distPct}%`}
                  cy="22"
                  r={draggingDistance ? '12' : '11'}
                  fill="#ffffff"
                  stroke="#0f766e"
                  strokeWidth="3.5"
                />
                <circle
                  cx={`${distPct}%`}
                  cy="22"
                  r="3.5"
                  fill="#0f766e"
                />
              </svg>

              <input
                id="hotel-filter-distance"
                type="range"
                aria-label="Maximum distance from city center in kilometers"
                min={DIST_MIN_LIMIT}
                max={DIST_MAX_LIMIT}
                step={DIST_STEP}
                value={filters.maxDistanceKm}
                onChange={(e) => updateDistance(Number(e.target.value))}
                onFocus={() => setFocusedDistance(true)}
                onBlur={() => setFocusedDistance(false)}
                className="sr-only"
              />
            </div>

            {/* Clickable Scale Labels */}
            <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums px-1">
              {DISTANCE_TICKS.map((tick) => (
                <button
                  key={tick}
                  type="button"
                  onClick={() => updateDistance(tick)}
                  className="hover:text-teal-700 transition-colors cursor-pointer"
                >
                  {tick} km
                </button>
              ))}
            </div>
          </div>

          {/* Fine Step Distance Bar */}
          <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
            <span className="text-[11px] font-medium text-slate-600">
              {filters.maxDistanceKm <= 1.5
                ? 'CBD Walkable Core'
                : filters.maxDistanceKm <= 4
                ? 'Inner City Districts'
                : 'Greater Metro Area'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Decrease distance radius"
                onClick={() => updateDistance(filters.maxDistanceKm - DIST_STEP)}
                className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono font-bold text-teal-800 tabular-nums min-w-[56px] text-center">
                {filters.maxDistanceKm.toFixed(1)} km
              </span>
              <button
                type="button"
                aria-label="Increase distance radius"
                onClick={() => updateDistance(filters.maxDistanceKm + DIST_STEP)}
                className="w-7 h-7 rounded-md hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {DISTANCE_PRESETS.map((preset) => {
              const active = filters.maxDistanceKm === preset.maxKm;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChange({ ...filters, maxDistanceKm: preset.maxKm })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Amenities Multi-Select Filter Row */}
      <div className="pt-3.5 border-t border-slate-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#003580]" aria-hidden="true" />
            Amenities &amp; Features
          </span>
          {selectedAmenities.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, requiredAmenities: [] })}
              className="text-xs font-medium text-[#003580] hover:underline cursor-pointer"
            >
              Clear amenities ({selectedAmenities.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Hotel amenities filter">
          {AVAILABLE_HOTEL_AMENITIES.map((amenity) => {
            const isSelected = selectedAmenities.includes(amenity);
            return (
              <button
                key={amenity}
                type="button"
                id={`amenity-filter-${amenity.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                aria-pressed={isSelected}
                onClick={() => toggleAmenity(amenity)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#003580] text-white border-[#003580]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{amenity}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
