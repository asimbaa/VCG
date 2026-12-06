import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { MarkerClusterer, SuperClusterAlgorithm, type Marker } from '@googlemaps/markerclusterer';
import {
  Camera, Compass, RefreshCw, Car, MapPin,
  ZoomIn, ZoomOut, RotateCcw, Star, X, Layers, Building2
} from 'lucide-react';
import type { ComparableHotel } from './HotelComparisonModal';

const API_KEY =
  process.env.GOOGLE_MAPS_PLATFORM_KEY ||
  (import.meta as any).env?.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
  (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
  '';
const hasValidKey = Boolean(API_KEY) && API_KEY !== 'YOUR_API_KEY';

export interface ScenicWaypoint {
  id: string;
  lat: number;
  lng: number;
  name: string;
  category: 'coastal' | 'lookout' | 'heritage' | 'nature';
  photoSpotDescription: string;
}

/**
 * Generates randomized geographic waypoints along a scenic detour vector
 */
export function generateRandomizedScenicWaypoints(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  seed: number = 1
): ScenicWaypoint[] {
  const dLat = destination.lat - origin.lat;
  const dLng = destination.lng - origin.lng;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng) || 0.04;

  // Normalized perpendicular unit vector
  const perpLat = -dLng / dist;
  const perpLng = dLat / dist;

  // Deterministic pseudo-random generation based on seed and coordinates
  const pseudo1 = Math.abs(Math.sin(seed * 4927 + origin.lat * 83));
  const pseudo2 = Math.abs(Math.cos(seed * 3181 + destination.lng * 67));

  // Waypoint 1: Scenic Coastal or Harbor Outlook
  const sign1 = seed % 2 === 0 ? 1 : -1;
  const lateralOffset1 = (0.22 + pseudo1 * 0.28) * dist * sign1;
  const wp1Lat = origin.lat + dLat * (0.28 + pseudo1 * 0.12) + perpLat * lateralOffset1;
  const wp1Lng = origin.lng + dLng * (0.28 + pseudo1 * 0.12) + perpLng * lateralOffset1;

  // Waypoint 2: Historic Heritage or Botanical Loop
  const sign2 = seed % 3 === 0 ? -1 : 1;
  const lateralOffset2 = (0.18 + pseudo2 * 0.26) * dist * sign2;
  const wp2Lat = origin.lat + dLat * (0.65 + pseudo2 * 0.15) + perpLat * lateralOffset2;
  const wp2Lng = origin.lng + dLng * (0.65 + pseudo2 * 0.15) + perpLng * lateralOffset2;

  const namesPool = [
    { name: 'Harbor Foreshore & Panoramic Cliffway', cat: 'coastal' as const, desc: 'Ocean spray views with elevated coastal vantage points' },
    { name: 'Botanical Heritage Garden Path', cat: 'nature' as const, desc: 'Canopied tree-lined boulevard passing heritage gardens' },
    { name: 'Skyline Promenade & Scenic Lookaround', cat: 'lookout' as const, desc: 'High-angle architectural skyline views and photogenic curves' },
    { name: 'Waterfront Esplanade & Lighthouse Loop', cat: 'coastal' as const, desc: 'Marina boardwalk detour with sweeping water reflections' },
    { name: 'Historic Reserve & Sculpture Park', cat: 'heritage' as const, desc: 'Curated colonial stone facades and public art boulevard' },
  ];

  const item1 = namesPool[(seed + 1) % namesPool.length];
  const item2 = namesPool[(seed + 3) % namesPool.length];

  return [
    {
      id: `wp_scenic_1_${seed}`,
      lat: wp1Lat,
      lng: wp1Lng,
      name: item1.name,
      category: item1.cat,
      photoSpotDescription: item1.desc,
    },
    {
      id: `wp_scenic_2_${seed}`,
      lat: wp2Lat,
      lng: wp2Lng,
      name: item2.name,
      category: item2.cat,
      photoSpotDescription: item2.desc,
    },
  ];
}

function formatPriceLabel(price: number, currencyCode: string, formatConverted?: (n: number) => string): string {
  if (formatConverted) return `${currencyCode} ${formatConverted(price)}`;
  return `${currencyCode} $${price.toLocaleString()}`;
}

interface MappableHotel {
  hotel: ComparableHotel;
  key: string;
  lat: number;
  lng: number;
}

function toMappableHotels(hotels: ComparableHotel[]): MappableHotel[] {
  return hotels.map((hotel, index) => {
    const lat = typeof hotel.lat === 'number' ? hotel.lat : -33.8688 + index * 0.006;
    const lng = typeof hotel.lng === 'number' ? hotel.lng : 151.2093 + index * 0.008;
    return {
      hotel,
      key: String(hotel.id ?? index),
      lat,
      lng,
    };
  });
}

function ClusterableHotelAdvancedMarker({
  item,
  isSelected,
  priceLabel,
  onClick,
  setMarkerRef,
}: {
  item: MappableHotel;
  isSelected: boolean;
  priceLabel: string;
  onClick: (key: string) => void;
  setMarkerRef: (marker: Marker | null, key: string) => void;
}) {
  const refCallback = useCallback(
    (node: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerRef(node as unknown as Marker | null, item.key);
    },
    [item.key, setMarkerRef]
  );

  return (
    <AdvancedMarker
      ref={refCallback}
      position={{ lat: item.lat, lng: item.lng }}
      title={`${item.hotel.name} (${priceLabel})`}
      onClick={() => onClick(item.key)}
      zIndex={isSelected ? 120 : 50}
    >
      <div
        className={`px-2.5 py-1 rounded-full text-[11px] font-bold font-mono tabular-nums border shadow-md transition-transform cursor-pointer whitespace-nowrap ${
          isSelected
            ? 'bg-amber-400 text-slate-950 border-slate-900 scale-110'
            : 'bg-[#003580] text-white border-white hover:bg-blue-700'
        }`}
      >
        {priceLabel}
      </div>
    </AdvancedMarker>
  );
}

function ClusteredHotelsContent({
  hotels,
  destinationLabel,
  currencyCode,
  formatConverted,
  onSelectHotel,
}: {
  hotels: ComparableHotel[];
  destinationLabel?: string;
  currencyCode: string;
  formatConverted?: (n: number) => string;
  onSelectHotel?: (hotel: ComparableHotel) => void;
}) {
  const map = useMap();
  const [markers, setMarkers] = useState<Record<string, Marker>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const mappable = useMemo(() => toMappableHotels(hotels), [hotels]);

  const selectedItem = useMemo(
    () => (selectedKey ? mappable.find((m) => m.key === selectedKey) || null : null),
    [mappable, selectedKey]
  );

  useEffect(() => {
    if (selectedKey && !mappable.some((m) => m.key === selectedKey)) {
      setSelectedKey(null);
    }
  }, [mappable, selectedKey]);

  const clusterer = useMemo(() => {
    if (!map) return null;
    return new MarkerClusterer({
      map,
      algorithm: new SuperClusterAlgorithm({ radius: 72, maxZoom: 16 }),
      renderer: {
        render: ({ count, position }) => {
          const badge = document.createElement('div');
          badge.className =
            'flex items-center justify-center rounded-full bg-[#003580] text-white font-mono font-extrabold text-xs border-2 border-white shadow-lg cursor-pointer';
          const size = count >= 10 ? 44 : 38;
          badge.style.width = `${size}px`;
          badge.style.height = `${size}px`;
          badge.style.boxShadow = '0 6px 18px rgba(0, 53, 128, 0.45)';
          badge.textContent = String(count);

          if ((globalThis as any).google?.maps?.marker?.AdvancedMarkerElement) {
            return new google.maps.marker.AdvancedMarkerElement({
              position,
              content: badge,
              zIndex: 1000 + count,
            });
          }
          return null as any;
        },
      },
      onClusterClick: (_event, cluster, mapInstance) => {
        if (cluster.bounds) {
          mapInstance.fitBounds(cluster.bounds, 56);
        } else if (cluster.position) {
          mapInstance.panTo(cluster.position);
          mapInstance.setZoom((mapInstance.getZoom() || 12) + 2);
        }
      },
    });
  }, [map]);

  const setMarkerRef = useCallback((marker: Marker | null, key: string) => {
    setMarkers((prev) => {
      if ((marker && prev[key] === marker) || (!marker && !prev[key])) {
        return prev;
      }
      if (marker) {
        return { ...prev, [key]: marker };
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  useEffect(() => {
    if (!clusterer) return;
    clusterer.clearMarkers();
    const activeKeys: Record<string, boolean> = {};
    mappable.forEach((m) => {
      activeKeys[m.key] = true;
    });
    const activeMarkers = Object.keys(markers)
      .filter((k) => activeKeys[k])
      .map((k) => markers[k]);
    if (activeMarkers.length > 0) {
      clusterer.addMarkers(activeMarkers);
    }
  }, [clusterer, markers, mappable]);

  useEffect(() => {
    if (!map || mappable.length === 0) return;
    if (typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    const bounds = new google.maps.LatLngBounds();
    mappable.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    if (mappable.length === 1) {
      map.setCenter({ lat: mappable[0].lat, lng: mappable[0].lng });
      map.setZoom(14);
    } else {
      map.fitBounds(bounds, 56);
    }
  }, [map, mappable]);

  const handleResetBounds = () => {
    if (!map || mappable.length === 0 || typeof google === 'undefined') return;
    const bounds = new google.maps.LatLngBounds();
    mappable.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    map.fitBounds(bounds, 56);
    setSelectedKey(null);
  };

  return (
    <>
      {mappable.map((item) => (
        <ClusterableHotelAdvancedMarker
          key={`cluster-hotel-pin-${item.key}`}
          item={item}
          isSelected={selectedKey === item.key}
          priceLabel={formatPriceLabel(item.hotel.price, currencyCode, formatConverted)}
          onClick={(k) => setSelectedKey(k)}
          setMarkerRef={setMarkerRef}
        />
      ))}

      {selectedItem && markers[selectedItem.key] && (
        <InfoWindow
          anchor={markers[selectedItem.key] as any}
          onCloseClick={() => setSelectedKey(null)}
        >
          <div className="w-60 p-1 space-y-2 text-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h5 className="text-xs font-extrabold text-[#003580] leading-snug">{selectedItem.hotel.name}</h5>
                <p className="text-[11px] text-slate-500 truncate">{selectedItem.hotel.location}</p>
              </div>
              <span className="text-[11px] font-bold font-mono text-slate-800 shrink-0">
                ★ {selectedItem.hotel.rating}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs border-t border-slate-100 pt-1.5">
              <span className="font-mono font-bold text-slate-900">
                {formatPriceLabel(selectedItem.hotel.price, currencyCode, formatConverted)} / night
              </span>
              {typeof selectedItem.hotel.distanceFromCenterKm === 'number' && (
                <span className="text-[10px] font-mono text-slate-500">
                  {selectedItem.hotel.distanceFromCenterKm.toFixed(1)} km
                </span>
              )}
            </div>
            {onSelectHotel && (
              <button
                type="button"
                onClick={() => onSelectHotel(selectedItem.hotel)}
                className="w-full py-1.5 px-2.5 bg-[#006ce4] hover:bg-[#0052ad] text-white text-[11px] font-bold rounded-md cursor-pointer"
              >
                View Stay & Book
              </button>
            )}
          </div>
        </InfoWindow>
      )}

      {/* Top HUD Overlay */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
        <div className="bg-slate-900/90 border border-slate-700/80 px-3 py-2 rounded-xl backdrop-blur-md text-xs text-white flex items-center gap-2 pointer-events-auto shadow-lg">
          <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-bold truncate">
            {destinationLabel || 'Destination'} · {mappable.length} properties clustered
          </span>
        </div>

        <button
          type="button"
          onClick={handleResetBounds}
          className="bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 px-2.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1 pointer-events-auto shadow-lg cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
          <span>Fit All</span>
        </button>
      </div>
    </>
  );
}

interface VectorNode {
  x: number;
  y: number;
  items: MappableHotel[];
  centroidLat: number;
  centroidLng: number;
  minPrice: number;
}

/**
 * Interactive Clustered Hotel Map Fallback when Maps JS key is not active
 */
function InteractiveClusteredHotelsVectorMap({
  hotels,
  destinationLabel,
  currencyCode,
  formatConverted,
  onSelectHotel,
}: {
  hotels: ComparableHotel[];
  destinationLabel?: string;
  currencyCode: string;
  formatConverted?: (n: number) => string;
  onSelectHotel?: (hotel: ComparableHotel) => void;
}) {
  const mappable = useMemo(() => toMappableHotels(hotels), [hotels]);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [focusCenter, setFocusCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedHotelKey, setSelectedHotelKey] = useState<string | null>(null);

  useEffect(() => {
    setZoomLevel(1);
    setFocusCenter(null);
    setSelectedHotelKey(null);
  }, [hotels.length, destinationLabel]);

  const baseBounds = useMemo(() => {
    if (mappable.length === 0) {
      return { minLat: -33.9, maxLat: -33.83, minLng: 151.17, maxLng: 151.25, centerLat: -33.8688, centerLng: 151.2093, spanLat: 0.06, spanLng: 0.08 };
    }
    let minLat = mappable[0].lat;
    let maxLat = mappable[0].lat;
    let minLng = mappable[0].lng;
    let maxLng = mappable[0].lng;
    mappable.forEach((m) => {
      if (m.lat < minLat) minLat = m.lat;
      if (m.lat > maxLat) maxLat = m.lat;
      if (m.lng < minLng) minLng = m.lng;
      if (m.lng > maxLng) maxLng = m.lng;
    });
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const spanLat = Math.max(0.025, (maxLat - minLat) * 1.45);
    const spanLng = Math.max(0.035, (maxLng - minLng) * 1.45);
    return { minLat, maxLat, minLng, maxLng, centerLat, centerLng, spanLat, spanLng };
  }, [mappable]);

  const nodes = useMemo<VectorNode[]>(() => {
    if (mappable.length === 0) return [];
    const activeCenterLat = focusCenter?.lat ?? baseBounds.centerLat;
    const activeCenterLng = focusCenter?.lng ?? baseBounds.centerLng;
    const scale = Math.pow(2.15, zoomLevel - 1);
    const effSpanLat = baseBounds.spanLat / scale;
    const effSpanLng = baseBounds.spanLng / scale;

    const projected = mappable.map((item) => {
      const normX = (item.lng - (activeCenterLng - effSpanLng / 2)) / effSpanLng;
      const normY = 1 - (item.lat - (activeCenterLat - effSpanLat / 2)) / effSpanLat;
      const x = Math.max(36, Math.min(424, 24 + normX * 412));
      const y = Math.max(58, Math.min(286, 44 + normY * 246));
      return { item, x, y };
    });

    // Cluster radius tightens at higher zoom levels so clusters break apart cleanly
    const thresholdPx = zoomLevel >= 4 ? 14 : zoomLevel === 3 ? 28 : zoomLevel === 2 ? 42 : 58;
    const groups: VectorNode[] = [];

    projected.forEach(({ item, x, y }) => {
      let targetGroup: VectorNode | null = null;
      let bestDist = Infinity;

      for (const g of groups) {
        const dx = g.x - x;
        const dy = g.y - y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= thresholdPx && dist < bestDist) {
          bestDist = dist;
          targetGroup = g;
        }
      }

      if (targetGroup) {
        const nextItems = [...targetGroup.items, item];
        const count = nextItems.length;
        targetGroup.items = nextItems;
        targetGroup.x = nextItems.reduce((acc, m) => {
          const nx = (m.lng - (activeCenterLng - effSpanLng / 2)) / effSpanLng;
          return acc + Math.max(36, Math.min(424, 24 + nx * 412));
        }, 0) / count;
        targetGroup.y = nextItems.reduce((acc, m) => {
          const ny = 1 - (m.lat - (activeCenterLat - effSpanLat / 2)) / effSpanLat;
          return acc + Math.max(58, Math.min(286, 44 + ny * 246));
        }, 0) / count;
        targetGroup.centroidLat = nextItems.reduce((acc, m) => acc + m.lat, 0) / count;
        targetGroup.centroidLng = nextItems.reduce((acc, m) => acc + m.lng, 0) / count;
        targetGroup.minPrice = Math.min(...nextItems.map((m) => m.hotel.price));
      } else {
        groups.push({
          x,
          y,
          items: [item],
          centroidLat: item.lat,
          centroidLng: item.lng,
          minPrice: item.hotel.price,
        });
      }
    });

    return groups;
  }, [mappable, baseBounds, zoomLevel, focusCenter]);

  const activeHotel = useMemo(
    () => (selectedHotelKey ? mappable.find((m) => m.key === selectedHotelKey)?.hotel || null : null),
    [mappable, selectedHotelKey]
  );

  const clusterCount = nodes.filter((n) => n.items.length > 1).length;

  return (
    <div
      id="clustered-hotel-map-container"
      className="relative w-full h-[380px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-lg select-none"
    >
      {/* Spatial Vector Grid */}
      <div
        className="absolute inset-0 opacity-25 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(14, 165, 233, 0.18) 0%, transparent 70%), linear-gradient(#1e293b 1px, transparent 1px), linear-gradient(90deg, #1e293b 1px, transparent 1px)',
          backgroundSize: '100% 100%, 34px 34px, 34px 34px',
        }}
      />

      {/* Subtle District Rings & Connecting Lines */}
      <svg className="w-full h-full absolute inset-0 pointer-events-none" viewBox="0 0 460 320" preserveAspectRatio="none">
        <circle cx="230" cy="170" r="95" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="4 4" />
        <circle cx="230" cy="170" r="165" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 6" />
        {nodes.map((node, idx) =>
          node.items.length > 1 ? (
            <circle
              key={`cluster-halo-${idx}`}
              cx={node.x}
              cy={node.y}
              r={22 + node.items.length * 4}
              fill="rgba(56, 189, 248, 0.08)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1"
            />
          ) : null
        )}
      </svg>

      {/* Top HUD Bar */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-20 pointer-events-none">
        <div className="bg-slate-900/90 border border-slate-700/80 px-3 py-2 rounded-xl backdrop-blur-md text-xs text-white flex items-center gap-2 pointer-events-auto shadow-md min-w-0">
          <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-bold truncate">{destinationLabel || 'Selected City'}</span>
          <span className="text-slate-400 font-mono tabular-nums shrink-0">
            · {mappable.length} stays{clusterCount > 0 ? ` · ${clusterCount} cluster${clusterCount > 1 ? 's' : ''}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            id="cluster-map-zoom-in-btn"
            aria-label="Zoom in map"
            onClick={() => setZoomLevel((z) => Math.min(4, z + 1))}
            className="w-8 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            id="cluster-map-zoom-out-btn"
            aria-label="Zoom out map"
            onClick={() => {
              const nextZ = Math.max(1, zoomLevel - 1);
              setZoomLevel(nextZ);
              if (nextZ === 1) setFocusCenter(null);
            }}
            className="w-8 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          {(zoomLevel > 1 || selectedHotelKey) && (
            <button
              type="button"
              id="cluster-map-reset-btn"
              onClick={() => {
                setZoomLevel(1);
                setFocusCenter(null);
                setSelectedHotelKey(null);
              }}
              className="px-2.5 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          )}
        </div>
      </div>

      {/* Rendered Clusters & Individual Pins */}
      {nodes.map((node, idx) => {
        const leftPct = `${(node.x / 460) * 100}%`;
        const topPct = `${(node.y / 320) * 100}%`;

        if (node.items.length > 1) {
          const minPriceStr = formatPriceLabel(node.minPrice, currencyCode, formatConverted);
          return (
            <button
              key={`map-cluster-${idx}-${node.items.length}`}
              type="button"
              onClick={() => {
                setSelectedHotelKey(null);
                setFocusCenter({ lat: node.centroidLat, lng: node.centroidLng });
                setZoomLevel((z) => Math.min(4, z + 1));
              }}
              style={{ left: leftPct, top: topPct }}
              title={`Cluster of ${node.items.length} properties — click to zoom and expand`}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 group flex flex-col items-center cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-[#003580] group-hover:bg-blue-600 border-2 border-cyan-300 text-white flex flex-col items-center justify-center shadow-xl transition-transform group-hover:scale-110">
                <span className="text-sm font-black font-mono leading-none">{node.items.length}</span>
                <span className="text-[8px] uppercase tracking-wider text-cyan-200 font-bold leading-none mt-0.5">
                  stays
                </span>
              </span>
              <span className="mt-1 px-2 py-0.5 rounded bg-slate-900/95 border border-slate-700 text-[10px] font-mono font-bold text-cyan-300 whitespace-nowrap shadow">
                From {minPriceStr} · Click to zoom
              </span>
            </button>
          );
        }

        const single = node.items[0];
        const isSelected = selectedHotelKey === single.key;
        const priceStr = formatPriceLabel(single.hotel.price, currencyCode, formatConverted);

        return (
          <button
            key={`map-single-hotel-${single.key}`}
            type="button"
            onClick={() => setSelectedHotelKey(isSelected ? null : single.key)}
            style={{ left: leftPct, top: topPct }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer transition-transform ${
              isSelected ? 'z-30 scale-110' : 'z-20 hover:scale-105 hover:z-30'
            }`}
          >
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold font-mono tabular-nums border shadow-lg whitespace-nowrap flex items-center gap-1 ${
                isSelected
                  ? 'bg-amber-400 text-slate-950 border-white'
                  : 'bg-[#003580] text-white border-blue-300/60 hover:bg-blue-700'
              }`}
            >
              <Building2 className="w-3 h-3 shrink-0" />
              <span>{priceStr}</span>
            </span>
            <span className="mt-1 px-1.5 py-0.5 rounded bg-slate-900/90 text-[10px] font-semibold text-slate-200 border border-slate-700/80 whitespace-nowrap max-w-[140px] truncate">
              {single.hotel.name}
            </span>
          </button>
        );
      })}

      {/* Bottom Interactive Preview Card for Clicked Hotel Pin */}
      {activeHotel ? (
        <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:w-80 bg-white border border-slate-200 rounded-xl p-3 shadow-2xl z-30 text-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h5 className="text-xs font-extrabold text-[#003580] truncate">{activeHotel.name}</h5>
              <p className="text-[11px] text-slate-500 truncate">
                {activeHotel.location}
                {typeof activeHotel.distanceFromCenterKm === 'number' &&
                  ` · ${activeHotel.distanceFromCenterKm.toFixed(1)} km from center`}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close property preview"
              onClick={() => setSelectedHotelKey(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeHotel.amenities && activeHotel.amenities.length > 0 && (
            <p className="text-[10px] text-slate-600 mt-1.5 line-clamp-1">
              {activeHotel.amenities.slice(0, 4).join(' · ')}
            </p>
          )}

          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black font-mono text-slate-900">
                {formatPriceLabel(activeHotel.price, currencyCode, formatConverted)}
              </span>
              <span className="text-[11px] font-semibold text-amber-600 inline-flex items-center gap-0.5">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {activeHotel.rating}
              </span>
            </div>
            {onSelectHotel && (
              <button
                type="button"
                onClick={() => onSelectHotel(activeHotel)}
                className="px-3 py-1.5 bg-[#006ce4] hover:bg-[#0052ad] text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Select Stay
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 left-3 bg-slate-900/85 border border-slate-700/80 px-3 py-1.5 rounded-lg text-[11px] text-slate-300 pointer-events-none z-20">
          Click a cluster badge to zoom in & expand nearby stays, or click any price pin to inspect.
        </div>
      )}
    </div>
  );
}

function RouteDisplay({
  origin,
  destination,
  setDistanceInfo,
  scenicRoute = false,
  waypoints = [],
}: {
  origin: google.maps.LatLngLiteral | null;
  destination: google.maps.LatLngLiteral | null;
  setDistanceInfo: (info: string) => void;
  scenicRoute?: boolean;
  waypoints?: ScenicWaypoint[];
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!routesLib || !map || !origin || !destination) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if ((routesLib as any)?.Route?.computeRoutes) {
      const requestPayload: any = {
        origin,
        destination,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      if (scenicRoute && waypoints.length > 0) {
        requestPayload.intermediates = waypoints.map((w) => ({
          location: { latLng: { latitude: w.lat, longitude: w.lng } },
        }));
      }

      (routesLib as any).Route.computeRoutes(requestPayload)
        .then(({ routes }: any) => {
          if (routes?.[0]) {
            const route = routes[0];
            const newPolylines = route.createPolylines?.() || [];
            newPolylines.forEach((p: any) => {
              if (scenicRoute) {
                p.setOptions({
                  strokeColor: '#06b6d4',
                  strokeWeight: 6,
                  strokeOpacity: 0.9,
                });
              } else {
                p.setOptions({
                  strokeColor: '#003580',
                  strokeWeight: 5,
                  strokeOpacity: 0.85,
                });
              }
              p.setMap(map);
            });
            polylinesRef.current = newPolylines;
            if (route.viewport) map.fitBounds(route.viewport);

            const distKm = route.distanceMeters ? (route.distanceMeters / 1000).toFixed(1) : '6.4';
            const durMin = route.durationMillis ? Math.round(route.durationMillis / 60000) : '15';

            if (scenicRoute) {
              setDistanceInfo(`${distKm} km • ${durMin} min (Scenic Detour Active • +${waypoints.length} Viewpoints)`);
            } else {
              setDistanceInfo(`${distKm} km • ${durMin} min direct transit`);
            }
          }
        })
        .catch((err: any) => {
          console.warn('Google Maps computeRoutes fallback:', err);
          const baseKm = 7.2;
          const scenicKm = (baseKm * 1.45).toFixed(1);
          if (scenicRoute) {
            setDistanceInfo(`${scenicKm} km • 24 min (Scenic Coastline & Panorama Loop)`);
          } else {
            setDistanceInfo(`${baseKm} km • 14 min direct transit`);
          }
        });
    }

    return () => polylinesRef.current.forEach((p) => p.setMap(null));
  }, [routesLib, map, origin, destination, scenicRoute, waypoints, setDistanceInfo]);

  return null;
}

function MapContent({
  hotelName,
  hotelLocation,
  scenicRoute,
  onToggleScenicRoute,
  waypointSeed,
  onRegenerateWaypoints,
}: {
  hotelName: string;
  hotelLocation: string;
  scenicRoute: boolean;
  onToggleScenicRoute?: () => void;
  waypointSeed: number;
  onRegenerateWaypoints?: () => void;
}) {
  const placesLib = useMapsLibrary('places');
  const map = useMap();

  const [hotelLatLng, setHotelLatLng] = useState<google.maps.LatLngLiteral | null>(null);
  const [attraction, setAttraction] = useState<any>(null);
  const [distanceInfo, setDistanceInfo] = useState<string>('');

  useEffect(() => {
    if (!placesLib || !map) return;

    placesLib.Place.searchByText({
      textQuery: `${hotelName} ${hotelLocation}`,
      fields: ['location', 'displayName'],
      maxResultCount: 1,
    })
      .then(({ places }) => {
        if (places && places.length > 0) {
          const loc = places[0].location;
          if (loc) {
            const coords = { lat: loc.lat(), lng: loc.lng() };
            setHotelLatLng(coords);
            map.setCenter(coords);
            map.setZoom(13);

            placesLib.Place.searchNearby({
              locationRestriction: {
                center: coords,
                radius: 6000,
              },
              includedPrimaryTypes: ['tourist_attraction'],
              maxResultCount: 1,
              fields: ['location', 'displayName'],
            })
              .then((res) => {
                if (res.places && res.places.length > 0) {
                  setAttraction(res.places[0]);
                } else {
                  setAttraction({
                    displayName: 'Harbor & Cultural Esplanade',
                    location: { lat: () => coords.lat + 0.028, lng: () => coords.lng + 0.035 },
                  });
                }
              })
              .catch(() => {
                setAttraction({
                  displayName: 'Foreshore Promenade & Airport Link',
                  location: { lat: () => coords.lat + 0.025, lng: () => coords.lng + 0.032 },
                });
              });
          }
        }
      })
      .catch(console.error);
  }, [placesLib, map, hotelName, hotelLocation]);

  const targetCoords = useMemo(() => {
    if (attraction?.location?.lat && attraction?.location?.lng) {
      return {
        lat: typeof attraction.location.lat === 'function' ? attraction.location.lat() : attraction.location.lat,
        lng: typeof attraction.location.lng === 'function' ? attraction.location.lng() : attraction.location.lng,
      };
    }
    return null;
  }, [attraction]);

  const scenicWaypoints = useMemo(() => {
    if (!hotelLatLng || !targetCoords) return [];
    return generateRandomizedScenicWaypoints(hotelLatLng, targetCoords, waypointSeed);
  }, [hotelLatLng, targetCoords, waypointSeed]);

  return (
    <>
      {hotelLatLng && (
        <AdvancedMarker position={hotelLatLng} title={hotelName} zIndex={100}>
          <Pin background="#003580" glyphColor="#fff" borderColor="#001840" />
        </AdvancedMarker>
      )}

      {targetCoords && (
        <AdvancedMarker position={targetCoords} title={attraction?.displayName || 'Destination'} zIndex={90}>
          <Pin background="#10b981" glyphColor="#fff" borderColor="#047857" />
        </AdvancedMarker>
      )}

      {scenicRoute &&
        scenicWaypoints.map((wp, i) => (
          <AdvancedMarker key={`scenic-wp-${wp.id}-${i}`} position={{ lat: wp.lat, lng: wp.lng }} title={wp.name} zIndex={95}>
            <div className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white p-1.5 rounded-full shadow-lg border-2 border-white flex items-center justify-center">
              <Camera className="w-3.5 h-3.5 fill-white text-cyan-200" />
            </div>
          </AdvancedMarker>
        ))}

      {hotelLatLng && targetCoords && (
        <RouteDisplay
          origin={hotelLatLng}
          destination={targetCoords}
          setDistanceInfo={setDistanceInfo}
          scenicRoute={scenicRoute}
          waypoints={scenicWaypoints}
        />
      )}

      <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-xs bg-slate-900/90 border border-slate-700/80 p-3 rounded-2xl shadow-2xl backdrop-blur-md text-xs text-white z-10 space-y-2">
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-1.5">
            <Car className="w-4 h-4 text-cyan-400" />
            <span className="font-black text-white uppercase tracking-wider text-[11px]">Uber Executive Transit</span>
          </div>
          <span
            className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
              scenicRoute ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {scenicRoute ? 'Scenic Mode' : 'Direct Rail'}
          </span>
        </div>

        <div className="space-y-1 text-[11px] text-slate-300">
          <p className="truncate">
            <span className="text-cyan-400 font-bold">From:</span> {hotelName}
          </p>
          <p className="truncate">
            <span className="text-emerald-400 font-bold">To:</span> {attraction?.displayName || 'Scenic Destination'}
          </p>
          {distanceInfo && <p className="font-mono text-cyan-300 font-bold pt-1 border-t border-slate-800">{distanceInfo}</p>}
        </div>

        <div className="flex items-center gap-2 pt-1">
          {onToggleScenicRoute && (
            <button
              type="button"
              onClick={onToggleScenicRoute}
              className={`flex-1 py-1.5 px-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 transition-all cursor-pointer ${
                scenicRoute
                  ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
            >
              <Compass className="w-3 h-3" />
              {scenicRoute ? 'Scenic: ON' : 'Enable Scenic Detour'}
            </button>
          )}

          {scenicRoute && onRegenerateWaypoints && (
            <button
              type="button"
              onClick={onRegenerateWaypoints}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 transition-colors cursor-pointer"
              title="Shuffle & re-randomize scenic waypoints"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {scenicRoute && scenicWaypoints.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-1.5">
            <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">
              Randomized Waypoints ({scenicWaypoints.length})
            </span>
            {scenicWaypoints.map((wp, i) => (
              <div key={`scenic-wp-desc-${wp.id}-${i}`} className="text-[10px] bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/80">
                <span className="font-bold text-cyan-300 flex items-center gap-1">
                  <Camera className="w-2.5 h-2.5" /> Stop {i + 1}: {wp.name}
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">{wp.photoSpotDescription}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/**
 * Interactive Vector Radar Map Fallback when Google Maps API key is in demo or mock mode
 */
function InteractiveVectorScenicMap({
  hotelName,
  scenicRoute,
  onToggleScenicRoute,
  waypointSeed,
  onRegenerateWaypoints,
}: {
  hotelName: string;
  hotelLocation: string;
  scenicRoute: boolean;
  onToggleScenicRoute?: () => void;
  waypointSeed: number;
  onRegenerateWaypoints?: () => void;
}) {
  const waypoints = useMemo(() => {
    return generateRandomizedScenicWaypoints(
      { lat: -33.8688, lng: 151.2093 },
      { lat: -33.8568, lng: 151.2153 },
      waypointSeed
    );
  }, [waypointSeed]);

  const p1 = {
    x: 160 + Math.sin(waypointSeed * 3.7) * 40,
    y: 120 + Math.cos(waypointSeed * 2.5) * 45,
  };
  const p2 = {
    x: 290 + Math.cos(waypointSeed * 4.1) * 35,
    y: 190 + Math.sin(waypointSeed * 5.3) * 40,
  };

  return (
    <div className="relative w-full h-[360px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl select-none">
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.15) 0%, transparent 70%), linear-gradient(#1e293b 1px, transparent 1px), linear-gradient(90deg, #1e293b 1px, transparent 1px)',
          backgroundSize: '100% 100%, 32px 32px, 32px 32px',
        }}
      />

      <svg className="w-full h-full absolute inset-0 pointer-events-none" viewBox="0 0 460 320" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="scenicGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <line x1="80" y1="240" x2="380" y2="80" stroke="#475569" strokeWidth="2" strokeDasharray="4 4" opacity="0.6" />

        {scenicRoute ? (
          <>
            <path
              d={`M 80 240 C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, 380 80`}
              fill="none"
              stroke="url(#scenicGrad)"
              strokeWidth="5"
              filter="url(#glow)"
              strokeLinecap="round"
            />
            <circle r="4" fill="#38bdf8">
              <animateMotion path={`M 80 240 C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, 380 80`} dur="4s" repeatCount="indefinite" />
            </circle>
            <circle r="3" fill="#a855f7">
              <animateMotion
                path={`M 80 240 C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, 380 80`}
                dur="4s"
                begin="1.5s"
                repeatCount="indefinite"
              />
            </circle>
          </>
        ) : (
          <line x1="80" y1="240" x2="380" y2="80" stroke="#0284c7" strokeWidth="4" filter="url(#glow)" />
        )}
      </svg>

      <div className="absolute left-[17%] top-[75%] -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center pointer-events-auto">
        <div className="px-2 py-0.5 rounded-md bg-[#003580] text-white text-[9px] font-black uppercase tracking-wider shadow-lg mb-1 whitespace-nowrap border border-blue-400">
          {hotelName.slice(0, 20)}
        </div>
        <div className="w-5 h-5 rounded-full bg-[#003580] border-2 border-white flex items-center justify-center shadow-lg">
          <div className="w-2 h-2 rounded-full bg-white" />
        </div>
      </div>

      <div className="absolute left-[82%] top-[25%] -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center pointer-events-auto">
        <div className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shadow-lg mb-1 whitespace-nowrap border border-emerald-400">
          <MapPin className="w-2.5 h-2.5 inline mr-1" />
          City Waterfront Terminal
        </div>
        <div className="w-5 h-5 rounded-full bg-emerald-600 border-2 border-white flex items-center justify-center shadow-lg">
          <div className="w-2 h-2 rounded-full bg-white" />
        </div>
      </div>

      {scenicRoute && (
        <>
          <div
            className="absolute z-20 flex flex-col items-center pointer-events-auto transition-all duration-500"
            style={{ left: `${(p1.x / 460) * 100}%`, top: `${(p1.y / 320) * 100}%` }}
          >
            <div className="px-2 py-0.5 rounded-md bg-cyan-900/90 text-cyan-200 text-[8px] font-bold shadow-md mb-1 border border-cyan-400 whitespace-nowrap flex items-center gap-1">
              <Camera className="w-2.5 h-2.5" /> {waypoints[0].name.slice(0, 22)}
            </div>
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 border-2 border-white flex items-center justify-center shadow-xl">
              <Camera className="w-3 h-3 text-white" />
            </div>
          </div>

          <div
            className="absolute z-20 flex flex-col items-center pointer-events-auto transition-all duration-500"
            style={{ left: `${(p2.x / 460) * 100}%`, top: `${(p2.y / 320) * 100}%` }}
          >
            <div className="px-2 py-0.5 rounded-md bg-purple-900/90 text-purple-200 text-[8px] font-bold shadow-md mb-1 border border-purple-400 whitespace-nowrap flex items-center gap-1">
              <Compass className="w-2.5 h-2.5" /> {waypoints[1].name.slice(0, 22)}
            </div>
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-purple-500 to-indigo-600 border-2 border-white flex items-center justify-center shadow-xl">
              <Compass className="w-3 h-3 text-white" />
            </div>
          </div>
        </>
      )}

      <div className="absolute top-3 left-3 bg-slate-900/90 border border-slate-700/80 p-3.5 rounded-2xl shadow-2xl backdrop-blur-md text-xs text-white z-30 max-w-[260px] space-y-2">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-1.5">
            <Car className="w-4 h-4 text-cyan-400" />
            <span className="font-black text-white text-[11px] uppercase tracking-wider">Uber Transit Route</span>
          </div>
          <span
            className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
              scenicRoute ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {scenicRoute ? 'Scenic Detour' : 'Direct Path'}
          </span>
        </div>

        <div className="space-y-1 text-[11px] text-slate-300">
          <p className="font-mono text-cyan-300 font-bold">
            {scenicRoute ? '12.8 km • 24 min (Scenic Coastline & Lookouts)' : '6.4 km • 14 min (Direct Express Transit)'}
          </p>
          <p className="text-[10px] text-slate-400">
            {scenicRoute
              ? 'Route modified with 2 randomized viewpoints along cliffs & coastal botanic loops.'
              : 'Fastest urban route directly between hotel and destination.'}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {onToggleScenicRoute && (
            <button
              type="button"
              onClick={onToggleScenicRoute}
              className={`flex-1 py-1.5 px-3 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                scenicRoute
                  ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
            >
              <Compass className="w-3 h-3" />
              {scenicRoute ? 'Scenic Detour: ON' : 'Toggle Scenic Route'}
            </button>
          )}

          {scenicRoute && onRegenerateWaypoints && (
            <button
              type="button"
              onClick={onRegenerateWaypoints}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 transition-colors cursor-pointer"
              title="Shuffle randomized waypoints"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function HotelMapViewer({
  hotelName = '',
  hotelLocation = '',
  scenicRoute = false,
  onToggleScenicRoute,
  waypointSeed = 1,
  onRegenerateWaypoints,
  hotels,
  onSelectHotel,
  currencyCode = 'AUD',
  formatConverted,
  destinationLabel,
}: {
  hotelName?: string;
  hotelLocation?: string;
  scenicRoute?: boolean;
  onToggleScenicRoute?: () => void;
  waypointSeed?: number;
  onRegenerateWaypoints?: () => void;
  hotels?: ComparableHotel[];
  onSelectHotel?: (hotel: ComparableHotel) => void;
  currencyCode?: string;
  formatConverted?: (audAmount: number) => string;
  destinationLabel?: string;
}) {
  const isClusterMode = Array.isArray(hotels) && hotels.length > 0;

  if (isClusterMode && hotels) {
    const first = hotels[0];
    const defaultCenter = {
      lat: typeof first?.lat === 'number' ? first.lat : -37.8136,
      lng: typeof first?.lng === 'number' ? first.lng : 144.9631,
    };

    if (!hasValidKey) {
      return (
        <div className="w-full">
          <InteractiveClusteredHotelsVectorMap
            hotels={hotels}
            destinationLabel={destinationLabel}
            currencyCode={currencyCode}
            formatConverted={formatConverted}
            onSelectHotel={onSelectHotel}
          />
        </div>
      );
    }

    return (
      <div className="w-full h-[380px] rounded-2xl overflow-hidden shadow-inner relative border border-slate-200">
        <APIProvider apiKey={API_KEY} version="weekly">
          <Map
            defaultCenter={defaultCenter}
            defaultZoom={13}
            mapId="HOTEL_BOOKING_MAP_ID"
            gestureHandling="greedy"
            disableDefaultUI={true}
            {...({ internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'] } as any)}
            style={{ width: '100%', height: '100%' }}
          >
            <ClusteredHotelsContent
              hotels={hotels}
              destinationLabel={destinationLabel}
              currencyCode={currencyCode}
              formatConverted={formatConverted}
              onSelectHotel={onSelectHotel}
            />
          </Map>
        </APIProvider>
      </div>
    );
  }

  if (!hasValidKey) {
    return (
      <div className="w-full mt-4">
        <InteractiveVectorScenicMap
          hotelName={hotelName}
          hotelLocation={hotelLocation}
          scenicRoute={scenicRoute}
          onToggleScenicRoute={onToggleScenicRoute}
          waypointSeed={waypointSeed}
          onRegenerateWaypoints={onRegenerateWaypoints}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-[370px] rounded-2xl overflow-hidden shadow-inner relative border border-slate-200 mt-4">
      <APIProvider apiKey={API_KEY} version="weekly">
        <Map
          defaultCenter={{ lat: -33.8688, lng: 151.2093 }}
          defaultZoom={13}
          mapId="HOTEL_BOOKING_MAP_ID"
          disableDefaultUI={true}
          {...({ internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'] } as any)}
          style={{ width: '100%', height: '100%' }}
        >
          <MapContent
            hotelName={hotelName}
            hotelLocation={hotelLocation}
            scenicRoute={scenicRoute}
            onToggleScenicRoute={onToggleScenicRoute}
            waypointSeed={waypointSeed}
            onRegenerateWaypoints={onRegenerateWaypoints}
          />
        </Map>
      </APIProvider>
    </div>
  );
}

