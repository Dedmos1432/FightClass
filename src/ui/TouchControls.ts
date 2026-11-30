import type { ScreenView } from './ScreenView';
import { clearVirtualInput, inputSuspended, onVirtualInput, sendVirtualInput } from '../input/VirtualInput';

/** Separate thumb zones preserve simultaneous movement and combat actions. */
export class TouchControls {
  private readonly pointers=new Map<number,{code:string;button:HTMLButtonElement}>();
  constructor(view:ScreenView,combat:boolean) {
    const button=(code:string,label:string,caption:string)=>`<button type="button" data-touch="${code}" aria-label="${caption}" aria-pressed="false"><b>${label}</b><span>${caption}</span></button>`;
    const arrow=(code:string,right:boolean)=>`<button type="button" class="touch-arrow" data-touch="${code}" aria-label="${right?'Вправо':'Влево'}" aria-pressed="false"><svg viewBox="0 0 72 72" aria-hidden="true"><path d="${right?'M15 8 58 36 15 64Z':'M57 8 14 36 57 64Z'}"/></svg></button>`;
    view.root.querySelector('.screen')!.insertAdjacentHTML('beforeend',`<nav class="touch-controls" aria-label="Сенсорное управление">
      <div class="touch-movement">${arrow('KeyA',false)}${arrow('KeyD',true)}</div>
      <div class="touch-actions ${combat?'touch-combat-actions':'touch-room-actions'}">${combat ? button('KeyQ','Q','Удар 1')+button('KeyW','W','Удар 2')+button('KeyE','E','Удар 3')+button('ShiftLeft','↔','Уклонение') : button('Escape','↩','Назад')+button('KeyE','E','Действие')}</div>
    </nav>`);
    for(const node of view.root.querySelectorAll<HTMLButtonElement>('[data-touch]')) {
      const code=node.dataset.touch!;
      node.addEventListener('contextmenu',event=>event.preventDefault(),{signal:view.events.signal});
      if(!combat && (code==='KeyE' || code==='Escape')) {
        // Open a dialog or change rooms after the tap, so its release cannot hit the next screen.
        node.removeAttribute('aria-pressed');
        node.addEventListener('click', () => {
          if(view.hasDialog || inputSuspended())return;
          view.services.audio.unlock();sendVirtualInput(code,true);
        },{signal:view.events.signal});
        continue;
      }
      node.addEventListener('pointerdown',event=>{
        if(view.hasDialog || inputSuspended() || event.button>0)return;
        event.preventDefault();node.setPointerCapture(event.pointerId);
        const already=[...this.pointers.values()].some(p=>p.code===code);
        this.pointers.set(event.pointerId,{code,button:node});node.setAttribute('aria-pressed','true');
        view.services.audio.unlock();if(!already)sendVirtualInput(code,true);
      },{signal:view.events.signal});
      const release=(event:PointerEvent)=>{
        const entry=this.pointers.get(event.pointerId);if(!entry)return;
        this.pointers.delete(event.pointerId);
        if(![...this.pointers.values()].some(p=>p.code===entry.code)){
          entry.button.setAttribute('aria-pressed','false');sendVirtualInput(entry.code,false);
        }
      };
      for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)node.addEventListener(event,release,{signal:view.events.signal});
    }
    onVirtualInput(command=>{if('clear' in command){this.pointers.clear();view.root.querySelectorAll('[data-touch][aria-pressed]').forEach(node=>node.setAttribute('aria-pressed','false'));}},view.events.signal);
    window.addEventListener('blur',clearVirtualInput,{signal:view.events.signal});
    window.addEventListener('orientationchange',clearVirtualInput,{signal:view.events.signal});
  }
}
