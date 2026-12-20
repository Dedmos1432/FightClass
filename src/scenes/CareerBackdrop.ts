import Phaser from 'phaser';
import { CAREER_ARENA_KEY } from '../assets/careerAssets';
import { WORLD } from '../config/lobby';
import { addArenaMat } from './ArenaMat';

type Point = { x: number; y: number };

/** A perspective octagon with a matte canvas, rear cage and open spectator-side view.
 * The fighting line at y=910 lies inside the canvas over the entire combat width.
 * Geometry is drawn once; it does not add per-frame texture work or physics bodies.
 */
export class CareerBackdrop {
  constructor(scene: Phaser.Scene) {
    const top = WORLD.height * .16;
    scene.add.rectangle(0, 0, WORLD.width, WORLD.height, 0x101214).setOrigin(0);
    scene.add.image(0, top, CAREER_ARENA_KEY).setOrigin(0).setDisplaySize(WORLD.width, WORLD.height - top);
    const g = scene.add.graphics().setDepth(2);
    const floor: Point[] = [
      { x: 390, y: 740 }, { x: 1530, y: 740 }, { x: 1810, y: 820 }, { x: 1810, y: 975 },
      { x: 1530, y: 1055 }, { x: 390, y: 1055 }, { x: 110, y: 975 }, { x: 110, y: 820 },
    ];
    addArenaMat(scene, floor);
    g.lineStyle(11, 0x242829).strokePoints(floor, true);
    g.lineStyle(3, 0xafa796, .6).strokePoints(floor, true);

    // The rear panels sit behind the fighters; the front has only a low padded lip,
    // keeping attack silhouettes and feet readable in this side-view game.
    for (const [a, b] of [[floor[7], floor[0]], [floor[0], floor[1]], [floor[1], floor[2]]]) this.fence(g, a, b);
    for (const p of [floor[7], floor[0], floor[1], floor[2]]) {
      g.lineStyle(12, 0x11191c).lineBetween(p.x, p.y - 236, p.x, p.y + 2);
      g.lineStyle(3, 0x8c8b80, .6).lineBetween(p.x - 3, p.y - 230, p.x - 3, p.y);
      g.fillStyle(p.x < 960 ? 0x82372f : 0x464d4b).fillRect(p.x - 10, p.y - 208, 20, 80);
    }
    g.lineStyle(12, 0x1b2123).lineBetween(110, 975, 390, 1055).lineBetween(390, 1055, 1530, 1055).lineBetween(1530, 1055, 1810, 975);
    g.lineStyle(2, 0xaaa18e, .45).lineBetween(390, 1049, 1530, 1049);
  }

  private fence(g: Phaser.GameObjects.Graphics, a: Point, b: Point): void {
    const height = 230, width = Math.hypot(b.x - a.x, b.y - a.y);
    const point = (x: number, y: number): Point => ({ x: a.x + (b.x - a.x) * x / width, y: a.y + (b.y - a.y) * x / width - height + y });
    g.fillStyle(0x080e10, .15).fillPoints([a, b, { x: b.x, y: b.y - height }, { x: a.x, y: a.y - height }], true);
    g.lineStyle(1, 0xa39e8a, .21);
    for (let d = -height; d <= width; d += 25) {
      const start = point(Math.max(0, d), Math.max(0, -d));
      const end = point(Math.min(width, d + height), Math.min(height, width - d));
      g.lineBetween(start.x, start.y, end.x, end.y);
      const reflectedStart = point(Math.max(0, d), height - Math.max(0, -d));
      const reflectedEnd = point(Math.min(width, d + height), height - Math.min(height, width - d));
      g.lineBetween(reflectedStart.x, reflectedStart.y, reflectedEnd.x, reflectedEnd.y);
    }
    g.lineStyle(9, 0x1c2528).lineBetween(a.x, a.y - height, b.x, b.y - height);
    g.lineStyle(2, 0xa69d87, .55).lineBetween(a.x, a.y - height - 3, b.x, b.y - height - 3);
    g.lineStyle(5, 0x1c2528).lineBetween(a.x, a.y, b.x, b.y);
  }
}
