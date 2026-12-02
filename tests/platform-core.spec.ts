import { test,expect } from '@playwright/test';
import { PlatformService, type CloudPlayer, type YandexSdk } from '../src/platform/YandexPlatform';
import { CloudSaves,CLOUD_KEY } from '../src/platform/CloudSaves';
import { StorageService } from '../src/services/StorageService';
import { SaveService } from '../src/services/SaveService';
import { GAME } from '../src/config/game';
import { Advertising } from '../src/platform/Advertising';
import { ADVERTISING } from '../src/config/advertising';

function mock(remote:unknown={}) {
  const events=new Map<string,()=>void>(),calls:string[]=[],writes:Record<string,unknown>[]=[];
  const player:CloudPlayer={getData:async()=>({[CLOUD_KEY]:remote}),setData:async data=>{writes.push(structuredClone(data));}};
  const sdk:YandexSdk={features:{LoadingAPI:{ready:()=>calls.push('ready')},GameplayAPI:{start:()=>calls.push('start'),stop:()=>calls.push('stop')}},
    on:(key,listener)=>{events.set(key,listener);},off:(key)=>{events.delete(key);},getPlayer:async()=>player};
  return {events,calls,writes,player,sdk};
}
const saved=()=>{const service=new SaveService(new StorageService(null));service.startNew();service.skipTutorial();return service.current!;};

test('SDK: готовность однократная, разметка не дублируется, пауза платформы не запускает меню',()=>{
  const m=mock(),platform=new PlatformService(m.sdk),paused:boolean[]=[];platform.subscribe(value=>paused.push(value));
  platform.markReady();platform.markReady();platform.setPlaying(false);platform.setPlaying(true);platform.setPlaying(true);
  m.events.get('game_api_pause')!();platform.setPlaying(true);m.events.get('game_api_resume')!();
  expect(m.calls).toEqual(['ready','start','stop']);expect(paused).toEqual([true,false]);
  platform.setPlaying(true);platform.setPlaying(false);m.events.get('game_api_pause')!();m.events.get('game_api_resume')!();
  expect(m.calls.slice(-2)).toEqual(['start','stop']);platform.destroy();expect(m.events.size).toBe(0);
});
test('SDK: игра вне платформы не зависит от SDK и поддерживает тот же цикл состояний',()=>{
  const platform=new PlatformService(null);platform.markReady();platform.setPlaying(true);platform.setPlaying(false);platform.destroy();
  expect(platform.paused).toBe(false);
});

test('реклама: результат проходит без SDK, ошибка или повторные callbacks продолжают переход ровно один раз',()=>{
  let time=0,actions=0;
  const noSdk=new Advertising();noSdk.afterResult(()=>actions++);
  expect(actions).toBe(1);expect(noSdk.available).toBe(false);
  const m=mock();let callbacks:Parameters<NonNullable<YandexSdk['adv']>['showRewardedVideo']>[0]['callbacks']={};
  m.sdk.adv={showRewardedVideo:()=>{},showFullscreenAdv:options=>{callbacks=options.callbacks;}};
  const ads=new Advertising(new PlatformService(m.sdk),()=>time),states:boolean[]=[];
  ads.subscribe(()=>states.push(ads.busy));
  ads.afterResult(()=>actions++);expect(actions).toBe(2);expect(ads.busy).toBe(false);
  time=ADVERTISING.interstitialIntervalMs;
  ads.afterResult(()=>actions++);ads.afterResult(()=>actions++);
  expect(ads.busy).toBe(true);expect(actions).toBe(2);
  callbacks.onError?.(new Error('offline'));callbacks.onClose?.(false);
  expect(actions).toBe(3);expect(states).toEqual([true,false]);
  ads.afterResult(()=>actions++);expect(actions).toBe(4);expect(ads.busy).toBe(false);
});

test('реклама: только onRewarded начисляет бонус, повторный сигнал и закрытие не дублируют награду',()=>{
  const m=mock();let callbacks:Parameters<NonNullable<YandexSdk['adv']>['showRewardedVideo']>[0]['callbacks']={};
  m.sdk.adv={showRewardedVideo:options=>{callbacks=options.callbacks;}};
  const ads=new Advertising(new PlatformService(m.sdk));let awards=0;const outcomes:string[]=[];
  ads.reward(()=>awards++,value=>outcomes.push(value));
  callbacks.onOpen?.();callbacks.onRewarded?.();callbacks.onRewarded?.();
  expect(awards).toBe(1);expect(ads.busy).toBe(true);expect(outcomes).toEqual([]);
  callbacks.onClose?.(true);callbacks.onError?.(new Error('late'));
  expect(ads.busy).toBe(false);expect(outcomes).toEqual(['rewarded']);
  ads.reward(()=>awards++,value=>outcomes.push(value));callbacks.onClose?.(false);callbacks.onRewarded?.();
  expect(awards).toBe(1);expect(outcomes).toEqual(['rewarded','closed']);
});

test('реклама: ошибка SDK и уничтожение сервиса не оставляют локальную паузу или позднюю награду',()=>{
  const m=mock();m.sdk.adv={showRewardedVideo:()=>{throw new Error('unavailable');}};
  const ads=new Advertising(new PlatformService(m.sdk)),outcomes:string[]=[];let awards=0;
  ads.reward(()=>awards++,value=>outcomes.push(value));
  expect(ads.busy).toBe(false);expect(outcomes).toEqual(['error']);
  let callbacks:Parameters<NonNullable<YandexSdk['adv']>['showRewardedVideo']>[0]['callbacks']={};
  m.sdk.adv.showRewardedVideo=options=>{callbacks=options.callbacks;};
  ads.reward(()=>awards++,value=>outcomes.push(value));ads.destroy();callbacks.onRewarded?.();callbacks.onClose?.(true);
  expect(ads.busy).toBe(false);expect(ads.available).toBe(false);expect(awards).toBe(0);expect(outcomes).toEqual(['error']);
});
test('облако: целиком восстанавливает более новое проверенное сохранение до создания SaveService',async()=>{
  const local=saved(),remote={...saved(),updatedAt:'2090-01-01T00:00:00.000Z'};
  const storage=new StorageService(null);storage.write(GAME.storage.session,local);const m=mock(remote);
  const cloud=await CloudSaves.connect(storage,m.player);
  expect(new SaveService(storage).current?.id).toBe(remote.id);cloud.destroy();
});
test('облако: старое или повреждённое сохранение не перезаписывает локальное; начатая новая игра защищена от поздней загрузки',async()=>{
  for(const remote of [{...saved(),updatedAt:'2000-01-01T00:00:00.000Z'},null,{version:99}]){
    const storage=new StorageService(null),local=saved();storage.write(GAME.storage.session,local);
    const cloud=await CloudSaves.connect(storage,mock(remote).player);expect(new SaveService(storage).current?.id).toBe(local.id);cloud.destroy();
  }
  const storage=new StorageService(null),m=mock(),remote={...saved(),updatedAt:'2090-01-01T00:00:00.000Z'};
  let respond!:(data:Record<string,unknown>)=>void;
  m.player.getData=()=>new Promise(resolve=>{respond=resolve;});
  const connecting=CloudSaves.connect(storage,m.player),local=saved();storage.write(GAME.storage.session,local);
  respond({[CLOUD_KEY]:remote});const cloud=await connecting;expect(new SaveService(storage).current?.id).toBe(local.id);cloud.destroy();
});
test('облако: частые checkpoints объединяются, запросы разделены 10 секундами, последняя версия не теряется',async()=>{
  const storage=new StorageService(null),m=mock();let now=0;
  const cloud=new CloudSaves(storage,m.player,()=>now),local=saved();storage.write(GAME.storage.session,local);
  await cloud.flush();expect(m.writes).toHaveLength(1);
  for(let i=0;i<20;i++)storage.write(GAME.storage.session,{...local,player:{...local.player!,x:500+i}});
  await cloud.flush();expect(m.writes).toHaveLength(1);now=10_000;await cloud.flush();expect(m.writes).toHaveLength(2);
  expect((m.writes[1][CLOUD_KEY] as typeof local).player?.x).toBe(519);cloud.destroy();
});
test('облако: ошибка отправки сохраняет локальный прогресс и допускает повтор, уничтожение отключает новые запросы',async()=>{
  const storage=new StorageService(null),m=mock();let now=0,attempts=0;
  m.player.setData=async()=>{if(++attempts===1)throw new Error('offline');};
  const cloud=new CloudSaves(storage,m.player,()=>now),local=saved();storage.write(GAME.storage.session,local);
  await cloud.flush();expect(new SaveService(storage).current?.id).toBe(local.id);
  now=10_000;await cloud.flush();expect(attempts).toBe(2);cloud.destroy();
  storage.write(GAME.storage.session,saved());now=20_000;await cloud.flush();expect(attempts).toBe(2);
});
