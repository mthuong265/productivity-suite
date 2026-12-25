// ============================================================
// Pocket Pet 3D — Mochi | Module: 12-shells-bear-registry.js
// 3D Shell Model: Gấu Y2K (y2k_bear), Modular Shell Registry & Booth 3D Camera
// ============================================================
// ============================================================
// Y2K BRUSHED CHAMPAGNE-SILVER BEAR ("Gấu Y2K") — 6th Shell Model
// Precision industrial-design rebuild: plump capsule pebble, true recessed
// dome-arched bezel dish, seamless molded bear ears, double smile groove,
// chamfered-dish jewel buttons, brushed gunmetal Home pill & full click support
// ============================================================
const y2kBearGroup = new THREE.Group();
y2kBearGroup.visible = false;
deviceGroup.add(y2kBearGroup);

const BEAR_SCR_X = 0.0, BEAR_SCR_Y = 0.74, BEAR_SCR_Z = 0.598, BEAR_SCR_SCALE = 0.705;
const BEAR_EAR_POS = { x: 1.88, y: 2.02, z: 0.0 };

const _built_y2k_bear = safeBuildShell('y2k_bear', () => {
  // Fine directional satin-brushed champagne-titanium grain (bumpMap for body shell)
  function makeBrushedChampagneTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#d8d8d8';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i++) {
      const v = 204 + Math.floor(Math.sin(i * 0.55) * 10 + (Math.random() - 0.5) * 24);
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(0, i, 256, 1);
    }
    for (let k = 0; k < 340; k++) {
      const px = Math.random() * 256, py = Math.random() * 256;
      const len = 24 + Math.random() * 72;
      const a = 0.05 + Math.random() * 0.09;
      x.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(110,104,98,${a})`;
      x.fillRect(px, py, len, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.4, 2.4);
    return tex;
  }
  const brushedTex = makeBrushedChampagneTex();

  // Luminous warm brushed champagne-titanium metallic body (matches reference)
  const bearBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6ddd0,
    metalness: 0.68,
    roughness: 0.22,
    clearcoat: 0.62,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.62,
    bumpMap: brushedTex,
    bumpScale: 0.0032
  });
  bearBodyMatRef = bearBodyMat;

  const bearChromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4efe8,
    metalness: 0.90,
    roughness: 0.10,
    clearcoat: 0.78,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.90
  });
  bearCrystalMatRef = bearChromeMat;

  const bearSocketMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2b7aa,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.50
  });
  bearSocketMatRef = bearSocketMat;

  // Darker recessed satin titanium inner ear pads (matches reference contrast)
  const bearInnerEarMat = new THREE.MeshPhysicalMaterial({
    color: 0x7b756e,
    metalness: 0.52,
    roughness: 0.36,
    clearcoat: 0.28,
    envMapIntensity: 1.30
  });
  bearInnerEarMatRef = bearInnerEarMat;

  const bearSeamMat = new THREE.MeshStandardMaterial({
    color: 0x453e38,
    metalness: 0.45,
    roughness: 0.44
  });

  const bearDarkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x1d1a18,
    metalness: 0.34,
    roughness: 0.38
  });

  const bearInnerRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x101318,
    metalness: 0.20,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });

  const bearBlackBackMat = new THREE.MeshBasicMaterial({
    color: 0x090f16
  });

  // Helper: Sleek ergonomic vertical capsule-pebble contour (ratio ~1.50:1, straighter flanks + fuller top arch + smooth U-chin)
  function sampleY2KPebble(rx, cyTop, ryTop, cyBot, ryBot, nCap = 48, nSide = 22) {
    const pts = [];
    const bow = rx * 0.014;
    // Right side going up from cyBot to cyTop (subtle organic taper toward chin)
    for (let i = 0; i < nSide; i++) {
      const t = i / nSide;
      const y = cyBot + t * (cyTop - cyBot);
      const taper = 0.985 + 0.015 * t;
      const x = rx * taper + bow * Math.sin(t * Math.PI);
      pts.push(new THREE.Vector2(x, y));
    }
    // Top dome arc: angle 0 -> PI
    for (let i = 0; i < nCap; i++) {
      const a = (i / nCap) * Math.PI;
      pts.push(new THREE.Vector2(Math.cos(a) * rx, cyTop + Math.sin(a) * ryTop));
    }
    // Left side going down from cyTop to cyBot
    for (let i = 0; i < nSide; i++) {
      const t = i / nSide;
      const y = cyTop - t * (cyTop - cyBot);
      const taper = 1.0 - 0.015 * t;
      const x = -(rx * taper + bow * Math.sin(t * Math.PI));
      pts.push(new THREE.Vector2(x, y));
    }
    // Bottom U-chin arc: angle PI -> 2*PI
    const rxBot = rx * 0.985;
    for (let i = 0; i < nCap; i++) {
      const a = Math.PI + (i / nCap) * Math.PI;
      pts.push(new THREE.Vector2(Math.cos(a) * rxBot, cyBot + Math.sin(a) * ryBot));
    }
    return pts;
  }

  // Helper: Dome-arched screen window (concentric inset of upper pebble dome + G1-filleted bottom edge)
  function sampleDomeWindowPoints(hw, cyTop, ryTop, botY, botR, nCap = 48, nCorner = 14) {
    const pts = [];
    pts.push(new THREE.Vector2(-hw + botR, botY));
    pts.push(new THREE.Vector2(hw - botR, botY));
    for (let i = 1; i <= nCorner; i++) {
      const a = -Math.PI / 2 + (i / nCorner) * (Math.PI / 2);
      pts.push(new THREE.Vector2(hw - botR + Math.cos(a) * botR, botY + botR + Math.sin(a) * botR));
    }
    for (let i = 0; i <= nCap; i++) {
      const a = (i / nCap) * Math.PI;
      pts.push(new THREE.Vector2(Math.cos(a) * hw, cyTop + Math.sin(a) * ryTop));
    }
    for (let i = 0; i < nCorner; i++) {
      const a = Math.PI + (i / nCorner) * (Math.PI / 2);
      pts.push(new THREE.Vector2(-hw + botR + Math.cos(a) * botR, botY + botR + Math.sin(a) * botR));
    }
    return pts;
  }

  // 1A. Main Rear+Mid Sleek Capsule Chassis (outer silhouette: 3.76 W x 5.64 H, ratio 1.50:1, z in [-0.62, +0.52])
  const rearShape = new THREE.Shape(sampleY2KPebble(1.64, 1.18, 1.42, -1.18, 1.38));
  const rearGeo = new THREE.ExtrudeGeometry(rearShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.34,
    bevelSize: 0.24,
    bevelSegments: 20,
    curveSegments: 32
  });
  rearGeo.translate(0, 0, -0.28);
  const rearMesh = new THREE.Mesh(rearGeo, bearBodyMat);
  rearMesh.castShadow = true;
  rearMesh.receiveShadow = true;
  y2kBearGroup.add(rearMesh);

  // 1B. Sculpted Front Metallic Faceplate WITH TRUE RECESSED SCREEN CAVITY (z in [+0.43, +0.68])
  const frontFaceShape = new THREE.Shape(sampleY2KPebble(1.735, 1.18, 1.515, -1.18, 1.475));
  const screenHolePts = sampleDomeWindowPoints(1.655, 1.18, 1.375, -0.435, 0.415).reverse();
  frontFaceShape.holes.push(new THREE.Path(screenHolePts));
  const frontFaceGeo = new THREE.ExtrudeGeometry(frontFaceShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.105,
    bevelSize: 0.095,
    bevelSegments: 16,
    curveSegments: 32
  });
  frontFaceGeo.translate(0, 0, 0.535);
  const frontFaceMesh = new THREE.Mesh(frontFaceGeo, bearBodyMat);
  frontFaceMesh.castShadow = true;
  frontFaceMesh.receiveShadow = true;
  y2kBearGroup.add(frontFaceMesh);

  // 2. Clean Hairline Clamshell Perimeter Parting Seam (z = -0.04)
  const seamPts = sampleY2KPebble(1.882, 1.18, 1.662, -1.18, 1.622, 48, 16).map(v => new THREE.Vector3(v.x, v.y, -0.04));
  const seamCurve = new THREE.CatmullRomCurve3(seamPts, true);
  const seamMesh = new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 150, 0.011, 8, true), bearSeamMat);
  y2kBearGroup.add(seamMesh);

  // 3. Two Compact Molded Metallic Bear Ears perched neatly on the upper crown (matching reference)
  function makeBearEarShape(w, h) {
    const sh = new THREE.Shape();
    sh.moveTo(-w, -h * 0.42);
    sh.lineTo(w, -h * 0.42);
    sh.bezierCurveTo(w * 1.02, h * 0.36, w * 0.62, h, 0, h);
    sh.bezierCurveTo(-w * 0.62, h, -w * 1.02, h * 0.36, -w, -h * 0.42);
    return sh;
  }
  const earOuterGeo = new THREE.ExtrudeGeometry(makeBearEarShape(0.26, 0.34), {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.14,
    bevelSegments: 14,
    curveSegments: 28
  });
  earOuterGeo.translate(0, 0, -0.14);

  const earInnerGeo = new THREE.ExtrudeGeometry(makeBearEarShape(0.155, 0.215), {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.034,
    bevelSegments: 8,
    curveSegments: 20
  });

  [-1, 1].forEach(side => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 1.15, 2.52, 0.0);
    earGroup.rotation.z = -side * 0.42;

    const outerEar = new THREE.Mesh(earOuterGeo, bearChromeMat);
    outerEar.castShadow = true;
    outerEar.receiveShadow = true;
    earGroup.add(outerEar);

    const innerEar = new THREE.Mesh(earInnerGeo, bearInnerEarMat);
    innerEar.position.set(0, 0.02, 0.268);
    earGroup.add(innerEar);

    y2kBearGroup.add(earGroup);
  });

  // 4. Top-Left Metallic Knurled Rotary Dial Wheel (peeking cleanly out of top crown)
  const dialGroup = new THREE.Group();
  dialGroup.position.set(-0.48, 2.74, 0.0);
  dialGroup.rotation.z = 0.18;
  const dialCore = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.26, 32), bearChromeMat);
  dialCore.rotation.x = Math.PI / 2;
  dialGroup.add(dialCore);
  const dialCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.29, 24), bearSeamMat);
  dialCollar.rotation.x = Math.PI / 2;
  dialCollar.position.y = -0.05;
  dialGroup.add(dialCollar);
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.24), bearChromeMat);
    ridge.position.set(Math.cos(a) * 0.255, Math.sin(a) * 0.255, 0);
    ridge.rotation.z = a;
    dialGroup.add(ridge);
  }
  y2kBearGroup.add(dialGroup);

  // 5. Upper-Right Metallic Keychain Eyelet Lug (aligned with BEAR_EAR_POS)
  const lugGroup = new THREE.Group();
  lugGroup.position.set(1.76, 2.02, 0.0);
  lugGroup.rotation.z = -0.38;
  const lugBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.18, 16), bearChromeMat);
  lugBoss.rotation.z = Math.PI / 2;
  lugGroup.add(lugBoss);
  const lugRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.040, 12, 24), bearChromeMat);
  lugRing.position.set(0.10, 0, 0);
  lugGroup.add(lugRing);
  y2kBearGroup.add(lugGroup);

  // 6. Recessed Pitch-Black Dome Screen Backplane, Chrome Rim Accent, Piano-Black Gasket & Curved Glass Lens
  // Clear opening of frontFaceMesh at z=+0.585 is hw=1.56, cyTop=1.18, ryTop=1.28, botY=-0.34, botR=0.32
  const backplaneShape = new THREE.Shape(sampleDomeWindowPoints(1.59, 1.18, 1.31, -0.365, 0.34));
  const backplaneMesh = new THREE.Mesh(new THREE.ShapeGeometry(backplaneShape, 48), bearBlackBackMat);
  backplaneMesh.position.z = 0.585;
  y2kBearGroup.add(backplaneMesh);

  // Gleaming silver-chrome screen rim highlight lip around the recessed window
  const chromeRimPts = sampleDomeWindowPoints(1.582, 1.18, 1.302, -0.358, 0.335, 56, 14)
    .map(v => new THREE.Vector3(v.x, v.y, 0.632));
  const chromeRimMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chromeRimPts, true), 160, 0.022, 10, true),
    bearChromeMat
  );
  y2kBearGroup.add(chromeRimMesh);

  // Sleek glossy piano-black inner gasket lip hugging the metallic recess
  const gasketOuter = new THREE.Shape(sampleDomeWindowPoints(1.585, 1.18, 1.305, -0.360, 0.335));
  gasketOuter.holes.push(new THREE.Path(sampleDomeWindowPoints(1.535, 1.18, 1.255, -0.315, 0.295).reverse()));
  const gasketGeo = new THREE.ExtrudeGeometry(gasketOuter, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 5,
    curveSegments: 36
  });
  const gasketMesh = new THREE.Mesh(gasketGeo, bearInnerRimMat);
  gasketMesh.position.z = 0.588;
  y2kBearGroup.add(gasketMesh);

  // Unified gently-domed physical glass lens covering BOTH LCD and full upper black dome
  const bearGlassShape = new THREE.Shape(sampleDomeWindowPoints(1.56, 1.18, 1.28, -0.34, 0.32));
  const bearGlassGeo = new THREE.ShapeGeometry(bearGlassShape, 48);
  const bgPos = bearGlassGeo.attributes.position;
  for (let i = 0; i < bgPos.count; i++) {
    const gx = bgPos.getX(i) / 1.56;
    const gy = (bgPos.getY(i) - 1.00) / 1.44;
    const r2 = Math.min(1.0, gx * gx * 0.85 + gy * gy * 0.85);
    bgPos.setZ(i, Math.pow(1.0 - r2, 0.6) * 0.042);
  }
  bearGlassGeo.computeVertexNormals();
  const bearGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.13,
    roughness: 0.03,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 0.96,
    envMapIntensity: 1.75,
    depthWrite: false
  });
  const bearGlassLens = new THREE.Mesh(bearGlassGeo, bearGlassMat);
  bearGlassLens.position.z = 0.624;
  bearGlassLens.renderOrder = 3;
  y2kBearGroup.add(bearGlassLens);

  // Soft curved glass specular glint along top-left arch
  const glintC = document.createElement('canvas');
  glintC.width = 256; glintC.height = 256;
  const gx2 = glintC.getContext('2d');
  const gg = gx2.createLinearGradient(10, 0, 210, 200);
  gg.addColorStop(0.0, 'rgba(255,255,255,0.26)');
  gg.addColorStop(0.22, 'rgba(255,255,255,0.09)');
  gg.addColorStop(0.42, 'rgba(255,255,255,0.0)');
  gg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  gx2.fillStyle = gg;
  gx2.fillRect(0, 0, 256, 256);
  const bearGlintTex = new THREE.CanvasTexture(glintC);
  const bearGlintMesh = new THREE.Mesh(
    bearGlassGeo.clone(),
    new THREE.MeshBasicMaterial({ map: bearGlintTex, transparent: true, opacity: 0.62, depthWrite: false })
  );
  bearGlintMesh.position.z = 0.626;
  bearGlintMesh.renderOrder = 4;
  y2kBearGroup.add(bearGlintMesh);

  // 7. Crisp MOCHI Wordmark + Silver-Ringed LED Pinhole + Signature Double Curved "Smile" Groove + Hourglass Deck Seams
  const mochiC = document.createElement('canvas');
  mochiC.width = 256; mochiC.height = 64;
  const mx = mochiC.getContext('2d');
  mx.clearRect(0, 0, 256, 64);
  mx.fillStyle = 'rgba(84, 77, 70, 0.86)';
  mx.font = '600 26px "Inter", "Segoe UI", sans-serif';
  mx.textAlign = 'center';
  mx.textBaseline = 'middle';
  mx.fillText('MOCHI', 128, 32);
  const mochiTex = new THREE.CanvasTexture(mochiC);
  const mochiBrand = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.18),
    new THREE.MeshBasicMaterial({ map: mochiTex, transparent: true, depthWrite: false })
  );
  mochiBrand.position.set(0, -0.56, 0.684);
  y2kBearGroup.add(mochiBrand);

  // Tiny recessed circular LED pinhole right beneath MOCHI
  const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 20), bearChromeMat);
  ledRing.position.set(0, -0.70, 0.682);
  y2kBearGroup.add(ledRing);
  const ledDot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.010, 14), bearDarkRecessMat);
  ledDot.rotation.x = Math.PI / 2;
  ledDot.position.set(0, -0.70, 0.680);
  y2kBearGroup.add(ledDot);

  // Refined Double Parallel Curved "Smile" Contour Groove (sweeping across sleeker 1.80 half-width)
  function makeSmileArc(yOffset, radius, mat, zBias = 0) {
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * 2 - 1;
      const x = t * 1.80;
      const y = yOffset + 0.34 * (t * t);
      const edgeFrac = Math.max(0, (Math.abs(x) - 1.64) / 0.22);
      const z = 0.680 + zBias - 0.19 * (edgeFrac * edgeFrac);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, radius, 8, false), mat);
  }
  y2kBearGroup.add(makeSmileArc(-0.835, 0.0085, bearSeamMat, 0.0));
  y2kBearGroup.add(makeSmileArc(-0.865, 0.007, bearChromeMat, 0.003));
  y2kBearGroup.add(makeSmileArc(-0.895, 0.0085, bearSeamMat, 0.0));

  // Signature Continuous Sculpted Hourglass/Horseshoe Machined Contour Seams wrapping all 4 round buttons down to chin
  function addSculptedDeckSeam(side) {
    // Helper to compute front-face Z drop near the bottom/side bevel edge
    function faceZ(x, y) {
      const yNorm = Math.max(0, (-y - 2.34) / 0.42);
      const xNorm = Math.max(0, (Math.abs(x) - 1.62) / 0.24);
      return 0.680 - 0.16 * (yNorm * yNorm) - 0.14 * (xNorm * xNorm);
    }
    const rawPts = [
      // Starts below upper-outer smile arc, sweeps around top-inner arc of upper button (center ±1.06, -1.19)
      [side * 1.12, -0.77],
      [side * 0.84, -0.84],
      [side * 0.66, -1.03],
      [side * 0.63, -1.24],
      [side * 0.72, -1.43],
      // Clean machined jog inward between upper & lower buttons (flanking the Home pill)
      [side * 0.80, -1.53],
      [side * 0.78, -1.62],
      // Sweeps around top-inner-bottom arc of lower button (center ±0.78, -2.01)
      [side * 0.62, -1.67],
      [side * 0.44, -1.80],
      [side * 0.36, -2.00],
      [side * 0.42, -2.22],
      // Sweeps smoothly down beside the 5 diagonal speaker slots to the bottom chin edge
      [side * 0.49, -2.44],
      [side * 0.56, -2.62]
    ];
    const groovePts = rawPts.map(([px, py]) => new THREE.Vector3(px, py, faceZ(px, py)));
    const hiPts = rawPts.map(([px, py]) => new THREE.Vector3(px - side * 0.014, py - 0.008, faceZ(px, py) + 0.003));
    y2kBearGroup.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(groovePts), 64, 0.0085, 6, false),
      bearSeamMat
    ));
    y2kBearGroup.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hiPts), 64, 0.0055, 6, false),
      bearChromeMat
    ));
  }
  addSculptedDeckSeam(-1);
  addSculptedDeckSeam(1);

  // 8. 4 Anodized Radial-Brushed Metal Buttons with CNC-Engraved Metallic Icons + Linear-Brushed Gunmetal Home Pill
  function drawBearEngravedPath(ctx, kind, strokeCol, fillCol, lw, ox, oy, scale = 1.0) {
    ctx.save();
    ctx.translate(128 + ox, 128 + oy);
    ctx.scale(scale, scale);
    ctx.translate(-128, -128);
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = fillCol || strokeCol;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (kind === 'onigiri') {
      // Rounded triangular riceball outline
      ctx.beginPath();
      ctx.moveTo(128, 66);
      ctx.quadraticCurveTo(186, 76, 182, 162);
      ctx.quadraticCurveTo(180, 186, 154, 186);
      ctx.lineTo(102, 186);
      ctx.quadraticCurveTo(76, 186, 74, 162);
      ctx.quadraticCurveTo(70, 76, 128, 66);
      ctx.closePath();
      ctx.stroke();
      // Recessed metallic nori band at bottom + tiny sesame dot
      ctx.beginPath();
      ctx.roundRect(104, 146, 48, 38, 8);
      if (fillCol) ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128, 114, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'timer') {
      ctx.beginPath();
      ctx.arc(128, 138, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(112, 74); ctx.lineTo(144, 74);
      ctx.moveTo(128, 74); ctx.lineTo(128, 90);
      ctx.moveTo(162, 96); ctx.lineTo(170, 88);
      ctx.moveTo(128, 138); ctx.lineTo(128, 108);
      ctx.moveTo(128, 138); ctx.lineTo(150, 150);
      ctx.stroke();
    } else if (kind === 'chat') {
      ctx.beginPath();
      ctx.roundRect(72, 82, 112, 80, 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(96, 162); ctx.lineTo(84, 186); ctx.lineTo(118, 162);
      ctx.stroke();
      [102, 128, 154].forEach(dx => {
        ctx.beginPath(); ctx.arc(dx, 122, 6.5, 0, Math.PI * 2); ctx.fill();
      });
    } else if (kind === 'apps') {
      const s = 42, r = 11;
      [[78, 78], [136, 78], [78, 136], [136, 136]].forEach(([bx, by]) => {
        ctx.beginPath(); ctx.roundRect(bx, by, s, s, r); ctx.stroke();
      });
    } else if (kind === 'home') {
      ctx.beginPath();
      ctx.moveTo(68, 124); ctx.lineTo(128, 70); ctx.lineTo(188, 124);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(86, 112); ctx.lineTo(86, 182); ctx.lineTo(170, 182); ctx.lineTo(170, 112);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(112, 140, 32, 42, 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Radial/conical brushed anodized metal color + bump texture pair with baked CNC-engraved metallic icon
  function makeBrushedMetalButtonTextures(kind, baseHex, hiHex, loHex) {
    const size = 256;
    const cx = size * 0.5, cy = size * 0.5;
    const cCol = document.createElement('canvas');
    cCol.width = size; cCol.height = size;
    const ctx = cCol.getContext('2d');

    const cBmp = document.createElement('canvas');
    cBmp.width = size; cBmp.height = size;
    const btx = cBmp.getContext('2d');

    const colBase = new THREE.Color(baseHex);
    const colHi = new THREE.Color(hiHex);
    const colLo = new THREE.Color(loHex);
    const tmp = new THREE.Color();

    // 1) Conical anisotropic brushed-metal sheen (signature bowtie metallic reflection)
    const imgData = ctx.createImageData(size, size);
    const d = imgData.data;
    const lightAngle = -Math.PI * 0.28; // Top-left to bottom-right key specular axis
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const dx = px - cx, dy = py - cy;
        const r = Math.hypot(dx, dy) / cx;
        const ang = Math.atan2(dy, dx);
        // Anisotropic 2-lobe conical highlight + subtle secondary lobe
        const aniso = Math.cos(2.0 * (ang - lightAngle));
        const aniso2 = Math.cos(4.0 * (ang - lightAngle + 0.35)) * 0.14;
        // Fine concentric lathe grain + subtle radial micro-streaks
        const latheRing = Math.sin(r * 210.0) * 0.045 + Math.sin(r * 470.0 + ang * 3.0) * 0.025;
        const radialMicro = Math.sin(ang * 96.0 + r * 12.0) * 0.022;
        let k = aniso * 0.52 + aniso2 + latheRing + radialMicro;
        // Bright metallic bevel catchlight near perimeter, subtle gentle center dome
        if (r > 0.86) k += (r - 0.86) * 2.1;
        if (r < 0.16) k += (0.16 - r) * 0.45;
        k = Math.max(-1, Math.min(1, k));
        if (k >= 0) {
          tmp.copy(colBase).lerp(colHi, k * 0.86);
        } else {
          tmp.copy(colBase).lerp(colLo, -k * 0.78);
        }
        const idx = (py * size + px) * 4;
        d[idx]     = Math.round(tmp.r * 255);
        d[idx + 1] = Math.round(tmp.g * 255);
        d[idx + 2] = Math.round(tmp.b * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // 2) Crisp fine concentric turned-metal scratches (phây xước đồng tâm) on both color & bump
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, size, size);
    for (let r = 6; r < 126; r += 1.4) {
      const jitter = (Math.random() - 0.5) * 0.6;
      const bright = Math.random() > 0.48;
      ctx.strokeStyle = bright ? 'rgba(255,255,255,0.085)' : 'rgba(28,22,18,0.085)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, r + jitter, 0, Math.PI * 2);
      ctx.stroke();

      const bv = bright ? 168 : 92;
      btx.strokeStyle = `rgba(${bv},${bv},${bv},0.48)`;
      btx.lineWidth = 0.9;
      btx.beginPath();
      btx.arc(cx, cy, r + jitter, 0, Math.PI * 2);
      btx.stroke();
    }
    // Subtle radial micro-brush lines (xước tia mảnh)
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2 + (Math.random() - 0.5) * 0.03;
      const r0 = 8 + Math.random() * 24;
      const r1 = 104 + Math.random() * 22;
      ctx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,16,12,0.05)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // 3) CNC-Engraved / Debossed Metallic Icon baked into BOTH color map & bump map
    // Dark upper-left recessed groove shadow
    drawBearEngravedPath(ctx, kind, 'rgba(34, 24, 18, 0.56)', 'rgba(42, 30, 22, 0.28)', 11.5, -2.0, -2.0, 0.96);
    // Crisp bright metallic catchlight rim on lower-right bevel of engraved groove
    drawBearEngravedPath(ctx, kind, 'rgba(255, 250, 242, 0.78)', 'rgba(255, 248, 238, 0.22)', 8.5, 2.2, 2.2, 0.96);
    // Inner satin metallic groove core
    drawBearEngravedPath(ctx, kind, 'rgba(255, 255, 255, 0.28)', 'rgba(22, 18, 16, 0.14)', 4.5, 0.0, 0.0, 0.96);

    // Recessed physical channel in bumpMap so real lights catch the carved icon!
    drawBearEngravedPath(btx, kind, '#262626', '#4a4a4a', 12.0, 0.0, 0.0, 0.96);
    drawBearEngravedPath(btx, kind, '#d6d6d6', null, 3.0, 2.4, 2.4, 0.96);

    const mapTex = new THREE.CanvasTexture(cCol);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 4;
    const bumpTex = new THREE.CanvasTexture(cBmp);
    bumpTex.anisotropy = 4;
    return { map: mapTex, bump: bumpTex };
  }

  // Horizontal Linear Brushed Gunmetal Titanium texture pair for the Center Home Pill
  function makeBrushedPillTextures() {
    const w = 256, h = 128;
    const cCol = document.createElement('canvas');
    cCol.width = w; cCol.height = h;
    const ctx = cCol.getContext('2d');

    const cBmp = document.createElement('canvas');
    cBmp.width = w; cBmp.height = h;
    const btx = cBmp.getContext('2d');

    // Metallic horizontal sheen gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.00, '#726b64');
    grad.addColorStop(0.32, '#544e49');
    grad.addColorStop(0.54, '#6e6761');
    grad.addColorStop(0.78, '#4a4540');
    grad.addColorStop(1.00, '#625c56');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, w, h);

    // Fine horizontal brushed gunmetal scratches
    for (let y = 0; y < h; y++) {
      const v = (Math.random() - 0.5) * 18;
      ctx.fillStyle = v > 0 ? `rgba(255,252,248,${v / 170})` : `rgba(18,16,14,${-v / 170})`;
      ctx.fillRect(0, y, w, 1);
      const bv = Math.max(55, Math.min(205, Math.round(128 + v * 2.2)));
      btx.fillStyle = `rgb(${bv},${bv},${bv})`;
      btx.fillRect(0, y, w, 1);
    }
    for (let k = 0; k < 220; k++) {
      const px = Math.random() * w, py = Math.random() * h;
      const len = 30 + Math.random() * 90;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,12,10,0.09)';
      ctx.fillRect(px, py, len, 1);
    }

    // Crisp CNC-engraved silver-white Home house icon centered on pill face
    ctx.save();
    ctx.translate(w * 0.5 - 64, h * 0.5 - 64);
    ctx.scale(0.5, 0.5);
    drawBearEngravedPath(ctx, 'home', 'rgba(18, 16, 14, 0.65)', null, 13.0, -2.0, -2.0, 1.0);
    drawBearEngravedPath(ctx, 'home', 'rgba(244, 240, 236, 0.94)', null, 9.0, 0.8, 0.8, 1.0);
    ctx.restore();

    btx.save();
    btx.translate(w * 0.5 - 64, h * 0.5 - 64);
    btx.scale(0.5, 0.5);
    drawBearEngravedPath(btx, 'home', '#2a2a2a', null, 12.0, 0, 0, 1.0);
    btx.restore();

    const mapTex = new THREE.CanvasTexture(cCol);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 4;
    const bumpTex = new THREE.CanvasTexture(cBmp);
    bumpTex.anisotropy = 4;
    return { map: mapTex, bump: bumpTex };
  }

  // Sculpted chamfered metallic dish bezel using LatheGeometry (deep machined socket ring)
  const dishProfile = [
    new THREE.Vector2(0.296, 0.000),
    new THREE.Vector2(0.302, 0.014),
    new THREE.Vector2(0.334, 0.044),
    new THREE.Vector2(0.362, 0.044),
    new THREE.Vector2(0.388, 0.012),
    new THREE.Vector2(0.394, 0.000)
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, 44);
  dishGeo.rotateX(Math.PI / 2);

  // Machined metallic coin body skirt + crisp 45-degree chamfer shoulder (NOT puffy plastic!)
  const coinSkirtProfile = [
    new THREE.Vector2(0.296, 0.000),
    new THREE.Vector2(0.294, 0.062),
    new THREE.Vector2(0.276, 0.084),
    new THREE.Vector2(0.268, 0.086)
  ];
  const coinSkirtGeo = new THREE.LatheGeometry(coinSkirtProfile, 44);
  coinSkirtGeo.rotateX(Math.PI / 2);

  // Gently-convex turned metallic top face with clean planar polar UVs (0..1) for radial brushed grain + engraved icon
  const coinTopGeo = new THREE.CircleGeometry(0.275, 48);
  const ctPos = coinTopGeo.attributes.position;
  for (let i = 0; i < ctPos.count; i++) {
    const tx = ctPos.getX(i), ty = ctPos.getY(i);
    const rn = Math.min(1.0, Math.hypot(tx, ty) / 0.275);
    ctPos.setZ(i, 0.015 * (1.0 - rn * rn));
  }
  coinTopGeo.computeVertexNormals();

  const bearBtns = [
    { id: 1,  x: -1.06, y: -1.19, col: 0xd88469, hi: 0xf6bc9f, lo: 0x9b4d37, ico: 'onigiri', label: 'Cho ăn',     round: true },
    { id: 6,  x:  1.06, y: -1.19, col: 0xdfc27b, hi: 0xf9e8b5, lo: 0xa4823d, ico: 'timer',   label: 'Pomodoro',   round: true },
    { id: 7,  x: -0.78, y: -2.01, col: 0x8ebdb0, hi: 0xc5e6dc, lo: 0x528477, ico: 'chat',    label: 'Trò chuyện', round: true },
    { id: 11, x:  0.78, y: -2.01, col: 0xa98cd1, hi: 0xd8c5f4, lo: 0x6b5094, ico: 'apps',    label: 'Ứng dụng',   round: true },
    { id: 4,  x:  0.00, y: -1.52, col: 0x5d5752, hi: 0x8a827b, lo: 0x383430, ico: 'home',    label: 'Trang chủ',  round: false }
  ];

  function makePillShape(w, h) {
    const r = h * 0.5;
    const hw = w * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-hw + r, -r);
    sh.lineTo(hw - r, -r);
    sh.absarc(hw - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    sh.lineTo(-hw + r, r);
    sh.absarc(-hw + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return sh;
  }

  bearBtns.forEach(def => {
    const bGroup = new THREE.Group();
    const baseZ = 0.680;
    bGroup.position.set(def.x, def.y, baseZ);

    if (def.round) {
      // Deep dark shadow recess + sculpted chamfered metallic dish bezel (fixed on shell)
      const recess = new THREE.Mesh(new THREE.CylinderGeometry(0.314, 0.314, 0.016, 36), bearDarkRecessMat);
      recess.rotation.x = Math.PI / 2;
      recess.position.set(def.x, def.y, 0.678);
      y2kBearGroup.add(recess);

      const dishMesh = new THREE.Mesh(dishGeo, bearSocketMat);
      dishMesh.position.set(def.x, def.y, 0.676);
      y2kBearGroup.add(dishMesh);

      // Bright machined chrome inner lip accent
      const chromeLip = new THREE.Mesh(new THREE.TorusGeometry(0.348, 0.013, 10, 40), bearChromeMat);
      chromeLip.position.set(def.x, def.y, 0.716);
      y2kBearGroup.add(chromeLip);

      const hitData = { btnDef: def, def: def, btnGroup: bGroup, baseZ, shellMode: 'y2k_bear' };

      // Anodized metallic skirt + bright chamfered bevel shoulder
      const skirtMat = new THREE.MeshPhysicalMaterial({
        color: def.col,
        metalness: 0.86,
        roughness: 0.18,
        clearcoat: 0.38,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.80
      });
      const skirtMesh = new THREE.Mesh(coinSkirtGeo, skirtMat);
      skirtMesh.userData = hitData;
      bGroup.add(skirtMesh);
      buttonMeshes.push(skirtMesh);

      // Turned radial-brushed anodized metallic face with baked CNC-engraved icon + bump depth
      const { map: faceMap, bump: faceBump } = makeBrushedMetalButtonTextures(def.ico, def.col, def.hi, def.lo);
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: faceMap,
        bumpMap: faceBump,
        bumpScale: 0.011,
        metalness: 0.84,
        roughness: 0.23,
        clearcoat: 0.32,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.75
      });
      const topFaceMesh = new THREE.Mesh(coinTopGeo, faceMat);
      topFaceMesh.position.z = 0.084;
      topFaceMesh.userData = hitData;
      bGroup.add(topFaceMesh);
      buttonMeshes.push(topFaceMesh);

      bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1.0, mat: faceMat, def: def, btnDef: def };
    } else {
      // Center Horizontal-Brushed Gunmetal Titanium Home Pill Button in tight dark recess
      const pillRecess = new THREE.Mesh(
        new THREE.ExtrudeGeometry(makePillShape(1.00, 0.42), {
          depth: 0.018, bevelEnabled: true, bevelThickness: 0.010, bevelSize: 0.010, bevelSegments: 4
        }),
        bearDarkRecessMat
      );
      pillRecess.position.set(def.x, def.y, 0.674);
      y2kBearGroup.add(pillRecess);

      const hitData = { btnDef: def, def: def, btnGroup: bGroup, baseZ, shellMode: 'y2k_bear' };

      const pillBodyMat = new THREE.MeshPhysicalMaterial({
        color: 0x5c5650,
        metalness: 0.86,
        roughness: 0.20,
        clearcoat: 0.42,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.75,
        bumpMap: brushedTex,
        bumpScale: 0.0025
      });
      const pillGeo = new THREE.ExtrudeGeometry(makePillShape(0.90, 0.33), {
        depth: 0.050, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 8
      });
      const pillMesh = new THREE.Mesh(pillGeo, pillBodyMat);
      pillMesh.position.z = 0.012;
      pillMesh.userData = hitData;
      bGroup.add(pillMesh);
      buttonMeshes.push(pillMesh);

      // Brushed gunmetal top face plate with baked engraved silver-white Home icon
      const { map: pillMap, bump: pillBump } = makeBrushedPillTextures();
      const pillFaceGeo = new THREE.ShapeGeometry(makePillShape(0.88, 0.31), 24);
      // Normalize planar UVs across the pill width (0.88) and height (0.31)
      const pfPos = pillFaceGeo.attributes.position;
      const pfUv = pillFaceGeo.attributes.uv;
      for (let i = 0; i < pfPos.count; i++) {
        pfUv.setXY(i, (pfPos.getX(i) + 0.44) / 0.88, (pfPos.getY(i) + 0.155) / 0.31);
      }
      const pillFaceMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: pillMap,
        bumpMap: pillBump,
        bumpScale: 0.008,
        metalness: 0.80,
        roughness: 0.25,
        clearcoat: 0.30,
        clearcoatRoughness: 0.20,
        envMapIntensity: 1.65
      });
      const pillFaceMesh = new THREE.Mesh(pillFaceGeo, pillFaceMat);
      pillFaceMesh.position.z = 0.086;
      pillFaceMesh.userData = hitData;
      bGroup.add(pillFaceMesh);
      buttonMeshes.push(pillFaceMesh);

      bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1.0, mat: pillFaceMat, def: def, btnDef: def };
    }
    y2kBearGroup.add(bGroup);
    btnGroups.push(bGroup);
  });

  // 9. 5 Crisp Diagonal Speaker Slots centered in lower chin
  for (let i = -2; i <= 2; i++) {
    const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.19, 4, 8), bearDarkRecessMat);
    sl.position.set(i * 0.112, -2.24, 0.678);
    sl.rotation.z = -0.36;
    y2kBearGroup.add(sl);
  }

  // 10. LEFT & RIGHT SIDE HARDWARE (flush with sleeker x = ±1.88 silhouette)
  // Left-side subtle metallic side nubs (visible in reference front view)
  [1.14, 0.46].forEach((sy, idx) => {
    const lRing = new THREE.Mesh(new THREE.CylinderGeometry(idx === 0 ? 0.13 : 0.10, idx === 0 ? 0.14 : 0.11, 0.04, 20), bearSeamMat);
    lRing.rotation.z = Math.PI / 2;
    lRing.position.set(-1.86, sy, 0.0);
    y2kBearGroup.add(lRing);
    const lBtn = new THREE.Mesh(new THREE.CylinderGeometry(idx === 0 ? 0.105 : 0.08, idx === 0 ? 0.112 : 0.086, 0.08, 20), bearChromeMat);
    lBtn.rotation.z = Math.PI / 2;
    lBtn.position.set(-1.895, sy, 0.0);
    y2kBearGroup.add(lBtn);
  });

  // Right-side hardware: Upper Oval Rocker, Small Button, 2 Chunky Round Push Buttons, Lower Power Pill
  const sideRockerBezel = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 8, 16), bearSeamMat);
  sideRockerBezel.position.set(1.855, 0.96, 0.0);
  sideRockerBezel.scale.set(0.45, 1.0, 1.0);
  y2kBearGroup.add(sideRockerBezel);

  const sideRocker = new THREE.Mesh(new THREE.CapsuleGeometry(0.118, 0.34, 8, 16), bearChromeMat);
  sideRocker.position.set(1.888, 0.96, 0.0);
  sideRocker.scale.set(0.45, 1.0, 0.92);
  y2kBearGroup.add(sideRocker);

  const sideMiniBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.118, 0.07, 20), bearChromeMat);
  sideMiniBtn.rotation.z = Math.PI / 2;
  sideMiniBtn.position.set(1.885, 0.40, 0.0);
  y2kBearGroup.add(sideMiniBtn);

  [-0.18, -0.74].forEach(sy => {
    const sRing = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.24, 0.05, 28), bearSeamMat);
    sRing.rotation.z = Math.PI / 2;
    sRing.position.set(1.86, sy, 0.0);
    y2kBearGroup.add(sRing);
    const sBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.202, 0.11, 28), bearChromeMat);
    sBtn.rotation.z = Math.PI / 2;
    sBtn.position.set(1.908, sy, 0.0);
    y2kBearGroup.add(sBtn);
  });

  const pwrBezel = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 12), bearSeamMat);
  pwrBezel.position.set(1.835, -1.42, 0.0);
  pwrBezel.scale.set(0.42, 1.0, 1.0);
  y2kBearGroup.add(pwrBezel);
  const pwrBtn = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.11, 6, 12), bearChromeMat);
  pwrBtn.position.set(1.865, -1.42, 0.0);
  pwrBtn.scale.set(0.42, 1.0, 1.0);
  y2kBearGroup.add(pwrBtn);

  // 11. BACK VIEW Details (Battery Cover Seam, Thumb-Latch, 4 Recessed Stainless Phillips Screws @ z = -0.62)
  const batSeamPts = [];
  for (let i = 0; i <= 32; i++) {
    const t = (i / 32) * 2 - 1;
    const x = t * 1.68;
    const edgeFrac = Math.max(0, (Math.abs(x) - 1.48) / 0.28);
    const z = -0.621 + 0.16 * (edgeFrac * edgeFrac);
    batSeamPts.push(new THREE.Vector3(x, -0.26, z));
  }
  y2kBearGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(batSeamPts), 40, 0.011, 8, false), bearSeamMat));

  [-1, 1].forEach(side => {
    const backSidePts = [
      new THREE.Vector3(side * 1.48,  1.42, -0.616),
      new THREE.Vector3(side * 1.38,  0.58, -0.621),
      new THREE.Vector3(side * 1.38, -0.26, -0.621),
      new THREE.Vector3(side * 1.42, -1.48, -0.618)
    ];
    y2kBearGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(backSidePts), 28, 0.009, 6, false), bearSeamMat));
  });

  const latchRecess = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.022), bearSeamMat);
  latchRecess.position.set(0, -0.17, -0.618);
  y2kBearGroup.add(latchRecess);
  const latchTab = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.020), bearChromeMat);
  latchTab.position.set(0, -0.165, -0.624);
  y2kBearGroup.add(latchTab);

  const screwCoords = [
    [-1.08,  1.92], [ 1.08,  1.92],
    [-1.02, -2.04], [ 1.02, -2.04]
  ];
  screwCoords.forEach(([sx, sy]) => {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.018, 20), bearSeamMat);
    well.rotation.x = Math.PI / 2;
    well.position.set(sx, sy, -0.620);
    y2kBearGroup.add(well);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.080, 0.020, 20), bearChromeMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(sx, sy, -0.624);
    y2kBearGroup.add(head);
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.008), bearSeamMat);
    cross1.position.set(sx, sy, -0.635);
    y2kBearGroup.add(cross1);
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.092, 0.008), bearSeamMat);
    cross2.position.set(sx, sy, -0.635);
    y2kBearGroup.add(cross2);
  });
});

// ============================================================
// MODULAR 3D SHELL REGISTRY (Single Source of Truth)
// Every shell model is registered here with its isolated group,
// screen transform, keychain ear anchor, button mode, camera fit,
// and material tint handler. Adding a new model only requires
// adding ONE isolated safeBuildShell + registerShellModel entry!
// ============================================================
function registerShellModel(id, cfg) {
  SHELL_REGISTRY[id] = Object.assign({
    id,
    group: null,
    builtOk: true,
    btnMode: id,
    showDefaultGlass: true,
    showKeychain: true,
    screen: { x: screenCenterX, y: screenCenterY, z: 0.728, scale: 1.0 },
    earPos: { x: earCenter.x, y: earCenter.y, z: 0.08 },
    camera: { fitH: 3.84, fitW: 6.75, fitWCharms: 7.95, camX: -0.14, camXCharms: 0.28, camY: 0.02 },
    applyTint: null
  }, cfg);
  return SHELL_REGISTRY[id];
}

registerShellModel('classic', {
  group: classicHardwareGroup,
  builtOk: true,
  btnMode: 'classic',
  showDefaultGlass: true,
  showKeychain: true,
  screen: { x: screenCenterX, y: screenCenterY, z: 0.728, scale: 1.0 },
  earPos: { x: earCenter.x, y: earCenter.y, z: 0.08 },
  camera: { fitH: 3.84, fitW: 6.75, fitWCharms: 7.95, camX: -0.14, camXCharms: 0.28, camY: 0.02 },
  applyTint: (cMeta, hexVal, isMetal, cKey) => {
    _applyColorToMat(shellMat, cMeta, hexVal, isMetal, 0.06, 0.16);
    seamMat.color.setHex(SEAM_COLORS[cKey] || 0x0b6b5a);
    faceMat.color.setHex((cMeta && cMeta.face) ? cMeta.face : 0xf8f0dc);
  }
});
registerShellModel('retro_pro', {
  group: retroHardwareGroup,
  builtOk: _built_retro_pro,
  btnMode: 'retro',
  showDefaultGlass: true,
  showKeychain: true,
  screen: { x: 0.0, y: 0.96, z: 0.386, scale: 0.82 },
  earPos: { x: 2.08, y: 2.48, z: 0.14 },
  camera: { fitH: 5.55, fitW: 4.50, fitWCharms: 6.10, camX: 0.0, camXCharms: 0.35, camY: 0.02 },
  applyTint: (cMeta, hexVal, isMetal) => {
    _applyColorToMat(retroBodyMatRef, cMeta, hexVal, isMetal, 0.28, 0.34);
  }
});
registerShellModel('crt_tv', {
  group: retroTvGroup,
  builtOk: _built_crt_tv,
  btnMode: 'tv',
  showDefaultGlass: true,
  showKeychain: false,
  screen: { x: TV_SCR_X, y: TV_SCR_Y, z: TV_SCR_Z, scale: TV_SCR_SCALE },
  earPos: { x: 0.0, y: 0.0, z: 0.0 },
  camera: { fitH: 5.35, fitW: 6.25, fitWCharms: 6.25, camX: 0.0, camXCharms: 0.0, camY: 0.32 },
  applyTint: (cMeta, hexVal, isMetal, cKey) => {
    const tvHex = (cKey === 'mint') ? 0xcbd3dc : hexVal;
    _applyColorToMat(tvBodyMatRef, (cKey === 'mint') ? null : cMeta, tvHex, isMetal, 0.74, 0.24);
  }
});
registerShellModel('desk_pc', {
  group: deskPcGroup,
  builtOk: _built_desk_pc,
  btnMode: 'desk_pc',
  showDefaultGlass: true,
  showKeychain: true,
  screen: { x: DESK_SCR_X, y: DESK_SCR_Y, z: DESK_SCR_Z, scale: DESK_SCR_SCALE },
  earPos: { x: DESK_EAR_POS.x, y: DESK_EAR_POS.y, z: DESK_EAR_POS.z + 0.06 },
  camera: { fitH: 4.95, fitW: 5.65, fitWCharms: 6.75, camX: 0.0, camXCharms: 0.28, camY: 0.14 },
  applyTint: (cMeta, hexVal, isMetal, cKey) => {
    const deskHex = (cKey === 'mint') ? 0x9ec5e2 : hexVal;
    _applyColorToMat(deskBodyMatRef, (cKey === 'mint') ? null : cMeta, deskHex, isMetal, 0.04, 0.26);
    if (deskCreamMatRef) {
      deskCreamMatRef.color.setHex((cMeta && cMeta.face) ? cMeta.face : 0xf5eee0);
      deskCreamMatRef.needsUpdate = true;
    }
  }
});
registerShellModel('crystal_heart', {
  group: crystalHeartGroup,
  builtOk: _built_crystal_heart,
  btnMode: 'crystal_heart',
  showDefaultGlass: false,
  showKeychain: true,
  screen: { x: HEART_SCR_X, y: HEART_SCR_Y, z: HEART_SCR_Z, scale: HEART_SCR_SCALE },
  earPos: { x: HEART_EAR_POS.x + 0.03, y: HEART_EAR_POS.y + 0.03, z: 0.08 },
  camera: { fitH: 5.10, fitW: 5.70, fitWCharms: 7.05, camX: 0.0, camXCharms: 0.28, camY: 0.02 },
  applyTint: (cMeta, hexVal, isMetal, cKey) => {
    const heartHex = (cKey === 'mint') ? 0xb2d1ee : hexVal;
    _applyColorToMat(heartBodyMatRef, (cKey === 'mint') ? null : cMeta, heartHex, isMetal, 0.02, 0.36);
    if (heartCrystalMatRef) {
      const cHex = (cKey === 'mint') ? 0xc2d8ff : hexVal;
      heartCrystalMatRef.color.setHex(cHex);
      heartCrystalMatRef.emissive.setHex(cHex).multiplyScalar(0.32);
      heartCrystalMatRef.needsUpdate = true;
    }
    if (heartSocketMatRef) {
      heartSocketMatRef.color.setHex(heartHex).multiplyScalar(0.76);
      heartSocketMatRef.needsUpdate = true;
    }
  }
});
registerShellModel('y2k_bear', {
  group: y2kBearGroup,
  builtOk: _built_y2k_bear,
  btnMode: 'y2k_bear',
  showDefaultGlass: false,
  showKeychain: true,
  screen: { x: BEAR_SCR_X, y: BEAR_SCR_Y, z: BEAR_SCR_Z, scale: BEAR_SCR_SCALE },
  earPos: { x: BEAR_EAR_POS.x, y: BEAR_EAR_POS.y, z: 0.02 },
  camera: { fitH: 6.32, fitW: 4.85, fitWCharms: 6.45, camX: 0.0, camXCharms: 0.28, camY: 0.02 },
  applyTint: (cMeta, hexVal, isMetal, cKey) => {
    const bearHex = (cKey === 'mint') ? 0xeae2d7 : hexVal;
    _applyColorToMat(bearBodyMatRef, (cKey === 'mint') ? null : cMeta, bearHex, true, 0.62, 0.21);
    if (bearCrystalMatRef) {
      bearCrystalMatRef.color.setHex((cKey === 'mint') ? 0xf4efe8 : hexVal).lerp(new THREE.Color(0xffffff), 0.34);
      bearCrystalMatRef.needsUpdate = true;
    }
    if (bearSocketMatRef) {
      bearSocketMatRef.color.setHex(bearHex).multiplyScalar(0.84);
      bearSocketMatRef.needsUpdate = true;
    }
    if (bearInnerEarMatRef) {
      bearInnerEarMatRef.color.setHex((cKey === 'mint') ? 0x7b756e : hexVal).multiplyScalar((cKey === 'mint') ? 1.0 : 0.62);
      bearInnerEarMatRef.needsUpdate = true;
    }
  }
});

// ============================================================
// MOCHI BOOTH — 3D Y2K CHAMPAGNE-SILVER FLIP-SCREEN CAMERA (Landscape + Concentric Corners)
// ============================================================
const mochiBoothGroup = new THREE.Group();
mochiBoothGroup.visible = false;
deviceGroup.add(mochiBoothGroup);

const boothCamPivot = new THREE.Group();
mochiBoothGroup.add(boothCamPivot);

const boothScreenCanvas = document.createElement('canvas');
boothScreenCanvas.width = 640;
boothScreenCanvas.height = 370;
const boothScreenCtx = boothScreenCanvas.getContext('2d');
const boothScreenTex = new THREE.CanvasTexture(boothScreenCanvas);
boothScreenTex.colorSpace = THREE.SRGBColorSpace;
boothScreenTex.minFilter = THREE.LinearFilter;
boothScreenTex.magFilter = THREE.LinearFilter;
boothScreenTex.generateMipmaps = false;

let boothFlipPivot = null;
let boothScreenMesh = null;
let boothLensGroup = null;
let boothShutterMesh = null;
let boothFlashMat = null;

function makeRoundedShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function makeRoundedPlaneGeo(w, h, r) {
  const geo = new THREE.ShapeGeometry(makeRoundedShape(w, h, r), 12);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2]     = (pos.getX(i) + w / 2) / w;
    uvs[i * 2 + 1] = (pos.getY(i) + h / 2) / h;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

const _built_mochi_booth = safeBuildShell('mochi_booth', () => {
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xd6cdc0, metalness: 0.72, roughness: 0.24, envMapIntensity: 1.4
  });
  const silverDarkMat = new THREE.MeshStandardMaterial({
    color: 0xbcb2a4, metalness: 0.65, roughness: 0.30, envMapIntensity: 1.2
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb, metalness: 0.92, roughness: 0.12, envMapIntensity: 1.7
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x18181b, metalness: 0.50, roughness: 0.38
  });

  // 1. Main Camera Body (4.30 x 2.60 x 0.96, r=0.36)
  const bodyGeo = new THREE.ExtrudeGeometry(makeRoundedShape(4.14, 2.44, 0.30), {
    depth: 0.80, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 6
  });
  bodyGeo.center();
  boothCamPivot.add(new THREE.Mesh(bodyGeo, silverMat));

  const seamGeo = new THREE.ExtrudeGeometry(makeRoundedShape(4.16, 2.46, 0.30), {
    depth: 0.03, bevelEnabled: false
  });
  seamGeo.center();
  const seamMesh = new THREE.Mesh(seamGeo, silverDarkMat);
  seamMesh.position.z = -0.04;
  boothCamPivot.add(seamMesh);

  // 2. Front Y2K Stickers Decal Texture (+Z, 512 x 304)
  const decCanvas = document.createElement('canvas');
  decCanvas.width = 512; decCanvas.height = 304;
  const dc = decCanvas.getContext('2d');
  const drawStickerOutline = (fn) => { dc.save(); fn(); dc.restore(); };
  const drawFlower = (cx, cy, r, petalCol) => {
    drawStickerOutline(() => {
      dc.fillStyle = '#ffffff';
      for (let i = 0; i < 6; i++) { const a = (i*Math.PI)/3; dc.beginPath(); dc.arc(cx+Math.cos(a)*r*0.62, cy+Math.sin(a)*r*0.62, r*0.48, 0, Math.PI*2); dc.fill(); }
      dc.fillStyle = '#18181b';
      for (let i = 0; i < 6; i++) { const a = (i*Math.PI)/3; dc.beginPath(); dc.arc(cx+Math.cos(a)*r*0.62, cy+Math.sin(a)*r*0.62, r*0.41, 0, Math.PI*2); dc.fill(); }
      dc.fillStyle = petalCol;
      for (let i = 0; i < 6; i++) { const a = (i*Math.PI)/3; dc.beginPath(); dc.arc(cx+Math.cos(a)*r*0.62, cy+Math.sin(a)*r*0.62, r*0.35, 0, Math.PI*2); dc.fill(); }
      dc.fillStyle = '#fde047'; dc.beginPath(); dc.arc(cx, cy, r*0.36, 0, Math.PI*2); dc.fill();
      dc.strokeStyle = '#18181b'; dc.lineWidth = 2; dc.stroke();
      dc.fillStyle = '#18181b';
      dc.beginPath(); dc.arc(cx-r*0.12, cy-r*0.05, 2, 0, Math.PI*2); dc.arc(cx+r*0.12, cy-r*0.05, 2, 0, Math.PI*2); dc.fill();
      dc.beginPath(); dc.arc(cx, cy+2, r*0.14, 0.2, Math.PI-0.2); dc.stroke();
    });
  };
  drawFlower(58, 62, 24, '#f472b6');
  drawFlower(142, 232, 30, '#f472b6');
  drawFlower(444, 72, 26, '#f472b6');
  drawStickerOutline(() => {
    dc.translate(152, 74); dc.rotate(-0.18);
    dc.font = '900 46px system-ui, sans-serif'; dc.textAlign = 'center'; dc.textBaseline = 'middle';
    dc.lineJoin = 'round'; dc.strokeStyle = '#ffffff'; dc.lineWidth = 14; dc.strokeText('Y2K', 0, 0);
    dc.strokeStyle = '#18181b'; dc.lineWidth = 8; dc.strokeText('Y2K', 0, 0);
    const g = dc.createLinearGradient(-40, -20, 40, 20);
    g.addColorStop(0, '#c084fc'); g.addColorStop(0.5, '#f472b6'); g.addColorStop(1, '#facc15');
    dc.fillStyle = g; dc.fillText('Y2K', 0, 0);
  });
  drawStickerOutline(() => {
    const rx = 86, ry = 160;
    ['#ef4444','#f97316','#facc15','#22c55e','#38bdf8'].forEach((col, idx) => {
      dc.beginPath(); dc.arc(rx, ry, 44 - idx * 5.5, Math.PI, 0); dc.strokeStyle = col; dc.lineWidth = 5.5; dc.stroke();
    });
    dc.fillStyle = '#ffffff'; dc.strokeStyle = '#18181b'; dc.lineWidth = 2.5;
    [[rx-36, ry+4], [rx+36, ry+4]].forEach(([cx, cy]) => {
      dc.beginPath(); dc.arc(cx, cy, 13, 0, Math.PI*2); dc.arc(cx-10, cy+4, 10, 0, Math.PI*2); dc.arc(cx+10, cy+4, 10, 0, Math.PI*2); dc.fill(); dc.stroke();
    });
  });
  drawStickerOutline(() => {
    dc.translate(64, 236); dc.rotate(-0.15); dc.beginPath();
    for (let i = 0; i < 10; i++) { const rad = i%2===0?28:13, a = (i*Math.PI)/5 - Math.PI/2; dc[i===0?'moveTo':'lineTo'](Math.cos(a)*rad, Math.sin(a)*rad); }
    dc.closePath(); dc.strokeStyle = '#ffffff'; dc.lineWidth = 7; dc.stroke();
    dc.strokeStyle = '#18181b'; dc.lineWidth = 3.5; dc.stroke(); dc.fillStyle = '#fde047'; dc.fill();
  });
  drawStickerOutline(() => {
    dc.translate(434, 224); dc.rotate(-0.22); dc.fillStyle = '#38bdf8'; dc.strokeStyle = '#18181b'; dc.lineWidth = 3;
    [[-16,-10,18,13], [16,-10,18,13], [-12,11,13,10], [12,11,13,10]].forEach(([wx,wy,rx,ry]) => {
      dc.beginPath(); dc.ellipse(wx, wy, rx, ry, wx<0?-0.35:0.35, 0, Math.PI*2); dc.fill(); dc.stroke();
    });
    dc.fillStyle = '#18181b'; dc.fillRect(-3, -16, 6, 32);
  });
  const decalTex = new THREE.CanvasTexture(decCanvas);
  decalTex.colorSpace = THREE.SRGBColorSpace;
  const decalMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.02, 2.34),
    new THREE.MeshBasicMaterial({ map: decalTex, transparent: true })
  );
  decalMesh.position.set(0, 0, 0.486);
  boothCamPivot.add(decalMesh);

  // 3. Flash Window + AF Sensor
  boothFlashMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.14, roughness: 0.12, metalness: 0.25
  });
  const flashBezel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.27, 0.05), chromeMat);
  flashBezel.position.set(0.14, 0.86, 0.475);
  boothCamPivot.add(flashBezel);
  const flashWin = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.19), boothFlashMat);
  flashWin.position.set(0.14, 0.86, 0.504);
  boothCamPivot.add(flashWin);
  const afDot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), darkMetalMat);
  afDot.rotation.x = Math.PI / 2; afDot.position.set(-0.34, 0.86, 0.485);
  boothCamPivot.add(afDot);

  // 4. Multi-step Telescoping Optical Zoom Lens
  boothLensGroup = new THREE.Group();
  boothLensGroup.position.set(0.84, -0.10, 0.46);
  boothCamPivot.add(boothLensGroup);
  const addCyl = (rTop, rBot, h, mat, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 40), mat);
    m.rotation.x = Math.PI / 2; m.position.z = z;
    boothLensGroup.add(m);
  };
  addCyl(0.88, 0.90, 0.14, chromeMat, 0.07);
  addCyl(0.77, 0.79, 0.22, silverMat, 0.20);
  addCyl(0.64, 0.66, 0.22, chromeMat, 0.34);
  addCyl(0.55, 0.55, 0.10, darkMetalMat, 0.42);
  const ringCan = document.createElement('canvas');
  ringCan.width = 256; ringCan.height = 256;
  const rc2 = ringCan.getContext('2d');
  rc2.fillStyle = '#18181b'; rc2.beginPath(); rc2.arc(128, 128, 124, 0, Math.PI*2); rc2.fill();
  rc2.strokeStyle = '#a1a1aa'; rc2.lineWidth = 2; rc2.beginPath(); rc2.arc(128, 128, 108, 0, Math.PI*2); rc2.stroke();
  rc2.fillStyle = '#e4e4e7'; rc2.font = 'bold 13px sans-serif'; rc2.textAlign = 'center';
  rc2.fillText('4X OPTICAL ZOOM', 128, 34);
  rc2.fillText('f=5.0-20.0mm 1:2.8', 128, 228);
  const ringTex = new THREE.CanvasTexture(ringCan);
  const ringPlane = new THREE.Mesh(new THREE.CircleGeometry(0.53, 32), new THREE.MeshBasicMaterial({ map: ringTex }));
  ringPlane.position.z = 0.472;
  boothLensGroup.add(ringPlane);
  const glassLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.39, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({ color: 0x0b1224, metalness: 0.88, roughness: 0.05, envMapIntensity: 2.3 })
  );
  glassLens.rotation.x = Math.PI / 2; glassLens.position.z = 0.28;
  boothLensGroup.add(glassLens);

  // 5. Side Strap Lugs
  [-2.17, 2.17].forEach(ex => {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.22), silverDarkMat);
    lug.position.set(ex * 0.99, 0.12, 0);
    boothCamPivot.add(lug);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.028, 10, 20), chromeMat);
    eye.rotation.y = Math.PI / 2; eye.position.set(ex, 0.12, 0);
    boothCamPivot.add(eye);
  });

  // 6. Top Shutter Collar + Button + Power Button + Hinge Barrel
  const shCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.06, 24), silverDarkMat);
  shCollar.position.set(-1.38, 1.30, 0.05);
  boothCamPivot.add(shCollar);
  boothShutterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.21, 0.12, 24), chromeMat);
  boothShutterMesh.position.set(-1.38, 1.34, 0.05);
  boothShutterMesh.userData.baseY = 1.34;
  boothCamPivot.add(boothShutterMesh);

  const pwrBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16), chromeMat);
  pwrBtn.position.set(-0.88, 1.31, 0.05);
  boothCamPivot.add(pwrBtn);

  const hingeBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.24, 24), silverMat);
  hingeBarrel.rotation.z = Math.PI / 2; hingeBarrel.position.set(0, 1.28, -0.44);
  boothCamPivot.add(hingeBarrel);
  [-0.64, 0.64].forEach(hx => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.04, 20), chromeMat);
    cap.rotation.z = Math.PI / 2; cap.position.set(hx, 1.28, -0.44);
    boothCamPivot.add(cap);
  });

  // 7. Bottom Battery Door Seam + Tripod Socket
  const batSeam = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.02, 0.56), silverDarkMat);
  batSeam.position.set(-1.05, -1.29, 0);
  boothCamPivot.add(batSeam);
  const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 18), darkMetalMat);
  tripod.position.set(1.15, -1.29, 0.02);
  boothCamPivot.add(tripod);

  // 8. Articulated Back Flip-Screen — Concentric Rounded Corners (Zero Back Buttons!)
  boothFlipPivot = new THREE.Group();
  boothFlipPivot.position.set(0, 1.28, -0.48);
  boothCamPivot.add(boothFlipPivot);

  const scrFrameGeo = new THREE.ExtrudeGeometry(makeRoundedShape(4.02, 2.36, 0.28), {
    depth: 0.11, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4
  });
  scrFrameGeo.center();
  const scrFrame = new THREE.Mesh(scrFrameGeo, silverMat);
  scrFrame.position.set(0, -1.22, -0.07);
  boothFlipPivot.add(scrFrame);

  const scrBezel = new THREE.Mesh(makeRoundedPlaneGeo(3.78, 2.14, 0.19), new THREE.MeshBasicMaterial({ color: 0x18181b }));
  scrBezel.rotation.y = Math.PI;
  scrBezel.position.set(0, -1.22, -0.148);
  boothFlipPivot.add(scrBezel);

  boothScreenMesh = new THREE.Mesh(
    makeRoundedPlaneGeo(3.62, 1.98, 0.14),
    new THREE.MeshBasicMaterial({ map: boothScreenTex, toneMapped: false })
  );
  boothScreenMesh.rotation.y = Math.PI;
  boothScreenMesh.position.set(0, -1.22, -0.153);
  boothFlipPivot.add(boothScreenMesh);

  boothCamPivot.rotation.y = Math.PI;
});

registerShellModel('mochi_booth', {
  group: mochiBoothGroup,
  builtOk: _built_mochi_booth,
  btnMode: 'mochi_booth',
  showDefaultGlass: false,
  showKeychain: false,
  screen: { x: 0, y: 0, z: 0, scale: 1.0 },
  earPos: { x: 0, y: 0, z: 0 },
  camera: { fitH: 5.6, fitW: 4.8, fitWCharms: 4.8, camX: 0.0, camXCharms: 0.0, camY: 0.0 },
  applyTint: () => {}
});

let currentModelKey = 'classic';
let currentColorKey = 'mint';
let currentStickerKey = 'none';

function getEffectiveModelKey() {
  if (screen === 'mochi_booth' && SHELL_REGISTRY.mochi_booth?.builtOk) return 'mochi_booth';
  const k = currentModelKey || 'classic';
  const reg = SHELL_REGISTRY[k];
  return (reg && reg.builtOk) ? k : 'classic';
}

function getActiveShellSpec() {
  return SHELL_REGISTRY[getEffectiveModelKey()] || SHELL_REGISTRY.classic;
}

function syncDeviceModelForScreen() {
  if (!_sceneReady) return;
  const eff = getEffectiveModelKey();
  const reg = getActiveShellSpec();
  const wantTv = (eff === 'crt_tv');
  let changed = (wantTv !== isTvModelActive);
  for (const k in SHELL_REGISTRY) {
    const r = SHELL_REGISTRY[k];
    if (r && r.group && r.group.visible !== (k === eff)) { changed = true; break; }
  }
  if (!changed) return;
  isTvModelActive = wantTv;

  for (const k in SHELL_REGISTRY) {
    const r = SHELL_REGISTRY[k];
    if (r && r.group) r.group.visible = (k === eff);
  }
  glassMesh.visible      = !!reg.showDefaultGlass;
  glassGlintMesh.visible = !!reg.showDefaultGlass;
  screenAssembly.visible = (eff !== 'mochi_booth');

  screenAssembly.position.set(reg.screen.x, reg.screen.y, reg.screen.z);
  screenAssembly.scale.set(reg.screen.scale, reg.screen.scale, 1.0);

  if (reg.showKeychain) {
    keychainPivot.visible = (Array.isArray(activeCharms) && activeCharms.length > 0);
    keychainPivot.position.set(reg.earPos.x, reg.earPos.y, reg.earPos.z);
  } else {
    keychainPivot.visible = false;
  }
  if (typeof rebuildShellStickers === 'function') {
    const stMeta = ALL_SHELL_STICKERS.find(x => x.id === currentStickerKey) || null;
    rebuildShellStickers(stMeta, eff);
  }
  if (typeof onResize === 'function') onResize();
}

      // Detailed Silver Ball-Chain, Barrel Clasp, Interlocking Links & 4 Sculpted Charms (toggleable, max 3)
const metalMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.95, roughness: 0.10, envMapIntensity: 1.9 });
const keychainPivot = new THREE.Group();
keychainPivot.position.set(earCenter.x, earCenter.y, 0.08);
deviceGroup.add(keychainPivot);

// Continuous silver ball-chain looping cleanly THROUGH the ear hole from back to front & down
const chainCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.02,  0.03, -0.22),
  new THREE.Vector3( 0.05,  0.07,  0.14),
  new THREE.Vector3( 0.24,  0.02,  0.26),
  new THREE.Vector3( 0.48, -0.14,  0.25),
  new THREE.Vector3( 0.68, -0.38,  0.20),
  new THREE.Vector3( 0.80, -0.64,  0.15),
]);
keychainPivot.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 32, 0.015, 8, false), metalMat));
const beadGeo = new THREE.SphereGeometry(0.044, 10, 10);
for (let i = 1; i <= 13; i++) {
  const pt = chainCurve.getPoint(i / 14);
  const bead = new THREE.Mesh(beadGeo, metalMat);
  bead.position.copy(pt);
  keychainPivot.add(bead);
}
// Realistic cylindrical ball-chain barrel clasp
const claspPt = chainCurve.getPoint(0.76);
const claspTan = chainCurve.getTangent(0.76);
const claspGroup = new THREE.Group();
claspGroup.position.copy(claspPt);
claspGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), claspTan);
claspGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.16, 16), metalMat));
const collarGeo = new THREE.TorusGeometry(0.055, 0.010, 8, 16);
[-0.055, 0.055].forEach((cy) => {
  const col = new THREE.Mesh(collarGeo, metalMat);
  col.rotation.x = Math.PI / 2; col.position.y = cy; claspGroup.add(col);
});
keychainPivot.add(claspGroup);

// Gleaming double-loop split jump ring
const ringOrigin = new THREE.Vector3(0.84, -0.74, 0.14);
const splitRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.021, 12, 28), metalMat);
splitRing1.position.copy(ringOrigin); splitRing1.rotation.y = 0.42;
keychainPivot.add(splitRing1);
const splitRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 10, 28), metalMat);
splitRing2.position.set(ringOrigin.x + 0.016, ringOrigin.y - 0.008, ringOrigin.z + 0.018);
splitRing2.rotation.y = 0.42;
keychainPivot.add(splitRing2);

// Helper: realistic alternating interlocking oval silver chain links
const ovalLinkGeo = new THREE.TorusGeometry(0.036, 0.010, 6, 12);
function buildInterlockingChain(parent, length, tiltX = 0) {
  const count = Math.max(2, Math.round(length / 0.056));
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const link = new THREE.Mesh(ovalLinkGeo, metalMat);
    link.scale.set(0.72, 1.25, 1.0);
    link.position.set(tiltX * u, -length * u, 0);
    link.rotation.y = (i % 2 === 0) ? 0.25 : Math.PI / 2 + 0.25;
    parent.add(link);
  }
}
function addBail(parent, y) {
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), metalMat);
  bail.position.set(0, y, 0);
  parent.add(bail);
}

// Charm 1: Detailed Sculpted Toadstool Mushroom (Lathe cap + cream underside gills + bulbous stem)
function makeMushroomCharm() {
  const g = new THREE.Group();
  addBail(g, 0.27);
  const capPts = [
    new THREE.Vector2(0.001, 0.26), new THREE.Vector2(0.11, 0.245),
    new THREE.Vector2(0.22, 0.19),  new THREE.Vector2(0.30, 0.10),
    new THREE.Vector2(0.325, 0.01), new THREE.Vector2(0.305, -0.04),
    new THREE.Vector2(0.18, -0.03),
  ];
  const cap = new THREE.Mesh(
    new THREE.LatheGeometry(capPts, 28),
    new THREE.MeshPhysicalMaterial({ color: 0xe33a26, roughness: 0.10, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.55 })
  );
  g.add(cap);
  const gillDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.295, 0.11, 0.06, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xf4e3be, roughness: 0.45 })
  );
  gillDisc.position.y = -0.05; g.add(gillDisc);
  const stemPts = [
    new THREE.Vector2(0.001, -0.34), new THREE.Vector2(0.115, -0.33),
    new THREE.Vector2(0.145, -0.24), new THREE.Vector2(0.12, -0.12),
    new THREE.Vector2(0.095, -0.04),
  ];
  const stem = new THREE.Mesh(
    new THREE.LatheGeometry(stemPts, 22),
    new THREE.MeshPhysicalMaterial({ color: 0xfaf0da, roughness: 0.24, clearcoat: 0.55 })
  );
  g.add(stem);
  const spotMat = new THREE.MeshPhysicalMaterial({ color: 0xfffcf4, roughness: 0.14, clearcoat: 0.8 });
  [
    [0.02, 0.17, 0.22], [0.21, 0.10, 0.19], [-0.19, 0.11, 0.19],
    [0.09, 0.21, -0.14], [-0.18, 0.14, -0.17], [0.24, 0.07, -0.12], [-0.04, 0.05, 0.28]
  ].forEach(([sx, sy, sz]) => {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), spotMat);
    sp.scale.set(1, 0.85, 1); sp.position.set(sx, sy, sz); cap.add(sp);
  });
  g.rotation.z = -0.22;
  return g;
}

// Charm 2: Sculpted Tapered Ruby Strawberry (Lathe heart-berry + 6-petal green crown + golden seeds)
function makeBerryCharm() {
  const g = new THREE.Group();
  addBail(g, 0.30);
  const berryPts = [
    new THREE.Vector2(0.001, -0.28), new THREE.Vector2(0.09, -0.24),
    new THREE.Vector2(0.19, -0.12),  new THREE.Vector2(0.245, 0.04),
    new THREE.Vector2(0.23, 0.17),   new THREE.Vector2(0.15, 0.24),
    new THREE.Vector2(0.001, 0.25),
  ];
  const berry = new THREE.Mesh(
    new THREE.LatheGeometry(berryPts, 26),
    new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.10, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.6 })
  );
  g.add(berry);
  const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x16a34a, roughness: 0.22, clearcoat: 0.6 });
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.20, 8), leafMat);
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.10, 0.22, Math.sin(a) * 0.10);
    leaf.rotation.z = -Math.cos(a) * 1.18; leaf.rotation.x = Math.sin(a) * 1.18;
    g.add(leaf);
  }
  const calyxStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.10, 10), leafMat);
  calyxStem.position.y = 0.26; g.add(calyxStem);
  const seedMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.32, metalness: 0.15 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399, y = -0.17 + (i / 15) * 0.32;
    const r = 0.245 * Math.cos((y - 0.05) * 3.1);
    if (r > 0.06) {
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), seedMat);
      seed.scale.set(0.8, 1.35, 0.8);
      seed.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      berry.add(seed);
    }
  }
  return g;
}

// Charm 3: Glossy Strawberry-Glazed Pink Donut (cake torus + wavy icing + candy sprinkles)
function makeDonutCharm() {
  const g = new THREE.Group();
  addBail(g, 0.35);
  g.add(new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.115, 20, 32),
    new THREE.MeshStandardMaterial({ color: 0xd99b5b, roughness: 0.58 })
  ));
  const icingMat = new THREE.MeshPhysicalMaterial({ color: 0xf472b6, roughness: 0.10, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.6 });
  const icing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.110, 20, 32), icingMat);
  icing.position.z = 0.030; icing.scale.set(1.01, 1.01, 0.85); g.add(icing);
  // Cute glossy glaze drips around outer rim
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), icingMat);
    drip.position.set(Math.cos(a) * 0.305, Math.sin(a) * 0.305, 0.042);
    g.add(drip);
  }
  const sprColors = [0xfef08a, 0x38bdf8, 0xffffff, 0x4ade80, 0xfb923c];
  const sprGeo = new THREE.CapsuleGeometry(0.015, 0.048, 4, 8);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.15, rad = 0.22 + (i % 2 ? 0.042 : -0.042);
    const sp = new THREE.Mesh(sprGeo, new THREE.MeshStandardMaterial({ color: sprColors[i % sprColors.length], roughness: 0.20 }));
    sp.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0.125);
    sp.rotation.z = a + 0.85;
    g.add(sp);
  }
  return g;
}

// Charm 4 (NEW!): Glossy Pastel Kawaii Star Enamel Charm
function makeStarCharm() {
  const g = new THREE.Group();
  addBail(g, 0.31);
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.30 : 0.145;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const starGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.07, bevelEnabled: true, bevelThickness: 0.065, bevelSize: 0.045, bevelSegments: 10, curveSegments: 16
  });
  starGeo.translate(0, 0, -0.035);
  const starMesh = new THREE.Mesh(
    starGeo,
    new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.10, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.65 })
  );
  g.add(starMesh);
  // Cute kawaii eyes & rosy cheeks
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  [-0.062, 0.062].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeMat);
    eye.position.set(ex, 0.02, 0.098); g.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), blushMat);
    cheek.scale.set(1.2, 0.75, 0.5); cheek.position.set(ex * 1.65, -0.025, 0.092); g.add(cheek);
  });
  return g;
}

const CHARM_BUILDERS = {
  mushroom: makeMushroomCharm,
  berry: makeBerryCharm,
  donut: makeDonutCharm,
  star: makeStarCharm,
};
const LS_CHARMS_KEY = 'pocket_pet_3d_charms_v1';
let activeCharms = ['mushroom', 'berry', 'donut'];
try {
  const saved = JSON.parse(localStorage.getItem(LS_CHARMS_KEY) || 'null');
  if (Array.isArray(saved)) activeCharms = saved.filter(id => CHARM_BUILDERS[id]).slice(0, 3);
} catch (e) {}

let activeCharmPivots = [];
const charmHolder = new THREE.Group();
keychainPivot.add(charmHolder);

// Non-overlapping staggered hanging slots for 1, 2, or 3 charms
const SLOT_PRESETS = {
  1: [{ dx: 0.12, dy: -0.08, dz: 0.04, len: 0.48, tiltX: 0.10, swayMul: 0.9 }],
  2: [
    { dx: 0.10, dy: -0.06, dz: 0.06,  len: 0.36, tiltX: 0.16, swayMul: 0.8 },
    { dx: 0.00, dy: -0.10, dz: -0.04, len: 0.88, tiltX: 0.04, swayMul: 1.1 },
  ],
  3: [
    { dx: 0.10, dy: -0.05, dz: 0.04,  len: 0.30, tiltX: 0.22, swayMul: 0.75 },
    { dx: 0.04, dy: -0.10, dz: -0.12, len: 0.78, tiltX: 0.16, swayMul: 0.95 },
    { dx: -0.02, dy: -0.10, dz: 0.14, len: 1.16, tiltX: -0.02, swayMul: 1.15 },
  ],
};

function rebuildCharms(persistToBackend = false) {
  while (charmHolder.children.length) charmHolder.remove(charmHolder.children[0]);
  activeCharmPivots = [];
  const enabled = activeCharms.length > 0;
  keychainPivot.visible = enabled;
  try { localStorage.setItem(LS_CHARMS_KEY, JSON.stringify(activeCharms)); } catch (e) {}
  if (persistToBackend) {
    runBackend('set_charms ' + (activeCharms.length ? activeCharms.join(',') : 'none'));
  }

  // Sync UI buttons
  const menuBtn = document.getElementById('charmMenuBtn');
  const offBtn = document.getElementById('charmOffBtn');
  if (menuBtn) {
    menuBtn.classList.toggle('active', enabled);
    menuBtn.classList.toggle('muted', !enabled);
  }
  if (offBtn) offBtn.classList.toggle('active', !enabled);
  document.querySelectorAll('[data-charm]').forEach((btn) => {
    const on = activeCharms.includes(btn.dataset.charm);
    btn.classList.toggle('active', on);
    btn.classList.toggle('muted', !on);
  });

  if (!enabled) { onResize(); return; }
  const slots = SLOT_PRESETS[activeCharms.length] || SLOT_PRESETS[3];
  activeCharms.forEach((cid, idx) => {
    const sl = slots[idx];
    const pivot = new THREE.Group();
    pivot.position.set(ringOrigin.x + sl.dx, ringOrigin.y + sl.dy, ringOrigin.z + sl.dz);
    buildInterlockingChain(pivot, sl.len, sl.tiltX);
    const pendantJoint = new THREE.Group();
    pendantJoint.position.set(sl.tiltX, -sl.len - 0.02, 0);
    const charmObj = CHARM_BUILDERS[cid]();
    charmObj.position.set(0, -0.20, 0);
    pendantJoint.add(charmObj);
    pivot.add(pendantJoint);
    pivot.userData = {
      swayMul: sl.swayMul,
      spinY: cid === 'donut' || cid === 'star',
      len: sl.len,
      angZ: 0, velZ: 0,
      angX: 0, velX: 0,
      pendantJoint,
      pAngZ: 0, pVelZ: 0,
      pAngX: 0, pVelX: 0,
      pYaw: 0, pYawVel: 0,
      phase: idx * 1.9 + 0.4
    };
    charmHolder.add(pivot);
    activeCharmPivots.push(pivot);
  });
  onResize();
}

document.getElementById('charmMenuBtn').addEventListener('click', () => {
  sfx('click');
  document.getElementById('charmTray').classList.toggle('open');
});
window._syncCharmsFromPet = (list) => {
  if (!Array.isArray(list)) return;
  const clean = list.filter(id => CHARM_BUILDERS[id]).slice(0, 3);
  if (JSON.stringify(clean) !== JSON.stringify(activeCharms)) {
    activeCharms = clean;
    rebuildCharms(false);
  }
};
if (S && S.pet && Array.isArray(S.pet.charms)) {
  activeCharms = S.pet.charms.filter(id => CHARM_BUILDERS[id]).slice(0, 3);
}

document.getElementById('charmOffBtn').addEventListener('click', () => {
  sfx('click');
  activeCharms = [];
  rebuildCharms(true);
});
document.querySelectorAll('[data-charm]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx('click');
    const id = btn.dataset.charm;
    const pos = activeCharms.indexOf(id);
    if (pos >= 0) {
      activeCharms.splice(pos, 1);
    } else {
      if (activeCharms.length >= 3) activeCharms.shift();
      activeCharms.push(id);
    }
    rebuildCharms(true);
    impulseCharms(0.24);
  });
});

let charmAngle = 0, charmVel = 0;
let charmPitch = 0, charmPitchVel = 0;
let prevRotY = 0, prevRotX = 0, prevAngVelY = 0, prevAngVelX = 0;
let prevCharmVel = 0, prevCharmPitchVel = 0;
function impulseCharms(force) {
  charmVel = Math.max(-4.5, Math.min(4.5, charmVel + force * 2.6));
  activeCharmPivots.forEach((pv, i) => {
    const ud = pv.userData;
    ud.velZ = Math.max(-5.5, Math.min(5.5, (ud.velZ || 0) + force * (3.2 + i * 1.1)));
    ud.velX = (ud.velX || 0) + (Math.random() - 0.5) * Math.abs(force) * 2.0;
    ud.pVelZ = (ud.pVelZ || 0) - force * (2.4 + i * 0.8);
    ud.pYawVel = (ud.pYawVel || 0) + (i % 2 === 0 ? 1 : -1) * force * 4.2;
  });
}


window.MochiModules && window.MochiModules.markLoaded('12-shells-bear-registry.js');
