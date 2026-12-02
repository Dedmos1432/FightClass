import { ADVERTISING } from '../config/advertising';
import type { PlatformService, YandexSdk } from './YandexPlatform';

export type RewardedAdResult = 'rewarded' | 'closed' | 'unavailable' | 'error';

interface PendingAd {
  rewarded: boolean;
  finish: (result: RewardedAdResult) => void;
}

/** SDK callbacks own ad completion. A missing callback never restarts play under an open ad. */
export class Advertising {
  private pending: PendingAd | null = null;
  private nextInterstitialAt: number;
  private destroyed = false;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly platform: PlatformService | null = null,
    private readonly now: () => number = () => performance.now()) {
    this.nextInterstitialAt = this.now() + ADVERTISING.interstitialIntervalMs;
  }

  get available(): boolean { return !this.destroyed && typeof this.sdk?.adv?.showRewardedVideo === 'function'; }
  get busy(): boolean { return this.pending !== null; }
  private get sdk(): YandexSdk | null { return this.platform?.sdk ?? null; }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  afterResult(action: () => void): void {
    if (this.destroyed || this.busy) return;
    const adv = this.sdk?.adv;
    if (!adv?.showFullscreenAdv || this.now() < this.nextInterstitialAt) { action(); return; }
    // Rate-limit attempts as well as successful shows, including network errors.
    this.nextInterstitialAt = this.now() + ADVERTISING.interstitialIntervalMs;
    const request = this.begin(() => action());
    try {
      adv.showFullscreenAdv({ callbacks: {
        onOpen: () => this.opened(request),
        onClose: () => this.complete(request, 'closed'),
        onError: () => this.complete(request, 'error'),
      } });
    } catch { this.complete(request, 'error'); }
  }

  reward(onRewarded: () => void, onFinished: (result: RewardedAdResult) => void): void {
    if (this.destroyed || this.busy || !this.available) { onFinished('unavailable'); return; }
    const request = this.begin(onFinished);
    try {
      this.sdk!.adv!.showRewardedVideo({ callbacks: {
        onOpen: () => this.opened(request),
        onRewarded: () => {
          if (this.pending !== request || request.rewarded) return;
          request.rewarded = true;
          onRewarded();
        },
        onClose: () => this.complete(request, request.rewarded ? 'rewarded' : 'closed'),
        onError: () => this.complete(request, request.rewarded ? 'rewarded' : 'error'),
      } });
    } catch { this.complete(request, request.rewarded ? 'rewarded' : 'error'); }
  }

  private begin(finish: PendingAd['finish']): PendingAd {
    const request = { rewarded: false, finish };
    this.pending = request;
    this.listeners.forEach(listener => listener());
    return request;
  }

  private opened(request: PendingAd): void {
    if (this.pending === request) this.nextInterstitialAt = this.now() + ADVERTISING.interstitialIntervalMs;
  }

  private complete(request: PendingAd, result: RewardedAdResult): void {
    if (this.pending !== request) return;
    this.pending = null;
    this.listeners.forEach(listener => listener());
    request.finish(result);
  }

  destroy(): void {
    this.destroyed = true;
    this.pending = null;
    this.listeners.forEach(listener => listener());
    this.listeners.clear();
  }
}
