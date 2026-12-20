import type Phaser from 'phaser';
import { WORLD } from '../config/lobby';

const key = 'fc-heavy-bag';
const pivot = 239;
const length = 477;

// Leather panels, suspension chains and worn corner tape share one rotating texture.
function drawBag(ctx: CanvasRenderingContext2D): void {
  ctx.translate(72, 0);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#141213';
  ctx.strokeRect(-12, 0, 24, 18);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * .181);
    for (let i = 0; i < 21; i++) {
      const y = 18 + 12 * i;
      ctx.beginPath();
      ctx.ellipse(0, y, i % 2 ? 1.7 : 4, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#090a0d'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = i % 2 ? '#736861' : '#b8a68c'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(-52, 287); ctx.lineTo(-52, 250); ctx.lineTo(-36, 250); ctx.lineTo(-26, 283);
  ctx.lineTo(26, 283); ctx.lineTo(36, 250); ctx.lineTo(52, 250); ctx.lineTo(52, 287);
  ctx.fillStyle = '#2e2827'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#0c0c0e'; ctx.stroke();
  const body = new Path2D('M-60 309 Q-60 277 -35 272 Q0 264 35 272 Q60 277 60 309 L57 586 Q57 615 37 619 Q0 628 -37 619 Q-57 615 -57 586 Z');
  ctx.strokeStyle = '#090809'; ctx.lineWidth = 6; ctx.stroke(body);
  ctx.clip(body);
  const leather = ctx.createLinearGradient(-60, 0, 60, 0);
  for (const [x, c] of [[0,'#100f11'],[.06,'#443937'],[.18,'#62544b'],[.27,'#453833'],[.54,'#2a2323'],[.87,'#100e10'],[1,'#393136']] as const) leather.addColorStop(x,c);
  ctx.fillStyle = leather; ctx.fill(body);
  for (const [y, height] of [[290, 16], [313, 4], [544, 6], [556, 38]]) {
    ctx.fillStyle = '#aa3024';
    ctx.fillRect(-65, y, 130, height);
    ctx.fillStyle = '#ffc98555'; ctx.fillRect(-65, y, 130, 2);
    ctx.fillStyle = '#1c080a99'; ctx.fillRect(-65, y + height - 2, 130, 3);
  }
  ctx.fillStyle = '#f6e3bc';
  ctx.fill(new Path2D('M-32 357H-1V371H-17V385H-4V399H-17V424H-32Z M4 365L12 357H32V371H19V410H32V424H12L4 416Z'));
  ctx.strokeStyle = '#dfbc8566'; ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 5]);
  for (const x of [-47, 44]) {
    ctx.beginPath(); ctx.moveTo(x, 274); ctx.lineTo(x, 620); ctx.stroke();
  }
  ctx.setLineDash([]);
  const shade = ctx.createLinearGradient(-60, 0, 60, 0);
  shade.addColorStop(0, '#07060899'); shade.addColorStop(.23, '#ffdcad19');
  shade.addColorStop(.6, '#0e0a100b'); shade.addColorStop(1, '#030306ba');
  ctx.fillStyle = shade; ctx.fill(body);
  let seed = 71;
  const random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
  for (let i = 0; i < 1800; i++) {
    const x = random() * 120 - 60, y = 265 + random() * 355;
    ctx.fillStyle = i % 4 ? '#110a0a33' : '#efceaa26';
    ctx.fillRect(x, y, 1 + random() * 3, 1 + random() * 2);
  }
  for (let i = 0; i < 60; i++) {
    const side = i % 2 ? 1 : -1, y = 315 + random() * 280;
    ctx.beginPath(); ctx.moveTo(side * 60, y);
    ctx.lineTo(side * (18 + random() * 33), y + random() * 19 - 9);
    ctx.lineTo(side * 60, y + 4);
    ctx.fillStyle = '#06050955'; ctx.fill();
  }
}

export class HeavyBag {
  private readonly bag: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  constructor(scene: Phaser.Scene, private readonly x: number) {
    if (!scene.textures.exists(key)) {
      const texture = scene.textures.createCanvas(key, 144, 635)!;
      drawBag(texture.context);
      texture.refresh();
    }
    this.shadow = scene.add.ellipse(x, WORLD.floorY, 148, 21, 0x09080b, .42).setDepth(2);
    this.bag = scene.add.image(x, pivot, key).setOrigin(.5, 0).setDepth(3);
  }

  move(offset: number): void {
    this.bag.rotation = -Math.asin(offset / length);
    this.shadow.x = this.x + offset * 1.3;
  }
}
