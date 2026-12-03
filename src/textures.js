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
  tex.userData.shared = true;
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
  // Ceiling (floor & walls use locally hosted CC0 photographic PBR maps)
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
