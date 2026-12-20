import type Phaser from 'phaser';
import { combatArtClips, combatArtFrames, type CombatArt } from '../assets/combatAssets';
import type { Fighter } from '../combat/CombatWorld';
import type { Loadout } from '../combat/moves';
import { COMBAT } from '../config/combat';
import { GroundShadow } from './GroundShadow';
import { dodgeFrame, fallProgress, reactionFrame, strikeFrame, strikePose } from './fighterMotion';

const moving = (action: Fighter['action'] | null) => action === 'walk' || action === 'retreat';

export class CombatFighterView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: GroundShadow;
  private readonly flash: Phaser.GameObjects.Image;
  private previousAction: Fighter['action'] | null = null;
  private lastX: number;
  private stride = 0;
  private breath = 0;
  private guard = 0;
  private recoil = 0;
  private frameKey = '';
  private trailMs = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly f: Fighter, private readonly loadout: Loadout,
    private readonly art: CombatArt = f.skin) {
    const key = combatArtClips[art]['idle-right'][0];
    this.lastX = f.x;
    this.sprite = scene.add.sprite(f.x, COMBAT.floorY, combatArtFrames[key].page, key).setDepth(6);
    this.flash = scene.add.image(f.x, COMBAT.floorY, combatArtFrames[key].page, key)
      .setDepth(7).setTintFill(0xffe2b9).setVisible(false);
    this.shadow = new GroundShadow(scene, COMBAT.floorY);
    this.update(0);
  }

  impactHeight(slot: Fighter['slot']): number { return strikePose(this.art, this.loadout, slot)[1]; }

  // The simulation resolves guard push immediately. Show it over the next few frames.
  pushBack(): void { this.recoil = this.sprite.x - this.f.x; }

  update(delta: number): void {
    const f = this.f;
    const effects = document.body.dataset.motion !== 'false';
    const distance = Math.abs(f.x - this.lastX);
    this.lastX = f.x;
    if (moving(f.action)) {
      if (!moving(this.previousAction)) this.stride = 0;
      // Each shuffle represents a fixed distance, even if the bot changes speed.
      this.stride = (this.stride + distance / 155) % 1;
    }
    if (f.action === 'block') this.guard = f.guardMs > 0 ? 1 : Math.min(1, this.guard + delta / 82);
    else this.guard = f.action === 'idle' ? Math.max(0, this.guard - delta / 100) : 0;
    this.breath = f.action === 'idle' ? (this.breath + delta / (f.skin === 'player' ? 1150 : 1330)) % 1 : 0;
    this.previousAction = f.action;

    let action: string = f.action;
    if (this.guard > 0) action = 'block';
    else if (f.action === 'attack') action = f.skin === 'player' ? this.loadout[f.slot] : `attack${f.slot}`;
    else if (f.action === 'dodge' && f.dodgeForward) action = 'dodge-forward';
    const clip = combatArtClips[this.art][`${action}-${f.facing > 0 ? 'right' : 'left'}`];
    if (!clip) throw new Error(`Missing animation ${this.art}/${action}`);

    const last = clip.length - 1;
    let index: number;
    switch (action) {
      case 'idle': index = Math.floor(this.breath * clip.length); break;
      case 'walk':
      case 'retreat': index = Math.round(this.stride * last); break;
      case 'block': index = Math.round(this.guard * Math.floor(last / 2)); break;
      case 'ko': index = Math.round(last * fallProgress(f.elapsed)); break;
      case 'hit': index = reactionFrame(f.elapsed, f.stun, clip.length); break;
      case 'dodge':
      case 'dodge-forward': index = dodgeFrame(f.elapsed, clip.length); break;
      default: index = strikeFrame(f, strikePose(this.art, this.loadout, f.slot)[0], clip.length);
    }

    const key = clip[index], meta = combatArtFrames[key];
    if (this.frameKey !== key) {
      this.sprite.setTexture(meta.page, key).setOrigin(meta.ox, meta.oy).setFlipX(!!meta.flip);
      this.frameKey = key;
    }
    this.recoil *= Math.exp(-delta / 44);
    const x = f.x + this.recoil;
    this.sprite.setX(x);
    const fallen = f.action === 'ko' ? Math.max(0, (fallProgress(f.elapsed) - .46) / .54) : 0;
    this.shadow.place(x, meta.feet, meta.lift, fallen, (.5 - meta.ox) * this.sprite.width);

    // Preserve the face and ink underneath a brief warm impact highlight.
    const lit = effects && (f.action === 'hit' || f.action === 'ko') && f.elapsed < 74;
    this.flash.setVisible(lit);
    if (lit) this.flash.setTexture(meta.page, key).setOrigin(meta.ox, meta.oy).setFlipX(!!meta.flip)
      .setX(x).setAlpha(.56 * (1 - f.elapsed / 74));

    const evading = f.action === 'dodge' && f.elapsed >= COMBAT.dodgeInvulnerableFrom && f.elapsed < COMBAT.dodgeInvulnerableTo;
    this.trailMs = evading ? this.trailMs + delta : 0;
    if (effects && evading && distance > 0 && this.trailMs >= 64) {
      this.trailMs %= 64;
      const ghost = this.scene.add.image(x, COMBAT.floorY, meta.page, key)
        .setOrigin(meta.ox, meta.oy).setFlipX(!!meta.flip).setTint(0x94b8b4).setAlpha(.24).setDepth(5);
      this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 135, onComplete: () => ghost.destroy() });
    }
  }

  destroy(): void { this.sprite.destroy(); this.flash.destroy(); this.shadow.destroy(); }
}
