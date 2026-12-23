/* Fixed visual scrapbook editor: select and drag elements with pointer/mouse/touch. */
(() => {
  const $ = (s, r=document) => r.querySelector(s);
  const style = document.createElement('style');
  style.textContent = `
  #visualEditorToggle{background:#a64d79;color:white;border:0;border-radius:999px;padding:10px 16px;font:600 13px 'DM Sans',sans-serif;cursor:pointer;box-shadow:0 4px 14px #a64d7930}
  #vePanel{position:fixed;z-index:99999;right:16px;top:76px;bottom:16px;width:min(340px,calc(100vw - 32px));background:#fffafc;border:1px solid #edc9d8;border-radius:20px;box-shadow:0 18px 60px #66334a35;padding:18px;overflow:auto;color:#553448;font:14px 'DM Sans',sans-serif;display:none}
  #vePanel.open{display:block} #vePanel h2{font:600 22px 'Playfair Display',serif;margin:0 0 5px} #vePanel p{font-size:12px;line-height:1.5;color:#8b6878;margin:0 0 14px}
  .ve-row{margin:13px 0}.ve-row label{display:block;font-size:12px;font-weight:700;margin-bottom:6px}.ve-row input:not([type=file]),.ve-row textarea{box-sizing:border-box;width:100%;border:1px solid #e8c8d6;border-radius:10px;padding:9px;background:white;color:#553448;font:13px 'DM Sans',sans-serif}.ve-row textarea{min-height:105px;resize:vertical}.ve-row input[type=color]{height:38px;padding:3px}.ve-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:16px}.ve-actions button{border:0;border-radius:999px;padding:9px 12px;background:#f5dce7;color:#75435a;font-weight:700;cursor:pointer}.ve-actions .ve-primary{background:#a64d79;color:white}.ve-close{float:right;border:0;background:transparent;font-size:22px;color:#a64d79;cursor:pointer}.ve-selected{outline:2px dashed #c65e91!important;outline-offset:4px;cursor:move!important;touch-action:none}
  .ve-resize-handle{position:fixed;z-index:100000;width:15px;height:15px;background:#c65e91;border:2px solid #fff;border-radius:50%;box-shadow:0 1px 7px #66334a66;transform:translate(-50%,-50%);touch-action:none;cursor:nwse-resize}
  .ve-resize-handle[data-corner="ne"],.ve-resize-handle[data-corner="sw"]{cursor:nesw-resize}
  body.ve-editing [data-ve-editable]{cursor:grab} body.ve-editing [data-ve-editable]:hover{outline:1px dashed #d47ca3;outline-offset:3px}
  body.ve-editing{user-select:none} #vePanel, #vePanel *{user-select:auto}
  @media(max-width:600px){#vePanel{top:auto;height:min(65vh,570px);bottom:8px;right:8px;width:calc(100vw - 52px)}}`;
  document.head.append(style);
  const toggle=document.createElement('button');toggle.id='visualEditorToggle';toggle.textContent='✎ Edit like Canva';
  const header=document.querySelector('.site-header');if(header)header.append(toggle);else document.body.append(toggle);
  const panel=document.createElement('aside');panel.id='vePanel';panel.innerHTML=`
    <button class="ve-close" aria-label="Close editor">×</button><h2>Scrapbook editor 🎀</h2>
    <p>Click an element to select it. Drag it directly on the page to move it. Use the controls below to edit.</p>
    <div class="ve-hint">Drag any selected text, picture, or card. Changes are saved in this browser. Export a backup to keep them.</div>
    <div id="veEmpty">Nothing selected yet. Click or drag an element on your page.</div>
    <div id="veControls" hidden>
      <div class="ve-row"><label>Text</label><textarea id="veText" placeholder="Selected text"></textarea></div>
      <div class="ve-row"><label>Text color</label><input id="veColor" type="color" value="#553448"></div>
      <div class="ve-hint" style="font-size:12px;margin:8px 0;color:#8b6878">The scrapbook background and card colors are locked so the original pink design stays unchanged.</div>
      <div class="ve-row" id="veSizeRow"><label>Font size (px)</label><input id="veSize" type="number" min="8" max="100" value="18"></div>
      <div class="ve-hint" style="font-size:12px;margin:8px 0;color:#8b6878">Resize: drag one of the four pink dots around the selected item. Works on text, photos, and cards.</div>
      <div class="ve-row" id="veImageRow" hidden><label>Replace picture</label><input id="veImage" type="file" accept="image/*"></div>
      <div class="ve-actions"><button id="veReset">Reset element</button><button class="ve-primary" id="veSave">Save changes</button></div>
    </div>
    <div class="ve-actions"><button id="veExport" class="ve-primary">Export changes</button><button id="veImport">Import changes</button><input id="veImportFile" type="file" accept="application/json" hidden><button id="veClear">Clear saved edits</button></div>`;
  document.body.append(panel);
  const state={active:false,selected:null,original:new WeakMap(),drag:null,resize:null};
  const handles=['nw','ne','sw','se'].map(c=>{const h=document.createElement('div');h.className='ve-resize-handle';h.dataset.corner=c;h.hidden=true;document.body.append(h);return h;});
  function placeHandles(){const el=state.selected;if(!state.active||!el||!el.isConnected||isLetterContent(el)){handles.forEach(h=>h.hidden=true);return;}const r=el.getBoundingClientRect();const pts={nw:[r.left,r.top],ne:[r.right,r.top],sw:[r.left,r.bottom],se:[r.right,r.bottom]};handles.forEach(h=>{const [x,y]=pts[h.dataset.corner];h.style.left=x+'px';h.style.top=y+'px';h.hidden=false;});}
  const empty=$('#veEmpty',panel),controls=$('#veControls',panel);
  const ignored='button,a,input,textarea,select,canvas,svg,script,style,#vePanel,#visualEditorToggle,.ve-resize-handle';
  // Only edit leaf content. Never snapshot/restore containers such as header, nav, section or cards: replacing their innerHTML destroys child button listeners.
  const textSelector='h1,h2,h3,h4,p,span,small,strong,em,#letterText,.letter-top,.letter-signoff';
  // The opening letter's text is editable, but its paper/layout is intentionally not movable or resizable.
  const selector='h1,h2,h3,h4,p,span,small,strong,em,#letterText,.letter-top,.letter-signoff,img,.welcome-card,.hero,.mini-card,.game-card,.memory-card,.prompt-box,.drop-slot,.puzzle-piece';
  const isLetterContent=el=>!!el?.closest('#letterScreen');
  const isTextElement=el=>el&&el.matches(textSelector);
  function editableTarget(node){
    const el=node instanceof Element?node:node?.parentElement;
    if(!el||el.closest(ignored))return null;
    return el.closest(selector);
  }
  function toHex(c){if(!c||c==='transparent'||c==='rgba(0, 0, 0, 0)')return '#ffffff';const m=c.match(/\d+/g);return m?'#'+m.slice(0,3).map(x=>(+x).toString(16).padStart(2,'0')).join(''):c;}
  function select(el){
    if(!el)return;
    if(state.selected)state.selected.classList.remove('ve-selected');
    state.selected=el;el.classList.add('ve-selected');placeHandles();
    empty.hidden=true;controls.hidden=false;
    if(!state.original.has(el))state.original.set(el,{html:el.innerHTML,style:el.getAttribute('style'),src:el.getAttribute('src')});
    $('#veText',panel).value=el.tagName==='IMG'?'':el.innerText;
    $('#veColor',panel).value=toHex(getComputedStyle(el).color);
    $('#veSize',panel).value=parseInt(getComputedStyle(el).fontSize)||18;
    $('#veSizeRow',panel).hidden=isLetterContent(el);
    $('#veImageRow',panel).hidden=el.tagName!=='IMG';
  }
  function cleanStyle(styleText, el){
    const probe=document.createElement('div');
    if(styleText)probe.setAttribute('style',styleText);
    // Remove dimensions written by the previous destructive resize tool and all background overrides.
    ['width','height','min-width','max-width','min-height','max-height','box-sizing','background','background-color'].forEach(k=>probe.style.removeProperty(k));
    if(isTextElement(el) && probe.style.display==='inline-block')probe.style.removeProperty('display');
    return probe.getAttribute('style');
  }
  function persist(){
    const records=[];
    document.querySelectorAll('[data-ve-id]').forEach(el=>records.push({id:el.dataset.veId,html:isTextElement(el)?el.innerHTML:undefined,style:cleanStyle(el.getAttribute('style'),el),src:el.getAttribute('src')}));
    try{localStorage.setItem('vrilaVisualEdits',JSON.stringify(records));}catch(e){alert('Your browser storage is full. Export your changes or use smaller photos.');}
  }
  function identify(){
    // Preserve every existing editor ID so previously saved edits elsewhere on the site still match.
    const legacySelector='h1,h2,h3,h4,p,span,small,strong,em,img,.welcome-card,.letter-paper,.hero,.mini-card,.game-card,.memory-card,.prompt-box,.drop-slot,.puzzle-piece';
    document.querySelectorAll(legacySelector).forEach((el,i)=>{if(!el.dataset.veId)el.dataset.veId='ve-'+i;el.dataset.veEditable='';});
    // Give only the two newly supported letter text blocks separate IDs without shifting old IDs.
    document.querySelectorAll('#letterText,.letter-top').forEach((el,i)=>{if(!el.dataset.veId)el.dataset.veId='ve-letter-'+i;el.dataset.veEditable='';});
  }
  function migrateOldLayout(){
    // One-time repair: previous editor builds saved translate/scale/font-size on
    // layout elements. Those transforms moved and enlarged whole sections.
    // Keep edited text and replacement images, but reset old inline layout styles.
    if(localStorage.getItem('vrilaEditorSafeVersion')==='4') return;
    try{
      const rows=JSON.parse(localStorage.getItem('vrilaVisualEdits')||'[]');
      rows.forEach(row=>{
        if(row && row.style){
          const probe=document.createElement('div');
          probe.setAttribute('style',row.style);
          const color=probe.style.color;
          row.style=color ? `color: ${color};` : null;
        }
      });
      localStorage.setItem('vrilaVisualEdits',JSON.stringify(rows));
      localStorage.setItem('vrilaEditorSafeVersion','4');
    }catch(e){
      localStorage.removeItem('vrilaVisualEdits');
      localStorage.setItem('vrilaEditorSafeVersion','4');
    }
  }
  function restore(){
    try{
      migrateOldLayout();
      const rows=JSON.parse(localStorage.getItem('vrilaVisualEdits')||'[]');
      rows.forEach(row=>{const el=document.querySelector(`[data-ve-id="${row.id}"]`);if(el&&el.matches(selector)){
        if(row.html!==undefined&&isTextElement(el))el.innerHTML=row.html;
        const safe=cleanStyle(row.style,el);if(safe)el.setAttribute('style',safe);else el.removeAttribute('style');
        if(row.src&&el.tagName==='IMG')el.setAttribute('src',row.src);
      }});
    }catch(e){}
  }
  function apply(){
    const el=state.selected;if(!el)return;
    if(isTextElement(el))el.innerText=$('#veText',panel).value;
    el.style.color=$('#veColor',panel).value;
    el.style.fontSize=$('#veSize',panel).value+'px';persist();
  }
  identify();restore();
  toggle.addEventListener('click',()=>{state.active=!state.active;state.drag=null;state.resize=null;document.body.classList.toggle('ve-editing',state.active);panel.classList.toggle('open',state.active);toggle.textContent=state.active?'✓ Finish editing':'✎ Edit like Canva';if(!state.active){handles.forEach(h=>h.hidden=true);if(state.selected)state.selected.classList.remove('ve-selected');state.selected=null;}else placeHandles();});
  $('.ve-close',panel).onclick=()=>{state.active=false;state.drag=null;state.resize=null;handles.forEach(h=>h.hidden=true);document.body.classList.remove('ve-editing');panel.classList.remove('open');toggle.textContent='✎ Edit like Canva';if(state.selected)state.selected.classList.remove('ve-selected');};
  handles.forEach(handle=>handle.addEventListener('pointerdown',e=>{
    if(!state.selected||isLetterContent(state.selected))return;
    e.preventDefault();e.stopPropagation();
    const el=state.selected,r=el.getBoundingClientRect();
    const oldScale=(getComputedStyle(el).scale||'none').split(/\s+/);
    state.resize={el,corner:handle.dataset.corner,startX:e.clientX,startY:e.clientY,startW:r.width,startH:r.height,scaleX:oldScale[0]==='none'?1:parseFloat(oldScale[0])||1,scaleY:oldScale[1]?parseFloat(oldScale[1])||1:(oldScale[0]==='none'?1:parseFloat(oldScale[0])||1),pointerId:e.pointerId};
    handle.setPointerCapture?.(e.pointerId);
  }));
  document.addEventListener('pointermove',e=>{
    const z=state.resize;if(!z||e.pointerId!==z.pointerId)return;
    const dx=e.clientX-z.startX,dy=e.clientY-z.startY;
    let w=z.startW,h=z.startH;
    if(z.corner.includes('e'))w+=dx;else w-=dx;
    if(z.corner.includes('s'))h+=dy;else h-=dy;
    // Scale visually instead of assigning width/height: this keeps the original grid, cards and page layout intact.
    const minW=36,minH=22;
    const sx=Math.max(.45,Math.min(2.5,z.scaleX*Math.max(minW,w)/z.startW));
    const sy=Math.max(.45,Math.min(2.5,z.scaleY*Math.max(minH,h)/z.startH));
    z.el.style.scale=`${sx} ${sy}`;
    placeHandles();
  },true);
  function finishResize(e){if(state.resize&&(!e||e.pointerId===state.resize.pointerId)){persist();state.resize=null;placeHandles();}}
  document.addEventListener('pointerup',finishResize,true);
  document.addEventListener('pointercancel',finishResize,true);
  window.addEventListener('scroll',placeHandles,true);window.addEventListener('resize',placeHandles);
  // Let the site's real navigation buttons work even while visual editing is enabled.
  // Clicking the envelope exits edit mode first, then the site's script opens the letter.
  document.addEventListener('click',e=>{
    const action=e.target.closest('#enterButton, #continueButton');
    if(!action)return;
    if(state.active){
      state.active=false; state.drag=null; state.resize=null;
      handles.forEach(h=>h.hidden=true);
      document.body.classList.remove('ve-editing');
      panel.classList.remove('open');
      toggle.textContent='✎ Edit like Canva';
      if(state.selected)state.selected.classList.remove('ve-selected');
      state.selected=null;
      // Complete the requested navigation directly so editor listeners cannot swallow it.
      if(action.id==='enterButton'){
        document.getElementById('welcome')?.classList.add('hidden');
        document.getElementById('letterScreen')?.classList.remove('hidden');
      } else {
        document.getElementById('letterScreen')?.classList.add('hidden');
        document.getElementById('app')?.classList.remove('hidden');
      }
      window.scrollTo(0,0);
      e.preventDefault(); e.stopImmediatePropagation();
    }
  },true);

  document.addEventListener('pointerdown',e=>{
    if(!state.active||e.button!==0||e.target.closest('#vePanel, #visualEditorToggle, button, a, input, textarea, select, #enterButton, #continueButton'))return;
    const el=editableTarget(e.target);if(!el||isLetterContent(el))return;
    select(el);
    state.drag={el,startX:e.clientX,startY:e.clientY,baseX:0,baseY:0,pointerId:e.pointerId,moved:false};
    const tr=(getComputedStyle(el).translate||'none').split(/\s+/);
    if(tr[0]!=='none'){state.drag.baseX=parseFloat(tr[0])||0;state.drag.baseY=parseFloat(tr[1])||0;}
    e.preventDefault();
  },true);
  document.addEventListener('pointermove',e=>{
    const d=state.drag;if(!d||e.pointerId!==d.pointerId)return;
    const dx=e.clientX-d.startX,dy=e.clientY-d.startY;
    if(Math.abs(dx)+Math.abs(dy)>2)d.moved=true;
    d.el.style.translate=`${d.baseX+dx}px ${d.baseY+dy}px`;
  },true);
  function finishDrag(e){if(state.drag&&(!e||e.pointerId===state.drag.pointerId)){if(state.drag.moved)persist();state.drag=null;}}
  document.addEventListener('pointerup',finishDrag,true);
  document.addEventListener('pointercancel',finishDrag,true);
  document.addEventListener('click',e=>{if(!state.active||e.target.closest('#vePanel, #visualEditorToggle, button, a, input, textarea, select, #enterButton, #continueButton'))return;const el=editableTarget(e.target);if(el){e.preventDefault();e.stopPropagation();select(el);}},true);
  $('#veSave',panel).onclick=apply;
  $('#veImage',panel).addEventListener('change',e=>{const f=e.target.files[0];if(!f||!state.selected)return;const reader=new FileReader();reader.onload=()=>{state.selected.src=reader.result;persist();};reader.readAsDataURL(f);});
  $('#veReset',panel).onclick=()=>{const el=state.selected,old=el&&state.original.get(el);if(!old)return;if(isTextElement(el))el.innerHTML=old.html;if(old.style===null)el.removeAttribute('style');else el.setAttribute('style',cleanStyle(old.style,el));if(old.src)el.src=old.src;else el.removeAttribute('src');persist();select(el);};
  $('#veExport',panel).onclick=()=>{apply();const blob=new Blob([localStorage.getItem('vrilaVisualEdits')||'[]'],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='vrila-website-edits.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
  $('#veImport',panel).onclick=()=>$('#veImportFile',panel).click();
  $('#veImportFile',panel).addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{try{localStorage.setItem('vrilaVisualEdits',JSON.stringify(JSON.parse(reader.result)));location.reload();}catch(err){alert('That file does not look like a valid editor backup.');}};reader.readAsText(f);});
  $('#veClear',panel).onclick=()=>{if(confirm('Clear all visual edits saved in this browser?')){localStorage.removeItem('vrilaVisualEdits');location.reload();}};
})();