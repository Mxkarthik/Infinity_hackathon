/**
 * Pure helper mapping real geographic endpoints to appropriate destination terminal types.
 * Only genuine port destinations receive the gantry-crane container terminal model.
 */
const GENUINE_PORT_DESTINATIONS = new Set(['visakhapatnam', 'vizag', 'kakinada', 'chennai']);

export function isPortDestination(destinationName: string): boolean {
  const normalized = destinationName.trim().toLowerCase();
  return Array.from(GENUINE_PORT_DESTINATIONS).some((port) =>
    normalized.includes(port),
  );
}

/**
 * Lightweight isometric fallback preview of the original Fleet AI truck
 * (white container + Fleet AI mark, amber cabin, dark graphite chassis, metallic hubs)
 * used in the Fleet Utilization panel alongside/as fallback to Three.js WebGL preview.
 */
export const FLEET_TRUCK_ISOMETRIC_LABEL =
  'Isometric 3D truck preview — white cargo container with Fleet AI branding, amber cab, dark graphite chassis';
