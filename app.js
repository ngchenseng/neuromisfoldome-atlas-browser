'use strict';
const $=id=>document.getElementById(id), safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), fmt=(x,d=3)=>Number(x).toFixed(d);
const paths={decision:'decision_inputs.csv',browser:'neuromisfoldome_atlas_browser_table_v1.csv',release:'neuromisfoldome_atlas_release_table_v1.csv',dict:'data_dictionary.csv',mis:'phase11_misfolding_annotation_table_v2_refined.csv',expert:'figureS10B_structured_atlas_vs_expert_master_table_v1.csv',structure:'structural_context.csv',neural:'expression/neural_expression_context_v1.csv',disease:'expression/disease_neuronal_context_v1.csv',archive:'expression/neuromisfoldome_expression_source_data_v1.zip',metadata:'release_metadata_v1.json'};
const rev='cf319f36c0fc', rank='Priority rank',state='Atlas state',action='Recommended action',st='Bootstrap stability', filters={disease:'Disease class',action,cohort:'Cohort status'}, titles=['All disease classes','All recommended actions','Both cohorts'],names={A:'Discovery-first',B:'Assay-build',C:'Reference-linked'}, id=r=>r.Gene,letter=r=>r[state][6],key=x=>String(x).trim().toUpperCase(),label=x=>x==='C9ORF72'?'C9orf72':x;
let decisions,meta,data,source,refs,neur,contrasts,dict,visible,keys,focusGene='',chosen=[],mode='Evidence',order=rank,asc=true,L='',page='',diff=false,timer;
const publicPath=location.protocol==="file:"?"https://ngchenseng.github.io/neuromisfoldome-atlas-browser/":location.origin+location.pathname;
const url=new URL(location.href),params=url.searchParams,record=g=>data.find(r=>id(r)===key(g)),find=(arr,g)=>arr?.find(r=>key(r.gene_symbol)===g),badge=l=>'<span class="badge" style="--tone:var(--'+l+')">'+l+'</span>',pair=(k,v)=>'<div class="pair"><span>'+safe(k)+'</span><strong>'+safe(v)+'</strong></div>';
function notify(msg){let e=$('notice'); $('modal').open?$('modal').append(e):document.body.append(e); e.textContent=msg;e.hidden=false;clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,2600)}
async function copy(text){try{await navigator.clipboard.writeText(text);notify('Copied to clipboard')}catch{prompt('Copy this link or citation',text)}}
function download(rows,name){if(!rows.length)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Papa.unparse(rows,{escapeFormulae:true})],{type:'text/csv;charset=utf-8'}));a.download='NeuroMisfoldome_'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
function fileURL(k){return 'data/'+paths[k]+'?v='+rev}
async function load(k){
 const res=await fetch(fileURL(k),{cache:'no-store'});
 if(!res.ok)throw Error('Unavailable '+k);
 const bytes=await res.arrayBuffer();
 if(!crypto.subtle)throw Error('Use HTTPS or localhost for release verification');{const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(k==='metadata'?hash.slice(0,12)!==rev:hash!==meta.hashes[paths[k]])throw Error('Release mismatch in '+k)}
 const s=new TextDecoder().decode(bytes);if(k==='metadata')return JSON.parse(s);
 const result=Papa.parse(s,{header:true,skipEmptyLines:'greedy'});if(result.errors.length)throw Error('Invalid table '+k);return result.data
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
 return '<details><summary>Why this recommendation?</summary><p>'+text+'</p><p>These are research priorities for this release. State membership alone does not determine the action.</p></details>'
}
function evidence(r){
 const raw=find(source,id(r));const n=Math.round(raw.evidence_completeness_score*7);
 return '<h3>Evidence profile</h3>'+['Readiness','Opportunity','Evidence completeness','Clinical anchoring','Population representation','Assay support','Assay gap',st].map(k=>'<div class="measure"><span>'+k+'</span><span class="track"><i style="width:'+r[k]*100+'%"></i></span><strong>'+fmt(r[k])+'</strong></div>').join('')+
 '<p class="note">'+n+' of 7 layers present. Baseline state retained in '+Math.round(1000*r[st]).toLocaleString('en-US')+' of 1,000 feature bootstrap replicates with fixed reference centroids.</p>'+
 rationale(r)+'<details><summary>How to read this profile</summary><p>Readiness summarizes evidence completeness, clinical anchoring, assay support and modality breadth. Opportunity combines the assay gap, model-backed discovery and record burden.</p><p>Clustering assigns the state. Separate rules select the recommended action. The priority ranking uses the mean of full-precision readiness and opportunity across this cohort.</p><p>Population representation is the gnomAD fraction of records. Stability measures retention under feature resampling. It does not measure predictive accuracy.</p></details>'+
 '<details><summary>Blinded expert comparison</summary>'+pair('Majority decision',r['Expert consensus action'])+pair('Atlas–expert comparison',r['Atlas-expert match'])+'<p>Seven experts reviewed the evidence independently of the Atlas recommendations. Uncertain majority decisions are excluded from agreement estimates.</p></details>'
}
function expression(r){
 const g=id(r),n=find(neur,g),s=find(refs,g),rows=contrasts?.filter(z=>key(z.gene_symbol)===g);
 let t='<div class="context"><p>These annotations were examined after priorities and recommendations were fixed.</p>';
 t+=n?'<h3>Regional expression · GTEx</h3>'+pair('Highest median TPM',n.gtex_highest_neural_region)+pair('Peak TPM',fmt(n.gtex_maximum_tpm))+pair('Regional specificity τ',fmt(n.gtex_regional_tau))+pair('Effective breadth',fmt(n.gtex_effective_breadth,2)+' / 13')+
 '<h3>Cell-class expression · Allen</h3>'+pair('Highest expression',n.allen_highest_cell_class)+pair('Cell-class specificity τ',fmt(n.allen_cell_class_tau))+pair('Peak class retained',n.allen_dominant_class_retention_n_of_4+' of 4 donor omissions')+
 '<h3>Integrated neural context</h3>'+pair('Specificity',fmt(n.integrated_neural_context_specificity))+pair('Entropy-based specificity',fmt(n.integrated_entropy_context_specificity))+'<p>'+safe(n.context_opportunity_profile)+'. Specificity summarizes relative expression patterns across regions and cell classes.</p>':'<p>Neural expression data unavailable.</p>';
 t+='<details><summary>Neuronal contrasts'+(rows?.length?' ('+rows.length+')':'')+'</summary>';
 if(!rows?.length)t+=rows?'<p>No prespecified contrast for this protein.</p>':'<p>Contrast data unavailable.</p>';
 else {
 t+='<p>'+safe(rows[0].reference_context)+'. Paired Δ is vulnerable minus comparator expression on the log₂ CPM scale. Positive values indicate higher expression in the vulnerable population.</p>';
 if(rows.length>1)t+='<p>Results depend on comparator choice. The global adjustment covers all three comparisons.</p>';
 for(const x of rows)t+='<h4>'+safe(x.vulnerable_population)+' vs '+safe(x.comparator_population)+'</h4>'+pair('Paired donors',x.n_paired_donors)+pair('Mean paired Δ',fmt(x.gene_mean_delta_log2_cpm))+pair('95% CI',fmt(x.gene_ci_low)+' to '+fmt(x.gene_ci_high))+pair('Exact P',Number(x.gene_exact_p).toPrecision(3))+pair('Within-contrast q',Number(x.gene_q_within_contrast).toPrecision(3))+(rows.length>1?pair('Global q',Number(x.gene_q_global_family).toPrecision(3)):'')+pair(x.n_genes_in_aggregate+'-gene aggregate Δ',fmt(x.aggregate_mean_delta_log2_cpm))+pair('Aggregate exact P',Number(x.aggregate_exact_p).toPrecision(3))+'<p>'+safe(x.detection_status)+'</p>';
 t+='<p>Baseline expression alone does not establish selective vulnerability.</p>'}
 t+='</details><details><summary>Misfolding annotations · '+safe(r['Misfolding-feature burden'])+'</summary>'+keys.slice(18,23).map(k=>pair(k,r[k])).join('')+'<p>Broad aggregation or inclusion terms are descriptive and excluded from the four-component count. Annotation burden does not measure misfolding risk.</p></details>';
 if(s)t+='<details><summary>Structure and disorder</summary>'+pair('UniProt disorder coverage',s.unique_aa+' / '+s.uniprot_length+' ('+fmt(s.coverage_pct,2)+'%)')+pair('AlphaFold model',s.model_entity_id+' v'+s.model_version)+pair('Model length',s.model_length)+pair('Model pLDDT below 50',fmt(s.pct_lt50,2)+'%')+'<p>Each percentage uses its own reference length. Low model confidence does not establish disorder.</p><a target="_blank" rel="noopener" href="https://www.uniprot.org/uniprotkb/'+s.uniprot_accession+'/entry">UniProt '+s.uniprot_accession+' ↗</a></details>';else t+='<p>Structure data unavailable.</p>';
 return t+'</div>'
}
function card(){
 const r=record(focusGene),el=$('card');if(!r){el.innerHTML='<p>Clear a filter to see protein details.</p>';return}
 const g=id(r),l=letter(r);
 el.innerHTML='<div class="eyebrow">Protein record &nbsp; / &nbsp; Rank '+r[rank]+'</div><div class="genehead"><h2>'+label(g)+'</h2><div class="actions"><button class="plain" id="link">Copy link</button><button id="add">'+(chosen.includes(g)?'Remove':'+ Compare')+'</button></div></div><p>'+safe(r['Full protein name'])+'</p><div class="meta">'+safe(r['Disease class'])+' <span>·</span> '+r['Cohort status']+' cohort</div>'+
 '<div class="summary"><div class="pair"><span>Comparative state</span><strong class="stateline">'+badge(l)+names[l]+'</strong></div>'+pair('Main limitation',r['Dominant limitation'])+pair('Recommendation',r[action])+'</div>'+
 '<div class="tabs">'+['Evidence','Context','All fields'].map(k=>'<button aria-pressed="'+(mode===k)+'" data-tab="'+k+'">'+k+'</button>').join('')+'</div>'+
 (mode==='Evidence'?evidence(r):mode==='Context'?expression(r):keys.map(k=>'<div class="field"><span>'+k+'</span>'+safe(r[k])+'</div>').join('')+'<details><summary>Full-precision release fields</summary>'+Object.entries(find(source,g)).map(([k,v])=>'<div class="field"><span>'+k+'</span>'+safe(v)+'</div>').join('')+'</details>')+
 '<details><summary>External resources</summary><p>External records may differ from the frozen release.</p><div class="links">'+[['UniProt','https://www.uniprot.org/uniprotkb/'+(find(refs,g)?.uniprot_accession||'?query='+g)],['ClinVar','https://www.ncbi.nlm.nih.gov/clinvar/?term='+g+'%5Bgene%5D'],['AlphaFold','https://alphafold.ebi.ac.uk/search/text/'+g],['PubMed','https://pubmed.ncbi.nlm.nih.gov/?term='+g+'%20neurodegeneration']].map(([k,v])=>'<a rel="noopener noreferrer" target="_blank" href="'+v+'">'+k+' ↗</a>').join('')+'</div></details>'+
 '<div class="buttonrow"><button id="save">Download '+label(g)+' CSV</button><button class="back" id="back">Back to list ↑</button></div>';
 $('add').onclick=()=>toggle(g);$('link').onclick=()=>copy(publicPath+'?gene='+g+'&tab='+encodeURIComponent(mode));$('save').onclick=()=>download([r],g);$('back').onclick=()=>$('atlas').scrollIntoView();
 el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{mode=b.dataset.tab;card();sync();el.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
}
function comparison(){
 const records=chosen.map(record);
 const examplePair=chosen.length===2&&chosen.includes('GRN')&&chosen.includes('OPTN');
 const intro=examplePair
  ? 'GRN and OPTN both belong to State B. GRN has stronger clinical anchoring and meets the criteria for assay development. The Atlas recommends discovery-focused follow-up for OPTN.'
  : 'Choose two or three proteins. Proteins in the same state can have different recommended actions.';
 $('body').innerHTML='<p>'+intro+'</p><div class="dialogtools">'+[0,1,2].map(i=>'<select aria-label="Protein '+(i+1)+'"><option value="">Select protein</option>'+data.map(id).sort().map(g=>'<option value="'+g+'" '+(chosen[i]===g?'selected':chosen.includes(g)?'disabled':'')+'>'+label(g)+'</option>').join('')+'</select>').join('')+'<button id="example">Try GRN and OPTN</button></div>'+
 (chosen.length>1?'<div class="dialogtools"><label class="check"><input type="checkbox" id="diff" '+(diff?'checked':'')+'>Differences only</label><button id="copycmp">Copy comparison link</button><button id="savecmp">Download CSV</button></div><div class="scroll"><table><thead><tr><th>Field</th>'+chosen.map(g=>'<th>'+label(g)+'</th>').join('')+'</tr></thead><tbody>'+keys.slice(1).map(k=>{
 let changed=new Set(records.map(x=>x[k])).size>1;
 return diff&&!changed?'':'<tr class="'+(changed?'changed':'')+'"><td>'+k+'</td>'+records.map(r=>'<td>'+safe(r[k])+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div><p class="note">Shading identifies differences in the 25-field browser table. Scores are rounded to three decimal places. The CSV includes all fields.</p>':'');
 $('body').querySelectorAll('select').forEach((el,i)=>el.onchange=()=>{chosen[i]=el.value;chosen=chosen.filter(Boolean);comparison();render()});
 $('example').onclick=()=>{chosen=['GRN','OPTN'];comparison();render()};
 if(chosen.length>1){$('diff').onchange=()=>{diff=$('diff').checked;comparison();sync()};$('copycmp').onclick=()=>copy(publicPath+'?compare='+chosen.join(',')+(diff?'&diff=1':''));$('savecmp').onclick=()=>download(records,chosen.join('_'))}
}
function openPage(p){
 page=p;sync();$('title').textContent={downloads:'Data and provenance',guide:'Reading the Atlas',compare:'Compare proteins'}[p];
 if(p==='compare')comparison();
 if(p==='downloads'){
 $('body').innerHTML='<p>Atlas v1.0 · Data revision S26a-r1 · Browser '+meta.browser_version+'. The release table is the authoritative record. Browser scores are rounded for display.</p><div class="downloads">'+[
 ['release','Atlas release','34 proteins · 18 fields · Full precision'],['browser','Browser table','34 proteins · 25 fields · Includes expert comparison and annotations'],['dict','Data dictionary','Definitions and sources for all 25 browser fields'],['decision','Recommendation inputs','Cohort-wide values used to explain the three observed actions'],['expert','Expert comparison','Blinded consensus and Atlas assignments'],['mis','Misfolding annotations','Refined components and UniProt feature coverage'],['structure','Structural context','UniProt and AlphaFold identifiers and separate reference lengths'],['neural','Neural expression','Regional, cell-class and integrated summaries'],['disease','Neuronal contrasts','43 gene-level contrasts across three settings'],['archive','Expression source archive','Reviewed tables, source summaries and robustness analyses · ZIP'],['metadata','Release metadata','Versions, provenance and SHA-256 checksums · JSON']].map(([k,title,desc])=>'<a download="'+paths[k].split('/').pop()+'" href="'+fileURL(k)+'">'+title+' ↓<small>'+desc+'</small></a>').join('')+'</div><h3>Resource citation</h3><p style="overflow-wrap:anywhere">'+safe(meta.suggested_citation)+'</p><button id="cite">Copy citation</button><p class="note">Original Atlas materials are dedicated under CC0 1.0. Third-party data retain their own terms. Code is MIT licensed.</p>';$('cite').onclick=()=>copy(meta.suggested_citation)}
 if(p==='guide'){
 $('body').innerHTML='<p>Search any of the 25 browser fields, filter by state or action, then choose a protein to inspect its evidence. Select up to three checkboxes to compare records.</p><h3>Comparative states</h3>'+Object.keys(names).map((l,i)=>'<div class="legend">'+badge(l)+'<strong>'+names[l]+'</strong><span>'+['Discovery-oriented evidence profiles.','Assay-sparse profiles with stronger clinical documentation overall.','Profiles linked to existing assay resources.'][i]+'</span></div>').join('')+'<h3>State, action and rank</h3><p>Clustering grouped proteins by nine evidence features. Separate rules assigned follow-up actions. GRN and OPTN both belong to State B. Their clinical anchoring differs, leading to different recommendations.</p><button class="primary" id="demo">Compare GRN and OPTN</button><h3>How to interpret the numbers</h3><p>A lower rank indicates higher cohort-wide priority. Evidence completeness measures the fraction of seven layers present. A recorded absence counts as a populated flag in the release file. Missing assay records refer to MaveDB and ProteinGym in this release.</p><p>Stability is the proportion of 1,000 feature resamples that retained the original state with fixed reference centroids. Expert agreement compares the action with a blinded majority decision for eligible proteins. Neither measure estimates clinical accuracy.</p><p>Expression, misfolding annotations and structural confidence provide biological context. They were examined after recommendations were fixed.</p><details><summary>Browser field definitions</summary>'+(dict?.map(r=>'<div class="field"><b>'+safe(r.column_name)+'</b><p>'+safe(r.description)+'</p></div>').join('')||'<a href="data/data_dictionary.csv">Download dictionary</a>')+'</details>';
 $('demo').onclick=()=>{chosen=['GRN','OPTN'];openPage('compare');render()}}
 if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0
}
// State profiles describe the reviewed release. Count recommendations independently.
const profiles={
 A:'Clinical documentation is limited. Neither MaveDB nor ProteinGym has a matching assay record in this release.',
 B:'Clinical documentation is stronger than in State A. Both groups lack assay records in MaveDB and ProteinGym.',
 C:'Assay records in MaveDB or ProteinGym provide a reference for reviewing new evidence and tracking gaps.'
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
   <span class="state-action" id="action-${l}"><span class="action-label">Typical action</span> <strong>${safe(typical)}</strong> <span class="state-ratio">${n} of ${members.length}</span></span>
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
 meta=await load('metadata');
 [data,source]=await Promise.all(['browser','release'].map(load));
 keys=Object.keys(data[0]);
 if(meta.browser_version!=='1.2.0'||data.length!==34||keys.length!==25||new Set(data.map(id)).size!==34||source.length!==34||!data.every(r=>{const t=find(source,id(r));return t&&t.recommended_action===r[action]&&t.priority_rank===r[rank]&&t.comparative_state.endsWith(letter(r))&&+t.bootstrap_assignment_stability===+r[st]}))throw Error('Release mismatch');
 [decisions,refs,neur,contrasts,dict]=await Promise.all(['decision','structure','neural','disease','dict'].map(k=>load(k).catch(()=>null)));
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
 if(['compare','downloads','guide'].includes(modal))openPage(modal);
 else if(requested&&focusGene===key(requested)){const row=document.querySelector('tr.selected');$('grid').scrollTop=Math.max(0,row.getBoundingClientRect().top-$('grid').getBoundingClientRect().top-85);if(innerWidth<=1050)$('card').scrollIntoView()}
 else if(requested)notify('Requested gene is absent or outside the current filters.')
}
init().catch(err=>{console.error(err);$('app').hidden=true;$('status').hidden=false;$('status').textContent='The Atlas release could not be verified. Reload after deployment or check the files in the repository.'});
