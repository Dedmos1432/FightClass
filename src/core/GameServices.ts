import { AudioService } from '../services/AudioService';
import { SaveService } from '../services/SaveService';
import { SettingsService } from '../services/SettingsService';
import { browserStorage, StorageService } from '../services/StorageService';
import { GameAnalytics, type GoalReporter } from '../services/GameAnalytics';
import { Advertising } from '../platform/Advertising';
import type { PlatformService } from '../platform/YandexPlatform';

export class GameServices {
  readonly saves:SaveService;
  readonly settings:SettingsService;
  readonly audio:AudioService;
  readonly analytics:GameAnalytics;
  readonly ads:Advertising;
  constructor(readonly storage=new StorageService(browserStorage()), report?:GoalReporter, platform:PlatformService|null=null){
    this.analytics=new GameAnalytics(storage,report);
    this.saves=new SaveService(storage,this.analytics);
    this.settings=new SettingsService(storage,window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.audio=new AudioService(this.settings);
    this.ads=new Advertising(platform);
  }
}
