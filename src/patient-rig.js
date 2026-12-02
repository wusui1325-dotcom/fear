import * as THREE from 'three';

// Build the ward patient's silhouette from elliptical sections rather than a
// rigid stack of boxes. Off-axis sections give the gown its collapsed shoulder.
export function buildPatient(owner) {
  const root = new THREE.Group();
  const material = (color, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness: metalness ? 0.46 : 0.87 });
  const linen = material(0x829292), binding = material(0xbab39d);
  const skin = material(0x898275), leather = material(0x493c36);
  const shadow = material(0x231f22), steel = material(0x82817b, 0.6);
  const glaze = material(0xd5c9af), iris = new THREE.MeshBasicMaterial({ color: 0xd38c54 });
  const ball = new THREE.SphereGeometry(1, 14, 10);
  function joint(parent, x, y, z) {
    const g = new THREE.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function mesh(parent, geometry, mat, x, y, z) {
    const m = new THREE.Mesh(geometry, mat);
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function oval(parent, mat, x, y, z, rx, ry, rz) {
    const m = mesh(parent, ball, mat, x, y, z);
    m.scale.set(rx, ry, rz);
    return m;
  }
  function wrap(parent, mat, y, top, bottom, height, depth) {
    const m = mesh(parent, new THREE.CylinderGeometry(top, bottom, height, 16), mat, 0, y, 0);
    m.scale.z = depth;
    return m;
  }
  function loft(parent, mat, rings, pleats = 0) {
    const vertices = [], indices = [], n = 32;
    rings.forEach(([y, rx, rz, dx, dz], j) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2 * Math.PI / n, fold = 1 + pleats * Math.cos(8 * a);
        vertices.push(dx + rx * fold * Math.sin(a),
          y + (!j ? pleats * Math.sin(3 * a + 0.4) : 0), dz + rz * fold * Math.cos(a));
        if (j) {
          const lo = (j - 1) * n + i, next = (j - 1) * n + (i + 1) % n;
          indices.push(lo, next, lo + n, next, next + n, lo + n);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return mesh(parent, g, mat, 0, 0, 0);
  }

  const trunk = joint(root, 0, 1.08, 0);
  owner.trunk = trunk;
  loft(trunk, linen, [
    [-0.31, .27, .205, -.02, -.02], [.07, .215, .16, 0, -.015],
    [.30, .19, .145, -.025, -.045], [.64, .30, .18, -.035, -.035],
    [.84, .316, .155, -.02, .013], [.94, .112, .10, .012, .09]
  ], .075);
  oval(trunk, skin, .01, .96, .094, .096, .15, .095);
  wrap(trunk, leather, .32, .213, .211, .079, .87).position.set(-.023,.32,-.035);
  mesh(trunk, new THREE.BoxGeometry(.086,.064,.019), steel, .032,.32,.153);
  // Stitched admission patch and slanted shoulder restraint.
  mesh(trunk, new THREE.BoxGeometry(.10,.056,.012), binding, -.14,.70,.142);
  oval(trunk, leather, .11,.61,.14,.048,.31,.022).rotation.z = -.53;

  const head = owner.headGroup = joint(root, 0, 2.24, .14);
  oval(head, binding, 0,.033,-.016,.181,.228,.165);
  // Porcelain brow, recessed optical cups and brass witness lenses.
  oval(head, glaze, 0,.073,.085,.183,.165,.133);
  for (const s of [-1,1]) {
    oval(head, shadow, s*.081,.081,.199,.064,.046,.021).rotation.z = s*.18;
    oval(head, iris, s*.081,.079,.22,.014,.018,.009);
    oval(head, steel, s*.178,-.046,.015,.023,.033,.034);
  }
  oval(head, shadow, 0,-.079,.092,.127,.095,.088);
  const jaw = owner.jawGroup = joint(head, 0,-.047,.013);
  oval(jaw, glaze, 0,-.081,.101,.142,.057,.108);
  for (let i=-2; i<=2; i++) {
    oval(jaw, shadow, i*.039,-.079,.207-.006*i*i,.009,.022,.005);
  }

  owner.limbs = [-1,1].map(s => {
    const hip = joint(root,s*.127,1.06,0);
    oval(hip, shadow,0,-.25,0,.091,.278,.087);
    const knee = joint(hip,0,-.52,0);
    oval(knee, binding,0,-.242,0,.068,.278,.073);
    wrap(knee, leather,-.16,.071,.070,.047,1.04);
    const ankle = joint(knee,0,-.52,0);
    oval(ankle, leather,0,-.02,.055,.082,.059,.15);
    const shoulder = joint(trunk,s*.30,.816,s*.017);
    oval(shoulder, linen,0,-.104,0,.123,.194,.12);
    oval(shoulder, skin,0,-.29,0,.073,.203,.074);
    const elbow = joint(shoulder,0,-.458,0);
    oval(elbow, skin,0,-.227,0,.065,.26,.067);
    wrap(elbow,s < 0 ? binding : leather,-.37,.058,.052,.081,1.1);
    const hand = joint(elbow,0,-.463,0);
    oval(hand, skin,0,-.054,0,.066,.099,.038);
    for (let i=0;i<4;i++) {
      const digit = oval(hand, skin,(i-1.5)*.029,-.159,.017,.014,.078-.011*Math.abs(1-i),.015);
      digit.rotation.x = -.25;
      digit.rotation.z = (i-1.5)*.084;
    }
    oval(hand, skin,-s*.061,-.085,.025,.018,.057,.02).rotation.z = -s*.39;
    return { hip,knee,ankle,shoulder,elbow,hand,s };
  });
  [owner.armL,owner.armR] = owner.limbs.map(l => l.shoulder);
  [owner.legL,owner.legR] = owner.limbs.map(l => l.hip);
  owner.auraLight = new THREE.PointLight(0xcb9174, 2.4, 7, 2);
  owner.auraLight.position.set(0,2.15,.49);
  root.add(owner.auraLight);
  return root;
}

// Equal-length two-link IK. In stance the ankle retreats by exactly the
// distance travelled; in swing it clears the floor and returns to heel strike.
export function posePatient(m, dt, distance, stunned = false) {
  const stride = 1.72, old = m.gaitPhase;
  m.gaitPhase += distance / stride;
  const contact = Math.floor(old*2) !== Math.floor(m.gaitPhase*2);
  m.gaitPhase %= 1;
  const moving = distance > .00001;
  m.gaitWeight += ((moving ? 1 : 0)-m.gaitWeight)*(1-Math.exp(-dt*(moving ? 16 : 8)));
  const w = m.gaitWeight, t = m.animTime, breath = Math.sin(t*1.8);
  const chase = !stunned && m.state === 'CHASE';
  const sway = Math.sin(m.gaitPhase*2*Math.PI)*w;
  for (const [i,l] of m.limbs.entries()) {
    const p = (m.gaitPhase + .5*i)%1, swing = Math.max(0,2*p-1);
    const z = stride*.25*(p < .5 ? 1-4*p : -Math.cos(Math.PI*swing))*w;
    const height = .079 + .148*Math.sin(Math.PI*swing)**2*w;
    const down = l.hip.position.y-height;
    const bend = Math.acos(Math.min(1,Math.hypot(down,z)/1.04));
    l.hip.rotation.x = -Math.atan2(z,down)-bend;
    l.knee.rotation.x = 2*bend;
    l.ankle.rotation.x = -l.hip.rotation.x-l.knee.rotation.x;
    l.shoulder.rotation.set(stunned ? -.66 : (chase ? -.85 : -.12)+z*.98,0,l.s*.13);
    l.elbow.rotation.x = stunned ? -1.53 : (l.s < 0 ? -.91 : -.32)-z*.38;
    l.hand.rotation.z = l.s*(.14+.09*breath);
  }
  m.trunk.rotation.set(stunned ? .19 : .05+.021*breath, -.085*sway, -.052+.04*sway);
  m.headGroup.rotation.set(stunned ? .3 : -.035+.022*breath,
    m.state === 'INVESTIGATE' ? .35*Math.sin(t*1.3) : .082*Math.sin(t*.87),
    stunned ? -.33 : -.083-.035*sway);
  m.jawGroup.rotation.x = (stunned ? .27 : chase ? .44 : .12)+.045*breath;
  return moving && contact;
}