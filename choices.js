'use strict';
/* Màn hình Lựa chọn. Dữ liệu riêng: D.pending (lượt đang làm), D.decisions (lượt đã kết thúc).
   Không đụng tới thói quen hay D.log. */
/* Điểm của lựa chọn cộng thẳng vào thói quen: fx = {id thói quen: điểm} */
const cxHabits=()=>D.habits.filter(h=>!h.arch);
const cxName=(k,names)=>{const h=D.habits.find(x=>x.id===k);return h?h.name:(names&&names[k])||k};
const cxByName=fx=>Object.fromEntries(Object.entries(fx).map(([k,v])=>[cxName(k),v]));
const MODELS=['gemini-3.8-flash','gemini-3.5-flash-lite'];
let cxState='',cxMine='',cxBusy=false,cxAsk=null; /* cxAsk: câu hỏi chờ dán trả lời (khi không có khóa API) */
const cxKey=()=>{try{return localStorage.getItem('tq_gkey')||''}catch(e){return''}};

let cxList=['']; /* các lựa chọn bạn đang gõ, trước khi gửi AI */
const cxNorm=t=>String(t).trim().toLowerCase().replace(/[\s.]+/g,' ').trim();
function cxPrompt(state,mine){
  const hs=cxHabits(),p=D.pending,old=p?p.opts.filter(o=>!o.mine).map(o=>o.t):[];
  return 'Bạn là người đồng hành giúp tôi ra quyết định. Trả lời bằng tiếng Việt.'+(state?'\nTrạng thái của tôi: '+state:'')+
  '\nCác lựa chọn do TÔI đưa ra: '+JSON.stringify(mine)+
  '\nViệc của bạn: (1) chấm điểm từng lựa chọn của tôi, giữ nguyên câu chữ và thứ tự, mine=true; (2) gợi ý thêm ÍT NHẤT '+mine.length+' lựa chọn KHÁC (bằng hoặc nhiều hơn số lựa chọn của tôi), không trùng nhau, cụ thể, làm được trong hôm nay, mine=false.'+
  (old.length?' Các gợi ý trước đó, giữ lại nếu còn phù hợp: '+JSON.stringify(old)+'.':'')+
  (hs.length?'\nThói quen của tôi: '+JSON.stringify(hs.map(h=>({ten:h.name,moTa:h.desc||''})))+'. moTa là căn cứ chính để chấm: đọc kỹ moTa, làm đúng điều nó mô tả thì cộng, làm ngược lại thì trừ; moTa trống mới suy ra từ tên. moTa có thể gồm định nghĩa và các khái niệm liên quan: xét cả các khái niệm đó. Trong fx, chỉ dùng đúng tên thói quen ở trên (0-3 thói quen thật sự liên quan, không liên quan thì để {}). Điểm là số nguyên từ -3 đến 3; lựa chọn né tránh thì bị trừ.':'\nTôi chưa có thói quen nào, để fx là {}.')+
  ' Nếu nội dung cho thấy tôi có thể gặp nguy hiểm hoặc muốn tự làm hại mình, đừng chấm điểm: để options rỗng và khuyên tôi tìm người giúp ngay (cấp cứu 115).'+
  '\nChỉ trả về JSON: {"advice":"1-2 câu","options":[{"t":"việc cần làm","why":"nhận xét ngắn","mine":true,"fx":{"tên thói quen":1}}]}'}

function cxApply(text,state,mine){
  let o;try{o=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))}catch(e){toast('Câu trả lời không đúng định dạng');return false}
  if(!o||!Array.isArray(o.options)){toast('Câu trả lời thiếu lựa chọn');return false}
  const old=D.pending?D.pending.opts:[],all=o.options.filter(x=>x&&x.t);
  const make=(x,t,isMine)=>{const fx={};for(const h of cxHabits()){const v=Math.max(-3,Math.min(3,Math.round(+(x.fx||{})[h.name])||0));if(v)fx[h.id]=v}
    return{t,why:String(x.why||''),mine:isMine,fx,on:old.some(y=>y.on&&y.t===t)}};
  let opts=[];
  if(all.length){ /* rỗng = AI cảnh báo an toàn, chỉ hiện lời khuyên */
    const marked=all.filter(x=>x.mine),used=new Set();
    const own=mine.map((t,i)=>{const x=all.find(y=>cxNorm(y.t)===cxNorm(t))||marked[i]||{};used.add(x);return make(x,t,true)});
    opts=own.concat(all.filter(x=>!used.has(x)&&!x.mine&&!mine.some(t=>cxNorm(t)===cxNorm(x.t))).slice(0,12).map(x=>make(x,String(x.t),false)))}
  D.pending={state,advice:String(o.advice||''),locked:false,opts};
  cxAsk=null;cxMine='';cxList=[''];cxState='';save();return true}

async function cxRun(state,mine){
  const prompt=cxPrompt(state,mine);
  if(!cxKey()){cxAsk={prompt,state,mine};render();return}
  cxBusy=true;render();
  try{
    const ask=async q=>(await cxCall(q)).candidates[0].content.parts.map(p=>p.text||'').join('');
    let text=await ask(prompt);
    const extra=t=>{try{const a=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1)).options;return a.length?a.filter(x=>x&&x.t&&!x.mine&&!mine.some(m=>cxNorm(m)===cxNorm(x.t))).length:Infinity}catch(e){return -1}};
    if(extra(text)<mine.length){ /* thiếu gợi ý: hỏi lại một lần */
      try{const again=await ask(prompt+'\nBắt buộc: phải có ít nhất '+mine.length+' lựa chọn mine=false.');if(extra(again)>extra(text))text=again}catch(e){}}
    cxApply(text,state,mine)
  }catch(e){toast(cxErr(e))}
  cxBusy=false;if(cur==='choices')render()}

const cxChips=(f,names)=>Object.entries(f).map(([k,v])=>'<i class="cx-chip'+(v<0?' neg':'')+'">'+esc(cxName(k,names))+' '+(v>0?'+':'−')+Math.abs(v)+'</i>').join('');
function cxOpt(o,i,locked){
  return '<label class="cx-opt">'+(locked?'':'<input type="checkbox" data-cx-on="'+i+'"'+(o.on?' checked':'')+'>')+'<span><b>'+esc(o.t)+'</b>'+(o.why?'<small>'+esc(o.why)+'</small>':'')+'<span class="cx-chips">'+cxChips(o.fx)+'</span></span>'+'</label>'}
function cxForm(){
  return '<div class="cx-card cx-form"><span class="cx-q">Bạn đang cân nhắc gì?</span>'+
    cxList.map((t,i)=>'<div class="cx-line"><textarea rows="1" data-cx-item="'+i+'" enterkeyhint="next" aria-label="Lựa chọn '+(i+1)+'" placeholder="Lựa chọn '+(i+1)+'">'+esc(t)+'</textarea>'+(cxList.length>1?'<button type="button" class="cx-del" data-cx="del" data-i="'+i+'" aria-label="Xóa lựa chọn '+(i+1)+'">×</button>':'')+'</div>').join('')+
    '<button type="button" class="cx-more" data-cx="more">+ Thêm lựa chọn</button>'+
    '<label class="cx-lab" for="cx-state">Bạn đang thế nào? (không bắt buộc)</label><textarea id="cx-state" rows="2">'+esc(cxState)+'</textarea>'+
    '<button class="btn btn-primary" data-cx="suggest">Chấm điểm và gợi ý thêm</button></div>'}
function rChoices(){
  const p=D.pending;
  let h='<div class="cx-wrap"><header class="cx-hero"><h1>Lựa chọn</h1><p>Mỗi lựa chọn là một bước tu luyện.</p></header>';
  if(cxBusy)return h+'<div class="empty">AI đang chấm điểm…</div></div>';
  if(cxAsk)h+='<div class="cx-card"><button class="btn" data-cx="copy">1. Sao chép câu hỏi gửi AI</button><textarea id="cx-paste" rows="4" aria-label="Câu trả lời của AI" placeholder="2. Dán câu trả lời của AI vào đây"></textarea><button class="btn btn-primary" data-cx="paste">Dùng câu trả lời</button><button class="btn btn-ghost" data-cx="back">Quay lại</button></div>';
  else if(!p)h+=cxForm();
  else{
    h+=(p.state?'<p class="h-sub">'+esc(p.state)+'</p>':'')+(p.advice?'<p class="cx-advice">'+esc(p.advice)+'</p>':'');
    if(p.opts.length&&!cxHabits().length)h+='<p class="h-sub">Chưa có điểm vì bạn chưa có thói quen nào. Hãy thêm ở mục Quản lý.</p>';
    const list=(mine,title)=>{const r=p.opts.map((o,i)=>!!o.mine===mine&&(!p.locked||o.on)?cxOpt(o,i,p.locked):'').join('');return r?'<h2 class="cx-h">'+title+'</h2>'+r:''};
    h+=list(true,'Lựa chọn của bạn')+list(false,'AI gợi ý thêm');
    if(!p.locked){if(p.opts.length)h+='<div class="cx-line"><textarea id="cx-mine" rows="1" aria-label="Thêm lựa chọn" placeholder="Thêm lựa chọn khác…">'+esc(cxMine)+'</textarea><button class="btn" data-cx="mine">Thêm</button></div><button class="btn btn-primary cx-main" data-cx="lock">Bắt đầu làm</button>'}
    else h+='<p class="h-sub">Điểm sẽ được tính khi bạn kết thúc.</p><button class="btn btn-primary cx-main" data-cx="finish">Kết thúc</button>';
    h+='<button class="btn btn-ghost cx-main" data-cx="drop">Bỏ lượt này</button>'}
  if(!cxKey()&&!cxAsk)h+='<button type="button" class="cx-more" data-tab="settings">Chưa có khóa AI. Thêm trong Cài đặt</button>';
  return h+'</div>'}

let cxMsg=''; /* kết quả kiểm tra khóa */
const cxUrl=m=>'https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent';
async function cxCall(prompt){
  let res;
  for(const m of MODELS){
    res=await fetch(cxUrl(m),{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':cxKey()},
      body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}),
      signal:AbortSignal.timeout(60000)});
    if(![404,429,503].includes(res.status))break}
  if(!res.ok){let d='';try{d=(await res.json()).error.message}catch(_){}
    const why={400:'Khóa không đúng hoặc yêu cầu bị từ chối',401:'Khóa không được chấp nhận. Hãy tạo khóa mới',403:'Khóa bị chặn hoặc chưa được phép dùng Gemini. Hãy tạo khóa mới',404:'Không tìm thấy mô hình AI',429:'Đã hết lượt miễn phí, hãy thử lại sau',503:'Máy chủ Google đang bận'}[res.status]||'Lỗi máy chủ';
    throw new Error(why+' (mã '+res.status+(d?': '+d.slice(0,160):'')+')')}
  return res.json()}
const cxErr=e=>e.name==='TimeoutError'?'AI trả lời quá lâu, hãy thử lại':e.name==='TypeError'&&/fetch|load|network/i.test(e.message)?'Không có kết nối tới Google. Kiểm tra mạng':e.message;
function cxKeyBox(){
  return '<div class="cx-card cx-keybox"><span class="cx-q">Kết nối AI (Gemini)</span><span class="cx-lab">'+(cxKey()?'Đã lưu khóa trên máy này':'Chưa có khóa')+'</span>'+
    '<input type="password" data-cx-key aria-label="Khóa Gemini API" placeholder="Dán khóa API vào đây" autocomplete="off" autocapitalize="off" spellcheck="false" value="'+esc(cxKey())+'">'+
    '<button type="button" class="btn btn-ghost" data-cx="eye">Hiện / ẩn khóa</button><button type="button" class="btn btn-primary" data-cx="test">Lưu và kiểm tra</button>'+
    (cxKey()?'<button type="button" class="btn btn-ghost" data-cx="forget">Xóa khóa</button>':'')+
    (cxMsg?'<p class="cx-advice" role="status">'+esc(cxMsg)+'</p>':'')+
    '<details><summary>Cách lấy khóa</summary><ol><li>Mở <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> và đăng nhập Google.</li><li>Bấm “Create API key” để tạo khóa mới (khóa kiểu cũ có thể đã bị Google từ chối).</li><li>Sao chép, dán vào ô trên rồi bấm “Lưu và kiểm tra”.</li></ol><p>Khóa chỉ lưu trên máy này. Không gửi khóa cho người khác.</p></details></div>'}
const cxSetKey=v=>{try{localStorage.setItem('tq_gkey',v.replace(/[\s"'\u200B]/g,''))}catch(_){toast('Máy không cho lưu khóa')}};
async function cxTest(){
  if(!cxKey()){cxMsg='Hãy dán khóa vào ô trước';render();return}
  cxMsg='Đang kiểm tra…';render();
  try{await cxCall('Chỉ trả về JSON: {"ok":true}');cxMsg='Kết nối thành công. AI đã sẵn sàng.'}catch(e){cxMsg=cxErr(e)}
  if(cur==='settings')render()}

/* Một lượt lựa chọn trong Lịch sử (dữ liệu cũ thiếu why/others vẫn hiện được) */
function cxHist(d){
  const tm=new Date(d.t),two=n=>String(n).padStart(2,'0'),who=i=>i.mine===undefined?'':'<span class="cx-who">'+(i.mine?'Của bạn':'AI gợi ý')+'</span>';
  return '<div class="cx-hist"><div class="cx-hist-top"><span class="adj-tag">Lựa chọn</span><span class="grow">'+two(tm.getHours())+':'+two(tm.getMinutes())+'</span><button data-ddel="'+d.t+'" aria-label="Xóa lựa chọn">'+ic('ui-trash','s')+'</button></div>'+
    (d.state?'<p class="cx-hist-state">Trạng thái: '+esc(d.state)+'</p>':'')+
    d.items.map(i=>'<div class="cx-hist-item">'+who(i)+'<b>'+esc(i.t)+'</b>'+(i.why?'<small>'+esc(i.why)+'</small>':'')+'<div class="cx-chips">'+cxChips(i.fx,d.names)+'</div></div>').join('')+
    (d.advice||(d.others||[]).length?'<details><summary>Xem thêm</summary>'+(d.advice?'<p>'+esc(d.advice)+'</p>':'')+((d.others||[]).length?'<p>Không chọn:</p><ul>'+d.others.map(o=>'<li>'+esc(o.t)+'</li>').join('')+'</ul>':'')+'</details>':'')+'</div>'}

document.addEventListener('input',e=>{const t=e.target;
  if(t.dataset.cxKey!==undefined){cxSetKey(t.value);cxMsg=''}
  if(t.id==='cx-state')cxState=t.value;if(t.id==='cx-mine')cxMine=t.value;if(t.dataset.cxItem!==undefined)cxList[+t.dataset.cxItem]=t.value;
  if(t.tagName==='TEXTAREA'&&t.closest('.cx-wrap')){t.style.height='auto';t.style.height=t.scrollHeight+3+'px'}});
const cxFocus=i=>{const el=$('[data-cx-item="'+i+'"]');if(el)el.focus()};
document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter'||e.isComposing||t.dataset.cxItem===undefined)return;
  e.preventDefault();const i=+t.dataset.cxItem+1;if(t.value.trim()&&cxList.length<8){cxList.splice(i,0,'');render();cxFocus(i)}});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.cxOn!==undefined){D.pending.opts[+t.dataset.cxOn].on=t.checked;save()}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-cx]');if(!b)return;const a=b.dataset.cx,p=D.pending;
  if(a==='eye'){const i=$('[data-cx-key]');i.type=i.type==='password'?'text':'password';return}
  if(a==='test'){cxSetKey($('[data-cx-key]').value);cxTest();return}
  if(a==='forget'){cxSetKey('');cxMsg='Đã xóa khóa';render();return}
  if(a==='more'){if(cxList.length>=8){toast('Tối đa 8 lựa chọn');return}cxList.push('');render();cxFocus(cxList.length-1);return}
  if(a==='del'){cxList.splice(+b.dataset.i,1);render();return}
  if(a==='suggest'){const m=cxList.map(t=>t.trim()).filter(Boolean);m.length?cxRun(cxState.trim(),m):toast('Hãy ghi ít nhất một lựa chọn');return}
  if(a==='mine'){const t=cxMine.trim();t?cxRun(p.state,p.opts.filter(o=>o.mine).map(o=>o.t).concat(t)):toast('Hãy nhập lựa chọn của bạn');return}
  if(a==='copy'){navigator.clipboard.writeText(cxAsk.prompt).then(()=>toast('Đã sao chép'),()=>toast('Không sao chép được'));return}
  if(a==='paste'){if(!cxApply($('#cx-paste').value,cxAsk.state,cxAsk.mine))return}
  else if(a==='back')cxAsk=null;
  else if(a==='lock'){if(!p.opts.some(o=>o.on)){toast('Hãy chọn ít nhất một việc');return}p.locked=true;
    /* thử đóng app; nếu máy chặn thì nhắc vuốt thoát */
    setTimeout(()=>{window.close();setTimeout(()=>{if(!document.hidden)toast('Đã lưu. Vuốt lên để thoát app')},400)},300)}
  else if(a==='drop'){D.pending=null;cxState=''}
  else if(a==='finish'){const d={t:Date.now(),state:p.state,advice:p.advice,items:p.opts.filter(o=>o.on).map(o=>({t:o.t,fx:o.fx,why:o.why,mine:o.mine})),others:p.opts.filter(o=>!o.on).map(o=>({t:o.t,mine:o.mine})),names:{}};
    const before=lvSnap([...new Set(d.items.flatMap(i=>Object.keys(i.fx)))]);
    for(const i of d.items)for(const k in i.fx){const x=D.habits.find(y=>y.id===k);if(!x)continue;d.names[k]=x.name;
      D.log.push({id:uid(),h:k,t:d.t,v:0,c:0,p:0,q:i.fx[k],adj:true,note:i.t,did:d.t})}
    (D.decisions=D.decisions||[]).push(d);D.pending=null;cxState='';
    levelFx(before,()=>showUndo(()=>{D.decisions=D.decisions.filter(x=>x!==d);D.log=D.log.filter(l=>l.did!==d.t);D.pending=p;save();render()}))}
  save();render()});
