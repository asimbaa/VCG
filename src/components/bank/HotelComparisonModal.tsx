import React, { useEffect } from 'react';
import { X, Check, Minus, Star, MapPin, ArrowRight, DollarSign, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface ComparableHotel {
  id: number | string;
  name: string;
  location: string;
  price: number;
  currency?: string;
  rating: number;
  reviews: number;
  image: string;
  description?: string;
  stars?: number;
  distanceFromCenterKm?: number;
  lat?: number;
  lng?: number;
  amenities?: string[];
}

interface HotelComparisonModalProps {
  isOpen: boolean;
  hotels: ComparableHotel[];
  onClose: () => void;
  onRemoveHotel: (id: number | string) => void;
  onSelectStay: (hotel: ComparableHotel) => void;
  currencyCode: string;
  formatConverted: (audAmount: number) => string;
  nightsCount: number;
  roomsCount: number;
}

export function HotelComparisonModal({
  isOpen,
  hotels,
  onClose,
  onRemoveHotel,
  onSelectStay,
  currencyCode,
  formatConverted,
  nightsCount,
  roomsCount,
}: HotelComparisonModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || hotels.length < 2) return null;

  const lowestPrice = Math.min(...hotels.map((h) => h.price));
  const highestPrice = Math.max(...hotels.map((h) => h.price));
  const nightlySpread = highestPrice - lowestPrice;
  const staySpread = nightlySpread * nightsCount * roomsCount;
  const bestValueHotel = hotels.find((h) => h.price === lowestPrice) || hotels[0];

  const highestRating = Math.max(...hotels.map((h) => h.rating));
  const closestDistance = Math.min(...hotels.map((h) => h.distanceFromCenterKm ?? 999));

  // Build deduplicated ordered list of all amenities across selected hotels
  const allAmenities: string[] = [];
  const seenAmenities = new Set<string>();
  hotels.forEach((h) => {
    (h.amenities || []).forEach((amenity) => {
      const normalized = amenity.trim();
      if (normalized && !seenAmenities.has(normalized.toLowerCase())) {
        seenAmenities.add(normalized.toLowerCase());
        allAmenities.push(normalized);
      }
    });
  });

  const hasAmenity = (hotel: ComparableHotel, target: string) =>
    (hotel.amenities || []).some((a) => a.trim().toLowerCase() === target.toLowerCase());

  // Partition amenities into Shared (included in ALL selected properties) vs Differentiating
  const sharedAmenities = allAmenities.filter((am) =>
    hotels.every((hotel) => hasAmenity(hotel, am))
  );
  const uniqueAmenities = allAmenities.filter(
    (am) => !hotels.every((hotel) => hasAmenity(hotel, am))
  );

  return (
    <AnimatePresence>
      <motion.div
        key="hotel-comparison-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hotel-comparison-modal-title"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
            <div>
              <h2 id="hotel-comparison-modal-title" className="text-lg font-bold text-slate-900">
                Side-by-Side Hotel Comparison
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                Comparing {hotels.length} properties · {nightsCount} night{nightsCount > 1 ? 's' : ''} · {roomsCount} room{roomsCount > 1 ? 's' : ''}
              </p>
            </div>
            <button
              type="button"
              id="close-hotel-comparison-btn"
              onClick={onClose}
              aria-label="Close comparison modal"
              className="w-10 h-10 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Decision Highlights Bar: Price Differences & Shared Amenities */}
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
            <div className="flex items-start gap-2.5 text-xs">
              <DollarSign className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold text-slate-900">
                  {nightlySpread > 0 ? (
                    <>
                      Price Difference:{' '}
                      <span className="font-mono text-emerald-700 tabular-nums">
                        Save {currencyCode} {formatConverted(nightlySpread)}/night
                      </span>{' '}
                      <span className="font-mono text-slate-600 tabular-nums">
                        ({currencyCode} {formatConverted(staySpread)} total stay)
                      </span>
                    </>
                  ) : (
                    'All selected hotels share the same nightly rate'
                  )}
                </p>
                <p className="text-slate-600 mt-0.5">
                  Lowest nightly rate at <span className="font-semibold text-slate-900">{bestValueHotel.name}</span> ({currencyCode} {formatConverted(bestValueHotel.price)}/night).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-[#003580] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold text-slate-900">
                  Shared Amenities ({sharedAmenities.length} included in all {hotels.length})
                </p>
                <p className="text-slate-600 mt-0.5">
                  {sharedAmenities.length > 0
                    ? sharedAmenities.join(' · ')
                    : 'No identical amenities across every selected property — review unique perks below.'}
                </p>
              </div>
            </div>
          </div>

          {/* Scrollable Comparison Table */}
          <div className="flex-1 overflow-auto p-6">
            <table className="w-full border-collapse text-left min-w-[640px]">
              <thead>
                <tr className="align-top border-b border-slate-200">
                  <th className="w-48 py-3 pr-4 text-xs font-semibold text-slate-500">
                    Property
                  </th>
                  {hotels.map((hotel) => (
                    <th key={hotel.id} className="py-3 px-4 min-w-[220px] font-normal">
                      <div className="space-y-3">
                        <div className="relative h-32 w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                          <img
                            src={hotel.image}
                            alt={hotel.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="%230f172a"/><text x="50%" y="52%" fill="%2338bdf8" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">SOVEREIGN STAY</text></svg>';
                            }}
                            className="w-full h-full object-cover"
                          />
                          {hotels.length > 2 && (
                            <button
                              type="button"
                              onClick={() => onRemoveHotel(hotel.id)}
                              aria-label={`Remove ${hotel.name} from comparison`}
                              className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#003580] leading-snug">
                            {hotel.name}
                          </h3>
                          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                            <span>{hotel.location}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectStay(hotel)}
                          className="w-full px-3 py-2 bg-[#006ce4] hover:bg-[#0052ad] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <span>Select Stay</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 text-sm">
                {/* Price & Difference Row */}
                <tr>
                  <td className="py-4 pr-4 font-semibold text-slate-700 align-top">
                    <div>Price &amp; Difference</div>
                    <span className="text-xs font-normal text-slate-500">
                      Compared against lowest rate
                    </span>
                  </td>
                  {hotels.map((hotel) => {
                    const isBestPrice = hotel.price === lowestPrice;
                    const nightlyDiff = hotel.price - lowestPrice;
                    const estimatedTotal = hotel.price * nightsCount * roomsCount;
                    const stayDiff = nightlyDiff * nightsCount * roomsCount;

                    return (
                      <td
                        key={`price-${hotel.id}`}
                        className={`py-4 px-4 align-top ${
                          isBestPrice ? 'bg-emerald-50/40' : ''
                        }`}
                      >
                        <div className="font-mono font-bold text-base text-slate-900 tabular-nums">
                          {currencyCode} {formatConverted(hotel.price)}
                          <span className="text-xs font-normal text-slate-500"> / night</span>
                        </div>
                        <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                          Est. {currencyCode} {formatConverted(estimatedTotal)} total stay
                        </div>
                        {isBestPrice ? (
                          <div className="text-xs font-semibold text-emerald-700 mt-1.5 inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Lowest Rate{nightlySpread > 0 ? ` · Save ${currencyCode} ${formatConverted(nightlySpread)}/night` : ''}
                          </div>
                        ) : (
                          <div className="text-xs font-mono font-semibold text-amber-800 mt-1.5 tabular-nums">
                            +{currencyCode} {formatConverted(nightlyDiff)}/night (+{currencyCode} {formatConverted(stayDiff)} stay)
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Rating Row */}
                <tr>
                  <td className="py-4 pr-4 font-semibold text-slate-700 align-top">
                    Guest Rating
                  </td>
                  {hotels.map((hotel) => {
                    const isTopRating = hotel.rating === highestRating;
                    return (
                      <td key={`rating-${hotel.id}`} className="py-4 px-4 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {hotel.rating.toFixed(1)}
                          </span>
                          <div className="flex items-center" aria-label={`${hotel.stars || 5} stars`}>
                            {[...Array(hotel.stars || 5)].map((_, idx) => (
                              <Star
                                key={`cmp-star-${hotel.id}-${idx}`}
                                className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {hotel.reviews.toLocaleString()} verified reviews
                        </div>
                        {isTopRating && (
                          <div className="text-xs font-semibold text-[#003580] mt-1">
                            Highest guest score
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Distance from Center Row */}
                <tr>
                  <td className="py-4 pr-4 font-semibold text-slate-700 align-top">
                    Distance from Center
                  </td>
                  {hotels.map((hotel) => {
                    const dist = hotel.distanceFromCenterKm ?? 1.5;
                    const isClosest = dist === closestDistance;
                    return (
                      <td key={`dist-${hotel.id}`} className="py-4 px-4 align-top">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {dist.toFixed(1)} km from city center
                        </div>
                        {isClosest && (
                          <div className="text-xs font-semibold text-emerald-700 mt-1">
                            Closest to center
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Shared Amenities Section (Guaranteed in all selected hotels) */}
                {sharedAmenities.length > 0 && (
                  <>
                    <tr className="bg-emerald-50/70">
                      <td
                        colSpan={hotels.length + 1}
                        className="py-2.5 px-2 text-xs font-bold text-emerald-900"
                      >
                        Shared Amenities — Included in all {hotels.length} selected hotels ({sharedAmenities.length})
                      </td>
                    </tr>
                    {sharedAmenities.map((amenity) => (
                      <tr key={`shared-${amenity}`} className="bg-emerald-50/25">
                        <td className="py-2.5 pr-4 text-xs font-semibold text-slate-800">
                          {amenity}
                        </td>
                        {hotels.map((hotel) => (
                          <td key={`${hotel.id}-shared-${amenity}`} className="py-2.5 px-4">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                              Shared · Included
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </>
                )}

                {/* Differentiating Amenities Section (Unique perks between properties) */}
                {uniqueAmenities.length > 0 && (
                  <>
                    <tr className="bg-slate-50">
                      <td
                        colSpan={hotels.length + 1}
                        className="py-2.5 px-2 text-xs font-bold text-slate-700"
                      >
                        Unique &amp; Differentiating Features ({uniqueAmenities.length})
                      </td>
                    </tr>
                    {uniqueAmenities.map((amenity) => (
                      <tr key={`unique-${amenity}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-4 text-xs font-medium text-slate-700">
                          {amenity}
                        </td>
                        {hotels.map((hotel) => {
                          const included = hasAmenity(hotel, amenity);
                          return (
                            <td
                              key={`${hotel.id}-unique-${amenity}`}
                              className={`py-2.5 px-4 ${included ? 'bg-blue-50/35' : ''}`}
                            >
                              {included ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003580]">
                                  <Check className="w-4 h-4 text-[#003580] shrink-0" aria-hidden="true" />
                                  Exclusive Included
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                  <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  Not listed
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs text-slate-500">
              Select any hotel column above to configure dining packages and payment.
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Close Comparison
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
