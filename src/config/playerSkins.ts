export const AD_SKINS = {
  'skin-new-year': { name: 'Новогодний', videos: 1 },
  'skin-funny': { name: 'Чудак', videos: 3 },
} as const;

export type AdSkin = keyof typeof AD_SKINS;
export type PlayerSkin = 'player' | AdSkin;

export const PLAYER_SKINS = {
  player: { name: 'Классический' },
  ...AD_SKINS,
} as const;

export function isAdSkin(value: unknown): value is AdSkin {
  return typeof value === 'string' && Object.hasOwn(AD_SKINS, value);
}

export interface Wardrobe {
  equipped: PlayerSkin;
  watched: Record<AdSkin, number>;
}

export function freshWardrobe(): Wardrobe {
  return { equipped: 'player', watched: { 'skin-new-year': 0, 'skin-funny': 0 } };
}

export function skinUnlocked(wardrobe: Wardrobe, skin: PlayerSkin): boolean {
  return skin === 'player' || wardrobe.watched[skin] >= AD_SKINS[skin].videos;
}

export function isWardrobe(value: unknown): value is Wardrobe {
  if (!value || typeof value !== 'object') return false;
  const { equipped, watched } = value as Partial<Wardrobe>;
  if (!watched || typeof watched !== 'object' || (equipped !== 'player' && !isAdSkin(equipped))) return false;
  const validCounts = Object.entries(AD_SKINS).every(([id, skin]) => {
    const count = watched[id as AdSkin];
    return Number.isInteger(count) && count >= 0 && count <= skin.videos;
  });
  return validCounts && skinUnlocked({ equipped, watched }, equipped);
}
