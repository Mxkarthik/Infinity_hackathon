import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Generates a soft elliptical radial contact shadow texture resting cleanly under assets.
 */
function createContactShadowTexture(rx = 0.45, ry = 0.4, alpha = 0.36): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 120);
    grad.addColorStop(0, `rgba(15, 28, 36, ${alpha})`);
    grad.addColorStop(0.5, `rgba(15, 28, 36, ${alpha * 0.52})`);
    grad.addColorStop(0.8, `rgba(15, 28, 36, ${alpha * 0.14})`);
    grad.addColorStop(1, 'rgba(15, 28, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-128, -256, 256, 512);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates high-resolution PBR textures (albedo, bump, roughness) for the Fleet AI
 * white corrugated trailer sides with baked edge AO and crisp emerald branding.
 */
function createTrailerSideTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 448;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const actx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d');

  if (actx && bctx && rctx) {
    actx.fillStyle = '#F7F9FB';
    actx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);
    rctx.fillStyle = '#5e5e5e';
    rctx.fillRect(0, 0, w, h);

    // Subtle vertical insulated panel seams
    for (let x = 28; x < w - 24; x += 48) {
      actx.fillStyle = 'rgba(148, 163, 184, 0.19)';
      actx.fillRect(x, 22, 2, h - 54);
      actx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      actx.fillRect(x + 2, 22, 2, h - 54);

      bctx.fillStyle = '#525252';
      bctx.fillRect(x, 22, 3, h - 54);
      bctx.fillStyle = '#a4a4a4';
      bctx.fillRect(x + 3, 22, 2, h - 54);

      rctx.fillStyle = '#888888';
      rctx.fillRect(x, 22, 4, h - 54);
    }

    // Baked vertical ambient occlusion near top & bottom aluminum rub-rails
    const topAo = actx.createLinearGradient(0, 0, 0, 54);
    topAo.addColorStop(0, 'rgba(15, 23, 42, 0.16)');
    topAo.addColorStop(1, 'rgba(15, 23, 42, 0)');
    actx.fillStyle = topAo;
    actx.fillRect(0, 0, w, 54);

    const botAo = actx.createLinearGradient(0, h - 82, 0, h);
    botAo.addColorStop(0, 'rgba(15, 23, 42, 0)');
    botAo.addColorStop(1, 'rgba(15, 23, 42, 0.25)');
    actx.fillStyle = botAo;
    actx.fillRect(0, h - 82, w, 82);

    // Brushed aluminum perimeter rub-rails
    actx.fillStyle = '#D5DEE6';
    actx.fillRect(0, 0, w, 20);
    actx.fillRect(0, h - 30, w, 30);
    actx.fillStyle = '#94A3B8';
    actx.fillRect(0, 19, w, 3);
    actx.fillRect(0, h - 31, w, 3);

    // Signature Fleet AI emerald accent stripes
    actx.fillStyle = '#078675';
    actx.fillRect(24, h - 62, w - 48, 13);
    actx.fillStyle = '#34D399';
    actx.fillRect(24, h - 48, w - 48, 4);

    // Centered Fleet AI shield badge + wordmark
    actx.save();
    actx.translate(285, 128);
    actx.fillStyle = '#078675';
    actx.beginPath();
    actx.roundRect(0, 0, 132, 132, 22);
    actx.fill();

    actx.strokeStyle = 'rgba(167, 243, 208, 0.65)';
    actx.lineWidth = 4;
    actx.beginPath();
    actx.roundRect(8, 8, 116, 116, 16);
    actx.stroke();

    actx.fillStyle = '#FFFFFF';
    actx.fillRect(36, 30, 62, 19);
    actx.fillRect(36, 30, 20, 74);
    actx.fillRect(36, 64, 46, 17);
    actx.fillStyle = '#34D399';
    actx.beginPath();
    actx.moveTo(88, 64);
    actx.lineTo(102, 72.5);
    actx.lineTo(88, 81);
    actx.closePath();
    actx.fill();

    actx.fillStyle = '#0F242D';
    actx.font = '800 74px system-ui, -apple-system, Segoe UI, sans-serif';
    actx.textBaseline = 'middle';
    actx.fillText('Fleet', 162, 58);
    actx.fillStyle = '#078675';
    actx.fillText('AI', 352, 58);

    actx.fillStyle = '#475569';
    actx.font = '700 21px system-ui, -apple-system, Segoe UI, sans-serif';
    actx.fillText('OPTIMIZED LINEHAUL', 164, 104);
    actx.restore();

    // DOT reflective safety dashes along lower rail
    for (let x = 44; x < w - 64; x += 68) {
      actx.fillStyle = x % 136 === 44 ? '#DC2626' : '#F8FAFC';
      actx.fillRect(x, h - 22, 34, 7);
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates corrugated steel ISO container PBR textures (albedo + bump + baked AO + stencil).
 */
function createContainerTextures(hexColor: string, codeText: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d');

  if (ctx && bctx) {
    const base = new THREE.Color(hexColor);
    const dark = base.clone().multiplyScalar(0.72);
    const light = base.clone().lerp(new THREE.Color(0xffffff), 0.14);

    ctx.fillStyle = `#${base.getHexString()}`;
    ctx.fillRect(0, 0, w, h);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    for (let x = 22; x < w - 22; x += 16) {
      ctx.fillStyle = `#${light.getHexString()}`;
      ctx.fillRect(x, 18, 6, h - 36);
      ctx.fillStyle = `#${dark.getHexString()}`;
      ctx.fillRect(x + 6, 18, 4, h - 36);
      ctx.fillStyle = 'rgba(0,0,0,0.11)';
      ctx.fillRect(x + 10, 18, 2, h - 36);

      bctx.fillStyle = '#dcdcdc';
      bctx.fillRect(x, 18, 6, h - 36);
      bctx.fillStyle = '#292929';
      bctx.fillRect(x + 6, 18, 6, h - 36);
    }

    const gradTop = ctx.createLinearGradient(0, 0, 0, 42);
    gradTop.addColorStop(0, 'rgba(0,0,0,0.32)');
    gradTop.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradTop;
    ctx.fillRect(0, 0, w, 42);

    const gradBot = ctx.createLinearGradient(0, h - 56, 0, h);
    gradBot.addColorStop(0, 'rgba(0,0,0,0)');
    gradBot.addColorStop(1, 'rgba(0,0,0,0.40)');
    ctx.fillStyle = gradBot;
    ctx.fillRect(0, h - 56, w, 56);

    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 18, w, 18);

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 17px ui-monospace, Menlo, monospace';
    ctx.fillText(codeText, 38, 52);
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillText('45G1 · MAX GROSS 30,480 KG', 38, 70);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createTireTreadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#c8c8c8';
    for (const x of [24, 62, 100, 138, 176]) {
      ctx.fillRect(x, 0, 24, 128);
    }
    ctx.fillStyle = '#404040';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(0, y, 256, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function createConcreteQuayTexture(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  const r = document.createElement('canvas');
  r.width = s;
  r.height = s;
  const rctx = r.getContext('2d');

  if (ctx && rctx) {
    ctx.fillStyle = '#C9D3DC';
    ctx.fillRect(0, 0, s, s);
    rctx.fillStyle = '#b4b4b4';
    rctx.fillRect(0, 0, s, s);

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 2400; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rad = 1 + rand() * 2.4;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(51,65,85,0.09)';
      ctx.fillRect(x, y, rad, rad);
    }

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
    ctx.lineWidth = 2;
    for (let p = 64; p < s; p += 64) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(71, 85, 105, 0.1)';
    ctx.fillRect(30, 24, 215, s - 48);

    // Safety yellow apron line near waterside quay edge (+X)
    ctx.fillStyle = '#EAB308';
    ctx.fillRect(s - 48, 0, 8, s);

    ctx.save();
    ctx.beginPath(); ctx.rect(s - 28, 0, 22, s); ctx.clip();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(s - 28, 0, 22, s);
    ctx.fillStyle = '#334155';
    for (let y = -32; y < s + 32; y += 26) {
      ctx.beginPath();
      ctx.moveTo(s - 28, y); ctx.lineTo(s - 6, y + 13);
      ctx.lineTo(s - 6, y + 24); ctx.lineTo(s - 28, y + 11);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    const ao = ctx.createRadialGradient(s * 0.45, s * 0.5, s * 0.22, s * 0.5, s * 0.5, s * 0.72);
    ao.addColorStop(0, 'rgba(15,23,42,0)');
    ao.addColorStop(1, 'rgba(15,23,42,0.2)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 0, s, s);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/**
 * Builds a smooth LatheGeometry tire with deep machined alloy rim and 8 chrome lug bolts.
 */
function createDetailedWheel(isDual: boolean, treadTex: THREE.CanvasTexture): THREE.Group {
  const wheelGroup = new THREE.Group();

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x171b21,
    roughness: 0.88,
    metalness: 0.06,
    bumpMap: treadTex,
    bumpScale: 0.014,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4dbe3,
    roughness: 0.2,
    metalness: 0.88,
  });
  const darkRimMat = new THREE.MeshStandardMaterial({
    color: 0x2c3643,
    roughness: 0.42,
    metalness: 0.68,
  });

  const singleTirePts = [
    new THREE.Vector2(0.16, -0.105),
    new THREE.Vector2(0.245, -0.112),
    new THREE.Vector2(0.285, -0.095),
    new THREE.Vector2(0.292, -0.065),
    new THREE.Vector2(0.292, 0.065),
    new THREE.Vector2(0.285, 0.095),
    new THREE.Vector2(0.245, 0.112),
    new THREE.Vector2(0.16, 0.105),
    new THREE.Vector2(0.155, -0.105),
  ];
  const tireGeo = new THREE.LatheGeometry(singleTirePts, 20);
  tireGeo.rotateX(Math.PI / 2);

  const offsets = isDual ? [-0.125, 0.125] : [0];
  for (const dz of offsets) {
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.position.z = dz;
    wheelGroup.add(tire);
  }

  const outerZ = isDual ? 0.16 : 0.05;
  const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.16, 18), alloyMat);
  rimBarrel.rotation.x = Math.PI / 2;
  rimBarrel.position.z = outerZ - 0.05;
  wheelGroup.add(rimBarrel);

  const innerDish = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 16), darkRimMat);
  innerDish.rotation.x = Math.PI / 2;
  innerDish.position.z = outerZ + 0.015;
  wheelGroup.add(innerDish);

  const lipRing = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.016, 8, 20), alloyMat);
  lipRing.position.z = outerZ + 0.032;
  wheelGroup.add(lipRing);

  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.08, 14),
    isDual ? darkRimMat : alloyMat,
  );
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.z = outerZ + 0.036;
  wheelGroup.add(hubCap);

  const lugGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6);
  lugGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, alloyMat);
    lug.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, outerZ + 0.035);
    wheelGroup.add(lug);
  }

  return wheelGroup;
}

/**
 * Builds the approved industrial-miniature Fleet AI Semi-Truck (Y-up convention, facing +X).
 * Ground rests cleanly at y = 0.0. Reused identically on the map AND in Fleet Utilization.
 */
export function createFleetTruckGroup(): THREE.Group {
  const truck = new THREE.Group();
  truck.name = 'FleetAI_SemiTruck_Hero';

  const treadTex = createTireTreadTexture();
  const sideTex = createTrailerSideTextures();

  // Rich automotive amber-orange tractor finish (vivid, crisp, never washed out)
  const cabPaint = new THREE.MeshPhysicalMaterial({
    color: 0xea580c,
    roughness: 0.32,
    metalness: 0.14,
    clearcoat: 0.32,
    clearcoatRoughness: 0.25,
  });
  const cabAmberTrim = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    roughness: 0.34,
    metalness: 0.12,
    clearcoat: 0.28,
    clearcoatRoughness: 0.26,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1f31,
    roughness: 0.07,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
  });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1b232d, roughness: 0.62, metalness: 0.36 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x2a3441, roughness: 0.46, metalness: 0.32 });
  const brushedAlum = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.85 });
  const whitePaint = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fa,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.26,
  });
  const trailerLogoMat = new THREE.MeshPhysicalMaterial({
    map: sideTex.map,
    bumpMap: sideTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: sideTex.roughnessMap,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.22,
  });
  const headlightGlass = new THREE.MeshPhysicalMaterial({
    color: 0xfff8dc,
    emissive: 0xfde68a,
    emissiveIntensity: 0.85,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  const amberMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x078675, roughness: 0.35, metalness: 0.2 });

  // Soft elliptical contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(6.1, 2.2),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(0.46, 0.38, 0.35),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.02, 0.022, 0);
  truck.add(shadowPlane);

  // Heavy twin-rail chassis
  for (const dz of [-0.26, 0.26]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(4.48, 0.14, 0.09, 2, 0.015), chassisMat);
    rail.position.set(0.05, 0.42, dz);
    truck.add(rail);
  }
  const deckPlate = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.06, 0.88, 2, 0.01), skirtMat);
  deckPlate.position.set(0.75, 0.48, 0);
  truck.add(deckPlate);

  const hitch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 16), chassisMat);
  hitch.position.set(0.48, 0.54, 0);
  truck.add(hitch);

  // Dual brushed-aluminum fuel tanks with rubber straps
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.72, 16), brushedAlum);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(1.08, 0.38, side * 0.48);
    truck.add(tank);
    for (const dx of [-0.22, 0.22]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 6, 16), chassisMat);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(1.08 + dx, 0.38, side * 0.48);
      truck.add(strap);
    }
  }

  // Sculpted beveled tractor cab profile
  const cabShape = new THREE.Shape();
  cabShape.moveTo(1.22, 0.52);
  cabShape.lineTo(1.22, 1.56);
  cabShape.quadraticCurveTo(1.22, 1.72, 1.38, 1.74);
  cabShape.lineTo(1.94, 1.71);
  cabShape.quadraticCurveTo(2.14, 1.68, 2.2, 1.46);
  cabShape.lineTo(2.36, 1.06);
  cabShape.quadraticCurveTo(2.42, 0.94, 2.42, 0.72);
  cabShape.lineTo(2.42, 0.52);
  cabShape.lineTo(2.08, 0.52);
  cabShape.absarc(1.74, 0.29, 0.36, 0.28, Math.PI - 0.28, false);
  cabShape.lineTo(1.22, 0.52);

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.02,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 14,
  });
  cabGeo.translate(0, 0, -0.51);
  truck.add(new THREE.Mesh(cabGeo, cabPaint));

  // Aerodynamic roof fairing
  const fairShape = new THREE.Shape();
  fairShape.moveTo(1.22, 1.68);
  fairShape.lineTo(1.22, 1.98);
  fairShape.quadraticCurveTo(1.52, 1.98, 1.88, 1.71);
  fairShape.lineTo(1.22, 1.68);
  const fairGeo = new THREE.ExtrudeGeometry(fairShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 12,
  });
  fairGeo.translate(0, 0, -0.48);
  truck.add(new THREE.Mesh(fairGeo, cabAmberTrim));

  for (const side of [-1, 1]) {
    const flap = new THREE.Mesh(new RoundedBoxGeometry(0.24, 1.24, 0.045, 2, 0.015), cabAmberTrim);
    flap.position.set(1.16, 1.22, side * 0.54);
    truck.add(flap);
  }

  // Sculpted front bumper, chin lip, chrome grille & LED headlights
  const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.32, 1.22, 3, 0.055), skirtMat);
  bumper.position.set(2.38, 0.42, 0);
  const chinLip = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.07, 1.12, 2, 0.02), cabAmberTrim);
  chinLip.position.set(2.43, 0.28, 0);
  const grilleRecess = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.44, 0.78, 2, 0.02), chassisMat);
  grilleRecess.position.set(2.455, 0.78, 0);
  truck.add(bumper, chinLip, grilleRecess);

  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.035, 0.032, 0.7, 1, 0.01), brushedAlum);
    bar.position.set(2.482, 0.64 + i * 0.09, 0);
    truck.add(bar);
  }

  const badgeDot = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.09, 0.14, 1, 0.01), tealAccentMat);
  badgeDot.position.set(2.49, 0.91, 0);
  truck.add(badgeDot);

  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.15, 0.22, 2, 0.02), chassisMat);
    housing.position.set(2.445, 0.56, side * 0.46);
    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.09, 0.17, 2, 0.015), headlightGlass);
    lens.position.set(2.48, 0.56, side * 0.46);
    const fog = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.055, 0.1, 1, 0.01), amberMarkerMat);
    fog.position.set(2.535, 0.36, side * 0.43);
    truck.add(housing, lens, fog);
  }

  // Wrap-around dark tinted windshield, sun visor & roof clearance LEDs
  const windshield = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.5, 1.04, 3, 0.022), glassMat);
  windshield.position.set(2.3, 1.32, 0);
  windshield.rotation.z = 0.28;
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.075, 1.12, 2, 0.022), skirtMat);
  visor.position.set(2.24, 1.63, 0);
  visor.rotation.z = -0.18;
  truck.add(windshield, visor);

  for (const dz of [-0.36, 0, 0.36]) {
    const led = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.028, 0.06, 1, 0.008), amberMarkerMat);
    led.position.set(2.19, 1.72, dz);
    truck.add(led);
  }

  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.42, 0.04, 2, 0.015), glassMat);
    sideWin.position.set(1.88, 1.3, side * 0.568);
    const doorHandle = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.032, 0.035, 1, 0.008), chassisMat);
    doorHandle.position.set(1.6, 0.94, side * 0.585);
    const fender = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.042, 8, 18, Math.PI * 0.92), skirtMat);
    fender.position.set(1.74, 0.29, side * 0.54);
    fender.rotation.z = Math.PI * 0.04;
    const stepBar = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.04, 0.06, 1, 0.01), brushedAlum);
    stepBar.position.set(1.42, 0.56, side * 0.58);
    const armTop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8), chassisMat);
    armTop.rotation.x = Math.PI / 2;
    armTop.position.set(2.14, 1.38, side * 0.65);
    const armBot = armTop.clone();
    armBot.position.y = 1.18;
    const mirrorHousing = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.29, 0.075, 2, 0.02), skirtMat);
    mirrorHousing.position.set(2.14, 1.29, side * 0.745);
    truck.add(sideWin, doorHandle, fender, stepBar, armTop, armBot, mirrorHousing);
  }

  // Beveled white corrugated trailer
  const trailerLen = 3.36;
  const trailerH = 1.32;
  const trailerW = 1.22;
  const trailerCenterX = -0.68;
  const trailerCenterY = 1.28;

  const trailerBody = new THREE.Mesh(
    new RoundedBoxGeometry(trailerLen, trailerH, trailerW, 4, 0.055),
    whitePaint,
  );
  trailerBody.position.set(trailerCenterX, trailerCenterY, 0);
  truck.add(trailerBody);

  const decalGeo = new THREE.PlaneGeometry(trailerLen - 0.14, trailerH - 0.12);
  const sidePos = new THREE.Mesh(decalGeo, trailerLogoMat);
  sidePos.position.set(trailerCenterX, trailerCenterY, trailerW / 2 + 0.012);
  const sideNeg = new THREE.Mesh(decalGeo, trailerLogoMat);
  sideNeg.position.set(trailerCenterX, trailerCenterY, -trailerW / 2 - 0.012);
  sideNeg.rotation.y = Math.PI;
  truck.add(sidePos, sideNeg);

  const castGeo = new RoundedBoxGeometry(0.095, 0.095, 0.095, 1, 0.016);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cast = new THREE.Mesh(castGeo, brushedAlum);
        cast.position.set(
          trailerCenterX + sx * (trailerLen / 2 - 0.05),
          trailerCenterY + sy * (trailerH / 2 - 0.05),
          sz * (trailerW / 2 - 0.05),
        );
        truck.add(cast);
      }
    }
  }

  const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.02, trailerH - 0.16, 0.016), chassisMat);
  doorSeam.position.set(trailerCenterX - trailerLen / 2 - 0.005, trailerCenterY, 0);
  truck.add(doorSeam);

  for (const dz of [-0.2, 0.2]) {
    const lockBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, trailerH - 0.24, 8), brushedAlum);
    lockBar.position.set(trailerCenterX - trailerLen / 2 - 0.022, trailerCenterY, dz);
    truck.add(lockBar);
  }

  const rearBumper = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.14, trailerW - 0.04, 2, 0.02), skirtMat);
  rearBumper.position.set(trailerCenterX - trailerLen / 2 + 0.02, 0.44, 0);
  truck.add(rearBumper);

  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.07, 0.22, 1, 0.012), tailLightMat);
    tail.position.set(trailerCenterX - trailerLen / 2 - 0.015, 0.45, side * 0.41);
    const sideGuard = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.18, 0.045, 2, 0.015), skirtMat);
    sideGuard.position.set(-0.22, 0.44, side * 0.54);
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.34, 0.09, 1, 0.015), chassisMat);
    leg.position.set(0.62, 0.44, side * 0.42);
    truck.add(tail, sideGuard, leg);
  }

  for (const wp of [
    { x: 1.74, dual: false },
    { x: 0.46, dual: true },
    { x: -1.16, dual: true },
    { x: -1.8, dual: true },
  ]) {
    for (const side of [-1, 1]) {
      const wheel = createDetailedWheel(wp.dual, treadTex);
      wheel.position.set(wp.x, 0.292, side * (wp.dual ? 0.44 : 0.52));
      if (side === -1) wheel.rotation.y = Math.PI;
      truck.add(wheel);
    }
  }

  return truck;
}

function createStrut(p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 8), mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function createShippingContainer(
  hexColor: string,
  codeText: string,
  length = 1.65,
  height = 0.58,
  width = 0.62,
): THREE.Group {
  const g = new THREE.Group();
  const tex = createContainerTextures(hexColor, codeText);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.48,
    metalness: 0.26,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor).multiplyScalar(0.72),
    roughness: 0.44,
    metalness: 0.36,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 });

  g.add(new THREE.Mesh(new RoundedBoxGeometry(length, height, width, 2, 0.02), bodyMat));

  const cGeo = new RoundedBoxGeometry(0.085, 0.085, 0.085, 1, 0.012);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cast = new THREE.Mesh(cGeo, frameMat);
        cast.position.set(sx * (length / 2 - 0.02), sy * (height / 2 - 0.02), sz * (width / 2 - 0.02));
        g.add(cast);
      }
    }
  }

  for (const dz of [-0.14, 0.14]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, height - 0.08, 6), metalMat);
    rod.position.set(length / 2 + 0.012, 0, dz);
    g.add(rod);
  }
  return g;
}

/**
 * Builds the approved industrial-miniature Port Container Terminal (Y-up convention):
 * open steel-truss amber STS gantry crane, concrete quay w/ hazard edge & fenders,
 * twin steel crane rails, machinery house, operator cab, spreader + suspended load,
 * and corrugated 40ft ISO containers (blue, orange, slate-neutral, teal).
 */
export function createPortTerminalGroup(): THREE.Group {
  const port = new THREE.Group();
  port.name = 'FleetAI_PortTerminal_Hero';
  const quayTex = createConcreteQuayTexture();

  const craneAmber = new THREE.MeshPhysicalMaterial({
    color: 0xe06608,
    roughness: 0.34,
    metalness: 0.2,
    clearcoat: 0.22,
    clearcoatRoughness: 0.3,
  });
  const craneDarkAmber = new THREE.MeshStandardMaterial({ color: 0xa84704, roughness: 0.44, metalness: 0.32 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x24303c, roughness: 0.48, metalness: 0.65 });
  const steelLight = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.78 });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: quayTex.map,
    roughnessMap: quayTex.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });
  const concreteSideMat = new THREE.MeshStandardMaterial({ color: 0x9faab5, roughness: 0.88, metalness: 0.04 });
  const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.15 });
  const cabGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1f31, roughness: 0.08, metalness: 0.2, clearcoat: 1.0 });
  const houseWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeff3f7, roughness: 0.42, metalness: 0.12 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 4.4),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(0.45, 0.42, 0.3),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.1, 0.01, 0);
  port.add(shadow);

  const quayW = 4.9;
  const quayH = 0.26;
  const quayD = 3.25;
  const quay = new THREE.Mesh(
    new RoundedBoxGeometry(quayW, quayH, quayD, 2, 0.03),
    [concreteSideMat, concreteSideMat, concreteMat, concreteSideMat, concreteSideMat, concreteSideMat],
  );
  quay.position.set(0, quayH / 2, 0);
  port.add(quay);

  const deckY = quayH;

  for (const dz of [-1.05, 0, 1.05]) {
    const fender = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.18, 0.26, 2, 0.03), steelDark);
    fender.position.set(quayW / 2 + 0.06, deckY * 0.55, dz);
    const bollardBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.12, 12), hazardYellow);
    bollardBase.position.set(quayW / 2 - 0.12, deckY + 0.06, dz + 0.34);
    const bollardCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.04, 12), hazardYellow);
    bollardCap.position.set(quayW / 2 - 0.12, deckY + 0.13, dz + 0.34);
    port.add(fender, bollardBase, bollardCap);
  }

  const railXs = [0.18, 1.72];
  for (const rx of railXs) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, quayD - 0.14), steelDark);
    rail.position.set(rx, deckY + 0.025, 0);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, quayD - 0.14), steelLight);
    railTop.position.set(rx, deckY + 0.055, 0);
    port.add(rail, railTop);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.042, 2.35, 10), steelLight);
  mast.position.set(-2.12, deckY + 1.175, -1.32);
  const lampHead = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.07, 0.16, 1, 0.015), steelDark);
  lampHead.position.set(-2.02, deckY + 2.35, -1.32);
  port.add(mast, lampHead);

  const craneZ = [-0.88, 0.88];
  const botY = deckY + 0.22;
  const boomY = deckY + 2.48;
  const apexY = deckY + 3.92;

  for (const rx of railXs) {
    for (const cz of craneZ) {
      const bogie = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.18, 0.62, 2, 0.025), steelDark);
      bogie.position.set(rx, deckY + 0.14, cz);
      port.add(bogie);
      for (const wz of [-0.22, -0.07, 0.07, 0.22]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.065, 12), steelLight);
        w.rotation.z = Math.PI / 2;
        w.position.set(rx, deckY + 0.095, cz + wz);
        port.add(w);
      }
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.1, 0.05, 1, 0.01), hazardYellow);
      cap.position.set(rx, deckY + 0.13, cz + 0.32);
      const cap2 = cap.clone();
      cap2.position.z = cz - 0.32;
      port.add(cap, cap2);
    }
  }

  const legNodes: Record<string, THREE.Vector3> = {};
  for (const [sideKey, bx, tx] of [
    ['land', 0.18, 0.56] as const,
    ['sea', 1.72, 1.48] as const,
  ]) {
    for (const [zKey, bz, tz] of [
      ['n', -0.88, -0.46] as const,
      ['s', 0.88, 0.46] as const,
    ]) {
      const pBot = new THREE.Vector3(bx, botY, bz);
      const pTop = new THREE.Vector3(tx, boomY, tz);
      port.add(createStrut(pBot, pTop, 0.075, craneAmber));
      legNodes[`${sideKey}_${zKey}_b`] = pBot;
      legNodes[`${sideKey}_${zKey}_t`] = pTop;
      legNodes[`${sideKey}_${zKey}_m`] = new THREE.Vector3().lerpVectors(pBot, pTop, 0.52);
    }
    const ln = (k: string) => legNodes[k]!;
    port.add(
      createStrut(
        ln(`${sideKey}_n_b`).clone().add(new THREE.Vector3(0, 0.06, 0)),
        ln(`${sideKey}_s_b`).clone().add(new THREE.Vector3(0, 0.06, 0)),
        0.058,
        craneDarkAmber,
      ),
    );
    port.add(createStrut(ln(`${sideKey}_n_m`), ln(`${sideKey}_s_m`), 0.052, craneDarkAmber));
    port.add(createStrut(ln(`${sideKey}_n_t`), ln(`${sideKey}_s_t`), 0.065, craneAmber));
    port.add(createStrut(ln(`${sideKey}_n_m`), ln(`${sideKey}_s_t`), 0.028, craneDarkAmber));
    port.add(createStrut(ln(`${sideKey}_s_m`), ln(`${sideKey}_n_t`), 0.028, craneDarkAmber));
  }

  const ln = (k: string) => legNodes[k]!;
  for (const zKey of ['n', 's']) {
    port.add(createStrut(ln(`land_${zKey}_m`), ln(`sea_${zKey}_m`), 0.05, craneAmber));
    port.add(createStrut(ln(`land_${zKey}_b`), ln(`sea_${zKey}_m`), 0.028, craneDarkAmber));
    port.add(createStrut(ln(`sea_${zKey}_b`), ln(`land_${zKey}_m`), 0.028, craneDarkAmber));
    port.add(createStrut(ln(`land_${zKey}_m`), ln(`sea_${zKey}_t`), 0.028, craneDarkAmber));
    port.add(createStrut(ln(`sea_${zKey}_m`), ln(`land_${zKey}_t`), 0.028, craneDarkAmber));
  }

  const apexN = new THREE.Vector3(1.06, apexY, -0.34);
  const apexS = new THREE.Vector3(1.06, apexY, 0.34);
  port.add(createStrut(ln('land_n_t'), apexN, 0.058, craneAmber));
  port.add(createStrut(ln('sea_n_t'), apexN, 0.058, craneAmber));
  port.add(createStrut(ln('land_s_t'), apexS, 0.058, craneAmber));
  port.add(createStrut(ln('sea_s_t'), apexS, 0.058, craneAmber));
  port.add(createStrut(apexN, apexS, 0.052, craneDarkAmber));
  port.add(createStrut(ln('sea_n_t'), apexS, 0.024, craneDarkAmber));
  port.add(createStrut(ln('sea_s_t'), apexN, 0.024, craneDarkAmber));

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.0 }),
  );
  beacon.position.set(1.06, apexY + 0.09, 0);
  port.add(beacon);

  const boomXStart = -0.82;
  const boomXEnd = 3.55;
  const boomH = 0.28;
  const boomZOff = 0.42;

  for (const sz of [-1, 1]) {
    const z = sz * boomZOff;
    port.add(createStrut(new THREE.Vector3(boomXStart, boomY, z), new THREE.Vector3(boomXEnd, boomY, z), 0.048, craneAmber));
    port.add(createStrut(new THREE.Vector3(boomXStart + 0.12, boomY + boomH, z), new THREE.Vector3(boomXEnd - 0.12, boomY + boomH, z), 0.036, craneDarkAmber));
    const segs = 9;
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      const pBot0 = new THREE.Vector3(THREE.MathUtils.lerp(boomXStart, boomXEnd, f0), boomY, z);
      const pTopMid = new THREE.Vector3(THREE.MathUtils.lerp(boomXStart + 0.1, boomXEnd - 0.1, (f0 + f1) / 2), boomY + boomH, z);
      const pBot1 = new THREE.Vector3(THREE.MathUtils.lerp(boomXStart, boomXEnd, f1), boomY, z);
      port.add(createStrut(pBot0, pTopMid, 0.018, craneDarkAmber));
      port.add(createStrut(pTopMid, pBot1, 0.018, craneDarkAmber));
    }
  }

  for (let x = boomXStart + 0.2; x <= boomXEnd - 0.2; x += 0.68) {
    port.add(createStrut(new THREE.Vector3(x, boomY, -boomZOff), new THREE.Vector3(x, boomY, boomZOff), 0.025, craneDarkAmber));
  }

  for (const [sz, apexPt] of [
    [-1, apexN] as const,
    [1, apexS] as const,
  ]) {
    const z = sz * boomZOff;
    port.add(createStrut(apexPt, new THREE.Vector3(3.22, boomY + boomH, z), 0.015, steelDark));
    port.add(createStrut(apexPt, new THREE.Vector3(2.25, boomY + boomH, z), 0.014, steelDark));
    port.add(createStrut(apexPt, new THREE.Vector3(-0.68, boomY + boomH, z), 0.016, steelDark));
  }

  const machHouse = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.48, 0.88, 2, 0.03), houseWhiteMat);
  machHouse.position.set(-0.08, boomY + 0.52, 0);
  const machTrim = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.09, 0.92, 1, 0.015), craneAmber);
  machTrim.position.set(-0.08, boomY + 0.76, 0);
  port.add(machHouse, machTrim);

  const trolleyX = 2.48;
  const trolley = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.18, 0.92, 2, 0.02), steelDark);
  trolley.position.set(trolleyX, boomY - 0.08, 0);
  port.add(trolley);

  const opCab = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.28, 2, 0.02), craneAmber);
  opCab.position.set(trolleyX - 0.16, boomY - 0.34, 0.46);
  const opGlass = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.19, 0.04, 1, 0.01), cabGlassMat);
  opGlass.position.set(trolleyX - 0.16, boomY - 0.34, 0.6);
  port.add(opCab, opGlass);

  const loadY = deckY + 1.02;
  const spreaderY = loadY + 0.34;
  for (const dx of [-0.22, 0.22]) {
    for (const dz of [-0.24, 0.24]) {
      port.add(createStrut(new THREE.Vector3(trolleyX + dx, boomY - 0.14, dz), new THREE.Vector3(trolleyX + dx, spreaderY + 0.04, dz), 0.011, steelDark));
    }
  }
  const spreader = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.09, 1.66, 2, 0.015), hazardYellow);
  spreader.position.set(trolleyX, spreaderY, 0);
  port.add(spreader);

  const suspended = createShippingContainer('#EA580C', 'FAI 881042', 0.62, 0.56, 1.62);
  suspended.position.set(trolleyX, loadY, 0);
  port.add(suspended);

  const stackDefs: ReadonlyArray<{ x: number; y: number; z: number; col: string; code: string; rotY?: number }> = [
    { x: -1.18, y: deckY + 0.29, z: -0.92, col: '#1E40AF', code: 'FAI 204819' },
    { x: -1.18, y: deckY + 0.88, z: -0.92, col: '#EA580C', code: 'FAI 309114' },
    { x: -1.18, y: deckY + 1.47, z: -0.92, col: '#334155', code: 'FAI 512008' },
    { x: -1.18, y: deckY + 0.29, z: -0.18, col: '#0F766E', code: 'FAI 619422' },
    { x: -1.18, y: deckY + 0.88, z: -0.18, col: '#1E40AF', code: 'FAI 772301' },
    { x: -1.18, y: deckY + 0.29, z: 0.56, col: '#334155', code: 'FAI 441290' },
    { x: -1.18, y: deckY + 0.88, z: 0.56, col: '#EA580C', code: 'FAI 905173' },
    // Rotated cleanly between both crane rails with zero leg overlap
    { x: 0.95, y: deckY + 0.29, z: -0.04, col: '#1D4ED8', code: 'FAI 108652', rotY: Math.PI / 2 },
  ];

  for (const sc of stackDefs) {
    const mesh = createShippingContainer(sc.col, sc.code, sc.rotY ? 1.56 : 1.68, sc.rotY ? 0.56 : 0.58, sc.rotY ? 0.6 : 0.62);
    mesh.position.set(sc.x, sc.y, sc.z);
    if (sc.rotY) mesh.rotation.y = sc.rotY;
    port.add(mesh);
  }

  return port;
}

/**
 * Neutral inland freight depot pad (Y-up convention) for non-port destinations.
 */
export function createDepotPadGroup(): THREE.Group {
  const depot = new THREE.Group();
  depot.name = 'FleetAI_InlandDepot';

  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(3.2, 0.22, 2.2, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.86 }),
  );
  pad.position.set(0, 0.11, 0);
  depot.add(pad);

  const hall = new THREE.Mesh(
    new RoundedBoxGeometry(1.9, 0.95, 1.3, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
  );
  hall.position.set(-0.3, 0.68, 0.1);
  depot.add(hall);

  const roof = new THREE.Mesh(
    new RoundedBoxGeometry(2.02, 0.1, 1.42, 2, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x078675, roughness: 0.42 }),
  );
  roof.position.set(-0.3, 1.2, 0.1);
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
        if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
        if ('bumpMap' in mat && mat.bumpMap instanceof THREE.Texture) mat.bumpMap.dispose();
        if ('roughnessMap' in mat && mat.roughnessMap instanceof THREE.Texture) mat.roughnessMap.dispose();
        mat.dispose();
      }
    }
  });
}

let cachedPreviewUrl: string | null = null;
let previewAttempted = false;

/**
 * Renders the exact hero Fleet AI Semi-Truck once into an offscreen WebGL canvas
 * with `RoomEnvironment` reflections for reuse inside the Fleet Utilization card.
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
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 240;

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(400, 240, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);

    const scene = new THREE.Scene();
    scene.environment = envRT.texture;
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.9));

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    keyLight.position.set(7, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbbf7d0, 0.6);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    truck = createFleetTruckGroup();
    scene.add(truck);

    const camera = new THREE.PerspectiveCamera(28, 400 / 240, 0.1, 100);
    camera.position.set(6.4, 3.0, 5.2);
    camera.lookAt(0.15, 0.92, 0);

    renderer.render(scene, camera);
    cachedPreviewUrl = canvas.toDataURL('image/png');
    return cachedPreviewUrl;
  } catch {
    return null;
  } finally {
    if (truck) disposeObject3D(truck);
    envRT?.dispose();
    pmrem?.dispose();
    renderer?.dispose();
  }
}
