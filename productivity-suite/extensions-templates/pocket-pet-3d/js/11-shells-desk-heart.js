// ============================================================
// Pocket Pet 3D — Mochi | Module: 11-shells-desk-heart.js
// 3D Shell Models: Máy Tính Bàn (desk_pc) & Trái Tim Pha Lê (crystal_heart)
// ============================================================
// ============================================================
// RETRO DESKTOP MINI-COMPUTER ("Máy Tính Bàn" — SHIQI-047)
// ============================================================
const deskPcGroup = new THREE.Group();
deskPcGroup.visible = false;
deviceGroup.add(deskPcGroup);

const DESK_SCR_X = 0.0, DESK_SCR_Y = 0.82, DESK_SCR_Z = 0.896, DESK_SCR_SCALE = 0.92;
const DESK_EAR_POS = { x: 2.18, y: 1.88, z: 0.28 };

const _built_desk_pc = safeBuildShell('desk_pc', () => {
  // Signature matte-gloss pastel sky-blue body (tinted by Màu sắc!)
  const deskBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec5e2, roughness: 0.26, metalness: 0.04,
    clearcoat: 0.65, clearcoatRoughness: 0.16, envMapIntensity: 1.15,
  });
  deskBodyMatRef = deskBodyMat;

  const deskCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5eee0, roughness: 0.30, metalness: 0.02,
    clearcoat: 0.45, clearcoatRoughness: 0.20, envMapIntensity: 1.05,
  });
  deskCreamMatRef = deskCreamMat;

  const deskChromeMat = new THREE.MeshStandardMaterial({
    color: 0xf0f4f8, metalness: 0.88, roughness: 0.12, envMapIntensity: 1.75,
  });
  const deskVentMat = new THREE.MeshStandardMaterial({
    color: 0x3b4858, roughness: 0.84, metalness: 0.08,
  });
  const deskDarkFootMat = new THREE.MeshStandardMaterial({
    color: 0x262930, roughness: 0.78, metalness: 0.08,
  });

  function applyBoxUVs(geo) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox, pos = geo.attributes.position, uv = geo.attributes.uv;
    const dx = Math.max(0.001, bb.max.x - bb.min.x), dy = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
    uv.needsUpdate = true;
  }

  // Exact concentric screen dimensions (uniform padding & concentric corner arcs on all 4 sides!)
  const sW = scrW * DESK_SCR_SCALE;
  const sH = scrH * DESK_SCR_SCALE;
  const sR = scrR * DESK_SCR_SCALE;

  // 1. Upper CRT Monitor Hood — exact +0.36 concentric padding around screen (bevelSize 0.12 -> R_eff = sR + 0.36)
  const hoodW = sW + 0.48, hoodH = sH + 0.48, hoodR = sR + 0.24;
  const hoodGeo = new THREE.ExtrudeGeometry(roundedRectShape(hoodW, hoodH, hoodR), {
    depth: 1.54, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.12, bevelSegments: 12, curveSegments: 32,
  });
  hoodGeo.translate(0, DESK_SCR_Y, -0.84);
  applyBoxUVs(hoodGeo);
  const hoodMesh = new THREE.Mesh(hoodGeo, deskBodyMat);
  hoodMesh.castShadow = true; hoodMesh.receiveShadow = true;
  deskPcGroup.add(hoodMesh);

  // Stepped narrower CRT rear housing (authentic compact desktop depth!)
  const rearGeo = new THREE.ExtrudeGeometry(roundedRectShape(3.56, 2.38, 0.42), {
    depth: 0.86, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.10, bevelSegments: 10, curveSegments: 24,
  });
  rearGeo.translate(0, DESK_SCR_Y + 0.04, -1.68);
  applyBoxUVs(rearGeo);
  const rearMesh = new THREE.Mesh(rearGeo, deskBodyMat);
  rearMesh.castShadow = true;
  deskPcGroup.add(rearMesh);

  // Top cooling vent louvers flush on monitor roof (hood top = DESK_SCR_Y + (hoodH + 0.24)/2 = 2.394)
  const hoodTopY = DESK_SCR_Y + (hoodH + 0.24) / 2;
  for (let i = 0; i < 11; i++) {
    const vx = -1.30 + i * 0.26;
    const vSlot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.72), deskVentMat);
    vSlot.position.set(vx, hoodTopY - 0.004, -0.42);
    deskPcGroup.add(vSlot);
  }

  // Top-left subtle tactile hardware buttons + cute yellow sticky note
  const topBtnGeo1 = new THREE.ExtrudeGeometry(roundedRectShape(0.46, 0.055, 0.026), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4 });
  const topBtn1 = new THREE.Mesh(topBtnGeo1, deskBodyMat);
  topBtn1.position.set(-0.96, hoodTopY + 0.002, 0.28);
  deskPcGroup.add(topBtn1);
  const topBtn2 = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(0.22, 0.055, 0.026), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4 }),
    deskBodyMat
  );
  topBtn2.position.set(-0.50, hoodTopY + 0.002, 0.28);
  deskPcGroup.add(topBtn2);

  // Cute tiny curled yellow sticky note on top-left corner
  const noteC = document.createElement('canvas');
  noteC.width = 128; noteC.height = 128;
  const ng = noteC.getContext('2d');
  ng.fillStyle = '#fef08a'; ng.fillRect(0, 0, 128, 128);
  ng.fillStyle = '#eab308'; ng.fillRect(0, 0, 128, 18);
  ng.fillStyle = '#475569'; ng.font = 'bold 26px monospace'; ng.textAlign = 'center';
  ng.fillText('16:20', 64, 62);
  ng.fillStyle = '#64748b'; ng.fillRect(22, 82, 84, 7); ng.fillRect(28, 98, 66, 7);
  const noteTex = new THREE.CanvasTexture(noteC); noteTex.colorSpace = THREE.SRGBColorSpace;
  const noteMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.60, 0.54),
    new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.65, side: THREE.DoubleSide })
  );
  noteMesh.position.set(-1.32, hoodTopY + 0.024, 0.22);
  noteMesh.rotation.x = -Math.PI / 2 + 0.04;
  noteMesh.rotation.z = 0.12;
  deskPcGroup.add(noteMesh);

  // Molded Top-Right Keychain Ear Loop (connects directly to real dangling charms!)
  const dEarShape = new THREE.Shape();
  dEarShape.absarc(0, 0, 0.34, 0, Math.PI * 2, false);
  const dEarHole = new THREE.Path();
  dEarHole.absarc(0, 0, 0.14, 0, Math.PI * 2, true);
  dEarShape.holes.push(dEarHole);
  const dEarGeo = new THREE.ExtrudeGeometry(dEarShape, {
    depth: 0.26, bevelEnabled: true, bevelThickness: 0.10, bevelSize: 0.08, bevelSegments: 8, curveSegments: 24,
  });
  dEarGeo.translate(0, 0, -0.13);
  const dEarMesh = new THREE.Mesh(dEarGeo, deskBodyMat);
  dEarMesh.position.set(DESK_EAR_POS.x, DESK_EAR_POS.y, DESK_EAR_POS.z);
  deskPcGroup.add(dEarMesh);

  // 2. Perfectly Concentric Cream Inner Surround + Gleaming Chrome Bezel
  // Cream Surround: bevelSize=0.020 -> outer eff = sW+0.38, sH+0.38, R_eff = sR+0.19
  const creamSurr = roundedRectShape(sW + 0.34, sH + 0.34, sR + 0.17);
  creamSurr.holes.push(roundedRectPath(sW + 0.156, sH + 0.156, sR + 0.078, true));
  const creamSurrMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(creamSurr, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.024, bevelSize: 0.020, bevelSegments: 8, curveSegments: 32 }),
    deskCreamMat
  );
  creamSurrMesh.position.set(DESK_SCR_X, DESK_SCR_Y, 0.858);
  deskPcGroup.add(creamSurrMesh);

  // Chrome Bezel: bevelSize=0.014 -> outer eff = sW+0.136, R_eff = sR+0.068; inner hole eff = sW-0.036, R_eff = sR-0.018
  const chromeRim = roundedRectShape(sW + 0.108, sH + 0.108, sR + 0.054);
  chromeRim.holes.push(roundedRectPath(sW - 0.008, sH - 0.008, sR - 0.004, true));
  const chromeRimMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(chromeRim, { depth: 0.040, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 8, curveSegments: 32 }),
    deskChromeMat
  );
  chromeRimMesh.position.set(DESK_SCR_X, DESK_SCR_Y, 0.876);
  deskPcGroup.add(chromeRimMesh);

  // 3. Lower Sloped Cream Control Deck — meets hood bottom (y = -0.7544) cleanly with ZERO overlap!
  // Hood effective width = hoodW + 0.24 = 4.3264 -> deckW + 2*0.12 = 4.3264 => deckW = hoodW
  const deckW = hoodW;
  const slopeShape = new THREE.Shape();
  slopeShape.moveTo(-0.40, -1.92);
  slopeShape.lineTo(1.92, -1.92);
  slopeShape.quadraticCurveTo(2.08, -1.92, 2.08, -1.76);
  slopeShape.lineTo(2.08, -1.64);
  slopeShape.quadraticCurveTo(2.08, -1.56, 1.96, -1.52);
  slopeShape.lineTo(0.68, -0.835);
  slopeShape.lineTo(-0.40, -0.835);
  slopeShape.closePath();

  const slopeGeo = new THREE.ExtrudeGeometry(slopeShape, {
    depth: deckW, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 8, curveSegments: 24,
  });
  slopeGeo.translate(0, 0, -deckW / 2);
  slopeGeo.rotateY(-Math.PI / 2);
  const slopeMesh = new THREE.Mesh(slopeGeo, deskCreamMat);
  slopeMesh.castShadow = true; slopeMesh.receiveShadow = true;
  deskPcGroup.add(slopeMesh);

  // Rear lower pastel-blue base housing behind the cream deck (top = -0.755, bottom = -1.995 -> flush!)
  const baseRearGeo = new THREE.ExtrudeGeometry(roundedRectShape(4.06, 1.04, 0.22), {
    depth: 1.38, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.10, bevelSegments: 8, curveSegments: 20,
  });
  baseRearGeo.translate(0, -1.375, -1.68);
  applyBoxUVs(baseRearGeo);
  const baseRearMesh = new THREE.Mesh(baseRearGeo, deskBodyMat);
  baseRearMesh.castShadow = true;
  deskPcGroup.add(baseRearMesh);

  // Subtle dark rubber underside foot pad
  const footMesh = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.09, 2.74), deskDarkFootMat);
  footMesh.position.set(0, -2.04, 0.18);
  deskPcGroup.add(footMesh);

  // 4 Vertical Recessed Vents on lower-right cream front lip (front face at z = 2.08 + 0.08 = 2.16)
  for (let vi = 0; vi < 4; vi++) {
    const lipVent = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(0.068, 0.22, 0.032), { depth: 0.02, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xb5aa92, roughness: 0.78 })
    );
    lipVent.position.set(1.16 + vi * 0.145, -1.75, 2.154);
    deskPcGroup.add(lipVent);
  }

  // 4. Sloped Control Surface Group (exact flush plane on beveled ramp (0.68,-0.835)->(1.96,-1.52) + normal*0.08)
  const dz = 1.28, dy = -0.685;
  const slopeLen = Math.hypot(dz, dy);
  const nZ = -dy / slopeLen, nY = dz / slopeLen;
  const slopeAngle = Math.atan2(dz, -dy); // ~1.0794 rad (~61.8 deg)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(
    0,
    (-0.835 + -1.52) / 2 + 0.08 * nY,
    (0.68 + 1.96) / 2 + 0.08 * nZ
  );
  deckGroup.rotation.x = -slopeAngle;
  deskPcGroup.add(deckGroup);

  // Tactile buttons — balanced 3-zone layout (Left 2x2 keys | Center MOCHI + Home pill | Right SHIQI-047 + 6 speaker slots)
  const deskBtnGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.42, 0.37, 0.14), {
    depth: 0.048, bevelEnabled: true, bevelThickness: 0.044, bevelSize: 0.034, bevelSegments: 7, curveSegments: 16,
  });
  const deskPillGeo = new THREE.ExtrudeGeometry(roundedRectShape(1.06, 0.28, 0.13), {
    depth: 0.046, bevelEnabled: true, bevelThickness: 0.040, bevelSize: 0.032, bevelSegments: 7, curveSegments: 16,
  });
  const deskSockGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.51, 0.46, 0.175), { depth: 0.012, bevelEnabled: false });
  const deskPillSockGeo = new THREE.ExtrudeGeometry(roundedRectShape(1.16, 0.37, 0.17), { depth: 0.012, bevelEnabled: false });
  const deskIconGeo = new THREE.PlaneGeometry(0.26, 0.26);
  const deskPillIconGeo = new THREE.PlaneGeometry(0.22, 0.22);

  const deskBtnDefs = [
    { id: 1,  x: -1.46, y:  0.22, hex: 0xeb6f54, icon: 'onigiri', isPill: false },
    { id: 6,  x: -0.88, y:  0.22, hex: 0xf2be42, icon: 'timer',   isPill: false },
    { id: 7,  x: -1.46, y: -0.25, hex: 0x38c9b0, icon: 'chat',    isPill: false },
    { id: 11, x: -0.88, y: -0.25, hex: 0x9e82f3, icon: 'apps',    isPill: false },
    { id: 4,  x:  0.10, y: -0.25, hex: 0x39414c, icon: 'home',    isPill: true  },
  ];

  deskBtnDefs.forEach((def) => {
    const sock = new THREE.Mesh(def.isPill ? deskPillSockGeo : deskSockGeo, socketMat);
    sock.position.set(def.x, def.y, 0.0);
    deckGroup.add(sock);

    const bGroup = new THREE.Group();
    const baseZ = 0.012;
    bGroup.position.set(def.x, def.y, baseZ);
    const bMat = new THREE.MeshPhysicalMaterial({
      color: def.hex, emissive: 0x000000, emissiveIntensity: 0.0,
      roughness: 0.48, metalness: 0.0, clearcoat: 0.30, clearcoatRoughness: 0.28,
    });
    const bMesh = new THREE.Mesh(def.isPill ? deskPillGeo : deskBtnGeo, bMat);
    bMesh.castShadow = true;
    bMesh.userData = { btnDef: def, btnGroup: bGroup, baseZ, shellMode: 'desk_pc' };
    bGroup.add(bMesh);

    const iMesh = new THREE.Mesh(
      def.isPill ? deskPillIconGeo : deskIconGeo,
      new THREE.MeshBasicMaterial({ map: makeIconTexture(def.icon), transparent: true, depthWrite: false })
    );
    iMesh.position.z = def.isPill ? 0.088 : 0.096;
    iMesh.userData = bMesh.userData;
    bGroup.add(iMesh);
    bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1, def, mat: bMat };
    deckGroup.add(bGroup);
    buttonMeshes.push(bMesh, iMesh);
    btnGroups.push(bGroup);
  });

  // Center-top: Pad-printed "MOCHI" wordmark + glowing status LED dot (aligned over Home pill)
  const dBrandC = document.createElement('canvas');
  dBrandC.width = 256; dBrandC.height = 64;
  const dbg = dBrandC.getContext('2d');
  dbg.fillStyle = '#7f7460'; dbg.font = '800 34px "Inter", system-ui, sans-serif';
  dbg.textAlign = 'left'; dbg.textBaseline = 'middle';
  dbg.fillText('MOCHI', 8, 34);
  const dBrandTex = new THREE.CanvasTexture(dBrandC); dBrandTex.colorSpace = THREE.SRGBColorSpace;
  const dBrandMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.17),
    new THREE.MeshBasicMaterial({ map: dBrandTex, transparent: true, depthWrite: false })
  );
  dBrandMesh.position.set(-0.08, 0.22, 0.015);
  deckGroup.add(dBrandMesh);

  const dLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.22 })
  );
  dLed.scale.set(1, 1, 0.45);
  dLed.position.set(0.50, 0.22, 0.015);
  deckGroup.add(dLed);

  // Right zone: Pad-printed "SHIQI-047" badge + 6 bold diagonal speaker grille slots
  const dCodeC = document.createElement('canvas');
  dCodeC.width = 256; dCodeC.height = 56;
  const dcg = dCodeC.getContext('2d');
  dcg.fillStyle = '#857a67'; dcg.font = '800 28px monospace';
  dcg.textAlign = 'right'; dcg.textBaseline = 'middle';
  dcg.fillText('SHIQI-047', 248, 28);
  const dCodeTex = new THREE.CanvasTexture(dCodeC); dCodeTex.colorSpace = THREE.SRGBColorSpace;
  const dCodeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.18),
    new THREE.MeshBasicMaterial({ map: dCodeTex, transparent: true, depthWrite: false })
  );
  dCodeMesh.position.set(1.34, 0.24, 0.015);
  deckGroup.add(dCodeMesh);

  const dSlotGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.064, 0.44, 0.032), { depth: 0.012, bevelEnabled: false });
  for (let si = 0; si < 6; si++) {
    const sl = new THREE.Mesh(dSlotGeo, deskVentMat);
    sl.position.set(0.96 + si * 0.155, -0.20, 0.010);
    sl.rotation.z = -0.46;
    deckGroup.add(sl);
  }
});

// ============================================================
// Y2K TRANSLUCENT CRYSTAL HEART ("Trái Tim Pha Lê") — Polished Studio Edition
// ============================================================
const crystalHeartGroup = new THREE.Group();
crystalHeartGroup.visible = false;
deviceGroup.add(crystalHeartGroup);

const HEART_SCR_X = 0.0, HEART_SCR_Y = 0.34, HEART_SCR_Z = 0.438, HEART_SCR_SCALE = 0.79;
const HEART_EAR_POS = { x: 2.02, y: 1.78, z: 0.0 };

const _built_crystal_heart = safeBuildShell('crystal_heart', () => {
  // Plump, balanced Y2K heart silhouette matching reference proportions (width ~4.68, height ~4.38 at scale 1.0)
  function makeHeartCurve(s, isPath) {
    const obj = isPath ? new THREE.Path() : new THREE.Shape();
    if (isPath) {
      obj.moveTo(-0.24 * s, -2.20 * s);
      obj.bezierCurveTo(-1.32 * s, -1.90 * s, -2.32 * s, -0.72 * s, -2.34 * s,  0.58 * s);
      obj.bezierCurveTo(-2.36 * s,  1.72 * s, -1.44 * s,  2.22 * s, -0.66 * s,  2.10 * s);
      obj.bezierCurveTo(-0.26 * s,  2.03 * s, -0.13 * s,  1.88 * s,  0.00 * s,  1.83 * s);
      obj.bezierCurveTo( 0.13 * s,  1.88 * s,  0.26 * s,  2.03 * s,  0.66 * s,  2.10 * s);
      obj.bezierCurveTo( 1.44 * s,  2.22 * s,  2.36 * s,  1.72 * s,  2.34 * s,  0.58 * s);
      obj.bezierCurveTo( 2.32 * s, -0.72 * s,  1.32 * s, -1.90 * s,  0.24 * s, -2.20 * s);
      obj.quadraticCurveTo(0.0, -2.29 * s, -0.24 * s, -2.20 * s);
    } else {
      obj.moveTo(-0.24 * s, -2.20 * s);
      obj.quadraticCurveTo(0.0, -2.29 * s, 0.24 * s, -2.20 * s);
      obj.bezierCurveTo( 1.32 * s, -1.90 * s,  2.32 * s, -0.72 * s,  2.34 * s,  0.58 * s);
      obj.bezierCurveTo( 2.36 * s,  1.72 * s,  1.44 * s,  2.22 * s,  0.66 * s,  2.10 * s);
      obj.bezierCurveTo( 0.26 * s,  2.03 * s,  0.13 * s,  1.88 * s,  0.00 * s,  1.83 * s);
      obj.bezierCurveTo(-0.13 * s,  1.88 * s, -0.26 * s,  2.03 * s, -0.66 * s,  2.10 * s);
      obj.bezierCurveTo(-1.44 * s,  2.22 * s, -2.36 * s,  1.72 * s, -2.34 * s,  0.58 * s);
      obj.bezierCurveTo(-2.32 * s, -0.72 * s, -1.32 * s, -1.90 * s, -0.24 * s, -2.20 * s);
    }
    return obj;
  }

  // Pre-sample inner pastel faceplate contour (scale 0.925 — slimmer crystal rim like reference!)
  const _outerHeartBasePts = makeHeartCurve(0.925, false).getSpacedPoints(180);

  // True geometric inward-normal inset path with G1-tangent-continuous bottom corners
  function makeHeartScreenContour(pad, isHole) {
    const insetDist = 0.205 - pad;
    const n = _outerHeartBasePts.length;
    const shifted = [];
    for (let i = 0; i < n; i++) {
      const pPrev = _outerHeartBasePts[(i - 2 + n) % n];
      const pNext = _outerHeartBasePts[(i + 2) % n];
      const tx = pNext.x - pPrev.x, ty = pNext.y - pPrev.y;
      const L = Math.hypot(tx, ty) || 1.0;
      shifted.push({ x: _outerHeartBasePts[i].x - insetDist * (ty / L), y: _outerHeartBasePts[i].y + insetDist * (tx / L) });
    }
    const bottomY = -0.76 - pad;
    const filletH = 0.20;
    const cutY = bottomY + filletH;
    let startIdx = 0;
    for (let i = 0; i < n; i++) {
      if (shifted[(i - 1 + n) % n].y < cutY && shifted[i].y >= cutY && shifted[i].x > 0) {
        startIdx = i; break;
      }
    }
    const arcPts = [];
    for (let k = 0; k < n; k++) {
      const p = shifted[(startIdx + k) % n];
      if (p.y < cutY && arcPts.length > 10) break;
      arcPts.push(p);
    }
    let sm = arcPts.map(p => ({ x: p.x, y: p.y }));
    for (let pass = 0; pass < 2; pass++) {
      const nxt = sm.map(p => ({ x: p.x, y: p.y }));
      for (let i = 1; i < sm.length - 1; i++) {
        nxt[i].x = sm[i - 1].x * 0.2 + sm[i].x * 0.6 + sm[i + 1].x * 0.2;
        nxt[i].y = sm[i - 1].y * 0.2 + sm[i].y * 0.6 + sm[i + 1].y * 0.2;
      }
      sm = nxt;
    }
    const pRight = sm[0], pRightNext = sm[Math.min(3, sm.length - 1)];
    const pLeft  = sm[sm.length - 1], pLeftPrev = sm[Math.max(0, sm.length - 4)];
    const rdx = pRight.x - pRightNext.x, rdy = pRight.y - pRightNext.y;
    const rT  = (Math.abs(rdy) > 1e-4) ? (bottomY - pRight.y) / rdy : 0;
    const rCornerX = pRight.x + rdx * rT;
    const ldx = pLeft.x - pLeftPrev.x, ldy = pLeft.y - pLeftPrev.y;
    const lT  = (Math.abs(ldy) > 1e-4) ? (bottomY - pLeft.y) / ldy : 0;
    const lCornerX = pLeft.x + ldx * lT;
    const filletW = 0.24;

    const obj = isHole ? new THREE.Path() : new THREE.Shape();
    if (isHole) {
      obj.moveTo(lCornerX + filletW, bottomY);
      obj.quadraticCurveTo(lCornerX, bottomY, pLeft.x, pLeft.y);
      for (let i = sm.length - 2; i >= 0; i--) obj.lineTo(sm[i].x, sm[i].y);
      obj.quadraticCurveTo(rCornerX, bottomY, rCornerX - filletW, bottomY);
      obj.lineTo(lCornerX + filletW, bottomY);
    } else {
      obj.moveTo(rCornerX - filletW, bottomY);
      obj.quadraticCurveTo(rCornerX, bottomY, pRight.x, pRight.y);
      for (let i = 1; i < sm.length; i++) obj.lineTo(sm[i].x, sm[i].y);
      obj.quadraticCurveTo(lCornerX, bottomY, lCornerX + filletW, bottomY);
      obj.lineTo(rCornerX - filletW, bottomY);
    }
    return obj;
  }

  function applyHeartUVs(geo) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox, pos = geo.attributes.position, uv = geo.attributes.uv;
    const dx = Math.max(0.001, bb.max.x - bb.min.x), dy = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
    uv.needsUpdate = true;
  }

  // Silky soft-touch powdery pastel baby-blue ABS (matches reference matte-satin finish!)
  const heartBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xb2d1ee, roughness: 0.36, metalness: 0.02,
    clearcoat: 0.28, clearcoatRoughness: 0.30, envMapIntensity: 1.05,
  });
  heartBodyMatRef = heartBodyMat;

  // Luminous clear periwinkle-ice polycarbonate crystal bumper (bright glossy acrylic, never muddy grey!)
  const heartCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2d8ff, emissive: 0x3b5ba0, emissiveIntensity: 0.22,
    roughness: 0.06, metalness: 0.04,
    transparent: true, opacity: 0.54, clearcoat: 1.0, clearcoatRoughness: 0.03,
    ior: 1.52, reflectivity: 0.92, envMapIntensity: 2.15, depthWrite: false,
  });
  heartCrystalMatRef = heartCrystalMat;

  // Delicate bright translucent internal polycarbonate ribs
  const heartRibMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f0ff, emissive: 0x5b7ec8, emissiveIntensity: 0.16,
    roughness: 0.14, metalness: 0.04,
    transparent: true, opacity: 0.58, clearcoat: 0.9, depthWrite: false,
  });

  const heartRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x18212e, roughness: 0.18, metalness: 0.12,
    clearcoat: 0.85, clearcoatRoughness: 0.08,
  });

  const heartVentMat = new THREE.MeshStandardMaterial({
    color: 0x263140, roughness: 0.82, metalness: 0.06,
  });

  // Subtle recessed contact-shadow socket matching the powdery pastel faceplate
  const heartSocketMat = new THREE.MeshStandardMaterial({
    color: 0x86a8c9, roughness: 0.65, metalness: 0.02,
  });
  heartSocketMatRef = heartSocketMat;

  // 1. Inner Solid Pastel Core (sits cleanly behind screenAssembly @ z=0.438)
  const coreGeo = new THREE.ExtrudeGeometry(makeHeartCurve(0.915, false), {
    depth: 0.68, bevelEnabled: true, bevelThickness: 0.10, bevelSize: 0.05, bevelSegments: 10, curveSegments: 52,
  });
  coreGeo.translate(0, 0, -0.38);
  applyHeartUVs(coreGeo);
  const coreMesh = new THREE.Mesh(coreGeo, heartBodyMat);
  coreMesh.castShadow = true; coreMesh.receiveShadow = true;
  crystalHeartGroup.add(coreMesh);

  // 2. Front Sculpted Pastel Faceplate WITH Inset Heart Screen Window (front surface at z = +0.523)
  const faceShape = makeHeartCurve(0.925, false);
  faceShape.holes.push(makeHeartScreenContour(0.022, true));
  const faceGeo = new THREE.ExtrudeGeometry(faceShape, {
    depth: 0.065, bevelEnabled: true, bevelThickness: 0.030, bevelSize: 0.032, bevelSegments: 10, curveSegments: 52,
  });
  faceGeo.translate(0, 0, 0.428);
  applyHeartUVs(faceGeo);
  const faceMesh = new THREE.Mesh(faceGeo, heartBodyMat);
  faceMesh.castShadow = true; faceMesh.receiveShadow = true;
  crystalHeartGroup.add(faceMesh);

  // 2b. Full Seamless Pitch-Black Heart Glass Backplane (#090f16, matches LCD border so ZERO shell color leaks!)
  const blackBackGeo = new THREE.ShapeGeometry(makeHeartScreenContour(0.055, false), 64);
  const blackBackMesh = new THREE.Mesh(
    blackBackGeo,
    new THREE.MeshBasicMaterial({ color: 0x090f16 })
  );
  blackBackMesh.position.set(0, 0, 0.428);
  crystalHeartGroup.add(blackBackMesh);

  // 2c. Full Heart-Shaped Protective Glass Cover (spans BOTH the active LCD and the entire black heart surround!)
  const heartGlassGeo = new THREE.ShapeGeometry(makeHeartScreenContour(0.016, false), 64);
  applyHeartUVs(heartGlassGeo);
  {
    const gPos = heartGlassGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const nx = gPos.getX(i) / 1.92;
      const ny = (gPos.getY(i) - 0.36) / 1.38;
      const r2 = Math.min(1.0, nx * nx * 0.72 + ny * ny * 0.72);
      gPos.setZ(i, Math.pow(1.0 - r2, 0.55) * 0.028);
    }
    heartGlassGeo.computeVertexNormals();
  }
  const heartGlassLensMesh = new THREE.Mesh(
    heartGlassGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0x060b14, transparent: true, opacity: 0.22,
      roughness: 0.05, metalness: 0.08, ior: 1.52, reflectivity: 0.90,
      clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.55, depthWrite: false,
    })
  );
  heartGlassLensMesh.position.set(0, 0, 0.464);
  heartGlassLensMesh.renderOrder = 3;
  crystalHeartGroup.add(heartGlassLensMesh);

  const glassC = document.createElement('canvas');
  glassC.width = 512; glassC.height = 512;
  const gg = glassC.getContext('2d');
  const gGrad = gg.createLinearGradient(40, 0, 380, 440);
  gGrad.addColorStop(0.00, 'rgba(255,255,255,0.28)');
  gGrad.addColorStop(0.16, 'rgba(255,255,255,0.13)');
  gGrad.addColorStop(0.32, 'rgba(255,255,255,0.03)');
  gGrad.addColorStop(0.55, 'rgba(255,255,255,0.00)');
  gGrad.addColorStop(0.76, 'rgba(210,235,255,0.04)');
  gGrad.addColorStop(1.00, 'rgba(220,242,255,0.11)');
  gg.fillStyle = gGrad;
  gg.fillRect(0, 0, 512, 512);
  gg.save();
  gg.translate(220, 180);
  gg.rotate(-0.55);
  const band = gg.createLinearGradient(0, -56, 0, 56);
  band.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  band.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  band.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  gg.fillStyle = band;
  gg.fillRect(-360, -56, 720, 112);
  gg.restore();
  const glassTex = new THREE.CanvasTexture(glassC);
  const heartGlassMesh = new THREE.Mesh(
    heartGlassGeo,
    new THREE.MeshBasicMaterial({
      map: glassTex, transparent: true, opacity: 0.80,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  heartGlassMesh.position.set(0, 0, 0.468);
  heartGlassMesh.renderOrder = 4;
  crystalHeartGroup.add(heartGlassMesh);

  // 3. Slim Recessed Dark Glossy Inner Screen Collar
  const rimShape = makeHeartScreenContour(0.046, false);
  rimShape.holes.push(makeHeartScreenContour(-0.005, true));
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.052, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010, bevelSegments: 6, curveSegments: 48,
  });
  rimGeo.translate(0, 0, 0.424);
  const rimMesh = new THREE.Mesh(rimGeo, heartRimMat);
  crystalHeartGroup.add(rimMesh);

  // 4. Sleek Outer Translucent Crystal Bumper WITH Compact Molded Keychain Ear Tab (single unified mesh!)
  const _cPts = makeHeartCurve(1.005, false).getSpacedPoints(220);
  const _ex = HEART_EAR_POS.x, _ey = HEART_EAR_POS.y, _er = 0.31;
  const _inEar = _cPts.map(p => Math.hypot(p.x - _ex, p.y - _ey) < _er);
  let _iEnter = -1, _iExit = -1;
  for (let i = 0; i < _cPts.length; i++) {
    const prev = _inEar[(i - 1 + _cPts.length) % _cPts.length];
    const curr = _inEar[i];
    if (!prev && curr && _cPts[i].x > 1.2 && _cPts[i].y > 1.0) _iEnter = i;
    if (prev && !curr && _cPts[i].x > 1.2 && _cPts[i].y > 1.0) _iExit = i;
  }
  const crystalOuter = new THREE.Shape();
  if (_iEnter !== -1 && _iExit !== -1) {
    const _pEnter = _cPts[_iEnter];
    const _pExit  = _cPts[_iExit];
    const _aStart = Math.atan2(_pEnter.y - _ey, _pEnter.x - _ex);
    let _aEnd = Math.atan2(_pExit.y - _ey, _pExit.x - _ex);
    if (_aEnd <= _aStart) _aEnd += Math.PI * 2;
    crystalOuter.moveTo(_pExit.x, _pExit.y);
    let idx = (_iExit + 1) % _cPts.length;
    let guard = 0;
    while (idx !== _iEnter && guard++ < _cPts.length) {
      crystalOuter.lineTo(_cPts[idx].x, _cPts[idx].y);
      idx = (idx + 1) % _cPts.length;
    }
    crystalOuter.lineTo(_pEnter.x, _pEnter.y);
    const _arcSteps = 22;
    for (let k = 1; k <= _arcSteps; k++) {
      const ang = _aStart + (_aEnd - _aStart) * (k / _arcSteps);
      crystalOuter.lineTo(_ex + _er * Math.cos(ang), _ey + _er * Math.sin(ang));
    }
    crystalOuter.closePath();
  } else {
    _cPts.forEach((p, idx) => idx === 0 ? crystalOuter.moveTo(p.x, p.y) : crystalOuter.lineTo(p.x, p.y));
    crystalOuter.closePath();
  }
  crystalOuter.holes.push(makeHeartCurve(0.905, true));
  const _earHolePath = new THREE.Path();
  _earHolePath.absarc(_ex + 0.03, _ey + 0.03, 0.125, 0, Math.PI * 2, true);
  crystalOuter.holes.push(_earHolePath);

  const crystalGeo = new THREE.ExtrudeGeometry(crystalOuter, {
    depth: 0.80, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.085, bevelSegments: 12, curveSegments: 52,
  });
  crystalGeo.translate(0, 0, -0.42);
  const crystalMesh = new THREE.Mesh(crystalGeo, heartCrystalMat);
  crystalMesh.renderOrder = 2;
  crystalHeartGroup.add(crystalMesh);

  // Translucent Crystal Back Cover Dome
  const crystalBackGeo = new THREE.ExtrudeGeometry(makeHeartCurve(0.970, false), {
    depth: 0.06, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.055, bevelSegments: 8, curveSegments: 44,
  });
  crystalBackGeo.translate(0, 0, -0.54);
  const crystalBackMesh = new THREE.Mesh(crystalBackGeo, heartCrystalMat);
  crystalBackMesh.renderOrder = 2;
  crystalHeartGroup.add(crystalBackMesh);

  // 16 Slim, Crisp Internal Stiffening Ribs inside the translucent polycarbonate bumper
  const innerPts = makeHeartCurve(0.922, false).getSpacedPoints(16);
  const outerPts = makeHeartCurve(1.008, false).getSpacedPoints(16);
  for (let ri = 0; ri < 16; ri++) {
    const p0 = innerPts[ri], p1 = outerPts[ri];
    const mx = (p0.x + p1.x) * 0.5, my = (p0.y + p1.y) * 0.5;
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(len * 0.90, 0.030, 0.58), heartRibMat);
    rib.position.set(mx, my, -0.02);
    rib.rotation.z = ang;
    rib.renderOrder = 1;
    crystalHeartGroup.add(rib);
  }

  // 5. Front Controls on Silky Pastel Faceplate (exact reference spacing & soft-touch materials!)
  // Delicate "• MOCHI •" brand mark cleanly centered between screen bottom (-0.76) and key row (-0.99)
  const hBrandC = document.createElement('canvas');
  hBrandC.width = 256; hBrandC.height = 48;
  const hbg = hBrandC.getContext('2d');
  hbg.fillStyle = '#5e7a96'; hbg.font = '800 26px "Inter", system-ui, sans-serif';
  hbg.textAlign = 'center'; hbg.textBaseline = 'middle';
  hbg.fillText('MOCHI', 128, 25);
  const hBrandTex = new THREE.CanvasTexture(hBrandC); hBrandTex.colorSpace = THREE.SRGBColorSpace;
  const hBrandMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.105),
    new THREE.MeshBasicMaterial({ map: hBrandTex, transparent: true, depthWrite: false })
  );
  hBrandMesh.position.set(0.0, -0.885, 0.527);
  crystalHeartGroup.add(hBrandMesh);

  const dotGeo = new THREE.SphereGeometry(0.026, 12, 10);
  const dotMat = new THREE.MeshStandardMaterial({ color: 0x7693b0, roughness: 0.45, metalness: 0.08 });
  [-0.36, 0.36].forEach(dx => {
    const d = new THREE.Mesh(dotGeo, dotMat);
    d.scale.set(1, 1, 0.45);
    d.position.set(dx, -0.885, 0.524);
    crystalHeartGroup.add(d);
  });

  // Tight, clean 4-key pastel soft-touch row + sleek charcoal Home pill (matches reference!)
  const hBtnGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.35, 0.33, 0.115), {
    depth: 0.040, bevelEnabled: true, bevelThickness: 0.036, bevelSize: 0.026, bevelSegments: 7, curveSegments: 16,
  });
  const hPillGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.84, 0.21, 0.105), {
    depth: 0.038, bevelEnabled: true, bevelThickness: 0.034, bevelSize: 0.024, bevelSegments: 7, curveSegments: 16,
  });
  // Tight recessed contact seam (just +0.022 around each keycap!)
  const hSockGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.42, 0.40, 0.145), { depth: 0.010, bevelEnabled: false });
  const hPillSockGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.91, 0.28, 0.135), { depth: 0.010, bevelEnabled: false });
  const hIconGeo = new THREE.PlaneGeometry(0.215, 0.215);
  const hPillIconGeo = new THREE.PlaneGeometry(0.185, 0.185);

  const heartBtnDefs = [
    { id: 1,  x: -0.765, y: -1.21, hex: 0xf4867e, icon: 'onigiri', isPill: false },
    { id: 6,  x: -0.255, y: -1.21, hex: 0xf7d868, icon: 'timer',   isPill: false },
    { id: 7,  x:  0.255, y: -1.21, hex: 0x7cdab8, icon: 'chat',    isPill: false },
    { id: 11, x:  0.765, y: -1.21, hex: 0xb497f2, icon: 'apps',    isPill: false },
    { id: 4,  x:  0.000, y: -1.58, hex: 0x3b424c, icon: 'home',    isPill: true  },
  ];

  heartBtnDefs.forEach((def) => {
    const sock = new THREE.Mesh(def.isPill ? hPillSockGeo : hSockGeo, heartSocketMat);
    sock.position.set(def.x, def.y, 0.516);
    crystalHeartGroup.add(sock);

    const bGroup = new THREE.Group();
    const baseZ = 0.542;
    bGroup.position.set(def.x, def.y, baseZ);
    // Silky matte soft-touch silicone/ABS keycap material matching reference
    const bMat = new THREE.MeshPhysicalMaterial({
      color: def.hex, emissive: 0x000000, emissiveIntensity: 0.0,
      roughness: def.isPill ? 0.48 : 0.42, metalness: 0.0,
      clearcoat: def.isPill ? 0.18 : 0.24, clearcoatRoughness: 0.34,
    });
    const bMesh = new THREE.Mesh(def.isPill ? hPillGeo : hBtnGeo, bMat);
    bMesh.castShadow = true;
    bMesh.userData = { btnDef: def, btnGroup: bGroup, baseZ, shellMode: 'crystal_heart' };
    bGroup.add(bMesh);

    const iMesh = new THREE.Mesh(
      def.isPill ? hPillIconGeo : hIconGeo,
      new THREE.MeshBasicMaterial({ map: makeIconTexture(def.icon), transparent: true, depthWrite: false })
    );
    iMesh.position.z = def.isPill ? 0.078 : 0.084;
    iMesh.userData = bMesh.userData;
    bGroup.add(iMesh);
    bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1, def, mat: bMat };
    crystalHeartGroup.add(bGroup);
    buttonMeshes.push(bMesh, iMesh);
    btnGroups.push(bGroup);
  });

  // 5 Crisp Diagonal Speaker Grille Slots nestled cleanly below Home pill
  const hSlotGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.042, 0.195, 0.021), { depth: 0.012, bevelEnabled: false });
  for (let si = 0; si < 5; si++) {
    const sl = new THREE.Mesh(hSlotGeo, heartVentMat);
    sl.position.set(-0.24 + si * 0.12, -1.875, 0.522);
    sl.rotation.z = -0.40;
    crystalHeartGroup.add(sl);
  }
});


window.MochiModules && window.MochiModules.markLoaded('11-shells-desk-heart.js');
