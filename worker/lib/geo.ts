export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(bLat - aLat), dLng = r(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// Public pins are moved about 300 m in a direction fixed per listing, so the exact address stays private until accepted.
export function approx(lat: number, lng: number, seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const angle = (h % 360) * (Math.PI / 180);
  const d = 0.0027;
  return { lat: +(lat + d * Math.sin(angle)).toFixed(5), lng: +(lng + (d * Math.cos(angle)) / Math.cos((lat * Math.PI) / 180)).toFixed(5) };
}
