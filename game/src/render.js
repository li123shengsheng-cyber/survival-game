// Drawing only: the world's state and the current screen in, pixels
// out. A camera follows the player across the 2560x1600 wilds; the
// 1280x720 view scales to the window. Night darkens the world and the
// campfire (and the player) cut warm pools of light out of it. The
// HUD shows health, hunger, the day clock, the inventory and the
// build costs — everything a survivor needs at a glance.
import { COSTS, FONT, PALETTE, PLAYER, SURVIVAL, VIEW, WORLD } from './config.js';
import { daylight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const camera = { x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, 5);
    context.fill();
    context.fillStyle = color;
    if (frac > 0) {
      roundRect(x + 2, y + 2, Math.max(4, (w - 4) * Math.min(1, frac)), h - 4, 4);
      context.fill();
    }
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    roundRect(x, y, w, h, 5);
    context.stroke();
    text(label, x + 8, y + h / 2, 14, '#fff', 'left', 'middle');
  }

  function drawGround(state, light) {
    // Grass shifts from green by day to near-black by night.
    const g = context.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, light > 0.6 ? '#557d42' : '#2c4a28');
    g.addColorStop(1, light > 0.6 ? '#466f38' : '#223a20');
    context.fillStyle = g;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    // Soft patches of dry grass.
    context.fillStyle = light > 0.6 ? 'rgba(120,140,70,0.25)' : 'rgba(90,110,55,0.2)';
    for (let i = 0; i < 26; i += 1) {
      const px = ((i * 977) % WORLD.width);
      const py = ((i * 613) % WORLD.height);
      context.beginPath();
      context.ellipse(px, py, 180, 110, (i % 5) * 0.5, 0, TAU);
      context.fill();
    }
    // Decor: tufts, flowers, pebbles.
    for (const d of state.decor) {
      if (d.kind === 'tuft') {
        context.strokeStyle = light > 0.6 ? '#3d6b2f' : '#26401f';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(d.x - 5 * d.s, d.y);
        context.lineTo(d.x - 7 * d.s, d.y - 9 * d.s);
        context.moveTo(d.x, d.y);
        context.lineTo(d.x, d.y - 11 * d.s);
        context.moveTo(d.x + 5 * d.s, d.y);
        context.lineTo(d.x + 7 * d.s, d.y - 9 * d.s);
        context.stroke();
      } else if (d.kind === 'flower') {
        context.fillStyle = light > 0.6 ? '#d98ab0' : '#6b4a5a';
        context.beginPath();
        context.arc(d.x, d.y, 3 * d.s, 0, TAU);
        context.fill();
      } else {
        context.fillStyle = '#00000033';
        context.beginPath();
        context.ellipse(d.x, d.y, 5 * d.s, 3 * d.s, 0, 0, TAU);
        context.fill();
      }
    }
    // World edge: a ring of dark pines marks the boundary.
    context.fillStyle = '#1e3a1c';
    for (let x = 0; x < WORLD.width; x += 90) {
      drawPine(x, 18, 1.1, light);
      drawPine(x, WORLD.height - 18, 1.1, light);
    }
    for (let y = 0; y < WORLD.height; y += 90) {
      drawPine(18, y, 1.1, light);
      drawPine(WORLD.width - 18, y, 1.1, light);
    }
  }

  function drawPine(x, y, s, light) {
    context.fillStyle = light > 0.6 ? '#2a5a28' : '#16290f';
    context.beginPath();
    context.moveTo(x, y - 34 * s);
    context.lineTo(x - 20 * s, y + 10 * s);
    context.lineTo(x + 20 * s, y + 10 * s);
    context.closePath();
    context.fill();
    context.fillStyle = '#5d4126';
    context.fillRect(x - 3 * s, y + 8 * s, 6 * s, 10 * s);
  }

  function drawNode(node, time) {
    const bob = Math.sin(time * 1.4 + node.sway) * 0.03;
    if (node.kind === 'tree') {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(node.x - 6, node.y - 6, 12, 26);
      context.fillStyle = PALETTE.leaves;
      context.beginPath();
      context.arc(node.x, node.y - 18, 30, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.leavesLight;
      context.beginPath();
      context.arc(node.x - 9, node.y - 26, 16, 0, TAU);
      context.fill();
      context.fillStyle = '#8a5a2e';
      context.beginPath();
      context.arc(node.x + 12, node.y - 8, 4, 0, TAU);
      context.arc(node.x - 14, node.y - 2, 4, 0, TAU);
      context.fill();
    } else if (node.kind === 'rock') {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.ellipse(node.x, node.y + 4, 26, 16, 0, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.ellipse(node.x - 3, node.y, 20, 13, -0.3, 0, TAU);
      context.fill();
      context.fillStyle = '#aab0b8';
      context.beginPath();
      context.ellipse(node.x - 8, node.y - 5, 7, 4, -0.4, 0, TAU);
      context.fill();
    } else if (node.kind === 'bush') {
      context.fillStyle = '#2f6b2a';
      context.beginPath();
      context.arc(node.x - 10, node.y, 14, 0, TAU);
      context.arc(node.x + 10, node.y, 14, 0, TAU);
      context.arc(node.x, node.y - 8, 15, 0, TAU);
      context.fill();
      if (node.hp > 0) {
        context.fillStyle = PALETTE.berry;
        for (let i = 0; i < 5; i += 1) {
          const a = bob + (i / 5) * TAU;
          context.beginPath();
          context.arc(node.x + Math.cos(a) * 12, node.y - 4 + Math.sin(a) * 8, 3.5, 0, TAU);
          context.fill();
        }
      }
    } else {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(node.x + i * 7, node.y + 6);
        context.quadraticCurveTo(node.x + i * 9, node.y - 8, node.x + i * 12, node.y - 16);
        context.stroke();
      }
    }
    // Hits left: small ticks above a worked node.
    if (node.hp > 0 && node.hp < node.maxHp) {
      context.fillStyle = '#fff';
      for (let i = 0; i < node.hp; i += 1) {
        context.fillRect(node.x - 12 + i * 9, node.y - 52, 6, 4);
      }
    }
  }

  function drawStructure(s, time) {
    if (s.kind === 'campfire') {
      const flicker = 1 + Math.sin(time * 9 + s.x) * 0.12 + Math.sin(time * 23) * 0.06;
      context.fillStyle = '#7a7f87';
      context.beginPath();
      context.ellipse(s.x, s.y + 10, 30, 12, 0, 0, TAU);
      context.fill();
      context.fillStyle = '#5d636b';
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU;
        context.beginPath();
        context.arc(s.x + Math.cos(a) * 20, s.y + 8 + Math.sin(a) * 5, 5, 0, TAU);
        context.fill();
      }
      context.strokeStyle = '#6b4a2b';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(s.x - 18, s.y + 6);
      context.lineTo(s.x + 18, s.y + 2);
      context.moveTo(s.x - 18, s.y + 2);
      context.lineTo(s.x + 18, s.y + 6);
      context.stroke();
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(s.x, s.y - 34 * flicker);
      context.quadraticCurveTo(s.x + 13, s.y - 8, s.x, s.y + 4);
      context.quadraticCurveTo(s.x - 13, s.y - 8, s.x, s.y - 34 * flicker);
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(s.x, s.y - 20 * flicker);
      context.quadraticCurveTo(s.x + 7, s.y - 4, s.x, s.y + 4);
      context.quadraticCurveTo(s.x - 7, s.y - 4, s.x, s.y - 20 * flicker);
      context.fill();
    } else {
      // A lean-to shelter: wooden frame, leaf roof, bedroll.
      context.fillStyle = PALETTE.shelterWood;
      context.fillRect(s.x - 34, s.y - 6, 6, 34);
      context.fillRect(s.x + 28, s.y - 6, 6, 34);
      context.fillStyle = PALETTE.shelterRoof;
      context.beginPath();
      context.moveTo(s.x - 44, s.y - 4);
      context.lineTo(s.x + 44, s.y - 4);
      context.lineTo(s.x + 34, s.y - 34);
      context.lineTo(s.x - 34, s.y - 34);
      context.closePath();
      context.fill();
      context.fillStyle = '#7a5a38';
      context.fillRect(s.x - 22, s.y + 18, 44, 8);
      context.fillStyle = '#c94f6d';
      context.fillRect(s.x - 18, s.y + 14, 18, 6);
    }
  }

  const WOLF_HP = 100;

  function drawWolf(wolf, time) {
    const bob = Math.sin(time * 8 + wolf.phase) * 2;
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 24, 13, 0, 0, TAU);
    context.fill();
    context.beginPath();
    context.arc(wolf.x + 20, wolf.y - 6 + bob, 11, 0, TAU);
    context.fill();
    // Ears and snout.
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + 14, wolf.y - 14 + bob);
    context.lineTo(wolf.x + 18, wolf.y - 24 + bob);
    context.lineTo(wolf.x + 23, wolf.y - 13 + bob);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(wolf.x + 28, wolf.y - 8 + bob);
    context.lineTo(wolf.x + 38, wolf.y - 4 + bob);
    context.lineTo(wolf.x + 28, wolf.y - 1 + bob);
    context.closePath();
    context.fill();
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(wolf.x - 22, wolf.y + bob);
    context.quadraticCurveTo(wolf.x - 32, wolf.y - 6 + bob, wolf.x - 30, wolf.y - 14 + bob);
    context.stroke();
    // Eyes glow at night.
    context.fillStyle = '#ff5a3c';
    context.beginPath();
    context.arc(wolf.x + 23, wolf.y - 9 + bob, 2.2, 0, TAU);
    context.fill();
    // Health ticks.
    if (wolf.hp < WOLF_HP) {
      context.fillStyle = '#e5534b';
      context.fillRect(wolf.x - 16, wolf.y - 32, 32 * (wolf.hp / WOLF_HP), 4);
    }
  }

  function drawPlayer(p, time) {
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const walk = p.moving ? Math.sin(time * 10) * 3 : 0;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 16, 6, 0, 0, TAU);
    context.fill();
    // Body: orange coat, boots.
    context.fillStyle = '#5d4126';
    context.fillRect(p.x - 9, p.y + 6 + walk, 7, 8);
    context.fillRect(p.x + 2, p.y + 6 - walk, 7, 8);
    context.fillStyle = PALETTE.playerCoat;
    context.beginPath();
    context.ellipse(p.x, p.y - 2, 14, 16, 0, 0, TAU);
    context.fill();
    // Head + hat.
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(p.x, p.y - 22, 10, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.playerHat;
    context.beginPath();
    context.arc(p.x, p.y - 25, 11, Math.PI, 0);
    context.fill();
    context.fillRect(p.x - 13, p.y - 26, 26, 4);
    // Axe in hand, swinging when attacking.
    const swingAngle = p.swing > 0 ? (1 - p.swing / PLAYER.swingSeconds) * 2.2 - 1.1 : 0;
    const axeAngle = p.face + swingAngle;
    const hx = p.x + Math.cos(axeAngle) * 20;
    const hy = p.y - 2 + Math.sin(axeAngle) * 20;
    context.strokeStyle = '#6b4a2b';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(p.x + Math.cos(p.face) * 10, p.y - 2 + Math.sin(p.face) * 10);
    context.lineTo(hx, hy);
    context.stroke();
    context.fillStyle = '#c8ccd2';
    context.beginPath();
    context.arc(hx, hy, 7, 0, TAU);
    context.fill();
    context.fillStyle = '#8a8f96';
    context.beginPath();
    context.arc(hx, hy, 4, 0, TAU);
    context.fill();
  }

  function drawNight(state, light) {
    if (light >= 0.98) return;
    context.save();
    context.fillStyle = `rgba(5, 9, 26, ${(1 - light) * 0.78})`;
    context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    // Warm light pools: additive glow around each campfire and the player.
    context.globalCompositeOperation = 'lighter';
    const glows = [];
    for (const s of state.structures) if (s.kind === 'campfire') glows.push({ x: s.x, y: s.y, r: 260 });
    glows.push({ x: state.player.x, y: state.player.y, r: 130 });
    for (const g of glows) {
      const grad = context.createRadialGradient(g.x, g.y, 10, g.x, g.y, g.r);
      grad.addColorStop(0, 'rgba(255, 170, 60, 0.30)');
      grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.arc(g.x, g.y, g.r, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawHud(state, phase, light) {
    const p = state.player;
    const inv = state.inv;
    // Top-left: health + hunger.
    context.fillStyle = PALETTE.panel;
    roundRect(16, 14, 300, 74, 10);
    context.fill();
    bar(28, 26, 276, 20, p.hp / PLAYER.maxHp, PALETTE.hp, `Health ${Math.ceil(p.hp)}`);
    bar(28, 54, 276, 20, p.hunger / PLAYER.maxHunger, PALETTE.hunger, `Hunger ${Math.ceil(p.hunger)}`);
    // Top-centre: day clock.
    context.fillStyle = PALETTE.panel;
    roundRect(VIEW.width / 2 - 130, 14, 260, 44, 10);
    context.fill();
    const clock = light > 0.6 ? '☀' : '☾';
    text(`${clock}  Day ${state.day} — ${phase}`, VIEW.width / 2, 43, 22, PALETTE.text, 'center', 'middle');
    // Top-right: wolves + goal.
    context.fillStyle = PALETTE.panel;
    roundRect(VIEW.width - 276, 14, 260, 74, 10);
    context.fill();
    text(`Wolves slain: ${state.wolvesSlain}`, VIEW.width - 262, 38, 18, PALETTE.text, 'left', 'middle');
    text(`Survive to dawn of Day ${6}`, VIEW.width - 262, 64, 18, PALETTE.muted, 'left', 'middle');
    // Bottom: inventory strip.
    const items = [
      ['Wood', inv.wood, '#a9803e'],
      ['Stone', inv.stone, '#9aa0a8'],
      ['Fiber', inv.fiber, '#c9b458'],
      ['Berries', inv.berries, '#c94f6d'],
      ['Meat', inv.meat, '#d97b6b'],
      ['Cooked', inv.cooked, '#e8a33d'],
    ];
    const slotW = 118;
    const stripW = items.length * slotW + 20;
    const stripX = (VIEW.width - stripW) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(stripX, VIEW.height - 66, stripW, 52, 10);
    context.fill();
    items.forEach(([name, count, color], i) => {
      const x = stripX + 14 + i * slotW;
      context.fillStyle = color;
      context.beginPath();
      context.arc(x + 8, VIEW.height - 40, 7, 0, TAU);
      context.fill();
      text(name, x + 20, VIEW.height - 46, 15, PALETTE.muted, 'left', 'middle');
      text(String(count), x + 20, VIEW.height - 26, 20, count > 0 ? PALETTE.text : '#7a8288', 'left', 'middle');
    });
    // Build hints, bottom-right.
    const fireOk = inv.wood >= COSTS.campfire.wood && inv.stone >= COSTS.campfire.stone;
    const shelterOk = inv.wood >= COSTS.shelter.wood && inv.fiber >= COSTS.shelter.fiber;
    context.fillStyle = PALETTE.panel;
    roundRect(VIEW.width - 330, VIEW.height - 118, 314, 44, 10);
    context.fill();
    text(`1 Campfire ${COSTS.campfire.wood} wood ${COSTS.campfire.stone} stone`, VIEW.width - 316, VIEW.height - 100, 15, fireOk ? '#ffd23e' : PALETTE.muted, 'left', 'middle');
    text(`2 Shelter ${COSTS.shelter.wood} wood ${COSTS.shelter.fiber} fiber`, VIEW.width - 316, VIEW.height - 80, 15, shelterOk ? '#ffd23e' : PALETTE.muted, 'left', 'middle');
    // Context prompt, bottom-left.
    if (state.prompt) {
      context.font = `17px ${FONT}`;
      const w = context.measureText(state.prompt).width + 28;
      context.fillStyle = PALETTE.panel;
      roundRect(16, VIEW.height - 118, w, 44, 10);
      context.fill();
      text(state.prompt, 30, VIEW.height - 96, 17, '#ffd23e', 'left', 'middle');
    }
    // Toast message, centre-top below the clock.
    if (state.message) {
      context.font = `16px ${FONT}`;
      context.fillStyle = PALETTE.panel;
      const w = Math.min(640, context.measureText(state.message).width + 32);
      roundRect((VIEW.width - w) / 2, 70, w, 36, 8);
      context.fill();
      text(state.message, VIEW.width / 2, 93, 16, PALETTE.text, 'center', 'middle');
    }
    // Controls reminder, under the health panel.
    text('WASD move · E interact · Space axe · Q eat · P pause · M mute', 28, 122, 13, 'rgba(242,240,228,0.55)', 'left', 'alphabetic');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(8, 12, 10, 0.72)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text(title, VIEW.width / 2, y + 66, 46, accent || PALETTE.text, 'center', 'alphabetic');
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + 116 + i * 34, 20, PALETTE.muted, 'center', 'alphabetic');
    });
    text(prompt, VIEW.width / 2, y + height - 30, 22, '#ffd23e', 'center', 'alphabetic');
  }

  /** Paint one frame: world (camera-space), night, then HUD or a panel. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const light = daylight(state.timeOfDay);
    camera.x = Math.min(WORLD.width - VIEW.width, Math.max(0, state.player.x - VIEW.width / 2));
    camera.y = Math.min(WORLD.height - VIEW.height, Math.max(0, state.player.y - VIEW.height / 2));
    context.save();
    context.translate(-camera.x, -camera.y);
    drawGround(state, light);
    for (const s of state.structures) drawStructure(s, time);
    for (const node of state.nodes) if (node.hp > 0) drawNode(node, time);
    for (const wolf of state.wolves) drawWolf(wolf, time);
    drawPlayer(state.player, time);
    drawNight(state, light);
    context.restore();

    // HUD is screen-space, on top of the world.
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERWILD', [
        'A 2D survival game. Gather by day, fear the night.',
        'Chop wood, mine stone, pick berries. Build a campfire',
        'to hold the wolves back, a shelter to sleep the night away.',
        'Survive to the dawn of Day 6 — and eat before hunger eats you.',
        best > 0 ? `Best run: survived to Day ${best}` : '',
      ].filter(Boolean), 'Press Space or click to begin');
      return;
    }
    drawHud(state, screen === SCREEN_PLAY ? phaseNameOf(state) : phaseNameOf(state), light);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wilds wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const cause = state.player.hp <= 0 && state.player.hunger <= 0
        ? 'Hunger took you in the end.'
        : state.player.hunger <= 0 ? 'You starved in the wilds.' : 'The wolves got you.';
      drawPanel('You did not survive', [
        cause,
        `You reached Day ${state.day} · gathered ${state.gathered} things · built ${state.built} · slew ${state.wolvesSlain} wolves`,
        best > 0 ? `Best run: survived to Day ${best}` : '',
      ].filter(Boolean), 'Press Space or click to try again', '#e5534b');
    } else if (screen === SCREEN_WIN) {
      drawPanel('You survived Emberwild!', [
        'Five nights in the wilds — and dawn finds you still standing.',
        `Gathered ${state.gathered} things · built ${state.built} · slew ${state.wolvesSlain} wolves`,
        best > 0 ? `Best run: survived to Day ${best}` : '',
      ].filter(Boolean), 'Press Space or click to play again', '#ffd23e');
    }
  }

  function phaseNameOf(state) {
    const t = state.timeOfDay;
    if (t < 0.5) return 'Day';
    if (t < 0.6) return 'Dusk';
    if (t < 0.9) return 'Night';
    return 'Dawn';
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view, camera };
}
