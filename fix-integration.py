from pathlib import Path
p=Path(__file__).parent
f=p/'src/game.js';s=f.read_text()
s=s.replace("this.renderer.outputColorSpace = THREE.SRGBColorSpace;", "this.renderer.outputColorSpace = THREE.SRGBColorSpace;\n    this.film = new FilmPass(this.renderer);")
s=s.replace("this.flashlight.target = this.flashTarget;", """this.flashlight.target = this.flashTarget;
    this.flashlight.castShadow = this.quality !== 'low';
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.bias = -0.0004;
    this.flashlight.shadow.normalBias = 0.025;""")
s=s.replace("this.monster = peaceful ? null : new TheHollow(this.scene, this.difficulty);", "this.monster = peaceful ? null : new TheHollow(this.scene, this.difficulty);\n    if (this.monster) this.monster.doors = this.wardDoors;")
s=s.replace("resolveWallCollision(this.playerPos, 0.44);", "resolveWallCollision(this.playerPos, 0.44);\n        updateDoors(this.wardDoors || [], dt, this.playerPos, this.monster);")
# Doors must continue opening when the player stands still.
s=s.replace("const move = this.controls.getMoveVector();", "if (!this.controls.getMoveVector().moving) updateDoors(this.wardDoors || [], dt, this.playerPos, this.monster);\n    const move = this.controls.getMoveVector();")
f.write_text(s)
# Keep circular module imports limited to functions; no top-level calls.
f=p/'src/physical-ward.js';s=f.read_text()
s=s.replace("  level.materialMaps = maps;", "  level.materialMaps = maps;")
# Opening doors slide into the lintel, avoiding invisible swung-leaf collisions.
s=s.replace("door.mesh.rotation.y = door.open * Math.PI * 0.48;", "door.mesh.position.y = 1.38 + door.open * 2.9;")
f.write_text(s)