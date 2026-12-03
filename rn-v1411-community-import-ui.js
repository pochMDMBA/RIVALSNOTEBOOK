(() => {
  'use strict';
  if (window.__rnV1411CommunityImportUi) return;
  window.__rnV1411CommunityImportUi = true;
  let counterDetailsHidden = false;
  const $ = selector => document.querySelector(selector);

  function addStyles() {
    if ($('#rn-v1411-community-import-ui-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1411-community-import-ui-style';
    style.textContent = `
      #counterPage .result-scroll > .section-title {align-items:center!important;gap:10px!important}
      #counterPage .result-scroll > .section-title > div {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;gap:7px!important;min-width:0!important
      }
      #counterPage .rn-include-group-counter-rules {
        order:1!important;display:inline-flex!important;align-items:center!important;gap:6px!important;
        min-height:28px!important;margin:0!important;padding:5px 9px!important;
        border:1px solid #536979!important;border-radius:6px!important;
        background:linear-gradient(145deg,#263945,#1d2c36)!important;
        color:#d8e4ec!important;font-size:8px!important;font-weight:850!important;
        letter-spacing:.02em!important;white-space:nowrap!important
      }
      #counterPage .rn-include-group-counter-rules input {
        width:13px!important;height:13px!important;margin:0!important;accent-color:#d6bb69!important
      }
      #counterPage #addCounterBtn {order:0!important}
      #counterPage .rn-counter-hide-all {
        order:2!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;
        min-height:28px!important;margin:0!important;padding:5px 9px!important;
        border:1px solid #536979!important;border-radius:6px!important;
        background:linear-gradient(145deg,#263945,#1d2c36)!important;
        color:#d8e4ec!important;font-size:8px!important;font-weight:900!important;
        letter-spacing:.05em!important;white-space:nowrap!important;cursor:pointer!important
      }
      #counterPage .rn-counter-hide-all:hover {border-color:#93bdc9!important;background:#304c59!important;color:#fff!important}
      #counterPage #counterResults.rn-counter-details-hidden .reason-list,
      #counterPage #counterResults.rn-counter-details-hidden .rn-community-comment-panel,
      #counterPage #counterResults.rn-counter-details-hidden .rn-post-comment-body {display:none!important}
      @media(max-width:600px){
        #counterPage .result-scroll > .section-title{align-items:flex-start!important}
        #counterPage .result-scroll > .section-title > div{justify-content:flex-start!important}
      }

      #synergiesPage .rn-official-teamup-entry .rn-synergy-team-entry-header {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:nowrap!important;gap:9px!important;width:100%!important
      }
      #synergiesPage .rn-official-teamup-entry .rn-synergy-team-entry-header > .rn-synergy-team-identity {
        order:0!important;display:flex!important;align-items:center!important;justify-content:flex-end!important;
        gap:7px!important;min-width:0!important;margin-left:auto!important;padding-right:5px!important
      }
      #synergiesPage .rn-official-teamup-entry .rn-synergy-team-entry-header > .rn-post-category-edit {
        order:1!important;flex:0 0 auto!important;margin:0 7px 0 2px!important;padding-left:8px!important;
        border-left:1px solid #596a78!important;text-align:right!important
      }
      #synergiesPage .rn-official-teamup-entry .rn-synergy-with-label {
        color:#b9cbd7!important;font-size:8px!important;font-weight:950!important;letter-spacing:.12em!important
      }
      #synergiesPage .rn-official-teamup-entry .rn-synergy-team-avatar {
        width:27px!important;height:27px!important;flex:0 0 27px!important;border:1px solid #647d8b!important;
        border-radius:50%!important;background:#1a2b36!important
      }
      #synergiesPage .rn-official-teamup-entry .rn-synergy-team-name {
        padding-left:3px!important;color:#eff4f7!important;font-size:10px!important;font-weight:850!important;
        white-space:nowrap!important;text-align:right!important
      }

      .rn-community-comment-panel {
        box-sizing:border-box!important;min-width:0!important;margin:10px 0 4px!important;padding:12px!important;
        border:1px solid #3b5667!important;border-radius:11px!important;
        background:linear-gradient(155deg,#1b2e3b 0%,#14232e 100%)!important;
        box-shadow:inset 0 1px 0 #ffffff0c,0 8px 20px #0003!important
      }
      .rn-community-comment-panel[hidden]{display:none!important}
      .rn-community-comment-list {display:flex!important;flex-direction:column!important;gap:8px!important;margin:0 0 11px!important}
      .rn-comment-loading,.rn-comment-empty {
        padding:10px 11px!important;border:1px dashed #425a69!important;border-radius:8px!important;
        background:#1b2b36!important;color:#98adbb!important;font-size:9px!important;line-height:1.45!important
      }
      .rn-user-comment {
        min-width:0!important;padding:10px 11px!important;border:1px solid #3a5261!important;border-radius:8px!important;
        background:linear-gradient(145deg,#223744,#1b2d38)!important;
        box-shadow:0 3px 9px #0002!important
      }
      .rn-user-comment-meta {
        display:flex!important;align-items:center!important;gap:8px!important;flex-wrap:wrap!important;
        min-width:0!important;font-size:8px!important
      }
      .rn-user-comment-meta strong {color:#d7e9f1!important;font-size:9px!important;font-weight:900!important;letter-spacing:.01em!important}
      .rn-user-comment-meta time {color:#829aaa!important;font-size:7px!important;margin-left:0!important}
      .rn-user-comment p {
        margin:6px 0 0!important;color:#e0e9ef!important;font-size:10px!important;line-height:1.55!important;
        overflow-wrap:anywhere!important;white-space:pre-wrap!important
      }
      .rn-community-comment-form {
        display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:8px!important;
        min-width:0!important;margin-top:4px!important;padding-top:10px!important;border-top:1px solid #344b5a!important
      }
      .rn-community-comment-form textarea {
        box-sizing:border-box!important;width:100%!important;min-width:0!important;min-height:76px!important;
        padding:10px 11px!important;border:1px solid #4a6576!important;border-radius:8px!important;
        background:#14232e!important;color:#eef5f8!important;font-size:10px!important;line-height:1.5!important;
        outline:none!important;resize:vertical!important;transition:border-color .15s,box-shadow .15s
      }
      .rn-community-comment-form textarea:focus {border-color:#81b3c2!important;box-shadow:0 0 0 3px #79b8c51f!important}
      .rn-community-comment-form textarea::placeholder {color:#78909f!important}
      .rn-comment-form-foot {
        display:flex!important;align-items:center!important;justify-content:space-between!important;
        flex-wrap:wrap!important;gap:9px!important;min-width:0!important
      }
      .rn-comment-form-foot>span {color:#8ea4b2!important;font-size:8px!important;line-height:1.4!important}
      .rn-comment-form-foot .btn {
        min-height:30px!important;padding:6px 12px!important;border:1px solid #8c7950!important;
        border-radius:7px!important;background:linear-gradient(145deg,#64532e,#483f2c)!important;
        color:#fff0c1!important;font-size:8px!important;font-weight:950!important;letter-spacing:.06em!important
      }
      .rn-comment-form-foot .btn:hover {border-color:#d9c17d!important;background:linear-gradient(145deg,#776236,#5b4a2f)!important}
      .rn-comment-trash {opacity:.76!important;transition:opacity .15s,border-color .15s,background .15s!important}
      .rn-comment-trash:hover {opacity:1!important}
      .rn-group-community-status {
        display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:24px!important;
        padding:4px 8px!important;border:1px solid #586d7a!important;border-radius:6px!important;
        background:#263844!important;color:#cad9e2!important;font-size:7px!important;font-weight:900!important;
        letter-spacing:.05em!important;white-space:nowrap!important
      }
      @media(max-width:560px){.rn-community-comment-panel{padding:9px!important}.rn-user-comment{padding:9px!important}}
    `;
    document.head.appendChild(style);
  }

  function applyCounterDetailsState() {
    const root=$('#counterResults');
    const button=$('#counterPage .rn-counter-hide-all');
    if(!root||!button)return;
    root.classList.toggle('rn-counter-details-hidden',counterDetailsHidden);
    const nextLabel=counterDetailsHidden?'SHOW ALL':'HIDE ALL';
    if(button.textContent!==nextLabel)button.textContent=nextLabel;
    button.title=counterDetailsHidden?'Show all Counterpicker details and discussions':'Hide all Counterpicker details and discussions';
    button.setAttribute('aria-expanded',String(!counterDetailsHidden));
    button.disabled=!root.querySelector('.pick-card,.counter-post');
  }

  function ensureCounterHideAll() {
    const title = $('#counterPage .result-scroll > .section-title');
    if(!title)return;
    const actions=title.querySelector(':scope > div')||title;
    let button=actions.querySelector('.rn-counter-hide-all');
    if(!button){
      button=document.createElement('button');
      button.type='button';
      button.className='rn-counter-hide-all';
      actions.appendChild(button);
    }
    const add=actions.querySelector('#addCounterBtn');
    const groupLabel=$('#rnIncludeGroupCounterRules')?.closest('label');
    if(groupLabel&&groupLabel.parentElement!==actions)actions.appendChild(groupLabel);
    if(add&&groupLabel&&add.nextElementSibling!==groupLabel)add.insertAdjacentElement('afterend',groupLabel);
    if(groupLabel&&button.previousElementSibling!==groupLabel)groupLabel.insertAdjacentElement('afterend',button);
    if(!button.dataset.rnV1411Bound){
      button.dataset.rnV1411Bound='true';
      button.addEventListener('click',()=>{
        counterDetailsHidden=!counterDetailsHidden;
        applyCounterDetailsState();
      });
    }
    applyCounterDetailsState();
  }

  function install() {
    addStyles();
    ensureCounterHideAll();
    const counterTitle=$('#counterPage .result-scroll > .section-title');
    if(counterTitle&&!counterTitle.dataset.rnV1411Observer){
      counterTitle.dataset.rnV1411Observer='true';
      const observer=new MutationObserver(()=>{
        ensureCounterHideAll();
        applyCounterDetailsState();
      });
      observer.observe(counterTitle,{childList:true,subtree:true});
    }
    const results=$('#counterResults');
    if(results&&!results.dataset.rnV1411Observer){
      results.dataset.rnV1411Observer='true';
      const observer=new MutationObserver(()=>applyCounterDetailsState());
      observer.observe(results,{childList:true,subtree:true});
    }
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
  const boot=new MutationObserver(()=>{
    if($('#counterPage .result-scroll > .section-title'))install();
  });
  boot.observe(document.body||document.documentElement,{childList:true,subtree:true});
})();
