'use client';

import { inkOn } from '@/lib/theme';
import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import type maplibregl from 'maplibre-gl';
import { useMapLibrary } from './use_map_library';
import type { CountryFitnessData } from '@/types/fitness_data';
import { EUROPE_TOTALS } from '@/types/fitness_data';
import { COUNTRY_CENTROIDS } from './country_centroids';

export type MetricType = 'penetration' | 'market' | 'members' | 'growth';

interface EuropeMapProps {
  data: CountryFitnessData[];
  onCountrySelect?: (country: CountryFitnessData) => void;
  /** Called when the metric selector changes, so the page can retitle the map */
  onMetricChange?: (metric: MetricType) => void;
  /** Classes for the map canvas (height); defaults to the original fixed height */
  containerClassName?: string;
}


// Metric configurations
const METRIC_CONFIG: Record<MetricType, {
  label: string;
  getValue: (d: CountryFitnessData) => number;
  getColor: (value: number) => string;
  format: (value: number) => string;
  legendMin: string;
  legendMid: string;
  legendMax: string;
  colorScale: string[];
}> = {
  penetration: {
    label: 'Gym Penetration Rate',
    getValue: (d) => d.penetration_rate,
    getColor: (rate) => {
      if (rate >= 20) return '#1e3d52'; // petrol-800
      if (rate >= 17) return '#24475d'; // petrol-700
      if (rate >= 14) return '#2b5069'; // petrol-600
      if (rate >= 11) return '#3d6a85'; // petrol-500
      if (rate >= 8) return '#6489a3';  // petrol-400
      if (rate >= 5) return '#94b2c6';  // petrol-300
      return '#e0e9ef'; // petrol-100
    },
    format: (v) => `${v}%`,
    legendMin: '<5%',
    legendMid: `${EUROPE_TOTALS.average_penetration}% avg`,
    legendMax: '22%+',
    colorScale: ['#e0e9ef', '#94b2c6', '#6489a3', '#3d6a85', '#2b5069', '#24475d', '#1e3d52'],
  },
  market: {
    label: 'Market Size (EUR)',
    getValue: (d) => d.market_size_eur,
    getColor: (size) => {
      if (size >= 5000000000) return '#065f46'; // emerald-800
      if (size >= 2000000000) return '#047857'; // emerald-700
      if (size >= 1000000000) return '#059669'; // emerald-600
      if (size >= 500000000) return '#10b981';  // emerald-500
      if (size >= 200000000) return '#34d399';  // emerald-400
      if (size >= 100000000) return '#6ee7b7';  // emerald-300
      return '#d1fae5'; // emerald-100
    },
    format: (v) => v >= 1000000000 ? `€${(v / 1000000000).toFixed(1)}B` : `€${(v / 1000000).toFixed(0)}M`,
    legendMin: '<€100M',
    legendMid: '€1B',
    legendMax: '€5B+',
    colorScale: ['#d1fae5', '#6ee7b7', '#34d399', '#10b981', '#059669', '#047857', '#065f46'],
  },
  members: {
    label: 'Total Members',
    getValue: (d) => d.members_millions,
    getColor: (members) => {
      if (members >= 10) return '#7c2d12';  // orange-800
      if (members >= 7) return '#9a3412';   // orange-700
      if (members >= 5) return '#c2410c';   // orange-600
      if (members >= 3) return '#ea580c';   // orange-500
      if (members >= 1.5) return '#f97316'; // orange-400
      if (members >= 0.5) return '#fdba74'; // orange-300
      return '#ffedd5'; // orange-100
    },
    format: (v) => `${v.toFixed(1)}M`,
    legendMin: '<0.5M',
    legendMid: '3M',
    legendMax: '10M+',
    colorScale: ['#ffedd5', '#fdba74', '#f97316', '#ea580c', '#c2410c', '#9a3412', '#7c2d12'],
  },
  growth: {
    label: 'Growth Rate (CAGR)',
    getValue: (d) => d.growth_cagr,
    getColor: (cagr) => {
      if (cagr >= 10) return '#581c87'; // purple-800
      if (cagr >= 9) return '#6b21a8';  // purple-700
      if (cagr >= 8) return '#7c3aed';  // purple-600
      if (cagr >= 7) return '#8b5cf6';  // purple-500
      if (cagr >= 6) return '#a78bfa';  // purple-400
      if (cagr >= 5) return '#c4b5fd';  // purple-300
      return '#ede9fe'; // purple-100
    },
    format: (v) => `${v}%`,
    legendMin: '<5%',
    legendMid: '7%',
    legendMax: '10%+',
    colorScale: ['#ede9fe', '#c4b5fd', '#a78bfa', '#8b5cf6', '#7c3aed', '#6b21a8', '#581c87'],
  },
};

// Whole of Europe, from Iceland and Portugal to the Urals foothills and Cyprus
const EUROPE_BOUNDS: [[number, number], [number, number]] = [[-25, 34], [42, 71]];

export function EuropeMap({ data, onCountrySelect, onMetricChange, containerClassName }: EuropeMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const { library, failed: noMap } = useMapLibrary(mapContainer);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const markerElementsRef = useRef<Map<string, { content: HTMLDivElement; data: CountryFitnessData }>>(new Map());
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const metricRef = useRef<MetricType>('penetration'); // Ref to track current metric for event handlers
  const onSelectRef = useRef(onCountrySelect);
  onSelectRef.current = onCountrySelect;
  const [isLoaded, setIsLoaded] = useState(false);
  const [metric, setMetric] = useState<MetricType>('penetration');

  // Keep ref in sync with state
  metricRef.current = metric;

  // Memoize dataMap to prevent unnecessary re-renders
  const dataMap = useMemo(() => new Map(data.map(d => [d.iso_code, d])), [data]);
  const config = METRIC_CONFIG[metric];

  // Function to create markers with a specific metric's colors
  const createMarkers = useCallback((metricType: MetricType) => {
    if (!map.current || !library) return;

    // Remove existing markers
    markersRef.current.forEach(marker => marker.remove());
    markersRef.current = [];
    markerElementsRef.current.clear();

    const currentConfig = METRIC_CONFIG[metricType];

    Object.entries(COUNTRY_CENTROIDS).forEach(([isoCode, coords]) => {
      const countryData = dataMap.get(isoCode);
      if (!countryData || !map.current) return;

      const value = currentConfig.getValue(countryData);
      const color = currentConfig.getColor(value);

      // Create wrapper element for MapLibre
      const wrapper = document.createElement('div');
      wrapper.className = 'country-marker-wrapper';
      wrapper.style.cssText = `width: 32px; height: 32px; cursor: pointer;`;

      // Create inner content element
      const content = document.createElement('div');
      content.className = 'country-marker-content';
      content.dataset.isoCode = isoCode;
      content.style.cssText = `
        width: 100%;
        height: 100%;
        background-color: ${color};
        border: 2px solid white;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 10px;
        font-weight: 600;
        color: ${inkOn(color)};
        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        transition: transform 0.15s ease, box-shadow 0.15s ease;
        transform-origin: center center;
      `;
      content.textContent = isoCode;
      wrapper.appendChild(content);

      // Store reference
      markerElementsRef.current.set(isoCode, { content, data: countryData });

      // Hover effects
      wrapper.addEventListener('mouseenter', () => {
        content.style.transform = 'scale(1.2)';
        content.style.boxShadow = '0 4px 8px rgba(0,0,0,0.3)';
        if (popupRef.current && map.current) {
          popupRef.current
            .setLngLat(coords)
            .setHTML(createPopupContent(countryData, metricRef.current))
            .addTo(map.current);
        }
      });

      wrapper.addEventListener('mouseleave', () => {
        content.style.transform = 'scale(1)';
        content.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
        if (popupRef.current) {
          popupRef.current.remove();
        }
      });

      // Click opens the country detail panel
      wrapper.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current?.(countryData);
      });

      // Create and add marker
      const marker = new library.Marker({ element: wrapper, anchor: 'center' })
        .setLngLat(coords)
        .addTo(map.current);

      markersRef.current.push(marker);
    });
  }, [dataMap, library]);

  const createPopupContent = useCallback((country: CountryFitnessData, activeMetric: MetricType) => {
    const highlightClass = (m: MetricType) => m === activeMetric ? 'font-semibold text-blue-600' : '';
    return `
      <div class="p-2 min-w-[180px]">
        <h4 class="font-bold text-gray-900 text-sm mb-1">${country.name}</h4>
        <div class="text-xs text-gray-600 ${highlightClass('penetration')}">
          Penetration: ${country.penetration_rate}%
        </div>
        <div class="text-xs text-gray-600 ${highlightClass('members')}">
          Members: ${country.members_millions.toFixed(2)}M
        </div>
        <div class="text-xs text-gray-600 ${highlightClass('market')}">
          Market: €${(country.market_size_eur / 1000000).toFixed(0)}M
        </div>
        <div class="text-xs text-gray-600 ${highlightClass('growth')}">
          CAGR: ${country.growth_cagr}%
        </div>
        <div class="text-xs text-gray-500 mt-1">
          ${country.top_chains.slice(0, 2).join(', ')}
        </div>
      </div>
    `;
  }, []);

  useEffect(() => {
    if (!library || !mapContainer.current || map.current) return;

    // Initialize map
    map.current = new library.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          'osm-tiles': {
            type: 'raster',
            tiles: [
              'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
              'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
              'https://c.tile.openstreetmap.org/{z}/{x}/{y}.png'
            ],
            tileSize: 256,
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }
        },
        layers: [
          {
            id: 'osm-tiles-layer',
            type: 'raster',
            source: 'osm-tiles',
            minzoom: 0,
            maxzoom: 19
          }
        ]
      },
      // Fit the whole of Europe on load, whatever the canvas size
      bounds: EUROPE_BOUNDS,
      fitBoundsOptions: { padding: 16 },
      minZoom: 1,
      // On touch screens one finger scrolls the page and two fingers move the map
      cooperativeGestures: typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
      maxZoom: 8,
      // Pan limit around Europe; wide enough that the whole-Europe fit is never forced to zoom in
      maxBounds: [[-60, 20], [85, 80]]
    });

    // Add navigation controls
    map.current.addControl(new library.NavigationControl(), 'top-right');

    // Create popup
    popupRef.current = new library.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 15
    });

    map.current.on('load', () => {
      setIsLoaded(true);
      // Refit once the canvas has its final size so the whole of Europe shows
      map.current?.resize();
      const narrow = (mapContainer.current?.clientWidth ?? 1024) < 640;
      // Leave room for the metric selector (top) and the legend (bottom)
      map.current?.fitBounds(EUROPE_BOUNDS, {
        padding: narrow ? { top: 60, bottom: 96, left: 8, right: 8 } : { top: 64, bottom: 24, left: 24, right: 24 },
        duration: 0,
      });
      // Create initial markers with default metric
      createMarkers('penetration');
    });

    // Cleanup
    return () => {
      markersRef.current.forEach(marker => marker.remove());
      markersRef.current = [];
      markerElementsRef.current.clear();
      if (popupRef.current) {
        popupRef.current.remove();
      }
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library]); // Once, when the library is there

  return (
    <div className="relative">
      {/* Metric Selector */}
      <div className="absolute top-4 left-4 z-20">
        <select
          value={metric}
          onChange={(e) => {
            const newMetric = e.target.value as MetricType;
            setMetric(newMetric);
            // Recreate all markers with the new metric's colors
            createMarkers(newMetric);
            onMetricChange?.(newMetric);
          }}
          aria-label="Map metric"
          className="max-w-[calc(100vw-7rem)] rounded-field border border-brand-primary/15 bg-brand-secondary px-4 py-2 text-sm font-medium text-brand-primary shadow-soft focus:outline-none focus:ring-2 focus:ring-brand-primary"
        >
          <option value="penetration">Gym Penetration Rate</option>
          <option value="market">Market Size (EUR)</option>
          <option value="members">Total Members</option>
          <option value="growth">Growth Rate (CAGR)</option>
        </select>
      </div>

      {/* Map Container */}
      <div
        ref={mapContainer}
        className={containerClassName ?? 'w-full h-[500px] md:h-[600px]'}
        style={containerClassName ? undefined : { minHeight: '500px' }}
      />

      {/* Loading indicator */}
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          <div className="text-gray-500">{noMap ? 'This device cannot draw the map. The tables below hold the same figures.' : 'Loading map...'}</div>
        </div>
      )}

      {/* Legend - Dynamic based on selected metric */}
      <div className="absolute bottom-4 left-4 z-10 min-w-[168px] rounded-field bg-brand-secondary/95 p-2.5 shadow-soft sm:min-w-[240px] sm:p-4">
        <p className="mb-2 text-xs font-semibold text-brand-primary sm:mb-3 sm:text-sm">{config.label}</p>
        <div className="flex gap-1 mb-2">
          {config.colorScale.map((colour, idx) => (
            <div
              key={idx}
              style={{ backgroundColor: colour }}
              className={`flex-1 h-3 sm:h-4 ${idx === 0 ? 'rounded-l' : ''} ${idx === config.colorScale.length - 1 ? 'rounded-r' : ''}`}
            />
          ))}
        </div>
        <div className="flex justify-between text-xs text-gray-600">
          <span>{config.legendMin}</span>
          <span>{config.legendMid}</span>
          <span>{config.legendMax}</span>
        </div>
      </div>
    </div>
  );
}
