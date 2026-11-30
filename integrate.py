from pathlib import Path
p=Path(__file__).parent
f=p/'src/game.js'; s=f.read_text()
s="import { applyPhysicalMaterials, buildWardDoors, updateDoors, doorBlocksSight } from './physical-ward.js';\nimport { FilmPass } from './film-pass.js';\n"+s
s=s.replace("this.renderer.outputColorSpace = THREE.SRGBColorSpace;","this.renderer.outputColorSpace = THREE.SRGBColorSpace;\n    this.renderer.shadowMap.enabled = true;\n    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;")
s=s.replace("this.scene.add(this.flashlight, this.flashlightTarget);","this.scene.add(this.flashlight, this.flashlightTarget);\n    this.flashlight.castShadow = true;\n    this.flashlight.shadow.mapSize.set(1024, 1024);\n    this.flashlight.shadow.bias = -0.0004;\n    this.flashlight.shadow.normalBias = 0.025;\n    this.film = new FilmPass(this.renderer);")
s=s.replace("this.renderer.setSize(w, h, false);","this.renderer.setSize(w, h, false);\n    this.film?.resize(w, h);")
s=s.replace("this.level = buildWardLevel(this.scene, this.textures, this.quality, peaceful);","this.level = buildWardLevel(this.scene, this.textures, this.quality, peaceful);\n    applyPhysicalMaterials(this.level, this.quality, peaceful);\n    this.wardDoors = buildWardDoors(this.level);")
s=s.replace("this.ambientLight = new THREE.AmbientLight(0x283342, 0.68);","this.ambientLight = new THREE.AmbientLight(0x47505a, 0.22);")
s=s.replace("this.monster = new TheHollow(this.scene, this.difficulty);","this.monster = new TheHollow(this.scene, this.difficulty);\n      this.monster.doors = this.wardDoors;")
s=s.replace("if (tgt.type === 'part') {","if (tgt.type === 'door') {\n      item.target = item.target ? 0 : 1;\n      this.audio.playLocker(Boolean(item.target));\n      if (this.monster && this.monster.position.distanceTo(item.position) < 11) this.monster.alertToPosition(item.position);\n      return;\n    }\n\n    if (tgt.type === 'part') {")
s=s.replace("if (!hasLineOfSight(this.playerPos.x, this.playerPos.z, pos.x, pos.z)) return;","if (!hasLineOfSight(this.playerPos.x, this.playerPos.z, pos.x, pos.z)) return;\n      if (obj.type !== 'door' && doorBlocksSight(this.wardDoors || [], this.playerPos.x, this.playerPos.z, pos.x, pos.z)) return;")
s=s.replace("for (const lk of this.level.lockers) {","for (const door of this.wardDoors || []) {\n      consider(door, door.position, 2.8, this.lang === 'zh' ? (door.target ? '關閉病房門' : '推開病房門') : (door.target ? 'Close ward door' : 'Open ward door'));\n    }\n    for (const lk of this.level.lockers) {")
s=s.replace("const moved = Math.hypot", "updateDoors(this.wardDoors || [], dt, this.playerPos, this.monster);\n    const moved = Math.hypot")
s=s.replace("this.renderer.render(this.scene, this.camera);","this.film.render(this.scene, this.camera, this.isPeaceful());")
s=s.replace("this.dangerOverlay.style.opacity = String((terror * 0.85).toFixed(3));","this.dangerOverlay.style.opacity = String((terror * 0.22).toFixed(3));")
f.write_text(s)
f=p/'src/monster.js'; s=f.read_text()
s="import { doorBlocksSight } from './physical-ward.js';\n"+s
s=s.replace("const clear = hasLineOfSight(this.position.x, this.position.z, pPos.x, pPos.z);","const clear = hasLineOfSight(this.position.x, this.position.z, pPos.x, pPos.z) && !doorBlocksSight(this.doors || [], this.position.x, this.position.z, pPos.x, pPos.z);")
s=s.replace("this.auraLight.intensity = 3.6 + Math.sin(this.animTime * 3.2) * 0.8;","this.auraLight.intensity = 0.12;")
f.write_text(s)