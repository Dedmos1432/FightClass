import type Phaser from 'phaser';

const key = 'career-canvas-mat';
type Point = { x: number; y: number };

/** Bake the paint, pool of light and worn canvas once, shared across career rounds. */
export function addArenaMat(scene: Phaser.Scene, floor: Point[]): void {
  if (!scene.textures.exists(key)) {
    const mat = scene.textures.createCanvas(key, 1728, 336)!;
    const ctx = mat.context;
    ctx.save();
    ctx.translate(864, 168);
    const octagon = (k: number) => {
      ctx.beginPath();
      for (const p of floor) ctx.lineTo((p.x - 960) * k, (p.y - 898) * k);
      ctx.closePath();
    };
    octagon(1);
    ctx.clip();
    ctx.save();
    ctx.scale(1, .235);
    const light = ctx.createRadialGradient(-40, 0, 55, 0, 10, 990);
    light.addColorStop(0, '#9e9180');
    light.addColorStop(.42, '#857c70');
    light.addColorStop(.78, '#514f4c');
    light.addColorStop(1, '#292c30');
    ctx.fillStyle = light;
    ctx.fillRect(-864, -740, 1728, 1480);
    ctx.restore();

    // Seams recede towards the back fence.
    for (let lane = -3; lane <= 3; lane++) {
      for (const offset of [0, 2]) {
        ctx.strokeStyle = offset ? '#fff2d51a' : '#211c1a40';
        ctx.beginPath();
        ctx.moveTo(lane * 214 + offset, -165);
        ctx.lineTo(lane * 282 + offset, 165);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#e3d5ba80';
    octagon(.91);
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = side === -1 ? '#b03424ad' : '#dad2be94';
      ctx.beginPath();
      ctx.moveTo(542, -151);
      ctx.lineTo(850, -63);
      ctx.lineTo(850, 72);
      ctx.lineTo(551, 157);
      ctx.lineTo(461, 157);
      ctx.lineTo(733, 67);
      ctx.lineTo(733, -63);
      ctx.lineTo(461, -151);
      ctx.fill();
      ctx.restore();
    }

    // Stencilled club monogram in perspective, clear of the HUD.
    ctx.save();
    ctx.translate(0, -9);
    ctx.scale(1, .34);
    for (const [radius, line] of [[278, 7], [260, 2]] as const) {
      ctx.strokeStyle = '#392f2970';
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.transform(1, 0, -.23, 1, 0, 0);
    ctx.fillStyle = '#392c276e';
    ctx.fill(new Path2D('M-150 144V-144H-5V-80H-78V-31H-18V28H-78V144Z M14 -112L46 -144H142V-80H84V80H142V144H46L14 112Z'));
    ctx.fillStyle = '#9e3628a6';
    ctx.fill(new Path2D('M-228 86L218 -110L-156 90L-122 52Z'));
    ctx.restore();

    let seed = 137;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 13500; i++) {
      const x = Math.floor(random() * 1728) - 864, y = Math.floor(random() * 336) - 168;
      ctx.fillStyle = i % 3 ? '#2d211b19' : '#ffe5c629';
      ctx.fillRect(x, y, 1 + Math.floor(random() ** 3 * 10), i % 4 ? 1 : 2);
    }
    for (let i = 0; i < 250; i++) {
      const x = random() * 1700 - 850, y = random() * 320 - 160;
      ctx.strokeStyle = i % 4 ? '#2119111a' : '#f8e4c42b';
      ctx.lineWidth = 1 + random() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + random() * 105 - 50, y + random() * 26 - 13);
      ctx.stroke();
    }
    const shade = ctx.createLinearGradient(0, -160, 0, 160);
    shade.addColorStop(0, '#0b0e13be');
    shade.addColorStop(.25, '#0b0e1300');
    shade.addColorStop(.7, '#0b0e1300');
    shade.addColorStop(1, '#0b0e13aa');
    ctx.fillStyle = shade;
    ctx.fillRect(-864, -168, 1728, 336);
    ctx.restore();
    mat.refresh();
  }
  scene.add.image(960, 898, key).setDepth(1);
}
