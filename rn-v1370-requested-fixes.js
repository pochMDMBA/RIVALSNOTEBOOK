/* RIVALSNOTEBOOK v13.70: text box controls, reliable bold, neutral hero defaults and compact Group Rule previews. */
(() => {
  'use strict';
  if (window.__rnV1370RequestedFixesLoaded) return;
  window.__rnV1370RequestedFixesLoaded = true;
  document.title = String(document.title || '').replace(/v13\.69/i, 'v13.70');

  const $ = id => document.getElementById(id);
  const boardItems = () => {
    try { return typeof window.__rnGetBoardItems === 'function' ? window.__rnGetBoardItems() || [] : []; }
    catch (_) { return []; }
  };
  const persist = () => {
    try { window.persist?.(); } catch (error) { console.warn('v13.70 save failed', error); }
  };
  const textTypes = ['text','number'];
  let rememberedRange = null;

  function rememberRange() {
    const editor = window.__rnActiveTextEditor;
    const item = window.__rnActiveTextItem;
    if (!editor?.isConnected || !item || !textTypes.includes(item.type)) return;
    const text = String(editor.value ?? item.text ?? '');
    rememberedRange = {
      editor, item, text,
      start:Math.max(0,Math.min(text.length,Number(editor.selectionStart)||0)),
      end:Math.max(0,Math.min(text.length,Number(editor.selectionEnd)||0))
    };
  }
  function activeTextContext() {
    const editor = window.__rnActiveTextEditor;
    const item = window.__rnActiveTextItem;
    if (!editor?.isConnected || !item || !textTypes.includes(item.type)) return null;
    const text = String(editor.value ?? item.text ?? '');
    const cached = rememberedRange?.editor === editor && rememberedRange?.item === item &&
      rememberedRange.text === text && document.activeElement !== editor ? rememberedRange : null;
    const start = Math.max(0,Math.min(text.length,Number(cached ? cached.start : editor.selectionStart)||0));
    const end = Math.max(start,Math.min(text.length,Number(cached ? cached.end : editor.selectionEnd)||0));
    return {editor,item,text,start,end,partial:start < end && !(start === 0 && end === text.length)};
  }
  function selectedTextItems() {
    const ids = new Set([...document.querySelectorAll('.board-item.selected[data-board-item]')]
      .filter(node => node.matches('.board-text,.board-number'))
      .map(node => String(node.dataset.boardItem)));
    const active = window.__rnActiveTextItem;
    if (active && textTypes.includes(active.type)) ids.add(String(active.id));
    return boardItems().filter(item => textTypes.includes(item?.type) && ids.has(String(item.id)));
  }
  function uniqueTargets() {
    const context = activeTextContext();
    return context ? [context.item] : selectedTextItems();
  }
  function charStyles(item) {
    const length = String(item.text ?? '').length;
    const raw = Array.isArray(item.textCharStyles) ? item.textCharStyles : [];
    item.textCharStyles = Array.from({length}, (_,index) => {
      const old = raw[index];
      if (!old || typeof old !== 'object') return null;
      const next = {};
      if (/^#[0-9a-f]{6}$/i.test(String(old.color || ''))) next.color = String(old.color);
      if (typeof old.bold === 'boolean') next.bold = old.bold;
      const size = Number(old.fontSize);
      if (Number.isFinite(size) && size >= 6 && size <= 48) next.fontSize = size;
      return Object.keys(next).length ? next : null;
    });
    return item.textCharStyles;
  }
  function clearCharProperty(item, key) {
    const next = charStyles(item).map(style => {
      if (!style || !Object.prototype.hasOwnProperty.call(style,key)) return style;
      const copy = {...style}; delete copy[key];
      return Object.keys(copy).length ? copy : null;
    });
    item.textCharStyles = next.some(Boolean) ? next : [];
  }
  function setCharProperty(item, start, end, key, value) {
    const next = charStyles(item).slice();
    for (let i=Math.max(0,start); i<Math.min(String(item.text??'').length,end); i++) {
      next[i] = {...(next[i]||{}),[key]:value};
    }
    item.textCharStyles = next.some(Boolean) ? next : [];
  }
  function applyTextProperty(key, value, storageKey) {
    const context = activeTextContext();
    const targets = context ? [context.item] : uniqueTargets();
    if (!context?.partial) {
      try { window.__rnSetTextStyleDefault?.(key === 'color' ? 'textColor' : key,value); } catch (_) {}
      if (storageKey) {
        try { localStorage.setItem(storageKey,key === 'bold' ? (value ? '1':'0') : String(value)); } catch (_) {}
      }
    }
    targets.forEach(item => {
      if (context?.partial && item === context.item) setCharProperty(item,context.start,context.end,key,value);
      else {
        item[key === 'color' ? 'textColor' : key] = value;
        clearCharProperty(item,key);
      }
    });
    if (context?.editor?.isConnected && !context.partial) {
      if (key === 'bold') context.editor.style.fontWeight = value ? '800' : '400';
      if (key === 'color') context.editor.style.color = String(value);
      if (key === 'fontSize') context.editor.style.fontSize = String(value) + 'px';
    }
    if (!context && targets.length) window.__rnRenderBoard?.();
    if (!context) window.__rnSyncToolSettingsVisibility?.();
    persist();
    syncTextControls();
  }
  function rgba(hex,alpha=1) {
    const match = /^#([0-9a-f]{6})$/i.exec(String(hex||''));
    if (!match) return 'rgba(37,56,69,'+alpha+')';
    const n=parseInt(match[1],16);
    return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+Math.max(0,Math.min(1,Number(alpha)))+')';
  }
  function updateInlineBox(item) {
    const editor=window.__rnActiveTextEditor;
    if (!editor?.isConnected || window.__rnActiveTextItem !== item) return;
    const defaults=window.__rnGetTextStyleDefaults?.()||{};
    editor.classList.toggle('rn-text-no-fill',!!item.noFill);
    editor.classList.toggle('rn-text-no-border',!!item.noBorder);
    editor.style.backgroundColor=item.noFill?'transparent':rgba(item.fillColor||defaults.fillColor,item.fillOpacity??.94);
    editor.style.border=item.noBorder?'none':
      Math.max(.5,Math.min(8,Number(item.borderWidth)||1))+'px solid '+rgba(item.borderColor||defaults.borderColor,item.borderOpacity??1);
  }
  function applyBoxColor(property,value,storageKey) {
    if (!/^#[0-9a-f]{6}$/i.test(String(value||''))) return;
    try { window.__rnSetTextStyleDefault?.(property,value); } catch (_) {}
    try { localStorage.setItem(storageKey,value); } catch (_) {}
    const targets=uniqueTargets();
    targets.forEach(item=>{item[property]=value;updateInlineBox(item);});
    if (!window.__rnActiveTextEditor?.isConnected && targets.length) window.__rnRenderBoard?.();
    persist();
  }
  function syncNoBoxButtons() {
    const a=$('rnTextNoFillBtn'),b=$('rnTextNoBorderBtn');
    const noFill=$('rnTextNoFill'),noBorder=$('rnTextNoBorder');
    if(a&&noFill){a.classList.toggle('active',!!noFill.checked);a.setAttribute('aria-pressed',String(!!noFill.checked));}
    if(b&&noBorder){b.classList.toggle('active',!!noBorder.checked);b.setAttribute('aria-pressed',String(!!noBorder.checked));}
  }
  function applyBoxToggle(property,checkbox,storageKey) {
    const value=!!checkbox.checked;
    try { window.__rnSetTextStyleDefault?.(property,value); } catch (_) {}
    try { localStorage.setItem(storageKey,value?'1':'0'); } catch (_) {}
    const targets=uniqueTargets();
    targets.forEach(item=>{item[property]=value;updateInlineBox(item);});
    if(!window.__rnActiveTextEditor?.isConnected && targets.length) window.__rnRenderBoard?.();
    syncNoBoxButtons();
    persist();
  }
  function syncTextControls() {
    const context=activeTextContext();
    const item=context?.item||selectedTextItems()[0];
    const bold=$('rnTextBoldBtn');
    if(bold){
      let current=!!item?.bold;
      if(context?.partial){
        const styles=charStyles(item);
        const values=[];
        for(let i=context.start;i<context.end;i++){
          const override=styles[i]?.bold;
          values.push(typeof override==='boolean'?override:!!item.bold);
        }
        current=values.length>0&&values.every(Boolean);
      }
      bold.classList.toggle('active',current);
      bold.setAttribute('aria-pressed',String(current));
    }
    if(item){
      const color=$('rnTextFontColor');
      const selectedColor=context?.partial?charStyles(item)[context.start]?.color:item.textColor;
      if(color && /^#[0-9a-f]{6}$/i.test(String(selectedColor||''))) color.value=selectedColor;
      const size=$('rnTextFontSize');
      if(size&&!context?.partial&&Number(item.fontSize)>=6)size.value=String(item.fontSize);
      const noFill=$('rnTextNoFill'),noBorder=$('rnTextNoBorder');
      if(noFill)noFill.checked=!!item.noFill;
      if(noBorder)noBorder.checked=!!item.noBorder;
    }
    syncNoBoxButtons();
  }

  /* Save the text selection before the color / bold controls receive focus. */
  document.addEventListener('pointerdown',event=>{
    const target=event.target;
    if(target?.closest?.('#rnTextStyleControls,#rnTextFontSizeControl,#rnTextAlignmentControls')) rememberRange();
  },true);
  document.addEventListener('keyup',event=>{
    if(event.target?.classList?.contains('inline-board-text-editor')) rememberRange();
  },true);
  document.addEventListener('mouseup',event=>{
    if(event.target?.classList?.contains('inline-board-text-editor')) rememberRange();
  },true);
  document.addEventListener('select',event=>{
    if(event.target?.classList?.contains('inline-board-text-editor')) rememberRange();
  },true);

  /* Restore two independent icon buttons. The previous patch hid both and
     replaced them with one combined control, which removed the original actions. */
  function restoreNoBoxButtons() {
    const panel=$('rnTextStyleControls');
    const fill=$('rnTextNoFillBtn'),border=$('rnTextNoBorderBtn');
    if(!panel||!fill||!border)return;
    $('rnTextNoBoxBtn')?.remove();
    $('rn-v1369-no-box-style')?.remove();
    $('rn-v1370-no-box-style')?.remove();
    [fill,border].forEach(button=>{
      button.style.removeProperty('display');
      button.style.removeProperty('grid-row');
      button.style.setProperty('display','grid','important');
      button.style.setProperty('visibility','visible','important');
    });
    fill.title='Toggle no fill';fill.setAttribute('aria-label','No fill');
    border.title='Toggle no border';border.setAttribute('aria-label','No border');
    if(!$('rn-v1370-restored-no-box-style')){
      const style=document.createElement('style');style.id='rn-v1370-restored-no-box-style';
      style.textContent=
        'body.playbook-mode #rnTextStyleControls .rn-text-style-control .rn-text-icon-btn{display:grid!important;visibility:visible!important;place-items:center!important}' +
        'body.playbook-mode #rnTextStyleControls .rn-text-style-control .rn-text-icon-btn svg{display:block!important;width:20px!important;height:20px!important}';
      document.head.appendChild(style);
    }
    syncNoBoxButtons();
  }

  /* Intercept controls in the document capture phase so older toolbar handlers
     cannot race or overwrite the selected character / whole-text-box update. */
  document.addEventListener('click',event=>{
    const target=event.target;
    const bold=target instanceof Element?target.closest('#rnTextBoldBtn'):null;
    if(bold){
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      const context=activeTextContext();
      const targets=context?[context.item]:selectedTextItems();
      let current;
      if(context?.partial){
        const styles=charStyles(context.item),values=[];
        for(let i=context.start;i<context.end;i++){
          const override=styles[i]?.bold;
          values.push(typeof override==='boolean'?override:!!context.item.bold);
        }
        current=values.length>0&&values.every(Boolean);
      }else{
        current=targets.length?targets.every(item=>!!item.bold):!!(window.__rnGetTextStyleDefaults?.()||{}).bold;
      }
      applyTextProperty('bold',!current,'rnPlaybookTextBold');
      return;
    }

    const fillButton=target instanceof Element?target.closest('#rnTextNoFillBtn'):null;
    const borderButton=target instanceof Element?target.closest('#rnTextNoBorderBtn'):null;
    if(fillButton||borderButton){
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      const isFill=!!fillButton;
      const input=$(isFill?'rnTextNoFill':'rnTextNoBorder');
      if(!input)return;
      input.checked=!input.checked;
      applyBoxToggle(isFill?'noFill':'noBorder',input,isFill?'rnPlaybookTextNoFill':'rnPlaybookTextNoBorder');
      return;
    }
  },true);

  document.addEventListener('input',event=>{
    const target=event.target;
    if(!(target instanceof HTMLInputElement))return;
    if(target.id==='rnTextFontColor'){
      event.stopPropagation();event.stopImmediatePropagation();
      applyTextProperty('color',target.value,'rnPlaybookTextColor');
    }else if(target.id==='rnTextFillColor'){
      event.stopPropagation();event.stopImmediatePropagation();
      applyBoxColor('fillColor',target.value,'rnPlaybookTextFillColor');
    }else if(target.id==='rnTextBorderColor'){
      event.stopPropagation();event.stopImmediatePropagation();
      applyBoxColor('borderColor',target.value,'rnPlaybookTextBorderColor');
    }else if(target.id==='rnTextFontSize'){
      event.stopPropagation();event.stopImmediatePropagation();
      const size=Math.max(6,Math.min(48,Math.round(Number(target.value)||12)));
      target.value=String(size);
      applyTextProperty('fontSize',size,'rnPlaybookTextFontSize');
    }
  },true);
  document.addEventListener('change',event=>{
    const target=event.target;
    if(!(target instanceof HTMLInputElement))return;
    if(target.id==='rnTextNoFill'||target.id==='rnTextNoBorder'){
      event.stopPropagation();event.stopImmediatePropagation();
      applyBoxToggle(target.id==='rnTextNoFill'?'noFill':'noBorder',target,
        target.id==='rnTextNoFill'?'rnPlaybookTextNoFill':'rnPlaybookTextNoBorder');
    }else if(target.id==='rnTextFontSize'){
      event.stopPropagation();event.stopImmediatePropagation();
      const size=Math.max(6,Math.min(48,Math.round(Number(target.value)||12)));
      target.value=String(size);
      applyTextProperty('fontSize',size,'rnPlaybookTextFontSize');
    }
  },true);
  [['rnTextFontSizeMinus',-1],['rnTextFontSizePlus',1]].forEach(([id,delta])=>{
    const button=$(id);if(!button||button.dataset.rnV1370SizeFix)return;
    button.dataset.rnV1370SizeFix='1';
    button.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      const input=$('rnTextFontSize');
      const size=Math.max(6,Math.min(48,(Number(input?.value)||12)+delta));
      if(input)input.value=String(size);
      applyTextProperty('fontSize',size,'rnPlaybookTextFontSize');
    },true);
  });

  /* Default hero portraits are uncolored. Color only appears for explicit E/G
     marking, and turning both placement modifiers off neutralizes the selection. */
  function applyHeroAppearance(item,element){
    if(!item||item.type!=='hero'||!element)return;
    const green=item.side==='ally'&&item.greenBorder===true;
    const red=item.side==='enemy';
    if(item.side==='ally'&&!green)item.side='neutral';
    if(red)item.greenBorder=false;
    element.classList.toggle('board-green',green);
    element.classList.toggle('board-enemy',red);
    element.classList.toggle('board-ally',green);
    if(!green&&!red){
      ['border','border-color','background','background-color','box-shadow','outline'].forEach(p=>element.style.removeProperty(p));
      element.classList.remove('board-green','board-enemy','board-ally');
      element.style.setProperty('border','0px solid transparent','important');
      element.style.setProperty('border-radius',element.classList.contains('hero-icon-circular')?'50%':'7px','important');
      element.style.setProperty('background','transparent','important');
      element.style.setProperty('box-shadow','none','important');
      element.querySelector('.board-side-label')?.remove();
      return;
    }
    element.style.setProperty('border',green?'2px solid #52d18c':'2px solid #f05a66','important');
    element.style.setProperty('border-radius',element.classList.contains('hero-icon-circular')?'50%':'7px','important');
    element.style.setProperty('background',green?'#1e4838a8':'#4b2028a8','important');
    element.style.setProperty('box-shadow',green?'0 0 0 1px #17492f,0 3px 12px #0009':'0 0 0 1px #601f2b,0 0 10px #f05a664d','important');
  }
  const wrapGlobal=(name,marker,build)=>{
    const original=window[name];
    if(typeof original!=='function'||original[marker])return;
    const wrapped=build(original);wrapped[marker]=true;window[name]=wrapped;
  };
  wrapGlobal('renderBoardItem','__rnV1370HeroNeutralRender',original=>function(item){
    const element=original.apply(this,arguments);applyHeroAppearance(item,element);return element;
  });
  const enemyActive=()=>window.__rnEnemyModeActive?.()===true||$('rnEnemyPlacementToggle')?.getAttribute('aria-pressed')==='true';
  const greenActive=()=>window.__rnGreenAllyModeActive?.()===true||$('rnGreenAllyPlacementToggle')?.getAttribute('aria-pressed')==='true';
  wrapGlobal('newBoardItem','__rnV1370NeutralHeroPlacement',original=>function(type,extra={}){
    const before=new Set(boardItems().map(item=>String(item.id)));
    const result=original.apply(this,arguments);
    if(type==='hero'){
      const item=result&&result.type==='hero'?result:
        boardItems().find(candidate=>candidate.type==='hero'&&!before.has(String(candidate.id)))||null;
      if(item){
        if(enemyActive()){item.side='enemy';item.greenBorder=false;}
        else if(greenActive()){item.side='ally';item.greenBorder=true;}
        else{item.side='neutral';item.greenBorder=false;}
        window.__rnRenderBoard?.();persist();
      }
    }
    return result;
  });
  function syncHeroAppearance(){
    const nodes=document.querySelectorAll('#playBoardStage .board-item.board-hero[data-board-item],#playBoard .board-item.board-hero[data-board-item]');
    const byId=new Map(boardItems().map(item=>[String(item.id),item]));
    nodes.forEach(node=>applyHeroAppearance(byId.get(String(node.dataset.boardItem)),node));
  }
  function neutralizeSelectedHeroesIfNoModifier(){
    requestAnimationFrame(()=>{
      if(enemyActive()||greenActive())return;
      const selected=new Set([...document.querySelectorAll('.board-item.selected[data-board-item]')].map(node=>String(node.dataset.boardItem)));
      const targets=boardItems().filter(item=>item.type==='hero'&&selected.has(String(item.id)));
      let changed=false;
      targets.forEach(item=>{
        if(item.side!=='neutral'||item.greenBorder===true){item.side='neutral';item.greenBorder=false;changed=true;}
      });
      if(changed){window.__rnRenderBoard?.();persist();}
      syncHeroAppearance();
    });
  }
  ['rnEnemyPlacementToggle','rnGreenAllyPlacementToggle'].forEach(id=>{
    const button=$(id);
    if(button&&!button.dataset.rnV1370NeutralAfterToggle){
      button.dataset.rnV1370NeutralAfterToggle='1';
      button.addEventListener('click',neutralizeSelectedHeroesIfNoModifier);
    }
  });

  /* Put the representative matchup heading inside each <summary>. Closed details
     therefore show a compact preview; opening a card reveals the full member list. */
  function syncGroupRulePreview(){
    document.querySelectorAll('#groupRulesManagerList details.group-rule-expandable,#groupSynergyRulesManagerList details.group-rule-expandable').forEach(card=>{
      const summary=card.querySelector(':scope > summary');
      const heading=card.querySelector('.rn-rule-matchup-heading');
      if(summary&&heading&&!summary.contains(heading))summary.prepend(heading);
      if(heading)heading.querySelectorAll('.rn-rule-side-representative').forEach(label=>label.remove());
      /* The v13.69 observer tries to expand every card. Run after it and restore preview. */
      card.open=false;
    });
  }
  function installGroupRulePreview(){
    const counter=$('groupRulesManagerList'),synergy=$('groupSynergyRulesManagerList');
    if(!counter||!synergy||counter.dataset.rnV1370PreviewInstalled)return;
    counter.dataset.rnV1370PreviewInstalled='1';
    const style=document.createElement('style');style.id='rn-v1370-group-preview-style';
    style.textContent=
      '.group-rule-expandable > summary{display:block!important;list-style:none!important;cursor:pointer!important;padding:0!important}' +
      '.group-rule-expandable > summary::-webkit-details-marker{display:none!important}' +
      '.group-rule-expandable > summary .rn-rule-matchup-heading{width:100%!important}' +
      '.rn-rule-side-portrait,.rn-rule-side-placeholder{width:34px!important;height:40px!important;min-width:34px!important;min-height:40px!important;border-radius:5px!important}' +
      '.rn-rule-side-representative{display:none!important}' +
      '.rn-rule-side{gap:3px!important}' +
      '.rn-rule-matchup-sides{gap:3px!important}' +
      '.group-rule-expandable:not([open]) > .group-rule-detail{display:none!important}';
    document.head.appendChild(style);
    const observer=new MutationObserver(()=>requestAnimationFrame(syncGroupRulePreview));
    observer.observe(counter,{childList:true,subtree:true});
    observer.observe(synergy,{childList:true,subtree:true});
    syncGroupRulePreview();
  }

  function install(){
    restoreNoBoxButtons();
    syncTextControls();
    installGroupRulePreview();
    syncHeroAppearance();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();

  let retry=0;
  function retryInstall(){
    restoreNoBoxButtons();
    installGroupRulePreview();
    syncHeroAppearance();
    syncTextControls();
    if((!$('rnTextNoFillBtn')||!$('groupRulesManagerList')||!$('boardSelectionHint'))&&retry++<20)setTimeout(retryInstall,180);
  }
  setTimeout(retryInstall,220);
})();


/* Load Group Rule editor / preview polish after the base modal and card patches. */
(() => {
  if (window.__rnV1371GroupRulesLoader) return;
  window.__rnV1371GroupRulesLoader = true;
  setTimeout(() => {
    const script = document.createElement('script');
    script.src = './rn-v1371-group-rules-ui.js?v=1378';
    script.async = false;
    script.onerror = () => console.error('RIVALSNOTEBOOK v13.71 Group Rule UI patch could not be loaded.');
    document.head.appendChild(script);
  }, 260);
})();
