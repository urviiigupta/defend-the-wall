// Defend the Wall: fly the drake and burn the ice walkers. No dependencies.
(() => {
  'use strict';

  const W = 320;
  const H = 180;
  const FEET = 172;                       // where walkers stand
  const WALL = 34;                        // the Wall's outer face
  const SPAN = 118;                       // width of the drake sprite
  const MOUTH = { x: 12, y: 27 };         // on the left-facing sprite
  const AIM = { x: 0.66, y: 0.75 };       // the breath; x follows the way the drake faces
  const REACH = 100;
  const INFERNO_BUTTON = { x: W - 72, y: H - 19, w: 68, h: 15 };
  const { SPRITES, FONTS } = window;

  const TYPES = {
    walker: { w: 14, h: 16, hp: 0.22, speed: 13, damage: 5, points: 10, charge: 0.05 },
    runner: { w: 14, h: 16, hp: 0.16, speed: 28, damage: 5, points: 20, charge: 0.06 },
    giant: { w: 36, h: 44, hp: 1.1, speed: 7, damage: 20, points: 100, charge: 0.2 },
  };

  // Daenerys's dragons, coloured as the books describe them. `fire` runs from the hot core to the fading edge,
  // and `pips` (fire, speed, Inferno) summarise the three multipliers.
  const DRAGONS = {
    drogon: {
      name: 'Drogon', line: 'Black and scarlet. The fiercest fire, but heavy on the wing.', colour: '#ee5560',
      power: 1.35, speed: 0.8, charge: 1, pips: [3, 1, 2], fire: ['#ffd9c2', '#ff5a36', '#d81f33', '#8a1022', '#340712'],
    },
    rhaegal: {
      name: 'Rhaegal', line: 'Green and bronze. The swiftest of the three.', colour: '#93cc6c',
      power: 1, speed: 1.35, charge: 1, pips: [2, 3, 2], fire: ['#fbffd0', '#ffd93b', '#ff8c2a', '#8cbf3f', '#2f6b34'],
    },
    viserion: {
      name: 'Viserion', line: 'Cream and gold. His Inferno returns sooner.', colour: '#f0cd83',
      power: 1, speed: 1, charge: 1.5, pips: [2, 2, 3], fire: ['#ffffff', '#ffefb5', '#f7cc62', '#ee8b38', '#b04336'],
    },
  };
  const NAMES = Object.keys(DRAGONS);

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  const picker = document.getElementById('picker');
  const playArea = document.getElementById('play');

  const sheet = new Image();
  const tinted = {};
  const store = {
    get(key) {
      try { return localStorage.getItem('defend-the-wall-' + key); } catch (e) { return null; }
    },
    set(key, value) {
      try { localStorage.setItem('defend-the-wall-' + key, String(value)); } catch (e) { /* private browsing */ }
    },
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  let mode = 'title';                     // title | play | paused | over
  let game = null;
  let clock = 0;
  let overAt = 0;
  let best = Number(store.get('best')) || 0;
  let chosen = DRAGONS[store.get('dragon')] ? store.get('dragon') : NAMES[0];
  const keys = new Set();
  const pointer = { id: null, used: false, down: false, x: 160, y: 150 };
  const fx = { fire: [], shards: [], pops: [], scorch: [], emit: 0, shake: 0 };
  const snow = Array.from({ length: 80 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(8, 24), big: Math.random() < 0.1 }));

  // ------------------------------------------------------------ run state
  function newGame() {
    game = {
      time: 0, wave: 0, queue: [], spawnIn: 0, banner: 0, rest: 0, walkers: [], spears: [], ravens: [], ravenIn: 7,
      dragon: { x: 40, y: 40, face: 1 }, firing: false, heat: 1, overheated: false, stun: 0, wildfire: 0,
      charge: 0, rain: 0, wall: 100, score: 0, combo: 0, comboLeft: 0, record: false,
    };
    fx.fire.length = fx.shards.length = fx.pops.length = fx.scorch.length = 0;
    nextWave();
    mode = 'play';
  }

  function begin() {
    if (mode === 'over' && clock - overAt < 1) return;
    newGame();
  }

  function nextWave() {
    const n = ++game.wave;
    const queue = [];
    for (let i = 0; i < 5 + n * 4; i++) queue.push(n >= 3 && Math.random() < 0.25 ? 'runner' : 'walker');
    for (let i = 0; i < Math.ceil(n / 2); i++) {
      queue.splice(Math.floor(rand(queue.length / 2, queue.length)), 0, 'giant');
    }
    game.queue = queue;
    game.spawnIn = 1.2;
    game.banner = 2;
    if (n > 1) game.wall = Math.min(100, game.wall + 6);
  }

  const toughness = () => 1 + (game.wave - 1) * 0.15;

  function inferno() {
    if (mode !== 'play' || game.charge < 1) return;
    game.charge = 0;
    game.rain = 1.8;
    fx.shake = 0.7;
  }

  // ------------------------------------------------------------ fire
  // face is -1 (left) or 1 (right)
  const along = (d, x) => d.x + (d.face < 0 ? x : SPAN - 1 - x);
  const mouth = (d) => ({ x: along(d, MOUTH.x), y: d.y + MOUTH.y });
  const centre = (d) => ({ x: along(d, 62), y: d.y + 46 });

  function breathe(dt, dragon, wide) {
    const m = mouth(dragon);
    fx.emit += dt * (wide ? 560 : 400);
    while (fx.emit >= 1) {
      fx.emit -= 1;
      const angle = Math.atan2(AIM.y, AIM.x * dragon.face) + rand(-0.5, 0.5) * (wide ? 0.52 : 0.22);
      const speed = rand(170, 230);
      fx.fire.push({
        x: m.x, y: m.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0,
        life: (REACH / 200) * rand(0.75, 1.15), floor: FEET - rand(0, 5), wide,
      });
    }
  }

  // Is any part of this box inside the breath, or in the splash where it hits the snow?
  function burns(x0, y0, x1, y1) {
    if (!game.firing) return false;
    const m = mouth(game.dragon);
    const wide = game.wildfire > 0;
    const ax = AIM.x * game.dragon.face;
    const toFloor = (FEET - m.y) / AIM.y;
    if (toFloor < REACH && y1 >= FEET - 14) {
      const splash = m.x + ax * toFloor;
      const radius = wide ? 26 : 15;
      if (x1 > splash - radius && x0 < splash + radius) return true;
    }
    for (let i = 0; i <= 2; i++) {
      for (let j = 0; j <= 3; j++) {
        const rx = x0 + ((x1 - x0) * i) / 2 - m.x;
        const ry = y0 + ((y1 - y0) * j) / 3 - m.y;
        const ahead = rx * ax + ry * AIM.y;
        if (ahead > 0 && ahead < REACH && Math.abs(rx * AIM.y - ry * ax) < 4 + ahead * (wide ? 0.27 : 0.14)) return true;
      }
    }
    return false;
  }

  const touchesDragon = (x, y, rx, ry) => {
    const c = centre(game.dragon);
    return ((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2 < 1;
  };

  // ------------------------------------------------------------ events
  function shatter(x, y, count, rx, ry, colours = ['#e3fbff', '#8fd8f2', '#4a8fc0', '#ffc94a']) {
    for (let i = 0; i < count; i++) {
      fx.shards.push({
        x: x + rand(-rx, rx), y: y + rand(-ry, ry), vx: rand(-60, 60), vy: rand(-120, -10), age: 0,
        life: rand(0.5, 1.1), colour: pick(colours), size: Math.random() < 0.35 ? 2 : 1,
      });
    }
  }

  const pop = (x, y, label, colour = '#ffe9bd') => fx.pops.push({ x, y, label, colour, age: 0 });

  function kill(walker) {
    const type = TYPES[walker.type];
    game.combo = game.comboLeft > 0 ? game.combo + 1 : 1;
    game.comboLeft = 1.6;
    const gain = type.points * (1 + Math.floor(game.combo / 5));
    game.score += gain;
    if (game.rain === 0) game.charge = Math.min(1, game.charge + type.charge * 0.8 * DRAGONS[chosen].charge);
    const big = walker.type === 'giant';
    shatter(walker.x + type.w / 2, FEET - type.h / 2, big ? 80 : 18, type.w / 2, type.h / 2);
    pop(walker.x + type.w / 2, FEET - type.h - 8, '+' + gain);
    if (big) fx.shake = 0.4;
  }

  function hitWall(walker) {
    game.wall = Math.max(0, game.wall - TYPES[walker.type].damage);
    game.combo = 0;
    fx.shake = 0.3;
    shatter(WALL + 3, FEET - 14, 24, 3, 14);
  }

  function throwSpear(walker) {
    const x = walker.x + 6;
    const y = FEET - 36;
    const flight = 1.15;
    const gravity = 90;
    const target = centre(game.dragon);
    const tx = target.x + rand(-10, 10);
    const ty = target.y + rand(-8, 8);
    game.spears.push({ x, y, vx: (tx - x) / flight, vy: (ty - y - 0.5 * gravity * flight ** 2) / flight });
  }

  function fall() {
    mode = 'over';
    overAt = clock;
    game.firing = false;
    fx.shake = 1;
    shatter(20, 110, 260, 16, 65, ['#f4f8ff', '#b8e2f6', '#79b0d8', '#3f6a9c']);
    if (game.score > best) {
      best = game.score;
      game.record = true;
      store.set('best', best);
    }
  }

  // ------------------------------------------------------------ update
  function play(dt) {
    const g = game;
    const d = g.dragon;
    g.time += dt;
    g.banner = Math.max(0, g.banner - dt);
    g.stun = Math.max(0, g.stun - dt);
    g.wildfire = Math.max(0, g.wildfire - dt);
    g.comboLeft = Math.max(0, g.comboLeft - dt);

    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const ky = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    const pace = DRAGONS[chosen].speed * (g.stun > 0 ? 0.35 : 1);
    if (kx || ky) {
      pointer.used = false;
      if (kx) d.face = kx;
      d.x += kx * 130 * dt * pace;
      d.y += ky * 110 * dt * pace;
    } else if (pointer.used) {
      // turn toward the side being aimed at, then fly to wherever puts the breath on the pointer
      if (pointer.x > 188) d.face = 1;
      else if (pointer.x < 156) d.face = -1;
      const ease = Math.min(1, dt * 10 * pace);
      const mouthX = d.face < 0 ? MOUTH.x : SPAN - 1 - MOUTH.x;
      d.x += (pointer.x - AIM.x * d.face * 64 - mouthX - d.x) * ease;
      d.y += (pointer.y - AIM.y * 64 - MOUTH.y - d.y) * ease;
    }
    d.x = clamp(d.x, 0, 204);
    d.y = clamp(d.y, -14, 92);

    const wants = pointer.down || keys.has('fire');
    g.firing = wants && !g.overheated && g.stun === 0;
    if (g.firing) {
      breathe(dt, d, g.wildfire > 0);
      if (g.wildfire === 0) g.heat = Math.max(0, g.heat - dt / 2.8);
      if (g.heat === 0) g.overheated = true;
    } else {
      g.heat = Math.min(1, g.heat + dt / 2);
    }
    if (g.overheated && g.heat >= 0.35) g.overheated = false;

    g.spawnIn -= dt;
    if (g.spawnIn <= 0 && g.queue.length) {
      const type = g.queue.shift();
      g.walkers.push({ type, x: W + 2, hp: TYPES[type].hp * toughness(), hot: 0, throwIn: rand(0.8, 2.4), phase: rand(0, 2) });
      g.spawnIn = Math.max(0.16, 1.1 - g.wave * 0.11) * rand(0.5, 1.5);
    }

    if (g.rain > 0) {
      g.rain = Math.max(0, g.rain - dt);
      for (let i = 0; i < 7; i++) {
        fx.fire.push({ x: rand(30, W + 40), y: rand(-30, 0), vx: -70, vy: rand(190, 280), age: 0, life: 1.1, floor: FEET - rand(0, 6), wide: true, streak: true });
      }
    }

    for (const w of g.walkers) {
      const type = TYPES[w.type];
      if (g.rain > 0 || burns(w.x + 2, FEET - type.h + 2, w.x + type.w - 2, FEET - 1)) {
        w.hp -= dt * DRAGONS[chosen].power * (g.wildfire > 0 ? 1.8 : 1) * (g.rain > 0 ? 1.5 : 1);
        w.hot = 0.15;
      }
      w.hot = Math.max(0, w.hot - dt);
      w.x -= type.speed * (1 + (g.wave - 1) * 0.11) * (w.hot > 0 ? 0.35 : 1) * dt;
      if (w.type === 'giant' && g.wave > 1 && w.x < W - 10) {
        w.throwIn -= dt;
        if (w.throwIn <= 0) {
          throwSpear(w);
          w.throwIn = rand(2.6, 4.2);
        }
      }
    }
    g.walkers = g.walkers.filter((w) => {
      if (w.hp <= 0) { kill(w); return false; }
      if (w.x <= WALL) { hitWall(w); return false; }
      return true;
    });

    g.spears = g.spears.filter((s) => {
      s.vy += 90 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (g.rain > 0 || burns(s.x - 3, s.y - 3, s.x + 3, s.y + 3)) {
        shatter(s.x, s.y, 8, 2, 2);
        g.score += 5;
        return false;
      }
      if (touchesDragon(s.x, s.y, 30, 20)) {
        g.stun = 0.9;
        g.heat = Math.max(0, g.heat - 0.35);
        g.combo = 0;
        fx.shake = 0.35;
        shatter(s.x, s.y, 14, 3, 3);
        pop(s.x, s.y - 12, 'SPEARED!', '#8ffcff');
        return false;
      }
      return s.y < H && s.x > -20 && s.x < W + 20;
    });

    g.ravenIn -= dt;
    if (g.ravenIn <= 0) {
      g.ravens.push({ x: W + 10, y: rand(18, 62) });
      g.ravenIn = rand(10, 16);
    }
    g.ravens = g.ravens.filter((r) => {
      r.x -= 46 * dt;
      r.y += Math.sin(g.time * 3) * 10 * dt;
      if (touchesDragon(r.x + 9, r.y + 7, 46, 28)) {
        g.wildfire = 6;
        g.heat = 1;
        g.overheated = false;
        pop(r.x + 9, r.y, 'WILDFIRE!', '#ffc94a');
        return false;
      }
      return r.x > -20;
    });

    if (!g.queue.length && !g.walkers.length) {
      g.rest += dt;
      if (g.rest > 1.2) {
        g.rest = 0;
        nextWave();
      }
    }
    if (g.wall <= 0) fall();
  }

  function update(dt) {
    if (mode === 'paused') return;
    clock += dt;
    if (mode === 'play') play(dt);

    fx.shake = Math.max(0, fx.shake - dt);
    for (const p of fx.fire) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > p.floor && p.vy > 0) {          // splash along the snow
        p.y = p.floor;
        p.vx = p.vx * 0.4 + rand(-55, 55);
        p.vy = -rand(0, 16);
        if (Math.random() < 0.04) fx.scorch.push({ x: p.x, age: 0 });
      }
    }
    fx.fire = fx.fire.filter((p) => p.age < p.life);
    for (const s of fx.shards) {
      s.age += dt;
      s.vy += 240 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > FEET) { s.y = FEET; s.vy = 0; s.vx *= 0.9; }
    }
    fx.shards = fx.shards.filter((s) => s.age < s.life);
    fx.pops = fx.pops.filter((p) => (p.age += dt) < 0.9);
    fx.scorch = fx.scorch.filter((s) => (s.age += dt) < 5);
    for (const f of snow) {
      f.y += f.v * dt;
      f.x += Math.sin(clock + f.v) * 4 * dt;
      if (f.y > H) { f.y = -2; f.x = rand(0, W); }
    }
  }

  // ------------------------------------------------------------ drawing
  function sprite(name, x, y) {
    const [sx, sy, sw, sh] = SPRITES[name];
    ctx.drawImage(sheet, sx, sy, sw, sh, Math.round(x), Math.round(y), sw, sh);
  }

  function rect(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function tint(key, colour) {
    const id = key + colour;
    if (!tinted[id]) {
      const [sx, sy, sw, sh] = SPRITES[FONTS[key].sheet];
      const layer = document.createElement('canvas');
      layer.width = sw;
      layer.height = sh;
      const g = layer.getContext('2d');
      g.drawImage(sheet, sx, sy, sw, sh, 0, 0, sw, sh);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, sw, sh);
      tinted[id] = layer;
    }
    return tinted[id];
  }

  function text(label, x, y, colour = '#f1f5ff', key = 'small', align = 'left') {
    const font = FONTS[key];
    const glyphs = [...label].map((c) => font.glyphs[c] || font.glyphs['?']);
    const width = glyphs.reduce((sum, [, w]) => sum + w, 0);
    const start = Math.round(align === 'center' ? x - width / 2 : align === 'right' ? x - width : x);
    for (const [layer, offset] of [[tint(key, '#060914'), 1], [tint(key, colour), 0]]) {
      let cx = start;
      for (const [gx, w] of glyphs) {
        ctx.drawImage(layer, gx, 0, w, font.height, cx + offset, Math.round(y) + offset, w, font.height);
        cx += w;
      }
    }
  }

  const frameOf = (speed, offset = 0) => [0, 1, 2, 1][Math.floor(clock * speed + offset) % 4];

  function drawDragon(d) {
    sprite(chosen + (d.face < 0 ? '' : 'R') + frameOf(7), d.x, d.y + Math.round(Math.sin(clock * 6)));
  }

  function drawFire() {
    const { fire } = DRAGONS[chosen];
    for (const p of fx.fire) {
      const t = p.age / p.life;
      const colour = fire[t < 0.16 ? 0 : t < 0.36 ? 1 : t < 0.6 ? 2 : t < 0.82 ? 3 : 4];
      const size = 2 + Math.round(t * (p.wide ? 8 : 6));
      rect(p.x - size / 2, p.y - size / 2, size, size, colour);
      if (p.streak && p.vy > 40) {          // the inferno falls in streaks
        for (let i = 1; i < 5; i++) rect(p.x - p.vx * i * 0.008, p.y - p.vy * i * 0.008, 2, 2, fire[i < 3 ? 2 : 3]);
      }
    }
  }

  function bar(label, value, y, colour) {
    text(label, W - 62, y, '#dbe6fb', 'small', 'right');
    rect(W - 59, y, 55, 6, '#060914');
    rect(W - 58, y + 1, 53, 4, '#24365c');
    rect(W - 58, y + 1, Math.round(53 * clamp(value, 0, 1)), 4, colour);
  }

  function hud() {
    const g = game;
    const blink = Math.floor(clock * 6) % 2 === 0;
    text('SCORE ' + g.score, 4, 4, '#ffe9bd', 'caps');
    text('BEST ' + Math.max(best, g.score), 4, 15, '#a9c4ec');
    text('WAVE ' + g.wave, W / 2, 4, '#f1f5ff', 'caps', 'center');
    bar('WALL', g.wall / 100, 4, g.wall > 35 ? '#8fd8f2' : blink ? '#ff5d73' : '#8e2430');
    bar(g.wildfire > 0 ? 'WILDFIRE' : 'FIRE', g.wildfire > 0 ? g.wildfire / 6 : g.heat, 12,
      g.overheated ? (blink ? '#ff5d73' : '#8e2430') : g.wildfire > 0 ? '#ffd45e' : '#ff8c2a');
    bar('INFERNO', g.charge, 20, g.charge >= 1 && blink ? '#ffffff' : '#f4c56c');
    if (g.charge >= 1) {
      const b = INFERNO_BUTTON;
      rect(b.x, b.y, b.w, b.h, blink ? '#ffe9bd' : '#b8924e');
      rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#5a1a26');
      text('INFERNO  X', b.x + b.w / 2, b.y + 4, '#ffe9bd', 'caps', 'center');
    }
    if (g.combo >= 5 && g.comboLeft > 0) text('COMBO x' + (1 + Math.floor(g.combo / 5)), W / 2, 15, '#ffc94a', 'caps', 'center');
    if (g.banner > 0) {
      const hint = g.wave === 1 ? 'Hold to breathe fire!' : g.wave === 2 ? 'Giants throw spears. Burn them!' : 'They keep coming.';
      text('WAVE ' + g.wave, W / 2, 28, '#f1f5ff', 'caps', 'center');
      text(hint, W / 2, 39, '#f4c56c', 'small', 'center');
    }
  }

  function render() {
    if (mode === 'title') return drawCards();
    ctx.imageSmoothingEnabled = false;
    rect(0, 0, W, H, '#070a17');
    ctx.save();
    if (fx.shake > 0 && mode !== 'paused') ctx.translate(Math.round(rand(-2, 2)), Math.round(rand(-2, 2)));
    sprite('backdrop', 0, 0);

    const { wall } = game;
    const sunk = mode === 'over' ? Math.min(160, (clock - overAt) * 80) : 0;
    sprite('wall' + (wall > 75 ? 0 : wall > 50 ? 1 : wall > 25 ? 2 : 3), 0, 30 + sunk);
    for (const s of fx.scorch) rect(s.x - 2, FEET - 1, 5, 2, s.age < 1 ? DRAGONS[chosen].fire[2] : '#56607f');

    const order = [...game.walkers].sort((a, b) => (b.type === 'giant') - (a.type === 'giant'));
    for (const w of order) {
      const type = TYPES[w.type];
      sprite(w.type + (w.hot > 0 ? 'Hot' : '') + (Math.floor(clock * 5 + w.phase) % 2), w.x, FEET - type.h);
      if (w.type === 'giant') {
        const full = TYPES.giant.hp * toughness();
        rect(w.x + 6, FEET - 48, 24, 3, '#060914');
        rect(w.x + 7, FEET - 47, Math.max(0, Math.round((22 * w.hp) / full)), 1, '#8ffcff');
      }
    }
    for (const s of game.spears) {
      const length = Math.hypot(s.vx, s.vy) || 1;
      for (let i = 0; i < 10; i++) {
        rect(s.x - (s.vx / length) * i, s.y - (s.vy / length) * i, i < 3 ? 2 : 1, i < 3 ? 2 : 1, i < 3 ? '#ffffff' : '#8fd8f2');
      }
    }
    if (mode !== 'over' && !(game.stun > 0 && Math.floor(clock * 14) % 2)) drawDragon(game.dragon);
    drawFire();
    for (const r of game.ravens) sprite('raven' + frameOf(8, r.x / 40), r.x, r.y);

    for (const s of fx.shards) rect(s.x, s.y, s.size, s.size, s.colour);
    for (const f of snow) rect(f.x, f.y, f.big ? 2 : 1, f.big ? 2 : 1, f.big ? '#ffffff' : '#b7c8ea');
    ctx.restore();

    if (game.rain > 0 && Math.floor(clock * 10) % 3 === 0) {
      ctx.globalAlpha = 0.18;
      rect(0, 0, W, H, DRAGONS[chosen].fire[2]);
      ctx.globalAlpha = 1;
    }
    for (const p of fx.pops) text(p.label, p.x, p.y - p.age * 14, p.colour, 'small', 'center');

    const blink = Math.floor(clock * 2) % 2 === 0;
    if (mode === 'play') {
      hud();
    } else {
      ctx.globalAlpha = 0.6;
      rect(0, 0, W, H, '#070a17');
      ctx.globalAlpha = 1;
      if (mode === 'paused') {
        text('PAUSED', W / 2, 76, '#f1f5ff', 'caps', 'center');
        text('Click or press P to carry on', W / 2, 90, '#a9c4ec', 'small', 'center');
      } else {
        const [, , tw] = SPRITES.fallen;
        sprite('fallen', (W - tw) / 2, 38);
        text('SCORE ' + game.score, W / 2, 82, '#ffe9bd', 'caps', 'center');
        text(game.record ? 'A new record!' : 'Best ' + best, W / 2, 95, game.record ? '#ffc94a' : '#a9c4ec', 'small', 'center');
        text('You reached wave ' + game.wave, W / 2, 106, '#a9c4ec', 'small', 'center');
        if (clock - overAt > 1 && blink) text('CLICK OR PRESS SPACE TO TRY AGAIN', W / 2, 128, '#f4c56c', 'caps', 'center');
      }
    }
  }

  // ------------------------------------------------------------ dragon picker
  const pips = (n) => '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(3 - n);

  const cards = Object.entries(DRAGONS).map(([id, dragon]) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.style.setProperty('--own', dragon.colour);
    card.innerHTML = `<canvas width="${SPAN}" height="88" aria-hidden="true"></canvas><b>${dragon.name}</b>
      <span>${dragon.line}</span><span class="stats">${['Fire', 'Speed', 'Inferno'].map((label, i) =>
    `<span>${label}</span><span role="img" aria-label="${dragon.pips[i]} of 3">${pips(dragon.pips[i])}</span>`).join('')}</span>`;
    card.addEventListener('click', () => choose(id));
    document.getElementById('dragons').append(card);
    return card;
  });

  function drawCards() {
    cards.forEach((card, i) => {
      const view = card.firstElementChild.getContext('2d');
      const [sx, sy, sw, sh] = SPRITES[NAMES[i] + frameOf(6, i)];
      view.clearRect(0, 0, sw, sh);
      view.drawImage(sheet, sx, sy, sw, sh, 0, 0, sw, sh);
    });
  }

  function choose(id) {
    chosen = id;
    store.set('dragon', id);
    picker.hidden = true;
    playArea.hidden = false;
    fit();
    canvas.focus();
    newGame();
  }

  function showPicker() {
    mode = 'title';
    keys.clear();
    pointer.down = false;
    playArea.hidden = true;
    picker.hidden = false;
    document.getElementById('best').textContent = best ? 'Best score: ' + best : '';
    cards[NAMES.indexOf(chosen)].focus({ preventScroll: true });
  }

  document.getElementById('change').addEventListener('click', showPicker);

  // ------------------------------------------------------------ input
  const KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down', Space: 'fire',
  };

  function pause() {
    if (mode === 'play') mode = 'paused';
    keys.clear();
    pointer.down = false;
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'title') {
      const at = cards.indexOf(document.activeElement);
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
      const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (step && at >= 0) {
        e.preventDefault();
        cards[(at + step + cards.length) % cards.length].focus();
      } else if (digit >= 0) {
        choose(NAMES[digit]);
      }
      return;                             // Space and Enter press the focused card
    }
    if (e.target.closest && e.target.closest('a, button')) return;
    const known = KEYS[e.code] || ['KeyX', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape', 'Enter'].includes(e.code);
    if (!known) return;
    e.preventDefault();
    if (e.repeat) return;
    if (mode === 'over') {
      if (e.code === 'Space' || e.code === 'Enter') begin();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode === 'paused') mode = 'play'; else pause();
      return;
    }
    if (mode === 'paused') mode = 'play';
    if (e.code === 'KeyX' || e.code.startsWith('Shift')) inferno();
    if (KEYS[e.code]) keys.add(KEYS[e.code]);
  });
  addEventListener('keyup', (e) => keys.delete(KEYS[e.code]));
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => document.hidden && pause());

  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left - 2) * W) / (r.width - 4), y: ((e.clientY - r.top - 2) * H) / (r.height - 4) };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.focus();
    const p = toGame(e);
    if (mode === 'over') {
      begin();
      if (mode !== 'play') return;
    } else if (mode === 'paused') {
      mode = 'play';
    } else if (game.charge >= 1 && inside(p, INFERNO_BUTTON)) {
      inferno();
      return;
    }
    Object.assign(pointer, { id: e.pointerId, used: true, down: true, x: p.x, y: p.y });
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const steering = e.pointerType === 'mouse' ? !pointer.down || e.pointerId === pointer.id : e.pointerId === pointer.id;
    if (steering) Object.assign(pointer, { used: true, ...toGame(e) });
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerId === pointer.id) pointer.down = false;
    });
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ------------------------------------------------------------ start
  function fit() {
    const help = document.getElementById('help');
    let scale = Math.min((innerWidth - 8) / W, (innerHeight - help.offsetHeight - 28) / H);
    if (scale >= 2) scale = Math.floor(scale);
    canvas.style.width = Math.floor(W * scale) + 4 + 'px';
    canvas.style.height = Math.floor(H * scale) + 4 + 'px';
  }

  let last = 0;
  let pending = 0;
  function frame(now) {
    pending += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (pending >= 1 / 60) {
      update(1 / 60);
      pending -= 1 / 60;
    }
    render();
    requestAnimationFrame(frame);
  }

  sheet.onload = () => {
    const [x, y, w, h] = SPRITES.title;
    const title = document.getElementById('title');
    title.width = w;
    title.height = h;
    title.style.width = w * 2 + 'px';
    title.getContext('2d').drawImage(sheet, x, y, w, h, 0, 0, w, h);
    showPicker();
    addEventListener('resize', fit);
    last = performance.now();
    requestAnimationFrame(frame);
  };
  sheet.src = window.ATLAS;

  // small hook for automated tests
  window.__wall = { get mode() { return mode; }, get run() { return game; }, get dragon() { return chosen; }, step: update };
})();
