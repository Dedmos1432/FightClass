import Phaser from 'phaser';
import { queueDeliveryAtlases, queueGroup, textureRef } from './deliveryAssets';
import type { PlayerSkin } from '../config/playerSkins';

export function preloadGym(scene: Phaser.Scene, skin: PlayerSkin): void {
  if (skin === 'player') queueGroup(scene, 'gym');
  else {
    queueDeliveryAtlases(scene, [textureRef('gym-bench').key]);
    queueGroup(scene, `${skin}-gym`);
  }
}

export function pressTexture(frame: number): string {
  const sampled = Math.max(0, Math.min(96, Math.round(frame / 2) * 2));
  return `gym-press_${String(sampled).padStart(3, '0')}`;
}
