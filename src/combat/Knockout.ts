import type Phaser from 'phaser';
import { WORLD } from '../config/lobby';
import type { CombatWorld } from './CombatWorld';
import type { GameServices } from '../core/GameServices';
import type { CombatView } from '../ui/CombatView';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const duration = 1280;

// Integrate the timeline rather than scaling the last whole frame across a boundary.
export function fallTime(ms: number): number {
  return Math.min(440, Math.max(0, ms - 135)) * .35 + Math.max(0, ms - 575);
}

export function knockoutCamera(ms: number, midpoint: number) {
  const enter = 1 - (1 - clamp(ms / 215)) ** 3;
  const out = clamp((ms - 875) / (duration - 875));
  const amount = enter * (1 - out * out * (3 - 2 * out));
  const zoom = 1 + .58 * amount;
  const edge = WORLD.width / (2 * zoom);
  const x = Math.max(edge, Math.min(WORLD.width - edge, midpoint));
  return { zoom, x, y: WORLD.height / 2 + 164 * amount };
}

function speedLines(): string {
  let strokes = '';
  for (let i = 0; i < 128; i++) {
    const a = i * Math.PI / 64;
    const x = Math.cos(a), y = Math.sin(a);
    const r = 1 / Math.max(Math.abs(x), Math.abs(y));
    const length = .11 + .44 * Math.sin(i * 73) ** 4;
    const width = i % 5 ? .006 : .026;
    const point = (t: number, w: number) => [500 + 500 * (x * t - y * w), 500 + 500 * (y * t + x * w)].map(Math.round).join(',');
    strokes += `<polygon points="${point(r + .04, width)} ${point(r - length, 0)} ${point(r + .04, -width)}" fill="${i % 3 ? '#090706' : '#fff5d8'}"/>`;
  }
  return strokes;
}

const panel = `<svg class="ko-rays" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${speedLines()}</svg>
  <div class="ko-stamp" role="img" aria-label="K.O.">
    <svg viewBox="0 0 540 170" aria-hidden="true">
      <path fill="#cb3125" d="M20 90L407 12 366 29 539 17 449 44 489 46 432 59 516 60 445 82 475 86 277 141 296 128 57 166 122 142 23 151 84 128 0 135 91 100 50 101 118 79Z"/>
      <g transform="translate(132 14) skewX(-14)" fill="#fff0ce" stroke="#170e0b" stroke-width="8" paint-order="stroke">
        <path d="M0 0H49L46 52 87 0H143L81 69 119 139H63L37 87 33 139H-9Z"/>
        <path d="M129 100H172L168 139H122Z"/>
        <path fill-rule="evenodd" d="M207 0H303L318 17 310 113 286 139H193L172 119 182 25ZM232 34L224 104H257L265 34Z"/>
        <path d="M327 99H370L363 139H320Z"/>
      </g>
      <path fill="#1d1411" d="M97 130L233 76 151 114ZM308 63L495 18 371 55ZM354 136L450 100 381 130Z"/>
    </svg>
    <strong></strong>
  </div>`;

/** Use the actual scenery, keeping the fighters in colour. The half-size plate is cached per room. */
function monochrome(scene: Phaser.Scene, background: string): Phaser.GameObjects.Image {
  const key = 'ko-' + background;
  if (!scene.textures.exists(key)) {
    const plate = scene.textures.createCanvas(key, 960, 540)!;
    const ctx = plate.context;
    ctx.fillStyle = '#101010';
    ctx.fillRect(0, 0, 960, 540);
    ctx.drawImage(scene.textures.get(background).getSourceImage() as CanvasImageSource, 0, 86.4, 960, 453.6);
    if (background === 'arena') {
      ctx.drawImage(scene.textures.get('career-canvas-mat').getSourceImage() as CanvasImageSource, 48, 365, 864, 168);
    }
    const pixels = ctx.getImageData(0, 0, 960, 540);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const value = (data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11) * 1.2 - 22;
      data[i] = data[i + 1] = data[i + 2] = value;
    }
    ctx.putImageData(pixels, 0, 0);
    plate.refresh();
  }
  return scene.add.image(960, 540, key).setScale(2).setDepth(1.5).setVisible(false);
}

/** Runs inside the existing round break. Result, rewards and saves stay synchronous. */
export class Knockout {
  private elapsed = 0;
  private midpoint = 0;
  private readonly overlay = document.createElement('div');
  private readonly stamp: HTMLElement;
  private readonly rays: SVGElement;
  private readonly plate?: Phaser.GameObjects.Image;
  private active = false;

  constructor(private scene: Phaser.Scene, private view: CombatView, background: string) {
    this.overlay.className = 'ko-panel';
    this.overlay.innerHTML = panel;
    this.stamp = this.overlay.querySelector('.ko-stamp')!;
    this.rays = this.overlay.querySelector('.ko-rays')!;
    if (view.services.settings.current.animatedBackground) this.plate = monochrome(scene, background);
    scene.events.once('shutdown', () => this.stop());
  }

  start(world: CombatWorld, services: GameServices, won: boolean): void {
    if (!world.over || !this.plate || !services.settings.current.animatedBackground || !world.events.some(e => e.damage > 0 && e.target.hp <= 0)) {
      services.audio.play(won ? 'victory' : 'knockout');
      return;
    }
    this.active = true;
    this.elapsed = 0;
    this.midpoint = (world.player.x + world.enemy.x) / 2;
    this.view.root.dataset.knockout = 'true';
    this.stamp.querySelector('strong')!.textContent = this.view.root.querySelector('#fight-announcement')!.textContent;
    this.view.root.append(this.overlay);
    services.audio.play('finish');
    this.scene.tweens.timeScale = 0;
    this.paint();
  }

  // Animation only. Phaser smooths away slow frames for combat, which can stretch
  // the KO for several seconds on low-end devices. Keep it close to audio time.
  frameMs(simulationMs: number): number {
    return this.active ? Math.min(150, this.scene.game.loop.rawDelta) : simulationMs;
  }

  advance(dt: number): number {
    if (!this.active) return dt;
    const previous = this.elapsed;
    this.elapsed += dt;
    const step = fallTime(this.elapsed) - fallTime(previous);
    if (this.elapsed >= duration) this.stop();
    else {
      this.scene.tweens.timeScale = dt ? step / dt : 0;
      this.paint();
    }
    return step;
  }

  private paint(): void {
    const ms = this.elapsed;
    const camera = this.scene.cameras.main;
    const { zoom, x, y } = knockoutCamera(ms, this.midpoint);
    camera.setZoom(Math.min(camera.width / WORLD.width, camera.height / WORLD.height) * zoom).centerOn(x, y);
    const fade = clamp((duration - ms) / 280);
    this.plate!.setVisible(true).setAlpha(fade);
    this.overlay.style.opacity = String(fade);
    this.rays.style.opacity = String(.2 + .76 * clamp(1 - ms / 640));
    const reveal = clamp((ms - 225) / 130);
    this.stamp.style.opacity = String(reveal);
    this.stamp.style.transform = `rotate(-5deg) scale(${1 + .66 * (1 - reveal) ** 2})`;
  }

  private stop(): void {
    if (!this.active) return;
    this.active = false;
    delete this.view.root.dataset.knockout;
    this.overlay.remove();
    this.scene.tweens.timeScale = 1;
    this.plate?.setVisible(false);
    const camera = this.scene.cameras.main;
    if (camera) camera.setZoom(Math.min(camera.width / WORLD.width, camera.height / WORLD.height)).centerOn(960, 540);
  }
}
