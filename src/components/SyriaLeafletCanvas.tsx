import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Loader2, MapPin, Search, ShoppingBag, X } from 'lucide-react';
import syriaGeoJsonRaw from '../data/syriaGovernoratesGeo.json';
import type { PeakSeasonOrderInitialContext } from './PeakSeasonOrderModal';
import {
  CropType,
  GovernorateInfo,
  Language,
  MapMarkerRecord,
  SeasonType,
} from '../types';
import {
  SYRIA_GOVERNORATES,
  getGovernorateById,
} from '../data/syriaData';
import {
  SYRIA_AGRICULTURAL_VILLAGES,
  doesVillageMatchFilters,
} from '../data/syriaVillagesData';
import {
  PartnerCategoryMeta,
  getCoverageScopeLabel,
  getPartnerCategoryMeta,
} from '../data/partnerCategories';
import {
  SCENIC_CATEGORY_LABELS,
  ScenicCategory,
  ScenicSpot,
} from '../data/syriaScenicData';

type BasemapId = 'dark' | 'osm' | 'topo' | 'satellite';

interface BasemapConfig {
  id: BasemapId;
  url: string;
  attribution: string;
  subdomains?: string;
  maxZoom: number;
  labelAr: string;
  labelEn: string;
  isDark: boolean;
}

const BASEMAPS: Record<BasemapId, BasemapConfig> = {
  dark: {
    id: 'dark',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a>',
    maxZoom: 16,
    labelAr: 'داكن',
    labelEn: 'Dark',
    isDark: true,
  },
  osm: {
    id: 'osm',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    maxZoom: 18,
    labelAr: 'شوارع ومدن',
    labelEn: 'Streets',
    isDark: false,
  },
  topo: {
    id: 'topo',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a>',
    maxZoom: 18,
    labelAr: 'تضاريس',
    labelEn: 'Terrain',
    isDark: false,
  },
  satellite: {
    id: 'satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Maxar, Earthstar Geographics',
    maxZoom: 18,
    labelAr: 'أقمار صناعية',
    labelEn: 'Satellite',
    isDark: true,
  },
};

const SYRIA_BOUNDS = L.latLngBounds([32.1, 35.45], [37.45, 42.55]);

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface NominatimAddress {
  village?: string;
  hamlet?: string;
  town?: string;
  city?: string;
  suburb?: string;
  neighbourhood?: string;
  subdistrict?: string;
  county?: string;
  district?: string;
  state_district?: string;
  state?: string;
}

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  type?: string;
  addresstype?: string;
  address?: NominatimAddress;
}

interface SearchResultItem {
  id: string;
  name: string;
  subtitle: string;
  typeLabelAr: string;
  typeLabelEn: string;
  lat: number;
  lng: number;
  zoom: number;
  source: 'gov' | 'village' | 'nominatim';
  governorateId?: string;
  primaryCrop?: string;
}

function getPlaceMeta(addresstype?: string, type?: string): {
  labelAr: string;
  labelEn: string;
  zoom: number;
} {
  const key = (addresstype || type || '').toLowerCase();
  if (key === 'state' || key === 'province' || key === 'governorate') {
    return { labelAr: 'محافظة', labelEn: 'Governorate', zoom: 9 };
  }
  if (key === 'city') {
    return { labelAr: 'مدينة', labelEn: 'City', zoom: 12 };
  }
  if (key === 'town') {
    return { labelAr: 'بلدة', labelEn: 'Town', zoom: 13 };
  }
  if (key === 'village') {
    return { labelAr: 'قرية', labelEn: 'Village', zoom: 15 };
  }
  if (key === 'hamlet' || key === 'isolated_dwelling' || key === 'farm') {
    return { labelAr: 'قرية / مزرعة', labelEn: 'Hamlet', zoom: 15 };
  }
  if (key === 'suburb' || key === 'neighbourhood' || key === 'quarter') {
    return { labelAr: 'حي', labelEn: 'Neighborhood', zoom: 14 };
  }
  if (key === 'county' || key === 'district' || key === 'municipality' || key === 'region') {
    return { labelAr: 'منطقة', labelEn: 'District', zoom: 11 };
  }
  return { labelAr: 'موقع', labelEn: 'Place', zoom: 13 };
}

function buildPlaceSubtitle(item: NominatimResult, primaryName: string): string {
  const addr = item.address;
  if (addr) {
    const parts = [addr.subdistrict, addr.district || addr.state_district || addr.county, addr.state]
      .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== primaryName.trim()));
    const unique = Array.from(new Set(parts));
    if (unique.length > 0) return unique.join(' · ');
  }
  return item.display_name
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && p !== primaryName.trim())
    .slice(0, 3)
    .join(' · ');
}

function getSvgPinGlyphMarkup(glyph: PartnerCategoryMeta['glyph']): string {
  switch (glyph) {
    case 'sprout':
      return '<svg viewBox="-6 -6 12 12" width="13" height="13" aria-hidden="true"><g fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M0 4V-1.5"/><path d="M0 0.5C0 -2.2 -3.6 -3.1 -4 -0.4C-4.3 1.4 -1.8 2 0 0.5Z" fill="#FFFFFF" stroke="none"/><path d="M0 -0.5C0 -3.2 3.6 -4.1 4 -1.4C4.3 0.4 1.8 1 0 -0.5Z" fill="#FFFFFF" stroke="none"/></g></svg>';
    case 'cross':
      return '<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><g fill="#FFFFFF"><rect x="-1.4" y="-4" width="2.8" height="8" rx="0.7"/><rect x="-4" y="-1.4" width="8" height="2.8" rx="0.7"/></g></svg>';
    case 'compass':
      return '<svg viewBox="-6 -6 12 12" width="13" height="13" aria-hidden="true"><g fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"><circle cx="0" cy="-2" r="2" fill="#FFFFFF" stroke="none"/><path d="M-3.5 4C-3.5 1.8 -2 0.8 0 0.8C2 0.8 3.5 1.8 3.5 4"/></g></svg>';
    case 'sun':
      return '<svg viewBox="-6 -6 12 12" width="13" height="13" aria-hidden="true"><g stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"><circle cx="0" cy="0" r="2.2" fill="#FFFFFF" stroke="none"/><line x1="0" y1="-4.4" x2="0" y2="-3.1"/><line x1="0" y1="3.1" x2="0" y2="4.4"/><line x1="-4.4" y1="0" x2="-3.1" y2="0"/><line x1="3.1" y1="0" x2="4.4" y2="0"/><line x1="-3.1" y1="-3.1" x2="-2.2" y2="-2.2"/><line x1="2.2" y1="2.2" x2="3.1" y2="3.1"/><line x1="3.1" y1="-3.1" x2="2.2" y2="-2.2"/><line x1="-2.2" y1="2.2" x2="-3.1" y2="3.1"/></g></svg>';
    case 'store':
      return '<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><g fill="#FFFFFF"><path d="M-4.2 -1.2L-3.2 -4H3.2L4.2 -1.2C4.2 -0.3 3.4 0.3 2.5 0.3C1.8 0.3 1.2 -0.1 0.9 -0.6C0.6 -0.1 0 0.3 -0.7 0.3C-1.4 0.3 -2 -0.1 -2.3 -0.6C-2.6 -0.1 -3.1 0.3 -3.5 0.3C-4 0.3 -4.2 -0.3 -4.2 -1.2Z"/><rect x="-3.4" y="0.9" width="6.8" height="3.1" rx="0.5"/></g></svg>';
    case 'factory':
      return '<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><g fill="#FFFFFF"><path d="M-4 4V-0.5L-1.2 1.2V-0.5L1.6 1.2V-4H3.8V4Z"/></g></svg>';
    case 'truck':
      return '<svg viewBox="-6 -6 12 12" width="13" height="13" aria-hidden="true"><g fill="#FFFFFF"><rect x="-4.4" y="-2.5" width="5.2" height="4.4" rx="0.6"/><path d="M1.1 -1H3.2L4.4 0.7V1.9H1.1Z"/><circle cx="-2.4" cy="2.9" r="1.2" fill="#042316" stroke="#FFFFFF" stroke-width="0.9"/><circle cx="2.7" cy="2.9" r="1.2" fill="#042316" stroke="#FFFFFF" stroke-width="0.9"/></g></svg>';
    case 'package_check':
      return '<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><g fill="none" stroke="#FFFFFF" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="-3.9" y="-3.3" width="7.8" height="6.8" rx="0.9" fill="#FFFFFF" stroke="none"/><path d="M-2 0.2L-0.5 1.7L2.2 -1.3" stroke="#4338CA" stroke-width="1.45"/></g></svg>';
  }
}

interface SyriaLeafletCanvasProps {
  lang: Language;
  mapMode: 'crops' | 'scenic';
  selectedGov: GovernorateInfo;
  matchingGovIds: Set<string>;
  filteredMarkers: MapMarkerRecord[];
  selectedMarker: MapMarkerRecord | null;
  cropFilter?: CropType | 'all';
  seasonFilter?: SeasonType;
  onSelectGov: (govId: string) => void;
  onSelectMarker: (marker: MapMarkerRecord | null) => void;
  zoomedGovId: string | null;
  scenicCategoryFilter: 'all' | ScenicCategory;
  filteredScenicSpots: ScenicSpot[];
  govScenicSpots: ScenicSpot[];
  userScenicSpots: ScenicSpot[];
  selectedScenicSpot: ScenicSpot | null;
  onSelectScenicGov: (govId: string) => void;
  onSelectScenicSpot: (spot: ScenicSpot) => void;
  onRequestOrder?: (context: PeakSeasonOrderInitialContext) => void;
  compactSidebar?: boolean;
}

export const SyriaLeafletCanvas: React.FC<SyriaLeafletCanvasProps> = ({
  lang,
  mapMode,
  selectedGov,
  matchingGovIds,
  filteredMarkers,
  selectedMarker,
  cropFilter = 'all',
  seasonFilter = 'all',
  onSelectGov,
  onSelectMarker,
  zoomedGovId,
  scenicCategoryFilter,
  filteredScenicSpots,
  govScenicSpots,
  userScenicSpots,
  selectedScenicSpot,
  onSelectScenicGov,
  onSelectScenicSpot,
  onRequestOrder,
  compactSidebar = false,
}) => {
  const isAr = lang === 'ar';
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const basemapMeta = BASEMAPS[basemap];

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const labelLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const searchLayerRef = useRef<L.LayerGroup | null>(null);
  const zoomControlRef = useRef<L.Control.Zoom | null>(null);
  const lastZoomedRef = useRef<string | null>(null);
  const basemapRef = useRef<BasemapId>(basemap);
  basemapRef.current = basemap;

  // Location Search State (Syrian governorates, cities & villages via Nominatim OSM)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchedPin, setSearchedPin] = useState<SearchResultItem | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingFlyToRef = useRef<SearchResultItem | null>(null);

  // Store latest callbacks in refs to avoid rebuilding layers on handler identity changes
  const callbacksRef = useRef({
    onSelectGov,
    onSelectMarker,
    onSelectScenicGov,
    onSelectScenicSpot,
    mapMode,
  });
  callbacksRef.current = {
    onSelectGov,
    onSelectMarker,
    onSelectScenicGov,
    onSelectScenicSpot,
    mapMode,
  };

  const geoData = useMemo(
    () => syriaGeoJsonRaw as unknown as GeoJSON.FeatureCollection,
    []
  );

  // 1. Initialize Leaflet map instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [34.85, 38.75],
      zoom: compactSidebar ? 6 : 7,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      attributionControl: true,
      maxBounds: L.latLngBounds([29.5, 32.0], [40.0, 46.5]),
      maxBoundsViscosity: 0.75,
    });

    zoomControlRef.current = L.control.zoom({ position: 'bottomright' });

    const tile = L.tileLayer(BASEMAPS.dark.url, {
      attribution: BASEMAPS.dark.attribution,
      maxZoom: BASEMAPS.dark.maxZoom,
    }).addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    labelLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    searchLayerRef.current = L.layerGroup().addTo(map);

    map.fitBounds(SYRIA_BOUNDS, { padding: [16, 16], animate: false });

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      geoLayerRef.current = null;
      labelLayerRef.current = null;
      markerLayerRef.current = null;
      searchLayerRef.current = null;
      zoomControlRef.current = null;
    };
  }, [compactSidebar]);

  // 2. Switch real Leaflet basemap tile layer and lock map movement in dark mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = BASEMAPS[basemap];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileLayerRef.current.bringToBack();

    const isLocked = basemap === 'dark';
    const zoomCtrl = zoomControlRef.current;
    if (isLocked) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.touchZoom.disable();
      map.doubleClickZoom.disable();
      map.boxZoom.disable();
      if (zoomCtrl) {
        map.removeControl(zoomCtrl);
      }
      map.fitBounds(SYRIA_BOUNDS, { padding: [16, 16], animate: false });
    } else {
      map.dragging.enable();
      map.scrollWheelZoom.disable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.boxZoom.enable();
      if (zoomCtrl) {
        zoomCtrl.addTo(map);
      }
    }
  }, [basemap]);

  // 3. Render translucent 14-governorate GeoJSON boundary overlay + labels
  useEffect(() => {
    const map = mapRef.current;
    const labelGroup = labelLayerRef.current;
    if (!map || !labelGroup) return;

    if (geoLayerRef.current) {
      map.removeLayer(geoLayerRef.current);
      geoLayerRef.current = null;
    }
    labelGroup.clearLayers();

    const isDarkTiles = BASEMAPS[basemap].isDark;
    const isSatellite = basemap === 'satellite';

    const layer = L.geoJSON(geoData, {
      style: (feature) => {
        const govId = String(feature?.properties?.govId || '');
        const isSelected = govId === selectedGov.id;
        const isMatch = matchingGovIds.has(govId);

        if (mapMode === 'crops') {
          const strokeColor = isSelected
            ? isDarkTiles
              ? '#FBF9F5'
              : '#052E1C'
            : isDarkTiles
              ? '#6EE7B7'
              : '#047857';
          const fillColor = isSelected
            ? '#34D399'
            : isMatch
              ? '#10B981'
              : '#065F46';
          const fillOpacity = isSatellite
            ? isSelected
              ? 0.1
              : 0.03
            : isDarkTiles
              ? isSelected
                ? 0.34
                : isMatch
                  ? 0.2
                  : 0.1
              : isSelected
                ? 0.24
                : isMatch
                  ? 0.14
                  : 0.06;

          return {
            color: strokeColor,
            weight: isSelected ? 2.6 : 1.15,
            opacity: isSelected ? 0.95 : 0.7,
            fillColor,
            fillOpacity,
          };
        }

        // Scenic mode
        const strokeColor = isSelected
          ? isDarkTiles
            ? '#FDE68A'
            : '#0F766E'
          : isDarkTiles
            ? '#5EEAD4'
            : '#0D9488';
        const fillColor = isSelected ? '#2DD4BF' : '#0D9488';
        const fillOpacity = isDarkTiles
          ? zoomedGovId && zoomedGovId !== govId
            ? 0.08
            : isSelected
              ? 0.3
              : 0.16
          : zoomedGovId && zoomedGovId !== govId
            ? 0.05
            : isSelected
              ? 0.22
              : 0.11;

        return {
          color: strokeColor,
          weight: isSelected ? 2.6 : 1.2,
          opacity: isSelected ? 0.95 : 0.72,
          fillColor,
          fillOpacity,
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const govId = String(feature?.properties?.govId || '');
        const gov = getGovernorateById(govId);
        const pathLayer = featureLayer as L.Path;

        pathLayer.bindTooltip(
          `<strong>${escapeHtml(isAr ? gov.nameAr : gov.nameEn)}</strong>`,
          {
            sticky: true,
            direction: 'top',
            className: 'elso-map-tooltip',
          }
        );

        pathLayer.on({
          mouseover: () => {
            pathLayer.setStyle({
              weight: 2.8,
              fillOpacity: isDarkTiles ? 0.42 : 0.3,
            });
          },
          mouseout: () => {
            layer.resetStyle(pathLayer);
          },
          click: () => {
            if (callbacksRef.current.mapMode === 'crops') {
              callbacksRef.current.onSelectGov(gov.id);
              callbacksRef.current.onSelectMarker(null);
            } else {
              callbacksRef.current.onSelectScenicGov(gov.id);
            }
          },
        });
      },
    }).addTo(map);

    geoLayerRef.current = layer;

    // Clean governorate text labels anchored at real coordinates
    SYRIA_GOVERNORATES.forEach((gov) => {
      const isSelected = gov.id === selectedGov.id;
      const text = escapeHtml(isAr ? gov.nameAr : gov.nameEn);
      const labelColor = isDarkTiles
        ? isSelected
          ? '#FEF08A'
          : '#F1F5F9'
        : isSelected
          ? '#052E1C'
          : '#0F172A';
      const shadow = isDarkTiles
        ? '0 1px 3px rgba(2, 12, 8, 0.95), 0 0 6px rgba(2, 12, 8, 0.9)'
        : '0 1px 2px rgba(255, 255, 255, 0.98), 0 0 5px rgba(255, 255, 255, 0.95)';
      const icon = L.divIcon({
        className: 'elso-gov-label',
        html: `<div style="color:${labelColor};text-shadow:${shadow};font-size:${
          gov.id === 'damascus' ? '9.5px' : compactSidebar ? '10px' : '11px'
        };font-weight:${isSelected ? '800' : '700'};white-space:nowrap;transform:translate(-50%,-50%);pointer-events:none;">${text}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([gov.lat, gov.lng], {
        icon,
        interactive: false,
        keyboard: false,
      }).addTo(labelGroup);
    });
  }, [basemap, geoData, isAr, mapMode, matchingGovIds, selectedGov.id, zoomedGovId, compactSidebar]);

  // 4. Smooth zoom behavior when entering/leaving Governorate Zoom in Scenic Mode
  useEffect(() => {
    const map = mapRef.current;
    const geoLayer = geoLayerRef.current;
    if (!map || basemapRef.current === 'dark') return;

    const targetKey = mapMode === 'scenic' && zoomedGovId ? `gov:${zoomedGovId}` : 'all';
    if (lastZoomedRef.current === targetKey) return;
    lastZoomedRef.current = targetKey;

    if (mapMode === 'scenic' && zoomedGovId && geoLayer) {
      let matchedBounds: L.LatLngBounds | null = null;
      geoLayer.eachLayer((l) => {
        const feat = (l as L.GeoJSON & { feature?: GeoJSON.Feature }).feature;
        if (String(feat?.properties?.govId || '') === zoomedGovId && 'getBounds' in l) {
          matchedBounds = (l as L.Polygon).getBounds();
        }
      });
      if (matchedBounds) {
        map.fitBounds(matchedBounds, { padding: [28, 28], maxZoom: 10, animate: true });
        return;
      }
    }
    map.fitBounds(SYRIA_BOUNDS, { padding: [16, 16], animate: true });
  }, [mapMode, zoomedGovId]);

  // 5. Render Registered Partner Markers (Crops Mode) & Scenic Pins (Scenic Mode)
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (mapMode === 'crops') {
      filteredMarkers.forEach((marker) => {
        if (!Number.isFinite(marker.lat) || !Number.isFinite(marker.lng)) return;
        const isFocused = selectedMarker?.id === marker.id;
        const catMeta = getPartnerCategoryMeta(marker.entityType);
        const size = isFocused ? 30 : 24;
        const ringSize = size + 10;

        const icon = L.divIcon({
          className: 'elso-partner-pin',
          iconSize: [ringSize, ringSize],
          iconAnchor: [ringSize / 2, ringSize / 2],
          html: `<div style="position:relative;width:${ringSize}px;height:${ringSize}px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:${catMeta.ringColor};opacity:${
              isFocused ? '0.45' : '0.26'
            };"></span>
            <span style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${
              catMeta.color
            };border:${isFocused ? '2.5px' : '2px'} solid #FBF9F5;box-shadow:0 2px 6px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
              ${getSvgPinGlyphMarkup(catMeta.glyph)}
            </span>
          </div>`,
        });

        const coverageLabel = marker.coverageScope
          ? ` (${getCoverageScopeLabel(marker.coverageScope, isAr, true)})`
          : '';
        const title = `${marker.displayName} — ${
          isAr ? catMeta.labelAr : catMeta.labelEn
        }${coverageLabel}`;

        const lm = L.marker([marker.lat, marker.lng], {
          icon,
          zIndexOffset: isFocused ? 1000 : 200,
        }).bindTooltip(escapeHtml(title), {
          direction: 'top',
          offset: [0, -size / 2],
          className: 'elso-map-tooltip',
        });

        lm.on('click', () => {
          callbacksRef.current.onSelectGov(marker.governorateId);
          callbacksRef.current.onSelectMarker(marker);
        });

        lm.addTo(group);
      });

      // Curated Syrian agricultural villages & hubs from syria_crops_full.json (separate from registered partner counts)
      const isFiltered = cropFilter !== 'all' || seasonFilter !== 'all';
      SYRIA_AGRICULTURAL_VILLAGES.forEach((v) => {
        if (!doesVillageMatchFilters(v, cropFilter, seasonFilter)) return;

        const isFocusedVillage = searchedPin?.id === `village-${v.id}`;
        const sz = isFocusedVillage ? 14 : isFiltered ? 12 : 10;
        const icon = L.divIcon({
          className: 'elso-partner-pin',
          iconSize: [sz + 8, sz + 8],
          iconAnchor: [(sz + 8) / 2, (sz + 8) / 2],
          html: `<div style="width:${sz + 8}px;height:${sz + 8}px;display:flex;align-items:center;justify-content:center;position:relative;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:#34D399;opacity:${
              isFocusedVillage ? '0.5' : isFiltered ? '0.34' : '0.24'
            };"></span>
            <span style="position:relative;width:${sz}px;height:${sz}px;border-radius:9999px;background:#10B981;border:1.8px solid #FBF9F5;box-shadow:0 1px 4px rgba(0,0,0,0.45);"></span>
          </div>`,
        });

        const cropsText = v.crops.join('، ');
        const seasonsText = v.peak_seasons.join('، ');
        const placeText =
          v.district_ar && v.district_ar !== v.governorate_ar
            ? `${v.district_ar} · ${v.governorate_ar}`
            : v.governorate_ar;
        const tipHtml = `<strong>${escapeHtml(isAr ? v.name_ar : v.name_en)}</strong>
          <div style="font-size:10px;opacity:0.88;font-weight:600;">${escapeHtml(placeText)}</div>
          <div style="font-size:10px;color:#6EE7B7;font-weight:700;">${escapeHtml(
            `${cropsText} (${seasonsText})`
          )}</div>${
            v.specialty
              ? `<div style="font-size:9.5px;color:#FEF08A;margin-top:2px;font-weight:600;">${escapeHtml(
                  v.specialty
                )}</div>`
              : ''
          }`;

        const vm = L.marker([v.lat, v.lng], {
          icon,
          zIndexOffset: isFocusedVillage ? 950 : isFiltered ? 320 : 150,
        }).bindTooltip(tipHtml, {
          direction: 'top',
          offset: [0, -8],
          className: 'elso-map-tooltip',
        });

        vm.on('click', () => {
          const item: SearchResultItem = {
            id: `village-${v.id}`,
            name: isAr ? v.name_ar : v.name_en,
            subtitle: v.specialty
              ? `${placeText} — ${v.specialty}`
              : `${placeText} — ${cropsText} (${seasonsText})`,
            typeLabelAr: v.category,
            typeLabelEn: 'Farm / Village',
            lat: v.lat,
            lng: v.lng,
            zoom: 15,
            source: 'village',
            governorateId: v.governorateId,
            primaryCrop: v.cropTypes[0] || v.crops[0],
          };
          callbacksRef.current.onSelectGov(v.governorateId);
          setSearchQuery(item.name);
          setSearchedPin(item);
          setIsDropdownOpen(false);
          pendingFlyToRef.current = item;
          if (basemapRef.current !== 'satellite') {
            setBasemap('satellite');
          }
        });

        vm.addTo(group);
      });
      return;
    }

    // SCENIC MODE LEVEL 1
    if (!zoomedGovId) {
      if (scenicCategoryFilter === 'all') {
        SYRIA_GOVERNORATES.forEach((gov) => {
          const isSelected = gov.id === selectedGov.id;
          const sz = isSelected ? 18 : 14;
          const icon = L.divIcon({
            className: 'elso-scenic-pin',
            iconSize: [sz + 8, sz + 8],
            iconAnchor: [(sz + 8) / 2, (sz + 8) / 2],
            html: `<div style="width:${sz + 8}px;height:${sz + 8}px;display:flex;align-items:center;justify-content:center;position:relative;">
              <span style="position:absolute;inset:0;border-radius:9999px;background:#14B8A6;opacity:0.32;"></span>
              <span style="position:relative;width:${sz}px;height:${sz}px;border-radius:9999px;background:#0D9488;border:2px solid #FDE68A;box-shadow:0 2px 5px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
                <span style="width:5px;height:5px;border-radius:9999px;background:#F59E0B;"></span>
              </span>
            </div>`,
          });
          const lm = L.marker([gov.lat, gov.lng], { icon, zIndexOffset: 220 }).bindTooltip(
            escapeHtml(isAr ? `استكشاف معالم ${gov.nameAr}` : `Explore ${gov.nameEn}`),
            { direction: 'top', offset: [0, -10], className: 'elso-map-tooltip' }
          );
          lm.on('click', () => {
            callbacksRef.current.onSelectScenicGov(gov.id);
          });
          lm.addTo(group);
        });

        userScenicSpots.forEach((spot) => {
          const icon = L.divIcon({
            className: 'elso-scenic-pin',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
            html: '<div style="width:18px;height:18px;display:flex;align-items:center;justify-content:center;"><span style="width:12px;height:12px;border-radius:9999px;background:#F59E0B;border:2px solid #2DD4BF;box-shadow:0 2px 4px rgba(0,0,0,0.4);"></span></div>',
          });
          const lm = L.marker([spot.lat, spot.lng], { icon, zIndexOffset: 300 }).bindTooltip(
            escapeHtml(isAr ? spot.nameAr : spot.nameEn),
            { direction: 'top', offset: [0, -8], className: 'elso-map-tooltip' }
          );
          lm.on('click', () => {
            callbacksRef.current.onSelectGov(spot.governorateId);
            callbacksRef.current.onSelectScenicGov(spot.governorateId);
            callbacksRef.current.onSelectScenicSpot(spot);
          });
          lm.addTo(group);
        });
      } else {
        filteredScenicSpots.forEach((spot) => {
          const isActiveSpot = selectedScenicSpot?.id === spot.id;
          const catDot = SCENIC_CATEGORY_LABELS[spot.category].dotColor;
          const sz = isActiveSpot ? 16 : 12;
          const icon = L.divIcon({
            className: 'elso-scenic-pin',
            iconSize: [sz + 8, sz + 8],
            iconAnchor: [(sz + 8) / 2, (sz + 8) / 2],
            html: `<div style="width:${sz + 8}px;height:${sz + 8}px;display:flex;align-items:center;justify-content:center;">
              <span style="width:${sz}px;height:${sz}px;border-radius:9999px;background:${
                spot.isUserShared ? '#F59E0B' : catDot
              };border:2px solid #FBF9F5;box-shadow:0 2px 5px rgba(0,0,0,0.45);"></span>
            </div>`,
          });
          const lm = L.marker([spot.lat, spot.lng], {
            icon,
            zIndexOffset: isActiveSpot ? 900 : 250,
          }).bindTooltip(escapeHtml(isAr ? spot.nameAr : spot.nameEn), {
            direction: 'top',
            offset: [0, -8],
            className: 'elso-map-tooltip',
          });
          lm.on('click', () => {
            callbacksRef.current.onSelectGov(spot.governorateId);
            callbacksRef.current.onSelectScenicGov(spot.governorateId);
            callbacksRef.current.onSelectScenicSpot(spot);
          });
          lm.addTo(group);
        });
      }
      return;
    }

    // SCENIC MODE LEVEL 2 (Zoomed into governorate)
    govScenicSpots.forEach((spot) => {
      const isActiveSpot = selectedScenicSpot?.id === spot.id;
      const catDot = SCENIC_CATEGORY_LABELS[spot.category].dotColor;
      const sz = isActiveSpot ? 18 : 13;
      const spotName = escapeHtml(isAr ? spot.nameAr : spot.nameEn);
      const icon = L.divIcon({
        className: 'elso-scenic-pin',
        iconSize: [sz + 10, sz + 10],
        iconAnchor: [(sz + 10) / 2, (sz + 10) / 2],
        html: `<div style="position:relative;width:${sz + 10}px;height:${sz + 10}px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:0;border-radius:9999px;background:${
            spot.isUserShared ? '#F59E0B' : catDot
          };opacity:${isActiveSpot ? '0.45' : '0.26'};"></span>
          <span style="position:relative;width:${sz}px;height:${sz}px;border-radius:9999px;background:${
            isActiveSpot || spot.isUserShared ? '#F59E0B' : catDot
          };border:2px solid ${
            spot.isUserShared ? '#2DD4BF' : '#FBF9F5'
          };box-shadow:0 2px 5px rgba(0,0,0,0.45);"></span>
        </div>`,
      });

      const lm = L.marker([spot.lat, spot.lng], {
        icon,
        zIndexOffset: isActiveSpot ? 1000 : 300,
      }).bindTooltip(spotName, {
        permanent: true,
        direction: 'top',
        offset: [0, -(sz / 2 + 4)],
        className: 'elso-map-tooltip elso-spot-label',
      });

      lm.on('click', () => {
        callbacksRef.current.onSelectScenicSpot(spot);
      });
      lm.addTo(group);
    });
  }, [
    mapMode,
    filteredMarkers,
    selectedMarker,
    zoomedGovId,
    scenicCategoryFilter,
    selectedGov.id,
    userScenicSpots,
    filteredScenicSpots,
    govScenicSpots,
    selectedScenicSpot,
    cropFilter,
    seasonFilter,
    searchedPin?.id,
    isAr,
  ]);

  // 6. Gently pan to selected marker when chosen from the inspector list
  useEffect(() => {
    const map = mapRef.current;
    if (!map || basemapRef.current === 'dark' || mapMode !== 'crops' || !selectedMarker) return;
    if (!Number.isFinite(selectedMarker.lat) || !Number.isFinite(selectedMarker.lng)) return;
    map.panTo([selectedMarker.lat, selectedMarker.lng], { animate: true, duration: 0.45 });
  }, [mapMode, selectedMarker]);

  // 7. Close search dropdown when clicking outside
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  const runLocationSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    // Instant local matches from Syria's 14 governorates + curated agricultural villages across Syria
    const lower = trimmed.toLowerCase();
    const localVillageMatches: SearchResultItem[] = SYRIA_AGRICULTURAL_VILLAGES.filter(
      (v) =>
        v.name_ar.includes(trimmed) ||
        v.name_en.toLowerCase().includes(lower) ||
        v.governorate_ar.includes(trimmed) ||
        v.district_ar.includes(trimmed) ||
        v.crops.some((c) => c.includes(trimmed)) ||
        (v.specialty ? v.specialty.includes(trimmed) : false)
    )
      .slice(0, 6)
      .map((v) => {
        const placeText =
          v.district_ar && v.district_ar !== v.governorate_ar
            ? `${v.district_ar} · ${v.governorate_ar}`
            : v.governorate_ar;
        const seasonsText = v.peak_seasons.join('، ');
        return {
          id: `village-${v.id}`,
          name: isAr ? v.name_ar : v.name_en,
          subtitle: v.specialty
            ? `${placeText} — ${v.specialty}`
            : `${placeText} — ${v.crops.join('، ')} (${seasonsText})`,
          typeLabelAr: v.category,
          typeLabelEn: 'Farm / Village',
          lat: v.lat,
          lng: v.lng,
          zoom: 15,
          source: 'village',
          governorateId: v.governorateId,
          primaryCrop: v.cropTypes[0] || v.crops[0],
        };
      });

    const localGovMatches: SearchResultItem[] = SYRIA_GOVERNORATES.filter(
      (g) => g.nameAr.includes(trimmed) || g.nameEn.toLowerCase().includes(lower)
    )
      .slice(0, 3)
      .map((g) => ({
        id: `gov-${g.id}`,
        name: isAr ? g.nameAr : g.nameEn,
        subtitle: isAr ? 'الجمهورية العربية السورية' : 'Syrian Arab Republic',
        typeLabelAr: 'محافظة',
        typeLabelEn: 'Governorate',
        lat: g.lat,
        lng: g.lng,
        zoom: 9,
        source: 'gov',
        governorateId: g.id,
      }));

    const instantMatches = [...localVillageMatches, ...localGovMatches];
    setSearchResults(instantMatches);
    setIsSearching(true);
    setSearchError(null);
    setIsDropdownOpen(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('countrycodes', 'sy');
      url.searchParams.set('accept-language', isAr ? 'ar' : 'en');
      url.searchParams.set('limit', '6');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('q', trimmed);

      const res = await fetch(url.toString(), { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as NominatimResult[];
      const remoteMatches: SearchResultItem[] = [];
      for (const item of data) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const primaryName =
          item.name?.trim() ||
          item.display_name.split(',')[0]?.trim() ||
          trimmed;
        const meta = getPlaceMeta(item.addresstype, item.type);
        remoteMatches.push({
          id: `osm-${item.place_id}`,
          name: primaryName,
          subtitle: buildPlaceSubtitle(item, primaryName),
          typeLabelAr: meta.labelAr,
          typeLabelEn: meta.labelEn,
          lat,
          lng,
          zoom: meta.zoom,
          source: 'nominatim',
        });
      }

      // Deduplicate governorates and curated coastal villages that are already listed
      const seenKeys = new Set(
        instantMatches.map((m) =>
          m.source === 'village'
            ? `v-${m.name.toLowerCase()}`
            : `g-${m.name.toLowerCase()}-${m.typeLabelEn}`
        )
      );
      const merged = [
        ...instantMatches,
        ...remoteMatches.filter((m) => {
          const isGovDup = seenKeys.has(`g-${m.name.toLowerCase()}-${m.typeLabelEn}`);
          if (isGovDup) return false;
          // Keep OSM village hits only if not within ~6 km of an already-listed curated village with the same name
          if (seenKeys.has(`v-${m.name.toLowerCase()}`)) {
            const nearCurated = localVillageMatches.some(
              (v) =>
                v.name.toLowerCase() === m.name.toLowerCase() &&
                Math.hypot(v.lat - m.lat, v.lng - m.lng) < 0.06
            );
            if (nearCurated) return false;
          }
          return true;
        }),
      ].slice(0, 8);

      setSearchResults(merged);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (instantMatches.length === 0) {
        setSearchError(
          isAr
            ? 'تعذّر الاتصال بخدمة البحث الجغرافي مؤقتاً.'
            : 'Unable to reach geocoding service right now.'
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  };

  const handleSearchInputChange = (value: string) => {
    setSearchQuery(value);
    setSearchError(null);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    if (value.trim().length < 2) {
      abortControllerRef.current?.abort();
      setSearchResults([]);
      setIsSearching(false);
      setIsDropdownOpen(false);
      return;
    }
    setIsDropdownOpen(true);
    debounceTimerRef.current = window.setTimeout(() => {
      void runLocationSearch(value);
    }, 420);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    void runLocationSearch(searchQuery);
  };

  const handleSelectSearchResult = (item: SearchResultItem) => {
    const isVillageSearch =
      item.source === 'village' ||
      item.typeLabelEn === 'Village' ||
      item.typeLabelEn === 'Hamlet' ||
      item.typeLabelEn === 'Place' ||
      item.typeLabelEn === 'Town';
    const nextItem: SearchResultItem = isVillageSearch
      ? { ...item, zoom: Math.max(item.zoom, 15) }
      : item;

    setSearchQuery(nextItem.name);
    setSearchedPin(nextItem);
    setIsDropdownOpen(false);
    setSearchError(null);
    if (nextItem.governorateId) {
      callbacksRef.current.onSelectGov(nextItem.governorateId);
    }
    pendingFlyToRef.current = nextItem;
    if (isVillageSearch && basemap !== 'satellite') {
      // Automatically switch to Esri satellite imagery at zoom 15 for orchards & farmland clarity
      setBasemap('satellite');
    } else if (!isVillageSearch && basemap === 'dark') {
      setBasemap('osm');
    }
  };

  const handleClearSearch = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    abortControllerRef.current?.abort();
    pendingFlyToRef.current = null;
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
    setIsSearching(false);
    setIsDropdownOpen(false);
    setSearchedPin(null);
    if (mapRef.current && basemapRef.current !== 'dark') {
      mapRef.current.flyToBounds(SYRIA_BOUNDS, { padding: [16, 16], duration: 0.7 });
    }
  };

  // 8. Render temporary pin for searched location and execute flyTo after mode unlock
  useEffect(() => {
    const map = mapRef.current;
    const searchGroup = searchLayerRef.current;
    if (!map || !searchGroup) return;

    searchGroup.clearLayers();
    if (!searchedPin) return;

    const icon = L.divIcon({
      className: 'elso-search-pin',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      html: `<div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;">
        <span class="elso-search-pin-ring" style="position:absolute;inset:2px;border-radius:9999px;background:#F59E0B;opacity:0.55;"></span>
        <span style="position:relative;width:22px;height:22px;border-radius:9999px;background:#F59E0B;border:2.5px solid #052E1C;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
          <span style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;"></span>
        </span>
      </div>`,
    });

    const tooltipLabel = searchedPin.subtitle
      ? `${escapeHtml(searchedPin.name)} <span style="opacity:0.8;font-weight:600;">— ${escapeHtml(
          searchedPin.subtitle.split(' · ').slice(-1)[0]
        )}</span>`
      : escapeHtml(searchedPin.name);

    const marker = L.marker([searchedPin.lat, searchedPin.lng], {
      icon,
      zIndexOffset: 1500,
    }).bindTooltip(tooltipLabel, {
      permanent: true,
      direction: 'top',
      offset: [0, -14],
      className: 'elso-map-tooltip elso-search-tooltip',
    });

    marker.on('click', () => {
      if (basemapRef.current !== 'dark') {
        map.flyTo([searchedPin.lat, searchedPin.lng], searchedPin.zoom, {
          animate: true,
          duration: 0.85,
        });
      }
    });
    marker.addTo(searchGroup);

    const target = pendingFlyToRef.current;
    if (target && basemap !== 'dark') {
      pendingFlyToRef.current = null;
      const timer = window.setTimeout(() => {
        map.flyTo([target.lat, target.lng], target.zoom, {
          animate: true,
          duration: 1.15,
        });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [searchedPin, basemap]);

  return (
    <div className="w-full space-y-2">
      {/* Sleek Dark Location Search Bar (Governorates, Cities & Syrian Villages) */}
      <div ref={searchBoxRef} className="relative z-20">
        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#052E1C] border border-emerald-400/35 shadow-sm focus-within:border-emerald-300 transition-colors"
          role="search"
          aria-label={
            isAr
              ? 'البحث عن المحافظات والمدن والقرى السورية'
              : 'Search Syrian governorates, cities, and villages'
          }
        >
          <Search className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchInputChange(e.target.value)}
            onFocus={() => {
              if (searchQuery.trim().length >= 2 && (searchResults.length > 0 || searchError)) {
                setIsDropdownOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsDropdownOpen(false);
              }
            }}
            placeholder={
              isAr
                ? 'ابحث عن محافظة أو مدينة أو قرية سورية (مثل: السامية، جبلة، تدمر)...'
                : 'Search Syrian governorate, city or village (e.g. Al-Samiyah, Jableh)...'
            }
            className="w-full bg-transparent text-xs sm:text-sm text-[#FBF9F5] placeholder:text-emerald-100/55 focus:outline-none"
          />
          {isSearching && (
            <Loader2 className="w-4 h-4 text-emerald-300 animate-spin shrink-0" aria-hidden="true" />
          )}
          {(searchQuery || searchedPin) && (
            <button
              type="button"
              onClick={handleClearSearch}
              title={isAr ? 'مسح البحث والعلامة المؤقتة' : 'Clear search and marker'}
              className="p-1 rounded-md text-emerald-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            disabled={searchQuery.trim().length < 2 || isSearching}
            className="px-2.5 py-1 rounded-lg bg-emerald-400 text-[#052E1C] text-[11px] font-bold hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAr ? 'بحث' : 'Go'}
          </button>
        </form>

        {/* Search Results Dropdown */}
        {isDropdownOpen && (
          <div className="absolute top-full mt-1.5 inset-x-0 rounded-xl bg-[#052E1C]/98 border border-emerald-400/35 shadow-xl backdrop-blur-xs overflow-hidden max-h-64 overflow-y-auto">
            {isSearching && searchResults.length === 0 ? (
              <div className="px-3.5 py-3 text-xs text-emerald-100/80 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300" aria-hidden="true" />
                <span>{isAr ? 'جارٍ البحث ضمن خرائط سوريا...' : 'Searching Syria maps...'}</span>
              </div>
            ) : searchError ? (
              <div className="px-3.5 py-3 text-xs text-amber-200">{searchError}</div>
            ) : searchResults.length === 0 ? (
              <div className="px-3.5 py-3 text-xs text-emerald-100/75">
                {isAr
                  ? 'لم يتم العثور على موقع مطابق داخل سوريا. جرّب كتابة الاسم بشكل آخر.'
                  : 'No matching location found in Syria. Try another spelling.'}
              </div>
            ) : (
              <ul role="listbox" className="divide-y divide-white/10">
                {searchResults.map((item) => (
                  <li key={item.id} role="option" aria-selected={searchedPin?.id === item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSearchResult(item)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-start hover:bg-emerald-400/15 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <MapPin
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            item.source === 'gov' ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#FBF9F5] truncate">
                            {item.name}
                          </div>
                          {item.subtitle && (
                            <div className="text-[11px] text-emerald-100/70 truncate">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-emerald-200 whitespace-nowrap shrink-0">
                        {isAr ? item.typeLabelAr : item.typeLabelEn}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Selected Village Quick Card with "اطلب كمية" Action */}
      {searchedPin && searchedPin.source === 'village' && onRequestOrder && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#042316] border border-emerald-400/35 text-xs text-white shadow-xs">
          <div className="min-w-0">
            <div className="font-extrabold text-amber-300 truncate">{searchedPin.name}</div>
            {searchedPin.subtitle && (
              <div className="text-[11px] text-emerald-100/80 truncate">{searchedPin.subtitle}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              onRequestOrder({
                governorateId: searchedPin.governorateId || selectedGov.id,
                crop: searchedPin.primaryCrop || (cropFilter !== 'all' ? cropFilter : undefined),
                regionName: searchedPin.name,
              })
            }
            className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'اطلب كمية' : 'Order Quantity'}</span>
          </button>
        </div>
      )}

      {/* Bordered Interactive Map Container */}
      <div
        className={`relative z-10 w-full isolate rounded-xl border shadow-md overflow-hidden ${
          basemap === 'dark'
            ? 'elso-map-dark bg-[#051E14] border-emerald-400/35'
            : basemap === 'satellite'
              ? 'bg-[#09181A] border-emerald-400/35'
              : 'bg-[#E6EEF2] border-[#052E1C]/20'
        } ${compactSidebar ? 'aspect-[4/3] min-h-[300px]' : 'aspect-[4/3] min-h-[380px]'}`}
      >
        <div
          ref={containerRef}
          className="w-full h-full"
          role="region"
          aria-label={
            mapMode === 'crops'
              ? isAr
                ? 'خريطة محافظات سوريا التفاعلية'
                : 'Interactive Syria Governorates Map'
              : isAr
                ? 'خريطة المواقع الخلابة والسياحية في سوريا'
                : 'Interactive Syria Scenic and Tourism Map'
          }
        />

        {/* Basemap Layer Switcher (Dark / OpenStreetMap / Terrain / Satellite) */}
        <div
          className="absolute top-2.5 start-2.5 z-[450] flex items-center gap-1 p-1 rounded-lg bg-[#052E1C]/90 border border-white/20 shadow-md backdrop-blur-xs max-w-[calc(100%-1.25rem)] overflow-x-auto"
          role="group"
          aria-label={isAr ? 'اختر طبقة الخريطة الأساسية' : 'Select basemap layer'}
        >
          <Layers className="w-3.5 h-3.5 text-emerald-300 ms-1 me-0.5 shrink-0" aria-hidden="true" />
          {(['dark', 'osm', 'topo', 'satellite'] as const).map((id) => {
            const cfg = BASEMAPS[id];
            const active = basemap === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setBasemap(id)}
                className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-400 text-[#052E1C]'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                {isAr ? cfg.labelAr : cfg.labelEn}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
