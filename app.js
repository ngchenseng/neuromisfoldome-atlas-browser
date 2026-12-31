'use strict';
const $=id=>document.getElementById(id), safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), fmt=(x,d=3)=>Number(x).toFixed(d);
const regionalHash='a85e34444ca58759646d59d24b699832670e69a36f9d884db760962c7cee46f2';
const paths={regional:'expression/source/8a/figure8A_median_tpm_matrix_v1.csv',decision:'decision_inputs.csv',browser:'neuromisfoldome_atlas_browser_table_v1.csv',release:'neuromisfoldome_atlas_release_table_v1.csv',dict:'data_dictionary.csv',mis:'phase11_misfolding_annotation_table_v2_refined.csv',expert:'figureS10B_structured_atlas_vs_expert_master_table_v1.csv',structure:'structural_context.csv',neural:'expression/neural_expression_context_v1.csv',disease:'expression/disease_neuronal_context_v1.csv',archive:'expression/neuromisfoldome_expression_source_data_v1.zip',metadata:'release_metadata_v1.json'};
const rev='cf319f36c0fc', rank='Priority rank',state='Atlas state',action='Recommended action',st='Bootstrap stability', filters={disease:'Disease class',action,cohort:'Cohort status'}, titles=['All disease classes','All recommended actions','Both cohorts'],names={A:'Discovery-first',B:'Assay-build',C:'Reference-linked'}, id=r=>r.Gene,letter=r=>r[state][6],key=x=>String(x).trim().toUpperCase(),label=x=>x==='C9ORF72'?'C9orf72':x;
let regional,decisions,meta,data,source,refs,neur,contrasts,dict,visible,keys,focusGene='',chosen=[],mode='Evidence',order=rank,asc=true,L='',page='',diff=false,timer;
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
 if(k==='metadata'?hash.slice(0,12)!==rev:hash!==(k==='regional'?regionalHash:meta.hashes[paths[k]]))throw Error('Release mismatch in '+k)}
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
 <a href="${fileURL('regional')}" download="figure8A_median_tpm_matrix_v1.csv">Download GTEx matrix · CSV</a></details>`:'<p>Full regional profile unavailable. The peak shown comes from the reviewed expression summary.</p>';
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
 let t='<div class="context"><p>Expression and annotations provide biological context. They did not determine Atlas rankings or recommendations.</p>';
 if(s)t+='<div class="structure-row"><div><strong>Structure and disorder</strong><small>AlphaFold DB · v'+safe(s.model_version)+' · '+safe(s.model_length)+' aa</small></div><button class="primary" id="view3d" aria-haspopup="dialog">View 3D model</button></div>';
 t+=n?'<h3>Regional expression · GTEx</h3>'+regionalPanel(n)+pair('Regional specificity τ',fmt(n.gtex_regional_tau))+pair('Effective breadth',fmt(n.gtex_effective_breadth,2)+' / 13')+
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
 if(s)t+='<details><summary>Structure and disorder</summary><button id="view3d-more" aria-haspopup="dialog">View 3D model</button>'+pair('UniProt disorder coverage',s.unique_aa+' / '+s.uniprot_length+' ('+fmt(s.coverage_pct,2)+'%)')+pair('AlphaFold model',s.model_entity_id+' v'+s.model_version)+pair('Model length',s.model_length)+pair('Model pLDDT below 50',fmt(s.pct_lt50,2)+'%')+'<p>Each percentage uses its own reference length. Low model confidence does not establish disorder.</p><a target="_blank" rel="noopener" href="https://www.uniprot.org/uniprotkb/'+s.uniprot_accession+'/entry">UniProt '+s.uniprot_accession+' ↗</a></details>';else t+='<p>Structure data unavailable.</p>';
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
 el.querySelectorAll('#view3d,#view3d-more').forEach(b=>b.onclick=()=>openStructure(find(refs,g)));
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
 [regional,decisions,refs,neur,contrasts,dict]=await Promise.all(['regional','decision','structure','neural','disease','dict'].map(k=>load(k).catch(()=>null)));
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
 $('mol-slider').value=1;$('mol-readout').textContent='Choose a position';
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
 $('mol-readout').textContent='Choose a position';$('mol-length').textContent=points.length;
 $('mol-strip').hidden=false;
}
async function openStructure(s){
 const ticket=++molTicket;
 resetScene();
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

init().catch(err=>{console.error(err);$('app').hidden=true;$('status').hidden=false;$('status').textContent='The Atlas release could not be verified. Reload after deployment or check the files in the repository.'});
