import type Phaser from 'phaser';
import rawManifest from './combatManifest.json' with { type: 'json' };
import skinManifest from './playerSkinManifest.json' with { type: 'json' };
import { ENDLESS_ENEMY_SKINS, type FighterSkin } from '../combat/Opponents';
import { isAdSkin, type AdSkin } from '../config/playerSkins';
import { isMoveId, type Loadout } from '../combat/moves';
import { queueDeliveryAtlases } from './deliveryAssets';

interface FrameMeta {
  page: string; ox: number; oy: number;
  flip?: boolean; feet?: number[]; lift?: number;
}
export type CombatArt = FighterSkin | AdSkin;
export const combatManifest = rawManifest as {
  pages: string[]; frames: Record<string, FrameMeta>;
  characters: Record<FighterSkin, Record<string, string[]>>;
};
export const combatArtFrames: Record<string, FrameMeta> = { ...combatManifest.frames, ...skinManifest.combat.frames };
export const combatArtClips: Record<CombatArt, Record<string, string[]>> = {
  ...combatManifest.characters, ...skinManifest.combat.characters,
};
const combatArtPages = [...combatManifest.pages, ...skinManifest.combat.pages];
export const ENDLESS_COMBAT_SKINS = ['player', ...ENDLESS_ENEMY_SKINS] as const;

/** A bout only needs its two fighters, not the entire twelve-person roster. */
export function combatPagesFor(skins: readonly CombatArt[], loadout?: Loadout): string[] {
  const wanted = new Set(skins);
  const pages = new Set<string>();
  if (loadout) for (const skin of wanted) {
    if (!isAdSkin(skin)) continue;
    for (const [key, frames] of Object.entries(combatArtClips[skin])) {
      const action = key.slice(0, key.lastIndexOf('-'));
      if (!isMoveId(action) || loadout.includes(action)) {
        for (const frame of frames) pages.add(combatArtFrames[frame].page);
      }
    }
  }
  return combatArtPages.filter(page => {
    const skin = page.replace(/-\d+$/, '') as CombatArt;
    return wanted.has(skin) && (!loadout || !isAdSkin(skin) || pages.has(page));
  });
}

/** Call after prior fighter sprites are destroyed, at scene preload or between rounds.
 * Phaser textures outlive scenes: remove unused atlases to release their GPU memory.
 * Only manifest-owned combat pages are eligible; room and exploration assets survive.
 */
export function prepareCombatTextures(
  textures: { exists(key: string): boolean; remove(key: string): unknown },
  skins: readonly CombatArt[],
  loadout?: Loadout,
): string[] {
  const pages = combatPagesFor(skins, loadout), wanted = new Set(pages);
  for (const page of combatArtPages) {
    if (!wanted.has(page) && textures.exists(page)) textures.remove(page);
  }
  return pages;
}

/** Queue missing pages without evicting the fighters still finishing their round. */
export function queueCombatAtlases(
  scene: { textures: { exists(key: string): boolean }; load: { atlas(key: string, textureURL: string, atlasURL: string): unknown } },
  skins: readonly CombatArt[],
  loadout?: Loadout,
): boolean {
  return queueDeliveryAtlases(scene, combatPagesFor(skins, loadout));
}

export function preloadCombat(scene: Phaser.Scene, skins: readonly CombatArt[] = ENDLESS_COMBAT_SKINS, loadout?: Loadout): void {
  const ui = document.querySelector<HTMLElement>('#ui')!;
  ui.dataset.screen = 'loading';
  ui.innerHTML = '<div class="loading-screen"><p>FIGHT CLASS</p><progress aria-label="Загрузка бойцов" max="1" value="0"></progress></div>';
  const progress = (value: number): void => { ui.querySelector('progress')?.setAttribute('value', String(value)); };
  const failure = (): void => {
    ui.dataset.screen = 'load-error';
    ui.innerHTML = '<div class="loading-screen"><h1>Не удалось загрузить бойцов</h1><p>Прогресс сохранён.</p><button class="button primary" id="retry-combat">Повторить загрузку</button></div>';
    ui.querySelector('#retry-combat')?.addEventListener('click', () => window.location.reload());
  };
  scene.load.on('progress', progress); scene.load.once('loaderror', failure);
  scene.events.once('shutdown', () => { scene.load.off('progress', progress); scene.load.off('loaderror', failure); });
  const pages = prepareCombatTextures(scene.textures, skins, loadout);
  queueDeliveryAtlases(scene, pages);
}
