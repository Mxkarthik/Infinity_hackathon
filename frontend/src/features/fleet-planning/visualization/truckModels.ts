import * as THREE from 'three';

/**
 * Generates a crisp HiDPI canvas texture showing the Fleet AI geometric container mark.
 */
function createCargoLogoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Clean off-white corrugated container side
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle vertical panel ribbing
    ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
    for (let x = 24; x < canvas.width - 16; x += 28) {
      ctx.fillRect(x, 12, 3, canvas.height - 24);
    }

    // Subtle emerald top trim stripe
    ctx.fillStyle = '#087568';
    ctx.fillRect(0, 0, canvas.width, 10);

    // Outer frame line
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

    // Fleet AI geometric 'F' emblem centered
    ctx.save();
    ctx.translate(216, 68);
    ctx.fillStyle = '#087568';
    ctx.beginPath();
    ctx.roundRect(0, 0, 80, 120, 10);
    ctx.fill();

    // Stylized white F mark inside badge
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(20, 22, 42, 16);
    ctx.fillRect(20, 22, 16, 76);
    ctx.fillRect(20, 54, 32, 14);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Generates a soft elliptical radial shadow texture painted beneath stationary assets.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(15, 36, 45, 0.34)');
    grad.addColorStop(0.55, 'rgba(15, 36, 45, 0.16)');
    grad.addColorStop(1, 'rgba(15, 36, 45, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds an original Fleet AI logistics truck model oriented forward along +X,
 * resting neatly on the Z = 0 ground plane (MapLibre Mercator Z-up convention).
 */
export function createFleetTruckGroup(): THREE.Group {
  const truck = new THREE.Group();
  truck.name = 'fleet-ai-truck';

  // Soft contact shadow directly on the map plane (Z = 0.01 avoids z-fighting)
  const shadowGeo = new THREE.PlaneGeometry(4.4, 2.0);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.set(0.0, 0.0, 0.015);
  truck.add(shadow);

  // Materials
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.72,
    metalness: 0.25,
  });
  const cargoPlainMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.06,
  });
  const logoTexture = createCargoLogoTexture();
  const cargoLogoMat = new THREE.MeshStandardMaterial({
    map: logoTexture,
    roughness: 0.36,
    metalness: 0.04,
  });
  const cabinOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.32,
    metalness: 0.18,
  });
  const cabinAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.15,
  });
  const windshieldMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.12,
    metalness: 0.55,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.08,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.75,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  // Chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.92, 0.2), chassisMat);
  chassis.position.set(0.0, 0.0, 0.34);
  truck.add(chassis);

  // Rear cargo container (BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z)
  // In Z-up Mercator coords, +Y and -Y are the side walls of a truck traveling along +X.
  const cargoGeo = new THREE.BoxGeometry(2.42, 1.06, 1.08);
  const cargo = new THREE.Mesh(cargoGeo, [
    cargoPlainMat, // front face (+X)
    cargoPlainMat, // rear doors (-X)
    cargoLogoMat, // side (+Y)
    cargoLogoMat, // side (-Y)
    cargoPlainMat, // roof (+Z)
    chassisMat, // underside (-Z)
  ]);
  cargo.position.set(-0.56, 0.0, 0.98);
  truck.add(cargo);

  // Subtle emerald cargo trim rail
  const roofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(2.45, 1.08, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x087568, roughness: 0.45 }),
  );
  roofTrim.position.set(-0.56, 0.0, 1.51);
  truck.add(roofTrim);

  // Tractor cabin base (orange)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.98, 0.8), cabinOrangeMat);
  cabBody.position.set(1.24, 0.0, 0.84);
  truck.add(cabBody);

  // Aerodynamic roof fairing (amber)
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.96, 0.24), cabinAmberMat);
  cabRoof.position.set(1.16, 0.0, 1.32);
  truck.add(cabRoof);

  // Dark blue-gray front windshield & side windows
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.84, 0.36),
    windshieldMat,
  );
  windshield.position.set(1.69, 0.0, 0.98);
  truck.add(windshield);

  const sideWindowL = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.05, 0.28),
    windshieldMat,
  );
  sideWindowL.position.set(1.36, 0.48, 0.98);
  truck.add(sideWindowL);

  const sideWindowR = sideWindowL.clone();
  sideWindowR.position.y = -0.48;
  truck.add(sideWindowR);

  // Front grille & bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.02, 0.18), chassisMat);
  bumper.position.set(1.74, 0.0, 0.42);
  truck.add(bumper);

  // Headlights
  const hlGeo = new THREE.BoxGeometry(0.06, 0.16, 0.1);
  const hlLeft = new THREE.Mesh(hlGeo, headlightMat);
  hlLeft.position.set(1.76, 0.34, 0.58);
  const hlRight = hlLeft.clone();
  hlRight.position.y = -0.34;
  truck.add(hlLeft, hlRight);

  // 6 wheels (3 axles: rear tandem + front steer)
  const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.18, 18);
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.2, 12);
  const axleX = [-1.25, -0.68, 1.24];
  const sideY = [-0.52, 0.52];

  for (const ax of axleX) {
    for (const sy of sideY) {
      const wheel = new THREE.Mesh(wheelGeo, rubberMat);
      wheel.position.set(ax, sy, 0.26);
      // Cylinder axis is Y by default, which is already lateral to +X travel!
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(ax, sy, 0.26);
      truck.add(wheel, hub);
    }
  }

  return truck;
}

/**
 * Builds an original miniature container port terminal (amber gantry crane + stacked containers)
 * strictly rendered at genuine port destinations (e.g., Visakhapatnam, Vizag, Kakinada, Chennai).
 */
export function createPortTerminalGroup(): THREE.Group {
  const port = new THREE.Group();
  port.name = 'fleet-ai-port-terminal';

  // Concrete terminal platform
  const padGeo = new THREE.BoxGeometry(3.8, 2.7, 0.14);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xd1dbe2,
    roughness: 0.85,
    metalness: 0.05,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0, 0.07);
  port.add(pad);

  // Soft base shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 3.3),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.position.set(0, 0, 0.01);
  port.add(shadow);

  // Subtle quay water edge trim on +X side
  const edgeTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 2.72, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 }),
  );
  edgeTrim.position.set(1.88, 0, 0.08);
  port.add(edgeTrim);

  // Amber gantry crane frame
  const craneMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.4,
    metalness: 0.28,
  });
  const craneLightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.24,
  });
  const legGeo = new THREE.BoxGeometry(0.14, 0.14, 2.25);
  const legPositions: Array<[number, number]> = [
    [0.55, -0.78],
    [1.35, -0.78],
    [0.55, 0.78],
    [1.35, 0.78],
  ];
  for (const [lx, ly] of legPositions) {
    const leg = new THREE.Mesh(legGeo, craneMat);
    leg.position.set(lx, ly, 1.26);
    port.add(leg);
  }

  // Horizontal crane portal crossbeams
  const crossRear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.72, 0.18), craneMat);
  crossRear.position.set(0.55, 0, 2.34);
  const crossFront = crossRear.clone();
  crossFront.position.x = 1.35;
  port.add(crossRear, crossFront);

  // Overhanging gantry boom/jib arm
  const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 0.18), craneLightMat);
  boom.position.set(1.45, 0, 2.5);
  port.add(boom);

  // Hoist cabin on boom
  const hoist = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }),
  );
  hoist.position.set(0.95, 0, 2.24);
  port.add(hoist);

  // Cable drop
  const cable = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.04, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x1e293b }),
  );
  cable.position.set(0.95, 0, 1.65);
  port.add(cable);

  // Stacked shipping containers (blue #2563EB & orange #EA580C & teal #087568)
  const contBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.46 });
  const contOrange = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.46 });
  const contTeal = new THREE.MeshStandardMaterial({ color: 0x087568, roughness: 0.46 });
  const contGeo = new THREE.BoxGeometry(1.18, 0.46, 0.42);

  const stackDefs: Array<[number, number, number, THREE.Material]> = [
    [-0.95, -0.72, 0.35, contBlue],
    [-0.95, -0.72, 0.78, contOrange],
    [-0.95, -0.18, 0.35, contOrange],
    [-0.95, 0.36, 0.35, contTeal],
    [-0.95, 0.36, 0.78, contBlue],
    [0.95, 0.0, 1.05, contOrange], // suspended near crane
  ];

  for (const [cx, cy, cz, mat] of stackDefs) {
    const c = new THREE.Mesh(contGeo, mat);
    c.position.set(cx, cy, cz);
    port.add(c);
  }

  return port;
}

/**
 * Neutral inland freight depot pad for non-port destinations (e.g., Hyderabad, Anakapalli).
 */
export function createDepotPadGroup(): THREE.Group {
  const depot = new THREE.Group();
  depot.name = 'fleet-ai-inland-depot';

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 2.0, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xdbe4ea, roughness: 0.85 }),
  );
  pad.position.set(0, 0, 0.06);
  depot.add(pad);

  const warehouse = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.2, 0.76),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 }),
  );
  warehouse.position.set(-0.35, 0.15, 0.5);
  depot.add(warehouse);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 1.26, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x087568, roughness: 0.45 }),
  );
  roof.position.set(-0.35, 0.15, 0.9);
  depot.add(roof);

  return depot;
}

/**
 * Disposes every geometry, material, and texture belonging to a Three.js object subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
        }
        mat.dispose();
      }
    }
  });
}

let cachedPreviewUrl: string | null = null;
let previewAttempted = false;

/**
 * Renders the Fleet AI Three.js truck once into an offscreen WebGL canvas
 * and caches the PNG data URL for reuse in Fleet Utilization.
 * Returns null cleanly if WebGL is unavailable (SVG isometric fallback renders instead).
 */
export function renderTruckPreviewDataUrl(): string | null {
  if (previewAttempted) {
    return cachedPreviewUrl;
  }
  previewAttempted = true;

  if (typeof document === 'undefined') {
    return null;
  }

  let renderer: THREE.WebGLRenderer | null = null;
  let truck: THREE.Group | null = null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 220;

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(320, 220, false);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
    keyLight.position.set(5, -5, 7);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd1fae5, 0.7);
    fillLight.position.set(-5, 4, 4);
    scene.add(fillLight);

    truck = createFleetTruckGroup();
    scene.add(truck);

    const camera = new THREE.PerspectiveCamera(34, 320 / 220, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(3.4, -4.6, 2.7);
    camera.lookAt(0.1, 0, 0.65);

    renderer.render(scene, camera);
    cachedPreviewUrl = canvas.toDataURL('image/png');
    return cachedPreviewUrl;
  } catch {
    return null;
  } finally {
    if (truck) {
      disposeObject3D(truck);
    }
    renderer?.dispose();
  }
}
