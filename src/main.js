import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

const canvas = document.querySelector("#game");
const statsEl = document.querySelector("#stats");
const hotbarEl = document.querySelector("#hotbar");
const messageEl = document.querySelector("#message");
const tipsEl = document.querySelector("#tips");

const joystickBase = document.querySelector("#joystick-base");
const joystickKnob = document.querySelector("#joystick-knob");
const btnBreak = document.querySelector("#btn-break");
const btnPlace = document.querySelector("#btn-place");
const btnJump = document.querySelector("#btn-jump");

const isTouchDevice = matchMedia("(hover: none) and (pointer: coarse)").matches || "ontouchstart" in window;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x8bc7ff, 20, 120);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 250);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(180, 24, 18),
  new THREE.MeshBasicMaterial({ color: 0x7fc3ff, side: THREE.BackSide }),
);
scene.add(sky);

const sun = new THREE.DirectionalLight(0xfff3d1, 1.2);
sun.position.set(30, 50, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
scene.add(new THREE.AmbientLight(0x7892b8, 0.65));

const chunkSize = 44;
const waterLevel = 7;
const world = new Map();
const blockMeshes = new Map();

const BLOCKS = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAF: 5,
  CRYSTAL: 6,
  SAND: 7,
};

const BLOCK_DEF = {
  [BLOCKS.GRASS]: { color: 0x4a9f2d, solid: true, label: "Grass" },
  [BLOCKS.DIRT]: { color: 0x865631, solid: true, label: "Dirt" },
  [BLOCKS.STONE]: { color: 0x818181, solid: true, label: "Stone" },
  [BLOCKS.WOOD]: { color: 0x916436, solid: true, label: "Wood" },
  [BLOCKS.LEAF]: { color: 0x3a873d, solid: true, label: "Leaf" },
  [BLOCKS.CRYSTAL]: { color: 0x57e3ff, solid: true, label: "Crystal" },
  [BLOCKS.SAND]: { color: 0xd8c38b, solid: true, label: "Sand" },
};

const materialCache = new Map();
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

function key(x, y, z) {
  return `${x}|${y}|${z}`;
}

function getMaterial(color) {
  if (!materialCache.has(color)) {
    materialCache.set(
      color,
      new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.02 }),
    );
  }
  return materialCache.get(color);
}

function getBlock(x, y, z) {
  return world.get(key(x, y, z)) ?? BLOCKS.AIR;
}

function setBlock(x, y, z, type) {
  const k = key(x, y, z);
  if (type === BLOCKS.AIR) {
    world.delete(k);
    const mesh = blockMeshes.get(k);
    if (mesh) {
      scene.remove(mesh);
      blockMeshes.delete(k);
    }
    return;
  }

  world.set(k, type);
  let mesh = blockMeshes.get(k);
  if (!mesh) {
    mesh = new THREE.Mesh(boxGeo, getMaterial(BLOCK_DEF[type].color));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    mesh.userData = { x, y, z };
    blockMeshes.set(k, mesh);
    scene.add(mesh);
  }
  mesh.material = getMaterial(BLOCK_DEF[type].color);
}

function noise2(x, z) {
  return (
    Math.sin(x * 0.15) * 0.65 +
    Math.cos(z * 0.12) * 0.45 +
    Math.sin((x + z) * 0.07) * 0.9 +
    Math.cos((x - z) * 0.05) * 0.5
  );
}

function heightAt(x, z) {
  return Math.floor(10 + noise2(x, z) * 2.8);
}

function generateTree(x, y, z) {
  const height = 3 + ((x + z) & 1);
  for (let i = 0; i < height; i++) setBlock(x, y + i, z, BLOCKS.WOOD);
  for (let ox = -2; ox <= 2; ox++) {
    for (let oz = -2; oz <= 2; oz++) {
      for (let oy = 2; oy <= 4; oy++) {
        const dist = Math.abs(ox) + Math.abs(oz) + Math.abs(oy - 3);
        if (dist < 5) setBlock(x + ox, y + oy, z + oz, BLOCKS.LEAF);
      }
    }
  }
}

function generateWorld() {
  for (let x = -chunkSize; x <= chunkSize; x++) {
    for (let z = -chunkSize; z <= chunkSize; z++) {
      const h = heightAt(x, z);
      for (let y = 0; y <= h; y++) {
        let t = BLOCKS.STONE;
        if (y === h) t = h <= waterLevel + 1 ? BLOCKS.SAND : BLOCKS.GRASS;
        else if (y >= h - 2) t = BLOCKS.DIRT;
        setBlock(x, y, z, t);
      }

      if (h > waterLevel + 2 && Math.random() < 0.02) generateTree(x, h + 1, z);
      if (h > waterLevel + 1 && Math.random() < 0.005) {
        setBlock(x, h + 1, z, BLOCKS.CRYSTAL);
      }
    }
  }
}

generateWorld();

const player = {
  pos: new THREE.Vector3(0, 20, 0),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  speed: 8,
  jump: 8.9,
  onGround: false,
  height: 1.75,
  radius: 0.33,
  health: 100,
  crystals: 0,
};

const inventory = [BLOCKS.GRASS, BLOCKS.DIRT, BLOCKS.STONE, BLOCKS.WOOD, BLOCKS.LEAF];
let selectedSlot = 0;

function showMessage(text, ms = 3000) {
  messageEl.textContent = text;
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => (messageEl.textContent = ""), ms);
}

function renderHotbar() {
  hotbarEl.innerHTML = "";
  inventory.forEach((b, i) => {
    const slot = document.createElement("button");
    slot.className = `slot ${i === selectedSlot ? "active" : ""}`;
    slot.type = "button";
    slot.innerText = `${i + 1}\n${BLOCK_DEF[b].label}`;
    slot.addEventListener("click", () => {
      selectedSlot = i;
      renderHotbar();
    });
    hotbarEl.appendChild(slot);
  });
}
renderHotbar();

const keys = new Set();
const pointer = { locked: false };

if (!isTouchDevice) {
  document.body.addEventListener("click", () => {
    if (!pointer.locked) canvas.requestPointerLock();
  });
  document.addEventListener("pointerlockchange", () => {
    pointer.locked = document.pointerLockElement === canvas;
  });
}

window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code.startsWith("Digit")) {
    const i = Number(e.code.replace("Digit", "")) - 1;
    if (i >= 0 && i < inventory.length) {
      selectedSlot = i;
      renderHotbar();
    }
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("mousemove", (e) => {
  if (!pointer.locked || isTouchDevice) return;
  player.yaw -= e.movementX * 0.0025;
  player.pitch -= e.movementY * 0.0025;
  player.pitch = Math.max(-1.54, Math.min(1.54, player.pitch));
});

const raycaster = new THREE.Raycaster();
let hit = null;
let boss = null;

function spawnBoss() {
  boss = {
    hp: 30,
    mesh: new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 2.7, 2.7),
      new THREE.MeshStandardMaterial({ color: 0x8f2b2b, emissive: 0x300000 }),
    ),
    vel: new THREE.Vector3(),
  };
  boss.mesh.position.set(0, heightAt(0, 0) + 4, -15);
  boss.mesh.castShadow = true;
  scene.add(boss.mesh);
  showMessage("Boss spawned. Hit it with Break!", 4200);
}

function updateLookRay() {
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, "YXZ"));
  raycaster.set(player.pos.clone().add(new THREE.Vector3(0, 1.55, 0)), dir);
  const intersects = raycaster.intersectObjects([...blockMeshes.values(), boss?.mesh].filter(Boolean), false);
  hit = intersects[0] ?? null;
}

function interact(button) {
  updateLookRay();
  if (!hit || hit.distance > 8) return;

  if (boss && hit.object === boss.mesh) {
    if (button === 0) {
      boss.hp -= 1;
      showMessage(`Boss HP: ${boss.hp}`);
      boss.mesh.material.emissive.setHex(0x660000);
      setTimeout(() => boss?.mesh.material.emissive.setHex(0x300000), 90);
      if (boss.hp <= 0) {
        scene.remove(boss.mesh);
        boss = null;
        showMessage("You beat the game! 🎉", 9000);
      }
    }
    return;
  }

  const target = hit.object.userData;
  if (!target) return;

  if (button === 0) {
    const blockType = getBlock(target.x, target.y, target.z);
    if (blockType === BLOCKS.CRYSTAL) {
      player.crystals += 1;
      if (player.crystals >= 6 && !boss) spawnBoss();
      showMessage(`Crystal found (${player.crystals}/6)`);
    }
    setBlock(target.x, target.y, target.z, BLOCKS.AIR);
  }

  if (button === 2) {
    const placePos = hit.point
      .clone()
      .add(hit.face.normal.clone().multiplyScalar(0.51))
      .floor()
      .addScalar(0.5)
      .subScalar(0.5);

    if (
      Math.abs(placePos.x - player.pos.x) < 1 &&
      Math.abs(placePos.y - player.pos.y) < 2 &&
      Math.abs(placePos.z - player.pos.z) < 1
    ) {
      return;
    }

    if (getBlock(placePos.x, placePos.y, placePos.z) === BLOCKS.AIR) {
      setBlock(placePos.x, placePos.y, placePos.z, inventory[selectedSlot]);
    }
  }
}

window.addEventListener("mousedown", (e) => {
  if (!pointer.locked && !isTouchDevice) return;
  interact(e.button);
});
window.addEventListener("contextmenu", (e) => e.preventDefault());

const touchState = {
  moveX: 0,
  moveY: 0,
  joystickId: null,
  lookId: null,
  lookLastX: 0,
  lookLastY: 0,
};

function updateJoystick(touch) {
  const rect = joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = touch.clientX - cx;
  const dy = touch.clientY - cy;
  const max = rect.width * 0.34;
  const len = Math.hypot(dx, dy);
  const nx = len > 0 ? dx / len : 0;
  const ny = len > 0 ? dy / len : 0;
  const clamped = Math.min(len, max);

  touchState.moveX = (nx * clamped) / max;
  touchState.moveY = (ny * clamped) / max;

  joystickKnob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
}

function resetJoystick() {
  touchState.moveX = 0;
  touchState.moveY = 0;
  joystickKnob.style.transform = "translate(0, 0)";
}

if (isTouchDevice) {
  tipsEl.textContent = "iPhone: Left thumb move • Swipe right side look • Break/Place buttons • Jump button";

  canvas.addEventListener(
    "touchstart",
    (e) => {
      for (const t of e.changedTouches) {
        const target = document.elementFromPoint(t.clientX, t.clientY);
        if (target?.closest("#joystick-base")) {
          if (touchState.joystickId == null) {
            touchState.joystickId = t.identifier;
            updateJoystick(t);
          }
        } else if (!target?.closest("button")) {
          if (touchState.lookId == null) {
            touchState.lookId = t.identifier;
            touchState.lookLastX = t.clientX;
            touchState.lookLastY = t.clientY;
          }
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === touchState.joystickId) {
          updateJoystick(t);
        }
        if (t.identifier === touchState.lookId) {
          const dx = t.clientX - touchState.lookLastX;
          const dy = t.clientY - touchState.lookLastY;
          touchState.lookLastX = t.clientX;
          touchState.lookLastY = t.clientY;
          player.yaw -= dx * 0.005;
          player.pitch -= dy * 0.005;
          player.pitch = Math.max(-1.54, Math.min(1.54, player.pitch));
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener("touchend", (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchState.joystickId) {
        touchState.joystickId = null;
        resetJoystick();
      }
      if (t.identifier === touchState.lookId) {
        touchState.lookId = null;
      }
    }
  });

  const holdJump = (value) => {
    if (value) keys.add("Space");
    else keys.delete("Space");
  };

  btnBreak.addEventListener("touchstart", (e) => {
    interact(0);
    e.preventDefault();
  });
  btnPlace.addEventListener("touchstart", (e) => {
    interact(2);
    e.preventDefault();
  });
  btnJump.addEventListener("touchstart", (e) => {
    holdJump(true);
    e.preventDefault();
  });
  btnJump.addEventListener("touchend", () => holdJump(false));

  btnBreak.addEventListener("click", () => interact(0));
  btnPlace.addEventListener("click", () => interact(2));
}

function collides(x, y, z) {
  const minX = Math.floor(x - player.radius);
  const maxX = Math.floor(x + player.radius);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + player.height);
  const minZ = Math.floor(z - player.radius);
  const maxZ = Math.floor(z + player.radius);
  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        const t = getBlock(bx, by, bz);
        if (t !== BLOCKS.AIR && BLOCK_DEF[t]?.solid) return true;
      }
    }
  }
  return false;
}

const clock = new THREE.Clock();

function updatePlayer(dt) {
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const move = new THREE.Vector3();

  if (keys.has("KeyW")) move.add(forward);
  if (keys.has("KeyS")) move.sub(forward);
  if (keys.has("KeyA")) move.sub(right);
  if (keys.has("KeyD")) move.add(right);

  if (isTouchDevice) {
    move.add(forward.clone().multiplyScalar(-touchState.moveY));
    move.add(right.clone().multiplyScalar(touchState.moveX));
  }

  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(player.speed);
    player.vel.x = move.x;
    player.vel.z = move.z;
  } else {
    player.vel.x *= 0.82;
    player.vel.z *= 0.82;
  }

  if (keys.has("Space") && player.onGround) {
    player.vel.y = player.jump;
    player.onGround = false;
  }

  player.vel.y -= 22 * dt;

  const next = player.pos.clone();

  next.x += player.vel.x * dt;
  if (!collides(next.x, player.pos.y, player.pos.z)) player.pos.x = next.x;
  else player.vel.x = 0;

  next.z = player.pos.z + player.vel.z * dt;
  if (!collides(player.pos.x, player.pos.y, next.z)) player.pos.z = next.z;
  else player.vel.z = 0;

  next.y = player.pos.y + player.vel.y * dt;
  if (!collides(player.pos.x, next.y, player.pos.z)) {
    player.pos.y = next.y;
    player.onGround = false;
  } else {
    if (player.vel.y < 0) player.onGround = true;
    player.vel.y = 0;
  }

  if (player.pos.y < -20) {
    player.pos.set(0, 25, 0);
    player.vel.setScalar(0);
    player.health -= 10;
    showMessage("Ouch. Fell into the void (-10 hp)");
  }

  camera.position.copy(player.pos).add(new THREE.Vector3(0, 1.55, 0));
  camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
}

function updateBoss(dt) {
  if (!boss) return;
  const target = player.pos.clone().add(new THREE.Vector3(0, 1, 0));
  const toPlayer = target.sub(boss.mesh.position);
  const dist = toPlayer.length();
  if (dist > 1) {
    toPlayer.normalize();
    boss.vel.x = toPlayer.x * 3;
    boss.vel.z = toPlayer.z * 3;
  }
  boss.vel.y -= 18 * dt;

  const p = boss.mesh.position.clone();
  p.x += boss.vel.x * dt;
  if (!getBlock(Math.round(p.x), Math.floor(boss.mesh.position.y), Math.round(boss.mesh.position.z))) boss.mesh.position.x = p.x;
  p.z = boss.mesh.position.z + boss.vel.z * dt;
  if (!getBlock(Math.round(boss.mesh.position.x), Math.floor(boss.mesh.position.y), Math.round(p.z))) boss.mesh.position.z = p.z;
  p.y = boss.mesh.position.y + boss.vel.y * dt;
  if (!getBlock(Math.round(boss.mesh.position.x), Math.floor(p.y), Math.round(boss.mesh.position.z))) {
    boss.mesh.position.y = p.y;
  } else {
    if (boss.vel.y < -2) boss.vel.y = 7;
    else boss.vel.y = 0;
  }

  if (boss.mesh.position.distanceTo(camera.position) < 1.7) {
    player.health -= 16 * dt;
  }
}

function animate() {
  const dt = Math.min(clock.getDelta(), 0.033);

  const t = clock.elapsedTime * 0.05;
  sun.position.set(Math.cos(t) * 36, 30 + Math.sin(t) * 25, 20);
  sun.intensity = 0.4 + Math.max(0, Math.sin(t)) * 0.9;
  scene.fog.color.setHSL(0.57, 0.7, 0.62 - Math.max(0, -Math.sin(t)) * 0.25);

  updatePlayer(dt);
  updateBoss(dt);
  updateLookRay();

  statsEl.textContent = `XYZ ${player.pos.x.toFixed(1)} ${player.pos.y.toFixed(1)} ${player.pos.z.toFixed(1)} | HP ${Math.max(
    0,
    player.health,
  ).toFixed(0)} | Crystals ${player.crystals}/6 | Blocks ${world.size}`;

  if (player.health <= 0) {
    showMessage("You were defeated. Refresh to restart.", 1e7);
    keys.clear();
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
