/** Standard mapping (GameSir in XInput/Android standard mode). Never poll XR sources here. */
export function screenPad(){
  try{
    const available=Array.from(navigator.getGamepads?.()??[]).filter(p=>p?.connected&&p.buttons.length>=10&&p.axes.length>=2);
    return available.find(p=>p?.mapping==="standard")??available[0];
  }catch{return undefined;}
}

export function menuInput(p:Gamepad){
  const down=(i:number)=>!!p.buttons[i]?.pressed;
  if(down(1))return 'back';
  if(down(9))return 'start';
  if(down(0))return 'accept';
  if(down(12)||p.axes[1]<-.58)return 'up';
  if(down(13)||p.axes[1]>.58)return 'down';
  if(down(14)||p.axes[0]<-.58)return 'left';
  if(down(15)||p.axes[0]>.58)return 'right';
  return '';
}

function adjust(item:HTMLElement,step:number){
  if(item instanceof HTMLSelectElement){
    item.selectedIndex=Math.max(0,Math.min(item.options.length-1,item.selectedIndex+step));
    item.dispatchEvent(new Event('change',{bubbles:true}));
  }else if(item instanceof HTMLInputElement && item.type==='range'){
    // Native setter also lets React observe the input change.
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
    set?.call(item,String(item.valueAsNumber+step*Number(item.step||1)));
    item.dispatchEvent(new Event('input',{bubbles:true}));
  }else return false;
  return true;
}

export function listenToMenus(){
  let frame=0,last:string|undefined,active:HTMLElement|null=null;
  const clear=()=>{active?.removeAttribute('data-pad');active=null;};
  const focus=(item:HTMLElement)=>{
    clear();active=item;item.dataset.pad='true';item.focus({preventScroll:true});
    item.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  function poll(){
    frame=requestAnimationFrame(poll);
    const pad=screenPad();
    if(!pad){clear();last='';return;}
    const action=menuInput(pad),previous=last;last=action;
    if(!action||action===previous||previous===undefined)return;
    const panel=document.querySelector<HTMLElement>('.audio-settings-panel')??document.querySelector<HTMLElement>('.fz-overlay');
    if(!panel)return;
    const items=Array.from(panel.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled')).filter(el=>el.getClientRects().length);
    if(!items.length)return;
    const current=items.find(el=>el===document.activeElement)??items.find(el=>el.matches('.selected'))??items.find(el=>!el.matches('.selection-back'))??items[0];
    const go=panel.querySelector<HTMLElement>('.selection-actions button, .race-briefing .fz-button, .simple-panel .fz-button');
    if(action==='back'){
      panel.querySelector<HTMLElement>('.audio-settings-head button,.selection-head .selection-back,.simple-panel .fz-button')?.click();return;
    }
    if(action==='start'&&go){go.click();return;}
    if(action==='accept'||action==='start'){
      if(current.matches('.ship-card,.track-roster-card')&&go){
        current.click();focus(go);
      }else if(!(current instanceof HTMLSelectElement))current.click();
      return;
    }
    const step=action==='up'||action==='left'?-1:1;
    if((action==='left'||action==='right')&&adjust(current,step))return;
    const next=items[(items.indexOf(current)+step+items.length)%items.length];
    focus(next);
    if(next.matches('.ship-card,.track-roster-card'))next.click();
  }
  frame=requestAnimationFrame(poll);
  document.addEventListener('pointerdown',clear);
  return ()=>{cancelAnimationFrame(frame);clear();document.removeEventListener('pointerdown',clear);};
}
