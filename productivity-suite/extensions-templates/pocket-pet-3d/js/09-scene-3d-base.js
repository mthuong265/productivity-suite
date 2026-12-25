// ============================================================
// Pocket Pet 3D — Mochi | Module: 09-scene-3d-base.js
// Three.js 3D Scene, Studio HDRI, Shared LCD Screen & Classic Shell
// ============================================================
// ============================================================
// 4. THREE.JS 3D SCENE — OFFICE HDRI + GLASS SCREEN + CLEAR CHARMS
// ============================================================
const scene = new THREE.Scene();
const initW = Math.max(320, window.innerWidth || (stageEl ? stageEl.clientWidth : 0) || 480);
const initH = Math.max(240, window.innerHeight || (stageEl ? stageEl.clientHeight : 0) || 360);
const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 100);
camera.position.set(0.22, 0.08, 9.2);

let renderer = null;
let _webglContextLost = false;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false });
} catch (_e1) {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
  } catch (e2) {
    throw new Error('Trình duyệt/GPU không hỗ trợ WebGL: ' + (e2 && e2.message ? e2.message : e2));
  }
}
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(initW, initH);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
try {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch (_) {}
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  _webglContextLost = true;
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  _webglContextLost = false;
}, false);
stageEl.appendChild(renderer.domElement);

// Office HDRI Environment Map (bright vibrant shell, paired with anti-glare LCD glass!)
try {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2d323b);
  const addHdrPanel = (w, h, r, g, b, pos, rot) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), side: THREE.DoubleSide })
    );
    m.position.set(...pos); m.rotation.set(...rot); envScene.add(m);
  };
  addHdrPanel(10, 7, 2.2, 2.45, 2.85, [-9.5, 4.2, 6.2], [0, Math.PI / 3.1, 0]);
  for (let i = -2; i <= 2; i++) addHdrPanel(10.2, 0.28, 0.30, 0.33, 0.37, [-9.2, 4.2 + i * 1.25, 6.1], [0, Math.PI / 3.1, 0]);
  addHdrPanel(5.8, 4.2, 1.35, 1.48, 1.68, [-5.6, 4.6, 9.8], [0.22, 0.44, 0]);
  for (let i = -2; i <= 2; i++) addHdrPanel(6.0, 0.24, 0.16, 0.18, 0.22, [-5.5, 4.6 + i * 0.80, 9.6], [0.22, 0.44, 0]);
  addHdrPanel(9, 2.2, 2.2, 2.12, 1.95, [-2.5, 9.5, 3.0], [Math.PI / 2, 0, 0]);
  addHdrPanel(9, 2.2, 2.0, 1.94, 1.82, [5.5, 9.5, -1.0], [Math.PI / 2, 0, 0]);
  addHdrPanel(6.5, 0.9, 1.25, 1.22, 1.15, [4.2, 5.8, 9.4], [0.42, -0.32, -0.18]);
  addHdrPanel(7, 5, 0.95, 1.05, 1.25, [10.0, 1.5, 4.5], [0, -Math.PI / 2.4, 0]);
  addHdrPanel(12, 4.5, 0.46, 0.49, 0.54, [0.0, 1.2, 12.2], [0, 0, 0]);
  addHdrPanel(12, 2.5, 0.36, 0.39, 0.42, [2.0, -4.2, 10.5], [0, 0, 0]);
  addHdrPanel(24, 24, 0.48, 0.40, 0.32, [0, -8.5, 0], [-Math.PI / 2, 0, 0]);
  scene.environment = pmrem.fromScene(envScene, 0.022).texture;
  pmrem.dispose();
} catch (envErr) {
  console.warn('[Mochi HDRI fallback]', envErr);
}

scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x8a7564, 0.55));
const winLight = new THREE.DirectionalLight(0xfffcf5, 1.08);
winLight.position.set(-5.2, 6.8, 7.8);
winLight.castShadow = true; winLight.shadow.mapSize.set(512, 512); winLight.shadow.bias = -0.0006;
scene.add(winLight);
const fillLight = new THREE.DirectionalLight(0xdcebff, 0.55);
fillLight.position.set(6.5, 3.2, 3.5);
scene.add(fillLight);

const deviceGroup = new THREE.Group();
scene.add(deviceGroup);

// CAD-Concentric Contour Generator: Faceplate -> Seam -> Outer Teal Shell (100% parallel borders!)
function sampleFaceplatePoints() {
  const cx = -0.15, hw = 2.71, hh = 1.51, r = 0.44;
  const pts = [];
  const addLine = (x0, y0, x1, y1, steps = 24, waistRight = false) => {
    for (let i = 0; i < steps; i++) {
      const u = i / steps;
      let x = x0 + (x1 - x0) * u;
      const y = y0 + (y1 - y0) * u;
      if (waistRight) x -= 0.035 * Math.sin(u * Math.PI);
      pts.push(new THREE.Vector2(x, y));
    }
  };
  const addArc = (acx, acy, a0, a1, steps = 24) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      pts.push(new THREE.Vector2(acx + Math.cos(a) * r, acy + Math.sin(a) * r));
    }
  };
  addLine(cx - hw + r, -hh, cx + hw - r, -hh, 24);
  addArc(cx + hw - r, -hh + r, -Math.PI / 2, 0, 24);
  addLine(cx + hw, -hh + r, cx + hw, hh - r, 24, true);
  addArc(cx + hw - r, hh - r, 0, Math.PI / 2, 24);
  addLine(cx + hw - r, hh, cx - hw + r, hh, 24);
  addArc(cx - hw + r, hh - r, Math.PI / 2, Math.PI, 24);
  addLine(cx - hw, hh - r, cx - hw, -hh + r, 24);
  addArc(cx - hw + r, -hh + r, Math.PI, 1.5 * Math.PI, 24);
  return pts;
}

function offsetContourPoints(pts, baseOffset, extraTopBottom = 0.03) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const tx = p2.x - p0.x, ty = p2.y - p0.y;
    const tl = Math.hypot(tx, ty) || 1;
    const nx = ty / tl, ny = -tx / tl;
    const d = baseOffset + extraTopBottom * ny * ny;
    out.push(new THREE.Vector2(p1.x + nx * d, p1.y + ny * d));
  }
  return out;
}

function pointsToShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, pts[i].y);
  s.closePath();
  return s;
}

const facePts = sampleFaceplatePoints();
const seamPts = offsetContourPoints(facePts, 0.024, 0.0);
const shellPts = offsetContourPoints(facePts, 0.19, 0.02);

const shellMat = new THREE.MeshPhysicalMaterial({
  color: 0x15b89a, roughness: 0.13, metalness: 0.02,
  clearcoat: 1.0, clearcoatRoughness: 0.045, reflectivity: 0.96, envMapIntensity: 1.38,
});

// Sleek Concentric Teal Shell (slim bezel so LCD fills maximum screen area!)
const shellGeo = new THREE.ExtrudeGeometry(pointsToShape(shellPts), {
  depth: 0.54, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.14, bevelSegments: 14, curveSegments: 32,
});
shellGeo.translate(0, 0, -0.28);
shellGeo.computeBoundingBox();
{
  const bb = shellGeo.boundingBox;
  const pos = shellGeo.attributes.position, uv = shellGeo.attributes.uv;
  const dx = Math.max(0.001, bb.max.x - bb.min.x), dy = Math.max(0.001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
  }
  uv.needsUpdate = true;
}
const classicHardwareGroup = new THREE.Group();
deviceGroup.add(classicHardwareGroup);
let currentShellKey = 'mint';

const shellMesh = new THREE.Mesh(shellGeo, shellMat);
shellMesh.castShadow = true; shellMesh.receiveShadow = true;
classicHardwareGroup.add(shellMesh);

// Flush Top-Right Keychain Ear Loop (stays within top shell silhouette to maximize vertical scale!)
const earCenter = new THREE.Vector2(2.60, 1.44);
const earShape = new THREE.Shape();
earShape.absarc(0, 0, 0.36, 0, Math.PI * 2, false);
const earHole = new THREE.Path();
earHole.absarc(0, 0, 0.15, 0, Math.PI * 2, true);
earShape.holes.push(earHole);
const earGeo = new THREE.ExtrudeGeometry(earShape, {
  depth: 0.34, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.10, bevelSegments: 12, curveSegments: 32,
});
earGeo.translate(earCenter.x, earCenter.y, -0.17);
const earMesh = new THREE.Mesh(earGeo, shellMat);
earMesh.castShadow = true; earMesh.receiveShadow = true;
classicHardwareGroup.add(earMesh);

// Brushed Metallic Eyelet Ring inside keychain ear hole (engineered hardware detail)
const metalAccentMat = new THREE.MeshStandardMaterial({
  color: 0xd9dee6, roughness: 0.24, metalness: 0.84, envMapIntensity: 1.25
});
const earEyelet = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 12, 28), metalAccentMat);
earEyelet.position.set(earCenter.x, earCenter.y, 0.0);
classicHardwareGroup.add(earEyelet);

// Subtle Top-Edge Tactile Hardware Rocker / Power Accent (handheld silhouette detail)
const topRocker = new THREE.Mesh(
  new THREE.ExtrudeGeometry(roundedRectShape(0.62, 0.075, 0.036), {
    depth: 0.14, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.018, bevelSegments: 4
  }),
  metalAccentMat
);
topRocker.position.set(-1.35, 1.855, -0.07);
classicHardwareGroup.add(topRocker);
const topSmallBtn = new THREE.Mesh(
  new THREE.ExtrudeGeometry(roundedRectShape(0.26, 0.072, 0.034), {
    depth: 0.14, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.016, bevelSegments: 4
  }),
  metalAccentMat
);
topSmallBtn.position.set(-0.74, 1.855, -0.07);
classicHardwareGroup.add(topSmallBtn);

// Molded Dark Parting Seam Groove between Teal Shell & Cream Faceplate (precision hardware detail!)
const seamMat = new THREE.MeshStandardMaterial({ color: 0x0b6b5a, roughness: 0.65, metalness: 0.05 });
const seamMesh = new THREE.Mesh(
  new THREE.ExtrudeGeometry(pointsToShape(seamPts), {
    depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 5,
  }).translate(0, 0, 0.565),
  seamMat
);
classicHardwareGroup.add(seamMesh);

// Concentric Cream Faceplate with Soft Sculpted Bevel
const faceMat = new THREE.MeshPhysicalMaterial({
  color: 0xf8f0dc, roughness: 0.26, clearcoat: 0.50, clearcoatRoughness: 0.16, envMapIntensity: 1.12,
});
const faceMesh = new THREE.Mesh(
  new THREE.ExtrudeGeometry(pointsToShape(facePts), {
    depth: 0.09, bevelEnabled: true, bevelThickness: 0.050, bevelSize: 0.032, bevelSegments: 10,
  }).translate(0, 0, 0.575),
  faceMat
);
faceMesh.receiveShadow = true;
classicHardwareGroup.add(faceMesh);

function roundedRectPath(w, h, r, clockwise = false) {
  const p = new THREE.Path(), x = -w / 2, y = -h / 2;
  if (!clockwise) {
    p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
    p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
    p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y);
  } else {
    p.moveTo(x + r, y); p.quadraticCurveTo(x, y, x, y + r); p.lineTo(x, y + h - r);
    p.quadraticCurveTo(x, y + h, x + r, y + h); p.lineTo(x + w - r, y + h);
    p.quadraticCurveTo(x + w, y + h, x + w, y + h - r); p.lineTo(x + w, y + r);
    p.quadraticCurveTo(x + w, y, x + w - r, y); p.lineTo(x + r, y);
  }
  return p;
}
function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// HUGE Wide LCD Screen on the LEFT side — perfectly concentric inside the cream faceplate!
const screenCenterX = -0.70, screenCenterY = 0.0, scrW = 3.92, scrH = 2.64, scrR = 0.28;

// Slim sculpted cream screen surround (subtle recessed cavity around chrome bezel)
const surroundOuter = roundedRectShape(scrW + 0.16, scrH + 0.16, scrR + 0.07);
surroundOuter.holes.push(roundedRectPath(scrW + 0.09, scrH + 0.09, scrR + 0.03, true));
const surroundMesh = new THREE.Mesh(
  new THREE.ExtrudeGeometry(surroundOuter, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 6, curveSegments: 28 }),
  new THREE.MeshPhysicalMaterial({ color: 0xefe5ce, roughness: 0.34, clearcoat: 0.35 })
);
surroundMesh.position.set(screenCenterX, screenCenterY, 0.708);
classicHardwareGroup.add(surroundMesh);

// Gleaming Polished Silver Chrome Inner Bezel
const rimOuter = roundedRectShape(scrW + 0.10, scrH + 0.10, scrR + 0.04);
rimOuter.holes.push(roundedRectPath(scrW - 0.02, scrH - 0.02, scrR - 0.02, true));
const rimMesh = new THREE.Mesh(
  new THREE.ExtrudeGeometry(rimOuter, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 8, curveSegments: 32 }),
  new THREE.MeshStandardMaterial({ color: 0xf2f6fa, metalness: 0.88, roughness: 0.11, envMapIntensity: 1.85 })
);
rimMesh.position.set(screenCenterX, screenCenterY, 0.715);
classicHardwareGroup.add(rimMesh);

const screenAssembly = new THREE.Group();
screenAssembly.position.set(screenCenterX, screenCenterY, 0.728);
deviceGroup.add(screenAssembly);

const backMesh = new THREE.Mesh(
  new THREE.ShapeGeometry(roundedRectShape(scrW, scrH, scrR), 28),
  new THREE.MeshBasicMaterial({ color: 0x090f16 })
);
backMesh.position.set(0, 0, 0);
screenAssembly.add(backMesh);

// Mipmapped + anisotropic filtering so Vietnamese text stays razor-sharp when scaled down!
const lcdTexture = new THREE.CanvasTexture(lcdCanvas);
lcdTexture.minFilter = THREE.LinearFilter;
lcdTexture.magFilter = THREE.LinearFilter;
lcdTexture.generateMipmaps = false;
lcdTexture.anisotropy = 1;
lcdTexture.colorSpace = THREE.SRGBColorSpace;

const lw = scrW - 0.06, lh = scrH - 0.06;
const lcdGeo = new THREE.ShapeGeometry(roundedRectShape(lw, lh, scrR - 0.03), 24);
const posAttr = lcdGeo.attributes.position;
const uvs = new Float32Array(posAttr.count * 2);
for (let i = 0; i < posAttr.count; i++) {
  uvs[i * 2]     = (posAttr.getX(i) + lw / 2) / lw;
  uvs[i * 2 + 1] = (posAttr.getY(i) + lh / 2) / lh;
}
lcdGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

const lcdMesh = new THREE.Mesh(lcdGeo, new THREE.MeshBasicMaterial({ map: lcdTexture, toneMapped: false }));
lcdMesh.position.set(0, 0, 0.012);
screenAssembly.add(lcdMesh);

// Flush Gently-Curved Watch-Crystal Glass Lens (hugs chrome bezel tightly, calm non-glaring office reflection)
const gw = lw + 0.03, gh = lh + 0.03;
const glassGeo = new THREE.PlaneGeometry(gw, gh, 22, 16);
const gPos = glassGeo.attributes.position;
for (let i = 0; i < gPos.count; i++) {
  const gx = gPos.getX(i) / (gw * 0.5), gy = gPos.getY(i) / (gh * 0.5);
  // Flat-ish center with smooth gentle curve hugging tightly down into the bezel rim
  const r2 = Math.min(1, gx * gx * 0.94 + gy * gy * 0.94);
  const pillow = Math.pow(1 - r2, 0.52);
  gPos.setZ(i, pillow * 0.034);
}
glassGeo.computeVertexNormals();
const maskCanvas = document.createElement('canvas');
maskCanvas.width = 256; maskCanvas.height = 178;
const mg = maskCanvas.getContext('2d');
mg.fillStyle = '#000'; mg.fillRect(0, 0, 256, 178);
mg.fillStyle = '#fff'; mg.beginPath(); mg.roundRect(1, 1, 254, 176, 20); mg.fill();
const glassMaskTex = new THREE.CanvasTexture(maskCanvas);

const glassMesh = new THREE.Mesh(
  glassGeo,
  new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    alphaMap: glassMaskTex,
    roughness: 0.10,
    metalness: 0.04,
    ior: 1.50,
    reflectivity: 0.62,
    clearcoat: 0.58,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.42,
    depthWrite: false,
  })
);
glassMesh.position.set(0, 0, 0.016);
glassMesh.renderOrder = 3;
screenAssembly.add(glassMesh);

// Ultra-subtle perimeter glass edge catchlight
const glintCanvas = document.createElement('canvas');
glintCanvas.width = 256; glintCanvas.height = 178;
const gg = glintCanvas.getContext('2d');
const grad = gg.createLinearGradient(0, 0, 210, 145);
grad.addColorStop(0.0, 'rgba(255,255,255,0.065)');
grad.addColorStop(0.28, 'rgba(255,255,255,0.02)');
grad.addColorStop(0.55, 'rgba(255,255,255,0.0)');
grad.addColorStop(1.0, 'rgba(210,235,255,0.04)');
gg.fillStyle = grad;
gg.beginPath(); gg.roundRect(2, 2, 252, 174, 20); gg.fill();
gg.strokeStyle = 'rgba(255,255,255,0.13)';
gg.lineWidth = 2.0;
gg.beginPath(); gg.roundRect(3, 3, 250, 172, 19); gg.stroke();
const glassGlintMesh = new THREE.Mesh(
  glassGeo,
  new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(glintCanvas),
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
glassGlintMesh.position.set(0, 0, 0.019);
glassGlintMesh.renderOrder = 4;
screenAssembly.add(glassGlintMesh);

// Option A Streamlined Classic Hardware: 4 Big Tactile Buttons (2x2) + 1 Dedicated Home Pill + Status LED + Dot Speaker Grille
const buttonDefs = [
  { id: 1,  col: 0, row: 0, hex: 0xeb6f54, icon: 'onigiri', isPill: false },
  { id: 6,  col: 1, row: 0, hex: 0xf2be42, icon: 'timer',   isPill: false },
  { id: 7,  col: 0, row: 1, hex: 0x38c9b0, icon: 'chat',    isPill: false },
  { id: 11, col: 1, row: 1, hex: 0x9e82f3, icon: 'apps',    isPill: false },
  { id: 4,  col: 0, row: 2, hex: 0x2c3442, icon: 'home',    isPill: true  },
];

function makeIconTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#241812'; g.fillStyle = '#241812';
  g.lineWidth = 7.5; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'berry') {
    g.beginPath(); g.moveTo(64, 96); g.bezierCurveTo(32, 82, 30, 46, 64, 42); g.bezierCurveTo(98, 46, 96, 82, 64, 96); g.stroke();
    g.beginPath(); g.moveTo(50, 42); g.lineTo(64, 30); g.lineTo(78, 42); g.stroke();
    [[54,60],[74,60],[64,74],[56,78],[72,78]].forEach(([x,y]) => { g.beginPath(); g.arc(x,y,2.8,0,Math.PI*2); g.fill(); });
  } else if (kind === 'lollipop') {
    g.beginPath(); g.arc(64, 52, 22, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(64, 52, 10, 0, Math.PI * 1.4); g.stroke();
    g.beginPath(); g.moveTo(64, 74); g.lineTo(64, 102); g.stroke();
  } else if (kind === 'drop') {
    g.beginPath(); g.moveTo(64, 28); g.bezierCurveTo(92, 62, 92, 96, 64, 96); g.bezierCurveTo(36, 96, 36, 62, 64, 28); g.stroke();
    g.beginPath(); g.moveTo(86, 38); g.lineTo(96, 38); g.moveTo(91, 33); g.lineTo(91, 43); g.stroke();
  } else if (kind === 'moon') {
    g.beginPath(); g.arc(66, 64, 28, 0.65, Math.PI * 1.82, false); g.quadraticCurveTo(56, 66, 78, 84); g.stroke();
  } else if (kind === 'ball') {
    g.beginPath(); g.arc(64, 64, 28, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(46, 64, 24, -0.95, 0.95); g.stroke();
    g.beginPath(); g.arc(82, 64, 24, Math.PI - 0.95, Math.PI + 0.95); g.stroke();
  } else if (kind === 'bubbles') {
    g.beginPath(); g.arc(54, 68, 20, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(84, 46, 11, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(86, 78, 6, 0, Math.PI * 2); g.stroke();
  } else if (kind === 'chat') {
    g.beginPath();
    g.moveTo(36, 46); g.quadraticCurveTo(36, 36, 48, 36); g.lineTo(80, 36);
    g.quadraticCurveTo(92, 36, 92, 46); g.lineTo(92, 74);
    g.quadraticCurveTo(92, 84, 80, 84); g.lineTo(58, 84);
    g.lineTo(42, 96); g.lineTo(46, 84);
    g.quadraticCurveTo(36, 84, 36, 74); g.closePath(); g.stroke();
    [51, 64, 77].forEach((dx) => { g.beginPath(); g.arc(dx, 60, 3.6, 0, Math.PI * 2); g.fill(); });
  } else if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 30 : 13, a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 64 + Math.cos(a) * r, y = 66 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  } else if (kind === 'petface') {
    g.beginPath(); g.arc(64, 68, 24, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(46, 48); g.lineTo(42, 34); g.lineTo(56, 44); g.stroke();
    g.beginPath(); g.moveTo(82, 48); g.lineTo(86, 34); g.lineTo(72, 44); g.stroke();
    g.beginPath(); g.arc(55, 65, 3.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(73, 65, 3.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(64, 73, 6, 0.2, Math.PI - 0.2); g.stroke();
  } else if (kind === 'frame') {
    g.strokeRect(36, 40, 56, 48);
    g.beginPath(); g.moveTo(38, 78); g.lineTo(56, 58); g.lineTo(70, 72); g.lineTo(80, 62); g.lineTo(90, 78); g.stroke();
    g.beginPath(); g.arc(76, 52, 4.5, 0, Math.PI * 2); g.fill();
  } else if (kind === 'heart') {
    g.beginPath(); g.moveTo(64, 92);
    g.bezierCurveTo(32, 72, 34, 42, 52, 42); g.bezierCurveTo(60, 42, 64, 50, 64, 52);
    g.bezierCurveTo(64, 50, 68, 42, 76, 42); g.bezierCurveTo(94, 42, 96, 72, 64, 92); g.stroke();
  } else if (kind === 'camera') {
    g.strokeRect(34, 46, 60, 42);
    g.beginPath(); g.moveTo(48, 46); g.lineTo(54, 36); g.lineTo(74, 36); g.lineTo(80, 46); g.stroke();
    g.beginPath(); g.arc(64, 67, 11, 0, Math.PI * 2); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'onigiri') {
    // Crisp Onigiri rice ball icon (Chăm sóc)
    g.beginPath();
    g.moveTo(64, 24);
    g.quadraticCurveTo(96, 26, 102, 82);
    g.quadraticCurveTo(104, 102, 82, 102);
    g.lineTo(46, 102);
    g.quadraticCurveTo(24, 102, 26, 82);
    g.quadraticCurveTo(32, 26, 64, 24);
    g.closePath();
    g.stroke();
    // Nori wrap band at bottom center
    g.fillRect(46, 72, 36, 28);
    // Cute tiny sesame dot
    g.beginPath(); g.arc(64, 52, 4.5, 0, Math.PI * 2); g.fill();
  } else if (kind === 'timer') {
    // Crisp Focus Stopwatch / Pomodoro Timer icon
    g.beginPath(); g.arc(64, 70, 32, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(52, 28); g.lineTo(76, 28); g.stroke();
    g.beginPath(); g.moveTo(64, 28); g.lineTo(64, 38); g.stroke();
    g.beginPath(); g.moveTo(64, 70); g.lineTo(64, 50); g.lineTo(80, 62); g.stroke();
  } else if (kind === 'apps') {
    // Crisp 2x2 Rounded App Launcher Grid icon (Menu)
    const rRect = (x, y, w, h, r) => {
      g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke();
    };
    rRect(26, 26, 32, 32, 8);
    rRect(70, 26, 32, 32, 8);
    rRect(26, 70, 32, 32, 8);
    rRect(70, 70, 32, 32, 8);
  } else if (kind === 'home') {
    // Crisp White Home House icon on Charcoal Home Pill
    g.strokeStyle = '#f8fafc'; g.fillStyle = '#f8fafc'; g.lineWidth = 8;
    g.beginPath();
    g.moveTo(24, 62); g.lineTo(64, 26); g.lineTo(104, 62);
    g.stroke();
    g.beginPath();
    g.moveTo(36, 56); g.lineTo(36, 100); g.lineTo(92, 100); g.lineTo(92, 56);
    g.stroke();
    g.fillRect(56, 74, 16, 26);
  }
  return tex;
}
// Compatibility alias so future/legacy model builders calling makeButtonIconTexture never crash boot
function makeButtonIconTexture(kind) { return makeIconTexture(kind); }

// Clean seamless cream faceplate — controls sit directly on faceplate with zero outer box!

// Precision-molded recessed button sockets inside Control Deck
const socketMat = new THREE.MeshStandardMaterial({ color: 0xc5b89c, roughness: 0.66 });
const socketGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.525, 0.505, 0.195), {
  depth: 0.014, bevelEnabled: false, curveSegments: 20,
});
const pillSocketGeo = new THREE.ExtrudeGeometry(roundedRectShape(1.06, 0.36, 0.175), {
  depth: 0.014, bevelEnabled: false, curveSegments: 20,
});

const buttonMeshes = [], btnGroups = [];
const btnBaseGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.425, 0.405, 0.155), {
  depth: 0.054, bevelEnabled: true, bevelThickness: 0.056, bevelSize: 0.042, bevelSegments: 8, curveSegments: 18
});
const pillBtnGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.95, 0.255, 0.125), {
  depth: 0.050, bevelEnabled: true, bevelThickness: 0.048, bevelSize: 0.036, bevelSegments: 8, curveSegments: 18
});
const iconPlaneGeo = new THREE.PlaneGeometry(0.285, 0.285);
const pillIconGeo = new THREE.PlaneGeometry(0.215, 0.215);

// 1. Brushed Chrome Status LED + Pad-Printed "MOCHI" Hardware Wordmark (top of Control Deck at y=1.10)
const ledBezel = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.013, 10, 22), metalAccentMat);
ledBezel.position.set(1.54, 1.10, 0.716);
classicHardwareGroup.add(ledBezel);

const statusLedMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.20, metalness: 0.08
});
const statusLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.040, 16, 12), statusLedMat);
statusLedMesh.scale.set(1, 1, 0.55);
statusLedMesh.position.set(1.54, 1.10, 0.719);
classicHardwareGroup.add(statusLedMesh);

// Pad-printed minimal hardware wordmark ("MOCHI")
const brandCanvas = document.createElement('canvas');
brandCanvas.width = 256; brandCanvas.height = 64;
const bgCtx = brandCanvas.getContext('2d');
bgCtx.clearRect(0, 0, 256, 64);
bgCtx.fillStyle = '#7c705e';
bgCtx.font = '800 34px "Inter", "Segoe UI", system-ui, sans-serif';
bgCtx.textAlign = 'right';
bgCtx.textBaseline = 'middle';
bgCtx.fillText('MOCHI', 246, 34);
const brandTex = new THREE.CanvasTexture(brandCanvas);
brandTex.colorSpace = THREE.SRGBColorSpace;
const brandMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.66, 0.165),
  new THREE.MeshBasicMaterial({ map: brandTex, transparent: true, depthWrite: false })
);
brandMesh.position.set(2.03, 1.10, 0.717);
classicHardwareGroup.add(brandMesh);

// 2. Build the 4 Big Soft-Touch Tactile Buttons (2x2) + 1 Dedicated Home Pill
const btnStyleRefs = [];
buttonDefs.forEach((def) => {
  const bx = def.isPill ? 1.91 : (def.col === 0 ? 1.63 : 2.19);
  const by = def.isPill ? -0.51 : (0.60 - def.row * 0.56);
  const baseZ = 0.722;

  const sock = new THREE.Mesh(def.isPill ? pillSocketGeo : socketGeo, socketMat);
  sock.position.set(bx, by, 0.710);
  classicHardwareGroup.add(sock);

  const bGroup = new THREE.Group();
  bGroup.position.set(bx, by, baseZ);
  const bMat = new THREE.MeshPhysicalMaterial({
    color: def.hex, emissive: 0x000000, emissiveIntensity: 0.0,
    roughness: 0.56, metalness: 0.0,
    clearcoat: 0.22, clearcoatRoughness: 0.34,
    sheen: 0.42, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 0.56
  });
  btnStyleRefs.push({ bMat, origHex: def.hex, row: def.row, col: def.col });
  const bMesh = new THREE.Mesh(def.isPill ? pillBtnGeo : btnBaseGeo, bMat);
  bMesh.castShadow = true;
  bMesh.userData = { btnDef: def, btnGroup: bGroup, baseZ, shellMode: 'classic' };
  bGroup.add(bMesh);
  const iMesh = new THREE.Mesh(
    def.isPill ? pillIconGeo : iconPlaneGeo,
    new THREE.MeshBasicMaterial({ map: makeIconTexture(def.icon), transparent: true, depthWrite: false })
  );
  iMesh.position.z = def.isPill ? 0.104 : 0.116;
  iMesh.userData = bMesh.userData;
  bGroup.add(iMesh);
  bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1, def, mat: bMat };
  classicHardwareGroup.add(bGroup);
  buttonMeshes.push(bMesh, iMesh);
  btnGroups.push(bGroup);
});

// 3. Precision-Milled Diagonal Handheld Speaker Slots (iconic Game Boy / Playdate acoustic vents)
const slotMat = new THREE.MeshStandardMaterial({ color: 0x463f35, roughness: 0.90, metalness: 0.08 });
const slotRimMat = new THREE.MeshStandardMaterial({ color: 0xc9bc9f, roughness: 0.65 });
const slotGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.056, 0.34, 0.028), { depth: 0.008, bevelEnabled: false, curveSegments: 10 });
const slotRimGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.074, 0.36, 0.036), { depth: 0.005, bevelEnabled: false, curveSegments: 10 });
for (let si = 0; si < 5; si++) {
  const sx = 1.63 + si * 0.14;
  const sy = -0.99;
  const sRim = new THREE.Mesh(slotRimGeo, slotRimMat);
  sRim.position.set(sx, sy, 0.711);
  sRim.rotation.z = -0.44;
  classicHardwareGroup.add(sRim);
  const slot = new THREE.Mesh(slotGeo, slotMat);
  slot.position.set(sx, sy, 0.713);
  slot.rotation.z = -0.44;
  classicHardwareGroup.add(slot);
}


window.MochiModules && window.MochiModules.markLoaded('09-scene-3d-base.js');
