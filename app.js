const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let questions=[],byId=new Map(),session=null,timerId=null,remaining=0,bankShown=50,reviewSeg='pending',summaryDay=1;
const HKEY='cq_history_v1',MKEY='cq_meta_v1',SKEY='cq_sync_v1',SESS='cq_session_v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const history=()=>load(HKEY,[]);
const meta=()=>Object.assign({favorites:[],guesses:[],notes:{},fontLarge:false},load(MKEY,{}));
const saveMeta=m=>save(MKEY,m);

async function init(){
  try{const r=await fetch('data/questions.json');questions=await r.json();byId=new Map(questions.map(q=>[q.id,q]));$('#badge-total').textContent=questions.length;$('#load-status').textContent=`題庫共 ${questions.length} 題，已載入。`;}
  catch{$('#load-status').textContent='題庫載入失敗，請透過 http/https 開啟網站。';}
  const s=load(SKEY,{});$('#sync-token').value=s.token||'';$('#sync-gist').value=s.gistId||'';
  buildRange();renderAll();loadSummary(1);
  const saved=load(SESS,null);if(saved&&saved.qs&&saved.qs.length)session=saved;
  renderUnfinished();
}
function renderAll(){renderHome();renderHistory();renderBank();renderReview();updateSettingSummary();}
function switchTab(name){
  $$('.bottomnav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
  ['home','practice','study','review','settings'].forEach(t=>$('#tab-'+t).hidden=t!==name);
  if(name==='home')renderHome();if(name==='review')renderReview();if(name==='study')renderBank();
  window.scrollTo({top:0});
}
$$('.bottomnav button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
$$('[data-go]').forEach(b=>b.onclick=()=>switchTab(b.dataset.go));

/* 狀態推導 */
function qStatus(){
  const map=new Map();
  history().forEach(a=>a.questionIds.forEach(id=>{
    const s=map.get(id)||{wrong:0,correct:0,lastWrong:null,lastCorrect:null,answered:0};s.answered++;
    if(a.wrongIds.includes(id)){s.wrong++;s.lastWrong=a.finishedAt}else{s.correct++;s.lastCorrect=a.finishedAt}
    map.set(id,s);
  }));
  const m=meta();
  questions.forEach(q=>{const s=map.get(q.id)||{wrong:0,correct:0,answered:0};s.favorite=m.favorites.includes(q.id);s.guess=m.guesses.includes(q.id);
    s.mastered=s.correct>0&&(!s.lastWrong||s.lastCorrect>s.lastWrong)&&!s.guess;
    s.pending=(s.wrong>0&&!s.mastered)||s.guess;map.set(q.id,s);});
  return map;
}
function pendingQuestions(){const st=qStatus();return questions.filter(q=>st.get(q.id).pending);}

/* 總覽 */
function renderHome(){
  const h=history(),today=new Date().toDateString(),week=Date.now()-7*864e5;
  const answeredIds=new Set(h.flatMap(a=>a.questionIds));
  $('#stat-today').textContent=h.filter(a=>new Date(a.finishedAt).toDateString()===today).reduce((s,a)=>s+a.total,0);
  $('#stat-rate').textContent=questions.length?Math.round(answeredIds.size/questions.length*100)+'%':'0%';
  $('#stat-rate-sub').textContent=`${answeredIds.size} / ${questions.length} 題`;
  const pend=pendingQuestions().length;$('#stat-pending').textContent=pend;$('#badge-pending').textContent=pend;
  $('#stat-week').textContent=h.filter(a=>new Date(a.finishedAt).getTime()>=week).reduce((s,a)=>s+a.total,0);
  // per day ability
  $('#day-ability').innerHTML=[1,2,3].map(d=>{
    let c=0,t=0;h.forEach(a=>a.questionIds.forEach(id=>{const q=byId.get(id);if(q&&q.day===d){t++;if(a.correctIds.includes(id))c++}}));
    const pct=t?Math.round(c/t*100):0;
    return `<div class="ability"><div class="ability-head"><strong>第${d}天</strong><span>${t?`答對率 ${pct}%（${c}/${t}）`:'尚未作答'}</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }).join('');
  // weakest unit
  const units={};h.forEach(a=>a.questionIds.forEach(id=>{const q=byId.get(id);if(!q)return;units[q.unit]=units[q.unit]||{c:0,t:0};units[q.unit].t++;if(a.correctIds.includes(id))units[q.unit].c++}));
  const weak=Object.entries(units).filter(([,v])=>v.t>=3).sort((a,b)=>a[1].c/a[1].t-b[1].c/b[1].t)[0];
  $('#weakest').textContent=weak?`目前最需加強：${weak[0]}（答對率 ${Math.round(weak[1].c/weak[1].t*100)}%）`:'完成幾回合練習後，這裡會顯示最需加強的單元。';
  renderUnfinished();
}
function renderUnfinished(){
  const s=load(SESS,null);
  const html=s&&s.qs&&s.qs.length?`<div class="card"><strong>有一份未完成的考卷</strong><p class="muted">停在第 ${s.index+1} / ${s.qs.length} 題 · 已作答 ${Object.keys(s.answers).length} 題</p><div class="row"><button class="primary" id="resume-btn">繼續作答</button><button id="discard-btn">捨棄</button></div></div>`:'';
  $('#unfinished').innerHTML=html;$('#study-continue').innerHTML=html;
  $$('#resume-btn').forEach(b=>b.onclick=()=>{session=load(SESS,null);switchTab('practice');renderQuiz();});
  $$('#discard-btn').forEach(b=>b.onclick=()=>{localStorage.removeItem(SESS);session=null;$('#quiz-area').innerHTML='';renderUnfinished();});
}
function renderHistory(){
  const h=[...history()].sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)));
  $('#history-summary').textContent=h.length?`共 ${h.length} 次，平均 ${Math.round(h.reduce((s,a)=>s+a.score,0)/h.length)} 分，最近一次 ${h[0].score} 分。`:'目前還沒有測驗紀錄。';
  $('#history-list').innerHTML=h.slice(0,20).map(a=>`<div class="history-item"><strong>${new Date(a.finishedAt).toLocaleString('zh-TW')}</strong>・${a.mode==='exam'?'考試模式':a.mode==='review'?'錯題複習':'練習模式'}・<strong>${a.score} 分</strong>（${a.correctIds.length}/${a.total}）<details><summary>看錯題（${a.wrongIds.length}）</summary>${a.wrongIds.map(id=>{const q=byId.get(id);return q?`<p>${esc(q.question)}<br><strong>正解：${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</strong><br>${esc(q.explanation||'')}</p>`:''}).join('')||'<p>無錯題</p>'}</details></div>`).join('');
}

/* 練習設定 */
function buildRange(){
  $('#range-groups').innerHTML=[1,2,3].map(d=>{
    const units=[...new Set(questions.filter(q=>q.day===d).map(q=>q.unit))];
    return `<h3>第${d}天（${questions.filter(q=>q.day===d).length} 題） <button class="day-all" data-day="${d}">全選／取消</button></h3><div class="chips">${units.map(u=>`<label class="chip"><input type="checkbox" class="unit-check" data-day="${d}" value="${esc(u)}" checked>${esc(u)}（${questions.filter(q=>q.day===d&&q.unit===u).length}）</label>`).join('')}</div>`;
  }).join('');
  $$('.unit-check').forEach(c=>c.onchange=updateSettingSummary);
  $$('.day-all').forEach(b=>b.onclick=()=>{const cs=$$(`.unit-check[data-day="${b.dataset.day}"]`);const target=!cs.every(c=>c.checked);cs.forEach(c=>c.checked=target);updateSettingSummary();});
}
function selectedPool(){const units=new Set($$('.unit-check:checked').map(c=>c.dataset.day+'|'+c.value));return questions.filter(q=>units.has(q.day+'|'+q.unit));}
function updateSettingSummary(){
  if(!questions.length)return;
  const pool=selectedPool(),mode=document.querySelector('input[name=mode]:checked').value;
  const count=$('#quiz-count').value,timer=$('#quiz-timer').value;
  $('#range-summary').textContent=`已選 ${$$('.unit-check:checked').length} 個單元，共 ${pool.length} 題。`;
  $('#setting-summary').textContent=`${mode==='exam'?'考試模式':'練習模式'} · ${count==='all'?pool.length:count} 題 · ${timer==='0'?'不限時':'每題 '+timer+' 秒'}`;
}
$$('input[name=mode]').forEach(r=>r.onchange=updateSettingSummary);
$('#quiz-count').onchange=updateSettingSummary;$('#quiz-timer').onchange=updateSettingSummary;
$('#range-all').onclick=()=>{$$('.unit-check').forEach(c=>c.checked=true);updateSettingSummary();};
$('#range-clear').onclick=()=>{$$('.unit-check').forEach(c=>c.checked=false);updateSettingSummary();};
$('#start-btn').onclick=()=>{
  const pool=selectedPool();if(!pool.length)return alert('請至少選擇一個單元。');
  const count=$('#quiz-count').value==='all'?pool.length:Math.min(Number($('#quiz-count').value),pool.length);
  startSession(shuffle(pool).slice(0,count),document.querySelector('input[name=mode]:checked').value,Number($('#quiz-timer').value));
};
function startSession(qs,mode,timerSec){
  session={qs:qs.map(q=>q.id),mode,timerSec,index:0,answers:{},revealed:{},guessed:[],startedAt:new Date().toISOString()};
  save(SESS,session);$('#result-area').innerHTML='';$('#practice-setup').hidden=true;renderQuiz();
}

/* 作答 */
function renderQuiz(){
  if(!session)return;
  $('#practice-setup').hidden=true;
  const q=byId.get(session.qs[session.index]),m=meta();
  const answered=session.answers[q.id]!==undefined,revealed=session.mode==='practice'&&answered;
  const large=m.fontLarge;
  $('#quiz-area').innerHTML=`<div class="${large?'large':''}">
    <div class="quiz-head"><button id="pause-btn">← 暫停</button><strong>${session.mode==='exam'?'考試模式':session.mode==='review'?'錯題複習':'練習模式'}</strong><span>第 ${session.index+1} / ${session.qs.length} 題</span><button id="font-btn">字級：${large?'大字':'標準'}</button></div>
    <div class="progress"><i style="width:${(session.index+1)/session.qs.length*100}%"></i></div>
    ${session.timerSec?`<p class="muted">本題剩餘 <strong id="timer">${remaining||session.timerSec}</strong> 秒</p>`:''}
    ${session.mode==='practice'&&!answered?'<div class="card">專注作答，解析會在選答後出現。</div>':''}
    <div class="qcard"><div class="qmeta"><span>題目</span><span class="pill">第${q.day}天・${esc(q.unit||'')}</span></div>
    <p class="qtext">${esc(q.question)}</p>
    ${q.options.map((o,oi)=>{
      let cls='option',mark='';
      if(revealed&&oi===q.answerIndex){cls+=' correct';mark='<span class="mark">✓ 正確答案</span>'}
      else if(revealed&&oi===session.answers[q.id]){cls+=' wrong';mark='<span class="mark">✕ 你的答案</span>'}
      else if(answered&&oi===session.answers[q.id])cls+=' selected';
      return `<button class="${cls}" data-oi="${oi}" ${revealed?'disabled':''}><span class="letter">${'ABCD'[oi]}</span><span>${esc(o)}</span>${mark}</button>`;
    }).join('')}
    <div class="toolbar">
      <button id="fav-btn" class="${m.favorites.includes(q.id)?'on':''}">${m.favorites.includes(q.id)?'★ 已收藏':'☆ 收藏'}</button>
      <button id="guess-btn" class="${session.guessed.includes(q.id)?'on':''}">${session.guessed.includes(q.id)?'✓ 已標記猜題':'? 這題是猜的'}</button>
      <button id="study-btn">▧ 看本單元重點</button>
      <button id="note-btn">✎ ${m.notes[q.id]?'編輯筆記':'新增個人筆記'}</button>
    </div>
    ${m.notes[q.id]?`<p class="warn">我的筆記：${esc(m.notes[q.id])}</p>`:''}
    ${revealed?`<div class="feedback ${session.answers[q.id]===q.answerIndex?'ok':'bad'}"><strong>${session.answers[q.id]===q.answerIndex?'回答正確':'回答錯誤'}</strong><h3>答案解析</h3><p><strong>為什麼是這個答案？</strong><br>正確答案是 ${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</p><p><strong>觀念說明</strong><br>${esc(q.explanation||'')}</p><p class="muted">出處：${esc(q.source||'')}・下次複習：${session.answers[q.id]===q.answerIndex?'依間隔複習':'1 天後複習'}</p></div>`:''}
    </div>
    ${session.mode==='exam'?`<div class="qnav">${session.qs.map((id,i)=>`<button data-i="${i}" class="${session.answers[id]!==undefined?'answered':''} ${i===session.index?'current':''}">${i+1}</button>`).join('')}</div>`:''}
    ${(session.mode==='exam'||revealed)?`<div class="prevnext"><button id="prev-btn" ${session.index===0?'disabled':''}>← 上一題</button><button id="next-btn" class="primary">${session.index===session.qs.length-1?'交卷':'下一題 →'}</button></div>`:''}
  </div>`;
  $$('#quiz-area .option').forEach(b=>b.onclick=()=>answer(Number(b.dataset.oi)));
  $('#pause-btn').onclick=()=>{stopTimer();save(SESS,session);$('#quiz-area').innerHTML='';$('#practice-setup').hidden=false;switchTab('home');};
  $('#font-btn').onclick=()=>{const mm=meta();mm.fontLarge=!mm.fontLarge;saveMeta(mm);renderQuiz();};
  $('#fav-btn').onclick=()=>{toggleMeta('favorites',q.id);renderQuiz();};
  $('#guess-btn').onclick=()=>{session.guessed=session.guessed.includes(q.id)?session.guessed.filter(x=>x!==q.id):[...session.guessed,q.id];save(SESS,session);renderQuiz();};
  $('#study-btn').onclick=()=>{stopTimer();save(SESS,session);switchTab('study');setStudySeg('material');loadSummary(q.day);};
  $('#note-btn').onclick=()=>{const mm=meta();const text=prompt('個人筆記',mm.notes[q.id]||'');if(text!==null){if(text.trim())mm.notes[q.id]=text.trim();else delete mm.notes[q.id];saveMeta(mm);renderQuiz();}};
  const prev=$('#prev-btn'),next=$('#next-btn');
  if(prev)prev.onclick=()=>{session.index--;save(SESS,session);startTimer();renderQuiz();};
  if(next)next.onclick=()=>{if(session.index===session.qs.length-1)finishQuiz();else{session.index++;save(SESS,session);startTimer();renderQuiz();}};
  $$('.qnav button').forEach(b=>b.onclick=()=>{session.index=Number(b.dataset.i);save(SESS,session);startTimer();renderQuiz();});
  if(session.timerSec&&!revealed&&!timerId)startTimer();
}
function toggleMeta(key,id){const m=meta();m[key]=m[key].includes(id)?m[key].filter(x=>x!==id):[...m[key],id];saveMeta(m);}
function answer(oi){const q=byId.get(session.qs[session.index]);session.answers[q.id]=oi;save(SESS,session);if(session.mode==='practice')stopTimer();renderQuiz();}
function startTimer(){
  stopTimer();if(!session||!session.timerSec)return;remaining=session.timerSec;
  timerId=setInterval(()=>{remaining--;const el=$('#timer');if(el)el.textContent=Math.max(remaining,0);
    if(remaining<=0){stopTimer();const q=byId.get(session.qs[session.index]);
      if(session.mode==='practice'){if(session.answers[q.id]===undefined)session.answers[q.id]=-1;save(SESS,session);renderQuiz();}
      else if(session.index<session.qs.length-1){session.index++;save(SESS,session);startTimer();renderQuiz();}
      else finishQuiz();
    }},1000);
}
function stopTimer(){if(timerId)clearInterval(timerId);timerId=null;}
function finishQuiz(){
  const unanswered=session.qs.filter(id=>session.answers[id]===undefined).length;
  if(unanswered&&!confirm(`還有 ${unanswered} 題未作答，未答會算錯。確定交卷？`))return;
  stopTimer();
  const correct=session.qs.filter(id=>session.answers[id]===byId.get(id).answerIndex);
  const wrong=session.qs.filter(id=>!correct.includes(id));
  const attempt={id:'a-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),startedAt:session.startedAt,finishedAt:new Date().toISOString(),mode:session.mode,days:[...new Set(session.qs.map(id=>byId.get(id).day))],questionIds:session.qs,answers:session.answers,correctIds:correct,wrongIds:wrong,guessedIds:session.guessed,score:Math.round(correct.length/session.qs.length*100),total:session.qs.length};
  const h=history();h.push(attempt);save(HKEY,h);
  const m=meta();m.guesses=[...new Set([...m.guesses,...session.guessed.filter(id=>!correct.includes(id))])];
  // 猜對但標記猜題仍待加強；答對且未猜則移除猜題標記
  m.guesses=m.guesses.filter(id=>!(correct.includes(id)&&!session.guessed.includes(id)));
  saveMeta(m);localStorage.removeItem(SESS);
  const qs=session.qs,answers=session.answers;session=null;
  $('#quiz-area').innerHTML='';$('#practice-setup').hidden=false;
  $('#result-area').innerHTML=`<div class="card"><h2>成績</h2><div class="score">${attempt.score} 分</div><p>答對 ${correct.length} / ${attempt.total} 題</p>
  <div class="row"><button class="primary" data-go2="review">前往複習清單</button><button id="again-btn">再練一回合</button></div>
  <h3>逐題檢討</h3>${qs.map((id,i)=>{const q=byId.get(id),mine=answers[id];return `<div class="bank-item"><h3>${i+1}. ${esc(q.question)}</h3><p>你的答案：${mine===undefined||mine===-1?'未作答':'ABCD'[mine]+'. '+esc(q.options[mine])}</p><p><strong>正確答案：${'ABCD'[q.answerIndex]}. ${esc(q.options[q.answerIndex])}</strong></p><p>${esc(q.explanation||'')}</p></div>`}).join('')}</div>`;
  $('#again-btn').onclick=()=>{$('#result-area').innerHTML='';window.scrollTo({top:0});};
  $$('[data-go2]').forEach(b=>b.onclick=()=>switchTab(b.dataset.go2));
  renderAll();autoSync();$('#result-area').scrollIntoView({behavior:'smooth'});
}

/* 學習內容 */
function setStudySeg(seg){$$('.study-seg').forEach(b=>b.classList.toggle('active',b.dataset.seg===seg));$('#study-material').hidden=seg!=='material';$('#study-bank').hidden=seg!=='bank';if(seg==='bank')renderBank();}
$$('.study-seg').forEach(b=>b.onclick=()=>setStudySeg(b.dataset.seg));
async function loadSummary(day){
  summaryDay=day;$$('.summary-btn').forEach(b=>b.classList.toggle('active',Number(b.dataset.day)===day));
  $('#summary-content').textContent='載入中…';
  try{const r=await fetch(`summaries/day${day}.md`);$('#summary-content').innerHTML=mdToHtml(await r.text());}
  catch{$('#summary-content').textContent='重點整理載入失敗。';}
  $('#summary-content').classList.toggle('large',meta().fontLarge);
}
$$('.summary-btn').forEach(b=>b.onclick=()=>loadSummary(Number(b.dataset.day)));
$('#font-toggle').onclick=()=>{const m=meta();m.fontLarge=!m.fontLarge;saveMeta(m);$('#font-toggle').textContent='字級：'+(m.fontLarge?'大字':'標準');$('#summary-content').classList.toggle('large',m.fontLarge);};
function mdToHtml(md){
  let html='',inList=false;const inline=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`(.+?)`/g,'<code>$1</code>');
  for(const line of md.split(/\r?\n/)){
    if(/^\s*[-*]\s+/.test(line)){if(!inList){html+='<ul>';inList=true}html+=`<li>${inline(line.replace(/^\s*[-*]\s+/,''))}</li>`;continue}
    if(inList){html+='</ul>';inList=false}
    if(/^#\s+/.test(line))html+=`<h1>${inline(line.slice(2))}</h1>`;
    else if(/^##\s+/.test(line))html+=`<h2>${inline(line.slice(3))}</h2>`;
    else if(/^###\s+/.test(line))html+=`<h3>${inline(line.slice(4))}</h3>`;
    else if(line.trim())html+=`<p>${inline(line)}</p>`;
  }if(inList)html+='</ul>';return html;
}
function questionCard(q,st){
  const m=meta();
  return `<div class="bank-item"><span class="tag">第${q.day}天</span><span class="tag">${esc(q.unit||'')}</span>${st&&st.pending?'<span class="tag">待加強</span>':''}${st&&st.guess?'<span class="tag">猜題</span>':''}
  <details><summary>${esc(q.question)}</summary>
  ${q.options.map((o,oi)=>`<div class="bank-option${oi===q.answerIndex?' correct':''}">${'ABCD'[oi]}. ${esc(o)}${oi===q.answerIndex?' ✓ 正確答案':''}</div>`).join('')}
  <p><strong>解析：</strong>${esc(q.explanation||'')}</p><p class="muted">出處：${esc(q.source||'')}</p>
  ${m.notes[q.id]?`<p class="warn">我的筆記：${esc(m.notes[q.id])}</p>`:''}
  </details><div class="toolbar"><button class="fav-toggle ${m.favorites.includes(q.id)?'on':''}" data-id="${q.id}">${m.favorites.includes(q.id)?'★ 已收藏':'☆ 收藏'}</button><button class="note-edit" data-id="${q.id}">✎ ${m.notes[q.id]?'編輯筆記':'新增個人筆記'}</button></div></div>`;
}
function bindCardButtons(root){
  root.querySelectorAll('.fav-toggle').forEach(b=>b.onclick=()=>{toggleMeta('favorites',b.dataset.id);renderBank();renderReview();});
  root.querySelectorAll('.note-edit').forEach(b=>b.onclick=()=>{const m=meta();const t=prompt('個人筆記',m.notes[b.dataset.id]||'');if(t!==null){if(t.trim())m.notes[b.dataset.id]=t.trim();else delete m.notes[b.dataset.id];saveMeta(m);renderBank();renderReview();}});
}
function renderBank(){
  if(!questions.length)return;const st=qStatus(),kw=$('#bank-search').value.trim().toLowerCase(),day=$('#bank-day').value,f=$('#bank-status-filter').value;
  const list=questions.filter(q=>{
    const s=st.get(q.id);
    if(day&&q.day!==Number(day))return false;
    if(f==='unanswered'&&s.answered)return false;if(f==='wrong'&&!s.wrong)return false;if(f==='guess'&&!s.guess)return false;
    if(f==='mastered'&&!s.mastered)return false;if(f==='favorite'&&!s.favorite)return false;
    return !kw||[q.question,q.unit,q.explanation,...q.options].join(' ').toLowerCase().includes(kw);
  });
  $('#bank-status').textContent=`找到 ${list.length} 題 · 已顯示 ${Math.min(bankShown,list.length)} 題`;
  $('#bank-list').innerHTML=list.slice(0,bankShown).map(q=>questionCard(q,st.get(q.id))).join('')||'<p class="muted">沒有符合條件的題目。</p>';
  $('#bank-more').hidden=list.length<=bankShown;bindCardButtons($('#bank-list'));
}
['bank-search','bank-day','bank-status-filter'].forEach(id=>$('#'+id).addEventListener('input',()=>{bankShown=50;renderBank();}));
$('#bank-more').onclick=()=>{bankShown+=50;renderBank();};

/* 複習清單 */
$$('.review-seg').forEach(b=>b.onclick=()=>{reviewSeg=b.dataset.seg;$$('.review-seg').forEach(x=>x.classList.toggle('active',x===b));renderReview();});
function reviewQuestions(){const st=qStatus();return questions.filter(q=>{const s=st.get(q.id);return reviewSeg==='pending'?s.pending:reviewSeg==='mastered'?s.mastered:s.favorite;});}
function renderReview(){
  if(!questions.length)return;const st=qStatus(),list=reviewQuestions();
  $('#review-status').textContent=list.length?`共 ${list.length} 題，開始後每輪 10 題。`:'目前沒有可複習的題目。';
  $('#review-start').disabled=!list.length;
  $('#review-list').innerHTML=list.length?list.map(q=>questionCard(q,st.get(q.id))).join(''):'<p class="muted">目前沒有題目。答錯或標記猜題後，會自動加入待加強。</p>';
  bindCardButtons($('#review-list'));const pend=pendingQuestions().length;$('#badge-pending').textContent=pend;$('#stat-pending').textContent=pend;
}
$('#review-start').onclick=()=>{
  const list=reviewQuestions();if(!list.length)return alert('這個清單目前沒有題目。');
  switchTab('practice');startSession(shuffle(list).slice(0,Math.min(10,list.length)),'review',0);
};

/* 同步與備份 */
function payload(){return{version:2,updatedAt:new Date().toISOString(),attempts:history(),meta:meta()};}
function mergePayload(data){
  const map=new Map(history().map(a=>[a.id,a]));(data.attempts||[]).forEach(a=>map.set(a.id,a));
  save(HKEY,[...map.values()].sort((a,b)=>String(a.finishedAt).localeCompare(String(b.finishedAt))));
  if(data.meta){const m=meta();m.favorites=[...new Set([...(data.meta.favorites||[]),...m.favorites])];m.guesses=[...new Set([...(data.meta.guesses||[]),...m.guesses])];m.notes={...(data.meta.notes||{}),...m.notes};saveMeta(m);}
  renderAll();
}
async function gh(path,opts,token){const r=await fetch('https://api.github.com'+path,{...opts,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'Content-Type':'application/json'}});if(!r.ok)throw new Error('GitHub API '+r.status);return r.json();}
async function pullMerge(token,gistId){
  const g=await gh('/gists/'+gistId,{},token),f=g.files['cyber-quiz-history.json'];
  if(!f)throw new Error('Gist 裡沒有紀錄檔');
  mergePayload(JSON.parse(f.truncated?await(await fetch(f.raw_url)).text():f.content));
}
async function pushSync(show=true){
  const token=$('#sync-token').value.trim();let gistId=$('#sync-gist').value.trim();
  if(!token)throw new Error('請先貼上 GitHub token。');
  if(gistId)await pullMerge(token,gistId);
  const content=JSON.stringify(payload(),null,2);
  if(gistId)await gh('/gists/'+gistId,{method:'PATCH',body:JSON.stringify({files:{'cyber-quiz-history.json':{content}}})},token);
  else{const g=await gh('/gists',{method:'POST',body:JSON.stringify({description:'資通安全概論測驗紀錄同步',public:false,files:{'cyber-quiz-history.json':{content}}})},token);gistId=g.id;}
  save(SKEY,{token,gistId});$('#sync-gist').value=gistId;
  if(show)$('#sync-status').textContent=`同步完成。Gist ID：${gistId}，共 ${history().length} 次紀錄。`;
}
$('#sync-push').onclick=async()=>{try{$('#sync-status').textContent='同步中…';await pushSync();}catch(e){$('#sync-status').textContent='同步失敗：'+e.message;}};
$('#sync-pull').onclick=async()=>{try{const token=$('#sync-token').value.trim(),gistId=$('#sync-gist').value.trim();if(!token||!gistId)throw new Error('請輸入 token 和 Gist ID。');await pullMerge(token,gistId);save(SKEY,{token,gistId});$('#sync-status').textContent=`下載合併完成，共 ${history().length} 次紀錄。`;}catch(e){$('#sync-status').textContent='下載失敗：'+e.message;}};
$('#sync-clear').onclick=()=>{localStorage.removeItem(SKEY);$('#sync-token').value='';$('#sync-gist').value='';$('#sync-status').textContent='已清除同步設定，紀錄還在。';};
async function autoSync(){const s=load(SKEY,{});if(s.token&&s.gistId){$('#sync-token').value=s.token;$('#sync-gist').value=s.gistId;try{await pushSync(false);}catch(e){console.warn(e)}}}
$('#export-btn').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload(),null,2)],{type:'application/json'}));a.download='cyber-quiz-history.json';a.click();};
$('#import-file').onchange=async e=>{try{mergePayload(JSON.parse(await e.target.files[0].text()));alert('匯入完成。');}catch{alert('匯入失敗，檔案格式不正確。');}};
$('#clear-records').onclick=()=>{if(confirm('確定清除所有測驗紀錄、收藏、猜題與筆記？')){localStorage.removeItem(HKEY);localStorage.removeItem(MKEY);localStorage.removeItem(SESS);renderAll();}};
init();
