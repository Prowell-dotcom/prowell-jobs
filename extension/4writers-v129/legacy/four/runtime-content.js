/* Prowell standalone 4Writers v2.1.29.7: sound, View, Take it, OK,
 * click the final I understand exactly once, then stay STOPPED.
 * Does not bypass security challenges or automatically restart.
 */
(() => {
  'use strict';
  const chrome=window.__prowellLegacyChrome;
  if(!chrome?.storage?.local)return;
  const SITE='four';
  const HOST=/^(?:www\.)?4writers\.net$/i;
  const VERSION='0.5.4';
  const TAB_MESSAGE='PROWELL_TAB_ID';
  const FLAG='__prowellDualFourThroughOk';
  if(window!==window.top||!HOST.test(location.hostname)||window[FLAG])return;
  window[FLAG]=true;

  const DEFAULTS={armed:false,claimConsentVersion:'',targetTabId:null,
    claim:null,soundRunId:'',autoAcceptEnabled:false,processingScroll:null,
    pendingAck:null};
  const ACTIONS='a,button,input[type="button"],input[type="submit"],[role="button"]';
  const DETAILS='dialog[open],[role="dialog"],.modal.show,.modal.in,.modal-content,.modal-dialog,.modal-body,[class*="order-info"],[class*="orderInfo"],[data-order-details]';
  const MODALS='dialog[open],[role="dialog"],.modal.show,.modal.in,.swal2-popup,.sweet-alert,.modal-content';
  const ID_IN_DETAILS=/\b(?:(?:order\s*)?id\s*[:#]?\s*|order\s*#\s*)(\d{5,16})\b/ig;
  const TAKE=/^take\s*it(?:\s*now)?[.!]?$/i;
  const OK=/^(?:ok|okay)$/i;
  const WARNING=/captcha|verify you are human|unusual activity|using automated site parsers is prohibited|automated (?:access|activity|parsing) (?:is )?prohibited|your account will be banned|automation warning/i;
  const MAX_FLOW_MS=25000;
  let state={...DEFAULTS},tabId=null,queued=false,busy=false,finishing=false,
    pollTimer=null,processingTimer=null,processingQueued=false,processingBusy=false,
    ackTimer=null,ackBusy=false,ackQueued=false;

  const active=()=>state.armed===true&&state.claimConsentVersion===VERSION&&
    Number.isInteger(tabId)&&state.targetTabId===tabId;
  const visible=el=>Boolean(el&&el.isConnected!==false&&!el.disabled&&
    el.getAttribute?.('aria-disabled')!=='true'&&
    (typeof el.getClientRects!=='function'||el.getClientRects().length));
  const label=el=>String(el?.getAttribute?.('aria-label')||el?.getAttribute?.('title')||
    el?.value||el?.innerText||el?.textContent||'').trim().replace(/\s+/g,' ');
  const textOf=el=>String(el?.innerText||el?.textContent||'');
  const sameId=(a,b)=>String(a||'').replace(/^0+/,'')===
    String(b||'').replace(/^0+/,'');
  const matchesId=(text,id)=>{
    ID_IN_DETAILS.lastIndex=0;
    return [...String(text||'').matchAll(ID_IN_DETAILS)]
      .some(match=>sameId(match[1],id));
  };
  const warned=()=>WARNING.test(textOf(document.body))||
    Boolean(document.querySelector?.('iframe[src*="captcha"],[class*="g-recaptcha"]'));
  const cards=()=> (window.__prowellCardDetector?.cards?.()||[])
    .filter(card=>['available','processing'].includes(card?.type)&&
      /^\d{5,16}$/.test(String(card.id||'')));
  window.__prowellDualActionableCards=cards;
  function cancel(){
    if(pollTimer!==null)clearTimeout(pollTimer);
    pollTimer=null;
    try{window.__prowellDualStopRefresh?.();}catch(_){}
  }
  function schedule(){
    if(!active()||queued||busy||finishing)return;
    queued=true;
    queueMicrotask(()=>{
      queued=false;
      if(!active()||busy||finishing)return;
      void scan().catch(error=>{
        console.warn('Prowell order scan failed:',String(error?.message||error));
        void stop('Scan failed; restart manually after checking the order.');
      });
    });
  }
  function followUp(){
    if(!active()||!state.claim||pollTimer!==null||finishing)return;
    pollTimer=setTimeout(()=>{pollTimer=null;schedule();},350);
  }
  async function stop(reason,extra={}){
    if(finishing)return;
    finishing=true;
    state.armed=false;state.targetTabId=null;state.claim=null;
    state.processingScroll=extra.processingScroll||null;
    state.pendingAck=extra.pendingAck||null;
    if(!state.pendingAck&&ackTimer!==null){clearTimeout(ackTimer);ackTimer=null;}
    if(!state.processingScroll&&processingTimer!==null){clearTimeout(processingTimer);processingTimer=null;}
    cancel();
    try{
      await chrome.storage.local.set({
        armed:false,targetTabId:null,claim:null,autoFlow:null,
        autoAcceptEnabled:false,processingScroll:null,pendingAck:null,
        lastResult:SITE+': '+reason,...extra
      });
    }catch(error){
      console.warn('Prowell STOP persistence failed:',String(error?.message||error));
    }finally{finishing=false;}
  }
  function alert(card){
    try{chrome.runtime.sendMessage({
      type:'PROWELL_ORDER_SOUND',orderId:String(card.id),kind:card.type,
      soundRunId:String(state.soundRunId||'')
    },()=>void chrome.runtime.lastError);}catch(_){}
  }
  const actions=parent=>[...(parent?.querySelectorAll?.(ACTIONS)||[])]
    .filter(visible);
  function detailScope(claim){
    const panels=[...(document.querySelectorAll?.(DETAILS)||[])];
    for(const panel of panels){
      if(visible(panel)&&matchesId(textOf(panel),claim.id))return panel;
    }
    // Some View controls navigate to a whole order detail page.
    if(location.href!==claim.listUrl &&
       matchesId(textOf(document.body),claim.id))return document;
    return null;
  }
  function takeButton(claim){
    const panel=detailScope(claim);
    if(!panel)return null;
    // Only move the verified order-details panel, never the order list.
    if(panel!==document){
      const descendants=[panel,...(panel.querySelectorAll?.(
        '.modal-body,.modal-content,[class*="scroll"],[style*="overflow"]')||[])];
      for(const el of descendants)try{
        if(typeof el.scrollTo==='function')el.scrollTo(0,el.scrollHeight||0);
        else if('scrollTop' in el)el.scrollTop=el.scrollHeight||0;
      }catch(_){}
    }
    return actions(panel).find(el=>TAKE.test(label(el)))||null;
  }
  function okButton(){
    // Site OK buttons must appear in a visible order/confirmation dialog.
    // A unique page-wide OK is a fallback only after the Take it click.
    const dialogs=[...(document.querySelectorAll?.(MODALS)||[])].filter(visible);
    for(const dialog of dialogs){
      if(!/(?:order|confirm|success|sure|taken|assign)/i.test(textOf(dialog)))
        continue;
      const button=actions(dialog).find(el=>OK.test(label(el)));
      if(button)return button;
    }
    const candidates=actions(document).filter(el=>OK.test(label(el)));
    return candidates.length===1 && /(?:order|confirm|success|sure)/i.test(
      textOf(document.body))?candidates[0]:null;
  }
  // A one-use acknowledgement handoff is stored BEFORE OK so that a full
  // navigation can resume it. The actual click occurs only AFTER OK, and
  // the marker is durably cleared BEFORE clicking to prevent duplicates.
  const ACK=/^i\s+understand(?:\s+the\s+order)?[.!]?$/i;
  // On 4Writers, OK can navigate to a separate acknowledgement page. Its
  // final control may only be rendered after the page (or a nested scrollable
  // content area) reaches the bottom. Scroll FIRST, then search for the button.
  function scrollFinalAckPageToBottom(){
    const root=document.scrollingElement||document.documentElement||document.body;
    const bottom=Math.max(Number(root?.scrollHeight)||0,
      Number(document.documentElement?.scrollHeight)||0,
      Number(document.body?.scrollHeight)||0);
    function scroll(el){
      if(!el)return;
      const end=Number(el.scrollHeight)||bottom;
      try{
        if(typeof el.scrollTo==='function')el.scrollTo(0,end);
        else if('scrollTop' in el)el.scrollTop=end;
      }catch(_){try{if('scrollTop' in el)el.scrollTop=end;}catch(__){}}
    }
    for(const el of new Set([root,document.documentElement,document.body]))scroll(el);
    try{window.scrollTo?.(0,bottom);}catch(_){}
    // Some acknowledgement screens scroll inside an order panel or modal
    // rather than using the document scrollbar. Only scroll visible,
    // genuinely overflowing containers. Do not navigate or click anything.
    const selector='dialog[open],[role="dialog"],.modal.show,.modal.in,'+
      '.modal-body,.modal-content,[class*="scroll"],[style*="overflow"],'+
      'main,[role="main"]';
    const panels=[...(document.querySelectorAll?.(selector)||[])];
    for(const el of new Set(panels)){
      if(!visible(el))continue;
      if((Number(el.scrollHeight)||0)>(Number(el.clientHeight)||0)+1)scroll(el);
    }
  }
  function scheduleFinalAckClick(){
    // OK stage stays busy through storage and button click.
    if(!state.pendingAck||ackQueued||ackBusy||busy||finishing)return;
    ackQueued=true;
    queueMicrotask(()=>{
      ackQueued=false;
      void inspectFinalAckClick().catch(error=>
        console.warn('Prowell final acknowledgement click:',
          String(error?.message||error)));
    });
  }
  function retryFinalAckClick(){
    if(ackTimer!==null||!state.pendingAck)return;
    ackTimer=setTimeout(()=>{
      ackTimer=null;scheduleFinalAckClick();
    },200);
  }
  async function clearFinalAckClick(message){
    if(ackTimer!==null){clearTimeout(ackTimer);ackTimer=null;}
    state.pendingAck=null;
    await chrome.storage.local.set({
      pendingAck:null,lastResult:SITE+': '+message
    });
  }
  async function inspectFinalAckClick(){
    const handoff=state.pendingAck;
    if(!handoff||ackBusy||busy||finishing||!Number.isInteger(tabId)||
       handoff.tabId!==tabId||!document.body)return;
    ackBusy=true;
    try{
      if(warned()){
        await clearFinalAckClick('Security warning; final acknowledgement cancelled.');
        return;
      }
      if(!/^\d{5,16}$/.test(String(handoff.id||''))||
         Date.now()-Number(handoff.startedAt||0)>18000){
        await clearFinalAckClick('Acknowledgement expired or invalid; inspect order manually.');
        return;
      }
      // Crucial: scroll even when the acknowledgement button is not yet in
      // the DOM. The live site can reveal it only after scrolling.
      scrollFinalAckPageToBottom();
      const candidates=actions(document).filter(el=>
        ACK.test(label(el))||ACK.test(textOf(el)));
      if(candidates.length!==1){
        retryFinalAckClick();
        return;
      }
      const target=candidates[0];
      // Scroll only the live acknowledgement panel, not a background order.
      const panel=target.closest?.(MODALS)||null;
      if(panel&&visible(panel)){
        const nodes=[panel,...(panel.querySelectorAll?.(
          '.modal-body,.modal-content,[class*="scroll"],[style*="overflow"]')||[])];
        for(const node of [...new Set(nodes)]){
          if(!visible(node))continue;
          const bottom=Number(node.scrollHeight)||0;
          try{
            if(typeof node.scrollTo==='function')node.scrollTo(0,bottom);
            else if('scrollTop' in node)node.scrollTop=bottom;
          }catch(_){}
        }
      }
      try{target.scrollIntoView?.({block:'center',behavior:'instant'});}
      catch(_){try{target.scrollIntoView?.();}catch(__){}}
      if(!visible(target)||warned()){
        await clearFinalAckClick('Order #'+handoff.id+
          ': acknowledgement unavailable or blocked; complete manually.');
        return;
      }
      // User-requested pause: wait one second AFTER locating and scrolling
      // to this exact button. View, Take it and OK have no such delay.
      const buttonPage=location.href;
      await new Promise(resolve=>setTimeout(resolve,1000));
      // Do not acknowledge if STOP was clicked, the page changed, a warning
      // appeared or the website replaced/removed the original control.
      if(state.pendingAck!==handoff||handoff.tabId!==tabId)return;
      if(warned()){
        await clearFinalAckClick('Security warning before final acknowledgement; stopped.');
        return;
      }
      if(location.href!==buttonPage||!visible(target)){
        retryFinalAckClick();
        return;
      }
      const stillUnique=actions(document).filter(el=>
        ACK.test(label(el))||ACK.test(textOf(el)));
      if(stillUnique.length!==1||stillUnique[0]!==target){
        retryFinalAckClick();
        return;
      }
      // Clear the marker durably BEFORE clicking, so repeated DOM callbacks,
      // document reloads and extension restarts cannot click twice.
      state.pendingAck=null;
      if(ackTimer!==null){clearTimeout(ackTimer);ackTimer=null;}
      try{
        await chrome.storage.local.set({
          pendingAck:null,lastAckOrderId:String(handoff.id),
          lastAckAt:Date.now(),lastResult:SITE+': order #'+handoff.id+
            ' stopped; attempting final I understand acknowledgement once.'
        });
      }catch(error){
        console.warn('Prowell final acknowledgement guard failed:',
          String(error?.message||error));
        return; // No click without a durable one-use STOP state.
      }
      if(!visible(target)||warned()){
        try{await chrome.storage.local.set({lastResult:SITE+': order #'+handoff.id+
          ' stopped; I understand disappeared; complete manually.'});}catch(_){}
        return;
      }
      try{
        target.click();
        await chrome.storage.local.set({lastResult:SITE+': order #'+handoff.id+
          ' I understand clicked once; site assignment not independently verified. STOP.'});
      }catch(error){
        console.warn('Prowell final acknowledgement failed:',
          String(error?.message||error));
        try{await chrome.storage.local.set({lastResult:SITE+': order #'+handoff.id+
          ' stopped; I understand click failed; inspect manually.'});}catch(_){}
      }
    }finally{ackBusy=false;}
  }
  // A processing order is VIEW-ONLY: after monitoring STOPs, inspect the
  // single opened order details panel and scroll its content to the bottom.
  // This short-lived handoff can survive a same-tab page navigation. It never
  // scans for new orders or clicks any button after View.
  function scheduleProcessingScroll(){
    if(!state.processingScroll||processingQueued||processingBusy)return;
    processingQueued=true;
    queueMicrotask(()=>{
      processingQueued=false;
      void inspectProcessingScroll().catch(error=>
        console.warn('Prowell processing scroll:',String(error?.message||error)));
    });
  }
  function processingRetry(){
    if(processingTimer!==null||!state.processingScroll)return;
    processingTimer=setTimeout(()=>{
      processingTimer=null;scheduleProcessingScroll();
    },300);
  }
  async function clearProcessingScroll(reason){
    if(processingTimer!==null){clearTimeout(processingTimer);processingTimer=null;}
    state.processingScroll=null;
    await chrome.storage.local.set({processingScroll:null,
      lastResult:SITE+': '+reason});
  }
  async function inspectProcessingScroll(){
    const preview=state.processingScroll;
    if(!preview||processingBusy||!Number.isInteger(tabId)||
       preview.tabId!==tabId||!document.body)return;
    processingBusy=true;
    try{
      if(warned()){
        await clearProcessingScroll('Processing details: security warning; no scroll.');
        return;
      }
      if(!/^[0-9]{5,16}$/.test(String(preview.id||''))||
         Date.now()-Number(preview.startedAt||0)>12000){
        await clearProcessingScroll('Processing details were not verified; stopped.');
        return;
      }
      const panel=detailScope(preview);
      if(!panel){processingRetry();return;}
      if(panel===document){
        // Only a navigated details page for the exact order can use page scroll.
        const root=document.scrollingElement||document.documentElement||document.body;
        const bottom=Math.max(Number(root?.scrollHeight)||0,
          Number(document.body?.scrollHeight)||0);
        try{root?.scrollTo?.(0,bottom);}catch(_){}
        try{window.scrollTo?.(0,bottom);}catch(_){}
      }else{
        // Scroll the verified modal and its scrollable descendants. Never
        // scroll the background list or another order's detail modal.
        const inner=[...(panel.querySelectorAll?.(
          '.modal-body,.modal-content,[class*="scroll"],[style*="overflow"]')||[])];
        for(const el of [...new Set([panel,...inner])]){
          if(!visible(el))continue;
          const bottom=Number(el.scrollHeight)||0;
          try{
            if(typeof el.scrollTo==='function')el.scrollTo(0,bottom);
            else if('scrollTop' in el)el.scrollTop=bottom;
          }catch(_){
            try{if('scrollTop' in el)el.scrollTop=bottom;}catch(__){}
          }
        }
      }
      await clearProcessingScroll('Processing order #'+preview.id+
        ': View opened; verified details scrolled to the bottom; stopped.');
    }finally{processingBusy=false;}
  }
  async function processingView(card){
    // Never take an already assigned / processing order.
    if(!active()||busy)return;
    busy=true;
    cancel();
    alert(card);
    const preview={id:String(card.id),startedAt:Date.now(),tabId,
      listUrl:location.href};
    // Refresh and order monitoring remain STOPPED during the one-time scroll.
    await stop('Processing order #'+card.id+
      ' detected; sound requested, View opens once; scroll pending.',
      {lastAlertOrderId:String(card.id),lastAlertKind:card.type,
        lastAlertAt:Date.now(),processingScroll:preview});
    try{
      if(!warned()&&visible(card.view)&&typeof card.view.click==='function')
        card.view.click();
      else await clearProcessingScroll('Processing View unavailable; stopped.');
    }catch(error){
      console.warn('Prowell processing View failed:',String(error?.message||error));
      await clearProcessingScroll('Processing View failed; stopped.');
    }finally{busy=false;}
    scheduleProcessingScroll();
  }
  async function begin(card){
    if(!active()||busy||!visible(card.view)||
       typeof card.view.click!=='function')return;
    busy=true;
    cancel();
    alert(card);
    const claim={id:String(card.id),kind:'available',stage:'view-clicked',
      startedAt:Date.now(),listUrl:location.href};
    state.claim=claim;
    try{
      await chrome.storage.local.set({
        claim,autoAcceptEnabled:false,lastAlertOrderId:claim.id,
        lastAlertKind:'available',lastAlertAt:Date.now(),
        lastResult:SITE+': order #'+claim.id+
          ' detected; sound requested, refresh stopped; opening View.'
      });
      if(active()&&!warned()&&visible(card.view))card.view.click();
      else if(active())await stop('View unavailable or security warning; stopped.');
    }catch(error){
      await stop('Could not open View for order #'+claim.id+': '+
        String(error?.message||error));
    }finally{busy=false;}
    followUp();
  }
  async function takeStage(claim,button){
    if(!active()||busy||!visible(button))return;
    busy=true;
    cancel();
    const next={...claim,stage:'take-clicked',stageAt:Date.now()};
    state.claim=next;
    try{
      await chrome.storage.local.set({claim:next,
        lastResult:SITE+': verified order #'+claim.id+'; clicking Take it.'});
      if(active()&&!warned()&&visible(button)){
        // The existing MAIN-world helper handles only the site's own
        // immediate "Are you sure?" native order confirmation.
        try{window.dispatchEvent?.(new Event('prowell-order-confirm-arm'));}catch(_){}
        button.click();
      }else if(active())await stop('Take it unavailable or security warning; stopped.');
    }catch(error){
      await stop('Take it failed for order #'+claim.id+': '+
        String(error?.message||error));
    }finally{busy=false;}
    followUp();
  }
  async function okStage(claim,button){
    if(!active()||busy||!visible(button))return;
    busy=true;
    // STOP is saved before OK and the one-use handoff enables exactly one
    // final acknowledgement click after OK, even if the site navigates.
    const handoff={id:String(claim.id),tabId,
      startedAt:Date.now(),listUrl:location.href};
    await stop('Order #'+claim.id+
      ': refresh stopped before OK; final I understand will be clicked once.',
      {lastOkOrderId:claim.id,lastOkAt:Date.now(),pendingAck:handoff});
    try{
      if(!visible(button))throw Error('OK control disappeared before click');
      button.click();
      // After OK, the acknowledgement may render here or on the next page.
      // busy remains true so final acknowledgement cannot run before OK.
    }catch(error){
      console.warn('Prowell OK button failed:',String(error?.message||error));
      await clearFinalAckClick('Order #'+claim.id+
        ': OK unavailable; complete remaining steps manually.');
    }finally{busy=false;scheduleFinalAckClick();}
  }
  async function scan(){
    if(!active()||busy||finishing||!document.body)return;
    if(warned()){
      await stop('Website security or automation warning; manual restart required.');
      return;
    }
    const claim=state.claim;
    if(claim){
      if(!/^[0-9]{5,16}$/.test(String(claim.id||'')) ||
         !['view-clicked','take-clicked'].includes(claim.stage)){
        await stop('Unrecognized or old claim; restart manually.');
        return;
      }
      if(Date.now()-Number(claim.startedAt||0)>MAX_FLOW_MS){
        await stop('Order #'+claim.id+
          ' did not reach OK in 25 seconds; inspect it before restarting.');
        return;
      }
      if(claim.stage==='view-clicked'){
        const button=takeButton(claim);
        if(button){await takeStage(claim,button);return;}
      }else if(claim.stage==='take-clicked'){
        const button=okButton();
        if(button){await okStage(claim,button);return;}
      }
      followUp();
      return;
    }
    const found=cards();
    const first=found.find(card=>card.type==='available')||
      found.find(card=>card.type==='processing');
    if(first){
      if(first.type==='available')await begin(first);
      else await processingView(first);
    }
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    for(const key of Object.keys(DEFAULTS))if(changes[key])
      state[key]=changes[key].newValue;
    if(!active())cancel();
    if(changes.processingScroll)scheduleProcessingScroll();
    if(changes.pendingAck)scheduleFinalAckClick();
    schedule();
  });
  chrome.runtime.sendMessage({type:TAB_MESSAGE},async result=>{
    tabId=result?.tabId??null;
    try{state={...DEFAULTS,...await chrome.storage.local.get(DEFAULTS)};}
    catch(error){
      console.warn('Prowell monitor state unavailable:',String(error?.message||error));
      return;
    }
    schedule();
    scheduleProcessingScroll();
    scheduleFinalAckClick();
  });
  new MutationObserver(()=>{
    schedule();scheduleProcessingScroll();scheduleFinalAckClick();
  }).observe(document,{
    childList:true,subtree:true,characterData:true
  });
  document.addEventListener('DOMContentLoaded',()=>{
    schedule();scheduleProcessingScroll();scheduleFinalAckClick();
  },{once:true});
})();