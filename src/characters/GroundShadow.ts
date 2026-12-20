import type Phaser from 'phaser';

const texture = 'fighter-ground-falloff';

/** One cached radial texture, plus small contact patches at the planted feet. */
export class GroundShadow {
  private readonly shade: Phaser.GameObjects.Image;
  private readonly left: Phaser.GameObjects.Image;
  private readonly right: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, floor: number) {
    if (!scene.textures.exists(texture)) {
      const canvas = scene.textures.createCanvas(texture, 192, 48)!;
      const ctx = canvas.context;
      ctx.scale(4, 1);
      const fade = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
      fade.addColorStop(0, '#09080a');
      fade.addColorStop(.45, 'rgba(9,8,10,.67)');
      fade.addColorStop(1, 'rgba(9,8,10,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, 48, 48);
      canvas.refresh();
    }
    const layer = () => scene.add.image(0, floor, texture).setDepth(4);
    this.shade = layer();
    this.left = layer();
    this.right = layer();
  }

  place(x: number, feet?: readonly number[], lift = 0, fallen = 0, centre = 0): void {
    const air = Math.min(1, lift / 90);
    this.shade.setX(x + centre * fallen)
      .setDisplaySize(245 + 165 * fallen + 38 * air, 38 + 12 * fallen + 14 * air)
      .setAlpha(.52 - .32 * air);
    const planted = !!feet && !lift;
    this.left.setVisible(planted);
    this.right.setVisible(planted && feet[1] - feet[0] > 80);
    if (!feet) return;
    const split = this.right.visible;
    this.left.setX(x + (split ? feet[0] + 21 : (feet[0] + feet[1]) / 2))
      .setDisplaySize(split ? 84 : 94, 15).setAlpha(.75);
    this.right.setX(x + feet[1] - 21).setDisplaySize(84, 15).setAlpha(.75);
  }

  hide(): void {
    this.shade.setVisible(false);
    this.left.setVisible(false);
    this.right.setVisible(false);
  }
  show(): void { this.shade.setVisible(true); }
  destroy(): void { this.shade.destroy(); this.left.destroy(); this.right.destroy(); }
}
