import Phaser from 'phaser';
import { preloadCombat } from '../assets/combatAssets';
import { CombatFighterView } from '../characters/CombatFighterView';
import { impactBurst } from '../combat/CombatEffects';
import { loadoutFor } from '../combat/moves';
import { COMBAT } from '../config/combat';
import { SCENES } from '../config/game';
import { WORLD } from '../config/lobby';
import type { GameServices } from '../core/GameServices';
import { CombatInput } from '../input/CombatInput';
import { BAG, BagSession } from '../training/BagSession';
import { HeavyBag } from '../training/HeavyBag';
import { BagView } from '../ui/BagView';
import { worldLettering } from '../ui/worldLettering';
import { RoomBackdrop } from './RoomBackdrop';

export class BagScene extends Phaser.Scene {
  private tick?: (dt: number) => void;

  constructor(private readonly services: GameServices) { super(SCENES.bag); }

  preload(): void {
    const { saves } = this.services;
    preloadCombat(this, [saves.playerSkin], loadoutFor(saves.lobbyState.style, saves.freestyle));
  }

  create(): void {
    if (document.querySelector<HTMLElement>('#ui')?.dataset.screen === 'load-error') return;
    const { saves, settings, audio } = this.services;
    new RoomBackdrop(this, 'dojo');
    const session = new BagSession(saves.stats, saves.bagRecord);
    const { world } = session;
    const player = world.player;
    const loadout = loadoutFor(saves.lobbyState.style, saves.freestyle);
    const bag = new HeavyBag(this, BAG.x);
    const fighter = new CombatFighterView(this, player, loadout, saves.playerSkin);
    const view = new BagView(this.services, loadout);
    const leave = () => this.scene.start(SCENES.dojo, { spawnX: BAG.station - 125 });
    const pause = () => {
      if (view.hasDialog) return;
      controls.clear();
      this.tweens.timeScale = 0;
      view.pause(leave);
    };
    const controls = new CombatInput(() => view.hasDialog, slot => session.attack(slot),
      direction => world.dodge(player, direction), pause, () => world.clearInputBuffer(player));
    view.on('#bag-back', 'click', leave);
    view.on('.brand', 'click', event => { event.preventDefault(); leave(); });
    view.on('#bag-pause', 'click', pause);
    this.resize(this.scale.gameSize);
    this.scale.on('resize', this.resize, this);
    this.tick = dt => {
      if (view.hasDialog || document.hidden) return;
      this.tweens.timeScale = 1;
      player.direction = controls.direction;
      player.blocking = controls.block;
      const hit = session.update(dt);
      fighter.update(dt);
      bag.move(session.swing);
      if (hit) {
        saves.recordBagStreak(session.best);
        audio.play('bag');
        const y = COMBAT.floorY - fighter.impactHeight(hit.slot);
        if (settings.current.animatedBackground) impactBurst(this, world.enemy.x - 55, y, 1, false, 1 + hit.slot * .1);
        const value = worldLettering(this, world.enemy.x + 108, y, '+' + view.format(hit.damage), {
          fontSize: '44px', color: hit.bonus ? '#ffb178' : '#fff0d9', strokeThickness: 6,
        }).setOrigin(.5).setDepth(9);
        this.tweens.add({targets: value, y: y - 55, alpha: 0, duration: 580, onComplete: () => value.destroy()});
      }
      view.refresh(session);
    };
    this.tick(0);
    this.events.once('shutdown', () => {
      this.tick = undefined;
      this.tweens.timeScale = 1;
      this.scale.off('resize', this.resize, this);
      controls.destroy(); fighter.destroy(); view.destroy();
    });
  }

  update(_time: number, delta: number): void { this.tick?.(Math.min(50, delta)); }

  private resize(size: Phaser.Structs.Size): void {
    this.cameras.main.setViewport(0, 0, size.width, size.height)
      .setZoom(Math.min(size.width / WORLD.width, size.height / WORLD.height) * 1.28).centerOn(920, 630);
  }
}
