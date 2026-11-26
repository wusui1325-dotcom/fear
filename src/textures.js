import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, transparent = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = transparent ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = transparent ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function addGrime(ctx, w, h, count = 360, darkAlpha = 0.06) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 4 + Math.random() * 26;
    const a = (0.3 + Math.random() * 0.7) * darkAlpha;
    ctx.fillStyle = Math.random() > 0.45 ? `rgba(6,8,10,${a})` : `rgba(110,115,105,${a * 0.45})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function addDrips(ctx, w, startY, count = 16, color = 'rgba(32,14,10,0.42)') {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const len = 35 + Math.random() * 140;
    const g = ctx.createLinearGradient(x, startY, x, startY + len);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, startY, 2 + Math.random() * 4, len);
  }
}

function makeWallVariant(upperColor, lowerColor, trimColor, style = 'tile') {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = upperColor;
  ctx.fillRect(0, 0, 512, 286);
  ctx.fillStyle = lowerColor;
  ctx.fillRect(0, 286, 512, 226);

  addGrime(ctx, 512, 512, 420, 0.065);

  if (style === 'tile') {
    ctx.strokeStyle = 'rgba(10,14,14,0.72)';
    ctx.lineWidth = 2;
    for (let y = 286; y <= 512; y += 37) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    for (let x = 0; x <= 512; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 286); ctx.lineTo(x, 512); ctx.stroke();
    }
  } else if (style === 'wood') {
    ctx.strokeStyle = 'rgba(18,10,6,0.65)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 512; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 286); ctx.lineTo(x, 512); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(60,34,18,0.4)';
    ctx.strokeRect(24, 310, 464, 178);
  } else if (style === 'metal') {
    ctx.strokeStyle = 'rgba(10,10,12,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 250);
    ctx.strokeRect(260, 4, 248, 250);
    ctx.strokeRect(4, 260, 248, 248);
    ctx.strokeRect(260, 260, 248, 248);
    // Rivets
    ctx.fillStyle = 'rgba(160,110,75,0.45)';
    for (let rx = 20; rx < 500; rx += 60) {
      ctx.beginPath(); ctx.arc(rx, 20, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(rx, 276, 4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (style === 'padded') {
    // Scratched isolation wall
    ctx.strokeStyle = 'rgba(24,18,12,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 45; i++) {
      const sx = Math.random() * 480;
      const sy = 120 + Math.random() * 280;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 35, sy + 18 + Math.random() * 30);
      ctx.stroke();
    }
  }

  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 280, 512, 12);
  addDrips(ctx, 512, 290, 18);
  return finalizeTex(c, 1, 1);
}

function makeGraffitiTex(text, sub = '') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);
  ctx.save();
  ctx.translate(256, 128);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(135, 16, 16, 0.88)';
  ctx.font = '900 72px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, sub ? -20 : 0);
  if (sub) {
    ctx.font = '700 32px "Trebuchet MS", sans-serif';
    ctx.fillText(sub, 0, 48);
  }
  ctx.restore();
  // Blood drips from letters
  for (let i = 0; i < 24; i++) {
    const x = 60 + Math.random() * 392;
    const y = 115 + Math.random() * 40;
    const len = 18 + Math.random() * 75;
    const g = ctx.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, 'rgba(125, 12, 12, 0.8)');
    g.addColorStop(1, 'rgba(90, 8, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 2 + Math.random() * 3, len);
  }
  return finalizeTex(c, 1, 1, true);
}

function makeBloodPuddleTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 110);
  grad.addColorStop(0, 'rgba(95, 8, 8, 0.92)');
  grad.addColorStop(0.55, 'rgba(72, 6, 6, 0.72)');
  grad.addColorStop(1, 'rgba(40, 2, 2, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(128, 128, 105, 82, 0.4, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 55 + Math.random() * 62;
    ctx.fillStyle = 'rgba(85, 8, 8, 0.75)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3 + Math.random() * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 1, 1, true);
}

export function createProceduralTextures() {
  // Zone-specific walls so every wing is immediately recognizable!
  const wallCorridor = makeWallVariant('#3b403e', '#262d2c', '#181a19', 'tile');
  const wallSurgery  = makeWallVariant('#384d46', '#1f3630', '#12211d', 'tile');
  const wallMorgue   = makeWallVariant('#2d3947', '#1a2430', '#0f1620', 'tile');
  const wallBoiler   = makeWallVariant('#3d2c24', '#261a15', '#17100c', 'metal');
  const wallOffice   = makeWallVariant('#3a332b', '#2b1d14', '#1b110a', 'wood');
  const wallIsolation = makeWallVariant('#474233', '#2e2a1f', '#1c1912', 'padded');

  // Floor
  const floorC = makeCanvas(512, 512);
  const fCtx = floorC.getContext('2d');
  fCtx.fillStyle = '#1e2224';
  fCtx.fillRect(0, 0, 512, 512);
  const ts = 64;
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      fCtx.fillStyle = (gx + gy) % 2 === 0 ? '#202628' : '#1a1f21';
      fCtx.fillRect(gx * ts, gy * ts, ts, ts);
    }
  }
  addGrime(fCtx, 512, 512, 520, 0.07);
  fCtx.strokeStyle = 'rgba(8,10,11,0.65)';
  fCtx.lineWidth = 2;
  for (let p = 0; p <= 512; p += ts) {
    fCtx.beginPath(); fCtx.moveTo(p, 0); fCtx.lineTo(p, 512); fCtx.stroke();
    fCtx.beginPath(); fCtx.moveTo(0, p); fCtx.lineTo(512, p); fCtx.stroke();
  }

  // Ceiling
  const ceilC = makeCanvas(512, 512);
  const cCtx = ceilC.getContext('2d');
  cCtx.fillStyle = '#181b1e';
  cCtx.fillRect(0, 0, 512, 512);
  addGrime(cCtx, 512, 512, 220, 0.08);
  cCtx.strokeStyle = '#0c0e10';
  cCtx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, 512); cCtx.stroke();
    cCtx.beginPath(); cCtx.moveTo(0, p); cCtx.lineTo(512, p); cCtx.stroke();
  }

  // Metal Locker Front
  const lockC = makeCanvas(256, 512);
  const lCtx = lockC.getContext('2d');
  lCtx.fillStyle = '#2d373d';
  lCtx.fillRect(0, 0, 256, 512);
  lCtx.strokeStyle = '#14191c';
  lCtx.lineWidth = 10;
  lCtx.strokeRect(5, 5, 246, 502);
  for (let i = 0; i < 6; i++) {
    lCtx.fillStyle = '#07090b';
    lCtx.fillRect(42, 48 + i * 20, 172, 9);
    lCtx.fillStyle = '#47555e';
    lCtx.fillRect(42, 57 + i * 20, 172, 2);
  }
  for (let i = 0; i < 4; i++) {
    lCtx.fillStyle = '#07090b';
    lCtx.fillRect(42, 395 + i * 18, 172, 8);
  }
  lCtx.fillStyle = '#5c6b75';
  lCtx.fillRect(198, 232, 18, 66);
  lCtx.fillStyle = '#111518';
  lCtx.fillRect(203, 242, 8, 44);
  for (let i = 0; i < 32; i++) {
    lCtx.fillStyle = `rgba(92, 42, 22, ${0.08 + Math.random() * 0.16})`;
    lCtx.beginPath();
    lCtx.arc(Math.random() * 256, Math.random() * 512, 4 + Math.random() * 14, 0, Math.PI * 2);
    lCtx.fill();
  }

  // Emergency Blast Exit Door
  const exitC = makeCanvas(512, 512);
  const eCtx = exitC.getContext('2d');
  eCtx.fillStyle = '#25292e';
  eCtx.fillRect(0, 0, 512, 512);
  eCtx.strokeStyle = '#0e1013';
  eCtx.lineWidth = 16;
  eCtx.strokeRect(8, 8, 496, 496);
  eCtx.beginPath(); eCtx.moveTo(256, 0); eCtx.lineTo(256, 512); eCtx.stroke();
  eCtx.save();
  eCtx.beginPath(); eCtx.rect(24, 388, 464, 48); eCtx.clip();
  eCtx.fillStyle = '#ca8a04';
  eCtx.fillRect(24, 388, 464, 48);
  eCtx.fillStyle = '#111317';
  for (let x = -60; x < 560; x += 44) {
    eCtx.beginPath();
    eCtx.moveTo(x, 388); eCtx.lineTo(x + 22, 388);
    eCtx.lineTo(x + 4, 436); eCtx.lineTo(x - 18, 436);
    eCtx.closePath(); eCtx.fill();
  }
  eCtx.restore();
  eCtx.fillStyle = '#e5e7eb';
  eCtx.font = 'bold 42px sans-serif';
  eCtx.textAlign = 'center';
  eCtx.fillText('EMERGENCY EXIT', 256, 150);
  eCtx.fillStyle = '#9ca3af';
  eCtx.font = 'bold 26px sans-serif';
  eCtx.fillText('SECTOR B3 · WARD 09', 256, 192);

  // Mortuary Cold Storage Drawers texture
  const morgueC = makeCanvas(512, 512);
  const mCtx = morgueC.getContext('2d');
  mCtx.fillStyle = '#334155';
  mCtx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 2; col++) {
      const x = 16 + col * 248;
      const y = 16 + r * 164;
      mCtx.fillStyle = '#475569';
      mCtx.fillRect(x, y, 232, 148);
      mCtx.strokeStyle = '#0f172a';
      mCtx.lineWidth = 6;
      mCtx.strokeRect(x, y, 232, 148);
      mCtx.fillStyle = '#cbd5e1';
      mCtx.fillRect(x + 86, y + 66, 60, 14);
      mCtx.fillStyle = '#94a3b8';
      mCtx.font = 'bold 20px monospace';
      mCtx.fillText(`UNIT 0${r * 2 + col + 1}`, x + 20, y + 36);
    }
  }

  return {
    walls: {
      corridor: wallCorridor,
      surgery: wallSurgery,
      morgue: wallMorgue,
      boiler: wallBoiler,
      office: wallOffice,
      isolation: wallIsolation
    },
    floor: finalizeTex(floorC, 1, 1),
    ceiling: finalizeTex(ceilC, 1, 1),
    locker: finalizeTex(lockC, 1, 1),
    exitDoor: finalizeTex(exitC, 1, 1),
    morgueDrawers: finalizeTex(morgueC, 1, 1),
    blood: makeBloodPuddleTex(),
    graffiti: [
      makeGraffitiTex("DON'T RUN", 'IT HEARS EVERYTHING'),
      makeGraffitiTex('NO FACE', 'SUBJECT 09 IS LOOSE'),
      makeGraffitiTex('HIDE', 'LOCKERS SAVE YOU'),
      makeGraffitiTex('WARD 09', 'THEY CUT THE CABLE')
    ]
  };
}
