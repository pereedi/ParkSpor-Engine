import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers } from 'lucide-react';
import { AvailabilityStatus, LotSummary } from '../types/api';

interface AerialMapProps {
  center: { lat: number; lng: number };
  lots: LotSummary[];
  selectedLotId?: string | null;
  onSelectLot: (lot: LotSummary) => void;
  onBoundsChange: (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => void;
}

const STATUS_COLORS: Record<AvailabilityStatus, string> = {
  available: '#10B981',
  filling_up: '#F59E0B',
  full: '#EF4444',
};

export const AerialMap: React.FC<AerialMapProps> = ({
  center,
  lots,
  selectedLotId,
  onSelectLot,
  onBoundsChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const [mapStyle, setMapStyle] = useState<'aerial' | 'street'>('aerial');

  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;

  const onSelectLotRef = useRef(onSelectLot);
  onSelectLotRef.current = onSelectLot;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 14,
      zoomControl: true,
    });

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    const emitBounds = () => {
      const b = map.getBounds();
      onBoundsChangeRef.current({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      });
    };

    map.on('moveend', emitBounds);
    emitBounds();

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Switch between Satellite Aerial & Street tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const mapboxToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as
      | string
      | undefined;

    let tileUrl: string;
    let attribution: string;

    if (mapStyle === 'aerial') {
      if (mapboxToken) {
        tileUrl = `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${mapboxToken}`;
        attribution = '© Mapbox © OpenStreetMap';
      } else {
        tileUrl =
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        attribution = 'Imagery © Esri';
      }
    } else {
      tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      attribution = '© OpenStreetMap contributors';
    }

    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [mapStyle]);

  // Pan map when center prop changes significantly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const dist =
      Math.abs(current.lat - center.lat) + Math.abs(current.lng - center.lng);
    if (dist > 0.002) {
      map.setView([center.lat, center.lng], 14, { animate: true });
    }
  }, [center.lat, center.lng]);

  // Render GeoJSON polygons and live availability pins
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const lot of lots) {
      const color = STATUS_COLORS[lot.availabilityStatus];
      const isSelected = lot.id === selectedLotId;

      if (lot.areaGeoJson && lot.areaGeoJson.coordinates) {
        const rings = lot.areaGeoJson.coordinates.map((ring) =>
          ring.map(([lng, lat]) => [lat, lng] as [number, number]),
        );
        L.polygon(rings, {
          color,
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: isSelected ? 0.35 : 0.2,
        })
          .on('click', () => onSelectLotRef.current(lot))
          .addTo(group);
      }

      const label =
        lot.spotsFree !== null && lot.spotsFree !== undefined
          ? `${lot.spotsFree}`
          : 'P';

      const icon = L.divIcon({
        className: 'parkspot-map-pin',
        html: `<div style="background:${color};border:2px solid ${
          isSelected ? '#0A2540' : '#FFFFFF'
        };color:#fff;font-weight:700;font-size:11px;min-width:28px;height:28px;padding:0 7px;border-radius:9999px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(0,0,0,0.28);transform:${
          isSelected ? 'scale(1.15)' : 'scale(1)'
        };">${label}</div>`,
        iconSize: [32, 28],
        iconAnchor: [16, 14],
      });

      L.marker([lot.entrance.lat, lot.entrance.lng], { icon })
        .bindTooltip(
          `<strong>${lot.name}</strong><br/>${
            lot.spotsFree !== null ? `${lot.spotsFree}/${lot.capacity} free` : 'Open'
          }`,
          { direction: 'top', offset: [0, -10] },
        )
        .on('click', () => onSelectLotRef.current(lot))
        .addTo(group);
    }
  }, [lots, selectedLotId]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-card">
      <div ref={containerRef} className="h-full w-full" />

      {/* Satellite / Street switcher */}
      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md backdrop-blur">
        <Layers className="ml-1.5 h-3.5 w-3.5 text-slate-500" />
        {(['aerial', 'street'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setMapStyle(mode)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${
              mapStyle === mode
                ? 'bg-navy text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {mode === 'aerial' ? 'Aerial' : 'Street'}
          </button>
        ))}
      </div>
    </div>
  );
};
