# WARD 09: LAST BREATH（第九病房：最後的呼吸）

**Play Live:** [https://fear.wusper.com](https://fear.wusper.com)

A 3D First-Person Psychological Horror Escape web game built with **Three.js**, **Web Audio API**, and **Vite**, engineered for smooth 60FPS gameplay across **mobile portrait, mobile landscape, and desktop**.

## Gameplay & Features

- Follow worn hospital floor markings and inspect physical components. Horror modes dim component glows so the flashlight and nearby fixtures matter.
- The Hollow reacts to sight and movement noise. It investigates the last place it saw or heard you; crouching and walls reduce, but do not eliminate, noise.
- Recover the four parts, activate the lobby gate, survive the opening cycle, then walk through the doorway. Starting the motor triggers the alarm in horror modes.


- **Atmospheric 3D Hospital Ward**: Explore the abandoned B3 sector of St. Jude Sanatorium (Lobby, Reception, Surgery, Morgue, Pharmacy, Records, Boiler Room, Isolation Wing) with procedural PBR-style textures, dynamic fog, flickering fluorescent lights, and floating dust motes.
- **Smart 3-State Horror AI (`The Hollow`)**: Uses grid BFS pathfinding and 2D line-of-sight raycasting (`PATROL` → `INVESTIGATE` → `CHASE`). Reacts to sprinting footsteps and flashlight beams, and escalates as you collect more Power Cells.
- **Stealth & Hiding Lockers**: Crouch to silence footsteps, toggle your flashlight to stay hidden in darkness, or slip inside metal lockers to peek through the vent slats while The Hollow stalks past.
- **Procedural Spatial Audio**: 100% Web Audio API horror soundscape—sub-bass ambient drone, dynamic proximity heartbeat, footsteps, metallic locker creaks, distant pipe groans, and chase/jumpscare stings with zero external audio downloads.
- **Blueprint Fog-of-War Radar**: Maps visited rooms automatically and glitches with red interference as The Hollow draws near.
- **Full Cross-Device Controls**:
  - **Desktop**: Pointer Lock mouse look, `WASD`/Arrows, `Shift` Sprint, `C` Crouch, `F` Flashlight, `E` Interact/Hide, `M` Radar, `ESC` Pause.
  - **Mobile Portrait & Landscape**: Multi-touch floating virtual joystick (with outer-rim sprint), right-half touch look, ergonomic thumb action cluster, and safe-area notch support.
- **3 Difficulty Modes & Bilingual UI**: Story / Nightmare / Abyss modes with local best-time tracking and instant Traditional Chinese / English switching.

## Development

```bash
npm install
npm run dev
npm run build
```

## License

MIT
