'use strict';
/* Dữ liệu + logic. Cấp và điểm đều TÍNH LẠI từ nhật ký (D.log), không lưu cứng. */
const KEY='tq_data', SCHEMA=1;
const NAMES=['Khổ Hải','Vọng Tâm','Mệnh Tuyền','Linh Triều','Thần Kiều','Bỉ Ngạn','Tinh Huy','Chiếu Thế','Vạn Tượng','Pháp Tướng','Quy Chân','Kim Tính'];
const DEF=()=>({schema:SCHEMA,habits:[],log:[],cfg:{names:NAMES.slice(),dayStart:0,reduce:false}});
let D;
function load(){try{D=JSON.parse(localStorage.getItem(KEY))||DEF()}catch(e){D=DEF()}migrate()}
function migrate(){ /* Sau này nâng schema: thêm bước nâng cấp tại đây, đừng xóa dữ liệu cũ */
  D.cfg=Object.assign(DEF().cfg,D.cfg||{});if(!Array.isArray(D.cfg.names)||D.cfg.names.length!==12)D.cfg.names=NAMES.slice();D.habits=D.habits||[];D.log=D.log||[];D.schema=SCHEMA}
function save(){try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){toast('Không lưu được dữ liệu')}}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
/* Khóa ngày theo "giờ bắt đầu ngày mới" */
function dayKey(t=Date.now()){const d=new Date(t-D.cfg.dayStart*36e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function perDay(h){const m={};for(const l of D.log)if(l.h===h.id){const k=dayKey(l.t),e=m[k]||(m[k]={n:0,v:0,p:0,q:0});e.q+=(l.q||0); /* q = điểm từ Lựa chọn */
    e.n+=(l.c!==undefined?l.c:1);e.v+=l.v;e.p+=(l.p||0)}
  for(const k in m){m[k].n=Math.max(0,m[k].n);m[k].v=Math.max(0,m[k].v)} /* điều chỉnh âm không làm số lần < 0 */
  return m}
/* Điểm trong 1 ngày: mode log=mỗi lần 1đ, day=đạt mục tiêu 1đ, amount=theo tổng lượng; có trần theo limit */
function dayPts(h,e){if(!e)return 0;let p=h.mode==='amount'?e.v:h.mode==='day'?(e.v>=goalOf(h)?1:0):e.n;if(h.limit>0)p=Math.min(p,h.limit);return Math.max(0,Math.floor(p)+(e.p||0))} /* e.p = điểm điều chỉnh tay */
const goalOf=h=>h.goal>0?h.goal:1; /* mục tiêu 0 = không đặt: làm 1 lần là xong */
/* lvs: 12 số = điểm cần cho 11 lần thăng cấp + số điểm cho mỗi ★. Hỗ trợ dữ liệu cũ (4 số, th/inc) */
const lvsOf=h=>{const L=h.lvs;if(L&&L.length===12)return L;
  if(L&&L.length===4){const d=Math.max(0,L[2]-L[1]);return Array.from({length:12},(_,i)=>i<3?L[i]:i===11?L[3]:L[2]+(i-2)*d)}
  const b=h.th||10,d=h.inc||0;return Array.from({length:12},(_,i)=>b+i*d)};
const need=(h,k)=>Math.max(1,lvsOf(h)[Math.min(k,11)]); /* điểm cần cho bước thứ k */
function stat(h){const m=perDay(h),k=dayKey();let pts=0;
  for(const d of Object.keys(m).sort())pts=Math.max(0,pts+dayPts(h,m[d])+m[d].q);
  let steps=0,rem=pts;while(steps<999&&rem>=need(h,steps)){rem-=need(h,steps);steps++}
  const t=m[k]||{n:0,v:0};
  return{pts,th:need(h,steps),lv:Math.min(12,steps+1),stars:Math.max(0,steps-11),into:rem,today:t,full:h.limit>0&&dayPts(h,{n:t.n,v:t.v})>=h.limit}}
function removeLog(id){const i=D.log.findIndex(l=>l.id===id);if(i<0)return null;const l=D.log.splice(i,1)[0];save();return l}
/* Sao lưu */
function exportJSON(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(D)],{type:'application/json'}));
  a.download='thoiquen-'+dayKey()+'.json';a.click();localStorage.setItem('tq_lastbackup',Date.now())}
function importJSON(text){let o;try{o=JSON.parse(text)}catch(e){return 'File không phải JSON hợp lệ'}
  if(!o||typeof o.schema!=='number'||!Array.isArray(o.habits)||!Array.isArray(o.log))return 'File không đúng định dạng sao lưu Thói Quen';
  D=o;migrate();save();return ''}

function moveHabit(id,d){const a=D.habits,i=a.findIndex(h=>h.id===id);if(i<0)return;
  const act=a.map((h,k)=>k).filter(k=>!a[k].arch),pos=act.indexOf(i),tp=d==='top'?0:pos+(+d);
  if(tp<0||tp>=act.length||tp===pos)return;a.splice(act[tp],0,a.splice(i,1)[0]);save()} /* đổi chỗ theo danh sách đang hiển thị */

/* Điều chỉnh tay: một dòng riêng trong nhật ký (adj) mang độ lệch số lần c, lượng v, điểm p và lý do */
function addAdj(h,o){const l={id:uid(),h:h.id,t:o.t,v:o.v,c:o.c,p:o.p,adj:true,note:o.note||''};D.log.push(l);save();return l}
