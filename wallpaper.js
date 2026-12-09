"use strict";

(() => {
  const canvas = document.getElementById("scene");
  const errorBox = document.getElementById("error");
  const statsBox = document.getElementById("stats");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    errorBox.hidden = false;
    errorBox.textContent = "Serene Waters could not start: Canvas 2D is unavailable.";
    throw new Error(errorBox.textContent);
  }

  const CW = 8;
  const CH = 14;
  const TILE_W = 12;
  const TILE_H = 18;
  const BACKGROUND = "#0c101b";
  const palette = [
    "#202b39", "#303e43", "#455447", "#60664c", "#7e7955",
    "#9c8b62", "#b8a074", "#d5b68b", "#3b4149", "#585851",
    "#797361", "#a38d72", "#29394f", "#374f66", "#506d80",
    "#738e9f", "#9fb6c5", "#c3ceda", "#e3dfe8", "#665044",
    "#917057", "#bc906a", "#deb68a", "#858779", "#d9b786",
    "#303542", "#4b5363", "#6c7585", "#9a98a6", "#3b475b",
    "#88864b", "#c6c774", "#f0df9b"
  ];
  const settings = {
    sceneScale: 100, horizontalOffset: 0, verticalOffset: 0,
    fps: 30, glow: 30, intensity: 60, wildlife: 45, brightness: 100
  };
  const limits = {
    sceneScale: [65, 145], horizontalOffset: [-35, 35],
    verticalOffset: [-12, 12], fps: [10, 30], glow: [0, 100],
    intensity: [0, 100], wildlife: [0, 100], brightness: [50, 140]
  };
  const atlas = document.createElement("canvas");
  const background = document.createElement("canvas");
  const atlasCtx = atlas.getContext("2d");
  const backgroundCtx = background.getContext("2d", { alpha: false });
  if (!atlasCtx || !backgroundCtx) {
    errorBox.hidden = false;
    errorBox.textContent = "Serene Waters could not create its rendering caches.";
    throw new Error(errorBox.textContent);
  }

  let cols = 0;
  let rows = 0;
  let left = 0;
  let top = 0;
  let target = backgroundCtx;
  let time = 0;
  let flowTime = 0;
  let lastFrame = 0;
  let nextFrameAt = 0;
  let timer = 0;
  let animation = 0;
  let refreshPeriod = 0;
  let probeHandle = 0;
  let probeLast = 0;
  let probeCount = 0;
  let probeAttempts = 0;
  let nextCalibration = 0;
  let calibrations = 0;
  const probeSamples = new Float32Array(24);
  let hostPaused = false;
  let failed = false;
  let layoutDirty = true;
  let atlasDirty = true;
  let nextAnimal = 5;
  let nextImpact = 0;
  let nextDrink = 0;
  let eventCount = 0;
  let frames = 0;
  let activeMilliseconds = 0;
  let measuredFrames = 0;
  let sampleCount = 0;
  let sampleIndex = 0;
  let statsUpdated = 0;
  let randomSeed = 84271;
  let leafMask = new Uint8Array(0);
  let leafAccentCount = 0;
  const leafPatterns = [";,", ":'", "';,", ";;"];
  const leafAccents = Array.from({ length: 180 }, () => ({
    x: 0, y: 0, flex: 0, phase: 0, color: 0, pattern: ""
  }));
  const costs = new Float32Array(180);
  const ripples = Array.from({ length: 20 }, () => ({
    active: false, x: 0, y: 0, age: 0, life: 0, size: 0
  }));
  const animals = Array.from({ length: 3 }, () => ({
    active: false, kind: 0, x: 0, y: 0, age: 0, life: 0, splashed: false
  }));
  const showStats = new URLSearchParams(location.search).get("stats") === "1";
  statsBox.hidden = !showStats;

  function random() {
    randomSeed ^= randomSeed << 13;
    randomSeed ^= randomSeed >>> 17;
    randomSeed ^= randomSeed << 5;
    return (randomSeed >>> 0) / 4294967296;
  }

  function hash(x, y, seed = 0) {
    let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function glyph(x, y, char, color) {
    const sx = Math.round((x - left) * CW);
    const sy = Math.round((y - top) * CH);
    if (sx < -CW || sy < -CH || sx >= canvas.width || sy >= canvas.height) return;
    const code = char.charCodeAt(0) - 32;
    if (code <= 0 || code > 94) return;
    target.drawImage(atlas, code * TILE_W, color * TILE_H, TILE_W, TILE_H,
      sx - 2, sy - 2, TILE_W, TILE_H);
  }

  function text(x, y, value, color) {
    for (let i = 0; i < value.length; i++) glyph(x + i, y, value[i], color);
  }

  function sprite(x, y, lines, color) {
    for (let i = 0; i < lines.length; i++) text(x, y + i, lines[i], color);
  }

  function buildAtlas() {
    atlas.width = 95 * TILE_W;
    atlas.height = palette.length * TILE_H;
    atlasCtx.font = "13px Consolas, 'Courier New', monospace";
    atlasCtx.textAlign = "center";
    atlasCtx.textBaseline = "alphabetic";
    const brightness = settings.brightness / 100;
    for (let color = 0; color < palette.length; color++) {
      const rgb = palette[color].slice(1).match(/../g).map(
        channel => Math.min(255, Math.round(parseInt(channel, 16) * brightness))
      );
      atlasCtx.fillStyle = `rgb(${rgb.join(",")})`;
      atlasCtx.shadowColor = atlasCtx.fillStyle;
      atlasCtx.shadowBlur = settings.glow / 45;
      for (let char = 33; char <= 126; char++) {
        atlasCtx.fillText(String.fromCharCode(char),
          (char - 32) * TILE_W + TILE_W / 2, color * TILE_H + 13);
      }
    }
    atlasDirty = false;
  }

  function pondDistance(x, y) {
    return ((x - 127) / 68) ** 2 + ((y - 66) / 18) ** 2;
  }

  function streamCenter(y) {
    return 115 + (20 - y) * 2.9 + Math.sin((20 - y) * 0.45) * 0.7;
  }

  function eraseCells(x, y, width = 1) {
    target.fillStyle = BACKGROUND;
    target.fillRect(Math.round((x - left) * CW), Math.round((y - top) * CH),
      width * CW, CH);
    const row = Math.floor(y - top);
    const start = Math.max(0, Math.floor(x - left));
    const end = Math.min(cols, Math.ceil(x - left + width));
    if (row >= 0 && row < rows && start < end) {
      leafMask.fill(0, row * cols + start, row * cols + end);
    }
  }

  function foliage(cx, cy, rx, ry, shade, seed, opaque = false) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const noise = hash(x, y, seed);
        if (d >= 0.85 + noise * 0.3) continue;
        if (opaque) eraseCells(x, y);
        if (noise > 0.18) {
          const color = shade + (noise > 0.82 ? 2 : noise > 0.5 ? 1 : 0);
          glyph(x, y, ".,;:*\"`"[Math.floor(noise * 7)],
            color);
          const sx = Math.floor(x - left);
          const sy = Math.floor(y - top);
          if (opaque && sx >= 0 && sx < cols && sy >= 0 && sy < rows) {
            leafMask[sy * cols + sx] = color + 1;
          }
        }
      }
    }
  }

  function tree(x, base, height, width, shade, seed, opaque = false) {
    for (let y = Math.floor(base - height); y <= base; y++) {
      const bend = Math.sin((base - y) * 0.053 + seed) * width * 0.5;
      const spread = width * (0.6 + 0.4 * (y - base + height) / height);
      if (opaque) {
        eraseCells(x + bend - Math.floor(spread), y, Math.floor(spread) * 2 + 1);
      }
      for (let dx = -Math.ceil(spread); dx <= spread; dx++) {
        if (Math.abs(dx) > spread) continue;
        const n = hash(dx, y, seed);
        glyph(x + bend + dx, y, dx <= -spread + 1 ? "/" :
          dx >= spread - 1 ? "\\" : "|!:."[Math.floor(n * 4)],
        shade + (dx > 0 && n > 0.48 ? 1 : 0));
      }
    }
    for (let branch = 0; branch < 5; branch++) {
      const direction = branch % 2 ? 1 : -1;
      const by = base - height * (0.45 + branch * 0.1);
      const length = width * 3 + 6 + hash(branch, seed) * 10;
      for (let j = 0; j < length; j++) {
        if (opaque) eraseCells(x + direction * j, by - j * 0.25);
        glyph(x + direction * j, by - j * 0.25, direction > 0 ? "/" : "\\", shade);
      }
      foliage(x + direction * length, by - length * 0.25,
        length * 0.85, height * 0.13, Math.max(1, shade - 1), seed + branch, opaque);
    }
    const rootCount = 3 + Math.floor(hash(seed, 31) * 3);
    const trunkX = x + Math.sin(seed) * width * 0.5;
    for (let root = 0; root < rootCount; root++) {
      const direction = root % 2 ? 1 : -1;
      const length = width * (1.3 + hash(root, seed, 32) * 2.8) + 2;
      const slope = 0.08 + hash(root, seed, 33) * 0.38;
      const curve = hash(root, seed, 34) * 0.9;
      const origin = trunkX + direction * width * (0.25 + root / rootCount * 0.6);
      let previousY = base;
      for (let j = 0; j < length; j++) {
        const rx = origin + direction * j;
        const ry = base + j * slope + Math.sin(j * 0.45 + root) * curve;
        const descending = Math.floor(ry) > Math.floor(previousY);
        if (opaque) eraseCells(rx, ry);
        glyph(rx, ry, descending ? (direction < 0 ? "/" : "\\") : "_",
          shade + (hash(j, root, seed) > 0.7 ? 0 : 1));
        if (j === Math.floor(length * 0.6) && hash(root, seed, 35) > 0.45) {
          text(rx, ry + 0.8, direction < 0 ? "/_" : "_\\", shade);
        }
        previousY = ry;
      }
    }
  }

  function boulder(cx, base, rx, height, seed) {
    for (let y = Math.floor(base - height); y <= base; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const n = hash(x, y, seed);
        const d = ((x - cx) / rx) ** 2 + ((y - base) / height) ** 2;
        if (d > 0.9 + n * 0.15) continue;
        eraseCells(x, y);
        const moss = y < base - height * 0.55 && n > 0.55;
        const color = moss ? 4 : y > base - 1 ? 25 : x < cx ? 27 : 26;
        glyph(x, y, moss ? ";" : d > 0.72 ? (x < cx ? "/" : "\\") :
          ":#%."[Math.floor(n * 4)], color);
      }
    }
  }

  function buildLeafAccents() {
    leafAccentCount = 0;
    let candidates = 0;
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 3; x++) {
        const index = y * cols + x;
        if (!leafMask[index] || !leafMask[index + 1]) continue;
        if (leafMask[index - 2] && leafMask[index + 2] &&
            leafMask[index - cols * 2] && leafMask[index + cols * 2]) continue;
        const wx = Math.ceil(left) + x;
        const wy = Math.ceil(top) + y;
        candidates++;
        // Reservoir sampling spreads a bounded pool across the visible foliage.
        const slot = candidates <= leafAccents.length ? candidates - 1 :
          Math.floor(hash(wx, wy, 3421) * candidates);
        if (slot >= leafAccents.length) continue;
        const accent = leafAccents[slot];
        accent.x = wx;
        accent.y = wy;
        accent.flex = 0.75 + hash(wx, wy, 3422) * 0.5;
        accent.phase = hash(wx, wy, 3423) * Math.PI * 2;
        accent.color = Math.min(7, leafMask[index]);
        accent.pattern = leafPatterns[Math.floor(hash(wx, wy, 3424) * leafPatterns.length)];
        leafAccentCount = Math.min(candidates, leafAccents.length);
      }
    }
  }

  function buildBackground() {
    target = backgroundCtx;
    leafMask.fill(0);
    backgroundCtx.fillStyle = BACKGROUND;
    backgroundCtx.fillRect(0, 0, background.width, background.height);
    for (let sy = 0; sy < rows; sy++) {
      const y = Math.floor(top) + sy;
      for (let sx = 0; sx < cols; sx++) {
        const x = Math.floor(left) + sx;
        const n = hash(x, y, 42);
        const clearing = Math.exp(-(((x - 124) / 85) ** 2));
        if (y < 49) {
          const light = Math.sin((x - y * 0.7) * 0.12);
          if (n < 0.33) {
            glyph(x, y, ".:|'`"[Math.floor(n * 15)],
              light > 0.91 && x > 64 && x < 179 ? 3 : y < 15 ? 0 : 1);
          }
        } else if (n < 0.48 + clearing * 0.24) {
          glyph(x, y, ".,:`;'\""[Math.floor(n * 7) % 7],
            n > 0.52 ? 4 : n > 0.35 ? 3 : 1 + (y > 70 ? 1 : 0));
        }
      }
    }

    for (let x = Math.floor(left / 13) * 13 - 20; x < left + cols + 25; x += 13) {
      const n = hash(x, 0, 95);
      tree(x + n * 6, 44 + n * 8, 44 + n * 16, 1 + n, 1, x + 89);
    }
    // The shelf and rising side walls converge upstream, giving the cliff depth.
    for (let x = 65; x <= 191; x++) {
      const distance = Math.abs(x - 115);
      const shoulder = Math.min(1, (x - 65) / 12, (191 - x) / 12);
      const crest = 20 - Math.max(0, x - 125) * 0.14 + Math.sin(x * 0.11) * 0.65;
      const backEdge = crest - shoulder * (3 + 8 * Math.exp(-(((x - 135) / 37) ** 2)));
      const foot = crest + shoulder *
        (54 - distance * 0.29 + Math.sin(x * 0.11) * 1.2 - crest);
      for (let y = Math.ceil(backEdge); y <= foot; y++) {
        const n = hash(x, y, 50);
        const shelf = y < crest;
        const seam = (y + Math.floor((x - 115) * 0.09)) % 7 === 0;
        const crack = (x + Math.floor(y / 5) * 3) % 17 === 0;
        const wet = x > 104 && x < 128 && !shelf;
        // Opaque rock occludes the distant forest rather than blending into its leaves.
        eraseCells(x, y);
        const color = shelf ? (n > 0.72 ? 27 : 26) : wet ? 29 :
          crack ? 25 : seam ? (distance < 38 ? 28 : 27) :
          distance > 45 ? 26 : n > 0.45 ? 27 : 26;
        glyph(x, y, seam ? "_" : crack ? "/" : shelf ?
          ".,:-"[Math.floor(n * 4)] : ":/\\%#."[Math.floor(n * 6)], color);
      }
      if (x < 108 || x > 122) glyph(x, crest, "_", distance < 40 ? 28 : 27);
    }
    for (let y = 7; y <= 20; y++) {
      const center = streamCenter(y);
      const half = 1 + (y - 7) * 0.32;
      glyph(center - half - 1, y, "/", 28);
      glyph(center + half + 1, y, "\\", 27);
    }
    foliage(73, 24, 9, 3, 3, 10, true);
    foliage(178, 15, 10, 3, 3, 21, true);
    text(98, 21, "____..", 28);
    text(122, 21, "..____", 28);
    text(87, 35, "___..---", 27);
    text(133, 40, "___..---", 27);

    foliage(73, 40, 14, 7, 2, 110, true);
    foliage(90, 45, 13, 6, 3, 111, true);
    foliage(151, 44, 15, 7, 2, 112, true);
    foliage(173, 35, 15, 7, 3, 113, true);
    boulder(80, 48, 10, 7, 120);
    boulder(97, 50, 7, 5, 121);
    boulder(143, 49, 11, 7, 122);
    boulder(166, 40, 9, 6, 123);
    boulder(181, 35, 8, 5, 124);
    boulder(65, 55, 13, 9, 125);
    boulder(185, 53, 13, 9, 126);
    foliage(68, 46, 9, 4, 3, 114, true);
    foliage(92, 50, 7, 3, 3, 115, true);
    foliage(156, 47, 8, 4, 3, 116, true);
    foliage(183, 39, 10, 4, 2, 117, true);
    foliage(55, 55, 10, 5, 3, 118, true);
    foliage(194, 50, 10, 5, 3, 119, true);

    // Near trees cover the cliff, including the spaces within their ASCII silhouettes.
    for (let x = Math.floor(left / 27) * 27 - 25; x < left + cols + 30; x += 27) {
      if (x > 53 && x < 188) continue;
      const n = hash(x, 2, 7);
      tree(x, 63 + n * 10, 69 + n * 20, 2.5 + n * 2, 2, x + 160, true);
    }

    for (let y = 46; y <= 87; y++) {
      for (let x = 54; x <= 200; x++) {
        const d = pondDistance(x, y);
        const n = hash(x, y, 16);
        if (d > 1.15 + n * 0.06) continue;
        if (d > 1) {
          glyph(x, y, ".,:;_\""[Math.floor(n * 6)], n > 0.65 ? 6 : 3);
        } else {
          eraseCells(x, y);
          glyph(x, y, n > 0.66 ? "~" : n > 0.36 ? "-" : ".",
            y < 60 ? 12 : n > 0.7 ? 14 : 13);
          const reflection = Math.sin(x * 0.26 + Math.sin(y * 0.7));
          if (y < 68 && reflection > 0.45 && n > 0.18) {
            glyph(x, y, n > 0.55 ? "|" : ":", 2);
          }
        }
      }
    }
    sprite(68, 61, ["  __", " /%%\\_", "/_#%__\\"], 9);
    sprite(174, 54, ["   __", " _/%%\\", "/___%_\\__"], 10);
    text(73, 71, "_(,,)_", 5);
    text(78, 72, "'--'", 4);
    text(159, 77, "__(,,)__", 5);
    glyph(163, 76, "*", 24);
    text(167, 70, "_(,)_", 4);
    text(91, 80, "__(,,)_", 5);

    for (let i = 0; i < 50; i++) {
      const x = 40 + hash(i, 3) * 186;
      const y = 54 + hash(i, 4) * 35;
      if (pondDistance(x, y) < 1.17 || (x > 188 && x < 222 && y < 69)) continue;
      sprite(x, y, ["\\|/", " | "], i % 4 === 0 ? 6 : 4);
      if (i % 9 === 0) glyph(x + 1, y - 1, "*", 7);
    }
    sprite(52, 75, ["  \\  |  /", "   \\ | /", " --\\|/--", "    |"], 5);
    sprite(218, 73, ["\\  |  /", " \\ | /", "--\\|/--", "   |"], 5);
    text(196, 67, " .:_____:.", 2);

    for (let x = Math.floor(left / 46) * 46 - 40; x < left + cols + 45; x += 46) {
      if (x > 36 && x < 227) continue;
      const n = hash(x, 9);
      tree(x + n * 8, 85 + n * 7, 104 + n * 18, 4 + n * 2, 3, x + 208, true);
    }
    foliage(33, 2, 45, 14, 2, 94, true);
    foliage(211, 0, 45, 15, 2, 95, true);
    foliage(67, -3, 27, 11, 3, 98, true);
    foliage(176, -4, 25, 12, 3, 97, true);
    buildLeafAccents();
    layoutDirty = false;
  }

  function layout() {
    const aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight);
    const baseAspect = (240 * CW) / (90 * CH);
    const zoom = settings.sceneScale / 100;
    let width = 240 / zoom * Math.max(1, aspect / baseAspect);
    let height = 90 / zoom * Math.max(1, baseAspect / aspect);
    // Bound raster memory even on very wide displays or extreme browser sizes.
    const reduction = Math.max(1, Math.sqrt(width * height / 60000));
    width /= reduction;
    height /= reduction;
    cols = Math.ceil(width);
    rows = Math.ceil(height);
    if (leafMask.length !== cols * rows) leafMask = new Uint8Array(cols * rows);
    left = 120 - cols / 2 - settings.horizontalOffset;
    top = 45 - rows / 2 - settings.verticalOffset;
    canvas.width = background.width = cols * CW;
    canvas.height = background.height = rows * CH;
    ctx.imageSmoothingEnabled = false;
    buildBackground();
  }

  function addRipple(x, y, size, life) {
    const ripple = ripples.find(item => !item.active);
    if (!ripple) return;
    ripple.active = true;
    ripple.x = x;
    ripple.y = y;
    ripple.age = 0;
    ripple.life = life;
    ripple.size = size;
  }

  function drawRipple(ripple) {
    const progress = ripple.age / ripple.life;
    const rx = 1 + ripple.size * progress;
    const ry = rx * 0.26;
    const color = progress < 0.35 ? 16 : progress < 0.7 ? 15 : 14;
    const steps = 20 + Math.floor(rx * 2);
    for (let i = 0; i < steps; i++) {
      const angle = i / steps * Math.PI * 2;
      const x = ripple.x + Math.cos(angle) * rx;
      const y = ripple.y + Math.sin(angle) * ry;
      if (pondDistance(x, y) < 0.97) {
        glyph(x, y, Math.abs(Math.sin(angle)) > 0.6 ? "~" : ".", color);
      }
    }
  }

  function update(dt) {
    time += dt;
    flowTime += dt * (0.45 + settings.intensity / 90);
    for (const ripple of ripples) {
      if (ripple.active) {
        ripple.age += dt;
        if (ripple.age >= ripple.life) ripple.active = false;
      }
    }
    if (time >= nextImpact) {
      addRipple(114 + random() * 10, 54 + random() * 2, 10 + random() * 6, 3.2);
      nextImpact = time + 0.6 + random() * 0.55;
    }
    if (settings.wildlife > 0 && time >= nextAnimal) {
      const animal = animals.find(item => !item.active);
      if (animal) {
        animal.active = true;
        animal.kind = random() < 0.7 ? 0 : 1;
        animal.x = animal.kind ? 83 : 91 + random() * 68;
        animal.y = animal.kind ? 74 : 62 + random() * 13;
        animal.age = 0;
        animal.life = animal.kind ? 2.5 : 1.8;
        animal.splashed = false;
        addRipple(animal.x, animal.y, 9, 3.5);
        eventCount++;
      }
      nextAnimal = time + (4 + random() * 9) * (65 / settings.wildlife);
    }
    for (const animal of animals) {
      if (!animal.active) continue;
      animal.age += dt;
      if (animal.age > animal.life * 0.6 && !animal.splashed) {
        animal.splashed = true;
        addRipple(animal.x + (animal.kind ? 7 : 3), animal.y, 13, 4.5);
      }
      if (animal.age >= animal.life) animal.active = false;
    }
    const deerPhase = time % 38;
    if (deerPhase >= 22 && deerPhase < 31 && time >= nextDrink) {
      addRipple(192, 65, 4, 2.6);
      nextDrink = time + 1.4;
    }
  }

  function waterfall() {
    const tick = Math.floor(flowTime * 15);
    for (let y = 7; y <= 20; y++) {
      const center = streamCenter(y);
      const half = 1 + (y - 7) * 0.32;
      for (let x = Math.ceil(center - half); x <= center + half; x++) {
        const n = hash(x, y - tick, 84);
        glyph(x, y, n > 0.5 ? "~" : "-", y < 12 ? 15 : n > 0.65 ? 17 : 16);
      }
    }
    for (let y = 21; y <= 53; y++) {
      const spread = (y - 21) / 32;
      const middle = 115 + Math.sin(y * 0.15) * 1.4;
      const half = 5 + spread * 4;
      for (let x = Math.floor(middle - half); x <= middle + half; x++) {
        const n = hash(x, y - tick, 83);
        const edge = Math.abs(x - middle) / half;
        const char = edge > 0.84 ? ":."[(y + tick) % 2] :
          "|!:'|"[Math.floor(n * 5)];
        glyph(x, y, char, edge > 0.84 ? 15 : n > 0.7 ? 18 : n > 0.3 ? 17 : 16);
      }
    }
    for (let i = 0; i < 56; i++) {
      const phase = (flowTime * (0.7 + hash(i, 6)) + hash(i, 1)) % 1;
      const direction = i % 2 ? 1 : -1;
      const x = 116 + direction * (3 + phase * (8 + hash(i, 5) * 9));
      const y = 53 - Math.sin(phase * Math.PI) * (2 + hash(i, 8) * 4) + phase * 3;
      if (i < 12 + settings.intensity * 0.44) {
        glyph(x, y, phase < 0.5 ? "'" : ".", phase < 0.6 ? 17 : 15);
      }
    }
    for (let i = 0; i < 38; i++) {
      const n = hash(i, Math.floor(flowTime * 8));
      glyph(102 + i * 0.75, 53 + n * 3.4, "~o*."[i % 4], n > 0.5 ? 17 : 16);
    }
  }

  function water() {
    for (let lane = 0; lane < 13; lane++) {
      const y = 55 + lane * 2.1;
      for (let i = 0; i < 12; i++) {
        const x = 65 + ((i * 12.2 + flowTime * (0.9 + lane * 0.09) + lane * 5) % 130);
        const wy = y + Math.sin(x * 0.12 + flowTime * 1.3 + lane) * 0.23;
        if (pondDistance(x, wy) < 0.91) {
          text(x, wy, i % 4 === 0 ? "-~-" : "~", (i + lane) % 5 === 0 ? 16 : 14);
        }
      }
    }
    // A broken reflection beneath the cascade; short marks avoid a solid mirror stripe.
    for (let i = 0; i < 18; i++) {
      const n = hash(i, Math.floor(flowTime * 6));
      const y = 57 + i * 1.25;
      const x = 113 + Math.sin(i * 0.8 + flowTime) * (2 + i * 0.22);
      text(x, y, i % 3 === 0 ? "- ~ -" : "-~", n > 0.6 ? 16 : 15);
    }
    for (const ripple of ripples) if (ripple.active) drawRipple(ripple);
  }

  const deerBody = [
    "    __..---..__",
    "  _/  .   .    \\",
    " /    _____    /",
    " |   /     |  /",
    " |  /      | /",
    " ||        ||",
    " /\\        /\\"
  ];
  const deerAlert = [
    " /\\  /\\",
    " \\ \\/ /",
    "  (o )",
    "  / /",
    " / /",
    "/ /"
  ];
  const deerGrazing = [
    "       /",
    "      / /",
    "     / /",
    "  /\\/ /",
    "  (o /",
    "   \\/"
  ];

  function wildlife() {
    const phase = time % 38;
    const bob = phase < 19 ? Math.sin(time * 1.5) * 0.15 : 0;
    sprite(199, 58, deerBody, 21);
    text(211, 57, phase % 7 < 0.35 ? "/'" : "\\,", 20);
    if (phase < 19 || phase >= 31) {
      sprite(193, 59 + bob, deerGrazing, 21);
      glyph(196, 63 + bob, ".", 22);
      if (Math.floor(time * 2) % 3 === 0) text(195, 65, ",;", 5);
    } else if (phase < 22) {
      sprite(198, 53, deerAlert, 21);
      glyph(201, 55, ".", 18);
      if (phase > 20.5) text(198, 53, "\\/", 22);
    } else {
      sprite(190, 60, [
        "        /",
        "       / /",
        "      / /",
        "   /\\/ /",
        "  (o__/",
        "   \\/"
      ], 21);
      glyph(193, 64, ".", 22);
    }
    if (!animals.some(animal => animal.active && animal.kind === 1)) {
      sprite(80, 74, [" (@.@)", " /|_|\\ "], 5);
    }
    for (const animal of animals) {
      if (!animal.active) continue;
      const p = animal.age / animal.life;
      if (animal.kind === 0) {
        if (p < 0.63) {
          const jump = Math.sin(p / 0.63 * Math.PI);
          text(animal.x + p * 5, animal.y - jump * 2,
            p < 0.32 ? "><>" : "<><", p < 0.4 ? 17 : 15);
        } else if (p < 0.8) {
          text(animal.x + 2, animal.y - 0.5, ".'*'.", 17);
        }
      } else if (p < 0.7) {
        const jump = Math.sin(p / 0.7 * Math.PI);
        text(animal.x + p * 10, animal.y - jump * 3.5, p < 0.4 ? "@_@" : "(,)", 6);
      }
    }
  }

  function atmosphere() {
    const breeze = settings.intensity / 100;
    for (let i = 0; i < 10; i++) {
      const x = 55 + hash(i, 14) * 136;
      const y = 14 + hash(i, 15) * 48;
      const phase = (time * (0.018 + hash(i, 18) * 0.025) + hash(i, 16)) % 1;
      if (i < 3 + breeze * 7) {
        glyph(x + Math.sin(time * 0.2 + i) * 2, y + phase * 10, ".", 3);
      }
    }
    if (settings.wildlife > 0) {
      for (let i = 0; i < 12; i++) {
        if (hash(i, 61) > settings.wildlife / 100) continue;
        const cycle = 9 + hash(i, 62) * 9;
        const phase = (time / cycle + hash(i, 63)) % 1;
        if (phase >= 0.24) continue;
        const pulse = Math.sin(phase / 0.24 * Math.PI);
        const x = 56 + hash(i, 64) * 138 + Math.sin(time * 0.43 + i) * 3;
        const y = 44 + hash(i, 65) * 31 + Math.sin(time * 0.65 + i * 2) * 0.8;
        target.globalAlpha = pulse;
        glyph(x, y, pulse > 0.8 ? "*" : ".", pulse > 0.8 ? 32 : pulse > 0.4 ? 31 : 30);
      }
      target.globalAlpha = 1;
    }
    for (let i = 0; i < Math.floor(breeze * 12); i++) {
      const phase = (flowTime * 0.025 + hash(i, 24)) % 1;
      const x = 48 + hash(i, 25) * 143 + Math.sin(phase * 9 + i) * 8;
      const y = 10 + phase * 73;
      glyph(x, y, ",;'`"[Math.floor(phase * 16) % 4], i % 3 === 0 ? 7 : 5);
    }
    if (breeze > 0) {
      const gust = 0.55 + Math.sin(time * 0.23 + Math.sin(time * 0.07)) * 0.45;
      for (let i = 0; i < leafAccentCount; i++) {
        const accent = leafAccents[i];
        const wave = time * 0.85 - accent.x * 0.025;
        const sway = (Math.sin(wave) + Math.sin(wave * 1.7 + accent.phase) * 0.18) *
          breeze * accent.flex * (0.35 + gust * 0.85);
        const lift = Math.sin(wave + accent.phase * 0.1) * breeze * gust * 0.2;
        text(accent.x + sway, accent.y + lift, accent.pattern, accent.color);
      }
    }
    // Hovering dragonfly: a slow orbit rather than another particle system.
    const dragonflyPhase = time % 27;
    if (settings.wildlife > 0 && dragonflyPhase > 15 && dragonflyPhase < 23) {
      const x = 151 + Math.sin(time * 0.8) * 12;
      const y = 61 + Math.sin(time * 1.7);
      text(x, y, Math.floor(time * 15) % 2 ? "-+-" : "'|'", 7);
    }
  }

  function isPaused() {
    return hostPaused || document.hidden || failed;
  }

  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    cancelAnimationFrame(probeHandle);
    timer = 0;
    animation = 0;
    probeHandle = 0;
    lastFrame = 0;
    nextFrameAt = 0;
  }

  function requestCalibration() {
    nextCalibration = 0;
  }

  function startCalibration(now) {
    if (probeHandle || isPaused()) return;
    probeLast = 0;
    probeCount = 0;
    probeAttempts = 0;
    nextCalibration = now + 5000;
    probeHandle = requestAnimationFrame(probeFrame);
  }

  // A brief, bounded probe tracks the active display, including duplicated or power-saving modes.
  function probeFrame(now) {
    probeHandle = 0;
    if (isPaused()) return;
    if (probeLast) {
      const delta = now - probeLast;
      if (delta >= 4 && delta <= 55) probeSamples[probeCount++] = delta;
    }
    probeLast = now;
    if (++probeAttempts < 48 && probeCount < probeSamples.length) {
      probeHandle = requestAnimationFrame(probeFrame);
      return;
    }
    if (probeCount < 12) return;
    const sorted = probeSamples.subarray(0, probeCount).sort();
    const median = sorted[probeCount >> 1];
    const low = sorted[probeCount >> 2];
    const high = sorted[(probeCount * 3) >> 2];
    if (high - low > median * 0.15) return;
    refreshPeriod = median;
    calibrations++;
    nextCalibration = now + 30000;
  }

  function frameStride() {
    if (!refreshPeriod) return 0;
    const refreshesPerFrame = 1000 / refreshPeriod / settings.fps;
    return Math.max(1, Math.ceil(refreshesPerFrame - 0.05));
  }

  function requestFrameNow() {
    if (!isPaused() && !timer && !animation) animation = requestAnimationFrame(frame);
  }

  // Wake one refresh plus a coarse Windows timer tick (~15.6 ms) early, then wait on rAF,
  // so battery-mode timer slack cannot miss the target vblank.
  function scheduleNext(now) {
    const lead = refreshPeriod ? refreshPeriod + 16 : 5;
    const delay = nextFrameAt - now - lead;
    if (delay > 1) schedule(delay);
    else requestFrameNow();
  }

  function schedule(delay = 0) {
    if (isPaused() || timer || animation) return;
    timer = setTimeout(() => {
      timer = 0;
      animation = requestAnimationFrame(frame);
    }, delay);
  }

  function frame(now) {
    animation = 0;
    if (isPaused()) return;
    const start = performance.now();
    if (start >= nextCalibration) startCalibration(start);
    const stride = frameStride();
    const interval = stride ? stride * refreshPeriod : 1000 / settings.fps;
    const tolerance = stride ? refreshPeriod * 0.5 : 1.5;
    if (nextFrameAt && now < nextFrameAt - tolerance) {
      scheduleNext(now);
      return;
    }
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.15) : 0;
    lastFrame = now;
    if (atlasDirty) {
      buildAtlas();
      layoutDirty = true;
    }
    if (layoutDirty) layout();
    target = ctx;
    ctx.drawImage(background, 0, 0);
    update(dt);
    water();
    waterfall();
    wildlife();
    atmosphere();
    frames++;
    activeMilliseconds += dt * 1000;
    if (dt > 0) measuredFrames++;
    const elapsed = performance.now() - start;
    costs[sampleIndex] = elapsed;
    sampleIndex = (sampleIndex + 1) % costs.length;
    sampleCount = Math.min(sampleCount + 1, costs.length);
    if (showStats && now - statsUpdated > 1000) {
      const stats = getStats();
      statsBox.textContent = `${stats.actualFps.toFixed(1)} / ${settings.fps} FPS\n` +
        `Display: ${stats.refreshHz ? stats.refreshHz.toFixed(2) + " Hz" : "measuring"}` +
        `${stats.frameStride ? ` | every ${stats.frameStride} refreshes = ${stats.targetFps.toFixed(2)} FPS` : ""}\n` +
        `Draw: ${stats.averageDrawMs.toFixed(2)} ms avg / ${stats.maxDrawMs.toFixed(2)} ms max\n` +
        `Canvas buffers: ${stats.canvasBufferMiB.toFixed(1)} MiB (not total process memory)\n` +
        `Ripples: ${stats.activeRipples}/20 | wildlife events: ${eventCount}`;
      statsUpdated = now;
    }
    if (stride) {
      // Re-anchor to the actual vblank timestamp so estimate errors cannot accumulate.
      nextFrameAt = now + interval;
    } else {
      nextFrameAt = (nextFrameAt || now) + interval;
      if (nextFrameAt < now) nextFrameAt = now + interval;
    }
    scheduleNext(performance.now());
  }

  function getStats() {
    let total = 0;
    let max = 0;
    for (let i = 0; i < sampleCount; i++) {
      total += costs[i];
      max = Math.max(max, costs[i]);
    }
    return {
      frames, time, flowTime, paused: isPaused(), scheduled: Boolean(timer || animation),
      settings: { ...settings }, wildlifeEvents: eventCount,
      refreshHz: refreshPeriod ? 1000 / refreshPeriod : 0,
      frameStride: frameStride(),
      targetFps: refreshPeriod ? 1000 / (frameStride() * refreshPeriod) : settings.fps,
      calibrations,
      actualFps: activeMilliseconds > 0 ? measuredFrames * 1000 / activeMilliseconds : 0,
      averageDrawMs: sampleCount ? total / sampleCount : 0,
      maxDrawMs: max, sampleCount,
      activeRipples: ripples.filter(item => item.active).length,
      activeAnimals: animals.filter(item => item.active).length,
      leafClusters: leafAccentCount, leafMaskBytes: leafMask.byteLength,
      columns: cols, rows, width: canvas.width, height: canvas.height,
      canvasBufferMiB: (canvas.width * canvas.height * 2 + atlas.width * atlas.height) * 4 / 1048576
    };
  }

  window.livelyPropertyListener = (name, value) => {
    if (!Object.hasOwn(limits, name)) {
      console.warn("Serene Waters: unknown Lively property:", name);
      return;
    }
    if ((typeof value !== "number" && typeof value !== "string") ||
        String(value).trim() === "" || !Number.isFinite(Number(value))) {
      console.error("Serene Waters: invalid value for", name, value);
      return;
    }
    const [min, max] = limits[name];
    const numeric = Math.round(Math.max(min, Math.min(max, Number(value))));
    if (settings[name] === numeric) return;
    settings[name] = numeric;
    if (name === "glow" || name === "brightness") atlasDirty = true;
    if (name === "sceneScale" || name.endsWith("Offset")) layoutDirty = true;
    if (name === "wildlife") {
      nextAnimal = time + 3;
      if (numeric === 0) {
        for (const animal of animals) animal.active = false;
      }
    }
    stop();
    schedule();
  };

  window.livelyWallpaperPlaybackChanged = data => {
    let state;
    try {
      state = typeof data === "string" ? JSON.parse(data) : data;
    } catch (error) {
      console.error("Serene Waters: invalid Lively pause JSON.", error);
      return;
    }
    if (!state || typeof state.IsPaused !== "boolean") {
      console.error("Serene Waters: pause event requires a boolean IsPaused.", data);
      return;
    }
    hostPaused = state.IsPaused;
    stop();
    if (!hostPaused) {
      requestCalibration();
      schedule();
    }
  };

  window.sereneWaters = Object.freeze({ getStats });
  addEventListener("resize", () => {
    layoutDirty = true;
    requestCalibration();
    schedule();
  });
  function watchResolution() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => {
      requestCalibration();
      watchResolution();
    }, { once: true });
  }
  watchResolution();
  if (screen.addEventListener) screen.addEventListener("change", requestCalibration);
  document.addEventListener("visibilitychange", () => {
    stop();
    if (!document.hidden) {
      requestCalibration();
      schedule();
    }
  });
  addEventListener("pagehide", stop);
  addEventListener("pageshow", () => schedule());
  addEventListener("error", event => {
    failed = true;
    stop();
    errorBox.hidden = false;
    errorBox.textContent = `Serene Waters stopped: ${event.message || "unknown rendering error"}`;
  });
  schedule();
})();
