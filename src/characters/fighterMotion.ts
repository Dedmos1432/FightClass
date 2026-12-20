import type { CombatArt } from '../assets/combatAssets';
import { attackStartup, type Fighter } from '../combat/CombatWorld';
import type { Loadout, MoveId } from '../combat/moves';
import type { EnemySkin } from '../combat/Opponents';
import { ATTACK_SLOTS, COMBAT } from '../config/combat';

// Index of the contact drawing (zero-based), height above the canvas floor.
// These are properties of the artwork, independent of the combat slot.
type Strike = readonly [frame: number, height: number];
const classic: Record<MoveId, Strike> = {
  jab: [4, 233], hook: [4, 258], uppercut: [4, 257],
  'mma-jab': [4, 233], cross: [4, 237], 'low-kick': [3, 88],
  'axe-kick': [7, 220], 'front-kick': [4, 177], 'spinning-back-kick': [5, 174],
  teep: [4, 199], roundhouse: [4, 192], 'jumping-roundhouse': [4, 214],
};
const funny: Record<MoveId, Strike> = {
  jab: [5, 226], hook: [6, 221], uppercut: [5, 221],
  'mma-jab': [5, 226], cross: [5, 221], 'low-kick': [5, 93],
  'axe-kick': [9, 192], 'front-kick': [5, 164], 'spinning-back-kick': [7, 151],
  teep: [6, 172], roundhouse: [5, 164], 'jumping-roundhouse': [7, 194],
};
const opponents: Record<EnemySkin, [Strike, Strike, Strike]> = {
  kim: [[7,255], [11,257], [7,114]],
  kwon: [[6,237], [6,237], [7,172]],
  yeo: [[6,232], [7,229], [6,94]],
  shim: [[8,251], [7,251], [6,113]],
  bang: [[6,194], [8,184], [8,215]],
  jang: [[8,216], [8,186], [8,215]],
  cha: [[6,199], [6,184], [8,200]],
  young: [[6,247], [6,249], [8,268]],
  sunny: [[6,251], [6,215], [7,102]],
  lee: [[6,227], [6,216], [7,112]],
  yang: [[6,260], [7,240], [7,122]],
  maria: [[6,251], [5,112], [5,203]],
};

export function strikePose(art: CombatArt, loadout: Loadout, slot: Fighter['slot']): Strike {
  if (art === 'skin-funny') return funny[loadout[slot]];
  if (art === 'player' || art === 'skin-new-year') return classic[loadout[slot]];
  return opponents[art][slot];
}

const unit = (v: number): number => Math.max(0, Math.min(1, v));

export function strikeFrame(f: Fighter, contact: number, count: number): number {
  const startup = attackStartup(f.slot, f.combo);
  const spec = ATTACK_SLOTS[f.slot];
  // Load weight, accelerate into the strike, then hold the silhouette through contact.
  if (f.elapsed < startup) {
    const progress = unit(f.elapsed / startup);
    return Math.min(contact - 1, Math.round(contact * progress * (.65 + .35 * progress)));
  }
  const recovery = unit((f.elapsed - startup - spec.active) / spec.recovery);
  return contact + Math.round((count - 1 - contact) * recovery * (1.65 - .65 * recovery));
}

export function reactionFrame(elapsed: number, stun: number, count: number): number {
  // A broken guard lengthens recovery, not the initial snap of the head.
  const snap = Math.min(68, stun * .3);
  const peak = Math.floor((count - 1) * .46);
  if (elapsed < snap) return Math.round(peak * Math.sqrt(unit(elapsed / snap)));
  return peak + Math.round((count - 1 - peak) * unit((elapsed - snap) / (stun - snap)));
}

export function dodgeFrame(elapsed: number, count: number): number {
  // The last quarter of the drawings are the landing, after the translation stops.
  const travel = unit(elapsed / COMBAT.dodgeTravelMs);
  const settle = unit((elapsed - COMBAT.dodgeTravelMs) / (COMBAT.dodgeDuration - COMBAT.dodgeTravelMs));
  return Math.round((count - 1) * (.74 * travel + .26 * settle));
}

export function fallProgress(elapsed: number): number {
  const t = unit(elapsed / 880);
  return t * t * (3 - 2 * t);
}
