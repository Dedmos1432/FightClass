import type { CombatFighterView } from '../characters/CombatFighterView';
import type Phaser from 'phaser';
import { COMBAT } from '../config/combat';
import type { GameServices } from '../core/GameServices';
import { worldLettering } from '../ui/worldLettering';
import type { CombatEvent, Fighter } from './CombatWorld';

const damageText = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const comboLabels = new WeakMap<Fighter, Phaser.GameObjects.Text>();

/** Small, bounded impact bursts; timing, hitboxes and damage stay in CombatWorld. */
export function combatEffect(scene:Phaser.Scene,services:GameServices,event:CombatEvent,
  player: CombatFighterView, enemy: CombatFighterView):void {
  const {target,source,damage,type,combo,bonus}=event;
  services.audio.play(type);
  const attacker = source.skin === 'player' ? player : enemy;
  const defender = source.skin === 'player' ? enemy : player;
  if (type === 'block') {
    defender.pushBack();
    attacker.pushBack();
  }
  const x = target.x, y = COMBAT.floorY - attacker.impactHeight(event.slot);
  const text=worldLettering(scene,x + source.facing * 30,COMBAT.floorY-364,damage>0?`−${damageText.format(damage)}`:type==='block'?'БЛОК':'УКЛОНЕНИЕ',{
    fontSize:damage>0?'36px':'26px',fontStyle:'italic bold',color:damage>0?'#f8d6be':'#d5e7b9',strokeThickness:5,
  }).setOrigin(.5).setDepth(10);
  scene.tweens.add({targets:text,y:text.y-55,alpha:0,duration:580,onComplete:()=>text.destroy()});
  if (bonus > 0) {
    const previous = comboLabels.get(source);
    if (previous) { scene.tweens.killTweensOf(previous); previous.destroy(); }
    const labelX = Math.max(150, Math.min(1770, source.x - source.facing * 145));
    const label=worldLettering(scene,labelX,COMBAT.floorY-381,`${combo} удара · +${bonus}%`,{
      fontSize:'32px',fontStyle:'italic bold',color:source.skin === 'player' ? '#fff1dd' : '#ffc6ac',
      strokeThickness:5,
    }).setOrigin(.5).setAngle(-4).setDepth(11);
    comboLabels.set(source,label);
    scene.tweens.add({targets:label,y:label.y-14,alpha:0,delay:420,duration:430,onComplete:()=>{
      comboLabels.delete(source); label.destroy();
    }});
  }
  if (!services.settings.current.animatedBackground || type === 'dodge') return;
  // A short, tapered ink burst. Use the actual glove/foot elevation, including low kicks.
  const dir = source.facing;
  const contact = (type === 'block' ? defender.sprite.x : x) - dir * 38;
  impactBurst(scene, contact, y, dir, type === 'block', type === 'guard-break' || target.hp <= 0 ? 1.35 : 1 + event.slot * .1);
}

export function impactBurst(scene: Phaser.Scene, contact: number, y: number, dir: number, blocked: boolean, weight: number): void {
  const burst = scene.add.graphics().setPosition(contact, y).setDepth(9);

  const ink = blocked ? 0x87d2e5 : 0xf47745;
  const rays = blocked ? 6 : 10;
  for (let i = 0; i < rays; i++) {
    const angle = i * Math.PI * 2 / rays + .24 + Math.random() * .18;
    const dx = Math.cos(angle) * dir, dy = Math.sin(angle);
    const length = (i % 3 === 0 ? 67 : 30) + Math.random() * 21;
    const width = i % 2 ? 3 : 6;
    burst.fillStyle(i % 2 ? ink : 0xffedc4, .94);
    burst.fillTriangle(dx * 5 - dy * width, dy * 5 + dx * width,
      dx * length, dy * length, dx * 10 + dy * width, dy * 10 - dx * width);
  }
  if (blocked) {
    const start = dir === 1 ? -.97 : Math.PI - .97;
    burst.lineStyle(5, 0xc4f1ff, .92).beginPath().arc(-dir * 31, 0, 43, start, start + 1.94).strokePath();
  } else {
    burst.fillStyle(0xfff8dc).fillTriangle(-dir * 78, 6, dir * 19, -9, dir * 13, 4);
    scene.cameras.main.shake(weight > 1.2 ? 100 : 55, .0015, false);
  }
  burst.setScale(.42 * weight);
  scene.tweens.add({
    targets: burst, scale: weight, alpha: 0, duration: 175, ease: 'Quad.easeOut',
    onComplete: () => burst.destroy(),
  });
}
