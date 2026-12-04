/* RIVALSNOTEBOOK v14.25: draggable, obstacle-aware vision cone indicator. */
(() => {
  'use strict';
  if (window.__rnVisionIndicatorLoaded) return;
  window.__rnVisionIndicatorLoaded = true;

  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const board = $('playBoard');
  const stage = $('playBoardStage');
  if (!board || !stage || typeof window.__rnGetBoardItems !== 'function' || typeof window.__rnCreateBoardItem !== 'function') return;

  const DEFAULT_FOV = 58;
  const DEFAULT_RANGE = 28;
  const RAY_COUNT = 84;
  let placementArmed = false;
  let placement = null;
  let drag = null;
  let preview = null;
  let framePending = false;

  const allItems = () => window.__rnGetBoardItems?.() || [];
  const visionItems = () => allItems().filter(item => item.type === 'vision');
  const stageSize = () => ({
    width: Math.max(1, stage.clientWidth || 1000),
    height: Math.max(1, stage.clientHeight || 600)
  });
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const svg = name => document.createElementNS(NS,name);
  const cross = (a,b) => a.x*b.y-a.y*b.x;
  const add = (a,b) => ({x:a.x+b.x,y:a.y+b.y});
  const sub = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
  const rotate = (point,cx,cy,angle) => {
    const radians=angle*Math.PI/180, c=Math.cos(radians), s=Math.sin(radians);
    const x=point.x-cx,y=point.y-cy;
    return {x:cx+x*c-y*s,y:cy+x*s+y*c};
  };
  const safeId = value => String(value||'vision').replace(/[^a-zA-Z0-9_-]/g,'_');

  // Convert the pointer through the stage's current pan/zoom transform.
  function worldPoint(event) {
    const rect=stage.getBoundingClientRect(), size=stageSize();
    const scaleX=size.width/Math.max(1,rect.width), scaleY=size.height/Math.max(1,rect.height);
    return {
      x:clamp((event.clientX-rect.left)*scaleX,0,size.width),
      y:clamp((event.clientY-rect.top)*scaleY,0,size.height)
    };
  }
  function originFor(item,size) {
    return {x:Number(item.x||0)*size.width/100,y:Number(item.y||0)*size.height/100};
  }
  function rangeFor(item,size) {
    return clamp(Number(item.visionRange)||DEFAULT_RANGE,3,160)*size.width/100;
  }
  function polygonSegments(points) {
    const out=[];
    if(!Array.isArray(points)||points.length<2)return out;
    for(let i=0;i<points.length;i++)out.push({a:points[i],b:points[(i+1)%points.length]});
    return out;
  }
  function polylineSegments(points) {
    const out=[];
    for(let i=1;i<(points||[]).length;i++)out.push({a:points[i-1],b:points[i]});
    return out;
  }
  function makeEllipse(cx,cy,rx,ry,count=36) {
    return Array.from({length:count},(_,i)=>{
      const a=i*Math.PI*2/count;
      return {x:cx+Math.cos(a)*rx,y:cy+Math.sin(a)*ry};
    });
  }
  function rectangleFor(item,size) {
    const x=Number(item.x||0)*size.width/100,y=Number(item.y||0)*size.height/100;
    const w=Math.max(1,Number(item.w)||15)*size.width/100,h=Math.max(1,Number(item.h)||5)*size.height/100;
    const cx=x+w/2,cy=y+h/2,angle=Number(item.rotate)||0;
    return [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}].map(p=>rotate(p,cx,cy,angle));
  }
  function shapeFor(item,size) {
    const x=Number(item.x||0)*size.width/100,y=Number(item.y||0)*size.height/100;
    const w=Math.max(1,Number(item.w)||11)*size.width/100,h=Math.max(1,Number(item.h)||13)*size.height/100;
    const cx=x+w/2,cy=y+h/2,kind=String(item.shapeKind||'rectangle'),angle=Number(item.rotate)||0;
    let points;
    if(kind==='circle') points=makeEllipse(cx,cy,w/2,h/2,36);
    else if(kind==='diamond') points=[{x:cx,y},{x:x+w,y:cy},{x:cx,y:y+h},{x,y:cy}];
    else if(kind==='triangle'||kind==='cone') points=[{x:cx,y},{x:x+w,y:y+h},{x,y:y+h}];
    else if(kind==='triangle-down') points=[{x,y},{x:x+w,y},{x:cx,y:y+h}];
    else if(kind==='line') points=[{x:x+w*.06,y:cy},{x:x+w*.94,y:cy}];
    else points=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
    return points.map(p=>rotate(p,cx,cy,angle));
  }
  function penSegments(item,size) {
    const x=Number(item.x||0)*size.width/100,y=Number(item.y||0)*size.height/100;
    const w=Math.max(1,Number(item.w)||2)*size.width/100,h=Math.max(1,Number(item.h)||2)*size.height/100;
    const cx=x+w/2,cy=y+h/2,angle=Number(item.rotate)||0;
    const points=(Array.isArray(item.path)?item.path:[]).map(p=>rotate({
      x:x+clamp(Number(p?.[0])||0,0,1000)/1000*w,
      y:y+clamp(Number(p?.[1])||0,0,1000)/1000*h
    },cx,cy,angle));
    const radius=Math.max(1,size.width*Math.max(.05,Number(item.penWidth)||.3)/200);
    const out=[];
    for(const seg of polylineSegments(points)){
      const dx=seg.b.x-seg.a.x,dy=seg.b.y-seg.a.y,len=Math.max(1,Math.hypot(dx,dy));
      const normal={x:-dy/len*radius,y:dx/len*radius};
      out.push(...polygonSegments([add(seg.a,normal),add(seg.b,normal),sub(seg.b,normal),sub(seg.a,normal)]));
    }
    return out;
  }
  function obstacleSegments(items,size) {
    const out=[];
    items.forEach(item=>{
      if(!item||item.type==='vision')return;
      if(item.type==='wall')out.push(...polygonSegments(rectangleFor(item,size)));
      else if(item.type==='shape'){
        const points=shapeFor(item,size);
        if(item.shapeKind==='line')out.push(...polylineSegments(points));
        else out.push(...polygonSegments(points));
      }else if(item.type==='pen')out.push(...penSegments(item,size));
    });
    return out;
  }
  function raySegmentDistance(origin,direction,segment) {
    const edge=sub(segment.b,segment.a),delta=sub(segment.a,origin),den=cross(direction,edge);
    if(Math.abs(den)<1e-8)return Infinity;
    const t=cross(delta,edge)/den,u=cross(delta,direction)/den;
    return t>=0 && u>=0 && u<=1 ? t : Infinity;
  }
  function traceCone(item,items,size) {
    const origin=originFor(item,size),range=rangeFor(item,size);
    const angle=(Number(item.visionAngle)||0)*Math.PI/180;
    const fov=clamp(Number(item.visionFov)||DEFAULT_FOV,18,120)*Math.PI/180;
    const blockers=obstacleSegments(items,size),points=[];
    for(let i=0;i<=RAY_COUNT;i++){
      const a=angle-fov/2+fov*i/RAY_COUNT;
      const direction={x:Math.cos(a),y:Math.sin(a)};
      let distance=range;
      for(const obstacle of blockers){
        const hit=raySegmentDistance(origin,direction,obstacle);
        if(hit>1 && hit<distance)distance=hit;
      }
      points.push({x:origin.x+direction.x*distance,y:origin.y+direction.y*distance});
    }
    return {origin,range,points,angle};
  }
  function pathFromCone(origin,points) {
    if(!points.length)return '';
    return `M ${origin.x.toFixed(2)} ${origin.y.toFixed(2)} ${points.map(p=>`L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')} Z`;
  }

  let effectsLayer=null,handlesLayer=null;
  function ensureLayers() {
    if(!effectsLayer||!effectsLayer.isConnected){
      effectsLayer=svg('svg');effectsLayer.classList.add('rn-vision-effects');
      effectsLayer.setAttribute('aria-hidden','true');stage.insertBefore(effectsLayer,stage.firstChild);
    }
    if(!handlesLayer||!handlesLayer.isConnected){
      handlesLayer=svg('svg');handlesLayer.classList.add('rn-vision-handles');
      handlesLayer.setAttribute('aria-label','Vision indicator handles');stage.appendChild(handlesLayer);
    }
    const size=stageSize(),viewBox=`0 0 ${size.width} ${size.height}`;
    [effectsLayer,handlesLayer].forEach(layer=>{
      layer.setAttribute('viewBox',viewBox);layer.setAttribute('preserveAspectRatio','none');
      layer.setAttribute('width',size.width);layer.setAttribute('height',size.height);
    });
  }
  function renderVision() {
    if(!stage.isConnected)return;
    ensureLayers();
    const size=stageSize(),items=allItems(),sources=visionItems();
    effectsLayer.innerHTML='';handlesLayer.innerHTML='';
    const defs=svg('defs');effectsLayer.appendChild(defs);
    sources.forEach((item,index)=>{
      const geometry=traceCone(item,items,size),gradientId=`rnVisionGradient_${safeId(item.id)}_${index}`;
      const gradient=svg('radialGradient');
      gradient.id=gradientId;gradient.setAttribute('gradientUnits','userSpaceOnUse');
      gradient.setAttribute('cx',geometry.origin.x);gradient.setAttribute('cy',geometry.origin.y);gradient.setAttribute('r',geometry.range);
      [['0%','.34'],['68%','.20'],['90%','.09'],['100%','0']].forEach(([offset,opacity])=>{
        const stop=svg('stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color','#54d7cf');stop.setAttribute('stop-opacity',opacity);gradient.appendChild(stop);
      });
      defs.appendChild(gradient);
      const path=svg('path');path.setAttribute('d',pathFromCone(geometry.origin,geometry.points));
      path.setAttribute('fill',`url(#${gradientId})`);
      path.setAttribute('stroke','#7ce9e1');path.setAttribute('stroke-opacity','.52');
      path.setAttribute('stroke-width','1.1');path.setAttribute('stroke-linejoin','round');effectsLayer.appendChild(path);

      const selected=!!window.__rnIsBoardItemSelected?.(item.id);
      const end={x:geometry.origin.x+Math.cos(geometry.angle)*geometry.range,y:geometry.origin.y+Math.sin(geometry.angle)*geometry.range};
      const guide=svg('line');
      guide.setAttribute('x1',geometry.origin.x);guide.setAttribute('y1',geometry.origin.y);
      guide.setAttribute('x2',end.x);guide.setAttribute('y2',end.y);
      guide.setAttribute('stroke','#b8fff7');guide.setAttribute('stroke-opacity','.52');
      guide.setAttribute('stroke-width','1');guide.setAttribute('stroke-dasharray','3 4');handlesLayer.appendChild(guide);

      const source=svg('circle');source.setAttribute('cx',geometry.origin.x);source.setAttribute('cy',geometry.origin.y);
      source.setAttribute('r',selected?7.5:6.5);source.setAttribute('fill','#102d38');source.setAttribute('fill-opacity','.95');
      source.setAttribute('stroke','#7cf1e5');source.setAttribute('stroke-width',selected?'2.2':'1.6');
      source.setAttribute('class','rn-vision-origin-handle');source.setAttribute('data-vision-origin',item.id);
      source.setAttribute('aria-label','Drag to move vision source');handlesLayer.appendChild(source);

      const diamond=svg('polygon'),d=selected?7:6;
      diamond.setAttribute('points',`${end.x},${end.y-d} ${end.x+d},${end.y} ${end.x},${end.y+d} ${end.x-d},${end.y}`);
      diamond.setAttribute('fill','#e8fffc');diamond.setAttribute('stroke','#167b83');
      diamond.setAttribute('stroke-width','1.6');diamond.setAttribute('class','rn-vision-range-handle');
      diamond.setAttribute('data-vision-handle',item.id);
      diamond.setAttribute('aria-label','Drag to change vision direction and range');handlesLayer.appendChild(diamond);

      const center=svg('circle');center.setAttribute('cx',geometry.origin.x);center.setAttribute('cy',geometry.origin.y);
      center.setAttribute('r','1.9');center.setAttribute('fill','#9dfff5');
      center.setAttribute('pointer-events','none');handlesLayer.appendChild(center);
    });
    if(preview){
      const item={id:'vision-placement-preview',type:'vision',x:preview.origin.x/size.width*100,y:preview.origin.y/size.height*100,visionAngle:preview.angle,visionRange:preview.range/size.width*100,visionFov:DEFAULT_FOV};
      const geometry=traceCone(item,items,size),ghost=svg('path');
      ghost.setAttribute('d',pathFromCone(geometry.origin,geometry.points));
      ghost.setAttribute('fill','#54d7cf');ghost.setAttribute('fill-opacity','.25');
      ghost.setAttribute('stroke','#8cfff5');ghost.setAttribute('stroke-opacity','.8');
      ghost.setAttribute('stroke-width','1.4');ghost.setAttribute('stroke-dasharray','4 4');effectsLayer.appendChild(ghost);
      const dot=svg('circle');dot.setAttribute('cx',geometry.origin.x);dot.setAttribute('cy',geometry.origin.y);
      dot.setAttribute('r','6');dot.setAttribute('fill','#102d38');dot.setAttribute('stroke','#8cfff5');dot.setAttribute('stroke-width','2');handlesLayer.appendChild(dot);
      const end={x:geometry.origin.x+Math.cos(geometry.angle)*geometry.range,y:geometry.origin.y+Math.sin(geometry.angle)*geometry.range},d=6;
      const diamond=svg('polygon');diamond.setAttribute('points',`${end.x},${end.y-d} ${end.x+d},${end.y} ${end.x},${end.y+d} ${end.x-d},${end.y}`);
      diamond.setAttribute('fill','#fff');diamond.setAttribute('stroke','#167b83');diamond.setAttribute('stroke-width','1.6');handlesLayer.appendChild(diamond);
    }
  }
  function scheduleRender() {
    if(framePending)return;
    framePending=true;requestAnimationFrame(()=>{framePending=false;renderVision();});
  }

  function setPlacementMode(active) {
    placementArmed=!!active;
    // Select is the underlying board tool, but it also refreshes toolbar states.
    // Apply VISION's active state after that refresh so it remains visibly armed.
    if(placementArmed)window.__rnSetBoardTool?.('select');
    const button=$('boardVisionIndicatorBtn');
    button?.classList.toggle('active',placementArmed);
    button?.setAttribute('aria-pressed',String(placementArmed));
    board.classList.toggle('rn-vision-placement-active',placementArmed);
    board.style.cursor=placementArmed?'crosshair':'';
    const hint=$('rnVisionPlacementHint');
    if(hint){
      hint.textContent=placementArmed
        ? 'VISION ACTIVE · Drag on the map to place the source and set its direction and range. Press Esc to cancel.'
        : 'Select VISION, then drag on the map to place a cone.';
      hint.classList.toggle('active',placementArmed);
    }
    if(!placementArmed){placement=null;preview=null;scheduleRender();}
  }
  function findVacantVisionOrigin() {
    const size=stageSize(),margin=18,gap=12;
    const markerW=Math.max(34,size.width*.055),markerH=Math.max(30,size.height*.065);
    const occupied=[...stage.querySelectorAll('.board-item[data-board-item]')].map(el=>{
      const left=Number(el.offsetLeft)||0,top=Number(el.offsetTop)||0;
      const width=Math.max(1,Number(el.offsetWidth)||markerW),height=Math.max(1,Number(el.offsetHeight)||markerH);
      return {left:left-gap,top:top-gap,right:left+width+gap,bottom:top+height+gap};
    });
    // Keep previously placed vision origins separated even though their saved board
    // records are intentionally invisible beneath the SVG cone overlay.
    visionItems().forEach(item=>{
      const x=Number(item.x||0)*size.width/100,y=Number(item.y||0)*size.height/100;
      occupied.push({left:x-markerW/2-gap,top:y-markerH/2-gap,right:x+markerW/2+gap,bottom:y+markerH/2+gap});
    });
    const minX=margin+markerW/2,maxX=size.width-margin-markerW/2;
    const minY=margin+markerH/2,maxY=size.height-margin-markerH/2;
    if(maxX<minX||maxY<minY)return null;
    const stepX=Math.max(24,Math.min(48,markerW*.7)),stepY=Math.max(24,Math.min(48,markerH*.7));
    const candidates=[];
    for(let y=minY;y<=maxY;y+=stepY)for(let x=minX;x<=maxX;x+=stepX)candidates.push({x,y});
    candidates.sort((a,b)=>Math.hypot(a.x-size.width/2,a.y-size.height/2)-Math.hypot(b.x-size.width/2,b.y-size.height/2));
    for(const point of candidates){
      const box={left:point.x-markerW/2,top:point.y-markerH/2,right:point.x+markerW/2,bottom:point.y+markerH/2};
      if(!occupied.some(area=>box.left<area.right&&box.right>area.left&&box.top<area.bottom&&box.bottom>area.top))return point;
    }
    return null;
  }
  function createAt(origin,end,clickOnly=false) {
    const size=stageSize(),dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy);
    const angle=length>5?Math.atan2(dy,dx)*180/Math.PI:-28;
    const range=clickOnly?DEFAULT_RANGE:clamp(length/size.width*100,4,160);
    const item=window.__rnCreateBoardItem('vision',{
      x:origin.x/size.width*100,y:origin.y/size.height*100,w:1,h:1,
      visionAngle:angle,visionRange:range,visionFov:DEFAULT_FOV
    });
    if(item?.id)window.__rnSetBoardSelection?.([item.id]);
    scheduleRender();
    return item;
  }
  function onPointerDown(event) {
    if(!document.body.classList.contains('playbook-mode')||event.button!==0)return;
    const target=event.target instanceof Element?event.target:null;if(!target)return;
    const rangeHandle=target.closest('[data-vision-handle]'),originHandle=target.closest('[data-vision-origin]');
    if(rangeHandle||originHandle){
      const node=rangeHandle||originHandle,id=node.getAttribute(rangeHandle?'data-vision-handle':'data-vision-origin');
      const item=allItems().find(x=>String(x.id)===String(id)&&x.type==='vision');if(!item)return;
      drag={pointerId:event.pointerId,id,mode:rangeHandle?'range':'origin'};
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      try{board.setPointerCapture(event.pointerId);}catch(_){}
      window.__rnSetBoardSelection?.([item.id]);return;
    }
    if(!placementArmed)return;
    if(target.closest('button,input,textarea,select,.board-surface-zoom,#rnPlaybookTrash'))return;
    placement={pointerId:event.pointerId,origin:worldPoint(event),end:worldPoint(event),moved:false};
    preview={origin:placement.origin,angle:-28,range:stageSize().width*DEFAULT_RANGE/100};
    event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
    try{board.setPointerCapture(event.pointerId);}catch(_){}
    scheduleRender();
  }
  function onPointerMove(event) {
    if(placement&&event.pointerId===placement.pointerId){
      const point=worldPoint(event),dx=point.x-placement.origin.x,dy=point.y-placement.origin.y,length=Math.hypot(dx,dy);
      placement.end=point;placement.moved=length>6;
      preview={origin:placement.origin,angle:placement.moved?Math.atan2(dy,dx)*180/Math.PI:-28,range:placement.moved?clamp(length,stageSize().width*.04,stageSize().width*1.6):stageSize().width*DEFAULT_RANGE/100};
      scheduleRender();return;
    }
    if(!drag||event.pointerId!==drag.pointerId)return;
    const item=allItems().find(x=>String(x.id)===String(drag.id)&&x.type==='vision');if(!item)return;
    const point=worldPoint(event),size=stageSize(),origin=originFor(item,size);
    if(drag.mode==='origin'){item.x=point.x/size.width*100;item.y=point.y/size.height*100;}
    else{
      const dx=point.x-origin.x,dy=point.y-origin.y;
      item.visionAngle=Math.atan2(dy,dx)*180/Math.PI;
      item.visionRange=clamp(Math.hypot(dx,dy)/size.width*100,3,160);
    }
    scheduleRender();
  }
  function overTrash(event) {
    const hit=document.elementFromPoint(event.clientX,event.clientY);
    return hit instanceof Element && !!hit.closest('#rnPlaybookTrash');
  }
  function onPointerUp(event) {
    if(placement&&event.pointerId===placement.pointerId){
      const finished=placement;placement=null;preview=null;createAt(finished.origin,finished.end,!finished.moved);return;
    }
    if(!drag||event.pointerId!==drag.pointerId)return;
    const finished=drag;drag=null;
    if(overTrash(event)){
      const items=allItems();
      items.splice(0,items.length,...items.filter(item=>String(item.id)!==String(finished.id)));
      window.__rnSetBoardSelection?.([]);window.__rnRenderBoard?.();
    }
    window.__rnPersistBoard?.();scheduleRender();
  }
  function onPointerCancel(event) {
    if(placement&&event.pointerId===placement.pointerId){placement=null;preview=null;setPlacementMode(false);}
    if(drag&&event.pointerId===drag.pointerId){drag=null;scheduleRender();}
  }

  function install() {
    // Mount VISION as the first icon tile in the Playbook's named tactical-shapes palette.
    const palette=document.querySelector('#playbookPage .rn-shape-palette') ||
      document.querySelector('#playbookPage .board-shape-tools');
    if(palette){
      // Recreate the control so no stale click handler or clipped text-only version remains.
      $('boardVisionIndicatorBtn')?.remove();
      const button=document.createElement('button');
      button.type='button';
      button.className='btn rn-shape-tool rn-vision-tool';
      button.id='boardVisionIndicatorBtn';
      button.title='VISION: click to add a cone to the board, or drag this tool onto the exact position you want.';
      button.setAttribute('aria-label','Vision Indicator');
      button.setAttribute('aria-pressed','false');
      button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" fill="currentColor"/><path d="M7.5 10.2 21 4v16L7.5 13.8Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="1.5"/><path d="M7.5 10.2 21 4M7.5 13.8 21 20" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>';
      button.draggable=true;
      button.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        const center=findVacantVisionOrigin();
        if(!center){
          if(typeof window.toast==='function')window.toast('No clear space is available. Move or remove an object first.');
          return;
        }
        window.__rnSetBoardTool?.('select');
        palette.querySelectorAll('.rn-shape-tool').forEach(tile=>tile.classList.toggle('active',tile===button));
        createAt(center,center,true);
      });
      button.addEventListener('dragstart',event=>{
        window.__rnSetBoardTool?.('select');
        palette.querySelectorAll('.rn-shape-tool').forEach(tile=>tile.classList.toggle('active',tile===button));
        const payload={kind:'vision',visionAngle:-28,visionRange:DEFAULT_RANGE,visionFov:DEFAULT_FOV,w:1,h:1};
        event.dataTransfer.setData('application/x-rn-board-tool',JSON.stringify(payload));
        event.dataTransfer.setData('text/plain',JSON.stringify(payload));
        event.dataTransfer.effectAllowed='copy';
        button.classList.add('dragging');
      });
      button.addEventListener('dragend',()=>button.classList.remove('dragging'));
      palette.insertBefore(button,palette.firstElementChild);
      let hint=$('rnVisionPlacementHint');
      if(!hint){
        hint=document.createElement('div');
        hint.id='rnVisionPlacementHint';
        hint.className='rn-vision-placement-hint';
        palette.insertAdjacentElement('afterend',hint);
      }
      hint.textContent='Click VISION to add a cone automatically, or drag it onto the board. Drag the diamond handle to adjust it.';
    }
    $('addBoardWallBtn')?.setAttribute('title','Wall obstruction. Vision cones stop at this wall.');
    $('penSolidBtn')?.setAttribute('title','Solid freehand stroke. Pen strokes also block vision.');
    $('penDashedBtn')?.setAttribute('title','Dashed freehand stroke. Pen strokes also block vision.');
    if(!document.getElementById('rn-vision-indicator-styles')){
      const style=document.createElement('style');style.id='rn-vision-indicator-styles';
      style.textContent=[
        '.board-vision-record{display:none!important;pointer-events:none!important}',
        'body.playbook-mode #playBoardStage>.rn-vision-effects{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;overflow:visible!important;z-index:1!important;pointer-events:none!important}',
        'body.playbook-mode #playBoardStage>.rn-vision-handles{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;overflow:visible!important;z-index:8!important;pointer-events:none!important}',
        'body.playbook-mode .rn-vision-origin-handle,body.playbook-mode .rn-vision-range-handle{pointer-events:all!important;cursor:grab!important;touch-action:none!important}',
        'body.playbook-mode .rn-vision-origin-handle:active,body.playbook-mode .rn-vision-range-handle:active{cursor:grabbing!important}',
        'body.playbook-mode #playBoard.rn-vision-placement-active{cursor:crosshair!important}',
        'body.playbook-mode #boardVisionIndicatorBtn{display:grid!important;place-items:center!important;width:100%!important;min-width:0!important;height:36px!important;min-height:36px!important;padding:1px!important;overflow:hidden!important}',
        'body.playbook-mode #boardVisionIndicatorBtn svg{display:block!important;width:21px!important;height:21px!important;max-width:100%!important;max-height:100%!important;flex:none!important;overflow:visible!important}',
        'body.playbook-mode #boardVisionIndicatorBtn.active{border:1px solid #63eadb!important;outline:2px solid #f6d66a!important;outline-offset:1px!important;background:linear-gradient(145deg,#176b75,#174b5d)!important;color:#fff!important;box-shadow:0 0 0 2px #07131b,0 0 12px #38d7cd88,inset 0 0 0 1px #ffffff2c!important;z-index:3!important}',
        'body.playbook-mode .rn-vision-placement-hint{grid-column:1/-1;margin:5px 0 2px;color:#9eacb8;font-size:9px;line-height:1.4}',
        'body.playbook-mode .rn-vision-placement-hint.active{color:#8ff1e6;font-weight:800}'
      ].join('');
      document.head.appendChild(style);
    }
    if(!board.dataset.rnVisionHandlers){
      board.dataset.rnVisionHandlers='1';
      board.addEventListener('pointerdown',onPointerDown,true);
      window.addEventListener('pointermove',onPointerMove,true);
      window.addEventListener('pointerup',onPointerUp,true);
      window.addEventListener('pointercancel',onPointerCancel,true);
      window.addEventListener('keydown',event=>{if(event.key==='Escape'&&placementArmed)setPlacementMode(false);},true);
      const observer=new MutationObserver(mutations=>{
        const relevant=mutations.some(m=>{
          if(m.type==='attributes')return m.target instanceof Element&&m.target.classList.contains('board-item');
          if(m.type==='childList')return [...m.addedNodes,...m.removedNodes].some(node=>node instanceof Element&&(node.classList.contains('board-item')||node.querySelector?.('.board-item')));
          return false;
        });
        if(relevant)scheduleRender();
      });
      observer.observe(stage,{childList:true,attributes:true,subtree:true,attributeFilter:['style']});
      if(typeof ResizeObserver==='function')new ResizeObserver(scheduleRender).observe(stage);
      renderVision();
    }
  }
  install();
})();
