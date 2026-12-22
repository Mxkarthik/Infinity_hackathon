import type { Map as MapLibreMap } from 'maplibre-gl';
import { MAP_OPERATIONAL_COLORS } from '../theme/mapTheme.tokens';

export const MAP_ICON_IDS = {
  freightConfirmed: 'fleetai-pkg-confirmed',
  freightAvailable: 'fleetai-pkg-available',
  freightUnconfirmed: 'fleetai-pkg-unconfirmed',
  freightUnavailable: 'fleetai-pkg-unavailable',
  freightSelected: 'fleetai-pkg-selected',
  destinationLight: 'fleetai-dest-light',
  destinationDark: 'fleetai-dest-dark',
  returnPickup: 'fleetai-return-pickup',
  vehicleEligible: 'fleetai-truck-eligible',
  vehiclePending: 'fleetai-truck-pending',
  vehicleIneligible: 'fleetai-truck-ineligible',
} as const;

interface CircleBadgeOptions {
  fill: string;
  stroke: string;
  outerRing?: string;
  icon: 'package' | 'flag' | 'truck' | 'return';
  glyphColor?: string;
}

function drawBadgeIcon(size: number, opts: CircleBadgeOptions): ImageData | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const cx = size / 2;
  const cy = size / 2;

  if (opts.outerRing) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = opts.outerRing;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.strokeStyle = opts.outerRing;
    ctx.stroke();
  }

  ctx.save();
  ctx.shadowColor = 'rgba(7, 24, 39, 0.22)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, opts.outerRing ? size * 0.34 : size * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = opts.fill;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, opts.outerRing ? size * 0.34 : size * 0.38, 0, Math.PI * 2);
  ctx.lineWidth = opts.outerRing ? 4 : 3.2;
  ctx.strokeStyle = opts.stroke;
  ctx.stroke();

  const g = opts.glyphColor ?? '#ffffff';
  ctx.strokeStyle = g;
  ctx.fillStyle = g;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (opts.icon === 'package') {
    ctx.lineWidth = 2.6;
    const s = size * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy - s * 0.45);
    ctx.lineTo(cx + s, cy + s * 0.55);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s, cy + s * 0.55);
    ctx.lineTo(cx - s, cy - s * 0.45);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s * 0.45);
    ctx.lineTo(cx, cy + s * 0.08);
    ctx.lineTo(cx + s, cy - s * 0.45);
    ctx.moveTo(cx, cy + s * 0.08);
    ctx.lineTo(cx, cy + s);
    ctx.stroke();
  } else if (opts.icon === 'flag') {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 10);
    ctx.lineTo(cx - 6, cy - 10);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 10);
    ctx.lineTo(cx + 9, cy - 5);
    ctx.lineTo(cx - 5, cy);
    ctx.closePath();
    ctx.fill();
  } else if (opts.icon === 'return') {
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.15, Math.PI * 0.15, Math.PI * 1.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.04, cy - size * 0.22);
    ctx.lineTo(cx + size * 0.16, cy - size * 0.12);
    ctx.lineTo(cx + size * 0.02, cy - size * 0.04);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.lineWidth = 2.2;
    ctx.fillRect(cx - 11, cy - 7, 13, 10);
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 4);
    ctx.lineTo(cx + 8, cy - 4);
    ctx.lineTo(cx + 11, cy + 1);
    ctx.lineTo(cx + 11, cy + 3);
    ctx.lineTo(cx + 2, cy + 3);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx - 6, cy + 6.5, 2.8, 0, Math.PI * 2);
    ctx.arc(cx + 6.5, cy + 6.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Registers HiDPI custom canvas symbol icons into a MapLibre instance.
 * Safe to invoke after every `style.load` event — checks `hasImage` first.
 */
export function ensureMapMarkerIcons(map: MapLibreMap): void {
  const specs: Array<{ id: string; size: number; opts: CircleBadgeOptions }> = [
    {
      id: MAP_ICON_IDS.freightConfirmed,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.freightConfirmed, stroke: '#ffffff', icon: 'package' },
    },
    {
      id: MAP_ICON_IDS.freightAvailable,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.freightAvailable, stroke: '#ffffff', icon: 'package' },
    },
    {
      id: MAP_ICON_IDS.freightUnconfirmed,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.freightUnconfirmed, stroke: '#ffffff', icon: 'package' },
    },
    {
      id: MAP_ICON_IDS.freightUnavailable,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.freightUnavailable, stroke: '#ffffff', icon: 'package' },
    },
    {
      id: MAP_ICON_IDS.freightSelected,
      size: 80,
      opts: {
        fill: MAP_OPERATIONAL_COLORS.freightSelected,
        stroke: '#ffffff',
        outerRing: MAP_OPERATIONAL_COLORS.freightSelected,
        icon: 'package',
      },
    },
    {
      id: MAP_ICON_IDS.destinationLight,
      size: 64,
      opts: { fill: '#071827', stroke: '#ffffff', icon: 'flag' },
    },
    {
      id: MAP_ICON_IDS.destinationDark,
      size: 64,
      opts: { fill: '#F8FAFC', stroke: '#071827', icon: 'flag', glyphColor: '#071827' },
    },
    {
      id: MAP_ICON_IDS.returnPickup,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.returnRoute, stroke: '#ffffff', icon: 'return' },
    },
    {
      id: MAP_ICON_IDS.vehicleEligible,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.vehicleAvailable, stroke: '#ffffff', icon: 'truck' },
    },
    {
      id: MAP_ICON_IDS.vehiclePending,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.attentionRisk, stroke: '#ffffff', icon: 'truck' },
    },
    {
      id: MAP_ICON_IDS.vehicleIneligible,
      size: 64,
      opts: { fill: MAP_OPERATIONAL_COLORS.unavailableBlocked, stroke: '#ffffff', icon: 'truck' },
    },
  ];

  for (const spec of specs) {
    if (!map.hasImage(spec.id)) {
      const img = drawBadgeIcon(spec.size, spec.opts);
      if (img) {
        map.addImage(spec.id, img, { pixelRatio: 2 });
      }
    }
  }
}
