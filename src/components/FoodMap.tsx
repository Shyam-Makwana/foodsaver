import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type Pin = { id: string; lat: number; lng: number; title?: string; html?: string; urgent?: boolean };

const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const icon = (cls: string) => L.divIcon({ className: '', html: `<div class="pin ${cls}"></div>`, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });

type Props = {
  pins: Pin[];
  center: [number, number];
  zoom?: number;
  me?: [number, number] | null;
  draggable?: boolean;
  onMove?: (lat: number, lng: number) => void;
  onOpen?: (id: string) => void;
  label: string;
};

// Plain Leaflet with free OpenStreetMap tiles; no API key and no billing.
export default function FoodMap({ pins, center, zoom = 12, me, draggable, onMove, onOpen, label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
    if (isDark()) el.current!.classList.add('dark-tiles');
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    // Redraw tiles when the box changes size, e.g. when switching from list to map on a phone.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { map.current?.setView(center, map.current.getZoom() || zoom); }, [center[0], center[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const p of pins) {
      const mk = L.marker([p.lat, p.lng], { icon: icon(p.urgent ? 'urgent' : ''), draggable, title: p.title, keyboard: true, alt: p.title ?? 'Pickup spot' });
      if (p.html) mk.bindPopup(p.html);
      if (onOpen) mk.on('popupopen', () => onOpen(p.id));
      if (draggable && onMove) mk.on('dragend', () => { const ll = mk.getLatLng(); onMove(ll.lat, ll.lng); });
      mk.addTo(g);
    }
    if (me) L.marker(me, { icon: L.divIcon({ className: '', html: '<div class="pin me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: 'You are here' }).addTo(g);
  }, [pins, me, draggable, onMove, onOpen]);

  useEffect(() => {
    if (!draggable || !onMove || !map.current) return;
    const m = map.current;
    const click = (e: L.LeafletMouseEvent) => onMove(e.latlng.lat, e.latlng.lng);
    m.on('click', click);
    return () => { m.off('click', click); };
  }, [draggable, onMove]);

  return <div ref={el} className="map" role="region" aria-label={label} />;
}
