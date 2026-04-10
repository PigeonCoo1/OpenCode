# BlockCraft (Minecraft-style Clone)

A browser-based voxel sandbox inspired by Minecraft, built with Three.js.

## Features

- Procedural terrain generation (grass, sand, dirt, stone)
- Tree spawning and collectible crystals
- First-person controls with jump physics
- Block breaking and placing with hotbar
- Desktop controls (mouse + keyboard) and iPhone touch controls
- Day/night lighting cycle
- Boss encounter and win condition (collect 6 crystals, then defeat boss)

## Run it

Because this uses ES modules, run a tiny local server from this folder:

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000> from your computer or iPhone (same Wi‑Fi).

## Desktop controls

- **Click**: lock mouse
- **WASD**: move
- **Space**: jump
- **Mouse**: look
- **Left Click**: break block / damage boss
- **Right Click**: place selected block
- **1-5**: switch hotbar slot

## iPhone controls

- **Left thumb joystick**: move
- **Swipe right side**: look around
- **Break button**: break block / damage boss
- **Place button**: place selected hotbar block
- **Jump button**: jump
- **Tap hotbar slot**: change selected block

## Objective

Collect **6 crystals** hidden on the terrain, then defeat the spawned boss to "beat the game".
