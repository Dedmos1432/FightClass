import type { SeriesEndReason } from '../combat/RoundRules';
import type { StyleId } from '../config/styles';
import type { StorageService } from './StorageService';

type GameEntry = 'new' | 'continue';
type Fight = { mode: 'career'; opponent_id: string } | { mode: 'endless' };
type Training = 'bench' | 'endless';
type GoalParams = {
  game_started: { entry_mode: GameEntry };
  fight_lost: Fight;
  fight_retried: Fight & { seconds_since_loss: number };
  endless_run_finished: { wins: number; end_reason: SeriesEndReason };
  training_time_recorded: { activity: Training; active_ms: number };
  fight_started: Fight & { style_id: StyleId; style_source: 'default' | 'chosen' };
};

export type GoalReporter = <Goal extends keyof GoalParams>(goal: Goal, params: GoalParams[Goal]) => void;

const RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const TRAINING_INTERVAL_MS = 30_000;
// Metrica counts the same goal from one visitor at most once per second.
const TRAINING_MIN_SPACING_MS = 1_050;
const STORAGE_PREFIX = 'fightclass3.analytics.v1';
const defeatKey = (fight: Fight) => `${STORAGE_PREFIX}.loss.${fight.mode === 'career' ? fight.opponent_id : 'endless'}`;

export class GameAnalytics {
  private pendingEntry: GameEntry | null = null;
  private saveId: string | null = null;
  private readonly trainingMs: Record<Training, number> = { bench: 0, endless: 0 };
  private readonly trainingTimers: Partial<Record<Training, ReturnType<typeof setTimeout>>> = {};
  private lastTrainingReport = -Infinity;

  constructor(private readonly storage: StorageService, private readonly report?: GoalReporter) {}

  requestGameEntry(entry: GameEntry, saveId: string): void {
    this.pendingEntry = entry;
    this.saveId = saveId;
  }

  enteredGame(): void {
    if (!this.pendingEntry) return;
    const entry_mode = this.pendingEntry;
    this.pendingEntry = null;
    this.send('game_started', { entry_mode });
  }

  fightStarted(fight: Fight, runId: string, style: StyleId, styleChosen: boolean): void {
    if (!this.report) return;
    const startKey = `${STORAGE_PREFIX}.start.${fight.mode}`;
    const previous = this.storage.read(startKey);
    if (previous.status === 'ok' && previous.value === runId) return;
    this.storage.write(startKey, runId);
    this.send('fight_started', { ...fight, style_id: style, style_source: styleChosen ? 'chosen' : 'default' });

    const key = defeatKey(fight), previousLoss = this.storage.read(key);
    if (previousLoss.status !== 'ok' || !Array.isArray(previousLoss.value)) return;
    const [saveId, time] = previousLoss.value;
    if (!this.saveId || saveId !== this.saveId || typeof time !== 'number') return;
    this.storage.write(key, null);
    const elapsed = Date.now() - time;
    if (elapsed >= 0 && elapsed <= RETRY_WINDOW_MS) {
      this.send('fight_retried', { ...fight, seconds_since_loss: Math.floor(elapsed / 1000) });
    }
  }

  fightLost(fight: Fight): void {
    if (!this.report) return;
    this.storage.write(defeatKey(fight), [this.saveId, Date.now()]);
    this.send('fight_lost', fight);
  }

  endlessFinished(wins: number, end_reason: SeriesEndReason): void {
    this.send('endless_run_finished', { wins, end_reason });
    if (end_reason !== 'draw') this.fightLost({ mode: 'endless' });
  }

  recordTraining(activity: Training, delta: number): void {
    if (!this.report) return;
    this.trainingMs[activity] += delta;
    if (this.trainingMs[activity] >= TRAINING_INTERVAL_MS) this.flushTraining(activity);
  }

  flushTraining(activity: Training): void {
    const active_ms = Math.round(this.trainingMs[activity]);
    if (!this.report || active_ms === 0 || this.trainingTimers[activity] !== undefined) return;
    const delay = TRAINING_MIN_SPACING_MS - (performance.now() - this.lastTrainingReport);
    if (delay > 0) {
      this.trainingTimers[activity] = setTimeout(() => {
        delete this.trainingTimers[activity];
        this.flushTraining(activity);
      }, Math.ceil(delay));
      return;
    }
    this.trainingMs[activity] = 0;
    this.lastTrainingReport = performance.now();
    this.send('training_time_recorded', { activity, active_ms });
  }

  private send<Goal extends keyof GoalParams>(goal: Goal, params: GoalParams[Goal]): void {
    // Tracking failures must never interrupt gameplay or progression.
    try { this.report?.(goal, params); } catch { /* Analytics unavailable. */ }
  }
}
