import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createProceduralTextures() {
  // 1. Grimy Hospital Wall Texture (peeling paint + lower dirty tile wainscot)
  const wallC = makeCanvas(512, 512);
  const wCtx = wallC.getContext('2d');
  // Upper aged plaster
  wCtx.fillStyle = '#363b39';
  wCtx.fillRect(0, 0, 512, 290);
  // Lower ceramic hospital tiles
  wCtx.fillStyle = '#252c2b';
  wCtx.fillRect(0, 290, 512, 222);

  // Grime mottling
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 28;
    const alpha = 0.03 + Math.random() * 0.06;
    wCtx.fillStyle = Math.random() > 0.5 ? `rgba(10,12,10,${alpha})` : `rgba(80,86,78,${alpha * 0.6})`;
    wCtx.beginPath();
    wCtx.arc(x, y, r, 0, Math.PI * 2);
    wCtx.fill();
  }

  // Tile grout lines on lower half
  wCtx.strokeStyle = 'rgba(12, 16, 16, 0.72)';
  wCtx.lineWidth = 2;
  for (let y = 290; y <= 512; y += 37) {
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    wCtx.lineTo(512, y);
    wCtx.stroke();
  }
  for (let x = 0; x <= 512; x += 64) {
    wCtx.beginPath();
    wCtx.moveTo(x, 290);
    wCtx.lineTo(x, 512);
    wCtx.stroke();
  }

  // Rusted wainscot divider trim
  wCtx.fillStyle = '#1b1d1c';
  wCtx.fillRect(0, 282, 512, 12);
  wCtx.fillStyle = 'rgba(110, 48, 32, 0.35)';
  wCtx.fillRect(0, 292, 512, 4);

  // Subtle dark water/rust streaks dripping down
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 512;
    const len = 40 + Math.random() * 140;
    const g = wCtx.createLinearGradient(x, 288, x, 288 + len);
    g.addColorStop(0, 'rgba(30, 14, 10, 0.42)');
    g.addColorStop(1, 'rgba(30, 14, 10, 0)');
    wCtx.fillStyle = g;
    wCtx.fillRect(x, 288, 2 + Math.random() * 4, len);
  }

  // 2. Stained Hospital Linoleum Floor
  const floorC = makeCanvas(512, 512);
  const fCtx = floorC.getContext('2d');
  fCtx.fillStyle = '#1c2021';
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle checkerboard tiles
  const ts = 64;
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      fCtx.fillStyle = (gx + gy) % 2 === 0 ? '#1d2223' : '#181c1e';
      fCtx.fillRect(gx * ts, gy * ts, ts, ts);
    }
  }
  // Scuffs & dirt
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 3 + Math.random() * 18;
    fCtx.fillStyle = `rgba(6, 7, 8, ${0.04 + Math.random() * 0.08})`;
    fCtx.beginPath();
    fCtx.arc(x, y, r, 0, Math.PI * 2);
    fCtx.fill();
  }
  fCtx.strokeStyle = 'rgba(8, 10, 11, 0.65)';
  fCtx.lineWidth = 2;
  for (let p = 0; p <= 512; p += ts) {
    fCtx.beginPath(); fCtx.moveTo(p, 0); fCtx.lineTo(p, 512); fCtx.stroke();
    fCtx.beginPath(); fCtx.moveTo(0, p); fCtx.lineTo(512, p); fCtx.stroke();
  }

  // 3. Acoustic Water-Damaged Ceiling
  const ceilC = makeCanvas(512, 512);
  const cCtx = ceilC.getContext('2d');
  cCtx.fillStyle = '#16181a';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    cCtx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.09})`;
    cCtx.beginPath();
    cCtx.arc(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 30, 0, Math.PI * 2);
    cCtx.fill();
  }
  cCtx.strokeStyle = '#0c0d0f';
  cCtx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, 512); cCtx.stroke();
    cCtx.beginPath(); cCtx.moveTo(0, p); cCtx.lineTo(512, p); cCtx.stroke();
  }

  // 4. Metal Locker Front Texture (louver vents + rust + handle)
  const lockC = makeCanvas(256, 512);
  const lCtx = lockC.getContext('2d');
  lCtx.fillStyle = '#2c353a';
  lCtx.fillRect(0, 0, 256, 512);
  lCtx.strokeStyle = '#14191c';
  lCtx.lineWidth = 10;
  lCtx.strokeRect(5, 5, 246, 502);
  // Top louver vents
  for (let i = 0; i < 6; i++) {
    lCtx.fillStyle = '#07090b';
    lCtx.fillRect(42, 48 + i * 20, 172, 9);
    lCtx.fillStyle = '#404b52';
    lCtx.fillRect(42, 57 + i * 20, 172, 2);
  }
  // Bottom vents
  for (let i = 0; i < 4; i++) {
    lCtx.fillStyle = '#07090b';
    lCtx.fillRect(42, 395 + i * 18, 172, 8);
  }
  // Handle plate
  lCtx.fillStyle = '#525f68';
  lCtx.fillRect(198, 232, 18, 66);
  lCtx.fillStyle = '#111518';
  lCtx.fillRect(203, 242, 8, 44);
  // Rust spots
  for (let i = 0; i < 35; i++) {
    lCtx.fillStyle = `rgba(92, 42, 22, ${0.08 + Math.random() * 0.16})`;
    lCtx.beginPath();
    lCtx.arc(Math.random() * 256, Math.random() * 512, 4 + Math.random() * 14, 0, Math.PI * 2);
    lCtx.fill();
  }

  // 5. Emergency Blast Exit Door
  const exitC = makeCanvas(512, 512);
  const eCtx = exitC.getContext('2d');
  eCtx.fillStyle = '#25292e';
  eCtx.fillRect(0, 0, 512, 512);
  // Steel frame & center seam
  eCtx.strokeStyle = '#0e1013';
  eCtx.lineWidth = 16;
  eCtx.strokeRect(8, 8, 496, 496);
  eCtx.beginPath();
  eCtx.moveTo(256, 0);
  eCtx.lineTo(256, 512);
  eCtx.stroke();
  // Hazard stripe bar
  eCtx.save();
  eCtx.beginPath();
  eCtx.rect(24, 388, 464, 48);
  eCtx.clip();
  eCtx.fillStyle = '#ca8a04';
  eCtx.fillRect(24, 388, 464, 48);
  eCtx.fillStyle = '#111317';
  for (let x = -60; x < 560; x += 44) {
    eCtx.beginPath();
    eCtx.moveTo(x, 388);
    eCtx.lineTo(x + 22, 388);
    eCtx.lineTo(x + 4, 436);
    eCtx.lineTo(x - 18, 436);
    eCtx.closePath();
    eCtx.fill();
  }
  eCtx.restore();
  // Stencil text
  eCtx.fillStyle = '#d1d5db';
  eCtx.font = 'bold 42px sans-serif';
  eCtx.textAlign = 'center';
  eCtx.fillText('EMERGENCY EXIT', 256, 150);
  eCtx.fillStyle = '#9ca3af';
  eCtx.font = 'bold 26px sans-serif';
  eCtx.fillText('SECTOR B3 · WARD 09', 256, 192);

  return {
    wall: finalizeTex(wallC, 1, 1),
    floor: finalizeTex(floorC, 1, 1),
    ceiling: finalizeTex(ceilC, 1, 1),
    locker: finalizeTex(lockC, 1, 1),
    exitDoor: finalizeTex(exitC, 1, 1)
  };
}
