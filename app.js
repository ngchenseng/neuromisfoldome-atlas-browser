'use strict';
const $=id=>document.getElementById(id), safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), fmt=(x,d=3)=>Number(x).toFixed(d);
const paths={interpretations:'protein_interpretations_v1.json',views:'atlas_views_v1.json',reports:'protein_reports_v1.json',regional:'expression/source/8a/figure8A_median_tpm_matrix_v1.csv',decision:'decision_inputs.csv',browser:'neuromisfoldome_atlas_browser_table_v1.csv',release:'neuromisfoldome_atlas_release_table_v1.csv',dict:'data_dictionary.csv',mis:'phase11_misfolding_annotation_table_v2_refined.csv',expert:'figureS10B_structured_atlas_vs_expert_master_table_v1.csv',structure:'structural_context.csv',neural:'expression/neural_expression_context_v1.csv',disease:'expression/disease_neuronal_context_v1.csv',archive:'expression/neuromisfoldome_expression_source_data_v1.zip',metadata:'release_metadata_v1.json'};
const rank='Priority rank',state='Atlas state',action='Recommended action',st='Bootstrap stability', filters={disease:'Disease class',action,cohort:'Cohort status'}, titles=['All disease classes','All recommended actions','Both cohorts'],names={A:'Discovery-first',B:'Assay-build',C:'Reference-linked'}, id=r=>r.Gene,letter=r=>r[state][6],key=x=>String(x).trim().toUpperCase(),label=x=>x==='C9ORF72'?'C9orf72':x;
let atlasViews,regional,decisions,meta,data,source,refs,neur,contrasts,dict,visible,keys,focusGene='',chosen=[],mode='Evidence',order=rank,asc=true,L='',page='',diff=false,timer;
const publicPath=location.protocol==="file:"?"https://ngchenseng.github.io/neuromisfoldome-atlas-browser/":location.origin+location.pathname;
const url=new URL(location.href),params=url.searchParams,record=g=>data.find(r=>id(r)===key(g)),find=(arr,g)=>arr?.find(r=>key(r.gene_symbol)===g),badge=l=>'<span class="badge" style="--tone:var(--'+l+')">'+l+'</span>',pair=(k,v)=>'<div class="pair"><span>'+safe(k)+'</span><strong>'+safe(v)+'</strong></div>';
function notify(msg){let e=$('notice'); $('modal').open?$('modal').append(e):document.body.append(e); e.textContent=msg;e.hidden=false;clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,2600)}
async function copy(text){try{await navigator.clipboard.writeText(text);notify('Copied to clipboard')}catch{prompt('Copy this link or citation',text)}}
function download(rows,name){if(!rows.length)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Papa.unparse(rows,{escapeFormulae:true})],{type:'text/csv;charset=utf-8'}));a.download='NeuroMisfoldome_'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
function fileURL(k){return 'data/'+paths[k]+'?v='+rev}
// Only verified release files can supply a record or a download.
const pins=document.querySelector('meta[name="atlas-integrity"]').dataset;
const rev=pins.release.slice(0,12);
const bytesFor=new Map(),decoder=new TextDecoder(),encoder=new TextEncoder();
const backupPath='data/verified_core_v1.json';
async function digest(bytes){
 if(!globalThis.crypto?.subtle)throw Error('HTTPS or localhost required');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function fetchBytes(url){
 const control=new AbortController(),timeout=setTimeout(()=>control.abort(),18000);
 try{
  const res=await fetch(url,{cache:'no-store',signal:control.signal});
  if(!res.ok)throw Error('Resource unavailable');
  return new Uint8Array(await res.arrayBuffer())
 }finally{clearTimeout(timeout)}
}
async function verified(k,raw){
 if(k==='metadata'){
  const m=JSON.parse(decoder.decode(raw));
  const list=Object.keys(m.hashes).sort().map(name=>[name,m.hashes[name]]);
  const identity=[m.atlas_release_version,m.data_revision,m.rows,m.fields,list];
  if(await digest(encoder.encode(JSON.stringify(identity)))!==pins.release ||
    !/^\d+\.\d+\.\d+$/.test(m.browser_version)||typeof m.suggested_citation!=='string'||!m.suggested_citation.trim())throw Error('Invalid release metadata')
 }else if(await digest(raw)!==meta.hashes[paths[k]])throw Error('Release mismatch in '+k);
 bytesFor.set(k,raw);
 return raw
}
async function getBytes(k){
 return bytesFor.get(k)||verified(k,await fetchBytes(fileURL(k)))
}
async function load(k){
 const s=decoder.decode(await getBytes(k));
 if(['metadata','views','reports','interpretations'].includes(k))return JSON.parse(s);
 const result=Papa.parse(s,{header:true,skipEmptyLines:'greedy'});if(result.errors.length)throw Error('Invalid table '+k);return result.data
}
function warnRelease(message){
 const warning=$('release-warning');
 warning.hidden=false;warning.append(document.createTextNode(message+' '));
}
async function readCore(){
 meta=await load('metadata');
 [data,source]=await Promise.all(['browser','release'].map(load));
 keys=Object.keys(data[0]);
 if(data.length!==meta.rows||keys.length!==meta.fields||new Set(data.map(id)).size!==data.length||source.length!==data.length||
   !data.every(r=>{const t=find(source,id(r));return t&&t.recommended_action===r[action]&&t.priority_rank===r[rank]&&t.comparative_state.endsWith(letter(r))&&+t.bootstrap_assignment_stability===+r[st]}))throw Error('Inconsistent release tables')
}
async function startRelease(){
 try{await readCore()}
 catch(err){
  console.warn('Primary release unavailable',err);
  const copy=await fetchBytes(backupPath+'?v='+pins.backup.slice(0,12));
  if(await digest(copy)!==pins.backup)throw Error('Invalid backup');
  const bundle=JSON.parse(decoder.decode(copy));
  // Validate the backup independently. Never display unverified CSV values.
  for(const k of ['metadata','browser','release']){
   await verified(k,encoder.encode(bundle[k]));
   if(k==='metadata')meta=await load('metadata')
  }
  await readCore();
  warnRelease('The primary files could not be verified. Showing the verified backup of the same Atlas release. Reload to retry.')
 }
 $('atlasVersion').textContent='Atlas v'+meta.atlas_release_version;
 $('browserVersion').textContent='Browser '+meta.browser_version;
}
// Use the exact bytes verified for display, including when a backup is active.
async function saveVerified(k){
 const raw=await getBytes(k);
 const link=document.createElement('a'),name=paths[k].split('/').pop();
 const type=name.endsWith('.csv')?'text/csv':name.endsWith('.zip')?'application/zip':'application/json';
 link.href=URL.createObjectURL(new Blob([raw],{type}));link.download=name;
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
document.addEventListener('click',async e=>{
 const link=e.target.closest('[data-download]');if(!link)return;
 e.preventDefault();
 try{await saveVerified(link.dataset.download)}
 catch{link.setAttribute('aria-disabled','true');link.textContent='File unavailable · Reload to retry';notify('Download unavailable. File verification failed.')}
});
const scoreFields=new Set(['Readiness','Opportunity','Evidence completeness','Clinical anchoring','Population representation','Assay support','Assay gap',st]);
const displayName=k=>k===state?'Comparative state':k;
function displayValue(k,v){
 return scoreFields.has(k)&&v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?fmt(v):v
}
function neuralProfile(n){
 const descriptions={
  'context-specialized experimental opportunity':'Specialized neural expression coincides with experimental opportunity.',
  'context-specialized comparatively mature':'Specialized neural expression coincides with comparatively mature evidence.',
  'broad-context experimental opportunity':'Broad neural expression coincides with experimental opportunity.',
  'broad context with lower opportunity':'Neural expression is broad, with lower experimental opportunity.'
 };
 return descriptions[n.context_opportunity_profile]||'Neural expression and experimental opportunity were assessed separately.'
}
function sync(){
 for(const k of ['q',...Object.keys(filters)]){$(k).value?params.set(k,$(k).value):params.delete(k)}
 for(const [k,v] of Object.entries({state:L?'State '+L+' | '+names[L]:'',gene:page==='compare'?'':focusGene,compare:page==='compare'?chosen.join(','):'',selected:page==='compare'?'':chosen.join(','),sort:order===rank&&asc?'':order,dir:asc?'':'desc',tab:mode==='Evidence'?'':mode,diff:diff&&page==='compare'?'1':''}))v?params.set(k,v):params.delete(k);
 url.hash=page||'';if(location.protocol!=='file:')history.replaceState(null,'',url)
}
function selectGene(g,scroll){focusGene=g;render();if(scroll&&matchMedia('(max-width:1050px)').matches){$('card').focus({preventScroll:true});$('card').scrollIntoView()}}
function reset(){L='';for(const k of ['q',...Object.keys(filters)])$(k).value='';order=rank;asc=true;focusGene='';render(true)}
function toggle(g){if(chosen.includes(g))chosen=chosen.filter(x=>x!==g);else if(chosen.length<3)chosen.push(g);else notify('Select up to three proteins. Remove one to continue.');render()}
function render(top=false){
 const q=$('q').value.trim().toLowerCase();
 visible=data.filter(r=>(!L||letter(r)===L)&&Object.entries(filters).every(([k,v])=>!$(k).value||r[v]===$(k).value)&&(!q||Object.values(r).some(x=>x.toLowerCase().includes(q))||Object.values(r).some(x=>x!==''&&Number.isFinite(+x)&&fmt(x)===q)||label(id(r)).toLowerCase().includes(q)||find(refs,id(r))?.uniprot_accession.toLowerCase()===q));
 visible.sort((a,b)=>(asc?1:-1)*(([rank,st].includes(order)?Number(a[order])-Number(b[order]):a[order].localeCompare(b[order])))||a[rank]-b[rank]);
 $('state-help').textContent=L?'State '+L+' selected. Select it again to clear the state filter.':'Select a state to filter the table.';
 for(const b of $('states').children)b.setAttribute('aria-pressed',String(L===b.dataset.s));
 if(!visible.some(r=>id(r)===focusGene))focusGene=visible[0]?.Gene||'';
 $('count').textContent=visible.length+' of '+data.length+' proteins';$('num').textContent=chosen.length;$('csv').disabled=!visible.length;
 $('cols').innerHTML='<th aria-label="Compare">+</th>'+[rank,'Gene',state,action,st].map((v,i)=>'<th aria-sort="'+(order===v?(asc?'ascending':'descending'):'none')+'"><button data-sort="'+v+'">'+['Rank','Protein','State','Recommended action','Stability'][i]+(order===v?(asc?' ↑':' ↓'):'')+'</button></th>').join('');
 $('rows').innerHTML=visible.map(r=>{
 const g=id(r),l=letter(r),name=safe(r['Full protein name']);
 return '<tr data-g="'+g+'" class="'+(g===focusGene?'selected':'')+'"><td><input class="pick" type="checkbox" aria-label="Compare '+g+'" '+(chosen.includes(g)?'checked':'')+'></td><td>'+r[rank]+'</td><td title="'+name+'"><button class="protein link" aria-pressed="'+(g===focusGene)+'">'+label(g)+'</button><span class="fullname">'+name+'</span></td><td><span class="stateline" title="State '+l+' · '+names[l]+'">'+badge(l)+'<span class="long">'+names[l]+'</span></span></td><td>'+safe(r[action])+'</td><td><div class="stability" title="Baseline state retained in '+Math.round(1000*r[st]).toLocaleString('en-US')+' of 1,000 replicates"><span class="track"><i style="width:'+r[st]*100+'%"></i></span>'+fmt(r[st])+'</div></td></tr>'}).join('');
 $('empty').hidden=!!visible.length;
 $('tray').innerHTML=(chosen.length?chosen.map(g=>'<button data-drop="'+g+'" aria-label="Remove '+g+'">'+label(g)+' ×</button>').join(''):'Select two or three proteins to compare.')+'<button class="primary" id="compareNow">Compare'+(chosen.length?' ('+chosen.length+')':'')+' →</button>';
 $('compareNow').onclick=()=>openPage('compare');if(top)$('grid').scrollTop=0;
 card();sync()
}
function rationale(r){
 const x=find(decisions,id(r));if(!x)return '';
 const text=r[action]==='Build assay coverage'?'Assay support ('+fmt(x.assay_support_norm)+') was below 0.35 and clinical anchoring ('+fmt(x.clinical_anchor_norm)+') met the 0.50 threshold for assay development.':r[action]==='Discovery-focused follow-up'?'Clinical anchoring ('+fmt(x.clinical_anchor_norm)+') fell below the 0.50 threshold for assay development. The model-backed discovery component ('+fmt(x.model_backed_discovery_component)+') met the 0.50 discovery threshold.':'Assay support ('+fmt(x.assay_support_norm)+') exceeded the assay-sparsity cutoff of 0.35. The model-backed discovery component ('+fmt(x.model_backed_discovery_component)+') was below 0.50. No earlier rule applied.';
 if(atlasViews)return '<button class="vx-why" data-panel="why" aria-haspopup="dialog">Why this recommendation? <span>→</span></button>';
 return '<details><summary>Why this recommendation?</summary><p>'+text+'</p><p>These are research priorities for this release. State membership alone does not determine the action.</p></details>'
}
function evidence(r){
 const raw=find(source,id(r));const n=Math.round(raw.evidence_completeness_score*7);
 const flags=atlasViews?.[id(r)].layers;
 const strip=flags?'<button class="vx-strip" data-panel="proof" aria-haspopup="dialog"><span>Evidence fingerprint</span><span class="vx-bars" aria-hidden="true">'+flags.map((v,i)=>'<i class="'+(v?(i<5?'foundation':'functional'):'missing')+'"></i>').join('')+'</span><b>'+n+'/7 &nbsp; →</b></button>':'';
 return strip+'<div class="profile-label"><h3>Evidence profile</h3>'+interpretationButton()+'</div>'+['Readiness','Opportunity','Evidence completeness','Clinical anchoring','Population representation','Assay support','Assay gap',st].map(k=>'<div class="measure">'+helpLabel(k)+'<span class="track"><i style="width:'+r[k]*100+'%"></i></span><strong>'+fmt(r[k])+'</strong></div>').join('')+
 '<p class="note">'+(flags?'':n+' of 7 layers present. ')+'Baseline state retained in '+Math.round(1000*r[st]).toLocaleString('en-US')+' of 1,000 feature bootstrap replicates with fixed reference centroids.</p>'+
 rationale(r)+'<details><summary>How to read this profile</summary><p>Readiness summarizes evidence completeness, clinical anchoring, assay support and modality breadth. Opportunity combines the assay gap, model-backed discovery and record burden.</p><p>Clustering assigns the state. Separate rules select the recommended action. Priority rank reflects the mean of each protein’s full-precision readiness and opportunity scores.</p><p>Population representation is the gnomAD fraction of records. Stability measures how often feature resampling preserves the original state.</p></details>'+
 '<details><summary>Blinded expert comparison</summary>'+pair('Majority decision',r['Expert consensus action'])+pair('Atlas–expert comparison',r['Atlas-expert match'])+'<p>Seven experts reviewed the evidence independently of the Atlas recommendations. Uncertain majority decisions are excluded from agreement estimates.</p></details>'
}
// GTEx tissue categories use illustrative locators, never inferred voxel coordinates.
const tissueNames={
 Brain_Frontal_Cortex_BA9:'Frontal cortex (BA9)',
 Brain_Anterior_cingulate_cortex_BA24:'Anterior cingulate cortex (BA24)',
 Brain_Cortex:'Cortex', Brain_Hippocampus:'Hippocampus', Brain_Amygdala:'Amygdala',
 Brain_Caudate_basal_ganglia:'Caudate', Brain_Putamen_basal_ganglia:'Putamen',
 Brain_Nucleus_accumbens_basal_ganglia:'Nucleus accumbens',
 Brain_Substantia_nigra:'Substantia nigra', Brain_Hypothalamus:'Hypothalamus',
 Brain_Cerebellum:'Cerebellum', Brain_Cerebellar_Hemisphere:'Cerebellar hemisphere',
 'Brain_Spinal_cord_cervical_c-1':'Cervical spinal cord'
};
const locators={
 Brain_Frontal_Cortex_BA9:[65,38, 'Frontal cortex','BA9'],
 Brain_Cortex:[234,81,'Cortex',''],
 Brain_Cerebellum:[190,151,'Cerebellum',''],
 Brain_Cerebellar_Hemisphere:[203,154,'Cerebellar','hemisphere'],
 'Brain_Spinal_cord_cervical_c-1':[155,188,'Cervical spinal','cord (C1)'],
 Brain_Substantia_nigra:[127,120,'Substantia nigra','']
};
const tpm=x=>Number(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:3});
function brainLocator(k){
 if(!locators[k])return '';
 const [x,y,label1,label2]=locators[k];
 const mid=k==='Brain_Substantia_nigra', spinal=k.includes('Spinal_cord'), cb=k==='Brain_Cerebellum', hemi=k==='Brain_Cerebellar_Hemisphere';
 const cortex=k==='Brain_Cortex',ba9=k==='Brain_Frontal_Cortex_BA9';
 const brain='M18 105 Q9 100 12 90 Q7 78 15 70 Q15 56 28 50 Q28 41 39 37 Q43 26 56 26 Q67 15 78 17 Q87 9 99 13 Q112 7 124 13 Q138 9 148 17 Q161 14 171 23 Q182 23 187 30 Q201 29 207 41 Q218 42 221 55 Q231 59 231 68 Q241 76 239 87 Q245 95 240 103 Q244 113 235 121 Q230 132 217 130 Q210 136 198 130 Q187 133 180 128 Q168 133 158 130 Q148 137 136 135 Q123 143 111 140 Q101 148 89 144 Q74 146 68 136 Q60 132 63 120 L68 113 Q54 118 44 113 Q26 119 18 105Z';
 const folia='M145 123 C162 110 192 114 211 129 C227 143 216 162 201 166 Q192 173 178 168 Q162 168 154 157 Q142 147 145 123Z';
 const ink='#235fa7',soft='#98c3ef';
 return `<svg viewBox="0 0 375 211" class="locator" role="img" aria-label="${safe(tissueNames[k])}. Schematic location${mid?', with paired substantia nigra highlighted in a transverse midbrain section':''}.">
 <g stroke="#879da9" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round">
 <path fill="#dfe7ec" d="M112 102 Q121 121 116 131 C106 144 120 153 130 156 Q135 162 143 171 L148 199 L163 199 L159 170 Q149 147 150 120 L154 104Z"/>
 <path d="M116 131 Q127 135 140 129 M130 156 Q135 151 144 151 M143 171 L159 170 M153 196 L150 174 Q141 156 143 138" fill="none"/>
 ${spinal?'<path d="M144 174 L160 173 L163 198 L148 198Z" fill="'+soft+'" stroke="'+ink+'"/>':''}
 <path d="${folia}" fill="${cb?soft:'#dce5eb'}" stroke="${cb?ink:'#879da9'}"/>
 ${hemi?'<path fill="'+soft+'" stroke="'+ink+'" d="M164 130 Q195 116 214 134 Q227 152 202 165 Q180 176 164 155 Q159 147 164 130Z"/>':''}
 <path fill="none" stroke="${cb||hemi?'#427ab2':'#a0b0ba'}" stroke-width="1.05" d="M153 132 Q180 121 204 129 M152 137 Q183 126 215 135 M154 141 Q184 132 218 140 M155 145 Q191 138 217 145 M157 149 Q195 144 217 150 M159 153 Q180 150 214 154 M164 157 Q187 155 210 159 M170 161 Q188 160 205 163 M179 165 L198 166"/>
 <g opacity="${mid?'.62':'1'}">
 <path fill="${cortex?'#c7dff7':'#e9eff2'}" d="${brain}" stroke="${cortex?ink:'#8499a6'}" stroke-width="1.55"/>
 ${ba9?'<path fill="'+soft+'" stroke="'+ink+'" d="M36 43 Q44 29 57 29 Q68 19 79 20 Q85 15 96 16 Q88 28 94 35 Q85 42 70 42 Q60 49 54 47 Q46 52 36 43Z"/>':''}
 <g fill="none" stroke="${cortex?'#6897c2':'#9aacb8'}" stroke-width="1.36">
 <path d="M68 113 C76 99 93 96 107 94 Q126 93 136 87 C154 73 163 88 183 70 M103 95 Q100 84 91 80 M79 101 L76 91 M140 85 Q148 70 161 71 M183 70 Q199 62 196 54" stroke="#788f9e" stroke-width="2.1"/>
 <path d="M124 13 C120 27 108 30 117 43 Q126 52 119 61 Q113 69 125 79 M148 17 Q133 24 139 36 C144 45 130 49 134 60 Q139 70 132 77" stroke="#8299a7" stroke-width="1.9"/>
 <path d="M15 70 Q26 61 35 65 Q44 68 52 57 Q59 53 65 54 Q78 54 88 48 Q104 43 108 52 M28 50 Q29 60 45 52 M39 37 Q45 33 53 38 Q61 42 72 34 Q85 27 96 32 M78 17 Q75 24 68 27 M99 13 Q103 20 98 25 M108 23 Q99 37 108 42 M57 27 Q54 32 58 36"/>
 <path d="M12 90 Q27 80 41 82 Q54 84 62 76 Q68 70 80 71 M22 71 Q32 75 31 82 M48 75 Q62 71 62 62 M76 66 Q86 57 98 61 Q107 64 107 75 M98 61 L100 54 M19 97 Q24 91 33 93 Q40 97 48 92 Q54 87 63 90 M44 113 Q37 106 46 102 Q52 99 57 105 Q65 108 69 98 M28 107 L31 102 M87 93 Q85 80 74 82"/>
 <path d="M171 23 Q159 26 160 35 Q163 45 151 50 Q145 53 145 65 M139 36 Q143 32 150 35 M187 30 Q169 30 172 42 Q175 49 163 58 L157 64 M207 41 Q193 39 187 45 Q180 51 183 56 M173 67 Q177 57 188 60 M221 55 Q209 52 205 60 Q202 72 191 77 M231 68 Q217 66 214 79 M215 42 L209 46"/>
 <path d="M64 125 Q71 113 82 112 C100 112 106 103 120 105 Q133 105 145 96 Q152 90 166 92 Q179 93 186 84 M86 112 Q87 105 94 104 M72 133 Q84 132 91 123 Q97 117 107 118 Q122 119 128 113 Q136 108 145 109 Q159 111 171 102 M80 142 Q94 139 103 130 Q111 125 121 127 Q138 129 149 120 Q157 115 166 119 M111 140 Q113 134 120 134 M154 130 Q158 123 168 129"/>
 <path d="M183 96 Q193 97 199 88 Q207 79 221 85 Q230 88 235 80 M180 128 Q173 119 181 112 Q190 105 196 111 Q201 123 216 117 Q226 113 225 101 M207 95 Q214 91 220 95 Q232 103 240 96 M209 108 Q196 107 201 98 M217 130 L220 124 M230 109 Q237 107 240 110"/>
 </g></g>
 ${mid?`<path d="M73 84 Q72 55 111 50 Q153 46 172 77 Q178 90 164 100 Q162 85 151 78 Q125 58 95 72 Q84 77 88 91 Q76 95 73 84Z" fill="white"/>
 <path d="M116 96 L115 107 L124 115 L119 128 Q128 133 143 126 L142 117 Q158 103 144 90Z" fill="#d8e3eb"/>
 <ellipse cx="127" cy="92" rx="21" ry="13" fill="#c4d3dd"/>
 <path d="M124 113 Q127 121 121 126 L129 128 L134 118Z" fill="${soft}" stroke="${ink}"/>`:''}
 </g>
 <path d="M${x} ${y} L${mid?193:240} ${y} L${mid?255:261} ${mid?54:103} H${mid?271:273}" fill="none" stroke="white" stroke-width="3.8"/>
 <path d="M${x} ${y} L${mid?193:240} ${y} L${mid?255:261} ${mid?54:103} H${mid?271:273}" fill="none" stroke="${ink}" stroke-width="1.4"/>
 <circle cx="${x}" cy="${y}" r="${cortex?0:5.25}" fill="${ink}" stroke="white" stroke-width="2"/>
 ${mid?`<g transform="translate(311 54)" stroke="#889da9" stroke-width="1.15">
 <path fill="#e9eff2" d="M0 -24 C8 -31 23 -28 26 -18 C36 -12 47 -5 44 11 Q42 28 25 30 Q13 29 6 13 Q0 6 -6 13 Q-13 29 -25 30 Q-42 28 -44 11 C-47 -5 -36 -12 -26 -18 C-23 -28 -8 -31 0 -24Z"/>
 <ellipse cy="-13" rx="3.3" ry="2.2" fill="white"/><circle cx="-13" cy="-1" r="6" fill="#cfdae1"/><circle cx="13" cy="-1" r="6" fill="#cfdae1"/>
 <path d="M9 12 Q25 7 38 -5 Q37 9 13 17Z M-9 12 Q-25 7 -38 -5 Q-37 9 -13 17Z" fill="${ink}" stroke="${ink}"/>
 </g>
 <path d="M287 65 L287 92 H311" fill="none" stroke="${ink}" stroke-width="1.2"/>`:''}
 <g fill="${ink}" font-size="14" font-weight="700" text-anchor="middle">
 <text x="311" y="${mid?112:(label2?79:88)}">${label1}</text>
 ${label2?'<text x="311" y="95">'+label2+'</text>':''}
 </g>
 ${mid?'<text x="311" y="130" font-size="12" fill="#506a79" text-anchor="middle">Midbrain section</text>':''}
 </svg>`;
}
function rankedTissues(row,n){
 const regions=Object.keys(tissueNames);
 if(!row||!regions.every(k=>row[k]?.trim() && Number.isFinite(+row[k]) && +row[k]>=0))return null;
 const sorted=regions.map(k=>({k,name:tissueNames[k],value:+row[k]})).sort((a,b)=>b.value-a.value);
 return sorted[0].k===n.gtex_highest_neural_region_key && sorted[0].value===+n.gtex_maximum_tpm && sorted[0].value>sorted[1].value ? sorted : null;
}
function regionalPanel(n){
 const k=n.gtex_highest_neural_region_key;
 const ordered=rankedTissues(find(regional,key(n.gene_symbol)),n);
 const next=ordered?.[1];
 const chart=ordered?`<details class="tissue-details"><summary>All 13 neural tissues</summary>
 <p>Median RNA expression in transcripts per million (TPM). Bars start at zero and scale to the highest median for this gene.</p>
 <ol class="tissues">${ordered.map((r,i)=>`<li><span>${r.name}</span><span class="tissue-bar" aria-hidden="true"><i style="width:${r.value/ordered[0].value*100}%"></i></span><span title="${r.value} TPM">${tpm(r.value)}</span></li>`).join('')}</ol>
 <a href="#downloads" data-download="regional">Download GTEx matrix · CSV</a></details>`:'<p>Full regional profile unavailable. The peak shown comes from the reviewed expression summary.</p>';
 return `<section class="gtex" aria-label="Regional RNA expression">
 <div class="tissue-top">Highest median RNA expression <span>13 tissues</span></div>
 <div class="peak"><strong>${safe(n.gtex_highest_neural_region)}</strong> <span>${tpm(n.gtex_maximum_tpm)} TPM</span></div>
 ${brainLocator(k)}
 ${next?`<div class="next"><span>Next highest</span><strong>${next.name}</strong> <span>${tpm(next.value)} TPM</span></div>`:''}
 </section>
 <p class="map-note">Blue marks the approximate location of the highest median across 13 neural tissues. A peak alone does not establish tissue specificity or selective vulnerability.</p>
 ${chart}`;
}

function expression(r){
 const g=id(r),n=find(neur,g),s=find(refs,g),rows=contrasts?.filter(z=>key(z.gene_symbol)===g);
 let t='<div class="context"><p>Expression and annotations provide context only.</p>';
 if(s)t+='<div class="structure-row"><div><strong>Structure and disorder</strong><small>AlphaFold DB · v'+safe(s.model_version)+' · '+safe(s.model_length)+' aa</small></div><button class="primary" id="view3d" aria-haspopup="dialog">View 3D model</button></div>';
 if(atlasViews&&n)t+='<div class="structure-row vx-cells"><div><strong>Cell-class expression · Allen</strong><small>Peak · '+safe(n.allen_highest_cell_class)+'</small></div><button id="viewCells" data-panel="cell" aria-haspopup="dialog">View cell classes</button></div>';
 t+=n?'<h3>Regional expression · GTEx</h3>'+regionalPanel(n)+pair('Regional specificity τ',fmt(n.gtex_regional_tau))+pair('Effective breadth',fmt(n.gtex_effective_breadth,2)+' / 13')+
 (atlasViews?'':'<h3>Reference cell classes · Allen</h3>'+pair('Highest expression',n.allen_highest_cell_class)+pair('Cell-class specificity τ',fmt(n.allen_cell_class_tau))+pair('Peak class retained',n.allen_dominant_class_retention_n_of_4+' of 4 donor omissions'))+
 '<h3>Integrated neural context</h3>'+pair('Specificity',fmt(n.integrated_neural_context_specificity))+pair('Entropy-based specificity',fmt(n.integrated_entropy_context_specificity))+'<p>'+safe(neuralProfile(n))+' Specificity summarizes how expression varies across regions and cell classes.</p>':'<p>Neural expression data unavailable.</p>';
 t+='<details><summary>Neuronal contrasts'+(rows?.length?' ('+rows.length+')':'')+'</summary>';
 if(!rows?.length)t+=rows?'<p>No prespecified contrast for this protein.</p>':'<p>Contrast data unavailable.</p>';
 else {
 t+='<p>'+safe(rows[0].reference_context)+'. Paired Δ is vulnerable minus comparator expression on the log₂ CPM scale. Positive values indicate higher expression in the vulnerable population.</p>';
 if(rows.length>1)t+='<p>Results depend on comparator choice. The global adjustment covers all three comparisons.</p>';
 for(const x of rows)t+='<h4>'+safe(x.vulnerable_population)+' vs '+safe(x.comparator_population)+'</h4>'+pair('Paired donors',x.n_paired_donors)+pair('Mean paired Δ',fmt(x.gene_mean_delta_log2_cpm))+pair('95% CI',fmt(x.gene_ci_low)+' to '+fmt(x.gene_ci_high))+pair('Exact P',Number(x.gene_exact_p).toPrecision(3))+pair('Within-contrast q',Number(x.gene_q_within_contrast).toPrecision(3))+(rows.length>1?pair('Global q',Number(x.gene_q_global_family).toPrecision(3)):'')+pair(x.n_genes_in_aggregate+'-gene aggregate Δ',fmt(x.aggregate_mean_delta_log2_cpm))+pair('Aggregate exact P',Number(x.aggregate_exact_p).toPrecision(3))+'<p>'+safe(x.detection_status)+'</p>';
 t+='<p>Baseline expression alone does not establish selective vulnerability.</p>'}
 t+='</details><details><summary>Misfolding annotations · '+safe(r['Misfolding-feature burden'])+'</summary>'+keys.slice(18,23).map(k=>pair(k,r[k])).join('')+'<p>Broad aggregation or inclusion terms are descriptive and excluded from the four-component count. Annotation burden does not measure misfolding risk.</p></details>';
 if(s)t+='<details><summary>Structure and disorder</summary><button id="view3d-more" aria-haspopup="dialog">View 3D model</button>'+pair('UniProt disorder coverage',s.unique_aa+' / '+s.uniprot_length+' ('+fmt(s.coverage_pct,2)+'%)')+pair('AlphaFold model',s.model_entity_id+' v'+s.model_version)+pair('Model length',s.model_length)+pair('Model pLDDT below 50',fmt(s.pct_lt50,2)+'%')+'<p>Each percentage uses its own reference length. Low model confidence does not establish disorder.</p><a target="_blank" rel="noopener" href="https://www.uniprot.org/uniprotkb/'+s.uniprot_accession+'/entry">UniProt '+s.uniprot_accession+' <svg class="external-arrow" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12 12 2M3 2h9v9"/></svg></a></details>';else t+='<p>Structure data unavailable.</p>';
 return t+'</div>'
}
function card(){
 const r=record(focusGene),el=$('card');if(!r){el.innerHTML='<p>Clear a filter to see protein details.</p>';return}
 const g=id(r),l=letter(r);
 el.innerHTML='<div class="eyebrow">Protein record &nbsp; / &nbsp; Rank '+r[rank]+'</div><div class="genehead"><h2>'+label(g)+'</h2><div class="actions"><button class="plain" id="link">Copy link</button>'+(atlasViews?'<button data-panel="report" aria-haspopup="dialog">Report ↓</button>':'')+'<button id="add">'+(chosen.includes(g)?'Remove':'+ Compare')+'</button></div></div><p>'+safe(r['Full protein name'])+'</p><div class="meta">'+safe(r['Disease class'])+' <span>·</span> '+r['Cohort status']+' cohort</div>'+
 '<div class="summary"><div class="pair"><span>Comparative state</span><strong class="stateline">'+badge(l)+names[l]+'</strong></div>'+pair('Main limitation',r['Dominant limitation'])+pair('Recommendation',r[action])+'</div>'+
 '<div class="tabs">'+['Evidence','Context','All fields'].map(k=>'<button aria-pressed="'+(mode===k)+'" data-tab="'+k+'">'+k+'</button>').join('')+'</div>'+
 (mode==='Evidence'?evidence(r):mode==='Context'?expression(r):keys.map(k=>'<div class="field"><span>'+safe(displayName(k))+'</span>'+safe(displayValue(k,r[k]))+'</div>').join('')+'<details><summary>Full-precision release fields</summary>'+Object.entries(find(source,g)).map(([k,v])=>'<div class="field"><span>'+k+'</span>'+safe(v)+'</div>').join('')+'</details>')+
 '<details><summary>External resources</summary><p>External records may differ from the frozen release.</p><div class="links">'+[['UniProt','https://www.uniprot.org/uniprotkb/'+(find(refs,g)?.uniprot_accession||'?query='+g)],['ClinVar','https://www.ncbi.nlm.nih.gov/clinvar/?term='+g+'%5Bgene%5D'],['AlphaFold','https://alphafold.ebi.ac.uk/search/text/'+g],['PubMed','https://pubmed.ncbi.nlm.nih.gov/?term='+g+'%20neurodegeneration']].map(([k,v])=>'<a rel="noopener noreferrer" target="_blank" href="'+v+'">'+k+' <svg class="external-arrow" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12 12 2M3 2h9v9"/></svg></a>').join('')+'</div></details>'+
 '<div class="buttonrow"><button id="save">Download '+label(g)+' CSV</button><button class="back" id="back">Back to list ↑</button></div>';
 $('add').onclick=()=>toggle(g);$('link').onclick=()=>copy(publicPath+'?gene='+g+'&tab='+encodeURIComponent(mode));$('save').onclick=()=>download([r],g);$('back').onclick=()=>$('atlas').scrollIntoView();
 el.querySelectorAll('#view3d,#view3d-more').forEach(b=>b.onclick=()=>openStructure(find(refs,g)));
 el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{mode=b.dataset.tab;card();sync();el.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
}
function comparison(){
 const records=chosen.map(record);
 const examplePair=chosen.length===2&&chosen.includes('GRN')&&chosen.includes('OPTN');
 const intro=examplePair
  ? 'GRN and OPTN both belong to State B. GRN has stronger clinical anchoring and meets the criteria for assay development. The Atlas recommends discovery-focused follow-up for OPTN.'
  : 'Choose two or three proteins. Proteins in the same state can have different recommended actions.';
 $('body').innerHTML='<p>'+intro+'</p><div class="dialogtools">'+[0,1,2].map(i=>'<select aria-label="Protein '+(i+1)+'"><option value="">Select protein</option>'+data.map(id).sort().map(g=>'<option value="'+g+'" '+(chosen[i]===g?'selected':chosen.includes(g)?'disabled':'')+'>'+label(g)+'</option>').join('')+'</select>').join('')+'<button id="example">Compare GRN and OPTN</button></div>'+
 (chosen.length>1?'<div class="dialogtools"><label class="check"><input type="checkbox" id="diff" '+(diff?'checked':'')+'>Differences only</label>'+(atlasViews?'<button data-panel="proof">Evidence</button><button data-panel="why">Actions</button>':'')+'<button id="copycmp">Copy comparison link</button><button id="savecmp">Download CSV</button></div><div class="scroll"><table><thead><tr><th>Field</th>'+chosen.map(g=>'<th>'+label(g)+'</th>').join('')+'</tr></thead><tbody>'+keys.slice(1).map(k=>{
 let changed=new Set(records.map(x=>displayValue(k,x[k]))).size>1;
 return diff&&!changed?'':'<tr class="'+(changed?'changed':'')+'"><td>'+safe(displayName(k))+'</td>'+records.map(r=>'<td>'+safe(displayValue(k,r[k]))+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div><p class="note">Shading identifies differences in the 25-field browser table. Scores are rounded to three decimal places. The CSV includes all fields.</p>':'');
 $('body').querySelectorAll('select').forEach((el,i)=>el.onchange=()=>{chosen[i]=el.value;chosen=chosen.filter(Boolean);comparison();render()});
 $('example').onclick=()=>{chosen=['GRN','OPTN'];comparison();render()};
 if(chosen.length>1){$('diff').onchange=()=>{diff=$('diff').checked;comparison();sync()};$('copycmp').onclick=()=>copy(publicPath+'?compare='+chosen.join(',')+(diff?'&diff=1':''));$('savecmp').onclick=()=>download(records,chosen.join('_'))}
}
function openPage(p){
 page=p;sync();$('title').textContent={downloads:'Data and provenance',guide:'Reading the Atlas',compare:'Compare proteins'}[p];
 if(p==='compare')comparison();
 if(p==='downloads'){
 $('body').innerHTML='<p>Atlas v'+safe(meta.atlas_release_version)+' · Browser '+safe(meta.browser_version)+'. The release table is the authoritative record. Browser scores are rounded for display.</p><div class="downloads">'+[
 ['release','Atlas release','34 proteins · 18 fields · Full precision'],['browser','Browser table','34 proteins · 25 fields · Includes expert comparison and annotations'],['dict','Data dictionary','Definitions and sources for all 25 browser fields'],['decision','Recommendation inputs','Cohort-wide values used to explain the three observed actions'],['expert','Expert comparison','Blinded consensus and Atlas assignments'],['mis','Misfolding annotations','Refined components and UniProt feature coverage'],['structure','Structural context','UniProt and AlphaFold identifiers and separate reference lengths'],['neural','Neural expression','Regional, cell-class and integrated summaries'],['disease','Neuronal contrasts','43 gene-level contrasts across three settings'],['archive','Expression source archive','Reviewed tables, source summaries and robustness analyses · ZIP'],['views','Interactive views','Seven layers, PCA, frontier and Allen cell profiles · JSON'],['metadata','Release metadata','Versions, provenance and SHA-256 checksums · JSON']].map(([k,title,desc])=>'<a href="#downloads" data-download="'+k+'">'+title+' ↓<small>'+desc+'</small></a>').join('')+'</div><h3>Resource citation</h3><p style="overflow-wrap:anywhere">'+safe(meta.suggested_citation)+'</p><button id="cite">Copy citation</button><p class="note">Original Atlas materials are dedicated under CC0 1.0. Third-party data retain their own terms. Code is MIT licensed.</p>';$('cite').onclick=()=>copy(meta.suggested_citation)}
 if(p==='guide'){
 $('body').innerHTML='<p>Use the magnifying glass in the header to find tools such as Download report or View 3D model. You can also press Ctrl+K or ⌘K.</p><p>Search all 25 fields or filter by state, disease class, action or cohort. Select a protein to view its evidence. Check two or three proteins to compare them.</p><p>The Atlas map shows the full cohort. Explore evidence coverage, recommendations and protein reports. The Context tab includes cell-class expression and the interactive 3D model. Closing a window preserves your filters.</p><h3>Scientific interpretation</h3><p>In Evidence, hover over, focus or tap ⓘ for a definition. Scientific interpretation explains each recommendation and presents AI-assisted commentary on biological context and research considerations. These summaries are part of the release and do not influence rankings or actions. The browser sends no data to an AI service.</p><h3>Comparative states</h3>'+Object.keys(names).map((l,i)=>'<div class="legend">'+badge(l)+'<strong>'+names[l]+'</strong><span>'+['Discovery-oriented evidence profiles.','Assay-sparse profiles with stronger clinical documentation overall.','Profiles linked to existing assay resources.'][i]+'</span></div>').join('')+'<h3>State, action and rank</h3><p>Clustering grouped proteins by nine evidence features. Separate rules assigned follow-up actions. GRN and OPTN both belong to State B. Their clinical anchoring differs, leading to different recommendations.</p><button class="primary" id="demo">Compare GRN and OPTN</button><h3>How to interpret the numbers</h3><p>Rank 1 indicates the highest priority in this cohort. Evidence completeness measures the fraction of seven layers present. A recorded absence counts as a populated flag in the release file. Missing assay records refer to MaveDB and ProteinGym in this release.</p><p>Stability is the proportion of 1,000 feature resamples that retained the original state with fixed reference centroids. Expert agreement compares the action with a blinded majority decision for eligible proteins. Neither measure estimates clinical accuracy.</p><p>Expression, misfolding annotations and structural confidence provide biological context. They were examined after recommendations were fixed.</p><details><summary>Browser field definitions</summary>'+(dict?.map(r=>'<div class="field"><b>'+safe(displayName(r.column_name))+'</b><p>'+safe(r.description)+'</p></div>').join('')||'<span>Dictionary unavailable.</span>')+'</details>';
 $('demo').onclick=()=>{chosen=['GRN','OPTN'];openPage('compare');render()}}
 if(p==='guide'||p==='downloads'){
  const manual=document.createElement('a');
  manual.href="Atlas_User_Guide_v1.4.2.pdf";
  manual.download="Atlas_User_Guide_v1.4.2.pdf";
  manual.id="guide-pdf";
  manual.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg> Download user guide (PDF)';
  $('body').prepend(manual);
 }
 if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0
}
// State profiles describe the reviewed release. Count recommendations independently.
const profiles={
 A:'Clinical documentation is limited. This release contains no matching MaveDB or ProteinGym records.',
 B:'Clinical documentation is stronger than in State A. Both states lack matching assay records in this release.',
 C:'Assay records in MaveDB or ProteinGym provide a reference for assessing new evidence and remaining gaps.'
};
function showStates(){
 $('states').innerHTML=Object.keys(names).map(l=>{
  const members=data.filter(r=>letter(r)===l);
  const counts=new Map();
  for(const r of members)counts.set(r[action],(counts.get(r[action])||0)+1);
  const [typical,n]=[...counts].sort((a,b)=>b[1]-a[1])[0];
  return `<button type="button" data-s="${l}" style="--tone:var(--${l})" aria-labelledby="name-${l} total-${l}" aria-describedby="profile-${l} action-${l} state-help" aria-controls="grid">
   <span class="state-head"><span id="name-${l}"><span class="state-tag">State ${l}</span>${names[l]}</span><span class="state-total" id="total-${l}">${members.length} proteins</span></span>
   <span class="state-profile" id="profile-${l}">${profiles[l]}</span>
   <span class="state-action" id="action-${l}"><span class="action-label">Most common action</span> <strong>${safe(typical)}</strong> <span class="state-ratio">${n} of ${members.length}</span></span>
  </button>`;
 }).join('');
}
function showStateExample(){
 const previous=chosen, previousDiff=diff;
 chosen=['GRN','OPTN'];diff=false;
 openPage('compare');
 $('modal').addEventListener('close',()=>{chosen=previous;diff=previousDiff;render()},{once:true});
}
async function init(){
 await startRelease();
 [regional,decisions,refs,neur,contrasts,dict]=await Promise.all(['regional','decision','structure','neural','disease','dict'].map(k=>load(k).catch(()=>{warnRelease(({regional:'The GTEx matrix',decision:'The recommendation input table',structure:'The structure table',neural:'The expression summary',disease:'The neuronal contrast table',dict:'The field dictionary'})[k]+' is unavailable.');return null})));
 try{
  const bundle=await load('views');
  if(bundle.revision!==meta.data_revision||Object.keys(bundle.proteins).length!==34||!data.every(r=>{
   const g=id(r),x=bundle.proteins[g],n=find(neur,g);
   return x?.state===letter(r)&&x.action===r[action]&&x.layers.length===7&&x.layers.reduce((a,b)=>a+b)===Math.round(+r['Evidence completeness']*7)&&x.coords.length===5&&x.cl.length===11&&(!n||x.cl[0][0]===n.allen_highest_cell_class)
  }))throw Error('Invalid views');
  installViews(bundle);atlasViews=bundle.proteins;$('openAtlas').hidden=false
 }catch(error){$('viewError').hidden=false;console.warn('Extended views unavailable',error)}
 showStates();
 $('state-demo').onclick=showStateExample;
 $('states').onclick=e=>{let s=e.target.closest('[data-s]')?.dataset.s;if(s){L=s===L?'':s;render(true)}};
 Object.entries(filters).forEach(([k,h],i)=>{const el=$(k);el.add(new Option(titles[i],''));for(const x of [...new Set(data.map(r=>r[h]))].sort())el.add(new Option(x,x));el.value=[...el.options].find(o=>key(o.value)===key(params.get(k)||''))?.value||'';el.onchange=()=>render(true)});
 L=(params.get('state')||'').match(/^(?:State )?([ABC])(?:\b|$)/i)?.[1]?.toUpperCase()||'';
 $('q').value=params.get('q')||'';$('q').oninput=()=>render(true);
 $('reset').onclick=$('reset2').onclick=reset;$('copy').onclick=()=>copy(publicPath+params.toString().replace(/^(.+)/,'?$1')+url.hash);$('csv').onclick=()=>download(visible,'filtered');
 $('cols').onclick=e=>{const k=e.target.dataset.sort;if(k){asc=order!==k||!asc;order=k;render(true);e.target.blur();$('cols').querySelector('[data-sort="'+k+'"]').focus({preventScroll:true})}};
 $('rows').onclick=e=>{const g=e.target.closest('[data-g]')?.dataset.g;if(!g)return;if(e.target.tagName==='INPUT'){toggle(g);$('rows').querySelector('[data-g="'+g+'"] input').focus({preventScroll:true})}else selectGene(g,true)};
 $('tray').onclick=e=>{if(e.target.dataset.drop)toggle(e.target.dataset.drop)};
 $('modal').onclose=()=>{page='';sync()};$('close').onclick=()=>$('modal').close();
 for(const k of ['guide','downloads','compare'])$(k).onclick=e=>{e.preventDefault();openPage(k)};
 $('explore').onclick=e=>{e.preventDefault();$('q').focus()};
 chosen=[...new Set((params.get('compare')||params.get('selected')||'').split(',').map(key).filter(g=>record(g)))].slice(0,3);
 const modal=params.has('compare')?'compare':url.hash.slice(1), requested=params.get('gene');
 focusGene=record(requested)?.Gene||'';diff=params.get('diff')==='1';if(keys.includes(params.get('sort')))order=params.get('sort');asc=params.get('dir')!=='desc';
 if(['Context','All fields'].includes(params.get('tab')))mode=params.get('tab');
 $('status').hidden=true;$('app').hidden=false;render();
 installToolFinder();
 if(['compare','downloads','guide'].includes(modal))openPage(modal);
 else if(requested&&focusGene===key(requested)){const row=document.querySelector('tr.selected');$('grid').scrollTop=Math.max(0,row.getBoundingClientRect().top-$('grid').getBoundingClientRect().top-85);if(innerWidth<=1050)$('card').scrollIntoView()}
 else if(requested)notify('Requested gene is absent or outside the current filters.')
}
// Version-matched AlphaFold DB monomer models. Only the selected file is requested.
const pinnedPdb={
 "AF-O60260-F1-model_v6.pdb": "ac3b46c4a2734d8f132c99368bc161358a2848f1f0c9517909c2f1dace257713",
 "AF-P00441-F1-model_v6.pdb": "20ac13c6ab3dce8a05a6ff4768cb74c436413879db4d6b762a2bef91b743ab95",
 "AF-P02649-F1-model_v6.pdb": "71e53a341103c27e4425965517fde47df4120e1a61c69c2e538b3ee64e5408ec",
 "AF-P04062-F1-model_v6.pdb": "b1d56a3c8b08facf27930d9f9ee4b98d84aea8f4304181fb77af32a574ce68b0",
 "AF-P04156-F1-model_v6.pdb": "054d4a47519403262b5d8da3b12c1e8da7fe700055985497f7bb61d6d55c9a8e",
 "AF-P05067-F1-model_v6.pdb": "62a4cde3cd6fd44cc88533552d103eb06f99ac31e49f57e07f0c4714f42f1c22",
 "AF-P07737-F1-model_v6.pdb": "9489c0e5cd7177e570c4034f2b5ac3c4ef3a004f074065783e2791a9bd6c31c9",
 "AF-P09651-F1-model_v6.pdb": "c85a30cf62f3d79aa46d4e3d53789f86a30e9b8eaf592f5d271c9b7f87708efc",
 "AF-P10636-9-F1-model_v6.pdb": "486e5818be3594d5476979d88158978b6773b2ffa7c55fc5d5a1071c95a0204f",
 "AF-P22626-F1-model_v6.pdb": "881e9aff266090724f62161169fb22ba937496e4a26333ebf3901dbd11be6a68",
 "AF-P28799-F1-model_v6.pdb": "fccb6cbe5791cc3f9cd9ce2eecb32323b78bd3c8eafc67143ad3da89d53a73ee",
 "AF-P31483-F1-model_v6.pdb": "4518cb8636e7ba7479fea65592fba55955d00729bcde150df0ee6e9b54ccc747",
 "AF-P35637-F1-model_v6.pdb": "166703b3c6f82c02779d2231d899c08ea088926879895a4340fa35eab7c89492",
 "AF-P37840-F1-model_v6.pdb": "bef9b9c64f0a002d00320c22e1d220341aca3c4704b09d6bfd953f30044ed44b",
 "AF-P43243-F1-model_v6.pdb": "d1a77c8588b00231b6f3c002309d77a323b83e4551a2f1678751ffdf5e22926f",
 "AF-P49768-F1-model_v6.pdb": "07d7235f72948937290bd01e076effd270e361f7d288950abb00b91626626ccf",
 "AF-P49810-F1-model_v6.pdb": "7911dde566ba4450ea9c11acc6231a336a8e2598d2e34ec806af6244e145f5fe",
 "AF-P50995-F1-model_v6.pdb": "f5b816c326d00648013f45d8316a5db929de0c12b3a2b2c3f7f2683a23fc2b63",
 "AF-P55072-F1-model_v6.pdb": "ab6e263d116bbe487d9322e62a17c1b2afdcb4ff62ddf6fc7a1df9536d1b6b5d",
 "AF-Q12840-F1-model_v6.pdb": "4a4d9248ecf3233d1c02712bb976701a45d58ddedc5aafea26798dbb8a75a16d",
 "AF-Q13148-F1-model_v6.pdb": "bc613cf7e5082034080715b783822b76348204cc79b469a36fa2ad39583fe4cb",
 "AF-Q13501-F1-model_v6.pdb": "82dd4526160660667d9c41793d08203bacd049ae1eec5c18205dda9bfd287460",
 "AF-Q5S007-F1-model_v6.pdb": "a17abab9d68b928eb027c5b5cef2ef937c62186fb4ba96b545212a96898e521a",
 "AF-Q8WYQ3-F1-model_v6.pdb": "b4d241cf393635e2c18b565c9af0309ca951363e86bf00b4910aa7f8195372aa",
 "AF-Q96CV9-F1-model_v6.pdb": "80701bffabca10c8da66783db71aa5e30ddc6a0e7ef03f34f1134452c5d94d06",
 "AF-Q96LT7-F1-model_v6.pdb": "2b7ca70e867f97d636caf753216ad7c6e594d7094862a54237cb4c7299e25ccc",
 "AF-Q96PY6-3-F1-model_v6.pdb": "86e488331cb99d022e8f8bf34c9d7d763c96b8a629d794f53a85858f8a3e1308",
 "AF-Q96QK1-F1-model_v6.pdb": "c3ecc8ffc630e8c510e9f068e12181c4fbb4465c27de85628b22b0508272c4e3",
 "AF-Q99497-F1-model_v6.pdb": "a652d67b17528da0c92a639cf99e4d52dfd3477242e09e6f514fba4c980fa217",
 "AF-Q9BXM7-F1-model_v6.pdb": "4be3d76db0d377ae9eee96522c7c286153bb6a370ed36ea6f4aaab30a13768ba",
 "AF-Q9NZC2-F1-model_v6.pdb": "0aa26280e415c931f88c67ccc68876c7effab51b04a6bb34a71db17782c83d26",
 "AF-Q9UHD2-F1-model_v6.pdb": "3b5f25587294b340eaacb99bed01a7a4b5522edfda071d1d82fe681fcd27d2f2",
 "AF-Q9UHD9-F1-model_v6.pdb": "0c0a0719a364a56d121e87fa39206ca8388b02677872b25278d8737f5291bb5a",
 "AF-Q9UQN3-F1-model_v6.pdb": "c5bde26522e228a7f37865a1ec2b01a1cec4bac35ba9350493b5f61b28f49c1b"
};
const bands=[['#0053d6','Very high','90–100'],['#65cbf3','Confident','70 to <90'],['#ffdb13','Low','50 to <70'],['#ff7d45','Very low','<50']];
const band=b=>b>=90?0:b>=70?1:b>=50?2:3;
let mol, molTicket=0, molLib, molView, molFile, molPoints=[], molActive=false;
function loadMolecularViewer(){
 if(window.$3Dmol)return Promise.resolve();
 if(!molLib)molLib=new Promise((ok,fail)=>{
   const tag=document.createElement('script');
   tag.src='structures/3Dmol-min.js?v=2.5.3';
   tag.integrity='sha256-vPQiE3o0tOIGQTqKg6Z8JKGs6E4oK/OxZPa9pq60KiA=';
   tag.onload=()=>window.$3Dmol?ok():fail(Error('Library unavailable'));
   tag.onerror=()=>fail(Error('Library unavailable'));document.head.append(tag)
 }).catch(err=>{molLib=null;throw err});
 return molLib
}
async function modelBytes(name){
 const res=await fetch('structures/'+name);
 if(!res.ok)throw Error('Model unavailable');
 return await res.arrayBuffer();
}
function resetMolecule(){
 mol.removeAllShapes();mol.setView(molView.slice());mol.render();
 $('mol-slider').value=1;$('mol-readout').textContent='Select a residue';
}
function inspectResidue(i){
 const pt=molPoints[i-1];if(!pt)return;
 $('mol-slider').value=i;
 $('mol-readout').textContent=pt.resn+' '+i+' · pLDDT '+pt.b.toFixed(2)+' · '+bands[band(pt.b)][1];
 if(molActive){
  mol.removeAllShapes();
  mol.addSphere({center:{x:pt.x,y:pt.y,z:pt.z},radius:2.1,color:'#941456',opacity:0.94});
  mol.render();
 }
}
function manipulate(cmd){
 if(!molActive)return;
 if(cmd==='reset'){resetMolecule();return}
 if(cmd==='plus'||cmd==='minus')mol.zoom(cmd==='plus'?1.22:1/1.22);
 else mol.rotate(cmd==='left'||cmd==='up'?-12:12,cmd==='up'||cmd==='down'?'x':'y');
 mol.render();
}
function resetScene(){
 molActive=false;molPoints=[];
 if(mol && $('mol-dialog').open)mol.clear();
 if(molFile)URL.revokeObjectURL(molFile);
 molFile=null;$('mol-pdb').hidden=true;$('mol-pdb').removeAttribute('href');
 $('mol-strip').hidden=true;$('mol-buttons').hidden=true;
}
$('mol-close').onclick=()=>$('mol-dialog').close();
$('mol-dialog').addEventListener('close',()=>{molTicket++;resetScene()});
$('mol-buttons').onclick=e=>{if(e.target.dataset.mol)manipulate(e.target.dataset.mol)};
$('mol-slider').oninput=e=>inspectResidue(+e.target.value);
$('mol-view').onkeydown=e=>{
 const cmd={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'plus','=':'plus','-':'minus',Home:'reset'}[e.key];
 if(cmd){e.preventDefault();manipulate(cmd)}
};
function residueStrip(points){
 const track=$('mol-track'),canvas=track.getContext('2d');track.width=points.length;
 points.forEach((p,i)=>{canvas.fillStyle=bands[band(p.b)][0];canvas.fillRect(i,0,1,track.height)});
 $('mol-slider').max=points.length;$('mol-slider').value=1;
 $('mol-readout').textContent='Select a residue';$('mol-length').textContent=points.length;
 $('mol-strip').hidden=false;
}
async function openStructure(s){
 const ticket=++molTicket;
 resetScene();
 $('mol-dialog').dataset.gene=key(s.gene_symbol);
 const id=s.model_entity_id, file=id+'-model_v'+s.model_version+'.pdb';
 const current=()=>ticket===molTicket && $('mol-dialog').open;
 $('mol-title').textContent=label(key(s.gene_symbol))+' · Predicted structure';
 $('mol-id').textContent=id+' · v'+s.model_version+' · '+s.model_length+' residues';
 $('mol-source').href='https://alphafold.ebi.ac.uk/entry/'+encodeURIComponent(id);
 $('mol-legend').innerHTML=bands.map(([c,a,b])=>'<div><i style="background:'+c+'"></i><b>'+a+'</b><span>'+b+'</span></div>').join('');
 $('mol-stat').textContent='Residues below pLDDT 50 · '+fmt(s.pct_lt50,2)+'%';
 $('mol-iso').hidden=s.model_length===s.uniprot_length;
 $('mol-iso').textContent='Isoform '+id.slice(3,-3)+' has '+s.model_length+' residues. The Atlas UniProt reference has '+s.uniprot_length+'. Positions here use model numbering.';
 $('mol-wait').hidden=false;$('mol-wait').textContent='Loading the verified model…';
 $('mol-dialog').showModal();$('mol-dialog').scrollTop=0;
 try{
  if(!Object.hasOwn(pinnedPdb,file))throw Error('Unknown model');
  const bytes=await modelBytes(file);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==pinnedPdb[file])throw Error('Model mismatch');
  if(!current())return;
  const pdb=new TextDecoder().decode(bytes);
  const points=pdb.split('\n').filter(l=>l.startsWith('ATOM  ')&&l.slice(12,16).trim()==='CA').map(l=>({resn:l.slice(17,20).trim(),resi:+l.slice(22,26),x:+l.slice(30,38),y:+l.slice(38,46),z:+l.slice(46,54),b:+l.slice(60,66)}));
  const low=points.filter(x=>x.b<50).length;
  if(points.length!==+s.model_length||Math.abs(low*100/points.length-Number(s.pct_lt50))>1e-6||points.some((p,i)=>p.resi!==i+1))throw Error('Residue mismatch');
  molFile=URL.createObjectURL(new Blob([bytes],{type:'chemical/x-pdb'}));
  $('mol-pdb').href=molFile;$('mol-pdb').download=file;$('mol-pdb').hidden=false;
  molPoints=points;residueStrip(points);
  $('mol-stat').innerHTML='<strong>'+low+' of '+points.length+' residues</strong> ('+fmt(s.pct_lt50,2)+'%) have pLDDT below 50.';
  try {
   await loadMolecularViewer();if(!current())return;
   if(!mol)mol=window.$3Dmol.createViewer($('mol-view'),{backgroundColor:'#f8fafc',antialias:true});
   mol.resize();mol.clear();
   const m=mol.addModel(pdb,'pdb',{keepH:false});
   if(m.selectedAtoms({atom:'CA'}).length!==points.length)throw Error('Renderer count mismatch');
   mol.setStyle({},{cartoon:{colorfunc:a=>bands[band(a.b)][0],arrows:true}});
   mol.setClickable({atom:'CA'},true,atom=>inspectResidue(atom.resi));
   mol.setView([0,0,0,0,0,0,0,1]);mol.zoomTo();
   // Fit the backbone in the available area with the default 3Dmol 2.5.3 camera.
   const dims=['x','y','z'].map(k=>{const all=points.map(p=>p[k]);return [Math.min(...all),Math.max(...all)]});
   const [cx,cy,cz]=dims.map(([lo,hi])=>(lo+hi)/2);
   const aspect=$('mol-view').clientWidth/$('mol-view').clientHeight;
   const distance=Math.max(...points.map(p=>p.z-cz+Math.max((Math.abs(p.x-cx)+2)/aspect,Math.abs(p.y-cy)+2)/(.79*Math.tan(Math.PI/18))));
   mol.setView([-cx,-cy,-cz,150-distance,0,0,0,1]);mol.render();
   molView=mol.getView();molActive=true;$('mol-wait').hidden=true;$('mol-buttons').hidden=false;
  }catch(err){
   if(current())$('mol-wait').textContent='3D rendering unavailable. Check WebGL and the viewer files. The confidence strip and verified PDB download remain available.';
  }
 }catch(err){
  if(current())$('mol-wait').textContent='The model could not be loaded or verified. Check the structures folder or open AlphaFold DB.';
 }
}

// The main explorer owns filters and comparison selections. Dialog choices stay local.
function installViews(bundle) {
 const dlg=$('study'),root=$('lab').attachShadow({mode:'open'});
 const lab=document.createElement('div'),style=document.createElement('style');
 style.textContent=$('toolStyle').content.textContent;
 root.append(style,lab);
 const entries=bundle.proteins,idx=Object.keys(entries).sort(),coords=Object.fromEntries(idx.map(g=>[g,entries[g].coords]));
 const D=Object.fromEntries(idx.map(k=>[label(k),entries[k]]));
 const genes=Object.keys(D),f=x=>fmt(x),escapeText=safe;
 let paired,gene,other,third,group,picked,detail,diff,section,front,zoom;
 const panels={map:['Atlas map','Map'],proof:['Evidence fingerprint','Evidence'],cell:['RNA expression by cell class','Cells'],why:['Recommendation criteria','Actions'],report:['Protein report','Report']};
 const val=(g,k)=>+find(decisions,g)[k],sym=g=>label(g),rec=g=>record(g),cl=g=>letter(rec(g)),tone=g=>'var(--'+cl(g)+')',act=g=>rec(g)[action],nLayers=g=>Math.round(+rec(g)['Evidence completeness']*7);
const state=g=>badge(cl(g))+' '+names[cl(g)];
const select=(g,which)=>'<select class="pickGene" aria-label="'+(which?'Comparison protein':'Selected protein')+'" data-which="'+which+'">'+idx.map(k=>'<option value="'+k+'" '+(g===k?'selected':'')+(which&&gene===k?' disabled':'')+'>'+sym(k)+'</option>').join('')+'</select>';
function map(){
 const g=gene,p=rec(g),c=coords[g];
 return `<div class="map-wrap"><div class="map-main"><div class="map-tabs"><button data-do="pca" aria-pressed="${!front}">Evidence PCA</button><button data-do="front" aria-pressed="${front}">Priority frontier</button><button data-do="zoom" class="lab-zoom">${zoom?'−  Full view':'+  Zoom to selection'}</button></div>
 <div class="map-legend">${Object.keys(names).map(l=>'<span><i style="background:var(--'+l+')"></i>'+l+' · '+names[l]+'</span>').join('')}</div>
 <div class="drawmap">${scatter()}<div class="tip" hidden></div></div>
 <p class="map-note2">${front?'Dashed lines mark the medians for the 28 expansion proteins. These frontier scores differ from the cohort-wide scores used for ranking.':'The map summarizes nine evidence features across 34 proteins. Select a point or gene to view its profile.'}</p>
 </div><div class="map-card"><div class="lab-tag">Selected protein</div>
 <div class="choose">${select(g,0)}<span>Rank ${p[rank]} / 34</span></div><p>${safe(p['Full protein name'])}</p>
 <div class="state-line">${state(g)}</div>
 <div class="statbox"><div><span>${front?'Frontier readiness':'PC1'}</span><b>${fmt(c[front?2:0])}</b></div><div><span>${front?'Frontier opportunity':'PC2'}</span><b>${fmt(c[front?3:1])}</b></div></div>
 ${front?'<div class="map-pair"><span>Quadrant</span><b>'+c[4]+'</b></div>':''}
 <div class="map-pair"><span>Evidence layers</span><b>${nLayers(g)} of 7</b></div>
 <div class="map-pair"><span>Bootstrap stability</span><b>${fmt(p[st])}</b></div>
 <div class="map-rec"><span>Recommended action</span><b>${act(g)}</b></div>
 <button data-do="why" class="primary">Why this recommendation? &nbsp; →</button>
 <button data-do="record" class="plain">${visible.some(r=>id(r)===gene)?"Open protein record":"Clear filters and open record"}</button>
 </div></div>`;
}
function scatter(){
 const area=[59,678,14,355], [left,right,top,bottom]=area, ix=front?2:0,iy=ix+1;
 let [xmin,xmax,ymin,ymax]=front?[.16,.91,-.065,.93]:[-2.65,7.55,-2.8,5.05];
 let xs=front?[.2,.3,.4,.5,.6,.7,.8,.9]:[-2,0,2,4,6],ys=front?[0,.2,.4,.6,.8]:[-2,-1,0,1,2,3,4,5];
 if(zoom){
 const [dx,dy]=front?[.08,.09]:[.82,.95],cx=coords[gene][ix],cy=coords[gene][iy];
 xmin=cx-dx;xmax=cx+dx;ymin=cy-dy;ymax=cy+dy;
 const ticks=(a,b)=>Array.from({length:5},(_,j)=>+(a+(b-a)*(.1+j*.2)).toFixed(2)).filter(v=>!front||v>=0);
 xs=ticks(xmin,xmax);ys=ticks(ymin,ymax);
 }
 const X=v=>left+(right-left)*(v-xmin)/(xmax-xmin),Y=v=>bottom-(bottom-top)*(v-ymin)/(ymax-ymin);
 const line=(x,y,u,v,cl='gl')=>`<line class="${cl}" x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>`;
 const txt=(x,y,t,a='middle',cl='tick')=>`<text x="${x}" y="${y}" text-anchor="${a}" class="${cl}">${t}</text>`;
 let s='<svg viewBox="0 0 700 412" role="group" aria-label="Interactive protein map">';
 const x0=X(bundle.expansion_medians[0]),y0=Y(bundle.expansion_medians[1]);
 if(front&&!zoom)s+='<rect x="'+x0+'" y="14" width="'+(right-x0)+'" height="'+(y0-top)+'" fill="#eff8f5"/>'+txt(right-8,33,'Next-wave frontier','end','quad');
 for(let v of xs)s+=line(X(v),top,X(v),bottom)+txt(X(v),bottom+20,v);
 for(let v of ys)s+=line(left,Y(v),right,Y(v))+txt(left-10,Y(v)+4,v,'end');
 s+=line(left,top,left,bottom,'ax')+line(left,bottom,right,bottom,'ax')+txt(366,403,front?'Frontier readiness score':'PC1  ·  69.6% of variance','middle','axis')+'<text class="axis" transform="translate(15 190) rotate(-90)" text-anchor="middle">'+(front?'Frontier opportunity score':'PC2  ·  20.7% of variance')+'</text>';
 if(front){
 if(x0>=left&&x0<=right)s+=line(x0,top,x0,bottom,'md');
 if(y0>=top&&y0<=bottom)s+=line(left,y0,right,y0,'md');
 }
 const notes=front?{LRRK2:[11,4],NEK1:[10,-7],PINK1:[-11,-8],SOD1:[-10,4],APP:[10,4],SNCA:[-10,5],PRKN:[-10,7],PSEN1:[10,7],CHCHD10:[-10,5]}:{LRRK2:[12,4],KIF5A:[12,4],NEK1:[-12,4],PFN1:[11,4],APOE:[20,2],SQSTM1:[11,4],VCP:[-12,4],APP:[11,4],PRKN:[12,4],TARDBP:[12,4],SNCA:[12,4],SOD1:[12,4],CHCHD10:[12,5]};
 for(const g of [...idx.filter(g=>g!==gene),gene]){
  const x=X(coords[g][ix]),y=Y(coords[g][iy]),sel=g===gene,c=tone(g);
  if(x<left||x>right||y<top||y>bottom)continue;
  s+=`<g class="map-point" data-gene="${g}" role="button" tabindex="0" aria-label="${sym(g)} · State ${cl(g)}" aria-pressed="${sel}">${sel?'<circle cx="'+x+'" cy="'+y+'" r="11" fill="white" stroke="'+c+'" stroke-width="2"/>':''}<circle class="dot-core" cx="${x}" cy="${y}" r="${sel?7:5.7}" fill="${c}" stroke="#fff" stroke-width="1.25"/></g>`;
  if(sel){
   const ww=innerWidth<=670?sym(g).length*12+24:sym(g).length*8.3+20;
   const obstacles=idx.filter(k=>k!==g).map(k=>[X(coords[k][ix]),Y(coords[k][iy])]).filter(([a,b])=>a>=left&&a<=right&&b>=top&&b<=bottom);
   const choices=[];
   for(let dd of [32,63,96,126])for(let h of [-29,29,-57,57,-83,83])for(let side of [1,-1]){
    let px=x+dd*side,py=y+h,start=px-(side<0?ww:0),end=start+ww;
    if(start<left+1||end>right||py<top+14||py>bottom-14)continue;
    let cost=dd+Math.abs(h);
    for(let [a,b] of obstacles){
     if(a>start-10&&a<end+10&&Math.abs(b-py)<22)cost+=2000;
     let l=Math.max(0,Math.min(1,((a-x)*dd*side+(b-y)*h)/(dd*dd+h*h)));
     if(l>.13&&Math.hypot(a-x-l*side*dd,b-y-l*h)<7)cost+=80;
    }
    choices.push([cost,side,Math.sign(h),px,py]);
   }
   const [,mx,my,xx,yy]=choices.sort((a,b)=>a[0]-b[0])[0];
   const start=xx-(mx<0?ww:0);
   s=s.replace(/<text [^>]*class="symbol">[^<]*<\/text>/g,t=>{
    const a=+t.match(/ x="([^"]+)"/)[1],b=+t.match(/ y="([^"]+)"/)[1];
    const l=t.includes('anchor="end"')?a-51:a;
    return ((l<start+ww+5&&l+51>start-5&&Math.abs(b-yy-4)<23)||(l<x+12&&l+51>x-12&&Math.abs(b-y-4)<20))?'':t
   });
   s+=line(x+8*mx,y+8*my,xx,yy,'lead')+`<rect x="${xx-(mx<0?ww:0)}" y="${yy-(innerWidth<=670?16:12)}" width="${ww}" height="${innerWidth<=670?32:24}" rx="5" fill="#15394a"/>`+txt(xx+mx*ww/2,yy+5,sym(g),'middle','pick-note');
  }else if(!zoom&&notes[g]){
   const [dx,dy]=notes[g];s+=txt(x+dx,y+dy,sym(g),dx<0?'end':'start','symbol')
  }
 }
 return s+'</svg>'
}
function compare(){
 const a=gene,b=other;
 const intro=cl(a)===cl(b)&&act(a)!==act(b)?`${sym(a)} and ${sym(b)} share State ${cl(a)}. Their clinical anchoring scores fall on opposite sides of the 0.50 threshold for assay development.`:'Select two proteins to compare the evidence behind their recommended actions.';
 return `<div class="reason"><p class="ex-intro">${intro}</p><div class="two-cards">${reason(a,0)}${reason(b,1)}</div>
 <div class="reason-foot"><span>The rules use full-precision scores independently of state. Displayed scores are rounded.</span><button class="plain" data-do="example">Show GRN and OPTN</button></div></div>`;
}
function reason(g,which){
 const anchor=val(g,'clinical_anchor_norm'),support=val(g,'assay_support_norm'),model=val(g,'model_backed_discovery_component');
 const b=act(g)==='Build assay coverage',d=act(g)==='Discovery-focused follow-up';
 const why=entries[g].why;
 function bar(name,v,q,emph){
 return `<div class="rule ${emph?'featured':''}"><div class="rule-head"><b>${name}</b><strong>${fmt(v)}</strong></div><div class="rule-line"><span style="width:${100*v}%"></span><i style="left:${100*q}%"></i><b style="left:${100*v}%"></b></div><div class="rule-base"><span>0</span><span style="left:${100*q}%">${q.toFixed(2)} ${q===.35?'cutoff':'threshold'}</span><span>1</span></div></div>`
 }
 return `<div class="reason-card"><div class="rc-top">${select(g,which)}<span class="state-line">${state(g)}</span></div>
 <div class="rc-sub">${nLayers(g)} of 7 evidence layers &nbsp; · &nbsp; ${safe(rec(g)['Cohort status'])} cohort</div>
 ${bar('Assay support',support,.35,!b&&!d)}${bar('Clinical anchoring',anchor,.5,b||d)}${bar('Model-backed discovery',model,.5,false)}
 <div class="decision"><span>Recommended action</span><strong>${act(g)}</strong><p>${why}</p></div>
 <button class="plain" data-person="${g}">Locate ${sym(g)} on the map &nbsp; →</button></div>`
}
// Schematic morphology keyed to the 11 release labels, never used to compute expression.
const path=(d,w=1.3,fill='none',color='currentColor')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+color+'" stroke-width="'+w+'"/>';
const oval=(x,y,rx,ry=rx,t=0,f='currentColor',w=0)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" transform="rotate('+t+' '+x+' '+y+')" fill="'+f+'" stroke="currentColor" stroke-width="'+w+'"/>';
function icon(name,mini=false){
 let s='',i=0;
 const small=mini?1.6:1;
 const soma=(x,y,r)=>oval(x,y,r,r,0,'var(--wash)',small*1.25)+oval(x,y,r*.55)+oval(x-1.1,y-1.1,r*.17,r*.17,0,'white');
 function twig(x,y,ang,len,w,depth,branch,spread){
   const a=ang*Math.PI/180,dx=Math.cos(a)*len,dy=Math.sin(a)*len;
   const bend=(Math.sin(++i*45.79))*.19;
   const u=x+dx,v=y+dy;
   s+=path('M'+x+' '+y+' q'+(dx*.54+dy*bend)+' '+(dy*.54-dx*bend)+' '+dx+' '+dy,w*small);
   if(depth>0){
    const m=Math.sin(43*i)*9;
    twig(u,v,ang+spread+m,len*.66,w*.65,depth-1,branch,spread*.94);
    twig(u,v,ang-spread+m,len*.73,w*.68,depth-1,branch,spread*.95);
    if(branch&&depth>1&&!mini)twig(u,v,ang-m,len*.61,w*.55,depth-2,0,spread);
   }
 }
 if(name==='Astrocyte'){
  if(!mini){
   s+=path('M10 86 Q48 81 90 88 L90 96 Q48 89 10 94 Z',.8,'var(--wash)','var(--cap)')+path('M10 90 Q48 85 90 92',.7,'none','var(--cap)');
   for(let j of [17,38,60,81])s+=oval(j,87.8+.0019*(j-41)**2,4,1.15,0,'var(--cap)');
   s+=path('M47 48 Q44 57 30 66 Q23 70 22 81 L28 81 Q27 71 35 68 Q48 62 51 52 M53 49 Q59 66 72 71 Q82 73 82 84 L76 83 Q78 77 67 73 Q57 69 50 55',1.25,'var(--wash)')+path('M18 82l14 -1 M73 84l13 1',3);
  }
  for(let [d,l] of [[-164,16],[-122,15],[-78,16],[-42,16],[-5,17],[24,13],[112,11],[155,14]])twig(49,46,d,l,mini?3:2.55,mini?1:3,true,28);
  s+=path('M32 41Q41 45 35 32Q43 41 46 27Q50 39 57 29Q55 40 68 38Q56 45 68 51Q54 50 59 61Q49 51 45 63Q44 53 32 57Q43 48 32 41Z',1,'var(--wash)');
  s+=oval(49,46,6.7,5.4,-25);
 }else if(name==='Excitatory neuron'){
  twig(50,34,-90,13,2.4,2,false,32);
  for(let [x,y,a] of [[50,31,-148],[50,38,-32],[39,56,160],[61,56,20],[42,58,128],[59,58,48]])twig(x,y,a,11,2,2,false,28);
  s+=path('M50 59Q49 68 51 77T49 95 M51 77L66 88M50 87L40 93',1.7*small)+path('M50 27 Q51 47 65 58 Q51 56 35 58 Q48 45 50 27Z',1.9*small,'var(--wash)')+oval(50,50,4.4);
 }else if(name==='Other neuron'||name==='Inhibitory neuron'||name==='Microglia/macrophage'||name==='OPC/COP'){
  const micro=name.startsWith('Micro'),opc=name==='OPC/COP',other=name==='Other neuron';
  let dirs=micro?[-177,-121,-83,-41,14,72,116,153]:opc?[-146,-84,-20,32,102,164]:other?[-156,-85,-45,14,161]:[-176,-123,-69,-19,38,122];
  for(let d of dirs)twig(50,48,d,(micro?15:17)+Math.sin(d)*1.6,micro?1.9:2.55,mini?1:micro?3:2,false,micro?37:28);
  if(!micro&&!opc)s+=path('M51 55 C52 74 71 73 60 86 T42 90 M58 69L71 62 M61 85L76 88',1.7*small);
  if(micro)s+=oval(50,48,9,6,-35,'var(--wash)',1.7*small)+oval(50,48,5,3.1,-35);else s+=soma(50,48,opc?7:10);
 }else if(name==='Oligodendrocyte'){
  for(let j of [19,81]){
   s+=path('M'+j+' 7v86',1.8*small);
   for(let y of [23,53,80]){
    s+=path('M50 47 Q'+(j<50?33:67)+' '+(y+2)+' '+j+' '+y,1.7*small);
    s+='<rect x="'+(j-6)+'" y="'+(y-11)+'" width="12" height="22" rx="5" fill="var(--wash)" stroke="currentColor" stroke-width="'+1.6*small+'"/>'+path('M'+(j-2)+' '+(y-6)+'v12',1.5*small);
   }
  }
  s+=soma(50,47,10);
 }else if(name==='Lymphoid immune'){
  s+=oval(50,50,32,31,0,'var(--wash)',1.7*small)+path('M48 25C74 25 83 51 65 64C58 70 48 63 41 70C28 78 18 29 48 25Z',1.3,'currentColor')+oval(44,39,6,4,-24,'var(--wash)');
  for(let [x,y] of [[65,69],[39,74],[70,63],[53,72]])s+=oval(x,y,1.6);
 }else if(name==='Mural/VLMC'||name==='Endothelial'){
  s+=path('M6 42Q49 31 94 42V65Q52 55 6 66Z',1.5*small,'var(--wash)')+path('M6 48Q49 37 94 48M6 60Q52 49 94 59M34 37l-3 6M68 37l-3 6M50 55l2 6',small);
  for(let [x,y] of [[21,42],[48,39],[77,42],[35,58],[69,59]])s+=oval(x,y,5.5,1.8);
  if(name==='Mural/VLMC')s+=path('M48 30Q14 26 23 69M54 30Q83 28 80 67M49 30Q38 33 43 65M57 32Q68 45 63 69',2.8*small)+soma(51,30,9);
 }else if(name==='Ependymal/epithelial'){
  for(let x of [20,50,80]){
   s+=path('M'+(x-14)+' 32q14 -4 28 0l-2 39q-12 6 -24 0Z',1.5*small,'var(--wash)')+oval(x,55,6,9);
   for(let dx of [-11,-5,1,7,12])s+=path('M'+(x+dx)+' 29q-5 -5 3 -15',1.4*small);
  }
  s+=path('M6 79h88',2*small);
 }
 if(!s)throw Error(name);
 return '<svg aria-hidden="true" viewBox="0 0 100 100" stroke-linecap="round" stroke-linejoin="round">'+s+'</svg>'
}
const pick=(k)=>'<select aria-label="'+(k?'Comparison protein '+k:'Selected gene')+'" data-k="'+k+'">'+genes.map(g=>'<option '+(g===group[k]?'selected':'')+'>'+g+'</option>').join('')+'</select>';
const src=['UniProt','ClinVar','gnomAD','AlphaFold','Domain annotation','MaveDB','ProteinGym'];
const explanation=['This layer records whether a UniProt annotation is represented in this release.','A ClinVar record indicates clinical documentation. Its presence alone does not establish pathogenicity.','The population layer records representation in gnomAD.','This layer records the availability of a linked AlphaFold model. Model confidence varies by residue.','This layer indicates whether domain annotations are available.','This assay layer records representation in MaveDB. Coverage can differ between assay resources.','This assay layer records representation in ProteinGym. Coverage can differ between assay resources.'];
const arrow='<svg viewBox="0 0 16 16"><path d="M2 8h12M9 3l5 5-5 5"/></svg>';
function cells(){
 const g=group[0],d=D[g],c=d.cl;
 return `<div class="gene-line">${pick(0)}<span>${escapeText(d.name)}</span><span class="meta">Allen &nbsp; · &nbsp; 4 reference donors</span></div>
 <div class="cells"><div class="left"><div id="chosen"></div><div class="stats">
 <div><span>Cell-class specificity τ</span><b>${f(d.tau)}</b></div>
 <div><span>Peak class retained</span><b>${d.ret} of 4</b></div></div>
 <p class="small">This count shows how often the same cell class ranked first when each donor was omitted in turn.</p></div>
 <div class="right"><div class="chartTitle"><h2>Mean RNA expression</h2><span>log₂(CPM + 1)</span></div>
 <div class="chart">${c.map(([cl,x],i)=>`<button class="crow ${i===0?'peak':''}" aria-pressed="${i===picked}" data-row="${i}"><span class="rank">${i+1}</span>${icon(cl,true)}<span class="label">${cl}</span><span class="track"><i style="width:${x*10}%"></i></span><b>${f(x)}</b></button>`).join('')}</div>
 <p class="small">Donors contribute equally to the mean of log₂(pseudobulk CPM + 1). Select a class to view the donor range and sampling support.</p></div></div>
 <footer><span>Reference expression does not measure disease-specific changes or determine recommendations.</span><button data-go="proof">View ${g} evidence ${arrow}</button></footer>`
}
function inspect(){
 const [cl,v,num,support,min,max,rk]=D[group[0]].cl[picked];
 root.querySelector('#chosen').innerHTML=`<div class="portrait ${picked?'alt':''}">${icon(cl)}</div><div class="caps">${picked?'Selected cell class &nbsp; · &nbsp; Rank '+rk+' of 11':'Highest RNA expression'}</div><h2>${cl}</h2>
 <div class="support">${num.toLocaleString('en-US')} nuclei &nbsp; · &nbsp; ${support[0].toUpperCase()+support.slice(1)} support</div>
 <div class="range">Range across donors &nbsp; <b>${f(min)} – ${f(max)}</b></div>`;
 root.querySelectorAll('.crow').forEach((el,i)=>el.setAttribute('aria-pressed',picked===i));
}
const ticks='<svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg>',none='<svg viewBox="0 0 16 16"><path d="M4 8h8"/></svg>';
function proof(){
 const arr=group.slice(0,paired?2:3).map(g=>D[g]),count=arr.map(p=>p.layers.reduce((a,b)=>a+b)),ds=src.map((_,i)=>new Set(arr.map(d=>d.layers[i])).size>1);
 let note='Each column shows the sources represented for one protein in this release.';
 let found=false;
 for(let i=0;i<arr.length&&!found;i++)for(let j=i+1;j<arr.length;j++)if(count[i]===count[j]&&arr[i].layers[5]!==arr[j].layers[5]){
   const l=arr[i].layers[5]?i:j,h=l===i?j:i;
   note=`<b>${group[l]} and ${group[h]} both have 6 of 7 layers.</b> In this release, ${group[l]} appears only in MaveDB and ${group[h]} only in ProteinGym.`;found=true;break;
 }
 if(!found)note=!ds.includes(true)?'<b>These proteins share the same coverage pattern.</b> Evidence depth and recommended actions can still differ.':'<b>Coverage differs across assay resources.</b> These proteins have records in the five foundational layers.';
 return `<div class="evid ${paired?"paired":""}"><div class="intro"><span>Compare source coverage across ${paired?"two":"three"} proteins.</span><label><input id="onlyDiff" type="checkbox" ${diff?'checked':''}>Show differing layers only</label></div>
 <div class="compare"><div class="colhead row"><div><h2>Evidence layers</h2><p>Coverage in this release</p></div>
 ${arr.map((d,j)=>`<div class="col">${pick(j)}<div class="stripe" aria-hidden="true">${d.layers.map((on,i)=>'<i class="'+(on?(i<5?'base':'assay'):'off')+'"></i>').join('')}</div><div class="count"><b>${count[j]}</b> of 7</div></div>`).join('')}</div>
 ${[0,5].map((start,part)=>{
 let partRows=src.map((k,i)=>[k,i]).filter(([k,i])=>(part?i>=5:i<5)&&(!diff||ds[i]));
 return partRows.length?`<div class="caps divider">${part?'Assay resources':'Foundational layers'}</div>`+partRows.map(([title,i])=>`<button class="row layer" data-layer="${i}" aria-expanded="${detail===i}"><span>${title}<i>${detail===i?'−':'+'}</i></span>${arr.map(d=>d.layers[i]?`<span class="yes ${part?'assay':'base'}"><i>${ticks}</i>Present</span>`:`<span class="no"><i>${none}</i>Absent</span>`).join('')}</button>${detail===i?'<p class="more">'+explanation[i]+'</p>':''}`).join(''):''
 }).join('')}${diff&&!ds.includes(true)?'<div class="more">No layers differ for this selection.</div>':''}
 <div class="row actions"><b>Recommended action</b>${arr.map(d=>'<span>'+d.action+'</span>').join('')}</div></div>
 <p class="interpret">${note}</p></div>
 <footer><span>Absent means no matched record in this release. Layer counts alone do not determine the action.</span><button data-go="cell">View ${group[0]} expression ${arrow}</button></footer>`
}

 function report(){
  const g=gene,r=record(g),d=entries[g],n=find(neur,g),s=find(refs,g);
  return `<div class="report"><div class="sheet"><div class="lab-tag">NeuroMisfoldome Atlas &nbsp; / &nbsp; v${safe(meta.atlas_release_version)}</div>
   <div class="choose">${select(g,0)} <b>Rank ${r[rank]} of 34</b></div><p>${safe(d.name)}</p>
   <div class="state-line">${state(g)}</div>
   <div class="map-rec"><span>Recommended action</span><b>${act(g)}</b><p>${d.why}</p></div>
   <div class="map-pair"><span>Evidence layers</span><b>${nLayers(g)} of 7</b></div>
   <div class="map-pair"><span>Expert majority</span><b>${safe(r['Expert consensus action'])}</b></div>
   ${n?'<div class="map-pair"><span>Highest median expression · GTEx</span><b>'+safe(n.gtex_highest_neural_region)+'</b></div>':''}
   <div class="map-pair"><span>Highest mean expression · Allen</span><b>${safe(d.cl[0][0])}</b></div>
   ${s?'<div class="map-pair"><span>UniProt</span><b>'+safe(s.uniprot_accession)+'</b></div>':''}</div>
   <div class="export"><div class="lab-tag">A4 · One page</div><h2>Download report</h2><p>Includes evidence coverage, decision inputs, expert comparison and biological context, with a link back to ${label(g)}.</p>
   <button class="primary" data-do="pdf">Download ${label(g)} PDF ↓</button>
   <button data-do="csv">Download ${label(g)} CSV ↓</button><div role="status" id="pdfState"></div>
   <p class="small">Research use only. Recommendations do not establish pathogenicity, diagnosis or clinical risk.</p></div></div>`
 }
 function draw(focus){
  lab.innerHTML=`<div class="lab-head"><div><div class="lab-tag">NeuroMisfoldome Atlas &nbsp; / &nbsp; ${label(gene)}</div>
   <h2 id="studyTitle">${panels[section][0]}</h2></div>
   <div class="lab-buttons" role="group" aria-label="Protein views">${Object.entries(panels).map(([k,v])=>'<button data-view="'+k+'" aria-pressed="'+(section===k)+'">'+v[1]+'</button>').join('')}</div>
   <button data-do="close" class="lab-close" aria-label="Close window" autofocus>×</button></div>
   <div class="${section==='cell'||section==='proof'?'bio':''}">${({map,cell:cells,proof,why:decisions?compare:()=>'<p class="reason">Decision inputs could not be verified. Reload the page to try again.</p>',report})[section]()}</div>`;
  if(section==='cell')inspect();
  dlg.dataset.gene=gene;
  dlg.setAttribute('aria-label',panels[section][0]+' · '+label(gene));
  if(focus)root.querySelector(focus)?.focus({preventScroll:true});
  if(section==='map'){
   const el=root.querySelector('.drawmap'),point=root.querySelector('[aria-pressed="true"].map-point');
   if(point&&el.scrollWidth>el.clientWidth)el.scrollLeft+=point.getBoundingClientRect().left-el.getBoundingClientRect().left-el.clientWidth/2
  }
 }
 function setGroup(gs){
  [gene,other,third]=gs;group=gs.map(label);picked=0;detail=-1;
 }
 function open(view,g,selection){
  paired=selection.length===2&&selection.includes(g);
  const defaults=view==='why'?['OPTN','GRN','SNCA']:['SOD1','SNCA','APOE'];
  const gs=[...new Set([g,...selection,...defaults].filter(k=>entries[k]))].slice(0,3);
  setGroup(gs);section=view;zoom=false;front=false;diff=false;
  dlg.showModal();draw('[data-do="close"]');dlg.scrollTop=0
 }
 function replace(i,g){
  const gs=[gene,other,third],prev=gs.indexOf(g);
  if(prev>=0)gs[prev]=gs[i];gs[i]=g;setGroup(gs)
 }
 document.addEventListener('click',evt=>{
  const v=evt.target.closest('[data-panel]');if(!v)return;
  const inCmp=!!v.closest('#modal');
  open(v.dataset.panel,inCmp?chosen[0]:(focusGene||data[0].Gene),chosen);
 });
 lab.onchange=e=>{
  const t=e.target;
  if(t.id==='onlyDiff'){diff=t.checked;detail=-1;draw('#onlyDiff');return}
  if(t.tagName!=='SELECT')return;
  const k=t.hasAttribute('data-which')?'which':'k',j=t.dataset[k];
  replace(+j,key(t.value));draw('[data-'+k+'="'+j+'"]')
 };
 lab.onkeydown=e=>{if(e.target.dataset.gene&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}};
 lab.onclick=e=>{
  const t=e.target.closest('button,[data-gene]');if(!t)return;
  const {row,go,layer,do:a,view,person,gene:sel}=t.dataset;
  if(a==='close'){dlg.close();return}
  if(a==='pdf'){getReport(gene,t,root.querySelector('#pdfState'));return}
  if(a==='csv'){download([record(gene)],gene);return}
  if(a==='record'){
    dlg.close();if($('modal').open)$('modal').close();
    if(!visible.some(r=>id(r)===gene))reset();
    mode='Evidence';selectGene(gene,false);$('card').focus({preventScroll:true});$('card').scrollIntoView({block:'start'});return
  }
  if(row!==undefined){picked=+row;inspect();return}
  if(layer!==undefined){detail=detail===+layer?-1:+layer;draw('[data-layer="'+layer+'"]');return}
  if(a==='example'){paired=true;setGroup(['GRN','OPTN','SOD1'])}
  if(person)replace(0,person);
  if(sel)replace(0,sel);
  if(a==='pca'||a==='front'){front=a==='front';zoom=false}
  if(a==='zoom')zoom=!zoom;
  const next=view||go||(person?'map':a==='why'?'why':'');
  if(next){section=next;dlg.scrollTop=0}
  draw(next?'[data-view="'+section+'"]':sel?'[data-gene="'+sel+'"]':'[data-do="'+a+'"]')
 };
 lab.onpointermove=e=>{
 const tip=lab.querySelector('.tip');if(!tip)return;const g=e.target.closest('[data-gene]')?.dataset.gene;
 tip.hidden=!g;if(!g)return;
 const box=tip.parentElement.getBoundingClientRect();tip.textContent=sym(g)+' · State '+cl(g);
 tip.style.left=Math.min(box.width-tip.offsetWidth-3,e.clientX-box.left+12)+'px';tip.style.top=Math.max(0,e.clientY-box.top-40)+'px'
};

}
let reportFiles;
async function getReport(g,button,status){
 button.disabled=true;status.textContent='Preparing PDF…';
 try{
  reportFiles??=await load('reports');
  const blob=new Blob([Uint8Array.from(atob(reportFiles[g]),x=>x.charCodeAt(0))],{type:'application/pdf'});
  if(!button.isConnected)return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='NeuroMisfoldome_'+label(g)+'_'+meta.data_revision+'.pdf';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  status.textContent='';
 }catch(e){status.textContent='The report could not be verified. Try again or download the CSV.'}
 finally{button.disabled=false}
}

// Contextual help for the cohort-wide release scores. No values are recalculated.
const profileGlossary={
 'Readiness':'How much evidence is in place for follow-up? This score averages evidence completeness, clinical anchoring, assay support and the breadth of assay sources.',
 'Opportunity':'Where could further work fill an evidence gap? This score averages the assay gap, model-backed discovery component and record burden.',
 'Evidence completeness':'The fraction of seven evidence layers represented for this protein. Each layer counts once, regardless of how many records it contains.',
 'Clinical anchoring':'How extensively is this protein documented in ClinVar? The log-transformed record count is scaled across the 34 proteins. This score does not measure pathogenicity.',
 'Population representation':'The fraction of all curated source records contributed by gnomAD. It does not estimate how common a variant is in the population.',
 'Assay support':'How extensively is this protein covered by MaveDB and ProteinGym? This score scales the log-transformed assay record count across the cohort.',
 'Assay gap':'This score multiplies the scaled ClinVar and gnomAD record burden by one minus assay support. Proteins with no assay records can therefore have different gaps.',
 'Bootstrap stability':'How often did this protein retain its state across 1,000 feature resamples with fixed reference centroids? This measures consistency, not clinical accuracy.'
};
function helpLabel(k){
 const n=Object.keys(profileGlossary).indexOf(k);
 return '<span class="metric-name">'+k+'<button type="button" class="metric-info" data-metric="'+n+'" aria-label="About '+k+'" aria-describedby="metric-help-'+n+'"><b aria-hidden="true">i</b></button><span class="metric-popup" role="tooltip" id="metric-help-'+n+'" hidden><strong>'+k+'</strong>'+safe(profileGlossary[k])+'</span></span>'
}
function installMetricHelp(){
 const card=$('card');let active,pin=false,timer;
 function close(){
  clearTimeout(timer);
  if(active)active.nextElementSibling.hidden=true;
  active=null;pin=false;
 }
 function position(){
  if(!active)return;
  if(!active.isConnected){close();return}
  const r=active.getBoundingClientRect(),p=active.nextElementSibling;
  const w=document.documentElement.clientWidth,h=window.innerHeight;
  if(r.bottom<=0||r.top>=h){close();return}
  const x=Math.min(w-12-p.offsetWidth,Math.max(12,r.left+r.width/2-p.offsetWidth/2));
  const above=r.top-5-p.offsetHeight;
  p.style.left=x+'px';p.style.top=Math.max(6,above>=8?above:Math.min(h-8-p.offsetHeight,r.bottom+5))+'px';
 }
 function show(b,hold=false){
  clearTimeout(timer);if(b!==active)close();
  active=b;pin=pin||hold;b.nextElementSibling.hidden=false;position()
 }
 function leave(){
  clearTimeout(timer);if(!pin)timer=setTimeout(()=>{if(active&&!active.matches(':focus-visible'))close()},180)
 }
 card.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return;
  if(e.target.closest('.metric-popup'))clearTimeout(timer);
  const b=e.target.closest('.metric-info');if(b&&!pin){if(active!==b)show(b);else clearTimeout(timer)}
 });
 card.addEventListener('pointerout',e=>{
  if(e.pointerType!=='touch'&&e.target.closest('.metric-info,.metric-popup'))leave()
 });
 card.addEventListener('focusin',e=>{if(e.target.matches('.metric-info:focus-visible'))show(e.target)});
 card.addEventListener('focusout',e=>{if(active===e.target)close()});
 document.addEventListener('click',e=>{
  const b=e.target.closest('.metric-info');
  if(b){if(pin&&active===b)close();else show(b,true)}
  else if(!e.target.closest('.metric-popup'))close()
 });
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')close()});
 window.addEventListener('scroll',position,true);window.addEventListener('resize',position);
 window.addEventListener('blur',close);
 new MutationObserver(()=>{if(active&&!active.isConnected)close()}).observe(card,{childList:true})
}
installMetricHelp();

// This release annotates the published action. The text never assigns an action or rank.
function describeDecision(g){
 const row=record(g),inp=find(decisions,g),layers=atlasViews?.[g]?.layers;
 if(!row||!inp||!layers||row[action]!==inp.recommended_next_action)return '';
 const clinical=Number(inp.clinical_anchor_norm),support=Number(inp.assay_support_norm),model=Number(inp.model_backed_discovery_component);
 if(![clinical,support,model].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return '';
 const assays=layers.slice(5).map((on,i)=>on?['MaveDB','ProteinGym'][i]:'').filter(Boolean);
 const word=assays.length===2?'Both MaveDB and ProteinGym contain matched records.':assays.length?'Only '+assays[0]+' contains a matched record among the two assay resources.':'Neither MaveDB nor ProteinGym contains a matched record in this release.';
 let text='';
 if(row[action]==='Build assay coverage'&&support<.35&&clinical>=.5)
  text='Assay support ('+fmt(support)+') falls below 0.35 and clinical anchoring ('+fmt(clinical)+') meets the 0.50 threshold for assay development.';
 if(row[action]==='Discovery-focused follow-up'&&clinical<.5&&model>=.5)
  text='Clinical anchoring ('+fmt(clinical)+') falls below the 0.50 threshold for assay development. The model-backed discovery component ('+fmt(model)+') meets the 0.50 discovery threshold.';
 if(row[action]==='Monitor and update'&&support>.35&&model<.5)
  text='Assay support ('+fmt(support)+') exceeds 0.35 and the model-backed discovery component ('+fmt(model)+') falls below 0.50. No earlier routing rule applies.';
 return text?word+' '+text:''
}
function expertNote(row){
 const flag=row['Atlas-expert match'];
 if(flag==='Not benchmark eligible')return 'The blinded expert majority was uncertain. This record was excluded from the agreement estimate.';
 if(flag==='Mismatch')return 'The blinded expert majority recommended a different action, “'+row['Expert consensus action']+'”.';
 return ''
}
function interpretationButton(){
 return atlasViews?'<button type="button" id="interpret-open" aria-haspopup="dialog" aria-controls="interpret-window">Scientific interpretation <span aria-hidden="true"><svg class="external-arrow" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12 12 2M3 2h9v9"/></svg></span></button>':''
}
function installInterpretation(){
 const panel=$('interpret-window'),sel=$('interpret-gene'),content=$('interpret-content');
 let bundle;
 const lookup=()=>load('interpretations').then(x=>{
  if(x.revision!==meta.data_revision||Object.keys(x.proteins).length!==data.length||!data.every(r=>{
   const note=x.proteins[id(r)];
   return note&&note.gene===id(r)&&note.context&&note.consideration
  }))throw Error('Interpretation release mismatch');
  return x
 });
 const line=(n,s)=>'<div class="int-row"><span>'+safe(n)+'</span><b>'+safe(s)+'</b></div>';
 function renderNote(){
  const g=sel.value,r=record(g),view=atlasViews[g],n=find(neur,g),rule=describeDecision(g),expert=expertNote(r),ai=bundle?.proteins?.[g];
  const title=letter(r);
  $('int-name').textContent=r['Full protein name'];
  $('int-meta').innerHTML='<span>'+badge(title)+' '+names[title]+'</span><span>Rank '+r[rank]+' of 34</span><span>'+view.layers.reduce((a,b)=>a+b,0)+' of 7 layers</span>';
  content.innerHTML='<div class="int-rule"><div class="int-kicker">Rule-based recommendation</div><h3>'+safe(r[action])+'</h3><p>'+safe(rule||'The decision inputs could not be verified. The action above comes from the release table.')+'</p>'+
   (expert?'<p class="int-expert">'+safe(expert)+'</p>':'')+'</div>'+
   (ai?'<div class="int-bio"><div class="int-kicker">AI-Assisted · reviewed by the authors</div><h3>Biological context</h3><p>'+safe(ai.context)+'</p><h3>Research considerations</h3><p>'+safe(ai.consideration)+'</p></div>':
   '<p class="int-unavailable" role="status">The AI-assisted text could not be verified. Close and reopen this window to retry.</p>')+
   '<details class="int-source"><summary>Sources and values</summary><div class="int-grid">'+
   line('Atlas release','v'+meta.atlas_release_version)+line('Expert majority',r['Expert consensus action'])+
   line('State retention',Math.round(+r[st]*1000)+' / 1,000 feature resamples')+
   (n?line('GTEx · highest regional median',n.gtex_highest_neural_region+' · '+fmt(n.gtex_maximum_tpm,2)+' TPM'):'')+
   view.cl.slice(0,2).map(([cl,v,num,level],i)=>line('Allen · '+(i+1)+' · '+cl,fmt(v)+' · '+level+' support')).join('')+
   line('Peak class retained',view.ret+' / 4 donor omissions')+
   '</div><p>Allen values are equal-donor means of log₂(pseudobulk CPM + 1) across four reference donors. GTEx covers 13 neural tissues. The datasets were analyzed separately.</p><p>The rules use full-precision inputs. Displayed values are rounded. Source tables are available under Downloads.</p></details>'+
   '<p class="int-note">Reference expression profiles do not measure disease-specific changes. AI-assisted text does not affect rankings or recommendations.</p>';
  panel.scrollTop=0
 }
 $('int-close').onclick=()=>panel.close();
 sel.onchange=renderNote;
 document.addEventListener('click',async e=>{
  if(!e.target.closest('#interpret-open')||panel.open)return;
  sel.replaceChildren(...Object.keys(atlasViews).sort().map(k=>new Option(label(k),k)));
  sel.value=focusGene;
  panel.showModal();$('int-close').focus();
  if(!bundle){
   content.innerHTML='<p role="status">Checking the interpretation file…</p>';
   $('int-name').textContent='';$('int-meta').replaceChildren();
   try{bundle=await lookup()}catch(err){console.warn('Interpretation notes unavailable',err)}
  }
  if(panel.open)renderNote()
 })
}
installInterpretation();

init().catch(err=>{
 console.error(err);
 $('app').hidden=true;
 $('status').hidden=false;
 $('status').innerHTML='<h1>Evidence landscape</h1><p>The Atlas could not load verified records. Check your connection or try again later.</p><p><button id="retry-release">Retry</button> &nbsp; <a href="https://github.com/ngchenseng/neuromisfoldome-atlas-browser">View release files on GitHub</a></p>';
 $('retry-release').onclick=()=>location.reload();
 document.querySelector('header nav').hidden=true
});

// The finder only navigates to existing controls. It never runs the record filter.
function installToolFinder(){
 const opener=$('find-tools'),dialog=$('tool-picker'),input=$('tool-query'),list=$('tool-list'),empty=$('tool-empty');
 const shortcut=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
 $('tool-key').textContent=shortcut;
 opener.title='Search tools and features ('+shortcut+')';
 opener.disabled=false;
 const icons={
  file:'M6 3h8l5 5v13H6z M14 3v6h5M9 13h7M9 17h5',
  model:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  cell:'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3M12 6a6 6 0 1 0 .01 0M12 10a2 2 0 1 0 .01 0',
  text:'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  chart:'M4 3v17h17M8 15v-4m5 4V5m5 10V8',
  down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  grid:'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16',
  filter:'M3 5h18l-7 8v6l-4 2v-8z',
  map:'M3 3v18h18M9 8a2 2 0 1 0 .01 0M17 5a2 2 0 1 0 .01 0M14 14a2 2 0 1 0 .01 0'
 };
 let options=[],matches=[],index=0,gene='',outside='',mark,expire;
 function point(el,focus=el){
  if(!el)return notify('This tool is unavailable. Reload the page and try again.');
  if(!focus.matches('input,select,button,a,summary,[tabindex]'))focus.tabIndex=-1;
  focus.focus({preventScroll:true});
  el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  clearTimeout(expire);mark?.classList.remove('tool-arrival');
  mark=el;el.classList.add('tool-arrival');
  expire=setTimeout(()=>el.classList.remove('tool-arrival'),2300)
 }
 const click=el=>el?el.click():notify('This tool is unavailable. Reload the page and try again.');
 function tab(name){
  if(mode!==name){mode=name;card();sync()}
 }
 const inCard=sel=>$('card').querySelector(sel);
 function detail(tabName,title){
  tab(tabName);
  const summary=[...$('card').querySelectorAll('summary')].find(x=>x.textContent.startsWith(title));
  if(!summary)return point(null);
  summary.parentElement.open=true;point(summary)
 }
 function inPage(pageName,sel,expand=false){
  openPage(pageName);
  const el=$('body').querySelector(sel);
  if(expand&&el)el.parentElement.open=true;
  point(el)
 }
 function showPanel(name){
  if(name==='map')click($('openAtlas'));
  else if(name==='report')click(inCard('[data-panel="report"]'));
  else {
   tab(name==='cell'?'Context':'Evidence');
   click(inCard('[data-panel="'+name+'"]'))
  }
 }
 const norm=v=>v.toLowerCase().replace(/3[ -]+d\b/g,'3d').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/τ/g,' tau ').replace(/[^a-z0-9]+/g,' ').trim();
 const stop=new Set('a an of in i me the this my can do for how where is on to find view show open get see please and are you we want click go looking what does means mean as about from'.split(' '));
 const words=text=>norm(text).split(' ').filter(x=>x&&!stop.has(x));
 const singular=w=>w.length>4&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;
 function catalog(){
  const result=[],extended=!!atlasViews;
  const add=(id,title,place,hint,aliases,icon,run,local=false)=>{
   const dict=[title,aliases,place,hint].map(x=>norm(x).split(' ').map(singular));
   result.push({id,title,place,hint,icon,run,local,dict})
  };
  const protein=(...args)=>add(...args,true);
  if(extended)protein('report','Download report','Record › Report','Save a one-page protein evidence profile as PDF.','print export protein profile summary save document pdf reports individual','file',()=>showPanel('report'));
  if(refs)protein('model','Interactive 3D structure','Context › 3D','Rotate the AlphaFold model and inspect residues.','3d model protein structure pdb coordinates 3dmol plddt confidence viewer rotate zoom alphafold download residue amino acid','model',()=>{tab('Context');click($('view3d'))});
  if(extended&&neur)protein('cells','Cell-class expression','Context › Cells','Compare 11 Allen cell classes across four donors.','cell types cellular allen expression rna astrocyte microglia neuron neurons neuronal oligodendrocyte endothelial donor stability specificity single nucleus cpm '+(atlasViews[gene]?.cl||[]).map(c=>c[0]).join(' '),'cell',()=>showPanel('cell'));
  if(extended)protein('interpret','Scientific interpretation','Evidence','Read the rule-based explanation and AI-assisted context.','AI biology biological context interpretation research considerations reasons summary decision rules sources values','text',()=>{tab('Evidence');click($('interpret-open'))});
  add('guide','User guide','Guide','Read the instructions or download the illustrated PDF.','help instructions manual tutorial pdf download documentation how to guide','book',()=>openPage('guide'));
  protein('single','Download protein CSV','Record','Save the selected protein’s 25 browser fields.','individual export download file csv single row','down',()=>click($('save')));
  if(neur){
   protein('regional','Regional expression','Context › GTEx','Locate the highest median RNA expression across neural tissues.','brain region tissue regional expression peaks gtex brain map highest median tpm anatomical anatomy cortex substantia nigra spinal cord '+Object.values(tissueNames).join(' '),'chart',()=>{tab('Context');point(inCard('.gtex'))});
   if(regional)protein('tissues','All 13 neural tissues','Context › GTEx','See the ranked tissues and download the GTEx matrix.','brain regions tissue expression rna gtex tpm matrix csv download specificity breadth','chart',()=>detail('Context','All 13 neural tissues'));
   protein('integrated','Integrated neural context','Context','Review regional and cell-class specificity together.','integrated neural context expression entropy specificity tau cell brain region','chart',()=>{tab('Context');point([...$('card').querySelectorAll('h3')].find(x=>x.textContent.includes('Integrated neural')))});
  }
  protein('neurons','Neuronal contrasts','Context','Check available comparisons with vulnerable neurons.','expression disease als ad alzheimer pd parkinson vulnerability statistics neuronal delta contrast comparator q value differential','chart',()=>detail('Context','Neuronal contrasts'));
  if(refs)protein('structure','Structure and disorder','Context','Check UniProt disorder and AlphaFold confidence.','plddt structural confidence disorder model sequence length disordered regions uniprot isoform','model',()=>detail('Context','Structure and disorder'));
  protein('misfold','Misfolding annotations','Context','Inspect the four components and descriptive terms.','aggregation inclusion low complexity bias composition proxy keyword burden disorder misfolding features','grid',()=>detail('Context','Misfolding annotations'));
  if(extended){
   protein('layers','Evidence fingerprint','Evidence','Compare seven evidence layers across proteins.','seven 7 coverage evidence flag layers sources assays mavedb proteingym gnomad clinvar uniprot domain compare','grid',()=>showPanel('proof'));
   if(decisions)protein('why','Why this recommendation?','Evidence › Actions','Compare the inputs and thresholds behind the action.','why explanation reason recommended action recommendation criteria decision inputs rule route routing threshold follow up','chart',()=>showPanel('why'));
   add('map','Atlas map','Explore › Map','Explore the evidence PCA for all 34 proteins.','cluster clusters pca landscape principal components interactive map scatter plot','map',()=>showPanel('map'));
   add('frontier','Priority frontier','Explore › Map','Locate proteins relative to the expansion medians.','opportunity readiness frontier landscape priority quadrant map next wave','map',()=>{showPanel('map');click($('lab').shadowRoot.querySelector('[data-do=front]'))});
  }
  protein('expert','Blinded expert comparison','Evidence','Check the majority decision and agreement.','expert consensus validation blind blinded adjudication agreement benchmark match mismatch uncertain','grid',()=>detail('Evidence','Blinded expert comparison'));
  protein('evidence','Evidence profile','Evidence','Read score definitions and how priorities are ranked.','score scores ranking rank priority state meaning profile numbers evidence guide','chart',()=>detail('Evidence','How to read this profile'));
  const hints=['How much evidence is in place for follow-up?','Where could further research fill a gap?','Fraction of the seven layers represented.','Relative extent of ClinVar documentation.','Share of curated records contributed by gnomAD.','Coverage by MaveDB and ProteinGym.','Record burden adjusted for assay support.','State retention across 1,000 feature resamples.'];
  Object.keys(profileGlossary).forEach((k,i)=>protein('metric'+i,k,'Evidence › Scores',hints[i],['readiness ready','opportunity','completeness coverage layers','clinical clinvar','population gnomad','assay mavedb proteingym','assay gap','reliability stability bootstrap resampling robust robustness retention'][i]+' score definition metric meaning', 'chart',()=>{
   tab('Evidence');const b=inCard('[data-metric="'+i+'"]');if(!b)return point(null);point(b.closest('.measure'),b);b.click()
  }));
  protein('fields','All fields','Protein record','Inspect all 25 displayed values for this protein.','fields record table all protein data details','grid',()=>{tab('All fields');point(inCard('.tabs [aria-pressed=true]'))});
  protein('precision','Full-precision release fields','All fields','Check unrounded values for the selected protein.','raw full precision release scores original values decimals','grid',()=>detail('All fields','Full-precision'));
  protein('links','External resources','Protein record','Find UniProt, ClinVar, AlphaFold and PubMed links.','links references pubmed literature database accession uniprot clinvar alphafold','book',()=>detail(mode,'External resources'));
  protein('share','Copy protein link','Protein record','Go to Copy link for this protein and tab.','link share bookmark url record','file',()=>point($('link')));
  add('viewlink','Copy view link','Explore','Go to Copy view link to share the current filters.','link share bookmark url table view','file',()=>point($('copy')));
  add('reset','Reset filters','Explore','Go to Reset to clear filters and restore rank order.','reset clear start again filter search remove','filter',()=>point($('reset')));
  add('example','Compare GRN and OPTN','Compare','Go to the example comparing two State B proteins.','example pair demo compare grn optn state b','grid',()=>point($('state-demo')));
  add('compare','Compare proteins','Compare','Compare two or three proteins side by side.','comparison differences compare csv table two three side by side','grid',()=>openPage('compare'));
  add('data','Downloads','Downloads','Browse release files, source data and provenance.','download data dataset csv raw files source tables archive export datasets','down',()=>openPage('downloads'));
  add('export','Export filtered CSV','Explore','Download the rows matching your current filters.','download export filtered results selection table csv','down',()=>click($('csv')),true);
  add('search','Search all fields','Explore','Find a protein by name, gene, accession or keyword.','protein proteins gene symbol find record accession search all fields','filter',()=>point($('q').parentElement,$('q')));
  add('filter','Filter proteins','Explore','Narrow results by disease, action or cohort.','filter disease class cohort launch expansion recommended action reset clear filters','filter',()=>point($('atlas'),$('disease')));
  add('state','Comparative states','Explore','Read the three state cards and filter the table.','a b c state states cluster discovery first assay build reference linked','grid',()=>point($('states'),$('states').firstElementChild));
  add('defs','Browser field definitions','Guide','Look up the meaning of each browser field.','definitions glossary column description fields dictionary','book',()=>inPage('guide','details summary',true));
  add('citation','Cite the Atlas','Downloads','Find the suggested citation and copy it.','copy citation cite reference attribution license reuse','book',()=>inPage('downloads','#cite'));
  [
   ['release','Atlas release','Full-precision scores for all 34 proteins.','csv precision raw authoritative'],
   ['browser','Browser table','All 25 fields, including expert comparisons.','csv records'],
   ['dict','Data dictionary','Field definitions and sources.','csv glossary'],
   ['decision','Recommendation inputs','Cohort-wide inputs to the decision rules.','csv thresholds action'],
   ['expert','Expert comparison','Blinded consensus and Atlas assignments.','csv validation agreement'],
   ['mis','Misfolding annotations CSV','Components and UniProt coverage.','csv disorder'],
   ['structure','Structural context','Identifiers and separate reference lengths.','csv structure alphafold'],
   ['neural','Neural expression','Regional, cell-class and integrated summaries.','csv gtex allen'],
   ['disease','Neuronal contrasts CSV','Gene-level comparisons across three settings.','csv disease vulnerable expression'],
   ['archive','Expression source archive','Reviewed tables and source summaries.','zip gtex allen matrix'],
   ['views','Interactive views','Coverage, PCA, frontier and Allen profiles.','json coordinates'],
   ['metadata','Release metadata','Versions, provenance and checksums.','json sha version']
  ].forEach(([key,title,hint,terms])=>add('file-'+key,title,'Downloads',hint,'download source data dataset file '+terms,'down',()=>inPage('downloads','[data-download="'+key+'"]')));
  return result
 }
 function score(item,terms,query){
  let total=0;
  for(const term of terms){
   let best=0;
   item.dict.forEach((words,i)=>{
    const weight=[60,42,23,14][i];
    for(const word of words){
     if(word===term)best=Math.max(best,weight+20);
     else if(word.startsWith(term))best=Math.max(best,weight);
     else if(term.length>=4&&word.includes(term))best=Math.max(best,weight/2)
    }
   });
   if(!best)return 0;
   total+=best
  }
  if(norm(item.title)===query)total+=110;
  if(item.id==='report'&&['pdf','print','report','download report','protein report'].includes(query))total+=65;
  if(item.id==='data'&&['data','csv','dataset','source data','download','downloads'].includes(query))total+=90;
  if(item.id==='guide'&&['help','guide','manual','tutorial','user guide'].includes(query))total+=70;
  if(item.id==='why'&&['why','recommendation','action','decision'].includes(query))total+=40;
  if(item.id.startsWith('file-')&&!terms.some(t=>['download','dataset','data','file','csv','zip','json','metadata','archive'].includes(t)))total*=.55;
  if(item.id==='structure'&&['confidence','plddt'].includes(query))total+=30;
  if(item.id==='compare'&&query==='compare')total+=60;
  if(item.id==='state'&&terms[0]==='state')total+=55;
  return total
 }
 function choose(i,scroll=true){
  if(!matches.length)return;
  list.children[index]?.setAttribute('aria-selected','false');
  index=(i+matches.length)%matches.length;
  const option=list.children[index];
  option.setAttribute('aria-selected','true');
  input.setAttribute('aria-activedescendant',option.id);
  if(scroll)option.scrollIntoView({block:'nearest',behavior:'instant'})
 }
 function renderHits(){
  const q=norm(input.value);
  const browse=/^(?:(?:show|browse|list) )?(?:all )?(?:tools|features|tools and features)$/.test(q);
  const terms=words(q).map(singular).filter(w=>!gene||w!==gene.toLowerCase());
  if(q&&!terms.length)terms.push(singular(q));
  matches=browse?options:!q?options.filter(o=>['report','model','cells','interpret','guide'].includes(o.id)):
   options.map(o=>({o,n:score(o,terms,q)})).filter(r=>r.n>0).sort((a,b)=>b.n-a.n).map(r=>r.o);
  if(!gene&&!q)matches=options.filter(o=>['search','filter','compare','data','guide'].includes(o.id));
  $('tool-clear').hidden=!input.value;
  $('tool-count').textContent=q?matches.length+(matches.length===1?' result':' results'):'Quick access';
  index=0;input.removeAttribute('aria-activedescendant');
  list.innerHTML=matches.map((o,i)=>{
   const unavailable=o.local&&!gene;
   return '<div class="tool-hit" id="tool-opt-'+o.id+'" role="option" aria-selected="false" data-index="'+i+'">'+
    '<span class="tool-symbol"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.75" aria-hidden="true"><path d="'+icons[o.icon]+'"/></svg></span>'+
    '<span class="tool-copy"><strong>'+safe(o.title)+'</strong><small>'+safe(unavailable?'Select a matching protein first. Go to filters.':o.hint)+'</small></span>'+
    '<span class="tool-loc">'+safe(unavailable?'Filters':o.place)+'</span><span class="tool-chevron" aria-hidden="true">›</span></div>'
  }).join('');
  empty.hidden=!!matches.length;list.hidden=!matches.length;
  if(!matches.length){
   empty.innerHTML='<strong>No matching tools</strong><p>Try “report”, “structure” or “expression”. For genes or proteins, use Search all fields.</p><button type="button">Go to protein search</button>';
   empty.querySelector('button').onclick=()=>run(options.find(o=>o.id==='search'))
  }
  list.scrollTop=0;choose(0,false)
 }
 function open(){
  if(dialog.open){input.focus();return}
  const active=$('study').open?$('study').dataset.gene:$('interpret-window').open?$('interpret-gene').value:$('mol-dialog').open?$('mol-dialog').dataset.gene:'';
  outside=active&&!visible.some(r=>r.Gene===active)?active:'';
  gene=outside?'':(active||focusGene);
  $('tool-scope').innerHTML=gene?'Protein &nbsp;<b>'+safe(label(gene))+'</b>':outside?('Outside filters · '+safe(label(outside))):'No matching proteins';
  options=catalog();input.value='';renderHits();
  input.setAttribute('aria-expanded','true');dialog.showModal();input.focus();
  resize()
 }
 async function run(item){
  if(!item||!dialog.open)return;
  dialog.close();
  // Finish closing any earlier window before dispatching to the existing control.
  for(const id of ['study','interpret-window','mol-dialog','modal']){
   const d=$(id);
   if(d.open)await new Promise(done=>{d.addEventListener('close',done,{once:true});d.close()})
  }
  if(item.local&&!gene){point($('q').parentElement,$('q'));return}
  if(gene&&gene!==focusGene&&visible.some(r=>r.Gene===gene)&&(item.local||['map','frontier'].includes(item.id)))selectGene(gene,false);
  item.run()
 }
 function resize(){
  if(!dialog.open)return;
  const vv=window.visualViewport;
  if(!vv)return;
  const gap=vv.height<570||vv.width<540?12:Math.min(96,Math.round(vv.height*.1));
  dialog.style.marginTop=(vv.offsetTop+gap)+'px';
  dialog.style.maxHeight=Math.min(660,vv.height-gap-12)+'px'
 }
 window.visualViewport?.addEventListener('resize',resize);
 window.visualViewport?.addEventListener('scroll',resize);
 opener.onclick=open;
 $('tool-close').onclick=()=>dialog.close();
 $('tool-clear').onclick=()=>{input.value='';renderHits();input.focus()};
 input.oninput=renderHits;
 input.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();run(matches[index])}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();choose(index+(e.key==='ArrowUp'?-1:1))
  }
 };
 list.onpointermove=e=>{
  const row=e.target.closest('[data-index]');
  if(row&&e.pointerType==='mouse'&&(e.movementX||e.movementY))choose(+row.dataset.index,false)
 };
 list.onmousedown=e=>{if(e.target.closest('[data-index]'))e.preventDefault()};
 list.onclick=e=>{
  e.stopPropagation();
  const row=e.target.closest('[data-index]');if(row)run(matches[+row.dataset.index])
 };
 dialog.addEventListener('close',()=>{if(!dialog.open)input.setAttribute('aria-expanded','false')});
 dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const b=dialog.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
 };
 document.addEventListener('keydown',e=>{
  if(!e.isComposing&&!e.altKey&&!e.shiftKey&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
   e.preventDefault();if(!e.repeat)open()
  }
 })
}
