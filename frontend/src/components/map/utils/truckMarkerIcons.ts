import type { Map as MapLibreMap } from 'maplibre-gl';

export const TRUCK_MARKER_ICON_IDS = {
  confirmed: 'fleetai-truck3d-confirmed',
  available: 'fleetai-truck3d-available',
  unconfirmed: 'fleetai-truck3d-unconfirmed',
  selected: 'fleetai-truck3d-selected',
  cluster: 'fleetai-truck3d-cluster',
  countBadge: 'fleetai-truck3d-count-badge',
} as const;

interface TruckBadgeSpec {
  id: string;
  src: string;
  ringColor: string;
  tintRgba: string;
  outerHaloRgba: string;
  isSelected?: boolean;
}

const TRUCK_BADGE_SPECS: readonly TruckBadgeSpec[] = [
  {
    id: TRUCK_MARKER_ICON_IDS.confirmed,
    src: '/assets/trucks/truck-confirmed.webp',
    ringColor: '#059669',
    tintRgba: 'rgba(5, 150, 105, 0.16)',
    outerHaloRgba: 'rgba(255, 255, 255, 0.92)',
  },
  {
    id: TRUCK_MARKER_ICON_IDS.available,
    src: '/assets/trucks/truck-available.webp',
    ringColor: '#2563EB',
    tintRgba: 'rgba(37, 99, 235, 0.15)',
    outerHaloRgba: 'rgba(255, 255, 255, 0.92)',
  },
  {
    id: TRUCK_MARKER_ICON_IDS.unconfirmed,
    src: '/assets/trucks/truck-unconfirmed.webp',
    ringColor: '#D97706',
    tintRgba: 'rgba(217, 119, 6, 0.16)',
    outerHaloRgba: 'rgba(255, 255, 255, 0.92)',
  },
  {
    id: TRUCK_MARKER_ICON_IDS.selected,
    src: '/assets/trucks/truck-selected.webp',
    ringColor: '#0D9488',
    tintRgba: 'rgba(13, 148, 136, 0.22)',
    outerHaloRgba: 'rgba(255, 255, 255, 0.98)',
    isSelected: true,
  },
  {
    id: TRUCK_MARKER_ICON_IDS.cluster,
    src: '/assets/trucks/truck-cluster.webp',
    ringColor: '#0F766E',
    tintRgba: 'rgba(15, 118, 110, 0.18)',
    outerHaloRgba: 'rgba(255, 255, 255, 0.94)',
  },
];

const cachedCompositeImages = new Map<string, ImageData>();
let loadPromise: Promise<void> | null = null;

function renderCompositeTruckBadge(
  img: HTMLImageElement | null,
  spec: TruckBadgeSpec,
): ImageData | null {
  if (typeof document === 'undefined') return null;

  const size = spec.isSelected ? 128 : 112;
  const cx = size / 2;
  const cy = size / 2;
  const radius = spec.isSelected ? size * 0.37 : size * 0.42;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Selected outer pulse ring
  if (spec.isSelected) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(13, 148, 136, 0.18)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0D9488';
    ctx.stroke();
  }

  // Soft elevation shadow beneath translucent marker
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fill();
  ctx.restore();

  // Translucent status-tinted interior
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = spec.tintRgba;
  ctx.fill();

  // Subtle specular inner rim
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.stroke();

  // Crisp outer status ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = spec.isSelected ? 4 : 3.2;
  ctx.strokeStyle = spec.ringColor;
  ctx.stroke();

  // Clip strictly inside circular marker so miniature 3D truck stays 100% contained
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.clip();
    const truckDrawSize = radius * 1.68;
    ctx.drawImage(
      img,
      cx - truckDrawSize / 2,
      cy - truckDrawSize / 2 + 1,
      truckDrawSize,
      truckDrawSize,
    );
    ctx.restore();
  }

  return ctx.getImageData(0, 0, size, size);
}

function renderCountBadgeImage(): ImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 48;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function upsertMapImages(map: MapLibreMap): void {
  if (!map.getStyle()) return;

  for (const [id, data] of cachedCompositeImages.entries()) {
    if (map.hasImage(id)) {
      map.updateImage(id, data);
    } else {
      map.addImage(id, data, { pixelRatio: 2 });
    }
  }
}

/**
 * Ensures optimized transparent WebP 3D Indian cargo truck sprites are loaded,
 * composited inside translucent circular status markers, and registered with MapLibre.
 */
export function ensureTruckMarkerIcons(map: MapLibreMap, onReady?: () => void): void {
  if (typeof document === 'undefined') return;

  // Register count badge immediately
  if (!cachedCompositeImages.has(TRUCK_MARKER_ICON_IDS.countBadge)) {
    const badgeData = renderCountBadgeImage();
    if (badgeData) {
      cachedCompositeImages.set(TRUCK_MARKER_ICON_IDS.countBadge, badgeData);
    }
  }

  if (cachedCompositeImages.size >= TRUCK_BADGE_SPECS.length + 1) {
    upsertMapImages(map);
    onReady?.();
    return;
  }

  if (!loadPromise) {
    loadPromise = Promise.all(
      TRUCK_BADGE_SPECS.map(async (spec) => {
        const img = await loadImage(spec.src);
        const composite = renderCompositeTruckBadge(img, spec);
        if (composite) {
          cachedCompositeImages.set(spec.id, composite);
        }
      }),
    ).then(() => undefined);
  }

  void loadPromise.then(() => {
    upsertMapImages(map);
    onReady?.();
  });
}
