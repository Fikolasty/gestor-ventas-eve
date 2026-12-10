// ================= Comparativa Minera, aislada del motor del Gestor =================
/*__SDE_MINING__*/
/*__MINING__*/

// Skills runs in an isolated view and cannot modify the sales/mining CSS or formulas.
/*__SKILLS__*/


const miningGuide=document.querySelector('#mining .lunar-guide');
const miningGuideTools=document.querySelector('#mining .guide-tools');
miningGuideTools.addEventListener('click',event=>{
  const button=event.target.closest('[data-guide-view]');
  if(!button)return;
  const view=button.dataset.guideView;
  for(const tab of miningGuideTools.querySelectorAll('button')){
    tab.setAttribute('aria-pressed',String(tab===button));
  }
  miningGuide.hidden=view!=='guide';
  const tools=$('mnRoot');
  tools.hidden=view==='guide';
  tools.dataset.guideView=view;
  if(view==='guide')return;
  MineUI.showView();
  if(view==='fits')tools.querySelector('.mn-analysis-tabs [data-tab=fits]')?.click();
  if(view==='compare'&&tools.querySelector('.mn-analysis-tabs [data-tab=fits][aria-selected=true]')){
    tools.querySelector('.mn-analysis-tabs [data-tab=visual]')?.click();
  }
});
$('copy-vrd').addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText($('vrd-fit').textContent);
    $('fit-status').textContent=tx('lunar.copied');
  }catch{
    $('fit-status').textContent=tx('lunar.copyFailed');
  }
});
