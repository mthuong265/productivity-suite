// ============================================================
// Pocket Pet 3D — Mochi | Module: 10-shells-retro-tv.js
// 3D Shell Models: Máy Retro (retro_pro) & TV Cổ Điển (crt_tv)
// ============================================================
// ============================================================
// RETRO STUDIO VERTICAL 3D CONSOLE (Full Hardware Relayout!)
// ============================================================
const retroHardwareGroup = new THREE.Group();
retroHardwareGroup.visible = false;
deviceGroup.add(retroHardwareGroup);

let retroSmileyKnob = null, retroBodyMatRef = null, tvBodyMatRef = null, deskBodyMatRef = null, deskCreamMatRef = null, heartBodyMatRef = null, heartCrystalMatRef = null, heartSocketMatRef = null, bearBodyMatRef = null, bearCrystalMatRef = null, bearSocketMatRef = null, bearInnerEarMatRef = null;
let retroKnobTargetRot = 0;

const _built_retro_pro = safeBuildShell('retro_pro', () => {
  const rW = 3.92, rH = 5.06, rRad = 0.26;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f85a6, roughness: 0.34, metalness: 0.28, clearcoat: 0.35, clearcoatRoughness: 0.28
  });
  retroBodyMatRef = bodyMat;
  const faceCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1e7de, roughness: 0.30, metalness: 0.04, clearcoat: 0.42, clearcoatRoughness: 0.22
  });
  const darkBezelMat = new THREE.MeshPhysicalMaterial({
    color: 0x171c24, roughness: 0.26, metalness: 0.14, clearcoat: 0.65, clearcoatRoughness: 0.14
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5ebf2, metalness: 0.88, roughness: 0.18, envMapIntensity: 1.5
  });
  const darkSlotMat = new THREE.MeshBasicMaterial({ color: 0x1e2530 });

  // 1. Mid metallic slate-blue perimeter chassis
  const midGeo = new THREE.ExtrudeGeometry(roundedRectShape(rW, rH, rRad), {
    depth: 0.48, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 6, curveSegments: 24
  });
  midGeo.translate(0, 0, -0.24);
  const midMesh = new THREE.Mesh(midGeo, bodyMat);
  midMesh.castShadow = true; midMesh.receiveShadow = true;
  retroHardwareGroup.add(midMesh);

  // 2. Sculpted warm blush-cream front faceplate & backplate
  const fpGeo = new THREE.ExtrudeGeometry(roundedRectShape(rW - 0.04, rH - 0.04, rRad - 0.02), {
    depth: 0.09, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.045, bevelSegments: 8, curveSegments: 24
  });
  const frontFp = new THREE.Mesh(fpGeo, faceCreamMat);
  frontFp.position.z = 0.22;
  frontFp.castShadow = true; frontFp.receiveShadow = true;
  retroHardwareGroup.add(frontFp);

  const backFp = new THREE.Mesh(fpGeo, faceCreamMat);
  backFp.position.z = -0.32;
  retroHardwareGroup.add(backFp);

  // 3. Recessed dark charcoal screen bezel (upper half, matches screenAssembly @ y=0.90, scale=0.84)
  const bezW = 3.44, bezH = 2.42, bezR = 0.24;
  const bezShape = roundedRectShape(bezW, bezH, bezR);
  const bezGeo = new THREE.ExtrudeGeometry(bezShape, {
    depth: 0.026, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 5, curveSegments: 24
  });
  const bezMesh = new THREE.Mesh(bezGeo, darkBezelMat);
  bezMesh.position.set(0, 0.88, 0.338);
  retroHardwareGroup.add(bezMesh);

  // Subtle "MOCHI STUDIO 2026" caption along bottom-right of dark bezel chin
  const capC = document.createElement('canvas');
  capC.width = 512; capC.height = 48;
  const capG = capC.getContext('2d');
  capG.fillStyle = '#d1d5db';
  capG.font = '700 20px "Inter", monospace';
  capG.textAlign = 'right';
  capG.fillText('MOCHI STUDIO 2026', 496, 30);
  const capTex = new THREE.CanvasTexture(capC);
  capTex.colorSpace = THREE.SRGBColorSpace;
  const capMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.26, 0.20),
    new THREE.MeshBasicMaterial({ map: capTex, transparent: true, depthWrite: false })
  );
  capMesh.position.set(0, -0.21, 0.384);
  retroHardwareGroup.add(capMesh);

  // 4. Four corner Phillips-head silver screws
  [[-1.68, 2.26], [1.68, 2.26], [-1.68, -2.26], [1.68, -2.26]].forEach(([sx, sy]) => {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.024, 20), chromeMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, sy, 0.358);
    retroHardwareGroup.add(rim);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.022, 0.014), darkSlotMat);
    s1.position.set(sx, sy, 0.372);
    retroHardwareGroup.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.10, 0.014), darkSlotMat);
    s2.position.set(sx, sy, 0.372);
    retroHardwareGroup.add(s2);
  });

  // Interactive Retro Button helper (all 12 functions mapped onto real tactile hardware!)
  function addRetroButton(id, x, y, baseZ, mat, meshBuilder, isKnob = false) {
    const g = new THREE.Group();
    g.position.set(x, y, baseZ);
    const hitMesh = meshBuilder(g, mat);
    hitMesh.userData = { btnDef: { id }, btnGroup: g, baseZ, shellMode: 'retro', isKnob };
    g.userData = { baseZ, targetZ: baseZ, targetScale: 1, def: { id }, mat, isKnob };
    retroHardwareGroup.add(g);
    buttonMeshes.push(hitMesh);
    btnGroups.push(g);
    return g;
  }

  // 5. Top-right corner metallic lanyard loop + copper collar (positioned outside right edge so charms never clip!)
  const loopAnchor = new THREE.Group();
  loopAnchor.position.set(1.94, 2.38, 0.06);
  loopAnchor.rotation.z = -0.68;
  const triCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: 0xb47b56, metalness: 0.45, roughness: 0.38 })
  );
  triCollar.position.set(0, 0.04, 0);
  loopAnchor.add(triCollar);
  const triLoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 10, 3), chromeMat);
  triLoop.position.set(0, 0.20, 0);
  triLoop.rotation.z = Math.PI / 6;
  loopAnchor.add(triLoop);
  retroHardwareGroup.add(loopAnchor);

  // 6. Right-edge cobalt-blue Memory Card (clickable -> id=10 Đổi phông nền)
  const sdGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.42, 1.02, 0.07), {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4
  });
  sdGeo.translate(0, 0, -0.06);
  const sdMat = new THREE.MeshPhysicalMaterial({ color: 0x3b5bfd, roughness: 0.30, clearcoat: 0.35 });
  addRetroButton(10, 2.04, 1.04, 0.02, sdMat, (g, m) => {
    const sdMesh = new THREE.Mesh(sdGeo, m);
    g.add(sdMesh);
    const sdLbl = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.68, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    sdLbl.position.set(0.03, 0, 0);
    g.add(sdLbl);
    return sdMesh;
  });

  // 7. Left-edge hardware: top power slider (id=4 Ngủ/Home), 9 vents, knurled dial wheel (id=12 Chụp ảnh), magenta pill
  const swHouse = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.18), darkSlotMat);
  swHouse.position.set(-1.98, 1.72, 0.04);
  retroHardwareGroup.add(swHouse);
  const swMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
  addRetroButton(4, -2.00, 1.76, 0.04, swMat, (g, m) => {
    const nub = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.18), m);
    g.add(nub);
    return nub;
  });

  for (let vi = 0; vi < 9; vi++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.042, 0.24), darkSlotMat);
    vent.position.set(-1.98, 1.12 - vi * 0.105, 0.06);
    retroHardwareGroup.add(vent);
  }

  // Knurled side dial wheel (clickable -> id=12 Chụp ảnh)
  const wheelMat = chromeMat.clone();
  addRetroButton(12, -2.08, -0.46, 0.06, wheelMat, (g, m) => {
    const wheelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.24, 24), m);
    wheelCore.rotation.z = Math.PI / 2;
    g.add(wheelCore);
    for (let ri = 0; ri < 14; ri++) {
      const ang = (ri / 14) * Math.PI * 2;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.04), darkSlotMat);
      ridge.position.set(0, Math.cos(ang) * 0.235, Math.sin(ang) * 0.235);
      ridge.rotation.x = ang;
      g.add(ridge);
    }
    return wheelCore;
  });

  // Left magenta pill button (clickable -> id=9 Tùy chỉnh ngoại hình) & dot button (clickable -> id=3 Tắm & Lau kính)
  const pinkMat1 = new THREE.MeshStandardMaterial({ color: 0xc0266d, roughness: 0.32 });
  addRetroButton(9, -1.99, -1.22, 0.04, pinkMat1, (g, m) => {
    const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 6, 12), m);
    g.add(pill);
    return pill;
  });
  const pinkMat2 = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.32 });
  addRetroButton(3, -1.99, -1.68, 0.04, pinkMat2, (g, m) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), m);
    g.add(dot);
    return dot;
  });

  const usbPort = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.14), darkSlotMat);
  usbPort.position.set(0.42, -2.54, 0.0);
  retroHardwareGroup.add(usbPort);

  // 9. Front decals & pill buttons: "Play" sticker, Center white LED pill (id=6 Task & Pomodoro), Bottom badge (id=8 Nhiệm vụ & Chỉ số)
  const playC = document.createElement('canvas');
  playC.width = 256; playC.height = 128;
  const pg = playC.getContext('2d');
  pg.font = '900 72px "Inter", "Segoe UI", sans-serif';
  pg.textAlign = 'center'; pg.textBaseline = 'middle';
  pg.lineJoin = 'round';
  pg.lineWidth = 20; pg.strokeStyle = '#ffffff'; pg.strokeText('Play', 128, 66);
  pg.lineWidth = 6; pg.strokeStyle = '#d9778b'; pg.strokeText('Play', 128, 66);
  pg.fillStyle = '#f8e6ea'; pg.fillText('Play', 128, 66);
  const playTex = new THREE.CanvasTexture(playC);
  playTex.colorSpace = THREE.SRGBColorSpace;
  const playSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.53),
    new THREE.MeshBasicMaterial({ map: playTex, transparent: true, depthWrite: false })
  );
  playSticker.position.set(-1.12, -0.60, 0.376);
  playSticker.rotation.z = 0.28;
  retroHardwareGroup.add(playSticker);

  const ledMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.2 });
  addRetroButton(6, 0, -0.50, 0.356, ledMat, (g, m) => {
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(0.80, 0.18, 0.09), { depth: 0.032, bevelEnabled: false }),
      m
    );
    g.add(mesh);
    return mesh;
  });

  const badgeMat = faceCreamMat.clone();
  addRetroButton(8, 0, -2.14, 0.358, badgeMat, (g, m) => {
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(0.92, 0.24, 0.11), {
        depth: 0.028, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 3
      }),
      m
    );
    g.add(mesh);
    return mesh;
  });

  // 10. Sky-blue 4-petal X-flower button (id=11 Shop, Aura & Vỏ 3D)
  const skyMat = new THREE.MeshPhysicalMaterial({ color: 0xb9e5fb, roughness: 0.26, clearcoat: 0.55 });
  addRetroButton(11, 1.16, -0.62, 0.362, skyMat, (g, m) => {
    const p1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), m);
    p1.rotation.z = Math.PI / 4;
    const p2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), m);
    p2.rotation.z = -Math.PI / 4;
    g.add(p1, p2);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 16), new THREE.MeshBasicMaterial({ visible: false }));
    hit.rotation.x = Math.PI / 2;
    g.add(hit);
    return hit;
  });

  // 3 Chunky Glossy Round Arcade Buttons: Blue (Games=5), Yellow (Feed=1), Red (Chat=7)
  const arcadeDefs = [
    { id: 5, x: -1.04, hex: 0x2563eb },
    { id: 1, x: -0.44, hex: 0xfacc15 },
    { id: 7, x:  0.16, hex: 0xef4444 },
  ];
  arcadeDefs.forEach((ad) => {
    const aMat = new THREE.MeshPhysicalMaterial({
      color: ad.hex, roughness: 0.18, metalness: 0.04, clearcoat: 0.92, clearcoatRoughness: 0.08
    });
    addRetroButton(ad.id, ad.x, -1.26, 0.365, aMat, (g, m) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.265, 0.20, 28), m);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.z = 0.08;
      cyl.castShadow = true;
      g.add(cyl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 12, 24), m);
      rim.position.z = 0.175;
      g.add(rim);
      return cyl;
    });
  });

  // Signature Oversized Cylindrical Rotary Knob with Yellow Smiley Face (Pet/Happy id=2 + spin!)
  const smC = document.createElement('canvas');
  smC.width = 256; smC.height = 256;
  const sg = smC.getContext('2d');
  sg.fillStyle = '#ffffff'; sg.beginPath(); sg.arc(128, 128, 124, 0, Math.PI * 2); sg.fill();
  sg.fillStyle = '#facc15'; sg.beginPath(); sg.arc(128, 128, 108, 0, Math.PI * 2); sg.fill();
  sg.strokeStyle = '#1e293b'; sg.lineWidth = 8;
  sg.beginPath(); sg.arc(128, 128, 106, 0, Math.PI * 2); sg.stroke();
  sg.fillStyle = '#1e293b';
  sg.beginPath(); sg.arc(98, 106, 8, 0, Math.PI * 2); sg.fill();
  sg.beginPath(); sg.arc(158, 106, 8, 0, Math.PI * 2); sg.fill();
  sg.lineWidth = 8; sg.lineCap = 'round';
  sg.beginPath(); sg.arc(128, 122, 42, 0.22 * Math.PI, 0.78 * Math.PI); sg.stroke();
  const smTex = new THREE.CanvasTexture(smC);
  smTex.colorSpace = THREE.SRGBColorSpace;

  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc7, metalness: 0.72, roughness: 0.26, envMapIntensity: 1.4
  });
  retroSmileyKnob = addRetroButton(2, 1.16, -1.42, 0.365, knobMat, (g, m) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.50, 0.38, 36), m);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.18;
    body.castShadow = true;
    g.add(body);
    const blackRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.455, 0.032, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 })
    );
    blackRim.position.z = 0.372;
    g.add(blackRim);
    const cap = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 36),
      new THREE.MeshBasicMaterial({ map: smTex })
    );
    cap.position.z = 0.380;
    g.add(cap);
    return body;
  }, true);
});

// ============================================================
// RETRO CHROME CRT TV (Auto-swaps when screen === 'mini_tv')
// ============================================================
const retroTvGroup = new THREE.Group();
retroTvGroup.visible = false;
deviceGroup.add(retroTvGroup);
let isTvModelActive = false;
const tvKnobMeshes = [];

const TV_SCR_X = -0.58, TV_SCR_Y = 0.16, TV_SCR_Z = 0.892, TV_SCR_SCALE = 0.94;
const _built_crt_tv = safeBuildShell('crt_tv', () => {
  const tvChromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6ecf2, metalness: 0.94, roughness: 0.11,
    clearcoat: 0.92, clearcoatRoughness: 0.05, envMapIntensity: 1.72,
  });
  const tvBrushedMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd3dc, metalness: 0.84, roughness: 0.24,
    clearcoat: 0.72, clearcoatRoughness: 0.12, envMapIntensity: 1.40,
  });
  tvBodyMatRef = tvBrushedMat;
  const tvDarkPanelMat = new THREE.MeshStandardMaterial({
    color: 0x262b33, metalness: 0.50, roughness: 0.44, envMapIntensity: 0.95,
  });
  const tvDeepMaskMat = new THREE.MeshStandardMaterial({
    color: 0x101318, metalness: 0.28, roughness: 0.58,
  });
  const tvAccentDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b424d, metalness: 0.65, roughness: 0.30,
  });

  // 1. Main Rounded Chrome TV Housing
  const tvBodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(5.40, 3.44, 0.52), {
    depth: 1.15, bevelEnabled: true, bevelThickness: 0.24, bevelSize: 0.16, bevelSegments: 14, curveSegments: 30,
  });
  tvBodyGeo.translate(0, 0.02, -0.55);
  const tvBodyMesh = new THREE.Mesh(tvBodyGeo, tvBrushedMat);
  tvBodyMesh.castShadow = true; tvBodyMesh.receiveShadow = true;
  retroTvGroup.add(tvBodyMesh);

  // Rear tapered CRT cabinet bulge (authentic depth when rotating in 3D)
  const rearGeo = new THREE.ExtrudeGeometry(roundedRectShape(4.35, 2.75, 0.42), {
    depth: 0.82, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.18, bevelSegments: 10, curveSegments: 24,
  });
  rearGeo.translate(0, 0.06, -1.42);
  const rearMesh = new THREE.Mesh(rearGeo, tvAccentDarkMat);
  retroTvGroup.add(rearMesh);

  // Underside dark plinth strip
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.16, 1.24), tvDeepMaskMat);
  plinth.position.set(0, -1.86, -0.05);
  retroTvGroup.add(plinth);

  // Two short angled tapered chrome legs
  const legGeo = new THREE.CylinderGeometry(0.115, 0.062, 0.46, 20);
  const footGeo = new THREE.CylinderGeometry(0.065, 0.070, 0.05, 16);
  [-1, 1].forEach((side) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 2.12, -1.84, 0.18);
    legPivot.rotation.z = side * 0.28;
    const leg = new THREE.Mesh(legGeo, tvChromeMat);
    leg.position.y = -0.14;
    legPivot.add(leg);
    const foot = new THREE.Mesh(footGeo, tvDeepMaskMat);
    foot.position.y = -0.37;
    legPivot.add(foot);
    retroTvGroup.add(legPivot);
  });

  // 2. V-Shaped Rabbit-Ear Telescoping Chrome Antennas + Dome Base
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    tvChromeMat
  );
  dome.scale.set(1.18, 0.68, 0.92);
  dome.position.set(0, 1.84, -0.02);
  retroTvGroup.add(dome);

  [-1, 1].forEach((side) => {
    const antGroup = new THREE.Group();
    antGroup.position.set(side * 0.14, 1.96, -0.02);
    antGroup.rotation.z = side * -0.68;
    // Thick lower sleeve
    const rod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.86, 14), tvChromeMat);
    rod1.position.y = 0.42;
    antGroup.add(rod1);
    // Thinner upper telescoping rod
    const rod2 = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.024, 0.92, 12), tvChromeMat);
    rod2.position.y = 1.24;
    antGroup.add(rod2);
    // Gleaming chrome ball tip
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), tvChromeMat);
    tip.position.y = 1.72;
    antGroup.add(tip);
    retroTvGroup.add(antGroup);
  });

  // 3. Wide Curved-Corner Chrome CRT Bezel (framing screenAssembly cleanly)
  const outerRimShape = roundedRectShape(4.06, 2.82, 0.42);
  outerRimShape.holes.push(roundedRectPath(3.66, 2.46, 0.26, true));
  const outerRimMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outerRimShape, {
      depth: 0.058, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.024, bevelSegments: 10, curveSegments: 32,
    }),
    tvChromeMat
  );
  outerRimMesh.position.set(TV_SCR_X, TV_SCR_Y, 0.842);
  retroTvGroup.add(outerRimMesh);

  // Inner recessed dark CRT mask collar
  const innerMaskShape = roundedRectShape(3.78, 2.58, 0.30);
  innerMaskShape.holes.push(roundedRectPath(3.62, 2.42, 0.24, true));
  const innerMaskMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(innerMaskShape, {
      depth: 0.052, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010, bevelSegments: 4, curveSegments: 28,
    }),
    tvDeepMaskMat
  );
  innerMaskMesh.position.set(TV_SCR_X, TV_SCR_Y, 0.860);
  retroTvGroup.add(innerMaskMesh);

  // 4. Right-Hand Vertical Control Panel (retro dial rings + ribbed speaker grille)
  const panelX = 2.00, panelY = 0.16;
  const panelFrame = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(1.12, 2.80, 0.14), {
      depth: 0.024, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 5,
    }),
    tvChromeMat
  );
  panelFrame.position.set(panelX, panelY, 0.832);
  retroTvGroup.add(panelFrame);

  const panelC = document.createElement('canvas');
  panelC.width = 256; panelC.height = 680;
  const pg = panelC.getContext('2d');
  pg.fillStyle = '#252a32';
  pg.fillRect(0, 0, 256, 680);

  // Upper dark section with dial tick rings & retro markings
  const drawDialTicks = (cx, cy, r, labels) => {
    pg.strokeStyle = 'rgba(220,228,238,0.55)';
    pg.lineWidth = 2;
    pg.beginPath(); pg.arc(cx, cy, r, 0, Math.PI * 2); pg.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const len = (i % 3 === 0) ? 11 : 6;
      pg.beginPath();
      pg.moveTo(cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3));
      pg.lineTo(cx + Math.cos(a) * (r + 3 + len), cy + Math.sin(a) * (r + 3 + len));
      pg.stroke();
    }
    pg.fillStyle = 'rgba(226,232,240,0.82)';
    pg.font = 'bold 16px monospace';
    pg.textAlign = 'center';
    pg.textBaseline = 'middle';
    labels.forEach(([txt, deg]) => {
      const a = (deg * Math.PI) / 180;
      pg.fillText(txt, cx + Math.cos(a) * (r + 24), cy + Math.sin(a) * (r + 24));
    });
  };
  drawDialTicks(128, 128, 76, [['VHF', -90], ['12', -30], ['6', 30], ['3', 90]]);
  drawDialTicks(128, 326, 76, [['UHF', -90], ['85', 150], ['16', 195], ['10', 225]]);

  // Small retro badge labels above grille
  pg.fillStyle = 'rgba(220,228,238,0.75)';
  pg.font = 'bold 15px monospace';
  pg.textAlign = 'center';
  pg.fillText('CH', 64, 428);
  pg.fillText('MENU', 192, 428);

  // Lower metallic ribbed speaker grille (lines 456..668)
  pg.fillStyle = '#aeb6c0';
  pg.fillRect(14, 456, 228, 208);
  for (let y = 464; y < 658; y += 9) {
    pg.fillStyle = '#313740';
    pg.fillRect(20, y, 216, 4);
    pg.fillStyle = '#dfe5ec';
    pg.fillRect(20, y + 4, 216, 2);
  }
  const panelTex = new THREE.CanvasTexture(panelC);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  const panelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 2.70),
    new THREE.MeshBasicMaterial({ map: panelTex })
  );
  panelFace.position.set(panelX, panelY, 0.875);
  retroTvGroup.add(panelFace);

  // Helper: add interactive TV button/knob
  function addTvControl(id, x, y, z, buildFn, isKnob = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const { hitMesh, mat } = buildFn(g);
    hitMesh.userData = { btnDef: { id }, btnGroup: g, baseZ: z, shellMode: 'tv', isTvKnob: isKnob };
    g.userData = { baseZ: z, targetZ: z, targetScale: 1, def: { id }, mat, isTvKnob: isKnob, knobRot: 0, targetKnobRot: 0 };
    if (isKnob) tvKnobMeshes.push(g);
    retroTvGroup.add(g);
    buttonMeshes.push(hitMesh);
    btnGroups.push(g);
    return g;
  }

  // Helper: knurled dial mesh builder
  function makeKnurledDial(radius, depth, capColor, ptrColor) {
    return (g) => {
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, metalness: 0.72, roughness: 0.34 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, depth, 28), rimMat);
      body.rotation.x = Math.PI / 2;
      body.position.z = depth * 0.5;
      g.add(body);
      // Outer knurled teeth ring
      const gear = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.94, radius * 0.08, 8, 28),
        tvChromeMat
      );
      gear.position.z = depth * 0.82;
      g.add(gear);
      // Inner metallic brushed cap
      const capMat = new THREE.MeshStandardMaterial({ color: capColor, metalness: 0.82, roughness: 0.28 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.68, depth * 0.38, 24), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = depth * 0.95;
      g.add(cap);
      // Pointer indicator bar
      const ptr = new THREE.Mesh(
        new THREE.BoxGeometry(radius * 0.14, radius * 0.56, 0.025),
        new THREE.MeshStandardMaterial({ color: ptrColor, metalness: 0.90, roughness: 0.16 })
      );
      ptr.position.set(0, radius * 0.22, depth * 1.15);
      g.add(ptr);
      return { hitMesh: body, mat: rimMat };
    };
  }

  // Top Large Rotary Dial -> Chăm sóc (id: 1)
  addTvControl(1, panelX, 0.98, 0.875, makeKnurledDial(0.30, 0.13, 0x8e98a6, 0xf1f5f9), true);
  // Middle Large Rotary Dial -> Focus & Task Board (id: 6)
  addTvControl(6, panelX, 0.20, 0.875, makeKnurledDial(0.30, 0.13, 0x8e98a6, 0xf1f5f9), true);
  // Lower Speaker Grille Knob -> Menu (id: 11)
  addTvControl(11, panelX, -0.78, 0.875, (g) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.032, 10, 24), tvChromeMat);
    bezel.position.z = 0.02;
    g.add(bezel);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc8d2de, metalness: 0.90, roughness: 0.18 });
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.18, 0.15, 24), mat);
    knob.rotation.x = Math.PI / 2;
    knob.position.z = 0.08;
    g.add(knob);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 20), tvDarkPanelMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.155;
    g.add(cap);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.03), tvChromeMat);
    ridge.position.z = 0.17;
    ridge.rotation.z = -0.35;
    g.add(ridge);
    return { hitMesh: knob, mat };
  }, true);

  // 5. Bottom Chin Strip (toggle switch + horizontal vents + 2 mini knobs + 3 push buttons)
  const chinY = -1.48;
  const chinPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(4.84, 0.34, 0.06), {
      depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3,
    }),
    tvBrushedMat
  );
  chinPlate.position.set(0, chinY, 0.836);
  retroTvGroup.add(chinPlate);

  // Left Chrome Toggle Switch -> Boss Key ('tv_boss')
  addTvControl('tv_boss', -1.96, chinY, 0.865, (g) => {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.045, 16), tvDarkPanelMat);
    collar.rotation.x = Math.PI / 2;
    g.add(collar);
    const mat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.14 });
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.14, 12), mat);
    lever.rotation.x = Math.PI / 2 + 0.35;
    lever.position.set(0, 0.025, 0.06);
    g.add(lever);
    return { hitMesh: lever, mat };
  });

  // Bottom-center horizontal louvered vents
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.026, 0.012), tvDeepMaskMat);
      slot.position.set(-1.32 + c * 0.40, chinY - 0.065 + r * 0.065, 0.862);
      retroTvGroup.add(slot);
    }
  }

  // Two Small Mini-Knobs: Mute & Seek +10s
  addTvControl('tv_mute', 0.68, chinY, 0.868, makeKnurledDial(0.115, 0.085, 0x4b5563, 0xe2e8f0), true);
  addTvControl('tv_seek_fwd', 1.06, chinY, 0.868, makeKnurledDial(0.115, 0.085, 0x4b5563, 0xe2e8f0), true);

  // Three Rectangular Silver Push Buttons: Chat (id: 7), Play/Pause ('tv_play'), Home/Off (id: 4)
  const chinPushDefs = [
    { id: 7,         x: 1.56, hex: 0xdbe3ec },
    { id: 'tv_play', x: 1.88, hex: 0xdbe3ec },
    { id: 4,         x: 2.20, hex: 0x39414c },
  ];
  const pushBtnGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.24, 0.16, 0.025), {
    depth: 0.055, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4,
  });
  chinPushDefs.forEach((pd) => {
    addTvControl(pd.id, pd.x, chinY, 0.862, (g) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: pd.hex, metalness: pd.id === 4 ? 0.55 : 0.85, roughness: 0.22,
        emissive: 0x000000, emissiveIntensity: 0.0,
      });
      const m = new THREE.Mesh(pushBtnGeo, mat);
      g.add(m);
      return { hitMesh: m, mat };
    });
  });
});


window.MochiModules && window.MochiModules.markLoaded('10-shells-retro-tv.js');
