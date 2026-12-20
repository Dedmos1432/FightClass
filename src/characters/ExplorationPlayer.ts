import Phaser from 'phaser';
import { GroundShadow } from './GroundShadow';
import { WORLD } from '../config/lobby';
import { textureRef } from '../assets/deliveryAssets';
import type { PlayerSkin } from '../config/playerSkins';

export type Facing = 'left' | 'right';

export class ExplorationPlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: GroundShadow;
  private facing: Facing;
  private animation = '';

  constructor(scene: Phaser.Scene, x: number, facing: Facing, private readonly skin: PlayerSkin) {
    this.facing = facing;
    this.shadow = new GroundShadow(scene, WORLD.floorY);
    const idle = textureRef(`${skin}-idle-${facing}-01`);
    this.sprite = scene.add.sprite(x, WORLD.floorY, idle.key, idle.frame)
      .setScale(0.8).setDepth(5);
    this.sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, () => this.alignFeet());
    this.play('idle');
    this.placeShadow();
  }

  get x(): number { return this.sprite.x; }
  get direction(): Facing { return this.facing; }
  get animationKey(): string { return this.animation; }

  update(direction: number, delta: number): void {
    const previous = this.sprite.x;
    if (direction !== 0) {
      this.facing = direction < 0 ? 'left' : 'right';
      this.sprite.x = Phaser.Math.Clamp(previous + direction * WORLD.speed * Math.min(delta, 50) / 1000, WORLD.minX, WORLD.maxX);
    }
    this.play(Math.abs(this.sprite.x - previous) > 0.001 ? 'walk' : 'idle');
    this.placeShadow();
  }

  stop(): void { this.play('idle'); }

  setVisible(visible: boolean): void {
    this.sprite.setVisible(visible);
    if (visible) { this.shadow.show(); this.placeShadow(); }
    else this.shadow.hide();
  }

  place(x: number, facing: Facing): void {
    this.sprite.x = x;
    this.facing = facing;
    this.stop();
    this.placeShadow();
  }

  private play(state: 'idle' | 'walk'): void {
    const key = `${this.skin}-${state}-${this.facing}`;
    if (key === this.animation) return;
    this.animation = key;
    this.sprite.play(key, true);
    this.alignFeet();
  }

  private alignFeet(): void {
    const footEdge = /^player-walk-.*-0[567]$/.test(String(this.sprite.frame.name)) ? 435 : 434;
    this.sprite.setOrigin(0.5, footEdge / 448);
  }

  private placeShadow(): void {
    if (!this.sprite.visible) return;
    const walking = this.animation.includes('-walk-');
    const span = walking ? 65 : 44;
    this.shadow.place(this.x, [-span, span]);
  }
}
