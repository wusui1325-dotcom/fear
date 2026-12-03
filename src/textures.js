import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, transparent = false, isData = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = transparent ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = transparent ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

function addGrime(ctx, w, h, count = 360, darkAlpha = 0.06) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 4 + Math.random() * 26;
    const a = (0.3 + Math.random() * 0.7) * darkAlpha;
    ctx.fillStyle = Math.random() > 0.45 ? `rgba(6,8,10,${a})` : `rgba(85,90,82,${a * 0.45})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function makeGraffitiTex(text, sub = '') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  // Dried blood smear behind lettering
  const smear = ctx.createRadialGradient(256, 124, 18, 256, 124, 210);
  smear.addColorStop(0, 'rgba(65, 6, 6, 0.32)');
  smear.addColorStop(1, 'rgba(30, 0, 0, 0)');
  ctx.fillStyle = smear;
  ctx.fillRect(0, 0, 512, 256);

  // Scratched frantic nail gouges
  ctx.strokeStyle = 'rgba(42, 4, 4, 0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 36; i++) {
    const sx = 30 + Math.random() * 452;
    const sy = 36 + Math.random() * 170;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (Math.random() - 0.5) * 44, sy + 14 + Math.random() * 34);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(256, 122);
  ctx.rotate(-0.045);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Layered rough hand-smeared look
  for (let pass = 0; pass < 3; pass++) {
    ctx.fillStyle = pass === 0 ? 'rgba(42, 4, 4, 0.7)' : pass === 1 ? 'rgba(98, 9, 9, 0.85)' : 'rgba(130, 14, 14, 0.65)';
    const ox = (pass - 1) * 1.8;
    const oy = (pass - 1) * 1.4;
    ctx.font = '900 66px Georgia, "Times New Roman", serif';
    ctx.fillText(text, ox, (sub ? -22 : 0) + oy);
    if (sub) {
      ctx.font = '700 28px Georgia, "Times New Roman", serif';
      ctx.fillText(sub, ox, 44 + oy);
    }
  }
  ctx.restore();

  // Heavy coagulated blood drips
  for (let i = 0; i < 34; i++) {
    const x = 52 + Math.random() * 408;
    const y = 96 + Math.random() * 58;
    const len = 24 + Math.random() * 98;
    const g = ctx.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, 'rgba(92, 7, 7, 0.85)');
    g.addColorStop(0.7, 'rgba(65, 5, 5, 0.55)');
    g.addColorStop(1, 'rgba(35, 2, 2, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1.5 + Math.random() * 3.2, len);
  }
  return finalizeTex(c, 1, 1, true);
}

function makeBloodPuddleTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 114);
  grad.addColorStop(0, 'rgba(46, 3, 4, 0.96)');
  grad.addColorStop(0.42, 'rgba(72, 6, 7, 0.86)');
  grad.addColorStop(0.74, 'rgba(54, 5, 6, 0.45)');
  grad.addColorStop(1, 'rgba(28, 2, 2, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(128, 128, 104, 78, 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Organic splatter lobes & droplets
  for (let i = 0; i < 32; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 36 + Math.random() * 78;
    const sx = 128 + Math.cos(a) * r;
    const sy = 128 + Math.sin(a) * r;
    ctx.fillStyle = `rgba(${48 + Math.floor(Math.random() * 30)}, 4, 5, ${0.45 + Math.random() * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 3 + Math.random() * 11, 2 + Math.random() * 6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 1, 1, true);
}

function makeBloodDragTex() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // Parallel smeared streaks like a body or clawed hand dragged across floor
  for (let s = 0; s < 5; s++) {
    const x = 68 + s * 28 + (Math.random() - 0.5) * 8;
    const g = ctx.createLinearGradient(x, 20, x, 490);
    g.addColorStop(0, 'rgba(65, 5, 6, 0)');
    g.addColorStop(0.18, 'rgba(68, 5, 6, 0.72)');
    g.addColorStop(0.75, 'rgba(48, 4, 5, 0.42)');
    g.addColorStop(1, 'rgba(30, 2, 2, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 6 + Math.random() * 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.bezierCurveTo(x - 10, 170, x + 12, 330, x - 4, 488);
    ctx.stroke();
  }
  return finalizeTex(c, 1, 1, true);
}

function makeEcgTex() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#03110b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(22, 163, 74, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  for (let y = 0; y < 128; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  // Erratic dying ECG spike transitioning to flatline
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 72);
  ctx.lineTo(36, 72);
  ctx.lineTo(44, 30);
  ctx.lineTo(52, 96);
  ctx.lineTo(60, 72);
  ctx.lineTo(96, 72);
  ctx.lineTo(102, 54);
  ctx.lineTo(108, 82);
  ctx.lineTo(116, 72);
  ctx.lineTo(256, 72);
  ctx.stroke();
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('WARD-09  HR: 000', 12, 22);
  return finalizeTex(c, 1, 1);
}

let _monsterTextureCache = null;

export function createMonsterTextures() {
  if (_monsterTextureCache) return _monsterTextureCache;

  // 1. Cracked Bloodstained Asylum Porcelain Mask (Albedo + Bump)
  const mCol = makeCanvas(512, 512);
  const mc = mCol.getContext('2d');
  const mBmp = makeCanvas(512, 512);
  const mb = mBmp.getContext('2d');

  // Aged sickly ivory porcelain base
  const grad = mc.createRadialGradient(256, 220, 40, 256, 256, 300);
  grad.addColorStop(0, '#cfc4ad');
  grad.addColorStop(0.55, '#a89c86');
  grad.addColorStop(1, '#5d5347');
  mc.fillStyle = grad;
  mc.fillRect(0, 0, 512, 512);

  mb.fillStyle = '#a8a8a8';
  mb.fillRect(0, 0, 512, 512);

  // Soot, damp mold, and asylum filth
  addGrime(mc, 512, 512, 520, 0.085);
  addGrime(mb, 512, 512, 260, 0.08);

  // Darkened eye-socket weeping bruise & coagulated blood trails
  for (const ex of [172, 340]) {
    const eyeRing = mc.createRadialGradient(ex, 228, 12, ex, 228, 72);
    eyeRing.addColorStop(0, 'rgba(18, 4, 4, 0.92)');
    eyeRing.addColorStop(0.5, 'rgba(54, 10, 9, 0.65)');
    eyeRing.addColorStop(1, 'rgba(54, 10, 9, 0)');
    mc.fillStyle = eyeRing;
    mc.fillRect(ex - 76, 152, 152, 152);

    // Dried blood tears running down porcelain cheeks
    for (let i = 0; i < 9; i++) {
      const dx = ex + (Math.random() - 0.5) * 48;
      const len = 70 + Math.random() * 145;
      const g = mc.createLinearGradient(dx, 250, dx, 250 + len);
      g.addColorStop(0, 'rgba(62, 5, 5, 0.85)');
      g.addColorStop(0.65, 'rgba(48, 4, 4, 0.45)');
      g.addColorStop(1, 'rgba(28, 2, 2, 0)');
      mc.fillStyle = g;
      mc.fillRect(dx, 246, 2 + Math.random() * 3.5, len);
    }
  }

  // Deep spiderweb cracks & fractures in porcelain (drawn in both albedo & bump!)
  const drawCrack = (x0, y0, angle, segments, width) => {
    let x = x0, y = y0, a = angle;
    mc.strokeStyle = 'rgba(22, 14, 12, 0.92)';
    mc.lineWidth = width;
    mb.strokeStyle = '#181818';
    mb.lineWidth = width + 1.4;
    mc.beginPath(); mc.moveTo(x, y);
    mb.beginPath(); mb.moveTo(x, y);
    for (let i = 0; i < segments; i++) {
      a += (Math.random() - 0.5) * 0.72;
      const step = 12 + Math.random() * 22;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      mc.lineTo(x, y);
      mb.lineTo(x, y);
      if (i > 1 && Math.random() < 0.35 && width > 1.3) {
        drawCrack(x, y, a + (Math.random() > 0.5 ? 0.65 : -0.65), Math.max(2, segments - i - 1), width * 0.58);
      }
    }
    mc.stroke();
    mb.stroke();
  };
  drawCrack(165, 224, -1.9, 9, 3.0);
  drawCrack(158, 248, 2.3, 8, 2.6);
  drawCrack(345, 226, -1.1, 10, 3.2);
  drawCrack(352, 256, 0.85, 8, 2.5);
  drawCrack(256, 138, 1.55, 7, 2.2);
  drawCrack(244, 340, -0.4, 8, 2.6);

  // Etched scratched "09" on forehead
  mc.save();
  mc.translate(256, 126);
  mc.rotate(0.06);
  mc.strokeStyle = 'rgba(42, 8, 8, 0.78)';
  mc.lineWidth = 3;
  mc.font = 'bold 46px serif';
  mc.textAlign = 'center';
  mc.fillStyle = 'rgba(55, 10, 10, 0.72)';
  mc.fillText('09', 0, 0);
  mb.save();
  mb.translate(256, 126);
  mb.rotate(0.06);
  mb.fillStyle = '#202020';
  mb.font = 'bold 46px serif';
  mb.textAlign = 'center';
  mb.fillText('09', 0, 0);
  mb.restore();
  mc.restore();

  // 2. Necrotic Veined Cadaver Skin (Albedo + Bump)
  const sCol = makeCanvas(512, 512);
  const sc = sCol.getContext('2d');
  const sBmp = makeCanvas(512, 512);
  const sb = sBmp.getContext('2d');

  sc.fillStyle = '#6f6b63';
  sc.fillRect(0, 0, 512, 512);
  sb.fillStyle = '#888888';
  sb.fillRect(0, 0, 512, 512);

  // Mottled livor mortis bruising
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 14 + Math.random() * 44;
    sc.fillStyle = Math.random() > 0.45
      ? `rgba(48, 36, 46, ${0.06 + Math.random() * 0.1})`
      : `rgba(72, 22, 20, ${0.05 + Math.random() * 0.09})`;
    sc.beginPath();
    sc.arc(x, y, r, 0, Math.PI * 2);
    sc.fill();
  }
  addGrime(sc, 512, 512, 420, 0.08);
  addGrime(sb, 512, 512, 420, 0.12);

  // Dark branching subcutaneous veins & surgical scar stitches
  for (let v = 0; v < 26; v++) {
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    let a = Math.random() * Math.PI * 2;
    sc.strokeStyle = 'rgba(34, 22, 32, 0.55)';
    sc.lineWidth = 1.6;
    sb.strokeStyle = '#bcbcbc';
    sb.lineWidth = 2.2;
    sc.beginPath(); sc.moveTo(x, y);
    sb.beginPath(); sb.moveTo(x, y);
    for (let k = 0; k < 10; k++) {
      a += (Math.random() - 0.5) * 0.65;
      x += Math.cos(a) * 18;
      y += Math.sin(a) * 18;
      sc.lineTo(x, y);
      sb.lineTo(x, y);
    }
    sc.stroke();
    sb.stroke();
  }
  // Dried gore blotches near mouth/hands
  for (let i = 0; i < 32; i++) {
    sc.fillStyle = `rgba(58, 7, 8, ${0.15 + Math.random() * 0.3})`;
    sc.beginPath();
    sc.ellipse(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 24, 4 + Math.random() * 14, Math.random() * Math.PI, 0, Math.PI * 2);
    sc.fill();
  }

  // 3. Filthy Blood-Soaked Asylum Hospital Gown (Albedo + Bump)
  const gCol = makeCanvas(512, 512);
  const gc = gCol.getContext('2d');
  const gBmp = makeCanvas(512, 512);
  const gb = gBmp.getContext('2d');

  gc.fillStyle = '#5f6865';
  gc.fillRect(0, 0, 512, 512);
  gb.fillStyle = '#808080';
  gb.fillRect(0, 0, 512, 512);

  // Woven coarse fabric grain
  gc.strokeStyle = 'rgba(20, 24, 23, 0.14)';
  gb.strokeStyle = 'rgba(180, 180, 180, 0.2)';
  gc.lineWidth = 1;
  gb.lineWidth = 1;
  for (let p = 0; p < 512; p += 4) {
    gc.beginPath(); gc.moveTo(p, 0); gc.lineTo(p, 512); gc.stroke();
    gc.beginPath(); gc.moveTo(0, p); gc.lineTo(512, p); gc.stroke();
    gb.beginPath(); gb.moveTo(p, 0); gb.lineTo(p, 512); gb.stroke();
  }
  addGrime(gc, 512, 512, 540, 0.09);

  // Heavy arterial blood soak across upper chest and jagged bottom hem
  const hemGrad = gc.createLinearGradient(0, 340, 0, 512);
  hemGrad.addColorStop(0, 'rgba(35, 8, 8, 0)');
  hemGrad.addColorStop(0.55, 'rgba(48, 7, 7, 0.62)');
  hemGrad.addColorStop(1, 'rgba(22, 4, 4, 0.92)');
  gc.fillStyle = hemGrad;
  gc.fillRect(0, 340, 512, 172);

  for (let i = 0; i < 42; i++) {
    const bx = Math.random() * 512;
    const by = Math.random() * 512;
    const br = 12 + Math.random() * 44;
    const bg = gc.createRadialGradient(bx, by, 2, bx, by, br);
    bg.addColorStop(0, 'rgba(56, 6, 6, 0.65)');
    bg.addColorStop(1, 'rgba(42, 4, 4, 0)');
    gc.fillStyle = bg;
    gc.beginPath();
    gc.arc(bx, by, br, 0, Math.PI * 2);
    gc.fill();
  }

  _monsterTextureCache = {
    maskMap: finalizeTex(mCol, 1, 1, false, false),
    maskBump: finalizeTex(mBmp, 1, 1, false, true),
    skinMap: finalizeTex(sCol, 1, 1, false, false),
    skinBump: finalizeTex(sBmp, 1, 1, false, true),
    gownMap: finalizeTex(gCol, 1, 1, false, false),
    gownBump: finalizeTex(gBmp, 1, 1, false, true)
  };
  return _monsterTextureCache;
}

export function createProceduralTextures() {
  // Grimy water-stained hospital acoustic ceiling tiles
  const ceilC = makeCanvas(512, 512);
  const cCtx = ceilC.getContext('2d');
  cCtx.fillStyle = '#1b1e21';
  cCtx.fillRect(0, 0, 512, 512);
  // Water-damage rust blotches
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 18 + Math.random() * 52;
    const rg = cCtx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, 'rgba(46, 36, 24, 0.22)');
    rg.addColorStop(1, 'rgba(20, 18, 14, 0)');
    cCtx.fillStyle = rg;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }
  addGrime(cCtx, 512, 512, 280, 0.08);
  cCtx.strokeStyle = '#0a0c0e';
  cCtx.lineWidth = 4;
  for (let p = 0; p <= 512; p += 128) {
    cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, 512); cCtx.stroke();
    cCtx.beginPath(); cCtx.moveTo(0, p); cCtx.lineTo(512, p); cCtx.stroke();
  }

  // Metal Locker Front (rusted, scratched institutional steel)
  const lockC = makeCanvas(256, 512);
  const lCtx = lockC.getContext('2d');
  lCtx.fillStyle = '#283136';
  lCtx.fillRect(0, 0, 256, 512);
  addGrime(lCtx, 256, 512, 180, 0.08);
  lCtx.strokeStyle = '#101417';
  lCtx.lineWidth = 10;
  lCtx.strokeRect(5, 5, 246, 502);
  for (let i = 0; i < 6; i++) {
    lCtx.fillStyle = '#050709';
    lCtx.fillRect(42, 48 + i * 20, 172, 9);
    lCtx.fillStyle = '#47555e';
    lCtx.fillRect(42, 57 + i * 20, 172, 2);
  }
  for (let i = 0; i < 4; i++) {
    lCtx.fillStyle = '#050709';
    lCtx.fillRect(42, 395 + i * 18, 172, 8);
  }
  lCtx.fillStyle = '#5c6b75';
  lCtx.fillRect(198, 232, 18, 66);
  lCtx.fillStyle = '#111518';
  lCtx.fillRect(203, 242, 8, 44);
  for (let i = 0; i < 42; i++) {
    lCtx.fillStyle = `rgba(82, 36, 18, ${0.1 + Math.random() * 0.18})`;
    lCtx.beginPath();
    lCtx.arc(Math.random() * 256, Math.random() * 512, 4 + Math.random() * 14, 0, Math.PI * 2);
    lCtx.fill();
  }

  // Emergency Blast Exit Door
  const exitC = makeCanvas(512, 512);
  const eCtx = exitC.getContext('2d');
  eCtx.fillStyle = '#22262b';
  eCtx.fillRect(0, 0, 512, 512);
  addGrime(eCtx, 512, 512, 220, 0.08);
  eCtx.strokeStyle = '#0c0e11';
  eCtx.lineWidth = 16;
  eCtx.strokeRect(8, 8, 496, 496);
  eCtx.beginPath(); eCtx.moveTo(256, 0); eCtx.lineTo(256, 512); eCtx.stroke();
  eCtx.save();
  eCtx.beginPath(); eCtx.rect(24, 388, 464, 48); eCtx.clip();
  eCtx.fillStyle = '#a16207';
  eCtx.fillRect(24, 388, 464, 48);
  eCtx.fillStyle = '#111317';
  for (let x = -60; x < 560; x += 44) {
    eCtx.beginPath();
    eCtx.moveTo(x, 388); eCtx.lineTo(x + 22, 388);
    eCtx.lineTo(x + 4, 436); eCtx.lineTo(x - 18, 436);
    eCtx.closePath(); eCtx.fill();
  }
  eCtx.restore();
  eCtx.fillStyle = '#d1d5db';
  eCtx.font = 'bold 42px sans-serif';
  eCtx.textAlign = 'center';
  eCtx.fillText('EMERGENCY EXIT', 256, 150);
  eCtx.fillStyle = '#9ca3af';
  eCtx.font = 'bold 26px sans-serif';
  eCtx.fillText('SECTOR B3 · WARD 09', 256, 192);

  // Mortuary Cold Storage Drawers texture
  const morgueC = makeCanvas(512, 512);
  const mCtx = morgueC.getContext('2d');
  mCtx.fillStyle = '#2b3644';
  mCtx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 2; col++) {
      const x = 16 + col * 248;
      const y = 16 + r * 164;
      mCtx.fillStyle = '#3d4b5c';
      mCtx.fillRect(x, y, 232, 148);
      mCtx.strokeStyle = '#0c131f';
      mCtx.lineWidth = 6;
      mCtx.strokeRect(x, y, 232, 148);
      mCtx.fillStyle = '#94a3b8';
      mCtx.fillRect(x + 86, y + 66, 60, 14);
      mCtx.fillStyle = '#cbd5e1';
      mCtx.font = 'bold 20px monospace';
      mCtx.fillText(`UNIT 0${r * 2 + col + 1}`, x + 20, y + 36);
      // Scratch marks inside unit 04
      if (r === 1 && col === 1) {
        mCtx.strokeStyle = 'rgba(72, 8, 8, 0.72)';
        mCtx.lineWidth = 3;
        for (let k = 0; k < 5; k++) {
          mCtx.beginPath();
          mCtx.moveTo(x + 40 + k * 28, y + 24);
          mCtx.lineTo(x + 28 + k * 28, y + 128);
          mCtx.stroke();
        }
      }
    }
  }
  addGrime(mCtx, 512, 512, 180, 0.08);

  return {
    ceiling: finalizeTex(ceilC, 1, 1),
    locker: finalizeTex(lockC, 1, 1),
    exitDoor: finalizeTex(exitC, 1, 1),
    morgueDrawers: finalizeTex(morgueC, 1, 1),
    blood: makeBloodPuddleTex(),
    bloodDrag: makeBloodDragTex(),
    ecgScreen: makeEcgTex(),
    graffiti: [
      makeGraffitiTex("DON'T RUN", 'IT HEARS EVERYTHING'),
      makeGraffitiTex('NO FACE', 'SUBJECT 09 IS LOOSE'),
      makeGraffitiTex('HIDE', 'LOCKERS SAVE YOU'),
      makeGraffitiTex('WARD 09', 'THEY CUT THE CABLE')
    ]
  };
}
