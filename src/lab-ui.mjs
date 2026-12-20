import {renderAccount,renderLoadout} from "./account-review-ui.mjs?v=1.55.6";
// Sushi Station Lab: lightweight, accessible navigation and account-aware
// information panels. All imported JSON stays in memory on the user's device.
import {sushiUpgradeIconPath,sushiTierIconPath,KNOWLEDGE_CATEGORIES} from "./sushi-reference.mjs?v=1.16.6";
import {UPGRADE_SUBTABS,UPGRADE_TAB_KEY,readSubtab,rememberSubtab} from "./navigation-preferences.mjs?v=1.0.0";
import {KNOWLEDGE_SORT_OPTIONS,KNOWLEDGE_STATUS_OPTIONS,filterKnowledgeRows,knowledgeOverview,
 KNOWLEDGE_PREFERENCES_KEY,normalizeKnowledgePreferences,nextKnowledgeHeaderSort,knowledgeCheckpoint}
 from "./knowledge-view.mjs?v=1.0.2";
import {describeKnowledgeBonus,formatKnowledgeBonusValue} from "./knowledge-bonus-format.mjs?v=1.0.2";
import {initializePerfectoUI} from "./perfecto-ui.mjs?v=1.55.2";
import {initializeKnowledgeLevelingUI} from "./knowledge-leveling-ui.mjs?v=1.55.4";
import {CATALOG_SORT_OPTIONS,CATALOG_STATUS_OPTIONS,upgradeSummary,readableUpgradeDescription,upgradeDescriptionSegments,catalogHasVariableValues,filterSortCatalog,upgradeCatalogDollarValue} from "./upgrade-catalog.mjs?v=1.55.0";
import {ADVISOR_GOALS,numberText,getSushiSnapshot,getUpgradeRows,
 getKnowledgeRows,advisorUpgrades,getSushiDoublerCounts,sushiUpgradeExtraText,upgradeAffordability} from "./lab-model.mjs?v=1.19.15";
import {getSushiDashboardMetrics} from "./dashboard-metrics.mjs?v=1.55.4";
import {getProgressionAdvice,PROGRESSION_SORT_OPTIONS,PROGRESSION_FILTER_OPTIONS} from "./progression-advisor.mjs?v=1.55.0";
import {DOUBLER_FOCUS_OPTIONS,DOUBLER_SORT_OPTIONS,getDoublerPlacementPlan,getDoublerValueComparison} from "./doubler-advisor.mjs?v=1.55.0";
import {getDoublerAccountImpact} from "./doubler-stat-impact.mjs?v=1.55.0";
import {buildProgressionPurchasePlan,groupProgressionPurchases} from "./progression-roadmap.mjs?v=1.55.0";
import {parseGameQuantity} from "./progression-calibration.mjs?v=1.17.1";
import {overviewTierProgress,importAgeText} from "./overview-helpers.mjs?v=1.19.9";
import {fireplaceOverviewAdvice,formatSparkBonusPoints} from "./fireplace-advice.mjs?v=1.55.7";

const $=id=>document.getElementById(id);
const el=(tag,css="",value)=>{
 const node=document.createElement(tag);
 if(css)node.className=css;
 if(value!==undefined&&value!==null)node.textContent=String(value);
 return node;
};
const fmt=numberText;
const none="—";
function numberDisplay(value){
 return Number.isFinite(value)?fmt(value):"Unavailable";
}
function effectText(upgrade){
 if(upgrade.atMax)return "Maxed";
 if(upgrade.maxLevel===1)return "Unlock / one-time effect";
 const amount=upgrade.increment;
 if(!amount)return "See effect details";
 if(upgrade.description.includes("}x"))return "+"+fmt(amount/100)+"× factor";
 if(upgrade.description.includes("%"))return "+"+fmt(amount)+"% per level";
 return "+"+fmt(amount)+" per level (raw)";
}
function upgradeLabel(u){return "#"+u.shop+" · "+u.name;}
function doublerIcon(className="lab-catalog-doubler-icon"){
 const img=el("img",className);
 img.src="assets/upgrade_doubler.png?v=1.12.4";img.alt="";img.loading="lazy";
 img.width=24;img.height=17;return img;
}

function addText(container,className,text){
 container.append(el("p",className,text));
}
function openButton(name,target){
 const button=el("button","lab-link-card",name);
 button.type="button";button.addEventListener("click",()=>setTab(target));
 return button;
}
let setTab=()=>{};
export function initializeSushiLab(getSave){
 let mainTab="overview",upgradeTab=readSubtab(UPGRADE_TAB_KEY,UPGRADE_SUBTABS,"catalog"),goal="bucks",doublerGoals=["knowledge"];
 let doublerHideDoubled=false,doublerMenuOpen=false,doublerSort="best";
 let advisorSort="recommended",advisorFilter="all",advisorVisibleCount="all",purchaseView="list";
 let catalogSort="shop",catalogCategory="all",catalogStatus="all";
 let knowledgeCategory="all",knowledgeSort="tier";
 let knowledgePreferences=normalizeKnowledgePreferences(null);
 try{
  knowledgePreferences=normalizeKnowledgePreferences(
   JSON.parse(window.localStorage.getItem(KNOWLEDGE_PREFERENCES_KEY)||"null"));
 }catch{/* Storage may be disabled in private browsing. Keep the controls usable. */}
 knowledgeCategory=knowledgePreferences.category;
 knowledgeSort=knowledgePreferences.sort;
 const rememberKnowledgePreferences=()=>{
  try{
   window.localStorage.setItem(KNOWLEDGE_PREFERENCES_KEY,JSON.stringify({
    search:$("labKnowledgeSearch").value,
    category:knowledgeCategory,status:knowledgeStatusInput.value,sort:knowledgeSort
   }));
  }catch{/* No persistent storage available: session-only behavior. */}
 };
 let importedAt=null;
 const missingListExpanded={labMissingPerfectos:false,labMissingTiers:false};
 const expandedUpgradeDetails=new Set();
 const save=()=>getSave();
 const tabs=["overview","planners","upgrades","knowledge"];
 const hasImportedSave=()=>Boolean(save());
 const syncNavigationAccess=()=>{
  const unlocked=hasImportedSave();
  for(const id of tabs){
   if(id==="overview")continue;
   const button=document.querySelector('[data-lab-target="'+id+'"]');
   button.disabled=!unlocked;
   button.setAttribute("aria-disabled",String(!unlocked));
   button.classList.toggle("is-locked",!unlocked);
   if(unlocked){
    button.removeAttribute("title");
    button.removeAttribute("aria-describedby");
   }else{
    button.title="Import a Sushi Station JSON save in Overview to unlock";
    button.setAttribute("aria-describedby","labNavigationHint");
   }
  }
  $("labNavigationHint")?.classList.toggle("hidden",unlocked);
  if(!unlocked&&mainTab!=="overview")setTab("overview");
 };
 setTab=(target)=>{
  if(!tabs.includes(target)||(!hasImportedSave()&&target!=="overview"))return;
  mainTab=target;
  for(const id of tabs){
   const page=$("lab-"+id);
   const button=document.querySelector('[data-lab-target="'+id+'"]');
   page.classList.toggle("hidden",id!==target);
   page.setAttribute("aria-hidden",String(id!==target));
   button.setAttribute("aria-selected",String(id===target));
   button.tabIndex=id===target?0:-1;
  }
  // Navigation doesn't reset the imported file or discard an optimizer replay.
  window.scrollTo({top:0,behavior:"auto"});
 };
 for(const button of document.querySelectorAll("[data-lab-target]")){
  button.addEventListener("click",()=>setTab(button.dataset.labTarget));
  button.addEventListener("keydown",event=>{
   if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
   event.preventDefault();
   const available=tabs.filter(id=>id==="overview"||hasImportedSave());
   const i=available.indexOf(button.dataset.labTarget);
   if(i<0)return;
   const target=available[(i+(event.key==="ArrowRight"?1:available.length-1))%available.length];
   document.querySelector('[data-lab-target="'+target+'"]').focus();
   setTab(target);
  });
 }
 for(const button of document.querySelectorAll("[data-lab-open]")){
  button.addEventListener("click",()=>setTab(button.dataset.labOpen));
 }
 function setUpgradeTab(name){
  if(!UPGRADE_SUBTABS.includes(name))return;
  upgradeTab=name;
  rememberSubtab(UPGRADE_TAB_KEY,name,UPGRADE_SUBTABS);
  for(const choice of UPGRADE_SUBTABS){
   const pane=$("lab-upgrade-"+choice);
   const nav=document.querySelector('[data-upgrade-target="'+choice+'"]');
   pane.classList.toggle("hidden",choice!==name);
   pane.setAttribute("aria-hidden",String(choice!==name));
   nav.setAttribute("aria-selected",String(choice===name));
  }
 }
 for(const nav of document.querySelectorAll("[data-upgrade-target]")){
  nav.addEventListener("click",()=>setUpgradeTab(nav.dataset.upgradeTarget));
 }
 const goalInput=$("labAdvisorGoal");
 for(const entry of ADVISOR_GOALS)goalInput.append(new Option(entry.name,entry.id));
 goalInput.value=goal;
 goalInput.addEventListener("change",()=>{goal=goalInput.value;renderAdvisor();});
 const doublerTags=$("labDoublerTags"),doublerAdd=$("labDoublerAddCategory");
 const doublerMenu=$("labDoublerCategoryMenu"),doublerHideInput=$("labDoublerHideDoubled");
 const doublerSortInput=$("labDoublerSort");
 $("ppGrid")?.addEventListener("change",()=>{renderDoubler();});
 for(const item of DOUBLER_SORT_OPTIONS)doublerSortInput.append(new Option(item.label,item.value));
 doublerSortInput.value=doublerSort;
 doublerSortInput.addEventListener("change",()=>{doublerSort=doublerSortInput.value;renderDoubler();});
 function renderDoublerTags(){
  doublerTags.replaceChildren();doublerMenu.replaceChildren();
  for(const id of doublerGoals){
   const option=DOUBLER_FOCUS_OPTIONS.find(x=>x.value===id);
   if(!option)continue;
   const tag=el("button","lab-doubler-tag");
   tag.type="button";tag.setAttribute("aria-label","Remove "+option.label+" category");
   tag.append(el("span","",option.label));
   const close=el("span","lab-doubler-tag-x","×");close.setAttribute("aria-hidden","true");
   tag.append(close);
   tag.addEventListener("click",()=>{
    doublerGoals=doublerGoals.filter(value=>value!==id);
    doublerMenuOpen=false;renderDoubler();
   });
   doublerTags.append(tag);
  }
  for(const option of DOUBLER_FOCUS_OPTIONS.filter(o=>!doublerGoals.includes(o.value))){
   const button=el("button","lab-doubler-menu-option",option.label);
   button.type="button";
   button.addEventListener("click",()=>{
    doublerGoals=[...doublerGoals,option.value];
    doublerMenuOpen=false;renderDoubler();doublerAdd.focus();
   });
   doublerMenu.append(button);
  }
  doublerAdd.disabled=doublerMenu.children.length===0;
  if(doublerAdd.disabled)doublerMenuOpen=false;
  doublerMenu.classList.toggle("hidden",!doublerMenuOpen);
  doublerAdd.setAttribute("aria-expanded",String(doublerMenuOpen));
 }
 doublerAdd.addEventListener("click",()=>{
  doublerMenuOpen=!doublerMenuOpen;renderDoublerTags();
  if(doublerMenuOpen)doublerMenu.querySelector("button")?.focus();
 });
 doublerHideInput.addEventListener("change",()=>{
  doublerHideDoubled=doublerHideInput.checked;renderDoubler();
 });
 document.addEventListener("click",event=>{
  if(doublerMenuOpen&&!event.target.closest(".lab-doubler-add-wrap")){
   doublerMenuOpen=false;renderDoublerTags();
  }
 });
 document.addEventListener("keydown",event=>{
  if(doublerMenuOpen&&event.key==="Escape"){
   doublerMenuOpen=false;renderDoublerTags();doublerAdd.focus();
  }
 });
 const advisorSortInput=$("labAdvisorSort"),advisorFilterInput=$("labAdvisorFilter");
 const advisorMaxedInput=$("labAdvisorShowMaxed");
 const advisorVisibleInput=$("labAdvisorVisibleCount");
 advisorVisibleInput.addEventListener("change",()=>{
  advisorVisibleCount=advisorVisibleInput.value;renderAdvisor();
 });
 for(const item of PROGRESSION_SORT_OPTIONS)advisorSortInput.append(new Option(item.label,item.value));
 for(const item of PROGRESSION_FILTER_OPTIONS)advisorFilterInput.append(new Option(item.label,item.value));
 advisorSortInput.value=advisorSort;advisorFilterInput.value=advisorFilter;
 advisorSortInput.addEventListener("change",()=>{advisorSort=advisorSortInput.value;renderAdvisor();});
 advisorFilterInput.addEventListener("change",()=>{advisorFilter=advisorFilterInput.value;renderAdvisor();});
 advisorMaxedInput.addEventListener("change",renderAdvisor);
 const purchasesInput=$("labAdvisorPurchaseCount");
 const customInput=$("labAdvisorCustomPurchases");
 const customLabel=$("labAdvisorCustomCountLabel");
 const updatePurchaseOptions=()=>{
  customLabel.classList.toggle("hidden",purchasesInput.value!=="custom");
  renderAdvisor();
 };
 purchasesInput.addEventListener("change",updatePurchaseOptions);
 customInput.addEventListener("input",()=>{
  if(purchasesInput.value==="custom"&&customInput.value!=="")renderAdvisor();
 });
 customInput.addEventListener("change",()=>{
  const n=Math.max(1,Math.min(500,Math.trunc(Number(customInput.value)||1)));
  customInput.value=String(n);
  if(purchasesInput.value==="custom")renderAdvisor();
 });
 // An older cached HTML shell may not contain the newer result panel.
 // Restore optional advisor mounts instead of treating a valid import as bad JSON.
 function ensureAdvisorResultMount(id,className){
  const existing=$(id);
  if(existing)return existing;
  const panel=$("lab-upgrade-advisor");
  if(!panel)throw new Error("Progression Advisor panel is missing");
  const node=el("div",className);
  node.id=id;
  const before=$("labAdvisorRoadmap")||$("labAdvisorResults");
  panel.insertBefore(node,before||null);
  return node;
 }
 const viewCardsButton=$("labAdvisorViewCards"),viewListButton=$("labAdvisorViewList");
 function setPurchaseView(view){
  purchaseView=view;
  for(const [name,button] of [["cards",viewCardsButton],["list",viewListButton]]){
   const selected=name===view;
   button.classList.toggle("selected",selected);
   button.setAttribute("aria-pressed",String(selected));
  }
  const steps=$("labAdvisorPurchaseSteps");
  if(steps){
   steps.classList.toggle("lab-advisor-view-cards",view==="cards");
   steps.classList.toggle("lab-advisor-view-list",view==="list");
   steps.querySelectorAll(".lab-advisor-step-details").forEach(detail=>{
    detail.open=view==="cards";
   });
  }
 }
 viewCardsButton.addEventListener("click",()=>setPurchaseView("cards"));
 viewListButton.addEventListener("click",()=>setPurchaseView("list"));
 setPurchaseView("list");
 const measuredInputs={
  bucks:$("labAdvisorMeasuredBucks"),fuel:$("labAdvisorMeasuredFuel"),
  capacity:$("labAdvisorMeasuredCapacity")
 };
 for(const input of Object.values(measuredInputs))
  input.addEventListener("change",()=>{renderAdvisor();renderDoubler();});

 const categoryInput=$("labUpgradeCategory");
 const statusInput=$("labUpgradeStatus");
 const sortInput=$("labUpgradeSort");
 const hideMaxedInput=$("labHideMaxed");
 for(const entry of [...ADVISOR_GOALS,{id:"other",name:"Other / utility"}]){
  categoryInput.append(new Option(entry.name,entry.id));
 }
 for(const entry of CATALOG_STATUS_OPTIONS){
  const option=new Option(entry.label,entry.value);
  option.dataset.requiresSave=String(!!entry.requiresSave);
  statusInput.append(option);
 }
 for(const entry of CATALOG_SORT_OPTIONS){
  const option=new Option(entry.label,entry.value);
  option.dataset.requiresSave=String(!!entry.requiresSave);
  sortInput.append(option);
 }
 $("labUpgradeSearch").addEventListener("input",renderCatalog);
 categoryInput.addEventListener("change",()=>{catalogCategory=categoryInput.value;renderCatalog();});
 statusInput.addEventListener("change",()=>{catalogStatus=statusInput.value;renderCatalog();});
 sortInput.addEventListener("change",()=>{catalogSort=sortInput.value;renderCatalog();});
 hideMaxedInput.addEventListener("change",renderCatalog);
 for(const button of document.querySelectorAll("[data-catalog-sort]")){
  button.addEventListener("click",()=>{
   const first=button.dataset.catalogSort,second=button.dataset.catalogSortReverse||"shop";
   catalogSort=catalogSort===first?second:first;
   sortInput.value=catalogSort;
   renderCatalog();
  });
 }
 const knowledgeCategoryInput=$("labKnowledgeCategory");
 const knowledgeSortInput=$("labKnowledgeSort");
 const knowledgeStatusInput=$("labKnowledgeStatus");
 knowledgeCategoryInput.append(new Option("All effects","all"));
 for(const [id,name] of KNOWLEDGE_CATEGORIES.entries())
  knowledgeCategoryInput.append(new Option(name,String(id)));
 for(const option of KNOWLEDGE_SORT_OPTIONS)
  knowledgeSortInput.append(new Option(option.label,option.value));
 for(const option of KNOWLEDGE_STATUS_OPTIONS)
  knowledgeStatusInput.append(new Option(option.label,option.value));
 knowledgeCategoryInput.value=knowledgeCategory;
 knowledgeSortInput.value=knowledgeSort;
 knowledgeStatusInput.value=knowledgePreferences.status;
 $("labKnowledgeSearch").value=knowledgePreferences.search;
 $("labKnowledgeSearch").addEventListener("input",()=>{
  rememberKnowledgePreferences();renderKnowledge();
 });
 knowledgeCategoryInput.addEventListener("change",()=>{
  knowledgeCategory=knowledgeCategoryInput.value;rememberKnowledgePreferences();renderKnowledge();
 });
 knowledgeSortInput.addEventListener("change",()=>{
  knowledgeSort=knowledgeSortInput.value;rememberKnowledgePreferences();renderKnowledge();
 });
 knowledgeStatusInput.addEventListener("change",()=>{
  rememberKnowledgePreferences();renderKnowledge();
 });
 for(const button of document.querySelectorAll("[data-knowledge-sort]")){
  button.addEventListener("click",()=>{
   knowledgeSort=nextKnowledgeHeaderSort(knowledgeSort,button.dataset.knowledgeSort,
    button.dataset.knowledgeReverse);
   knowledgeSortInput.value=knowledgeSort;
   rememberKnowledgePreferences();
   renderKnowledge();
  });
 }

 function sushiArtwork(tier){
  const frame=el("span","lab-sushi-art-frame");
  frame.append(el("span","lab-sushi-fallback","T"+tier));
  if(Number.isInteger(tier)&&tier>=1&&tier<=64){
   const img=el("img","lab-sushi-icon");
   img.src=sushiTierIconPath(tier);
   img.alt="";
   img.loading="lazy";
   img.onerror=()=>img.remove();
   frame.append(img);
  }
  return frame;
 }
 const missingPreviewCount=6;
 for(const id of ["labMissingPerfectos","labMissingTiers"]){
  $(id+"Toggle").addEventListener("click",()=>{
   missingListExpanded[id]=!missingListExpanded[id];
   renderOverview();
  });
 }
 function renderMissingCards(id,list,empty,trackerAvailable=true){
  const host=$(id),toggle=$(id+"Toggle"),count=$(id+"Count");
  host.replaceChildren();
  const hasSave=!!save();
  count.textContent=hasSave&&trackerAvailable?"("+list.length+")":"";
  const canExpand=hasSave&&trackerAvailable&&list.length>missingPreviewCount;
  toggle.classList.toggle("hidden",!canExpand);
  toggle.setAttribute("aria-expanded",String(canExpand&&missingListExpanded[id]));
  toggle.textContent=missingListExpanded[id]?"Show fewer":"Show all ("+list.length+")";
  if(!hasSave){addText(host,"hint lab-empty-state","Import a save to see these tiers.");return;}
  if(!trackerAvailable){
   addText(host,"hint lab-empty-state","Sushi discovery tracker is unavailable in this save.");
   return;
  }
  if(list.length===0){addText(host,"hint lab-empty-state",empty);return;}
  const visible=missingListExpanded[id]?list:list.slice(0,missingPreviewCount);
  for(const k of visible){
   const tile=el("div","lab-sushi-card"),caption=el("span","lab-sushi-card-copy");
   caption.append(el("strong","","T"+k.tier),el("span","",k.name));
   tile.append(sushiArtwork(k.tier),caption);
   tile.title="Tier "+k.tier+" · "+k.name;
   host.append(tile);
  }
 }
 function renderShakerCards(stats){
  const box=$("labShakerCards");box.replaceChildren();
  const list=[
   {name:"Salt Shaker",initial:"S",desc:"Tier-up shaker",upgradeId:17},
   {name:"Pepper Shaker",initial:"P",desc:"Perfecto shaker",upgradeId:18},
   {name:"Saffron Shaker",initial:"F",desc:"Bucks shaker",upgradeId:19}
  ];
  for(let i=0;i<list.length;i++){
   const info=list[i],card=el("div","lab-shaker-card");
   const icon=el("span","lab-shaker-icon");
   icon.setAttribute("aria-hidden","true");
   const art=el("img","lab-shaker-image");
   art.src="assets/shakers/"+encodeURIComponent(info.name+".png");
   art.alt="";
   art.loading="lazy";
   art.onerror=()=>{art.remove();icon.textContent=info.initial;};
   icon.append(art);
   const label=el("span","lab-shaker-copy");
   label.append(el("strong","",info.name),el("span","",info.desc));
   const count=el("div","lab-shaker-count");
   const useRow=el("div","lab-shaker-usage-row");
   const countValue=el("strong","lab-shaker-count-value",stats?fmt(stats.shakers[i]):"—");
   useRow.append(countValue);
   if(stats){
    const unlocked=Number(stats.levels?.[info.upgradeId]??0)>0;
    const daily=stats.shakerDaily;
    const rate=el("span","lab-shaker-daily",
     !unlocked?"Locked":daily?.known?"+"+daily.total+"/day":"+1/day base");
    if(!unlocked)rate.classList.add("is-locked");
    rate.title=!unlocked?"Unlock this shaker in Sushi Station upgrades":
     daily?.known?"Daily uses: 1 base + "+daily.bonus+
      " from Shakin' It Research (Lv "+daily.bonus+").":
      "Base +1 use/day. Import Research grid data to determine additional daily uses.";
    useRow.append(rate);
   }
   count.append(useRow,el("span","lab-shaker-count-caption",stats?"Available":"Import save"));
   card.append(icon,label,count);
   box.append(card);
  }
 }
 function renderOverview(){
  const data=save(),stats=data?getSushiSnapshot(data):null,host=$("labOverviewStats");
  const entries=getKnowledgeRows(data);
  // Do not mistake missing/incomplete Sushi[5] data for 64 undiscovered tiers.
  const hasTracker=!!stats&&Array.isArray(data.sushi?.[5])&&
   data.sushi[5].length>=entries.length;
  const progress=hasTracker?overviewTierProgress(entries):null;
  host.replaceChildren();
  const values=stats?[
   ["Unlocked slots",stats.unlocked+" / 100"],
   ["Sushi on board",stats.occupied],
   ["Highest on board",stats.highest?"T"+stats.highest+" ×"+stats.highestCopies:"—"],
   ["Highest Sushi Discovered",progress?.highestDiscovered?
    progress.highestDiscovered+" / "+progress.total:"—"],
   ["Total Perfectos",progress?progress.perfectos+" / "+progress.total:"—"],
   ["Knowledge levels",fmt(stats.totalKnowledge)],
   ["Upgrade levels",fmt(stats.totalUpgrades)],
   ["Best in-game combo",fmt(stats.bestCombo)]
  ]:[
   ["Unlocked slots","—"],["Sushi on board","—"],
   ["Highest on board","—"],["Highest Sushi Discovered","—"],
   ["Total Perfectos","—"],["Knowledge levels","—"],
   ["Upgrade levels","—"],["Best in-game combo","—"]
  ];
  for(const [label,value] of values){
   const card=el("div","lab-stat");
   card.append(el("span","lab-stat-label",label),el("strong","lab-stat-value",value));
   host.append(card);
  }
  const production=$("labProductionStats");
  production.replaceChildren();
  const productStats=getSushiDashboardMetrics(data);
  const statValue=n=>Number.isFinite(n)?fmt(n):"Unavailable";
  const percentValue=n=>Number.isFinite(n)?fmt(n)+"%":"Unavailable";
  const productionRows=[
   ["Bucks / hour",statValue(productStats?.bucksRate),"Modeled passive Bucks; may differ from Toolbox and in-game rates."],
   ["Fuel / hour",statValue(productStats?.fuelRate),"Estimated passive generation. Some external modifiers are not included."],
   ["Maximum Fuel",statValue(productStats?.fuelCapacity),"Estimated maximum capacity; external event bonuses may be missing."],
   ["Cooking: at least +1 tier",percentValue(productStats?.chanceAtLeastOne),
    "Modeled from Quality Freshness and Knowledge bonus; chance above 100% is assumed to roll over."],
   ["Cooking: at least +2 tiers",percentValue(productStats?.chanceAtLeastTwo),
    "Modeled rollover of the cooking tier-up bonus; does not include Copper Firelighter's separate 1% replacement effect."]
  ];
  for(const [label,value,description] of productionRows){
   const card=el("div","lab-production-stat");
   card.title=description;
   card.append(el("span","lab-stat-label",label),
    el("strong","lab-stat-value",value));
   production.append(card);
  }
  renderShakerCards(stats);
  const fireAdvice=fireplaceOverviewAdvice(data);
  const fireBox=$("overviewFireplaceAdvice");
  fireBox.classList.toggle("hidden",!fireAdvice);
  if(fireAdvice){
   $("overviewFireplaceAdviceHeading").textContent=fireAdvice.heading;
   $("overviewFireplaceAdviceSummary").textContent=fireAdvice.summary;
   const icon=$("overviewFireplaceAdviceIcon");
   if(!icon.getAttribute("src")){
    const src=sushiUpgradeIconPath(25);
    if(src)icon.src=src;
    else icon.classList.add("hidden");
   }
   const gains=$("overviewFireplaceAdviceGains");
   fireBox.append($("overviewFireplaceAdviceNote"));
   gains.replaceChildren();
   const available=!!fireAdvice.scenarios;
   gains.classList.toggle("hidden",!available);
   $("overviewFireplaceAdviceNote").classList.toggle("hidden",!available);
   if(available){
    const guidance=el("div","spark-guidance");
    for(const [title,copy] of [["Active",fireAdvice.active],["Idle",fireAdvice.idle]]){
     const line=el("p");
     line.append(el("strong","",title+"  "),copy);
     guidance.append(line);
    }
    const toolbar=el("div","spark-tools"),rate=el("input"),label=el("label","","Research time credited ");
    rate.type="range";rate.min="0";rate.max="100";rate.value="100";
    const value=el("span");
    label.append(rate,value);
    toolbar.append(el("strong","","Projected Spark gains"),label);
    const cards=el("div","spark-cards");
    const seconds=f=>{
     if(f?.seconds==null)return "";
     const t=f.seconds;
     return " · "+Number((t>=3600?t/3600:t>=60?t/60:t).toPrecision(3))+(t>=3600?"h":t>=60?"m":"s")+" refill";
    };
    const baseline=fireAdvice.current;
    const now=el("p","",baseline?"Current estimate · "+fmt(baseline.hour)+" Fuel/hr"+seconds(baseline):"Fuel estimate unavailable");
    const draw=advice=>{
     value.textContent=rate.value+"%";
     rate.setAttribute("aria-valuetext",value.textContent);
     cards.replaceChildren();
     for(const row of advice.scenarios){
      const current=row.count===advice.purple;
      const card=el("div","spark-card"+(current?" is-current":""));
      card.append(el("strong","",row.count+" Purple"+(current?" · Current":"")));
      row.gains.forEach((gain,i)=>{
       const line=el("div","spark-pair");
       line.append(el("span","",["24 hrs","7 days","30 days"][i]),el("b","","+"+formatSparkBonusPoints(gain)+" pp"));
       card.append(line);
      });
      if(row.blocked){
       card.append(el("p","",advice.board?"Requires replacing other colors. Fuel cost excluded.":"Board unavailable"));
      }else{
       const delta=row.change;
       const cost=el("p","spark-cost",delta==null?"Fuel unavailable":(delta>0?"+":"")+delta.toFixed(2)+"% Fuel/hr"+seconds(row.fuel));
       card.append(cost);
       if(row.columns.length)card.append(el("p","",(row.count>advice.purple?"To Purple":"To Charcoal")+" · "+row.columns.join(", ")));
      }
      cards.append(card);
     }
    };
    rate.addEventListener("input",()=>draw(fireplaceOverviewAdvice(data,Number(rate.value))));
    draw(fireAdvice);
    const compare=el("details","spark-compare");
    compare.append(el("summary","","Compare Purple layouts and Fuel costs"),toolbar,el("p","","Use 100% for active play or set your Research AFK rate for idle time."),cards,$("overviewFireplaceAdviceNote"));
    gains.append(guidance,now,compare);
   }
  }
  renderMissingCards("labMissingPerfectos",entries.filter(x=>x.discovered&&!x.perfecto),
   "All discovered sushi have Perfecto.",hasTracker);
  renderMissingCards("labMissingTiers",entries.filter(x=>!x.discovered),
   "Every sushi tier has been discovered.",hasTracker);
  return productStats;
 }
 function upgradeArtwork(u){
  const img=el("img","lab-upgrade-icon");
  img.alt="";
  img.loading="lazy";
  img.decoding="async";
  const path=sushiUpgradeIconPath(u.id);
  if(path)img.src=path;
  img.onerror=()=>img.remove();
  return img;
 }
 function renderCatalog(){
  const s=save(),hasSave=!!s;
  const balance=hasSave?getSushiSnapshot(s).bucks:null;
  hideMaxedInput.disabled=!hasSave;
  for(const select of [statusInput,sortInput]){
   for(const option of select.options)option.disabled=option.dataset.requiresSave==="true"&&!hasSave;
  }
  if(!hasSave){
   if(CATALOG_STATUS_OPTIONS.some(x=>x.value===catalogStatus&&x.requiresSave))catalogStatus="all";
   if(CATALOG_SORT_OPTIONS.some(x=>x.value===catalogSort&&x.requiresSave))catalogSort="shop";
   statusInput.value=catalogStatus;sortInput.value=catalogSort;
  }
  const rows=filterSortCatalog(getUpgradeRows(s),{
   query:$("labUpgradeSearch").value,category:catalogCategory,status:catalogStatus,sort:catalogSort,hasSave,
   hideMaxed:hideMaxedInput.checked
  });
  const body=$("labUpgradeRows");body.replaceChildren();
  $("labUpgradeCount").textContent=rows.length+" / 46 upgrades";
  const doublerCounts=getSushiDoublerCounts(s);
  const doublerHost=$("labDoublerCount");
  doublerHost.replaceChildren();
  if(!s){
   doublerHost.textContent="Import a save to track your Sushi Doublers";
   doublerHost.title="";
  }else{
   const assigned=doublerCounts.used===null?"Unknown":fmt(doublerCounts.used);
   const available=doublerCounts.available===null?"Unknown":
    (doublerCounts.exact?fmt(doublerCounts.available):"≥"+fmt(doublerCounts.available));
   const countLabel=el("strong","","Sushi Doublers");
   const parts=el("span","","Assigned: "+assigned+" · Available: "+available);
   doublerHost.append(doublerIcon(),countLabel,parts);
   doublerHost.title=doublerCounts.exact?
    "Exact owned and available Sushi Doublers from imported account summary.":
    doublerCounts.baseOwned===null?
     "Assigned placements come from Spelunk[52]. Owned and free counts require Menagerie data.":
     "Available is a guaranteed minimum based on Menagerie boost levels only. Bundles or companions can add more.";
  }
  for(const header of [
   {key:"name",sorts:["name-asc","name-desc"]},
   {key:"level",sorts:["level-asc","level-desc"]},
   {key:"cost",sorts:["cost-asc","cost-desc"]},
   {key:"doubler",sorts:["doubled-first"]}
  ]){
   const th=document.querySelector('[data-catalog-column="'+header.key+'"]');
   const active=header.sorts.includes(catalogSort);
   const descending=catalogSort.endsWith("-desc")||catalogSort==="doubled-first";
   th.setAttribute("aria-sort",active?(descending?"descending":"ascending"):"none");
   th.querySelector(".lab-sort-indicator").textContent=active?(descending?" ↓":" ↑"):" ↕";
   th.querySelector(".lab-sort-header").disabled=!hasSave&&header.key!=="name";
  }
  $("labUpgradeEmpty").classList.toggle("hidden",rows.length!==0);
  for(const u of rows){
   const tr=el("tr"),name=el("td","lab-upgrade-name");
   if(hasSave&&u.doubled)tr.classList.add("lab-catalog-doubled");
   const details=el("details","lab-catalog-detail");
   details.open=expandedUpgradeDetails.has(u.id);
   const summary=el("summary","lab-catalog-summary");
   summary.addEventListener("click",()=>{
    if(details.open)expandedUpgradeDetails.delete(u.id);
    else expandedUpgradeDetails.add(u.id);
   });
   const identity=el("span","lab-upgrade-identity");
   const copy=el("span","lab-upgrade-copy");
   copy.append(el("strong","lab-catalog-upgrade-title",upgradeLabel(u)),
    el("span","lab-upgrade-summary",upgradeSummary(u)),
    el("span","lab-catalog-more","Details"));
   identity.append(upgradeArtwork(u),copy);
   summary.append(identity);
   const full=el("p","lab-catalog-description");
   const extra=upgradeCatalogDollarValue(u,s);
   for(const part of upgradeDescriptionSegments(u.description,u,hasSave,extra)){
    if(part.kind==="text")full.append(document.createTextNode(part.text));
    else full.append(el("span",part.kind==="calculated"?"lab-catalog-known-value":
     part.kind==="estimated"?"lab-catalog-estimated-value":"lab-catalog-unknown-value",part.text));
   }
   details.append(summary,full);
   if(extra?.estimated)details.append(el("p","lab-catalog-variable-note",
    "Modeled from available game data; external bonuses can change the exact rate or capacity."));
   if(catalogHasVariableValues(u.description,u,hasSave,extra)){
    details.append(el("p","lab-catalog-variable-note",hasSave?
     "This effect could not be verified from the imported data. Other highlighted values come from your account levels.":
     "Import your save to calculate level-based bonuses; some in-game values may remain unavailable."));
   }
   name.append(details);
   const levelCell=el("td","lab-catalog-level");
   if(u.maxLevel===0)levelCell.textContent="Unavailable";
   else if(!hasSave)levelCell.textContent="Import save";
   else{
    const levelDisplay=el("span","lab-level-value");
    levelDisplay.append(el("strong","",fmt(u.level)),el("span",""," / "+fmt(u.maxLevel)));
    levelCell.append(levelDisplay);
   }
   const costCell=el("td","lab-catalog-cost");
   if(!hasSave||u.maxLevel===0||u.atMax){
    costCell.textContent=!hasSave?"Import save":u.maxLevel===0?"Unavailable":"Maxed";
   }else{
    const cost=u.estimatedNextCost;
    const status=upgradeAffordability(u,balance);
    const ratio=el("div","lab-catalog-cost-ratio");
    ratio.append(el("span","lab-catalog-wallet",numberDisplay(balance)),
      el("span","lab-catalog-slash","/"),
      el("strong","lab-catalog-next-price",numberDisplay(cost)));
    ratio.title="Current Sushi Bucks / Next upgrade cost";
    const label=status==="affordable"?"Enough Bucks":
      status==="unaffordable"?"Not enough Bucks":
      status==="uncertain"?"Price may be lower":"Price unavailable";
    costCell.classList.add("lab-cost-"+status);
    costCell.append(ratio);
    const detail=u.costBreakdown;
    const precise=value=>Number.isFinite(value)?value.toExponential(12).replace(/e\+?/i,"E"):"Unavailable";
    costCell.title="Current Sushi Bucks: "+precise(balance)+"\nNext cost: "+precise(cost)+"\n"+
      "Base cost: "+precise(u.baseNextCost)+"\n"+
      detail.sources.map(source=>source.name+": "+(source.known?
        numberDisplay(source.percent)+"% bonus ("+numberDisplay(source.factor)+"× cost)":"Not available in imported save")).join("\n")+
      (detail.complete?"\nAll four price factors included.":"\nMissing factors may reduce the price further.");
    costCell.setAttribute("aria-label","Current Bucks "+numberDisplay(balance)+
      ", next upgrade cost "+numberDisplay(cost)+", "+label);
   }
   const effect=u.maxLevel===0?"—":hasSave?effectText(u):"Per-level "+fmt(u.perLevel)+" (base)";
   const gainCell=el("td","lab-catalog-gain");
   gainCell.append(el("span","lab-catalog-gain-main",effect));
   // For percentage/flat boosts the current total is rawBonus. A one-time
   // unlock has no meaningful scalar total to show.
   const hasPct=u.description.includes("{%");
   const hasFlat=u.description.includes("{")&&!hasPct;
   const hasMultiplier=u.description.includes("}x");
   if(hasSave&&!u.atMax&&u.maxLevel>1&&Number.isFinite(u.rawBonus)&&Number.isFinite(u.increment)&&
      (hasPct||hasFlat||hasMultiplier)){
    const formatValue=value=>hasMultiplier?fmt(1+value/100)+"×":
      (hasPct?"+":"")+fmt(value)+(hasPct?"%":"");
    const hint=el("span","lab-catalog-gain-hint");
    hint.append(el("span","","Total: "+formatValue(u.rawBonus)+" → "),
      el("strong","",formatValue(u.rawBonus+u.increment)));
    hint.title="Current total upgrade effect compared with buying one more level. Unrelated game multipliers are not included.";
    gainCell.append(hint);
   }
   const doublerCell=el("td","lab-catalog-doubler-cell");
   const label=u.doubled?"×2 Active":u.doublerEligible?"Eligible":"—";
   const badge=el("span",u.doubled?"lab-doubler-on":u.doublerEligible?"lab-doubler-eligible":"",label);
   if(hasSave&&u.doubled)badge.prepend(doublerIcon());
   doublerCell.append(badge);
   for(const c of [name,levelCell,costCell,gainCell,doublerCell])tr.append(c);
   body.append(tr);
  }
 }

 function resultCard(u,mode){
  const item=el("article","lab-result-card");
  const header=el("div","lab-result-head");
  const identity=el("span","lab-upgrade-identity");
  identity.append(upgradeArtwork(u),el("strong","",upgradeLabel(u)));
  header.append(identity,
    el("span","lab-mini-badge",u.atMax?"Maxed":u.doubled?"Doubled":"Lv "+fmt(u.level)));
  item.append(header,el("p","lab-result-desc",u.description||"No effect details available."));
  if(mode==="advisor"){
   addText(item,"lab-result-meta",
    "Next change: "+effectText(u)+" · "+(u.atMax?"Max level": "Estimated base cost "+numberDisplay(u.baseNextCost)));
  }else{
   addText(item,"lab-result-meta",u.doubled?
    "Currently doubled · current raw effect "+fmt(u.rawBonus):
    "Doubler would add "+fmt(u.level*u.perLevel)+" raw effect units at your current level");
  }
  return item;
 }
 function advisorBadge(u){
  if(u.atMax)return ["Maxed","lab-advisor-badge-muted"];
  if(u.affordability==="affordable")return ["Can buy now","lab-advisor-badge-success"];
  if(u.affordability==="unaffordable")return ["Save more Bucks","lab-advisor-badge-danger"];
  if(u.affordability==="uncertain")return ["Price uncertain","lab-advisor-badge-uncertain"];
  if(u.bucks===null)return ["Balance unavailable","lab-advisor-badge-muted"];
  return ["Cost unknown","lab-advisor-badge-muted"];
 }
 function advisorPrice(u){
  return u.costKnown?numberDisplay(u.estimatedNextCost):"Unavailable";
 }
 function advisorShortfall(u){
  if(u.atMax)return "Already maxed";
  if(u.affordability==="affordable")return "Enough Bucks to purchase";
  if(u.missing===null)return u.bucks===null?"Sushi Bucks balance unavailable":"Price information incomplete";
  if(u.affordability==="uncertain")
   return "Up to "+numberDisplay(u.missing)+" more Bucks at this estimate";
  return numberDisplay(u.missing)+" more Bucks needed";
 }
 function advisorIdentity(u){
  const identity=el("div","lab-advisor-identity");
  identity.append(upgradeArtwork(u));
  const copy=el("div","lab-advisor-identity-copy");
  copy.append(el("strong","",upgradeLabel(u)),
   el("span","","Lv "+fmt(u.level)+" → "+fmt(u.level+(u.atMax?0:1))+
    (u.doubled?" · Doubled":"")));
  identity.append(copy);
  return identity;
 }
 function advisorDetail(u,featured=false,rank=null){
  // Both the featured recommendation and alternative choices use the
  // same catalog-like row structure. Avoid nesting cards inside cards.
  const item=el("article",featured?"lab-advisor-feature-row":"lab-advisor-rank-row");
  // Use an identical grid for the featured row and the comparison table.
  // The star occupies the same column as alternative row numbers.
  item.append(el("span","lab-advisor-row-number"+(featured?" is-featured":""),featured?"★":String(rank??"—")));
  const identity=advisorIdentity(u);
  if(featured)identity.classList.add("is-featured");
  item.append(identity);
  const benefit=el("div","lab-advisor-row-benefit");
  benefit.append(el("strong","",u.impactText));
  if(featured&&u.impactBefore&&u.impactAfter&&u.impactRankable)
   benefit.append(el("small","",u.impactBefore+" → "+u.impactAfter));
  item.append(benefit);
  const price=el("div","lab-advisor-row-price");
  price.append(el("strong","",u.atMax?"Maxed":advisorPrice(u)+" Bucks"));
  if(!u.exactCost&&!u.atMax)price.append(el("small","","Upper estimate"));
  item.append(price);
  const status=el("div","lab-advisor-row-status");
  const [statusText,klass]=advisorBadge(u);
  status.append(el("span","lab-advisor-badge "+klass,statusText));
  if(featured&&u.affordability!=="affordable")
   status.append(el("small","",advisorShortfall(u)));
  item.append(status);
  const detail=el("details","lab-advisor-row-details");
  detail.append(el("summary","",featured?"Why this upgrade?":"Upgrade details"));
  if(featured)detail.append(el("p","",upgradeSummary(u)));
  if(u.impactBefore&&u.impactAfter)
   detail.append(el("p","","Modeled result: "+u.impactBefore+" → "+u.impactAfter));
  detail.append(el("p","","Next-level effect: "+u.effect.label),
   el("p","",u.reason),el("p","",u.impactNote),el("p","",u.budgetNote));
  if(!u.exactCost&&!u.atMax)
   detail.append(el("p","","Missing discount data may lower the estimated price."));
  item.append(detail);
  return item;
 }
 function renderAdvisor(){
  const root=$("labAdvisorResults"),feature=$("labAdvisorFeature"),
   roadmap=$("labAdvisorRoadmap"),summary=$("labAdvisorSummary"),
   count=$("labAdvisorResultsCount");
  // Never replace roadmap's children: that would remove the OL that
  // subsequent renders need to populate (the original empty-plan bug).
  root.replaceChildren();feature.replaceChildren();summary.replaceChildren();
  count.textContent="";
  const planSummary=ensureAdvisorResultMount("labAdvisorPlanSummary","lab-advisor-plan-summary");
  const projection=ensureAdvisorResultMount("labAdvisorGoalProjection","lab-advisor-goal-projection");
  planSummary.replaceChildren();projection.replaceChildren();
  roadmap.querySelectorAll(".lab-advisor-plan-end,.lab-advisor-plan-empty").forEach(node=>node.remove());
  let purchaseList=$("labAdvisorPurchaseSteps");
  if(!purchaseList){
   // Recover an older cached HTML shell rather than showing an empty plan.
   purchaseList=el("ol","lab-advisor-purchase-list lab-advisor-view-"+purchaseView);
   purchaseList.id="labAdvisorPurchaseSteps";
   roadmap.prepend(purchaseList);
  }
  purchaseList.replaceChildren();
  purchaseList.classList.toggle("lab-advisor-view-cards",purchaseView==="cards");
  purchaseList.classList.toggle("lab-advisor-view-list",purchaseView==="list");

  if(!save()){
   summary.append(el("p","hint","Import your game save on Overview to see upgrade recommendations."));
   roadmap.append(el("p","hint lab-advisor-plan-empty","Import a save to build your next purchases plan."));
   return;
  }
  const advice=getProgressionAdvice(save(),goal,{
   sort:advisorSort,filter:advisorFilter,includeMaxed:advisorMaxedInput.checked
  });
  summary.append(el("strong","",advice.bucks===null?"Sushi Bucks unavailable":numberDisplay(advice.bucks)+" Sushi Bucks"),
   el("span","",advice.affordableCount+" affordable · "+advice.count+" upgrades available"));
  if(advice.partialPrices||advice.bucks===null)summary.append(el("span","",
   advice.bucks===null?"Bucks balance unavailable — import a complete save to plan purchases.":
   "Some upgrade prices are estimates."));

  if(!advice.best){
   feature.append(el("p","hint",advice.count?"No further modeled gain for this goal.":"No remaining upgrades are available for this goal."));
  }else{
   feature.append(advisorDetail(advice.best,true));
  }

  const requested=purchasesInput.value==="custom"?
   (customInput.value===""?5:customInput.value):purchasesInput.value;
  const readings=Object.fromEntries(Object.entries(measuredInputs).map(([key,input])=>
   [key,input.value.trim()]));
  const invalid=Object.entries(readings).filter(([,value])=>value&&parseGameQuantity(value)===null)
   .map(([name])=>name);
  const active=Object.entries(readings).filter(([,value])=>parseGameQuantity(value)!==null)
   .map(([name])=>name);
  $("labAdvisorCalibrationStatus").textContent=invalid.length?
   "Invalid "+invalid.join(", ")+" reading(s). Use values such as 2.5T or 1.2E30.":
   active.length?"Using in-game "+active.join(", ")+" baseline(s).":
   "Using modeled rates from your imported save.";
  const plan=buildProgressionPurchasePlan(save(),goal,requested,{readings});

  const summaryParts=[
   [String(plan.steps.length)+" / "+plan.requestedCount,"PURCHASES"],
   [String(plan.initiallyFunded),"AFFORDABLE NOW"],
   [numberDisplay(plan.totalEstimatedCost),"TOTAL COST (EST.)"],
   [numberDisplay(plan.additionalBucksNeeded),"EXTRA BUCKS TO SAVE"]
  ];
  for(const [value,label] of summaryParts){
   const stat=el("div","lab-advisor-plan-stat");
   stat.append(el("strong","",value),el("small","",label));
   planSummary.append(stat);
  }

  if(plan.initialGoal&&plan.finalGoal){
   const label=el("div","lab-advisor-goal-label");
   label.append(el("strong","","Projected "+plan.initialGoal.label),
    el("span","",plan.initialGoal.estimated||plan.finalGoal.estimated?"PARTIAL ESTIMATE":"MODELED"));
   projection.append(label);
   const compare=el("div","lab-advisor-goal-comparison");
   const before=el("div","lab-advisor-goal-number");
   before.append(el("small","","CURRENT"),el("strong","",plan.initialGoal.display));
   const after=el("div","lab-advisor-goal-number lab-advisor-goal-projected");
   after.append(el("small","","AFTER "+plan.steps.length+" PURCHASES"),
    el("strong","",plan.finalGoal.display));
   compare.append(before,el("span","lab-advisor-goal-arrow","→"),after);
   projection.append(compare);
   if(plan.finalGoal.note){
    const info=el("details","lab-advisor-goal-note-wrap");
    info.append(el("summary","","About this estimate"),
     el("p","lab-advisor-goal-note",plan.finalGoal.note));
    projection.append(info);
   }
  }

  const iconMap=new Map(advice.all.map(u=>[u.id,u]));
  // Preserve the full purchase sequence and totals, but show adjacent
  // purchases of the same upgrade as one easy-to-read level range.
  for(const group of groupProgressionPurchases(plan.steps)){
   const item=el("li","lab-advisor-purchase-step"+(group.firstNumber===1?" is-next":""));
   const number=el("span","lab-advisor-purchase-number",String(group.firstNumber));
   const identity=el("div","lab-advisor-purchase-identity");
   const iconUpgrade=iconMap.get(group.id);
   if(iconUpgrade)identity.append(upgradeArtwork(iconUpgrade));
   const copy=el("div","lab-advisor-purchase-copy");
   copy.append(el("strong","",group.name),
    el("small","","Lv "+fmt(group.fromLevel)+" → "+fmt(group.toLevel)+
     (group.count>1?" · "+group.count+" levels (steps "+group.firstNumber+"–"+group.lastNumber+")":"")+
     (group.doubled?" · Doubled":"")));
   identity.append(copy);

   const price=el("div","lab-advisor-purchase-price");
   price.append(el("strong","",numberDisplay(group.totalCost)+" Bucks"),
    el("small","",group.count>1?"Combined cost"+(!group.exactPrice?" · upper estimate":""):
     group.exactPrice?"Estimated cost":"Upper cost estimate"));

   const fullyFunded=group.fundedCount===group.count;
   const action=el("div","lab-advisor-purchase-status "+(fullyFunded?
    "lab-advisor-purchase-ready":"lab-advisor-purchase-save"));
   const actionText=fullyFunded?"Affordable now":
    group.totalMissingBucks>0?
    (group.fundedCount>0?group.fundedCount+"/"+group.count+" affordable · ":"")+
     "Save "+numberDisplay(group.totalMissingBucks)+" Bucks":
    "After earlier steps";
   action.append(el("strong","",actionText));

   const detail=el("details","lab-advisor-step-details");
   detail.open=purchaseView==="cards";
   detail.append(el("summary","",
    group.count>1?"View "+group.count+" individual purchases":"Stat change"));
   const change=el("div","lab-advisor-step-result");
   const values=el("div","lab-advisor-step-result-values");
   values.append(el("span","",group.goalResult.current),
    el("span","lab-advisor-step-result-arrow","→"),
    el("strong","",group.goalResult.projected));
   change.append(el("span","lab-advisor-step-result-label",group.goalResult.label),values);
   if(group.count===1){
    change.append(el("small","",group.goalResult.changed?
     group.nextLevelEffect:"No quantified change in this partial model. "+group.nextLevelEffect));
   }else{
    const breakdown=el("ol","lab-advisor-group-breakdown");
    for(const step of group.steps){
     const line=el("li","lab-advisor-group-line");
     line.append(el("span","","#"+step.number+" · Lv "+fmt(step.fromLevel)+" → "+fmt(step.toLevel)),
      el("span","",numberDisplay(step.price)+" Bucks"),
      el("span","",step.fundedByImport?"From current Bucks":
       step.missingBucks>0?"Save "+numberDisplay(step.missingBucks):"Future step"));
     const effect=el("small","",step.goalResult.current+" → "+step.goalResult.projected+
      " · "+step.nextLevelEffect);
     line.append(effect);
     breakdown.append(line);
    }
    change.append(breakdown);
   }
   detail.append(change);
   item.append(number,identity,price,action,detail);
   purchaseList.append(item);
  }

  if(plan.stopReason)roadmap.append(el("p","lab-advisor-plan-end",plan.stopReason));
  else if(!plan.steps.length)roadmap.append(el("p","hint lab-advisor-plan-empty",
   "No further purchases are available for this goal."));

  // The featured next upgrade is already shown above this list.
  const alternatives=advice.rows.filter(u=>u.id!==advice.best?.id);
  const visibleLimit=advisorVisibleCount==="all"?Infinity:Number(advisorVisibleCount);
  const shown=alternatives.slice(0,Number.isFinite(visibleLimit)&&visibleLimit>0?visibleLimit:Infinity);
  count.textContent=shown.length===alternatives.length?
   alternatives.length+" alternatives"+(advisorFilter==="all"?"":" in this filter"):
   "Showing "+shown.length+" of "+alternatives.length+" alternatives";
  for(const [index,u] of shown.entries())root.append(advisorDetail(u,false,index+1));
  if(!alternatives.length)root.append(el("p","hint",
   "No other upgrades match these filters."));
 }
 function renderDoubler(){
  renderDoublerTags();
  const feature=$("labDoublerAdvice");
  feature.replaceChildren();
  if(!doublerGoals.length){
   addText(feature,"hint","Add a category using + to view eligible Doubler upgrades.");
   return;
  }
  if(!save()){
   addText(feature,"hint","Import a full game save JSON to see Doubler advice for your selected categories.");
   return;
  }
  const readings=Object.fromEntries(Object.entries(measuredInputs).map(([key,input])=>[key,input.value.trim()]));
  const plan=getDoublerPlacementPlan(save(),doublerGoals,{sort:doublerSort,
   gridMultiplier:Number($("ppGrid")?.value),readings});
  if(!plan?.ready){
   addText(feature,"hint",plan?.reason??"Doubler information is unavailable.");
   return;
  }
  const visible=plan.recommendations.filter(u=>!doublerHideDoubled||!u.doubled);
  const overview=el("div","lab-doubler-summary"),counts=plan.counts;
  const assigned=counts.used===null?"Unknown":fmt(counts.used);
  const available=counts.available===null||(!counts.exact&&counts.available===0)?"Unknown":
   (counts.exact?fmt(counts.available):"≥"+fmt(counts.available));
  const focusNames=doublerGoals.map(id=>DOUBLER_FOCUS_OPTIONS.find(x=>x.value===id)?.label??id);
  const countText=(visible.length===plan.totalOptions?fmt(plan.totalOptions):
   fmt(visible.length)+" / "+fmt(plan.totalOptions))+" eligible upgrade"+
   (plan.totalOptions===1?"":"s");
  overview.append(el("strong","",focusNames.join(" + ")+" · "+countText),
   el("span","","Assigned overall: "+assigned+" · Available: "+available));
  if(!counts.exact)overview.title=
   "Available is a lower bound from Menagerie boosts. Bundles and companions may grant additional Doublers.";
  feature.append(overview);
  if(plan.release){
   const notice=el("section","da-release");
   const profile=plan.release.profile;
   const base=profile.bottom+profile.knowledge;
   const amount=x=>Number(x.toFixed(3))+"%";
   notice.append(el("strong","","Bottomless Shakers · Doubler adds no free uses"),
    el("p","","Without the Doubler you have "+amount(profile.bottom)+" from the upgrade and "+
     amount(profile.knowledge)+" from Knowledge. "+(base>=60?
      "That already reaches the 60% cap before Shakin’ It.":
      "Shakin’ It adds "+amount(profile.research)+", reaching the 60% cap.")));
   if(plan.alternatives.length){
    notice.append(el("small","","If you reassign it, choose one of these alternatives by goal. The Doubler is still assigned in your save."));
    const list=el("div","da-choices");
    for(const {category,upgrade,impact} of plan.alternatives){
     const item=el("div","da-choice");
     item.append(el("small","",category.label),el("strong","",upgrade.name),
      el("span","",impact.gainText));
     list.append(item);
    }
    notice.append(list);
   }
   feature.append(notice);
  }
  addText(feature,"hint",
   "Best modeled gain ranks upgrades within each selected category; category tags stay in your chosen order. "+
   "Per-use effects cannot be ranked by the passive hourly stat and appear after comparable upgrades. "+
   "Account figures are modeled or anchored to in-game readings. Moving a Doubler from another upgrade can offset the gain.");
  if(!visible.length){
   addText(feature,"hint",doublerHideDoubled&&plan.totalOptions?
    "All matching upgrades are already doubled. Uncheck Hide already doubled to see them.":
    "No Doubler-eligible upgrades match these categories.");
   return;
  }
  const grid=el("div","lab-doubler-plan-grid");
  for(const u of visible){
   const isAction=!["Keep","Level first","Skip"].includes(u.status);
   const card=el("article","lab-doubler-plan-card"+(u.doubled?" is-doubled":isAction?" is-change":""));
   const head=el("div","lab-doubler-plan-head");
   const identity=el("div","lab-doubler-plan-identity");
   identity.append(upgradeArtwork(u));
   const name=el("div","");
   name.append(el("strong","",upgradeLabel(u)),
    el("small","","Upgrade Lv "+fmt(u.level)));
   identity.append(name);
   const status=u.doubled?"×2 Active":
    u.status==="Use available"?"Available":
    u.status==="Level first"?"Level first":"Not doubled";
   const badge=el("span","lab-doubler-plan-status"+(u.doubled?" is-doubled":""),null);
   if(u.doubled)badge.append(doublerIcon("lab-doubler-plan-icon"));
   badge.append(el("span","",status));
   if(u.impact?.cappedWithout){
    badge.lastElementChild.textContent=u.doubled?"×2 · Reassign":"Skip · capped";
    card.classList.add("da-capped");
   }
   if(!u.doubled&&u.level>0&&u.status!=="Use available"&&u.status!=="Skip"){
    badge.title=counts.exact?"All known Doublers are assigned. Move one if you want to double this upgrade.":
     "Your save cannot confirm an unused Doubler. Check in-game before reassigning one.";
   }
   head.append(identity,badge);
   const benefit=el("div","lab-doubler-gain"+(u.gainRankable?"":" is-unranked"));
   benefit.append(el("span","lab-doubler-gain-label",u.gainRankable?"Modeled gain":"Separate effect"),
    el("strong","",u.gainText));
   card.append(head,benefit,el("p","lab-doubler-plan-reason",u.reason));
   const value=getDoublerValueComparison(u);
   if(u.id===21){
    value.label="Bottomless Shakers alone";
    value.note="The account figures include Knowledge, Shakin’ It and the 60% cap.";
   }
   const impact=u.impact??getDoublerAccountImpact(save(),u,{readings});
   const values=el("div","lab-doubler-values");
   for(const option of [
    {label:"Without Doubler",amount:value.normal,active:!u.doubled,
     account:impact?.without},
    {label:u.doubled?"With Doubler · Active":"With Doubler · Potential",
     amount:value.doubled,active:u.doubled,account:impact?.withDoubler}
   ]){
    const metric=el("div","lab-doubler-value"+(option.active?" is-current":"")+
     (u.doubled&&option.active?" is-doubled":""));
    metric.append(el("small","",option.label),el("strong","",option.amount));
    if(impact){
     const account=el("div","lab-doubler-account-stat");
     account.append(el("small","",(option.active?"Current · ":"What-if · ")+impact.label),
      el("strong","",option.account));
     metric.append(account);
    }
    values.append(metric);
   }
   card.append(values,el("p","lab-doubler-value-caption",value.label+" · "+value.note));
   if(impact)card.append(el("p","lab-doubler-impact-note",impact.basis+" · "+impact.note));
   const detail={
    "Keep":"Already doubled. No change needed.",
    "Use available":"You can assign an unused Doubler here.",
    "Level first":"Level up this upgrade before assigning a Doubler."
   }[u.status];
   if(detail)card.append(el("p","lab-doubler-plan-from",detail));
   grid.append(card);
  }
  feature.append(grid);

 }
 function renderKnowledge(){
  const s=save(),hasSave=!!s,all=getKnowledgeRows(s);
  const overview=knowledgeOverview(all,hasSave);
  const countText=n=>n===null?"—":fmt(n);
  const overviewHost=$("labKnowledgeOverview");
  overviewHost.replaceChildren();
  const metrics=[
   ["DISCOVERED",overview.discovered===null?"—":overview.discovered+" / 64"],
   ["PERFECTOS",countText(overview.perfectos)],
   ["KNOWLEDGE LEVELS",countText(overview.totalLevels)],
   ["READY TO LEVEL",countText(overview.ready)]
  ];
  for(const [label,value] of metrics){
   const card=el("div","lab-knowledge-overview-stat");
   card.append(el("small","",label),el("strong","",value));
   overviewHost.append(card);
  }

  const rows=filterKnowledgeRows(all,{
   query:$("labKnowledgeSearch").value,
   category:knowledgeCategory,status:knowledgeStatusInput.value,sort:knowledgeSort
  });
  $("labKnowledgeCount").textContent=rows.length+" / 64 tiers";
  // Keep column headings and the existing sort dropdown in sync.
  if(typeof document!=="undefined"){
   for(const button of document.querySelectorAll("[data-knowledge-sort]")){
    const primary=button.dataset.knowledgeSort,reverse=button.dataset.knowledgeReverse;
    const state=knowledgeSort===primary?
     (primary==="level-desc"?"descending":"ascending"):
     knowledgeSort===reverse?(primary==="level-desc"?"ascending":"descending"):"none";
    button.closest("th").setAttribute("aria-sort",state);
    button.title=state==="none"?"Sort this column":
     "Sorted "+state+" · click to reverse";
   }
  }
  const body=$("labKnowledgeRows"),empty=$("labKnowledgeEmpty");
  body.replaceChildren();
  empty.classList.toggle("hidden",rows.length!==0);
  for(const k of rows){
   const checkpoint=knowledgeCheckpoint(k);
   const tr=el("tr",(k.readyToLevel?"lab-knowledge-row-ready":"")+
    (checkpoint?" lab-knowledge-row-checkpoint":""));
   const tier=el("td","lab-knowledge-tier");
   const identity=el("div","lab-knowledge-identity");
   const artwork=el("span","lab-knowledge-art-wrap");
   artwork.append(sushiArtwork(k.tier));
   // Reuse the same Perfecto artwork shown on the Dashboard board.
   if(k.perfecto){
    const mark=el("img","lab-knowledge-perfecto-emblem");
    mark.src="assets/Perfecto_Symbol.png";
    mark.alt="Perfecto";
    mark.title="Perfecto obtained · 2× Knowledge bonus";
    mark.loading="lazy";
    mark.decoding="async";
    artwork.append(mark);
   }
   identity.append(artwork);
   const info=el("div","lab-knowledge-tier-info");
   const name=el("strong","","T"+k.tier+" · "+k.name);
   const rewardText=k.tierReward??"Tier reward unavailable";
   const tierReward=el("span","lab-row-subtitle lab-knowledge-tier-reward-label");
   // Highlight only numbers in permanent rewards, just like variable values
   // inside Upgrade Catalog descriptions. The wording remains normal text.
   for(const segment of rewardText.split(/([+-]?\d+(?:\.\d+)?(?:×|x|%)?)/g)){
    if(!segment)continue;
    const isValue=/^[+-]?\d+(?:\.\d+)?(?:×|x|%)?$/.test(segment);
    tierReward.append(el("span",isValue?"lab-knowledge-value-pill lab-knowledge-tier-value"+(k.perfecto?" is-perfecto":""):"lab-knowledge-tier-reward-text",segment));
   }
   tierReward.title="Permanent tier reward"+(k.discovered?" · discovered":" · reference only");
   info.append(name,tierReward);
   if(checkpoint){
    const hint=el("span","lab-knowledge-checkpoint",
     "Lv "+checkpoint.nextLevel+" checkpoint · "+checkpoint.levelsAway+" level"+
     (checkpoint.levelsAway===1?"":"s")+" away");
    hint.title="Every-five-level planning checkpoint, not an extra in-game reward";
    info.append(hint);
   }
   identity.append(info);
   tier.append(identity);

   const levelCell=el("td","lab-knowledge-level");
   levelCell.append(el("strong","",!hasSave?"—":
    !k.discovered?"Locked":k.levelKnown?fmt(k.level):"Unknown"));

   const xpCell=el("td","lab-knowledge-exp");
   if(hasSave&&k.discovered&&Number.isFinite(k.xpProgress)&&k.xpProgress>=0&&k.xpProgress<=1){
    const values=el("div","lab-knowledge-exp-values");
    values.append(el("strong","",fmt(k.xp)+" / "+fmt(k.xpReq)+" EXP"),
     el("span","",Math.round(k.xpProgress*100)+"%"));
    xpCell.append(values);
    const progress=el("progress","lab-knowledge-exp-progress");
    progress.max=100;progress.value=Number.isFinite(k.xpProgress*100)?
     Math.max(0,Math.min(100,k.xpProgress*100)):0;
    progress.setAttribute("aria-label","EXP progress toward next Knowledge level for "+k.name);
    xpCell.append(progress);
    if(k.readyToLevel)xpCell.append(el("span","lab-knowledge-ready","Ready to level"));
    else xpCell.append(el("small","lab-knowledge-exp-remaining",
     fmt(k.xpRemaining)+" EXP remaining"));
   }else{
    xpCell.append(el("span","lab-knowledge-unavailable",
     !hasSave?"Import save":!k.discovered?"Undiscovered":"EXP unavailable"));
   }

   const bonus=el("td","lab-knowledge-bonus");
   const bubbleClass="lab-knowledge-value-pill"+(k.perfecto?" is-perfecto":"");
   const bonusLine=(label,value,extraClass="")=>{
    const line=el("div","lab-knowledge-bonus-line"+(extraClass?" "+extraClass:""));
    line.append(el("span","lab-knowledge-bonus-label",label));
    line.append(el("span",bubbleClass+(extraClass==="is-preview"?" is-preview":""),value));
    return line;
   };
   if(hasSave&&k.discovered&&Number.isFinite(k.bonus)&&
      Number.isFinite(k.nextLevelGain)){
    const currentValue=formatKnowledgeBonusValue(k.category,k.bonus);
    const nextAmount=k.bonus+k.nextLevelGain;
    const nextValue=formatKnowledgeBonusValue(k.category,nextAmount);
    if(currentValue!==null){
     const current=bonusLine(k.categoryName,currentValue);
     current.title=describeKnowledgeBonus(k.category,k.bonus);
     bonus.append(current);
    }
    if(nextValue!==null){
     const next=bonusLine("Next Lv "+fmt(k.level+1),nextValue,"is-next");
     next.title=describeKnowledgeBonus(k.category,nextAmount);
     bonus.append(next);
    }else bonus.append(el("small","lab-knowledge-unavailable","Next bonus unavailable"));
   }else if(k.mapped&&Number.isFinite(k.baseLevelBonus)){
    const previewValue=formatKnowledgeBonusValue(k.category,k.baseLevelBonus);
    if(previewValue!==null)bonus.append(bonusLine(k.categoryName,previewValue,"is-preview"));
    bonus.append(el("small","lab-knowledge-preview-note",
     "Base Lv 1 · "+(!hasSave?"import save for current level":
      !k.discovered?"undiscovered":"current level unavailable")));
   }else bonus.append(el("span","lab-knowledge-unavailable","Bonus unavailable"));

   tr.append(tier,levelCell,xpCell,bonus);
   body.append(tr);
  }
 }
 const perfectoUI=initializePerfectoUI(getSave);
 const knowledgeLevelingUI=initializeKnowledgeLevelingUI(getSave);
 function updateImportTime(){
  const status=$("overviewImportTime");
  status.textContent=save()&&importedAt!==null?
   importAgeText(importedAt):"No save imported";
  status.title=save()&&importedAt!==null?
   "JSON imported locally: "+new Date(importedAt).toLocaleString():
   "Import a JSON save to see account progress.";
  $("labSaveStatus").textContent=save()?"Save loaded locally":"No save imported";
 }
 function refresh(){
  syncNavigationAccess();
  const production=renderOverview();
  renderAccount(save(),production);
  renderLoadout(save());
  renderCatalog();renderAdvisor();renderDoubler();renderKnowledge();
  perfectoUI.refresh();
  knowledgeLevelingUI.refresh();
  updateImportTime();
 }
 function markImported(){
  importedAt=Date.now();
  for(const id of Object.keys(missingListExpanded))missingListExpanded[id]=false;
  refresh();
 }
 function clearImported(){
  importedAt=null;
  for(const id of Object.keys(missingListExpanded))missingListExpanded[id]=false;
  refresh();
 }
 // The displayed age changes even while the save remains unchanged.
 setInterval(()=>{if(importedAt!==null&&save())updateImportTime();},60000);
 setTab("overview");
 setUpgradeTab(upgradeTab);
 refresh();
 return {refresh,markImported,clearImported,open:setTab};
}
