import { attackStartup, CombatWorld, fighter, type CombatEvent } from '../combat/CombatWorld';
import { ATTACK_SLOTS, COMBAT, type AttackSlot } from '../config/combat';
import type { CharacterStats } from './Progression';

export const BAG = { station: 1500, radius: 155, x: 1060, reach: 135, windowMs: 1100 } as const;

/** A streak may span multiple three-hit combinations. Only CombatWorld awards damage. */
export class BagSession {
  readonly world: CombatWorld;
  streak = 0;
  hits = 0;
  total = 0;
  damage = 0;
  remaining = 0;
  swing = 0;
  private velocity = 0;
  private previous: AttackSlot | null = null;
  private missed = false;
  hint: 'start' | 'miss' | 'repeat' | 'late' | 'link' | 'finish' | 'tired' = 'start';

  constructor(stats: Readonly<CharacterStats>, public best: number) {
    const player = fighter({ skin: 'player', x: BAG.x - 166, maxHP: stats.maxHP, stamina: stats.stamina,
      damage: stats.damage, speed: COMBAT.playerSpeed, canDodge: true });
    // An inert sparring target. Its health is restored after each contact, even with upgraded damage.
    const target = fighter({ skin: 'kim', x: BAG.x, maxHP: stats.damage * 3, stamina: 0,
      damage: 0, speed: 0, canDodge: false, facing: -1 });
    this.world = new CombatWorld(player, target);
  }

  attack(slot: AttackSlot): void {
    const f = this.world.player;
    if (!this.world.attack(f, slot) && f.stamina < ATTACK_SLOTS[slot].stamina) this.hint = 'tired';
  }

  update(delta: number): CombatEvent | undefined {
    const dt = Math.min(50, delta);
    this.velocity -= (this.swing * 28 + this.velocity * 5.6) * dt / 1000;
    this.swing += this.velocity * dt / 1000;
    const { player, enemy } = this.world;
    enemy.x = BAG.x + this.swing;
    this.world.update(dt);
    player.x = Math.max(485, Math.min(BAG.x - BAG.reach, player.x));
    if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - dt);
      if (!this.remaining) this.reset('late');
    }
    if (this.hint === 'tired' && player.stamina >= ATTACK_SLOTS[2].stamina) this.hint = 'start';
    const hit = this.world.events[0];
    if (hit) {
      enemy.hp = enemy.maxHP;
      this.velocity = Math.min(360, this.velocity + 185 + hit.slot * 55);
      this.hits++;
      this.total += hit.damage;
      this.damage = hit.damage;
      const repeated = hit.slot === this.previous;
      this.streak = repeated ? 1 : this.streak + 1;
      this.best = Math.max(this.best, this.streak);
      this.previous = hit.slot;
      this.remaining = BAG.windowMs;
      this.hint = repeated ? 'repeat' : hit.combo === 3 ? 'finish' : 'link';
    }
    // End the streak on the first frame after the strike's active window.
    const whiff = player.action === 'attack' && !player.hitLanded &&
      player.elapsed >= attackStartup(player.slot, player.combo) + ATTACK_SLOTS[player.slot].active;
    if (whiff && !this.missed) this.reset('miss');
    this.missed = whiff;
    return hit;
  }

  private reset(reason: 'late' | 'miss'): void {
    this.previous = null;
    this.streak = this.remaining = 0;
    this.hint = reason;
  }
}
