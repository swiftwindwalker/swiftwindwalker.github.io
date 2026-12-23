"use strict";
(()=>{
 const el=k=>document.getElementById("geo-"+k);
 const panel=document.getElementById("regions"),dialog=el("dialog"),form=el("form");
 const status=el("status"),select=el("country"),cam=el("camera"),pol=el("police");
 let generation=0,areas=[],cursor=null,busy=false,editing=null;
 const api=(name,body)=>request("/rest/v1/rpc/sb_v1_admin_"+name,body);
 const label=(c,p)=>c&&p?"Cameras and police":c?"Cameras only":p?"Police only":"No restriction";
 function add(parent,tag,text){
  const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
 }
 function action(parent,text,fn){
  const b=add(parent,"button",text);b.type="button";b.className="quiet";b.onclick=fn;
 }
 function reset(){
  ++generation;
  if(dialog.open)dialog.close();
  areas=[];cursor=editing=null;busy=false;
  form.reset();for(const n of form.elements)n.disabled=false;select.replaceChildren();status.textContent="";
  el("content").hidden=true;
  for(const k of ["world","list","log"])el(k).replaceChildren();
 }
 function historyRows(rows){
  if(!cursor&&!rows.length)add(el("log"),"p","No changes yet.");
  for(const item of rows){
   const line=add(el("log"),"article","");
   add(line,"strong",item.label+" · "+new Date(item.changed).toLocaleString());
   add(line,"p",label(item.previous_cameras,item.previous_police)+" → "+label(item.cameras,item.police));
   add(line,"p",item.reason);
   add(line,"small","Admin "+(item.staff||"unavailable")+" · Revision "+item.revision);
   const area=areas.find(a=>a.code===item.code);
   if(area && (area.cameras!==item.previous_cameras||area.police!==item.previous_police))
    action(line,"Restore previous settings",()=>open(area,[item.previous_cameras,item.previous_police]));
  }
  cursor=rows.at(-1)?.seq;el("more").hidden=rows.length<25;
 }
 function render(){
  const world=areas.find(a=>a.code==="ALL"),active=areas.filter(a=>a.code!=="ALL"&&(a.cameras||a.police));
  function line(parent,a,global=false){
   const row=add(parent,"div","");row.className="geo-row";
   const copy=add(row,"div","");
   add(copy,"strong",global?"Worldwide suspension":a.label);
   add(copy,"span",label(a.cameras,a.police));
   if(a.locked)add(row,"small","Fixed · RC8");
   else action(row,global?"Manage worldwide":"Edit or remove",()=>open(a));
  }
  line(el("world"),world,true);
  el("world").classList.toggle("suspended",world.cameras||world.police);
  el("total").textContent="Restricted areas ("+active.length+")";
  for(const a of active)line(el("list"),a);
  el("add").hidden=active.length===areas.length-1;
 }
 async function load(message=""){
  reset();
  if(!token||panel.hidden)return;
  const g=generation;
  status.textContent=message+"Loading regional rules…";
  try{
   const data=await api("regions",{p_before:null});
   if(g!==generation||!token)return;
   areas=data.regions;render();historyRows(data.history);
   el("content").hidden=false;status.textContent=message;
  }catch(e){if(g===generation)status.textContent=message+"Unable to load regional rules. "+e.message;}
 }
 el("more").onclick=async()=>{
  const g=generation;
  el("more").disabled=true;
  try{
   const data=await api("regions",{p_before:cursor});
   if(g===generation&&token)historyRows(data.history);
  }catch(e){if(g===generation)status.textContent=e.message;}
  finally{el("more").disabled=false;}
 };
 const fold=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 function filter(){
  const q=fold(el("query").value);
  const choices=areas.filter(a=>a.code!=="ALL"&&!a.locked&&!a.cameras&&!a.police&&fold(a.label+" "+a.code+" "+({GBR:"UK Britain",USA:"US America",ARE:"UAE",CHN:"Mainland China"}[a.code]||"")).includes(q));
  select.replaceChildren(new Option(choices.length?"Choose an area":"No available matches",""));
  for(const a of choices)select.add(new Option(a.label+" · "+a.code,a.code));
  if(choices.length===1)select.selectedIndex=1;
  impact();
 }
 const current=()=>editing||areas.find(a=>a.code===select.value);
 function impact(){
  const a=current(),remove=!cam.checked&&!pol.checked;
  el("confirm").checked=false;
  el("save").disabled=busy||!a||(a.cameras===cam.checked&&a.police===pol.checked);
  el("save").textContent=remove?"Remove restriction":"Save restriction";
  const world=areas.find(x=>x.code==="ALL");
  el("impact").textContent=a?a.label+" · "+label(a.cameras,a.police)+" → "+label(cam.checked,pol.checked)+
    (a.code==="ALL"?". This applies worldwide. Country rules remain in force.":world.cameras||world.police?". Worldwide restrictions still apply.":""):"Choose an area to continue.";
 }
 function open(area=null,previous=null){
  if(busy)return;
  editing=area;form.reset();el("error").textContent="";
  el("picker").hidden=select.disabled=!!area;
  el("title").textContent=area?area.label:"Add country";
  cam.checked=previous?previous[0]:area?area.cameras:true;
  pol.checked=previous?previous[1]:area?area.police:true;
  if(!area)filter();
  impact();dialog.showModal();
 }
 el("query").oninput=filter;
 select.onchange=cam.onchange=pol.onchange=impact;
 el("add").onclick=()=>open();el("cancel").onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=()=>{if(!dialog.open){form.reset();editing=null;}};
 el("reload").onclick=()=>load();
 form.onsubmit=async e=>{
  e.preventDefault();
  const a=current(),g=generation,reason=el("reason").value.trim();
  if(busy||!a||!token||!el("confirm").checked)return;
  if(reason.length<4){el("error").textContent="Give a reason of at least four characters.";return;}
  const payload={p_code:a.code,p_revision:a.revision,p_cameras:cam.checked,p_police:pol.checked,p_reason:reason,p_shape:null};
  busy=true;
  const lock=on=>{for(const n of form.elements)n.disabled=on;select.disabled=on||!!editing;};
  lock(true);el("error").textContent="Saving…";
  try{
   if(a.revision===0&&a.code!=="ALL"){
    if(!/^[A-Z]{3}$/.test(a.code))throw Error("Invalid country code.");
    const file=await fetch("boundaries/"+a.code+".txt",{credentials:"omit",cache:"no-cache",redirect:"error"});
    if(!file.ok)throw Error("Boundary unavailable.");
    payload.p_shape=await file.text();
   }
   if(g!==generation||!token)return;
   const revision=await api("region_set",payload);
   if(g!==generation||!token)return;
   if(revision!==payload.p_revision+1)throw Error("Change unconfirmed.");
   busy=false;lock(false);dialog.close();await load("Saved "+a.label+". ");
  }catch(err){
   if(g===generation){busy=false;lock(false);el("confirm").checked=false;el("error").textContent=err.message+" Cancel and refresh before retrying.";}
  }
 };
 document.addEventListener("contact-clear",()=>{reset();queueMicrotask(()=>{if(!panel.hidden&&token)load();});});
 document.addEventListener("motokaze-admin-session-ended",reset);
 window.addEventListener("pagehide",reset);
 window.addEventListener("pageshow",e=>{if(e.persisted&&!panel.hidden&&token)load();});
 if(!panel.hidden&&token)load();
})();
