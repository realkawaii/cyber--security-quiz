const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let questions=[], byId=new Map(), current=null, reviewQueue=[];
const HISTORY_KEY='cq_history_v1', SYNC_KEY='cq_sync_v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function loadHistory(){try{return JSON.parse(localStorage.getItem(HISTORY_KEY))||[]}catch{return[]}}
function saveHistory(h){localStorage.setItem(HISTORY_KEY,JSON.stringify(h));renderHistory();renderWrong();}
function loadSync(){try{return JSON.parse(localStorage.getItem(SYNC_KEY))||{}}catch{return{}}}
function saveSync(s){localStorage.setItem(SYNC_KEY,JSON.stringify(s));$('#sync-token').value=s.token||'';$('#sync-gist').value=s.gistId||'';}

async function init(){
  try{
    const r=await fetch('data/questions.json'); if(!r.ok) throw new Error(r.status);
    questions=await r.json(); byId=new Map(questions.map(q=>[q.id,q]));
    [1,2,3].forEach(d=>{$('#count-'+d).textContent=`（${questions.filter(q=>q.day===d).length} 題）`});
    $('#load-status').textContent=`題庫共 ${questions.length} 題，已載入。`;
  }catch(e){$('#load-status').textContent='題庫載入失敗，請確認網站是透過 http/https 開啟。';}
  const s=loadSync(); $('#sync-token').value=s.token||''; $('#sync-gist').value=s.gistId||'';
  renderHistory(); renderWrong(); renderBank();
}
$$('nav button').forEach(b=>b.onclick=()=>{
  $$('nav button').forEach(x=>x.classList.toggle('active',x===b));
  ['quiz','bank','summary','history','wrong','sync'].forEach(t=>$('#tab-'+t).hidden=t!==b.dataset.tab);
  if(b.dataset.tab==='history')renderHistory(); if(b.dataset.tab==='wrong')renderWrong(); if(b.dataset.tab==='bank')renderBank();
});
function switchTab(name){document.querySelector(`nav button[data-tab="${name}"]`).click();}

$('#start-btn').onclick=()=>{
  const days=$$('.day-check:checked').map(x=>Number(x.value));
  if(!days.length)return alert('請至少勾選一天。');
  const pool=questions.filter(q=>days.includes(q.day));
  if(pool.length<1)return alert('這個範圍沒有題目。');
  startQuiz(shuffle(pool).slice(0,Math.min(10,pool.length)),'normal',days);
};
function startQuiz(qs,mode,days){
  current={qs,mode,days,answers:{},startedAt:new Date().toISOString()};
  $('#result-area').innerHTML='';
  $('#quiz-area').innerHTML=`<div class="card"><h2>${mode==='review'?'錯題測驗':'測驗'}（${qs.length} 題）</h2><p class="muted" id="progress"></p>`+
    qs.map((q,i)=>`<div class="question" data-qid="${q.id}"><h3>${i+1}. ${esc(q.question)}</h3><span class="tag">第${q.day}天</span><span class="tag">${esc(q.unit||'')}</span>`+
      q.options.map((o,oi)=>`<button class="option" data-qid="${q.id}" data-oi="${oi}">${'ABCD'[oi]}. ${esc(o)}</button>`).join('')+`</div>`).join('')+
    `<button id="submit-btn" class="primary">交卷</button></div>`;
  updateProgress();
  $$('#quiz-area .option').forEach(b=>b.onclick=()=>{
    current.answers[b.dataset.qid]=Number(b.dataset.oi);
    $$(`#quiz-area .option[data-qid="${b.dataset.qid}"]`).forEach(x=>x.classList.toggle('selected',x===b));
    updateProgress();
  });
  $('#submit-btn').onclick=submitQuiz;
  $('#quiz-area').scrollIntoView({behavior:'smooth'});
}
function updateProgress(){$('#progress').textContent=`已作答 ${Object.keys(current.answers).length} / ${current.qs.length} 題`;}
function submitQuiz(){
  if(Object.keys(current.answers).length<current.qs.length && !confirm('還有題目未作答，未答會算錯。確定交卷？'))return;
  const correct=[],wrong=[];
  current.qs.forEach(q=>{(current.answers[q.id]===q.answerIndex?correct:wrong).push(q.id)});
  const score=Math.round(correct.length/current.qs.length*100);
  const attempt={id:'a-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),startedAt:current.startedAt,finishedAt:new Date().toISOString(),mode:current.mode,days:current.days,questionIds:current.qs.map(q=>q.id),answers:current.answers,correctIds:correct,wrongIds:wrong,score,total:current.qs.length};
  const h=loadHistory(); h.push(attempt); saveHistory(h);
  const wrongHtml=wrong.length?wrong.map(id=>{const q=byId.get(id);const mine=current.answers[id];return `<div class="wrong-item"><h3>${esc(q.question)}</h3><p>你的答案：${mine===undefined?'未作答':'ABCD'[mine]+'. '+esc(q.options[mine])}</p><p><strong>正確答案：${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</strong></p><p>${esc(q.explanation||'')}</p><p class="muted">第${q.day}天・${esc(q.unit||'')}・${esc(q.source||'')}</p></div>`}).join(''):'<p>全部答對，太好了！</p>';
  let next='';
  if(reviewQueue.length) next=`<button id="next-review" class="primary">繼續下一輪錯題（剩 ${reviewQueue.length} 題）</button>`;
  $('#result-area').innerHTML=`<div class="card"><h2>測驗結果</h2><div class="score">${score} 分</div><p>答對 ${correct.length} / ${current.qs.length} 題</p><h3>錯題</h3>${wrongHtml}<div class="row"><button onclick="window.scrollTo({top:0,behavior:'smooth'})">再測一次</button>${next}</div></div>`;
  $('#quiz-area').innerHTML=''; $('#result-area').scrollIntoView({behavior:'smooth'});
  const nb=$('#next-review'); if(nb)nb.onclick=()=>{const chunk=reviewQueue.splice(0,10);startQuiz(chunk,'review',[...new Set(chunk.map(q=>q.day))]);};
  autoSync();
}
function wrongStats(){
  const map=new Map();
  loadHistory().forEach(a=>{a.questionIds.forEach(id=>{const s=map.get(id)||{wrong:0,correct:0,lastWrong:null,lastCorrect:null};if(a.wrongIds.includes(id)){s.wrong++;s.lastWrong=a.finishedAt}else{s.correct++;s.lastCorrect=a.finishedAt}map.set(id,s)})});
  return [...map.entries()].filter(([,s])=>s.wrong>0).map(([id,s])=>({q:byId.get(id),...s,mastered:s.lastCorrect&&s.lastWrong&&s.lastCorrect>s.lastWrong})).filter(x=>x.q).sort((a,b)=>b.wrong-a.wrong||String(b.lastWrong).localeCompare(String(a.lastWrong)));
}
function renderWrong(){
  const list=wrongStats();
  $('#wrong-status').textContent=list.length?`曾答錯 ${list.length} 題，其中尚未答對 ${list.filter(x=>!x.mastered).length} 題。`:'目前還沒有錯題紀錄。';
  $('#wrong-list').innerHTML=list.map(x=>`<div class="wrong-item"><label class="check"><input type="checkbox" class="wrong-check" value="${x.q.id}"> 第${x.q.day}天・${esc(x.q.unit||'')}・錯 ${x.wrong} 次${x.mastered?'・已答對過':'・尚未答對'}<br>${esc(x.q.question)}</label><details><summary>看答案與解析</summary><p><strong>${'ABCD'[x.q.answerIndex]}. ${esc(x.q.options[x.q.answerIndex])}</strong></p><p>${esc(x.q.explanation||'')}</p></details></div>`).join('');
}
$('#wrong-select-all').onclick=()=>$$('.wrong-check').forEach(x=>x.checked=true);
$('#wrong-clear').onclick=()=>$$('.wrong-check').forEach(x=>x.checked=false);
$('#wrong-select-unmastered').onclick=()=>{const ids=new Set(wrongStats().filter(x=>!x.mastered).map(x=>x.q.id));$$('.wrong-check').forEach(x=>x.checked=ids.has(x.value));};
$('#wrong-start').onclick=()=>{
  const ids=$$('.wrong-check:checked').map(x=>x.value);
  if(!ids.length)return alert('請先勾選錯題，或按全選錯題。');
  reviewQueue=shuffle(ids.map(id=>byId.get(id)).filter(Boolean));
  const chunk=reviewQueue.splice(0,10); switchTab('quiz'); startQuiz(chunk,'review',[...new Set(chunk.map(q=>q.day))]);
};
function renderHistory(){
  const h=[...loadHistory()].sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)));
  $('#history-summary').textContent=h.length?`共 ${h.length} 次測驗，平均 ${Math.round(h.reduce((s,a)=>s+a.score,0)/h.length)} 分，最近一次 ${h[0].score} 分。`:'目前還沒有測驗紀錄。';
  $('#history-list').innerHTML=h.map(a=>`<div class="history-item"><strong>${new Date(a.finishedAt).toLocaleString('zh-TW')}</strong>・${a.mode==='review'?'錯題測驗':'一般測驗'}・第${(a.days||[]).join('、')}天・<strong>${a.score} 分</strong>（${a.correctIds.length}/${a.total}）<details><summary>看這次錯題（${a.wrongIds.length} 題）</summary>${a.wrongIds.map(id=>{const q=byId.get(id);return q?`<p>${esc(q.question)}<br><strong>正解：${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</strong><br>${esc(q.explanation||'')}</p>`:''}).join('')||'<p>無錯題</p>'}</details></div>`).join('');
}
// Question bank reading
let bankDay=1;
function renderBank(){
  if(!questions.length)return;
  const dayQs=questions.filter(q=>q.day===bankDay);
  const unitSel=$('#bank-unit'), currentUnit=unitSel.value;
  const units=[...new Set(dayQs.map(q=>q.unit).filter(Boolean))];
  unitSel.innerHTML='<option value="">全部單元</option>'+units.map(u=>`<option value="${esc(u)}">${esc(u)}</option>`).join('');
  unitSel.value=units.includes(currentUnit)?currentUnit:'';
  const kw=$('#bank-search').value.trim().toLowerCase();
  const show=$('#bank-show-answer').checked;
  const list=dayQs.filter(q=>(!unitSel.value||q.unit===unitSel.value)&&(!kw||[q.question,q.unit,q.explanation,...q.options].join(' ').toLowerCase().includes(kw)));
  $('#bank-status').textContent=`第${bankDay}天共 ${dayQs.length} 題，目前顯示 ${list.length} 題。`;
  $('#bank-list').innerHTML=list.length?list.map((q,i)=>`<div class="bank-item"><h3>${i+1}. ${esc(q.question)}</h3><span class="tag">第${q.day}天</span><span class="tag">${esc(q.unit||'')}</span><span class="tag">${esc(q.source||'')}</span>`+
    q.options.map((o,oi)=>`<div class="bank-option${show&&oi===q.answerIndex?' correct':''}">${'ABCD'[oi]}. ${esc(o)}${show&&oi===q.answerIndex?' ✓ 正確答案':''}</div>`).join('')+
    (show?`<p class="bank-explain"><strong>解析：</strong>${esc(q.explanation||'')}</p>`:`<details><summary>看答案與解析</summary><p><strong>正確答案：${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</strong></p><p>${esc(q.explanation||'')}</p></details>`)+`</div>`).join(''):'<p class="muted">沒有符合條件的題目。</p>';
}
$$('.bank-day-btn').forEach(b=>b.onclick=()=>{bankDay=Number(b.dataset.day);$$('.bank-day-btn').forEach(x=>x.classList.toggle('active',x===b));$('#bank-unit').value='';renderBank();});
$('#bank-search').addEventListener('input',renderBank);
$('#bank-unit').addEventListener('change',renderBank);
$('#bank-show-answer').addEventListener('change',renderBank);
// Summary markdown (simple renderer)
function mdToHtml(md){
  const lines=md.split(/\r?\n/);let html='',inList=false;
  const inline=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`(.+?)`/g,'<code>$1</code>');
  for(const line of lines){
    if(/^\s*[-*]\s+/.test(line)){if(!inList){html+='<ul>';inList=true}html+=`<li>${inline(line.replace(/^\s*[-*]\s+/,''))}</li>`;continue}
    if(inList){html+='</ul>';inList=false}
    if(/^#\s+/.test(line))html+=`<h1>${inline(line.slice(2))}</h1>`;
    else if(/^##\s+/.test(line))html+=`<h2>${inline(line.slice(3))}</h2>`;
    else if(/^###\s+/.test(line))html+=`<h3>${inline(line.slice(4))}</h3>`;
    else if(line.trim())html+=`<p>${inline(line)}</p>`;
  }
  if(inList)html+='</ul>';return html;
}
$$('.summary-btn').forEach(b=>b.onclick=async()=>{
  $('#summary-content').textContent='載入中…';
  try{const r=await fetch(`summaries/day${b.dataset.day}.md`);if(!r.ok)throw 0;$('#summary-content').innerHTML=mdToHtml(await r.text());}
  catch{$('#summary-content').textContent='重點整理載入失敗。';}
});
// Sync via secret Gist
function syncSettingsFromForm(){return{token:$('#sync-token').value.trim(),gistId:$('#sync-gist').value.trim()};}
async function gh(path,opts={},token){
  const r=await fetch('https://api.github.com'+path,{...opts,headers:{'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'Content-Type':'application/json',...(opts.headers||{})}});
  if(!r.ok)throw new Error('GitHub API '+r.status+' '+(await r.text()).slice(0,200));
  return r.json();
}
async function pullMerge(token,gistId){
  const g=await gh('/gists/'+gistId,{},token);
  const f=g.files['cyber-quiz-history.json']; if(!f)throw new Error('Gist 裡沒有 cyber-quiz-history.json');
  let text=f.content; if(f.truncated){text=await (await fetch(f.raw_url)).text();}
  const remote=JSON.parse(text).attempts||[];
  const map=new Map(loadHistory().map(a=>[a.id,a])); remote.forEach(a=>map.set(a.id,a));
  const merged=[...map.values()].sort((a,b)=>String(a.finishedAt).localeCompare(String(b.finishedAt)));
  saveHistory(merged); return merged;
}
async function pushSync(show=true){
  const s=syncSettingsFromForm(); if(!s.token)throw new Error('請先貼上 GitHub token。');
  let attempts=loadHistory();
  if(s.gistId) attempts=await pullMerge(s.token,s.gistId);
  const content=JSON.stringify({version:1,updatedAt:new Date().toISOString(),attempts},null,2);
  let gistId=s.gistId;
  if(gistId){await gh('/gists/'+gistId,{method:'PATCH',body:JSON.stringify({files:{'cyber-quiz-history.json':{content}}})},s.token);}
  else{const g=await gh('/gists',{method:'POST',body:JSON.stringify({description:'資通安全概論測驗紀錄同步',public:false,files:{'cyber-quiz-history.json':{content}}})},s.token);gistId=g.id;}
  saveSync({token:s.token,gistId});
  if(show)$('#sync-status').textContent=`同步完成。Gist ID：${gistId}，共 ${attempts.length} 次紀錄。請把這個 Gist ID 留著，在其他裝置輸入。`;
  return gistId;
}
$('#sync-push').onclick=async()=>{try{$('#sync-status').textContent='同步中…';await pushSync();}catch(e){$('#sync-status').textContent='同步失敗：'+e.message;}};
$('#sync-pull').onclick=async()=>{try{const s=syncSettingsFromForm();if(!s.token||!s.gistId)throw new Error('請輸入 token 和 Gist ID。');$('#sync-status').textContent='下載中…';const m=await pullMerge(s.token,s.gistId);saveSync(s);$('#sync-status').textContent=`下載合併完成，共 ${m.length} 次紀錄。`;}catch(e){$('#sync-status').textContent='下載失敗：'+e.message;}};
$('#sync-clear').onclick=()=>{localStorage.removeItem(SYNC_KEY);$('#sync-token').value='';$('#sync-gist').value='';$('#sync-status').textContent='已清除本機同步設定，測驗紀錄還在。';};
async function autoSync(){const s=loadSync();if(s.token&&s.gistId){try{await pushSync(false);}catch(e){console.warn('auto sync failed',e)}}}
$('#export-btn').onclick=()=>{
  const blob=new Blob([JSON.stringify({version:1,attempts:loadHistory()},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='cyber-quiz-history.json';a.click();URL.revokeObjectURL(a.href);
};
$('#import-file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{const data=JSON.parse(await file.text());const map=new Map(loadHistory().map(a=>[a.id,a]));(data.attempts||[]).forEach(a=>map.set(a.id,a));saveHistory([...map.values()]);alert('匯入完成。');}catch{alert('匯入失敗，檔案格式不正確。');}
};
init();
