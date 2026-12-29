'use strict';
/* Màn hình Lựa chọn. Dữ liệu riêng: D.pending (lượt đang làm), D.decisions (lượt đã kết thúc).
   Không đụng tới thói quen hay D.log. */
const ATTRS=['Quyết tâm','Kỷ luật','Bình tĩnh','Tự tin','Tỉnh thức','Can đảm'];
const MODELS=['gemini-3.8-flash','gemini-3.5-flash-lite'];
let cxState='',cxMine='',cxBusy=false,cxAsk=null; /* cxAsk: câu hỏi chờ dán trả lời (khi không có khóa API) */
const cxKey=()=>{try{return localStorage.getItem('tq_gkey')||''}catch(e){return''}};

function cxPrompt(state,mine){
  const p=D.pending;
  return 'Bạn là người đồng hành giúp tôi ra quyết định. Trả lời bằng tiếng Việt.\nTrạng thái của tôi: '+state+
  (mine?'\nCác lựa chọn đang có: '+JSON.stringify(p.opts.map(o=>({t:o.t,fx:o.fx})))+'\nLựa chọn của riêng tôi: '+mine+'\nHãy thêm nó vào danh sách với mine=true, chấm điểm công bằng và cân chỉnh các lựa chọn khác cho phù hợp. Giữ nguyên câu chữ các lựa chọn cũ nếu không cần đổi.':'\nĐưa ra 3-4 lựa chọn cụ thể, làm được trong hôm nay.')+
  '\nMỗi lựa chọn ảnh hưởng tới 1-3 chỉ số trong: '+ATTRS.join(', ')+'. Điểm là số nguyên từ -3 đến 3; lựa chọn né tránh thì bị trừ. Nếu trạng thái cho thấy tôi có thể gặp nguy hiểm hoặc muốn tự làm hại mình, đừng chấm điểm: để options rỗng và khuyên tôi tìm người giúp ngay (cấp cứu 115).'+
  '\nChỉ trả về JSON: {"advice":"1-2 câu","options":[{"t":"việc cần làm","why":"lý do ngắn","mine":false,"fx":{"Quyết tâm":1}}]}'}

function cxApply(text,state){
  let o;try{o=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))}catch(e){toast('Câu trả lời không đúng định dạng');return false}
  if(!o||!Array.isArray(o.options)){toast('Câu trả lời thiếu lựa chọn');return false}
  const old=D.pending?D.pending.opts:[];
  D.pending={state,advice:String(o.advice||''),locked:false,opts:o.options.filter(x=>x&&x.t).slice(0,8).map(x=>{
    const fx={};for(const a of ATTRS){const v=Math.max(-3,Math.min(3,Math.round(+(x.fx||{})[a])||0));if(v)fx[a]=v}
    return{t:String(x.t),why:String(x.why||''),mine:!!x.mine,fx,on:!!x.mine||old.some(y=>y.on&&y.t===x.t)}})};
  cxAsk=null;cxMine='';save();return true}

async function cxRun(state,mine){
  const prompt=cxPrompt(state,mine);
  if(!cxKey()){cxAsk={prompt,state};render();return}
  cxBusy=true;render();
  try{
    let res;
    for(const m of MODELS){
      res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',{method:'POST',
        headers:{'Content-Type':'application/json','x-goog-api-key':cxKey()},
        body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}),
        signal:AbortSignal.timeout(30000)});
      if(![404,429,503].includes(res.status))break}
    if(!res.ok)throw new Error(res.status);
    const j=await res.json();cxApply(j.candidates[0].content.parts.map(p=>p.text||'').join(''),state)
  }catch(e){toast('Không gọi được AI ('+e.message+'). Kiểm tra mạng và khóa API')}
  cxBusy=false;if(cur==='choices')render()}

const CX_QUICK=['Mệt, muốn nghỉ','Đang trì hoãn','Lo lắng, căng thẳng','Phân vân chưa quyết'];
const cxChips=f=>Object.entries(f).map(([k,v])=>'<i class="cx-chip'+(v<0?' neg':'')+'">'+k+' '+(v>0?'+':'−')+Math.abs(v)+'</i>').join('');
function rChoices(){
  const p=D.pending,done=D.decisions||[],sum={};
  for(const d of done)for(const i of d.items)for(const k in i.fx)sum[k]=(sum[k]||0)+i.fx[k];
  for(const k in sum)if(!sum[k])delete sum[k];
  let h='<div class="cx-wrap"><h1 class="h-date">Lựa chọn</h1>'+(Object.keys(sum).length?'<div class="cx-chips">'+cxChips(sum)+'</div>':'');
  if(cxBusy)return h+'<div class="empty">AI đang suy nghĩ…</div></div>';
  if(cxAsk)h+='<div class="cx-card"><button class="btn" data-cx="copy">1. Sao chép câu hỏi gửi AI</button><textarea id="cx-paste" rows="4" aria-label="Câu trả lời của AI" placeholder="2. Dán câu trả lời của AI vào đây"></textarea><button class="btn btn-primary" data-cx="paste">Dùng câu trả lời</button><button class="btn btn-ghost" data-cx="back">Hủy</button></div>';
  else if(!p)h+='<div class="cx-card"><label class="cx-q" for="cx-state">Bạn đang thế nào?</label><textarea id="cx-state" rows="4" placeholder="Kể ngắn gọn điều bạn đang nghĩ…">'+esc(cxState)+'</textarea><div class="cx-quick">'+CX_QUICK.map(q=>'<button type="button" data-cx="quick">'+q+'</button>').join('')+'</div><button class="btn btn-primary" data-cx="suggest">Gợi ý cho tôi</button></div>';
  else{
    h+='<p class="h-sub">'+esc(p.state)+'</p>'+(p.advice?'<p class="cx-advice">'+esc(p.advice)+'</p>':'');
    p.opts.forEach((o,i)=>{if(p.locked&&!o.on)return;
      h+='<label class="cx-opt">'+(p.locked?'':'<input type="checkbox" data-cx-on="'+i+'"'+(o.on?' checked':'')+'>')+'<span><b>'+esc(o.t)+'</b>'+(o.why?'<small>'+esc(o.why)+'</small>':'')+'<span class="cx-chips">'+(o.mine?'<i class="cx-chip mine">Của bạn</i>':'')+cxChips(o.fx)+'</span></span></label>'});
    if(!p.locked){if(p.opts.length)h+='<div class="cx-add"><textarea id="cx-mine" rows="1" aria-label="Lựa chọn của riêng bạn" placeholder="Lựa chọn của riêng bạn…">'+esc(cxMine)+'</textarea><button class="btn" data-cx="mine">Thêm</button></div><button class="btn btn-primary cx-main" data-cx="lock">Bắt đầu làm</button>'}
    else h+='<p class="h-sub">Điểm sẽ được tính khi bạn kết thúc.</p><button class="btn btn-primary cx-main" data-cx="finish">Kết thúc</button>';
    h+='<button class="btn btn-ghost cx-main" data-cx="drop">Bỏ lượt này</button>'}
  if(done.length)h+='<details class="group"><summary class="row">Đã kết thúc ('+done.length+')</summary>'+done.slice(-10).reverse().map(d=>'<div class="row"><div class="grow">'+d.items.map(i=>'<div class="t">'+esc(i.t)+'</div><div class="cx-chips">'+cxChips(i.fx)+'</div>').join('')+'</div><span class="n">'+dLab(dayKey(d.t))+'</span></div>').join('')+'</details>';
  return h+'<details class="group"><summary class="row">Kết nối AI ('+(cxKey()?'đã có khóa':'chưa có khóa')+')</summary><div class="row"><input type="password" data-cx-key aria-label="Khóa Gemini API" placeholder="Dán khóa Gemini API" value="'+esc(cxKey())+'" style="width:100%"></div></details></div>'}

document.addEventListener('input',e=>{if(e.target.id==='cx-state')cxState=e.target.value;if(e.target.id==='cx-mine')cxMine=e.target.value});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.cxOn!==undefined){D.pending.opts[+t.dataset.cxOn].on=t.checked;save()}
  else if(t.dataset.cxKey!==undefined){try{localStorage.setItem('tq_gkey',t.value.trim())}catch(_){}render()}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-cx]');if(!b)return;const a=b.dataset.cx,p=D.pending;
  if(a==='quick'){cxState=b.textContent;render();return}
  if(a==='suggest'){cxState.trim()?cxRun(cxState.trim()):toast('Hãy nhập trạng thái');return}
  if(a==='mine'){cxMine.trim()?cxRun(p.state,cxMine.trim()):toast('Hãy nhập lựa chọn của bạn');return}
  if(a==='copy'){navigator.clipboard.writeText(cxAsk.prompt).then(()=>toast('Đã sao chép'),()=>toast('Không sao chép được'));return}
  if(a==='paste'){if(!cxApply($('#cx-paste').value,cxAsk.state))return}
  else if(a==='back')cxAsk=null;
  else if(a==='lock'){if(!p.opts.some(o=>o.on)){toast('Hãy chọn ít nhất một việc');return}p.locked=true}
  else if(a==='drop'){D.pending=null;cxState=''}
  else if(a==='finish'){const d={t:Date.now(),state:p.state,items:p.opts.filter(o=>o.on).map(o=>({t:o.t,fx:o.fx}))};
    (D.decisions=D.decisions||[]).push(d);D.pending=null;cxState='';
    showUndo(()=>{D.decisions=D.decisions.filter(x=>x!==d);D.pending=p;save();render()})}
  save();render()});
