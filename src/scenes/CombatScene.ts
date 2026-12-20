import Phaser from 'phaser';
import { SCENES } from '../config/game';
import { WORLD } from '../config/lobby';
import { COMBAT } from '../config/combat';
import type { GameServices } from '../core/GameServices';
import { preloadCombat, prepareCombatTextures, queueCombatAtlases } from '../assets/combatAssets';
import { RoomBackdrop } from './RoomBackdrop';
import { CombatWorld, fighter, enemyFighter } from '../combat/CombatWorld';
import { BotBrain } from '../combat/BotBrain';
import { opponentAt, type Opponent } from '../combat/Opponents';
import { loadoutFor } from '../combat/moves';
import { CombatFighterView } from '../characters/CombatFighterView';
import { CombatInput } from '../input/CombatInput';
import { CombatView } from '../ui/CombatView';
import { Knockout } from '../combat/Knockout';
import { combatEffect } from '../combat/CombatEffects';
import { enemyBoosted, roundElapsed, roundEnemyDamage, roundOutcome, roundRemaining, type SeriesEndReason } from '../combat/RoundRules';

export class CombatScene extends Phaser.Scene {
  private knockout!: Knockout;
  private world: CombatWorld | null = null;
  private brain: BotBrain | null = null;
  private view: CombatView | null = null;
  private playerView: CombatFighterView | null = null;
  private enemyView: CombatFighterView | null = null;
  private controls: CombatInput | null = null;
  private profile: Opponent = opponentAt(0);
  private phase: 'countdown' | 'fighting' | 'intermission' | 'defeat' | 'result' = 'countdown';
  private timer = 0;
  private savedElapsed = 0;
  private survivalMs = 0;
  private roundMs = 0;
  private boostNoticeMs = 0;
  private endReason: SeriesEndReason = 'knockout';
  private runId = '';
  private wins = 0;
  private nextRoundReady = true;
  private result: { wins: number; gain: number; damage: number } | null = null;
  constructor(private readonly services: GameServices) { super(SCENES.fight); }
  init(): void {
    this.world=null; this.view=null; this.controls=null; this.playerView=null; this.enemyView=null; this.brain=null;
    this.phase='countdown'; this.timer=COMBAT.countdownMs; this.savedElapsed=0; this.survivalMs=0; this.result=null;
    this.roundMs=0; this.boostNoticeMs=0; this.endReason='knockout';
    this.nextRoundReady=true;
  }
  preload(): void {
    const { saves } = this.services;
    const run = saves.activeRun;
    if (run) preloadCombat(this, [saves.playerSkin, opponentAt(run.wins,run.id,run.roundStartedMs).skin],
      loadoutFor(saves.lobbyState.style, saves.freestyle));
  }
  create(): void {
    const run = this.services.saves.activeRun;
    if (!run) { this.scene.start(SCENES.dojo); return; }
    if (document.querySelector<HTMLElement>('#ui')?.dataset.screen === 'load-error') return;
    this.runId = run.id; this.wins = run.wins;
    new RoomBackdrop(this,'dojo');
    this.cameras.main.setBackgroundColor('#0a0f0b');
    const loadout = loadoutFor(this.services.saves.lobbyState.style, this.services.saves.freestyle);
    this.view = new CombatView(this.services, loadout);
    this.knockout = new Knockout(this, this.view, 'background-dojo');
    this.buildRound();
    this.controls = new CombatInput(() => this.phase !== 'fighting' || this.loadFailed || Boolean(this.view?.hasDialog),
      slot => { if (this.world) this.world.attack(this.world.player,slot); },
      direction => { if (this.world) this.world.dodge(this.world.player, direction); }, () => this.pause(), () => {
        if(this.world) { this.world.clearInputBuffer(this.world.player); this.world.clearInputBuffer(this.world.enemy); }
      }, () => this.view?.root.dataset.touch==='true');
    this.view.on('#fight-pause','click',() => this.pause());
    this.view.on('.brand','click',event => { event.preventDefault(); this.pause(); });
    window.addEventListener('pagehide',() => this.checkpoint(),{signal:this.view.events.signal});
    window.addEventListener('fightclass-suspend',()=>this.checkpoint(),{signal:this.view.events.signal});
    this.resize(this.scale.gameSize);
    this.scale.on(Phaser.Scale.Events.RESIZE,this.resize,this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,() => {
      this.services.analytics.flushTraining('endless');
      this.checkpoint(); this.controls?.destroy(); this.playerView?.destroy(); this.enemyView?.destroy(); this.view?.destroy();
      this.scale.off(Phaser.Scale.Events.RESIZE,this.resize,this);
      this.load.off(Phaser.Loader.Events.COMPLETE,this.roundAssetsLoaded,this);
      this.world=null; this.view=null; this.controls=null;
    });
  }
  private buildRound(): void {
    const run=this.services.saves.activeRun;
    if (!run || !this.view) return;
    const stats=this.services.saves.stats;
    this.wins=run.wins; this.survivalMs=run.elapsedMs ?? 0;
    this.roundMs=roundElapsed(run); this.boostNoticeMs=0;
    this.profile=opponentAt(run.wins,run.id,run.roundStartedMs);
    const p=fighter({ skin:'player',x:run.playerX,maxHP:stats.maxHP,hp:run.hp,stamina:stats.stamina,
      damage:stats.damage,speed:COMBAT.playerSpeed,canDodge:true });
    p.stamina=run.stamina;
    const e=enemyFighter(this.profile); e.hp=run.enemyHP; e.stamina=run.enemyStamina; e.x=run.enemyX;
    e.damage=roundEnemyDamage(this.profile.damage,this.roundMs);
    p.facing=e.x>=p.x?1:-1; e.facing=p.facing===1?-1:1;
    this.world=new CombatWorld(p,e); this.brain=new BotBrain(this.profile,Math.random,this.survivalMs-(run.roundStartedMs ?? 0));
    this.playerView?.destroy(); this.enemyView?.destroy();
    const skin = this.services.saves.playerSkin;
    prepareCombatTextures(this.textures,[skin,this.profile.skin],this.view.loadout);
    this.playerView=new CombatFighterView(this,p,this.view.loadout,skin);
    this.enemyView=new CombatFighterView(this,e,this.view.loadout);
    this.view.focusArena();
  }
  private get loadFailed(): boolean { return document.querySelector<HTMLElement>('#ui')?.dataset.screen==='load-error'; }
  private roundAssetsLoaded(): void { this.nextRoundReady=true; }
  private prepareNextRound(): void {
    const run=this.services.saves.activeRun;
    if (!run) return;
    const next=opponentAt(run.wins,run.id,run.roundStartedMs);
    this.nextRoundReady=!queueCombatAtlases(this,[this.services.saves.playerSkin,next.skin],this.view?.loadout);
    if (!this.nextRoundReady) {
      this.load.once(Phaser.Loader.Events.COMPLETE,this.roundAssetsLoaded,this);
      this.load.start();
    }
  }
  update(_time:number,delta:number): void {
    const w=this.world,v=this.view;
    if (!w || !v || this.loadFailed) return;
    const dt=Math.min(50,delta);
    const stopped=v.hasDialog || document.hidden;
    let animationDt = stopped ? 0 : dt;
    if (!stopped) {
      if (this.phase==='countdown') {
        this.timer-=dt; v.announce(this.timer>1100 ? 'ГОТОВ?' : this.timer>450 ? 'ДЕРЖИ ДИСТАНЦИЮ' : 'БОЙ');
        if(this.timer<=0) {
          this.phase='fighting'; v.announce('');
          if(this.wins===0 && this.survivalMs===0) {
            const { saves, analytics }=this.services;
            analytics.fightStarted({ mode:'endless' },this.runId,saves.lobbyState.style,saves.styleChosen);
          }
        }
      } else if (this.phase==='fighting') {
        const combatDt=Math.min(dt,roundRemaining(this.roundMs));
        const wasBoosted=enemyBoosted(this.roundMs);
        if(this.boostNoticeMs>0) {
          this.boostNoticeMs=Math.max(0,this.boostNoticeMs-combatDt);
          if(this.boostNoticeMs===0) v.announce('');
        }
        w.player.direction=this.controls?.direction ?? 0; w.player.blocking=this.controls?.block ?? false;
        w.player.autoGuard=this.controls?.autoBlock ?? false;
        this.brain?.update(w,combatDt); w.update(combatDt);
        this.survivalMs+=combatDt; this.roundMs+=combatDt;
        this.services.analytics.recordTraining('endless',combatDt);
        for (const event of w.events) combatEffect(this, this.services, event, this.playerView!, this.enemyView!);
        this.savedElapsed+=combatDt;
        const outcome=roundOutcome(this.roundMs,w.player,w.enemy);
        const boostedNow=!outcome && !wasBoosted && enemyBoosted(this.roundMs);
        if(boostedNow) {
          w.enemy.damage=roundEnemyDamage(this.profile.damage,this.roundMs);
          this.boostNoticeMs=COMBAT.boostNoticeMs;
          v.announce('ПРОТИВНИК СТАЛ СИЛЬНЕЕ');
        }
        if(this.savedElapsed>=800 || w.events.length>0 || outcome || boostedNow) this.checkpoint();
        if(outcome) {
          const timedOut=!w.over;
          this.controls?.clear();
          for(const f of [w.player,w.enemy]) {
            f.direction=0; f.blocking=false; w.clearInputBuffer(f);
            if(timedOut) { f.action='idle'; f.elapsed=0; f.combo=0; }
          }
          if(outcome==='player') {
            const next=this.services.saves.advanceEndless(this.runId);
            if(next) this.wins=next.wins;
            this.phase='intermission'; this.timer=COMBAT.intermissionMs;
            this.prepareNextRound();
            v.announce(timedOut ? 'ВРЕМЯ · ПОБЕДА ПО HP' : 'ПОБЕДА · СЛЕДУЮЩИЙ СОПЕРНИК');
          } else {
            this.endReason=outcome==='draw' ? 'draw' : timedOut ? 'timeout' : 'knockout';
            this.result=this.services.saves.finishEndless(this.runId);
            this.services.analytics.flushTraining('endless');
            if(this.result) this.services.analytics.endlessFinished(this.result.wins,this.endReason);
            this.phase='defeat'; this.timer=1400;
            v.announce(outcome==='draw' ? 'ВРЕМЯ · НИЧЬЯ' : timedOut ? 'ВРЕМЯ · ПОРАЖЕНИЕ ПО HP' : 'НОКАУТ');
          }
          this.knockout.start(w, this.services, outcome === 'player');
        }
      } else if(this.phase==='intermission' || this.phase==='defeat') {
        const frame = this.knockout.frameMs(dt);
        this.timer -= frame;
        animationDt = this.knockout.advance(frame);
        w.settleRound(animationDt);
        if(this.timer<=0) {
          if(this.phase==='intermission') {
            if(this.nextRoundReady) { this.buildRound(); this.phase='countdown'; this.timer=1000; }
            else v.announce('ПОДГОТОВКА СЛЕДУЮЩЕГО СОПЕРНИКА');
          }
          else {
            this.phase='result';
            if(this.result) v.showResult(this.result,() => this.services.ads.afterResult(() => this.returnToLobby()),this.endReason);
            else this.returnToLobby();
          }
        }
      }
    }
    this.playerView?.update(animationDt); this.enemyView?.update(animationDt);
    if(this.world) v.update(this.world,this.profile,this.wins,this.phase,this.brain?.state ?? 'approach',this.roundMs);
    if(this.phase==='result' && !v.hasDialog) this.returnToLobby();
  }
  private checkpoint(): void {
    if(!this.world || (this.phase!=='fighting' && this.phase!=='countdown')) return;
    const p=this.world.player,e=this.world.enemy;
    this.services.saves.checkpointEndless(this.runId,{hp:p.hp,stamina:p.stamina,enemyHP:e.hp,enemyStamina:e.stamina,playerX:p.x,enemyX:e.x,elapsedMs:this.survivalMs});
    this.savedElapsed=0;
  }
  private pause(): void {
    if(!this.view || this.loadFailed || this.view.hasDialog || this.phase==='defeat' || this.phase==='result') return;
    this.controls?.clear(); this.checkpoint();
    this.services.analytics.flushTraining('endless');
    this.view.showPause(() => this.returnToLobby());
  }
  private returnToLobby(): void { this.checkpoint(); this.scene.start(SCENES.lobby); }
  private resize(size:Phaser.Structs.Size): void {
    this.cameras.main.setViewport(0,0,size.width,size.height).setZoom(Math.min(size.width/WORLD.width,size.height/WORLD.height)).centerOn(WORLD.width/2,WORLD.height/2);
  }
}
