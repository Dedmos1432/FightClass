import { AudioService } from '../services/AudioService';
import { SaveService } from '../services/SaveService';
import { SettingsService } from '../services/SettingsService';
import { browserStorage, StorageService } from '../services/StorageService';
import { GameAnalytics, type GoalReporter } from '../services/GameAnalytics';

export class GameServices {
  readonly saves:SaveService;
  readonly settings:SettingsService;
  readonly audio:AudioService;
  readonly analytics:GameAnalytics;
  constructor(readonly storage=new StorageService(browserStorage()), report?:GoalReporter){
    this.analytics=new GameAnalytics(storage,report);
    this.saves=new SaveService(storage,this.analytics);
    this.settings=new SettingsService(storage,window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.audio=new AudioService(this.settings);
  }
}
