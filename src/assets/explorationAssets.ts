import Phaser from 'phaser';
import { GAME } from '../config/game';
import lobbyUrl from '../../assets/optimized/lobby.webp?url';
import gymUrl from '../../assets/optimized/gym.webp?url';
import dojoUrl from '../../assets/optimized/dojo.webp?url';
import { deliveryManifest, queueGroup, textureRef } from './deliveryAssets';
import { AD_SKINS, type PlayerSkin } from '../config/playerSkins';

const backgrounds = { lobby: lobbyUrl, gym: gymUrl, dojo: dojoUrl } as const;
export type RoomId = keyof typeof backgrounds;

export function playerTextureKey(state: string, direction: string, frame: number, skin: PlayerSkin = 'player'): string {
  return `${skin}-${state}-${direction}-${String(frame).padStart(2, '0')}`;
}

export function preloadExploration(scene: Phaser.Scene, room: RoomId, skin: PlayerSkin): void {
  const ui = document.querySelector<HTMLElement>('#ui')!;
  ui.dataset.screen = 'loading';
  ui.innerHTML = `<div class="loading-screen"><span class="brand-mark"><i></i><i></i><i></i></span><p>${GAME.title.toUpperCase()}</p><progress aria-label="Загрузка локации" max="1" value="0"></progress></div>`;
  const onProgress = (value: number): void => { ui.querySelector('progress')?.setAttribute('value', String(value)); };
  const onError = (): void => {
    ui.dataset.screen = 'load-error';
    ui.innerHTML = '<div class="loading-screen"><h1>Не удалось загрузить локацию</h1><p>Сессия сохранена. Попробуй ещё раз.</p><button class="button primary" id="retry-world">Повторить загрузку</button></div>';
    ui.querySelector('#retry-world')?.addEventListener('click', () => window.location.reload());
  };
  scene.load.on(Phaser.Loader.Events.PROGRESS, onProgress);
  scene.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.load.off(Phaser.Loader.Events.PROGRESS, onProgress);
    scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  });
  if (!scene.textures.exists(`background-${room}`)) {
    scene.load.image({ key: `background-${room}`, url: backgrounds[room], xhrSettings: { responseType: 'blob', timeout: 20000 } });
  }
  for (const other of Object.keys(AD_SKINS)) {
    if (other === skin) continue;
    for (const state of ['idle', 'walk']) {
      for (const direction of ['left', 'right']) scene.anims.remove(`${other}-${state}-${direction}`);
    }
    for (const group of [`${other}-exploration`, `${other}-gym`]) {
      for (const key of deliveryManifest.groups[group]) {
        if (scene.textures.exists(key)) scene.textures.remove(key);
      }
    }
  }
  queueGroup(scene, skin === 'player' ? 'exploration' : `${skin}-exploration`);
}

export function createPlayerAnimations(scene: Phaser.Scene, skin: PlayerSkin): void {
  for (const state of ['idle', 'walk']) {
    for (const direction of ['left', 'right']) {
      const key = `${skin}-${state}-${direction}`;
      if (scene.anims.exists(key)) continue;
      const length = state === 'walk' && skin !== 'player' ? 16 : 8;
      scene.anims.create({ key, frames: Array.from({ length }, (_, index) => textureRef(playerTextureKey(state, direction, index + 1, skin))), frameRate: state === 'walk' ? 11 * length / 8 : 7, repeat: -1 });
    }
  }
}
