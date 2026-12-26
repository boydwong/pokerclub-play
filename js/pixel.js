// 像素畫工具：小人點陣、桌子、場景家具、介面小圖示
// 大部分直接沿用 Wanda 設計稿 design/mockup.html 的畫法（老闆已核准），只改了少數地方以接上真正的遊戲資料
const Px = (() => {
const OUT='#160D08'; // 所有像素物件的外框色
const PAL={
  wall:'#4A2C17', wallDark:'#2E1B10', wallPanel:'#3C2414', trim:'#9C6534', brass:'#D9A441', brassHi:'#FFD77A',
  plankA:'#6B4124', plankB:'#5E3820', seam:'#3A2212', plankHi:'#7D4D2B',
  rug:'#7A2626', rugEdge:'#B5452E', rugInner:'#5E1C1C', rugDot:'#D9A441',
  rail:'#2A170C', railHi:'#5C3A20', skirt:'#1E1008', track:'#A86A36', trackHi:'#D08A48',
  felt:'#1E7A4C', feltHi:'#2A9460', feltLine:'#35A86E', feltDim:'#1F4A38', feltDimLine:'#2B5E47',
  chairWood:'#7A4A28', chairCush:'#B5452E', chairHi:'#D9603E',
  card:'#FFF1D6', cardBack:'#D9483A', eye:'#1E1210', blush:'#F08A7A',
  vest:'#1E1A22', shirtW:'#F5EBD8', bow:'#D9483A', shoe:'#1E1612', cup:'#FFF1D6', tea:'#C77B30', chip:'#FFC23D'
};
const SKINS=['#FFD3A8','#F0B080','#D48C5A','#9C5E38'];
const HAIRS=['#2A1A12','#6B3A1E','#A0A0A8','#E0B050','#141018','#A8402A','#4A2A6A'];
const SHIRTS=['#3D7BE0','#E04A3A','#4CAF50','#F2C14E','#9B59D0','#F08A2E','#2FB5A8','#E86AA0','#5A6A7A'];
const PANTS=['#2E3448','#4A3626','#1E2840','#5A5048'];
const HATS=['#C0392B','#2E5E9E','#3A3A3A','#D98A1E'];

/* ---- 小人點陣：12 寬 × 16 高（加 1px 外框後放在 16×16 格內，頭頂與腳可略超出）----
   h 頭髮  s 皮膚  e 眼睛  b 腮紅  c 上衣  p 褲子  k 鞋  v 背心  w 白襯衫  r 領結
   a 帽子  g 眼鏡框  u 杯子  t 茶  o 籌碼  x 撲克牌 */
const BASE_FRONT=[
'...hhhhhh...',
'..hhhhhhhh..',
'.hhhhhhhhhh.',
'.hhhhhhhhhh.',
'.hssssssssh.',
'.hssessessh.',
'.hssessessh.',
'.hsbssssbsh.',
'...ssssss...',
'..cccccccc..',
'.cccccccccc.',
'.sccccccccs.',
'..cccccccc..',
'..pppppppp..',
'..ppp..ppp..',
'..kkk..kkk..'];
const BASE_BACK=[
'...hhhhhh...',
'..hhhhhhhh..',
'.hhhhhhhhhh.',
'.hhhhhhhhhh.',
'.hhhhhhhhhh.',
'.hhhhhhhhhh.',
'.hhhhhhhhhh.',
'..hhhhhhhh..',
'....ssss....',
'..cccccccc..',
'.cccccccccc.',
'.sccccccccs.',
'..cccccccc..',
'..pppppppp..',
'..ppp..ppp..',
'..kkk..kkk..'];
const LEGS_WALK=['..pppppppp..','..pp....pp..','..kk....kk..'];
function setCh(rows,r,c,ch){rows[r]=rows[r].substring(0,c)+ch+rows[r].substring(c+1)}
function clone(a){return a.slice()}

/* 依客人的「造型」產生點陣：髮型 hair、配件 acc（可以是字串或陣列，多個疊加）。P4 起照 design/mockup-p4.html 擴充 12 種客人的服裝道具 */
function has(g,k){return Array.isArray(g.acc)?g.acc.includes(k):g.acc===k}
function styleRows(base,g,isBack){
  if(g.v2)return styleRowsV2(base,g,isBack);   // P9 第二版造型
  const R=clone(base);const F=!isBack;const S=(r,c,ch)=>{if(r>=0&&r<R.length&&c>=0&&c<12)setCh(R,r,c,ch)};
  if(g.hair==='long'){for(let r=4;r<=10;r++){setCh(R,r,1,'h');setCh(R,r,10,'h')}setCh(R,8,2,'h');setCh(R,8,9,'h')}
  if(g.hair==='bald'){for(let r=0;r<=2;r++)R[r]=R[r].replace(/h/g,'s');if(F){setCh(R,3,2,'s');for(let c=3;c<=8;c++)setCh(R,3,c,'s')}else{for(let r=3;r<=6;r++)for(let c=3;c<=8;c++)setCh(R,r,c,'s')}}
  if(g.hair==='bun'){R[0]='....hhhh....';}
  if(g.hair==='spiky'){R[0]='..h.hh.h.h..';R[1]='..hhhhhhhh..';}
  if(g.hair==='slick'&&F){R[3]='.hhhhhhsssh.';}
  if(g.hair==='buzz'){R[0]='............';R[1]='...hhhhhh...';if(F)R[3]='.hssssssssh.';}
  // 上半身服裝
  if(has(g,'suit')){if(F){R[9]='..jjwnnwjj..';R[10]='.jjjwnnwjjj.';R[11]='.sjjjnnjjjs.';R[12]='..jjjjjjjj..'}else{R[9]='..jjjjjjjj..';R[10]='.jjjjjjjjjj.';R[11]='.sjjjjjjjjs.';R[12]='..jjjjjjjj..'}}
  if(has(g,'vest')&&F){R[9]='..cjjjjjjc..';R[10]='.ccjjjjjjcc.';R[11]='.scjjjjjjcs.';R[12]='..jjjjjjjj..'}
  if(has(g,'hoodie')){for(let r=3;r<=8;r++){setCh(R,r,0,'c');setCh(R,r,11,'c')}setCh(R,2,0,'c');setCh(R,2,11,'c');if(F){setCh(R,9,4,'w');setCh(R,9,7,'w');setCh(R,10,4,'w');setCh(R,10,7,'w')}}
  if(has(g,'floral')&&F){[[10,3],[10,8],[11,5],[12,3],[12,7],[9,6]].forEach(([r,c])=>{if(R[r][c]==='c')setCh(R,r,c,'d')})}
  // 頭部配件
  if(has(g,'cap')){R[0]='...aaaaaa...';R[1]='..aaaaaaaa..';R[2]='.aaaaaaaaaa.';if(F)R[3]='aaaaaaaaaaa.';}
  if(has(g,'fedora')){R[0]='...aaaaaa...';R[1]='..ayyyyyya..';R[2]='aaaaaaaaaaaa';}
  if(has(g,'glasses')&&F){R[5]='.hgggsgggsh.';R[6]='.hgegsgegsh.';}
  if(has(g,'sunglasses')&&F){R[5]='.hsggggggsh.';R[6]='.hsggssggsh.';}
  // ---- P4：12 種客人需要的道具與服裝 ----
  if(g.hair==='curly'){R[0]='..hh.hh.hh..';[2,3,4].forEach(r=>{S(r,0,'h');S(r,11,'h')});}
  if(g.hair==='bob'){for(let r=4;r<=8;r++){S(r,1,'h');S(r,10,'h')}S(8,2,'h');S(8,9,'h');}
  if(g.hair==='twintails'){[3,4,5,6,7].forEach(r=>{S(r,0,'h');S(r,11,'h')});S(3,0,'y');S(3,11,'y');}
  if(has(g,'plaidJ')){for(let r=9;r<=12;r++)for(let c=0;c<12;c++)if(R[r][c]==='j'&&(c+r)%2===0)S(r,c,'d')}
  if(has(g,'leather')){R[9]='..jjccccjj..';R[10]='.jjjccccjjj.';R[11]='.sjjjccjjjs.';R[12]='..jjjjjjjj..';if(isBack){R[9]='..jjjjjjjj..';R[10]='.jjjjjjjjjj.';R[11]='.sjjjjjjjjs.'}}
  if(has(g,'hoodPlain')){for(let r=3;r<=8;r++){S(r,0,'c');S(r,11,'c')}S(2,0,'c');S(2,11,'c')}
  if(!F){if(has(g,'backpack'))for(let r=9;r<=12;r++)for(let c=3;c<=8;c++)S(r,c,'z');return R}
  if(has(g,'tieLoose')){S(9,5,'w');S(9,6,'n');S(10,6,'n');S(10,5,'n');S(11,6,'n');S(12,6,'n')}
  if(has(g,'polo')){S(9,4,'w');S(9,7,'w');S(9,5,'s');S(9,6,'s')}
  if(has(g,'headphones')){S(8,2,'y');S(8,9,'y');S(9,2,'y');S(9,9,'y')}
  if(has(g,'backpack')){[10,11,12].forEach(r=>{S(r,3,'z');S(r,8,'z')})}
  if(has(g,'brow')){S(4,4,'e');S(4,7,'e');S(4,3,'e');S(4,8,'e')}
  if(has(g,'goldglasses')){R[5]='.hqqqsqqqsh.';R[6]='.hqeqsqeqsh.'}
  if(has(g,'fullbeard')){R[7]='.hsmmmmmmsh.';R[8]='...smmmms...'}
  if(has(g,'camera')){S(9,4,'g');S(9,7,'g');S(10,5,'g');S(10,6,'g');S(11,5,'g');S(11,6,'z')}
  if(has(g,'watch')){S(11,9,'q')}
  // 手上的東西
  if(has(g,'briefcase')){[[12,10],[12,11],[13,10],[13,11],[14,10],[14,11]].forEach(([r,c])=>S(r,c,'z'))}
  if(has(g,'thermos')){[8,9,10].forEach(r=>S(r,11,'z'));S(7,11,'g')}
  if(has(g,'bag')){S(9,8,'z');S(10,7,'z');S(11,6,'z');S(12,2,'z');S(12,3,'z');S(13,1,'z');S(13,2,'z');S(13,3,'z')}
  if(has(g,'notebook')){[10,11,12].forEach(r=>S(r,0,'x'))}
  if(has(g,'tablet')){[10,11,12].forEach(r=>S(r,0,'z'));S(11,0,'n')}
  if(has(g,'teacup')){S(10,11,'u');S(11,11,'u');S(9,11,'t')}
  if(has(g,'stick')){[8,9,10].forEach(r=>S(r,11,'z'));S(6,11,'g');S(7,11,'g');S(6,10,'g');S(7,10,'g')}
  return R;
}
/* ===================== P9：第二版造型（design/mockup-avatar.html，美術規範 11-7、14）=====================
   g.v2=true 的造型（16 位荷官、代班荷官、8 位新客人、女生觀光客）走這一套；舊的 12 種客人照舊 */
function shade(hex,k){const n=parseInt(String(hex).slice(1,7),16);let r=n>>16,g=(n>>8)&255,b=n&255;
  const f=v=>Math.max(0,Math.min(255,Math.round(k<0?v*(1+k):v+(255-v)*k)));return'#'+[f(r),f(g),f(b)].map(v=>v.toString(16).padStart(2,'0')).join('')}
function setC(R,r,c,ch){if(r<0||r>=R.length||c<0||c>11)return;setCh(R,r,c,ch)}
function v2Top(R,g,F){const T=g.top||'tee';const S=(r,c,ch)=>setC(R,r,c,ch);
  if(T==='shirt'&&F){S(9,4,'w');S(9,7,'w');S(10,6,'d');S(12,6,'d')}
  if(T==='polo'&&F){S(9,3,'d');S(9,4,'d');S(9,7,'d');S(9,8,'d');S(10,5,'d');S(10,6,'w')}
  if(T==='dealer'&&F){R[9]='..cwwrrwwc..';R[10]='.ccwwwwwwcc.';R[11]='.scwwwwwwcs.';R[12]='..cccccccc..'}
  /* P11a 化身上衣（design/mockup-avatar.html applyTop；美術規範 14-4） */
  if(T==='hoodie'){for(let r=3;r<=8;r++){S(r,0,'c');S(r,11,'c')}S(2,0,'c');S(2,11,'c');if(F){S(10,4,'w');S(10,7,'w');S(11,4,'w');S(11,7,'w')}else{R[9]='..dddddddd..'}}
  if(T==='sweater'){if(F){for(let c=4;c<=7;c++)S(9,c,'d');S(10,3,'d');S(10,8,'d');S(11,5,'d');S(11,6,'d')}R[12]='..dddddddd..'}
  if(T==='jacket'){if(F){for(let r=9;r<=12;r++){S(r,5,'w');S(r,6,'w')}for(let r=10;r<=12;r++){S(r,4,'d');S(r,7,'d')}S(9,3,'d');S(9,8,'d')}else{R[12]='..dddddddd..'}}
  if(T==='vest'&&F){R[9]='..wcwwwwcw..';R[10]='.wccwwwwccw.';R[11]='.sccwccwccs.';R[12]='..cccccccc..';S(10,5,'w');S(10,6,'w')}
  if(T==='vest'&&!F){R[10]='.wccccccccw.'}
  if(T==='suit'||T==='goldsuit'){if(F){R[9]='..ccwnnwcc..';R[10]='.cccwnnwccc.';R[11]='.scccnncccs.';R[12]='..cccccccc..'}
    if(T==='goldsuit'){S(10,1,'y');S(9,2,'y');if(F){S(11,3,'y');S(10,9,'y')}}}
  if(T==='qipao'){if(F){S(9,4,'d');S(9,5,'d');S(9,6,'d');S(9,7,'d');S(10,6,'d');S(10,7,'q');S(11,7,'d');S(11,8,'q');S(12,8,'d')}else{for(let c=4;c<=7;c++)S(9,c,'d')}}
  if(T==='gown'){if(F){R[9]='..vcwrrwcv..';R[10]='.vvcwwwwcvv.';R[11]='.svvwwwwvvs.';R[12]='..vvvvvvvv..'}else{R[9]='..vvvvvvvv..';R[10]='.vvvvvvvvvv.';R[11]='.svvvvvvvvs.';R[12]='..vvvvvvvv..'}}}
function v2BodyB(R){const keep=(r,a,b)=>{let s='';for(let c=0;c<12;c++)s+=(c>=a&&c<=b)?R[r][c]:'.';R[r]=s};const r11=R[11];
  keep(9,3,8);keep(10,2,9);keep(11,2,9);setC(R,11,2,r11[1]!=='.'?r11[1]:r11[2]);setC(R,11,9,r11[10]!=='.'?r11[10]:r11[9]);keep(12,3,8);keep(13,3,8);
  const pc=R[14][2]==='.'?'p':R[14][2];const kc=R[15][2]==='.'?'k':R[15][2];R[14]='...'+pc+pc+'..'+pc+pc+'...';R[15]='...'+kc+kc+'..'+kc+kc+'...'}
const FACES={
  smile:{eye:[[5,4],[6,4],[5,7],[6,7]],mouth:[[7,5],[7,6]],blush:1},
  cool:{eye:[[6,3],[6,4],[6,7],[6,8]],mouth:[[7,5],[7,6]],blush:0},
  laugh:{eye:[[5,4],[6,4],[5,7],[6,7]],mouth:[[7,4],[7,5],[7,6],[7,7],[8,5],[8,6]],blush:1},
  smug:{eye:[[5,4],[6,4],[6,7]],brow:[[4,7],[4,8]],mouth:[[7,6],[7,7]],blush:0},
  poker:{eye:[[5,4],[6,4],[5,7],[6,7]],mouth:[[7,4],[7,5],[7,6],[7,7]],blush:0},
  /* P11a 化身的臉 */
  squint:{eye:[[5,4],[6,3],[6,5],[5,7],[6,6],[6,8]],mouth:[[7,4],[7,7],[8,5],[8,6]],blush:1},
  wink:{eye:[[6,3],[6,4],[5,7],[6,7]],mouth:[[7,5],[7,6],[7,7]],blush:1},
  serious:{eye:[[6,4],[6,7]],brow:[[5,3],[5,4],[5,7],[5,8]],mouth:[[7,4],[7,5],[7,6],[7,7]],blush:0}};
function v2Face(R,face){const f=FACES[face];if(!f)return;const sk=ch=>ch==='s'||ch==='e'||ch==='b';
  for(let r=5;r<=7;r++)for(let c=2;c<=9;c++)if(sk(R[r][c]))setC(R,r,c,'s');
  const put=(l,ch)=>(l||[]).forEach(([r,c])=>{if(sk(R[r][c]))setC(R,r,c,ch)});put(f.eye,'e');put(f.brow,'m');put(f.mouth,'l');if(f.blush)put([[7,3],[7,8]],'b')}
function v2Hair(R,g,F){const H=g.hair||'short';const S=(r,c,ch)=>setC(R,r,c,ch);
  if(H==='buzz'){R[0]='............';R[1]='...hhhhhh...';if(F)R[3]='.hssssssssh.'}
  if(H==='slick'&&F){R[3]='.hhhhhhsssh.'}
  if(H==='curly'){R[0]='..hh.hh.hh..';R[1]='.hhhhhhhhhh.';R[2]='hhhhhhhhhhhh';[3,4,5].forEach(r=>{S(r,0,'h');S(r,11,'h')})}
  if(H==='ponytail'){if(F){S(7,10,'h');S(8,10,'h');S(9,11,'h');S(10,11,'h');S(6,11,'y')}else{R[8]='....hhhh....';S(9,5,'h');S(9,6,'h');S(10,5,'h');S(10,6,'h');S(7,5,'y');S(7,6,'y')}}
  if(H==='long'){if(F){for(let r=4;r<=10;r++){S(r,1,'h');S(r,10,'h')}S(8,2,'h');S(8,9,'h')}else{R[7]='.hhhhhhhhhh.';R[8]='.hhhhhhhhhh.';R[9]='.hhhhhhhhhh.';for(let c=3;c<=8;c++)S(10,c,'h')}}
  if(H==='bob'){if(F){S(8,1,'h');S(8,2,'h');S(8,9,'h');S(8,10,'h')}else{R[7]='.hhhhhhhhhh.';R[8]='.hhhhhhhhhh.'}}
  if(H==='bun'){R[0]='....hhhh....';if(!F){S(7,5,'y');S(7,6,'y')}}
  if(H==='spiky'){R[0]='..h.hh.h.h..';R[1]='..hhhhhhhh..'}
  if(H==='bald'){for(let r=0;r<=2;r++)R[r]=R[r].replace(/h/g,'s');if(F){for(let c=2;c<=9;c++)S(3,c,'s')}else{for(let r=3;r<=6;r++)for(let c=3;c<=8;c++)S(r,c,'s')}}
  if(H==='sidepart'){R[2]='.hhhshhhhhhh';if(F)R[3]='.hhhhhhhhhs.'}
  if(H==='bangs'){for(let r=4;r<=8;r++){S(r,1,'h');S(r,10,'h')}if(F)R[4]='.hhhhhhhhhh.'}
  if(H==='updo'){R[0]='..hhhhhhhh..';S(1,0,'h');S(1,11,'h')}
  if(H==='buns2'){R[0]='hh..hhhh..hh';R[1]='hhhhhhhhhhhh';S(1,8,'q')}
  if(H==='longcurly'){[4,5,6,7,8,9,10].forEach(r=>{S(r,0,'h');S(r,1,'h');S(r,10,'h');S(r,11,'h')});R[0]='..hh.hh.hh..'}
  if(H==='highpony'){S(0,9,'y');S(0,10,'h');S(1,10,'h');S(1,11,'h');[2,3,4,5,6].forEach(r=>S(r,11,'h'))}
  /* P11a 化身髮型 */
  if(H==='twintails'){for(let r=3;r<=9;r++){S(r,0,'h');S(r,11,'h')}S(10,0,'h');S(10,11,'h');S(3,0,'y');S(3,11,'y')}
  if(H==='wavy'){for(let r=4;r<=11;r++){S(r,1,'h');S(r,10,'h');if(r%2===0){S(r,0,'h');S(r,11,'h')}}if(!F){R[7]='.hhhhhhhhhh.';R[8]='.hhhhhhhhhh.';R[9]='hhhhhhhhhhhh';R[10]='.hhhhhhhhhh.'}}
  if(H==='braid'){if(F){S(8,10,'h');S(9,10,'h');S(10,11,'h');S(11,11,'h');S(12,11,'y')}else{R[8]='....hhhh....';[9,10,11].forEach(r=>{S(r,5,'h');S(r,6,'h')});S(12,5,'y');S(12,6,'y')}}}
function v2Acc(R,g,F){const S=(r,c,ch)=>setC(R,r,c,ch);const A=k=>has(g,k);
  if(A('glasses')&&F){for(let c=3;c<=8;c++)S(5,c,'g');S(6,3,'g');S(6,4,'e');S(6,5,'g');S(6,6,'g');S(6,7,'e');S(6,8,'g')}
  if(A('earrings')&&F){S(7,1,'q');S(7,10,'q')}
  if(A('rolled')){S(10,1,'s');S(10,10,'s')}
  if(A('redstring')){S(11,1,'r')}
  if(A('pearl')&&F){S(7,1,'x');S(7,10,'x')}
  if(A('cufflink')){S(10,1,'q');S(10,10,'q')}
  if(A('stud')&&F){S(7,10,'q')}
  if(A('ribbon')&&F){S(9,5,'r');S(9,6,'r');S(10,5,'r');S(11,6,'r')}
  if(A('bigear')&&F){S(7,1,'q');S(8,1,'q');S(7,10,'q');S(8,10,'q')}
  if(A('wrinkle')&&F){S(6,2,'i');S(6,9,'i')}
  if(A('floral')&&F){[[10,3],[10,8],[11,5],[12,3],[12,7],[9,6]].forEach(([r,c])=>{if(R[r][c]==='c')S(r,c,'d')})}
  if(A('floralbag')){S(12,10,'z');S(12,11,'z');S(13,10,'z');S(13,11,'z');S(13,10,'d')}
  if(A('keys')&&F){S(12,1,'q');S(13,1,'f')}
  if(A('blazer')){if(F){R[9]='..jjwwwwjj..';R[10]='.jjjwwwwjjj.';R[11]='.sjjwwwwjjs.';R[12]='..jjjjjjjj..'}else{R[9]='..jjjjjjjj..';R[10]='.jjjjjjjjjj.';R[11]='.sjjjjjjjjs.';R[12]='..jjjjjjjj..'}}
  if(A('lanyard')&&F){S(9,4,'n');S(9,7,'n');S(10,4,'n');S(10,7,'n');S(11,5,'x');S(11,6,'x');S(12,5,'n');S(12,6,'n')}
  if(A('labcoat')){if(F){R[9]='..jjccccjj..';R[10]='.jjjccccjjj.';R[11]='.sjjccccjjs.';R[12]='..jjjccjjj..';R[13]='..jjjppjjj..'}else{R[9]='..jjjjjjjj..';R[10]='.jjjjjjjjjj.';R[11]='.sjjjjjjjjs.';R[12]='..jjjjjjjj..';R[13]='..jjjjjjjj..'}}
  if(A('tired')&&F){S(7,4,'i');S(7,7,'i');S(7,3,'s');S(7,8,'s')}
  if(A('tote')){S(10,11,'z');S(11,11,'z');S(12,11,'z');S(12,10,'z');S(13,10,'z');S(13,11,'z')}
  if(A('belly')){R[9]='.cccccccccc.';R[10]='cccccccccccc';R[11]='sccccccccccs';R[12]='.cccccccccc.';R[13]='..cccccccc..'}
  if(A('polo')&&F){S(9,3,'d');S(9,4,'d');S(9,7,'d');S(9,8,'d')}
  if(A('bigchain')&&F){S(9,4,'q');S(9,7,'q');S(10,4,'q');S(10,5,'q');S(10,6,'q');S(10,7,'q');S(11,5,'q');S(11,6,'q')}
  if(A('watch')){S(10,0,'q')}
  if(A('carkey')&&F){S(12,11,'f');S(13,11,'q')}
  if(A('bomber')){if(F){R[9]='..cjjqqjjc..';R[10]='.ccjjqqjjcc.';R[11]='.scjjqqjjcs.';R[12]='..yyyyyyyy..'}else{R[9]='..cjjjjjjc..';R[10]='.ccjjjjjjcc.';R[11]='.scjjjjjjcs.';R[12]='..yyyyyyyy..'}}
  if(A('shadesup')&&F){for(let c=3;c<=8;c++)S(3,c,'g');S(3,4,'x')}
  if(A('redkey')&&F){S(12,10,'r');S(13,10,'q')}
  if(A('caplow')){R[0]='...aaaaaa...';R[1]='..aaaaaaaa..';R[2]='.aaaaaaaaaa.';R[3]='.aaaaaaaaaa.';R[4]=F?'aaaaaaaaaaa.':'.aaaaaaaaaa.'}
  if(A('hoodie')){for(let r=4;r<=8;r++){S(r,0,'c');S(r,11,'c')}if(F){S(10,4,'w');S(10,7,'w');S(11,4,'w');S(11,7,'w')}}
  if(A('neckphones')&&F){S(9,2,'f');S(9,3,'f');S(9,8,'f');S(9,9,'f')}
  if(A('stole')){if(F){R[9]='.jjjxxxxjjj.';R[10]='.jjjccccjjj.';R[11]='.sjccccccjs.';S(10,2,'d');S(9,9,'d')}else{R[9]='.jjjjjjjjjj.';R[10]='.jjjjjjjjjj.'}}
  if(A('clutch')&&F){S(12,10,'q');S(12,11,'z');S(13,10,'z');S(13,11,'z')}
  if(A('widehat')){R[0]='...aaaaaa...';R[1]='..ayyyyyya..';R[2]='.aaaaaaaaaa.';R[3]='aaaaaaaaaaaa'}
  if(A('gown')){R[12]='..cccccccc..';R[13]='..cccccccc..';R[14]='.cccdccdccc.';R[15]='.cccccccccc.'}
  if(A('gloves')){S(11,1,'a');S(11,10,'a');S(10,1,'a');S(10,10,'a')}
  if(A('spadepin')&&F){S(10,4,'e');S(10,3,'x');S(11,3,'x');S(11,4,'x')}
  if(A('strawhat')){R[0]='...aaaaaa...';R[1]='..ayyyyyya..';R[2]='aaaaaaaaaaaa'}
  if(A('camera')&&F){S(9,4,'f');S(9,7,'f');S(10,5,'f');S(10,6,'f');S(11,5,'f');S(11,6,'x')}
  /* P11a 化身配件（帽子、皇冠整列取代第 0～2 列，第 3 列以下的頭髮照樣露出；美術規範 14-4） */
  if(A('sunglasses')&&F){for(let c=3;c<=8;c++)S(5,c,'g');S(6,3,'g');S(6,4,'g');S(6,5,'s');S(6,6,'s');S(6,7,'g');S(6,8,'g');S(5,4,'x')}
  if(A('bowtie')&&F){S(9,4,'r');S(9,5,'r');S(9,6,'r');S(9,7,'r')}
  if(A('goldchain')&&F){S(9,4,'q');S(9,7,'q');S(10,5,'q');S(10,6,'q')}
  if(A('cap')){R[0]='...aaaaaa...';R[1]='..aaaaaaaa..';R[2]='.aaaaaaaaaa.';if(F)R[3]='aaaaaaaaaaa.'}
  if(A('fedora')){R[0]='...aaaaaa...';R[1]='..ayyyyyya..';R[2]='aaaaaaaaaaaa'}
  if(A('crown')){R[0]='...q.qq.q...';for(let c=3;c<=8;c++)S(1,c,'q');S(1,5,'r');S(1,6,'r')}
  if(A('headphones')){for(let c=3;c<=8;c++)S(0,c,'f');S(1,2,'f');S(1,9,'f');S(2,1,'f');S(2,10,'f');S(3,0,'f');S(3,11,'f');[4,5,6].forEach(r=>{S(r,0,'f');S(r,11,'f')});S(5,1,'f');S(5,10,'f')}
  /* 路人與第二批荷官的 11 個新零件（美術規範 20-3；design/mockup-npc.html NEW_PARTS）。寫在 g.np（或 acc）裡，畫在頭髮之後 */
  const N=k=>A(k)||(Array.isArray(g.np)&&g.np.includes(k));
  // ---- 路人用 ----
  if(N('mask')&&F){for(let c=3;c<=8;c++)S(7,c,'n');for(let c=4;c<=7;c++)S(8,c,'n');S(6,2,'n');S(6,9,'n')}             // 口罩（n＝口罩色）
  if(N('helmet')){R[0]='...aaaaaa...';R[1]='..axxaaaaa..';R[2]='.aaaaaaaaaa.';R[3]='.aaaaaaaaaa.';if(F){S(7,2,'f');S(8,3,'f')}}   // 機車安全帽（a 帽色、x 反光、f 扣帶）
  if(N('sweatband')){for(let c=1;c<=10;c++)S(F?4:3,c,'y')}                                                           // 運動頭帶
  if(N('towel')){if(F){S(8,3,'x');S(8,8,'x');S(9,2,'x');S(9,3,'x');S(9,8,'x');S(9,9,'x');S(10,2,'x');S(11,2,'x')}else{for(let c=3;c<=8;c++)S(8,c,'x')}}   // 脖子掛毛巾
  // ---- 荷官用 ----
  if(N('bandaid')&&F){S(7,7,'x');S(7,8,'x')}                                          // 臉頰 OK 繃
  if(N('headband')){for(let c=2;c<=9;c++)S(2,c,'y');S(3,1,'y');S(3,10,'y')}           // 髮箍（y 色）
  if(N('freckles')&&F){S(7,3,'z');S(7,8,'z');S(6,2,'z');S(6,9,'z')}                  // 雀斑（z 色）
  if(N('flower')){S(2,1,'y');S(3,0,'y');S(3,1,'q');S(4,0,'y');S(3,2,'y')}             // 耳邊小花（y 花瓣、q 花心）
  if(N('mustache')&&F){for(let c=4;c<=7;c++)S(7,c,'m');S(8,3,'m');S(8,8,'m')}         // 八字鬍
  if(N('beard')&&F){R[7]='.hsmmmmmmsh.';R[8]='...smmmms...';S(6,2,'m');S(6,9,'m')}    // 落腮鬍
  if(N('mole')&&F)S(7,8,'e')}                                                          // 美人痣
// 順序＝上衣 → 身形 B → 臉 → 女生小嘴 → 粗眉 → 頭髮 → 配件 → 笑臉（design/mockup-avatar.html）
function styleRowsV2(base,g,isBack){const R=clone(base);const F=!isBack;
  v2Top(R,g,F);if(g.body==='B')v2BodyB(R);if(F&&g.face)v2Face(R,g.face);
  if(F&&g.fem&&!g.face){setC(R,7,5,'l');setC(R,7,6,'l')}
  if(F&&g.brows){setC(R,4,3,'m');setC(R,4,4,'m');setC(R,4,7,'m');setC(R,4,8,'m')}
  v2Hair(R,g,F);v2Acc(R,g,F);
  if(F&&has(g,'smile')){setC(R,7,4,'l');setC(R,7,7,'l');setC(R,8,5,'l');setC(R,8,6,'l')}
  if(F&&has(g,'grin')){setC(R,7,4,'l');setC(R,7,5,'x');setC(R,7,6,'l');setC(R,7,7,'l')}
  return R}
// 16 位荷官的造型（企劃 38-2；美術規範 11-7）。制服由 DEALER_ROWS 決定，這裡只放髮型、膚色、配件
const DSK=['#FFD3A8','#F0B080','#D48C5A','#9C5E38'];
const DEALER_LOOKS={
 d_rain:{hair:'ponytail',h:'#4A2A18',s:DSK[0],acc:['glasses']},d_kai:{hair:'spiky',h:'#2A1A12',s:DSK[1],acc:['rolled']},
 d_jia:{hair:'bangs',h:'#3A2216',s:DSK[0],acc:['redstring']},d_bear:{hair:'bald',h:'#2A1A12',s:DSK[2],acc:['smile']},
 d_fang:{hair:'curly',h:'#6B3A1E',s:DSK[0],acc:[]},d_nini:{hair:'highpony',h:'#4A2A18',s:DSK[0],y:'#E86AA0',acc:['bigear','smile']},
 d_leo:{hair:'curly',h:'#8A5530',s:DSK[1],acc:['grin']},d_cheng:{hair:'slick',h:'#2A1A12',s:DSK[1],acc:['glasses']},
 d_wen:{hair:'updo',h:'#3A2216',s:DSK[1],acc:['pearl']},d_hei:{hair:'short',h:'#2A1A12',s:DSK[3],acc:['cufflink']},
 d_hao:{hair:'buzz',h:'#4A2A18',s:DSK[2],acc:['stud']},d_an:{hair:'bob',h:'#2A1A12',s:DSK[0],acc:['glasses']},
 d_chou:{hair:'slick',h:'#E8E8EC',s:DSK[1],acc:[]},d_lily:{hair:'longcurly',h:'#8A3A22',s:DSK[0],acc:['ribbon']},
 d_rui:{hair:'buns2',h:'#4A2A18',s:DSK[0],acc:[]},d_tsai:{hair:'buzz',h:'#C8C8D0',s:DSK[1],brows:1,m:'#5A5A60',acc:['smile','wrinkle']},
 // ---- 第二批 15 位（美術規範 20-5；新零件寫在 np）----
 d_wei:{hair:'sidepart',h:'#2A1A12',s:DSK[1],np:['bandaid']},d_jin:{hair:'long',h:'#6B3A1E',s:DSK[0],y:'#FFC23D',np:['headband']},
 d_feng:{hair:'short',h:'#C08A40',s:DSK[0],z:'#B0704A',np:['freckles']},d_tang:{hair:'twintails',h:'#4A2A18',s:DSK[0],y:'#D9483A',face:'smile'},
 d_tu:{hair:'bangs',h:'#141018',s:DSK[2],brows:1},d_rou:{hair:'braid',h:'#3A2216',s:DSK[1],y:'#F08AB0',np:['flower']},
 d_bin:{hair:'slick',h:'#4A2A18',s:DSK[1],m:'#3A2216',np:['mustache']},d_mia:{hair:'wavy',h:'#8A2A3A',s:DSK[0],acc:['earrings']},
 d_quan:{hair:'curly',h:'#141018',s:DSK[2],acc:['goldchain']},d_xuan:{hair:'bun',h:'#141018',s:DSK[0],face:'squint'},
 d_wu:{hair:'bald',h:'#5A5A60',s:DSK[0],acc:['glasses']},d_bai:{hair:'long',h:'#D8D8E0',s:DSK[0],face:'cool',l:'#C0303A'},
 d_long:{hair:'ponytail',h:'#141018',s:DSK[2],y:'#141018',face:'serious'},d_coco:{hair:'bob',h:'#E8C060',s:DSK[0],l:'#C0303A',np:['mole']},
 d_ma:{hair:'short',h:'#B8B8C0',s:DSK[1],m:'#8A8A92',np:['beard']}};
const FEM_IDS=['d_rain','d_jia','d_fang','d_nini','d_wen','d_an','d_lily','d_rui','d_jin','d_tang','d_rou','d_mia','d_xuan','d_bai','d_coco'];
const dealerLookCache={};
function dealerLook(id){if(dealerLookCache[id])return dealerLookCache[id];const b=DEALER_LOOKS[id];if(!b)return dealerOf(3);
  const i=Object.keys(DEALER_LOOKS).indexOf(id);
  return dealerLookCache[id]=Object.assign({v2:true,dealer:true,fem:FEM_IDS.includes(id),c:'#1E1A22',p:'#1E1A22',a:'#000',phase:i*5},b)}
// 代班荷官：單數桌男、雙數桌女（企劃 38-3）；n＝第幾號桌（1 起算）
function tempDealerLook(n){const odd=n%2===1;return Object.assign({v2:true,dealer:true,fem:!odd,c:'#1E1A22',p:'#1E1A22',a:'#000',phase:odd?2:9},odd?{hair:'short',h:'#8A8A92',s:'#D8C4B0'}:{hair:'bun',h:'#8A8A92',s:'#D8C4B0'})}
// 黑桃夫人：進門／坐下時的紫黑光暈（美術規範 14）
function drawSpade(c,x,y){c.fillStyle='#120A18';[[1,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2],[1,3]].forEach(([i,j])=>c.fillRect(x+i,y+j,1,1));c.fillStyle='#9A6ACA';c.fillRect(x+1,y,1,1)}
function drawSpadeCard(c,x,y){box(c,x,y,7,9,'#FFF1D6');drawSpade(c,x+2,y+2);c.fillStyle='#120A18';c.fillRect(x+3,y+6,1,1)}
function drawSpadeAura(c,cx,cy,t,strong){const k=(t||0)%16;
  const gr=c.createRadialGradient(cx,cy,1,cx,cy,strong?18:12);gr.addColorStop(0,`rgba(40,10,60,${strong?.85:.5})`);gr.addColorStop(.6,`rgba(70,30,110,${strong?.45:.25})`);gr.addColorStop(1,'rgba(70,30,110,0)');
  c.fillStyle=gr;c.beginPath();c.ellipse(cx,cy,strong?18:14,strong?8:5,0,0,Math.PI*2);c.fill();
  if(strong){[[cx-12,0],[cx+10,5],[cx-6,10],[cx+14,13]].forEach(([x,o])=>{const yy=cy-4-((k+o)%16);if((k+o)%4<3)drawSpade(c,x,yy)})}}

/* 待機動作：依時間切換點陣的一小部分（眨眼、張望、喝茶、玩籌碼、看牌、托腮） */
function poseRows(R,g,t,ctx){
  if(t==null)return R;
  const k=(t+g.phase);
  const P=clone(R);
  const blink=k%22===0;
  const look=((k>>4)%5===1)?-1:((k>>4)%5===3)?1:0;
  if(P[5].includes('e')||P[6].includes('e')){
    [5,6].forEach(r=>{const row=P[r];if(blink)P[r]=row.replace(/e/g,'s');else if(look){let out=row.split('');const idx=[];out.forEach((ch,i)=>{if(ch==='e')idx.push(i)});idx.forEach(i=>{out[i]=(row[i]==='e'&&ctx==='glass')?'g':'s'});idx.forEach(i=>{if(out[i+look]!=='g'&&out[i+look]!=='h')out[i+look]='e'});P[r]=out.join('')}});
  }
  const act=(k>>3)%6; // 每 2 秒換一個動作段落
  if(g.habit==='tea'&&act===2){setCh(P,11,10,'.');setCh(P,9,10,'u');setCh(P,8,10,'u');setCh(P,10,10,'s');setCh(P,8,9,'t')}
  if(g.habit==='chips'&&(act===2||act===4)){setCh(P,11,1,'s');setCh(P,10,1,(k%2)?'o':'s');setCh(P,11,2,'o')}
  if(g.habit==='cards'&&act===2){setCh(P,11,1,'.');setCh(P,11,10,'.');setCh(P,10,3,'x');setCh(P,10,4,'x');setCh(P,10,7,'x');setCh(P,10,8,'x');setCh(P,11,3,'s');setCh(P,11,8,'s')}
  if(g.habit==='chin'&&act===2){setCh(P,11,1,'.');setCh(P,8,2,'s');setCh(P,9,2,'s')}
  return P;
}
function bob(g,t){return(t!=null&&((t+g.phase)%12<1))?1:0}

function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function pick(r,a){return a[Math.floor(r()*a.length)]}
function makeGuest(seed){const r=rng(seed*7919+13);return{h:pick(r,HAIRS),s:pick(r,SKINS),c:pick(r,SHIRTS),p:pick(r,PANTS),a:pick(r,HATS),
  hair:pick(r,['short','short','long','bald','bun','spiky']),acc:pick(r,['none','none','none','glasses','cap']),
  habit:pick(r,['tea','chips','cards','chin']),phase:Math.floor(r()*40)}}

/* 畫點陣＋自動外框（外框只畫在空白鄰格上） */
function drawRows(ctx,rows,x,y,g,maxRow,outline=true){
  const map={h:g.h,s:g.s,e:PAL.eye,b:PAL.blush,c:g.c,p:g.p||'#2E3448',k:PAL.shoe,v:g.v||PAL.vest,w:PAL.shirtW,r:PAL.bow,a:g.a||'#3A3A3A',g:'#1E1210',u:PAL.cup,t:PAL.tea,o:PAL.chip,x:PAL.card,
    n:g.n||'#3D7BE0',j:g.j||'#2E3448',d:g.d||(g.v2&&g.c?shade(g.c,-.3):'#2E7A3A'),y:g.y||'#FFC23D',m:g.m||(g.v2&&(g.h==='#E8C060'||g.h==='#C8C8D0')?shade(g.h,-.45):g.h),q:'#FFC23D',z:g.z||'#7A4A28',
    l:g.l||(g.fem?'#D0606A':'#8A3A2A'),f:g.f||'#2A2A30',i:g.i||'#B08898'};   // l 嘴、f 深色小物、i 細紋（P9 第二版造型）
  const col=ch=>g._mode==='sil'?'#3A2A22':map[ch];
  const n=maxRow==null?rows.length:maxRow;const W=rows[0].length;
  const filled=(i,j)=>j>=0&&j<n&&i>=0&&i<W&&rows[j][i]!=='.';
  if(outline){ctx.fillStyle=OUT;
    for(let j=-1;j<=n;j++)for(let i=-1;i<=W;i++){if(filled(i,j))continue;
      if(filled(i-1,j)||filled(i+1,j)||filled(i,j-1)||(filled(i,j+1)&&j+1<n))ctx.fillRect(x+i,y+j,1,1)}}
  for(let j=0;j<n;j++)for(let i=0;i<W;i++){const ch=rows[j][i];if(ch==='.')continue;ctx.fillStyle=col(ch);ctx.fillRect(x+i,y+j,1,1)}
}
/* g.cheer=true：站起來、雙手舉高、跳（大底池時） */
function cheerRows(R){const P=clone(R);setCh(P,11,1,'.');setCh(P,11,10,'.');setCh(P,8,1,'s');setCh(P,8,10,'s');setCh(P,9,1,'c');setCh(P,9,10,'c');setCh(P,7,1,P[7][1]==='.'?'s':P[7][1]);setCh(P,7,10,P[7][10]==='.'?'s':P[7][10]);return P}
function drawGuest(ctx,g,x,y,view,t,maxRow){
  if(g.suit&&typeof SuitPx!=='undefined'){SuitPx.drawFig(ctx,g.suit,x,y,view,t,maxRow,{cheer:!!g.cheer});return}   // P13e 花色貴客：新長相＋頭上徽章（美術規範 18）
  const base=view==='back'?BASE_BACK:BASE_FRONT;
  let R=styleRows(base,g,view==='back');
  if(g.cheer){R=cheerRows(R);const jump=t!=null&&((t+g.phase)%4<2)?2:0;drawRows(ctx,R,x,y-4-jump,g,maxRow==null?null:Math.min(16,maxRow+4));return}
  if(view!=='back')R=poseRows(R,g,t,has(g,'glasses')?'glass':'');
  drawRows(ctx,R,x,y+bob(g,t),g,maxRow);
  // P9 王總：金光閃閃
  if(g.bling&&view!=='back'&&t!=null){const k=(t+(g.phase||0))%24;const pts=[[1,9],[10,8],[9,12],[2,12]];const p=pts[(k>>2)%4];
    if(k%4<3&&(maxRow==null||p[1]<maxRow)){ctx.fillStyle='#FFF6C8';ctx.fillRect(x+p[0],y+p[1]-1,1,3);ctx.fillRect(x+p[0]-1,y+p[1],3,1)}}
}
const DEALER_ROWS=(deal)=>{const R=clone(BASE_FRONT);
  R[9]='..vwwrrwwv..';R[10]='.vvwwwwwwvv.';R[11]=deal?'.vvwssssw vv.'.replace(' ',''):'.svwwwwwwvs.';R[12]=deal?'..vvssssvv..':'..vvvvvvvv..';
  R[11]=R[11].length===12?R[11]:'.vvwsssswvv.';return R};

/* ---- 基本圖形 ---- */
function fillEllipse(ctx,cx,cy,rx,ry,color){ctx.fillStyle=color;
  for(let y=-ry;y<=ry;y++){const w=Math.round(rx*Math.sqrt(Math.max(0,1-(y*y)/(ry*ry))));if(w>0)ctx.fillRect(cx-w,cy+y,w*2,1)}}
function strokeEllipse(ctx,cx,cy,rx,ry,color,dash){ctx.fillStyle=color;const N=Math.round(2*Math.PI*Math.max(rx,ry)*1.5);
  for(let k=0;k<N;k++){if(dash&&(k%8)>3)continue;const a=k/N*Math.PI*2;ctx.fillRect(Math.round(cx+Math.cos(a)*rx),Math.round(cy+Math.sin(a)*ry),1,1)}}
function box(ctx,x,y,w,h,fill,hi){ctx.fillStyle=OUT;ctx.fillRect(x-1,y-1,w+2,h+2);ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);if(hi){ctx.fillStyle=hi;ctx.fillRect(x,y,w,1)}}

/* ---- 玩法對應的檯面顏色＋桌形：一眼分得出桌型 ---- */
const GAME={
  holdem:{name:'德州撲克',felt:'#1E7A4C',hi:'#2A9460',line:'#35A86E',dim:'#1F4A38',dimLine:'#2B5E47',hole:2,tag:'#35A86E'},
  omaha:{name:'奧馬哈',felt:'#1F5E9C',hi:'#2C74B8',line:'#4A90D9',dim:'#1E3A5A',dimLine:'#2A4C72',hole:4,tag:'#4A90D9'},
  short:{name:'短牌',felt:'#5A3A8A',hi:'#6E4AA4',line:'#9A7AD0',dim:'#3A2A5A',dimLine:'#4A3A6A',hole:2,tag:'#B89AE8'},   // P13c 短牌桌（美術規範 17-4）
  blackjack:{name:'21 點',felt:'#8A2232',hi:'#A8303E',line:'#FFC23D',tag:'#E04A5A'},
  baccarat:{name:'百家樂',felt:'#145C50',hi:'#1C7464',line:'#FFC23D',tag:'#2FB5A8'}
};
/* ---- 桌子（邏輯 rx60 ry24 ≒ 螢幕 240×96px） ---- */
const T={rx:60,ry:24};
const SEATS=[{dx:-42,side:'far'},{dx:-21,side:'far'},{dx:21,side:'far'},{dx:42,side:'far'},
             {dx:-69,side:'end'},{dx:69,side:'end'},{dx:-30,side:'near'},{dx:0,side:'near'},{dx:30,side:'near'}];
function edgeY(dx,sign){return Math.round(sign*T.ry*Math.sqrt(Math.max(0,1-(dx*dx)/(T.rx*T.rx))))}
function seatHead(tb,s){ // 每個座位小人左上角
  const {cx,cy}=tb;
  if(s.side==='far')return[cx+s.dx-6,cy+edgeY(s.dx,-1)-12];
  if(s.side==='end')return[cx+s.dx-6,cy-15];
  return[cx+s.dx-6,cy+edgeY(s.dx,1)-3];
}
function drawChairBack(ctx,x,y){box(ctx,x+1,y,10,6,PAL.chairWood,'#9C6534');ctx.fillStyle=PAL.chairCush;ctx.fillRect(x+3,y+1,6,4);ctx.fillStyle=PAL.chairHi;ctx.fillRect(x+3,y+1,6,1)}
function drawBubble(ctx,x,y){
  ctx.fillStyle=OUT;ctx.fillRect(x,y-1,11,9);ctx.fillRect(x-1,y,13,7);ctx.fillRect(x+1,y+8,3,2);
  ctx.fillStyle='#FFF1D6';ctx.fillRect(x,y,11,7);ctx.fillRect(x+2,y+7,2,1);
  ctx.fillStyle='#55331C';ctx.fillRect(x+2,y+3,1,1);ctx.fillRect(x+5,y+3,1,1);ctx.fillRect(x+8,y+3,1,1);
}
function drawPatience(ctx,x,y,v){ctx.fillStyle=OUT;ctx.fillRect(x-1,y-1,12,4);ctx.fillStyle='#3A2212';ctx.fillRect(x,y,10,2);
  ctx.fillStyle=v>.6?'#7EE07A':v>.3?'#FFA62B':'#FF5A47';ctx.fillRect(x,y,Math.max(1,Math.round(10*v)),2)}
function drawRug(ctx,cx,cy){
  ctx.fillStyle=OUT;ctx.fillRect(cx-79,cy-31,158,64);
  ctx.fillStyle=PAL.rugEdge;ctx.fillRect(cx-78,cy-30,156,62);
  ctx.fillStyle=PAL.rug;ctx.fillRect(cx-76,cy-28,152,58);
  ctx.fillStyle=PAL.rugInner;ctx.fillRect(cx-72,cy-24,144,1);ctx.fillRect(cx-72,cy+25,144,1);ctx.fillRect(cx-72,cy-24,1,50);ctx.fillRect(cx+71,cy-24,1,50);
  ctx.fillStyle=PAL.rugDot;for(let x=cx-68;x<cx+68;x+=8){ctx.fillRect(x,cy-27,1,1);ctx.fillRect(x+4,cy+28,1,1)}
}
function drawTable(ctx,tb,t){
  const {cx,cy,state}=tb;
  if(state==='empty'){
    strokeEllipse(ctx,cx,cy,T.rx,T.ry,PAL.brassHi,true);strokeEllipse(ctx,cx,cy+1,T.rx,T.ry,OUT,true);
    return;
  }
  const dim=state==='wait';const occ=i=>tb.seated.includes(i);const F=GAME[tb.game||'holdem'];
  // P13c：seatSet＝這張桌有哪些座位（奧馬哈 5 張 8 人、6 張／短牌 6 人；沒給＝9 個全有）
  const has=i=>!tb.seatSet||tb.seatSet.includes(i);
  // 1) 遠側、兩端的空椅背
  SEATS.forEach((s,i)=>{if(occ(i)||s.side==='near'||!has(i))return;const[x,y]=seatHead(tb,s);drawChairBack(ctx,x,y+5)});
  // 2) 遠側客人＋兩端客人＋荷官（先畫，桌子蓋住下半身）
  SEATS.forEach((s,i)=>{if(!occ(i)||s.side==='near')return;const[x,y]=seatHead(tb,s);
    if(s.side==='end')drawChairBack(ctx,x,y+10);
    drawGuest(ctx,tb.guests[i],x,y,'front',t,s.side==='end'?13:16)});
  const dealing=!dim&&t!=null&&((t>>1)%4<2);
  drawRows(ctx,styleRows(DEALER_ROWS(dealing),tb.dealer,false),cx-6,cy-T.ry-11+(dim&&t!=null&&(t%16<1)?1:0),tb.dealer,16);   // P9：荷官本人的造型
  // 3) 桌子本體：外框 → 桌裙 → 皮革 → 木圈 → 檯面
  fillEllipse(ctx,cx,cy+4,T.rx+2,T.ry+2,OUT);
  fillEllipse(ctx,cx,cy+3,T.rx+1,T.ry+1,PAL.skirt);
  fillEllipse(ctx,cx,cy,T.rx+1,T.ry+1,OUT);
  fillEllipse(ctx,cx,cy,T.rx,T.ry,PAL.rail);
  fillEllipse(ctx,cx,cy-1,T.rx-2,T.ry-2,PAL.railHi);
  fillEllipse(ctx,cx,cy,T.rx-2,T.ry-2,PAL.rail);
  fillEllipse(ctx,cx,cy,T.rx-5,T.ry-5,PAL.trackHi);
  fillEllipse(ctx,cx,cy+1,T.rx-5,T.ry-5,PAL.track);
  fillEllipse(ctx,cx,cy,T.rx-8,T.ry-8,OUT);
  fillEllipse(ctx,cx,cy,T.rx-9,T.ry-9,dim?F.dim:F.felt);
  if(!dim)fillEllipse(ctx,cx,cy-3,T.rx-16,T.ry-14,F.hi);
  strokeEllipse(ctx,cx,cy,T.rx-20,T.ry-12,dim?F.dimLine:F.line);
  // 4) 牌與籌碼
  const cardAt=(x,y,face,red)=>{ctx.fillStyle=OUT;ctx.fillRect(x-1,y-1,6,8);ctx.fillStyle=face?PAL.card:PAL.cardBack;ctx.fillRect(x,y,4,6);
    if(face){ctx.fillStyle=red?'#D9483A':'#1E1210';ctx.fillRect(x+1,y+2,2,2)}else{ctx.fillStyle='#F08A7A';ctx.fillRect(x+1,y+1,2,1)}};
  const chipAt=(x,y,c,n)=>{for(let i=0;i<n;i++){ctx.fillStyle=OUT;ctx.fillRect(x-1,y-i*2-1,6,3);ctx.fillStyle=c;ctx.fillRect(x,y-i*2,4,1);ctx.fillStyle='#FFF1D6';ctx.fillRect(x+1,y-i*2,1,1)}};
  const miniCard=(x,y)=>{ctx.fillStyle=OUT;ctx.fillRect(x-1,y-1,5,6);ctx.fillStyle=PAL.cardBack;ctx.fillRect(x,y,3,4);ctx.fillStyle='#F08A7A';ctx.fillRect(x+1,y+1,1,1)};
  const spot=(s)=>{let px=cx+Math.round(s.dx*0.6),py=cy+Math.round(edgeY(s.dx,s.side==='near'?1:-1)*0.5);if(s.side==='end'){px=cx+Math.sign(s.dx)*40;py=cy}return[px,py]};
  if(!dim){
    const shown=t==null?5:3+((t>>3)%3);
    for(let k=0;k<shown;k++)cardAt(cx-14+k*6,cy-5,true,k%2===1);
    chipAt(cx-6,cy+7,'#D9483A',3);chipAt(cx,cy+8,'#FFC23D',2);chipAt(cx+6,cy+7,'#3D7BE0',2);
    // 手牌：2 張每張 3 格；奧馬哈 4～6 張每張錯開 2 格疊成扇形（數得出幾張；設計稿 drawSpecial）
    const hole=tb.hole||F.hole,step=hole>2?2:3,HW=(hole-1)*step+3;SEATS.forEach((s,i)=>{if(!occ(i))return;const[px,py]=spot(s);for(let h=0;h<hole;h++)miniCard(px-(HW>>1)+h*step,py-2)});
    ctx.fillStyle=OUT;ctx.fillRect(cx+18,cy+5,5,5);ctx.fillStyle='#FFF1D6';ctx.fillRect(cx+19,cy+6,3,3); // 莊家鈕
  }else{
    cardAt(cx-2,cy-12,false); // 一疊沒發的牌
    SEATS.forEach((s,i)=>{if(!occ(i))return;const[px,py]=spot(s);chipAt(px-2,py+1,pick(rng(i+3),['#3D7BE0','#D9483A','#FFC23D']),2)});
  }
  // 5) 近側：客人背影（蓋在桌邊）＋椅背在前；空位畫椅子
  SEATS.forEach((s,i)=>{if(s.side!=='near')return;const[x,y]=seatHead(tb,s);
    if(!occ(i)){if(has(i))drawChairBack(ctx,x,y+6);return}
    drawGuest(ctx,tb.guests[i],x,y,'back',t,13);drawChairBack(ctx,x,y+11)});
  // 6) 等待：耐心條＋「…」泡泡
  if(dim){SEATS.forEach((s,i)=>{if(!occ(i))return;const g=tb.guests[i];const[x,y]=seatHead(tb,s);
    drawPatience(ctx,x+1,y-5,tb.patience[i]);
    if((tb.leaving&&tb.leaving[i])||(t==null?g.bubble:((t+g.phase)%16<9)))drawBubble(ctx,x+13,y-3)})}
}

/* ---- 場景其他東西 ---- */
function drawFloor(ctx,W,H,top){
  for(let y=top,row=0;y<H;y+=8,row++){
    ctx.fillStyle=row%2?PAL.plankA:PAL.plankB;ctx.fillRect(0,y,W,8);
    ctx.fillStyle=PAL.plankHi;ctx.fillRect(0,y+1,W,1);
    ctx.fillStyle=PAL.seam;ctx.fillRect(0,y,W,1);
    for(let x=(row*23)%40;x<W;x+=40)ctx.fillRect(x,y,1,8);
    ctx.fillStyle='rgba(30,16,8,.25)';for(let x=(row*11)%19;x<W;x+=19)ctx.fillRect(x,y+5,4,1);
  }
}
function drawWall(ctx,W,o){
  const h=o.wallH;
  ctx.fillStyle=PAL.wallDark;ctx.fillRect(0,0,W,h);
  ctx.fillStyle=PAL.wall;ctx.fillRect(0,2,W,h-7);
  for(let x=4;x<W;x+=26){ctx.fillStyle=OUT;ctx.fillRect(x,4,22,h-11);ctx.fillStyle=PAL.wallPanel;ctx.fillRect(x+1,5,20,h-13);ctx.fillStyle='#55331C';ctx.fillRect(x+1,5,20,1)}
  ctx.fillStyle=PAL.trim;ctx.fillRect(0,h-5,W,2);ctx.fillStyle=OUT;ctx.fillRect(0,h-3,W,1);ctx.fillStyle=PAL.seam;ctx.fillRect(0,h-2,W,2);
  // 酒櫃（瓶子只用色塊，不寫字、不出現品牌）
  const sx=o.shelfX,sh=h-9;box(ctx,sx,2,32,sh,'#1E1008');
  const cols=['#4CAF50','#F08A2E','#E04A3A','#F2C14E','#3D7BE0','#9C6534','#2FB5A8'];
  const half=Math.floor(sh/2);
  for(let i=0;i<7;i++){ctx.fillStyle=cols[i%7];ctx.fillRect(sx+2+i*4,4,2,half-3);ctx.fillRect(sx+2+((i*5)%7)*4,4+half,2,half-3);ctx.fillStyle='#FFF1D6';ctx.fillRect(sx+2+i*4,4,1,1)}
  ctx.fillStyle=PAL.brass;ctx.fillRect(sx,2+half,32,1);ctx.fillRect(sx,1+sh,32,1);
  // 掛畫：原創黑桃＋紅心
  const ax=o.artX;box(ctx,ax,4,26,14,'#1E4A36');ctx.fillStyle=PAL.brass;ctx.fillRect(ax,4,26,1);ctx.fillRect(ax,17,26,1);
  ctx.fillStyle='#FFF1D6';ctx.fillRect(ax+6,7,3,1);ctx.fillRect(ax+5,8,5,2);ctx.fillRect(ax+4,10,7,2);ctx.fillRect(ax+7,12,1,2);ctx.fillRect(ax+6,14,3,1);
  ctx.fillStyle='#E04A3A';ctx.fillRect(ax+15,8,2,1);ctx.fillRect(ax+19,8,2,1);ctx.fillRect(ax+14,9,8,2);ctx.fillRect(ax+15,11,6,1);ctx.fillRect(ax+16,12,4,1);ctx.fillRect(ax+17,13,2,1);
  // 壁燈
  o.lamps.forEach(x=>{box(ctx,x,7,4,4,'#FFE08A');ctx.fillStyle='#FFF6C8';ctx.fillRect(x+1,8,2,1);ctx.fillStyle=PAL.brass;ctx.fillRect(x+1,12,2,3)});
  // 牆上的拱門（鎖住的「娛樂桌區」入口：紅色布簾拉上）
  if(o.arch){const a=o.arch;
    ctx.fillStyle=OUT;ctx.fillRect(a.x-3,0,a.w+6,h+1);
    ctx.fillStyle=PAL.brass;ctx.fillRect(a.x-2,1,a.w+4,2);ctx.fillRect(a.x-2,1,2,h);ctx.fillRect(a.x+a.w,1,2,h);
    for(let x=a.x;x<a.x+a.w;x++){const k=(x-a.x)%5;ctx.fillStyle=k===0?'#C0435A':k<3?'#8A2232':'#6E1A28';ctx.fillRect(x,3,1,h-2)}
    ctx.fillStyle=OUT;ctx.fillRect(a.x+(a.w>>1),3,1,h-2);
    ctx.fillStyle='#FFC23D';ctx.fillRect(a.x+3,h-12,3,2);ctx.fillRect(a.x+a.w-6,h-12,3,2); // 繫帶
    [a.x+2,a.x+a.w-4].forEach(x=>{box(ctx,x,h+1,2,9,PAL.brass,PAL.brassHi);box(ctx,x-1,h+10,4,2,'#3A2212')});
    ctx.fillStyle='#B5452E';ctx.fillRect(a.x+4,h+3,a.w-8,1);ctx.fillStyle='#7A2626';ctx.fillRect(a.x+4,h+4,a.w-8,1);
  }
}
function drawBar(ctx,t,x,y){ // 吧台（x,y = 檯面左上）＋吧台人員
  const bt={h:'#141018',s:'#F0B080',p:'#1E1A22',a:'#000',hair:'short',acc:'none',phase:5};
  drawRows(ctx,DEALER_ROWS(t!=null&&((t>>4)%3===0)),x+12,y-13,bt,13);
  box(ctx,x,y,195-x,4,'#B07040','#D08A48');box(ctx,x,y+4,195-x,10,PAL.chairWood);ctx.fillStyle=PAL.brass;ctx.fillRect(x,y+9,195-x,1);
  box(ctx,x+3,y-3,3,3,PAL.cup);ctx.fillStyle=PAL.tea;ctx.fillRect(x+3,y-3,3,1);
  box(ctx,x+24,y-4,2,4,'#4CAF50');
  [x+3,x+19].forEach(sx=>{box(ctx,sx,y+16,6,3,'#B5452E','#D9603E');ctx.fillStyle=OUT;ctx.fillRect(sx+2,y+20,2,3)}); // 高腳椅
}
function drawDesk(ctx,t,x,y,who){ // 接待櫃檯（候位登記）；who(ctx,x,y)：P11a 參觀好友的店時，櫃台後面換成好友的化身
  const st={h:'#6B3A1E',s:'#FFD3A8',c:'#2FB5A8',p:'#2E3448',a:'#000',hair:'long',acc:'none',habit:'chin',phase:9};
  if(who)who(ctx,x+10,y-12);else drawGuest(ctx,st,x+10,y-12,'front',t,13);
  box(ctx,x,y,195-x,4,'#B07040','#D08A48');box(ctx,x,y+4,195-x,10,PAL.chairWood);ctx.fillStyle=PAL.brass;ctx.fillRect(x,y+9,195-x,1);
  box(ctx,x+22,y-3,7,3,'#FFF1D6');ctx.fillStyle='#E04A3A';ctx.fillRect(x+22,y-3,1,3);
  box(ctx,x+3,y-5,3,5,'#FFC23D');
}
function drawPlant(ctx,x,y){
  ctx.fillStyle=OUT;ctx.fillRect(x-1,y-4,12,10);
  ctx.fillStyle='#2E7A3A';ctx.fillRect(x,y-3,10,8);ctx.fillStyle='#4CAF50';ctx.fillRect(x+2,y-3,3,3);ctx.fillRect(x+6,y,3,2);ctx.fillStyle='#1E5A2A';ctx.fillRect(x+1,y+3,8,2);
  box(ctx,x+1,y+5,8,7,'#B07040','#D08A48');ctx.fillStyle='#7A4A28';ctx.fillRect(x+1,y+10,8,2);
}
function drawQueue(ctx,x0,y,queue,t){ // 紅繩排隊線＋等位客人（背對鏡頭，看向店內）
  const x1=x0+queue.length*16+8;
  [x0,x1].forEach(x=>{box(ctx,x,y-6,2,10,PAL.brass,PAL.brassHi);box(ctx,x-1,y+4,4,2,'#3A2212')});
  ctx.fillStyle='#B5452E';ctx.fillRect(x0+2,y-4,x1-x0-2,1);ctx.fillStyle='#7A2626';ctx.fillRect(x0+2,y-3,x1-x0-2,1);
  queue.forEach((g,i)=>drawGuest(ctx,g,x0+5+i*16,y+(i%2),'back',t));
}
function drawDoorMat(ctx,x,H){box(ctx,x,H-8,40,8,'#3C2414');ctx.fillStyle='#7A4A28';for(let i=x+2;i<x+38;i+=4)ctx.fillRect(i,H-6,2,5)}
/* 鎖住的區域：施工圍板＋防塵布蓋著的桌子（讓玩家知道店會越開越大） */
function drawLockedZone(ctx,x,y,w,h){
  ctx.fillStyle='#3A332C';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='#463E35';for(let j=y+3;j<y+h;j+=7)for(let i=x+((j*3)%5);i<x+w;i+=9)ctx.fillRect(i,j,2,1);
  // 防塵布蓋著的桌子與椅子
  const tx=x+5,tw=w-9,ty=y+Math.round(h*.3),th=Math.round(h*.4);
  box(ctx,tx,ty,tw,th,'#D8CFC0','#EEE6D8');ctx.fillStyle='#B8AE9E';for(let j=ty+6;j<ty+th;j+=10)ctx.fillRect(tx+2,j,tw-4,1);ctx.fillRect(tx+(tw>>1),ty+2,1,th-4);
  for(let j=ty+4;j<ty+th-6;j+=14){box(ctx,tx-4,j,3,6,'#C8BEAE');box(ctx,tx+tw+1,j,3,6,'#C8BEAE')}
  // 施工圍板：上下警示條、左側木板
  const stripe=(yy)=>{for(let i=0;i<w;i++)for(let k=0;k<3;k++){ctx.fillStyle=((i+k)%6<3)?'#FFC23D':'#1E1612';ctx.fillRect(x+i,yy+k,1,1)}ctx.fillStyle=OUT;ctx.fillRect(x,yy-1,w,1);ctx.fillRect(x,yy+3,w,1)};
  for(let j=y;j<y+h;j+=10){box(ctx,x,j,4,9,'#C9A060','#E0BC7A')}
  stripe(y);stripe(y+h-4);
}
/* 地毯（娛樂桌區用不同地面，一看就是另一區） */
function drawCarpet(ctx,x,y,w,h){
  ctx.fillStyle='#22303A';ctx.fillRect(x,y,w,h);
  for(let j=y+4;j<y+h;j+=8)for(let i=x+4+((((j-y)/8)|0)%2)*4;i<x+w;i+=8){ctx.fillStyle='#4A2238';ctx.fillRect(i-1,j,3,1);ctx.fillRect(i,j-1,1,3);ctx.fillStyle='#D9A441';ctx.fillRect(i,j,1,1)}
}
function drawPartition(ctx,y,gapX,gapW,W){
  [[0,gapX],[gapX+gapW,W-gapX-gapW]].forEach(([x,w])=>{box(ctx,x,y,w,5,'#7A4A28','#9C6534');ctx.fillStyle=PAL.brass;ctx.fillRect(x,y+1,w,1)});
  [gapX-3,gapX+gapW].forEach(x=>{box(ctx,x,y-4,3,10,PAL.brass,PAL.brassHi)});
}
/* ---- 走動的人：照路線一格一格走（每格 1 邏輯像素），可以帶東西 ---- */
function buildPath(pts){const out=[];
  for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];
    for(let k=0;k<(a.w||0);k++)out.push({x:a.x,y:a.y,m:0,dir:a.face||'down',c:a.c});
    if(a.tp)continue;let x=a.x,y=a.y;
    while(x!==b.x){x+=Math.sign(b.x-x);out.push({x,y,m:1,dir:'side',c:a.c})}
    while(y!==b.y){const d=Math.sign(b.y-y);y+=d;out.push({x,y,m:1,dir:d<0?'up':'down',c:a.c})}}
  return out}
function drawWalker(ctx,wk,t){
  const st=wk.st||wk.path[((t||0)+wk.off)%wk.path.length];const g=wk.g;/* 遊戲裡的客人直接給目前位置 wk.st */const back=st.dir==='up';
  if(g.suit&&typeof SuitPx!=='undefined'){SuitPx.drawFig(ctx,g.suit,st.x,st.y,back?'back':'front',t,null,{walk:!!st.m});return}   // P13e 花色貴客走路
  let R=wk.staff?(back?clone(BASE_BACK):DEALER_ROWS(false)):clone(back?BASE_BACK:BASE_FRONT);
  if(wk.staff&&back){R[9]='..vvvvvvvv..';R[10]='.vvvvvvvvvv.';R[11]='.svvvvvvvvs.';R[12]='..vvvvvvvv..'}
  R=styleRows(R,g,back);
  const step=st.m&&((t||0)>>1)%2;if(step){R[13]=LEGS_WALK[0];R[14]=LEGS_WALK[1];R[15]=LEGS_WALK[2]}
  if(st.c==='cup'&&!back){setCh(R,11,10,'.');setCh(R,10,10,'u');setCh(R,9,10,'u');setCh(R,11,9,'s')}
  drawRows(ctx,R,st.x,st.y-(step?1:0),g);
  if(st.c==='tray'){box(ctx,st.x+8,st.y+7,8,1,'#C8C8D0');box(ctx,st.x+9,st.y+4,2,2,PAL.cup);box(ctx,st.x+13,st.y+4,2,2,'#F08A2E')}
}
function dealerOf(n){const r=rng(n);return{h:pick(r,['#141018','#2A1A12','#6B3A1E']),s:pick(r,SKINS),p:'#1E1A22',a:'#000',phase:n%16}}
function drawGlow(ctx,S,x,y,r,a){
  const gr=ctx.createRadialGradient(x*S,y*S,0,x*S,y*S,r*S);
  gr.addColorStop(0,`rgba(255,200,110,${a})`);gr.addColorStop(.5,`rgba(255,160,70,${a*.4})`);gr.addColorStop(1,'rgba(255,140,60,0)');
  ctx.fillStyle=gr;ctx.fillRect((x-r)*S,(y-r)*S,r*2*S,r*2*S);
}
const ICONS={
  coin:{p:{o:OUT,g:'#FFC23D',l:'#FFE08A',d:'#D98A1E'},r:['..ooooo..','.ollgggo.','olggdggdo','olgdddgdo','oggdddgdo','ogggdggdo','oggggggdo','.odddddo.','..ooooo..']},
  flame:{p:{o:OUT,r:'#FF5A2B',y:'#FFC23D',w:'#FFF1D6'},r:['...o....','..oro...','.orrro..','.oryro.o','orryyroo','oryywyro','orywwyro','.oyyyyo.']},
  moon:{p:{o:OUT,b:'#1E2840',m:'#FFE08A',s:'#FFF1D6'},r:['..ooooooo..','.obbbbbbbo.','obbbmmmbsbo','obbmmbbbbbo','obmmbbbbbbo','obmmbbbbbbo','obmmmbbbbbo','obbmmmmmbbo','obsbbbbbbbo','.obbbbbbbo.','..ooooooo..']},
  sun:{p:{o:OUT,b:'#3C2414',y:'#FFA62B',l:'#FFE08A',r:'#E04A3A'},r:['..ooooooo..','.obbbybbbo.','obybbbbbybo','obbbllybbbo','obblllyybbo','obbllyyybbo','orrrrrrrrro','obbbbbbbbbo','obbbbbbbbbo','.obbbbbbbo.','..ooooooo..']},
  table:{p:{o:OUT,w:'#7A4A28',f:'#1E7A4C',c:'#FFF1D6',h:'#35A86E'},r:['..oooooooooo..','.owwwwwwwwwwo.','owwffffffffwwo','owfhhffffffwwo','owffcoccoccfwo','owffcoccoccfwo','owwffffffffwwo','.owwwwwwwwwwo.','..oooooooooo..','..............','..............','..............','..............','..............']},
  lock:{p:{o:OUT,m:'#8A6E55',d:'#5A4636',k:'#2A1A10'},r:['....oooooo....','...om....mo...','...om....mo...','...om....mo...','..oooooooooo..','..ommmmmmmmo..','..ommmkkmmmo..','..ommmkkmmmo..','..ommmmkmmmo..','..oddddddddo..','..oooooooooo..','..............','..............','..............']},
  club:{p:{o:OUT,r:'#B5452E',w:'#E8CFA6',d:'#7A4A28',y:'#FFE08A'},r:['......oo......','....oorroo....','..oorrrrrroo..','.orrrrrrrrrro.','oooooooooooooo','.owwwwwwwwwwo.','.owyywwwwyywo.','.owyywoowyywo.','.owwwwoowwwwo.','.owwwwoowwwwo.','.oddddoodddo..','.oooooooooooo.','..............','..............']},
  chips:{p:{o:OUT,r:'#E04A3A',w:'#FFF1D6',b:'#3D7BE0',y:'#FFC23D'},r:['................','..oooooo........','.obbwbbwo.......','.oooooooo.......','.orrwrrwo.oooooo','.oooooooooyywyyo','.obbwbbwooooooo.','.ooooooooyywyyo.','.orrwrrwooooooo.','.oooooooorrwrro.','.orrwrrwooooooo.','.ooooooooobbwbbo','..........oooooo','................','................','................']},
  chair:{p:{o:OUT,w:'#9C6534',c:'#B5452E',h:'#D9603E',d:'#5E3820',g:'#7EE07A'},r:['............g...','...oooooooo.ggg.','...owwwwwwo..g..','...owhhhhwo.....','...owccccwo.....','...owccccwo.....','...owccccwo.....','..oooooooooo....','..owhhhhhhwo....','..owwwwwwwwo....','..oooooooooo....','...od....do.....','...od....do.....','...oo....oo.....','................','................']},
  dealer:{p:{o:OUT,h:'#141018',s:'#F0B080',e:'#1E1210',v:'#1E1A22',w:'#F5EBD8',r:'#D9483A'},r:['....oooooo......','...ohhhhhho.....','..ohhhhhhhho....','..ohsssssho.....','..ohseesesho....','..osssssssso....','...ossssso......','..ovwwrrwwvo....','.ovvwwwwwwvvo...','.ovvwwwwwwvvo...','.osvwwwwwwvso...','..ovvvvvvvvo....','..oooooooooo....','................','................','................']},
  tea:{p:{o:OUT,c:'#FFF1D6',t:'#C77B30',s:'#B39270',d:'#E8CFA6'},r:['....s...s.......','.....s...s......','....s...s.......','..ooooooooo.....','..otttttttoooo..','..occcccccoo.o..','..occcccccoo.o..','..occcccccoooo..','..odccccccoo....','...occccco......','....ooooo.......','..ooooooooooo...','..odddddddddo...','..ooooooooooo...','................','................']}
};
function paintIcon(cv,name){const I=ICONS[name];const c=cv.getContext('2d');c.clearRect(0,0,cv.width,cv.height);
  I.r.forEach((row,j)=>{for(let i=0;i<row.length;i++){const ch=row[i];if(ch==='.'||ch===' ')continue;c.fillStyle=I.p[ch]||OUT;c.fillRect(i,j,1,1)}})}
/* ===================== P4：12 種客人造型、段位徽章、事件與大底池用的小圖（design/mockup-p4.html） ===================== */
// 12 種客人的固定造型（膚色在遊戲裡會隨機換，其他特徵固定；美術規範 9-5）
const GUEST_LOOKS={
 clerk:{hair:'short',h:'#141018',s:'#F0B080',c:'#F5EBD8',n:'#3D7BE0',p:'#2E3448',z:'#7A4A28',acc:['tieLoose','briefcase']},
 student:{hair:'spiky',h:'#2A1A12',s:'#F0B080',c:'#E04A3A',y:'#FFF1D6',z:'#2E3448',p:'#1E2840',acc:['hoodie','headphones','backpack']},
 teacher:{hair:'short',h:'#D8D8DC',s:'#FFD3A8',c:'#F5EBD8',j:'#9C6534',p:'#5A5048',acc:['glasses','vest']},
 driver:{hair:'short',h:'#2A1A12',s:'#D48C5A',c:'#F2C14E',a:'#2E5E9E',z:'#C8C8D0',p:'#4A3626',acc:['cap','polo','thermos']},
 owl:{hair:'bob',h:'#9B59D0',s:'#FFD3A8',c:'#1E1A22',p:'#1E1A22',acc:['glasses']},
 mom:{hair:'curly',h:'#6B3A1E',s:'#F0B080',c:'#E86AA0',d:'#FFF1D6',z:'#B5452E',p:'#4A3626',acc:['floral','bag']},
 prof:{hair:'short',h:'#5A5A60',s:'#FFD3A8',c:'#F5EBD8',j:'#8A7656',d:'#6A5A40',n:'#5A2A2A',p:'#3E3226',acc:['suit','plaidJ','notebook','brow']},
 streamer:{hair:'twintails',h:'#E0B050',s:'#FFD3A8',c:'#FF7AB6',y:'#3D7BE0',z:'#A0A0A8',p:'#2E3448',acc:['stick']},
 pro:{hair:'buzz',h:'#C8C8D0',s:'#D48C5A',c:'#F5EBD8',j:'#1E1A22',p:'#1E1A22',acc:['leather','sunglasses','fullbeard']},
 tourist:{v2:true,fem:true,h:'#4A2A18',s:'#F0B080',c:'#2FB5A8',d:'#FFF1D6',a:'#E0C070',y:'#D9483A',p:'#3A4A6A',f:'#2A2A30',hair:'long',acc:['floral','strawhat','camera','earrings'],face:'smile'},   // P9：改成女生（企劃 37-1）
 techie:{hair:'short',h:'#141018',s:'#F0B080',c:'#5A6A7A',z:'#1E1A22',n:'#8FB4FF',p:'#1E2840',acc:['hoodPlain','watch','tablet']},
 // ---- P9：8 位新客人＋女生版外地觀光客（design/mockup-avatar.html v2；keepSkin：膚色固定）----
 auntie:{v2:true,fem:true,h:'#5A3A4A',s:'#F0B080',c:'#E86AA0',d:'#FFF1D6',p:'#4A3626',z:'#2FB5A8',f:'#9C9CA8',hair:'curly',acc:['floral','floralbag','keys'],face:'laugh'},
 ol:{v2:true,fem:true,h:'#2A1A12',s:'#FFD3A8',c:'#F5EBD8',j:'#2E3A5E',p:'#2E3448',n:'#D9483A',hair:'ponytail',acc:['blazer','lanyard'],face:'smile'},
 nurse:{v2:true,fem:true,h:'#4A2A18',s:'#FFD3A8',c:'#4FA89E',j:'#BFE0F5',p:'#4FA89E',z:'#D8C8A0',hair:'bun',acc:['labcoat','tired','tote'],face:'smile'},
 boss:{v2:true,h:'#2A1A12',s:'#F0B080',c:'#7A1E2E',d:'#4E1018',p:'#2A2A30',f:'#1E1A22',hair:'slick',acc:['belly','polo','bigchain','watch','carkey'],face:'laugh',bling:true},
 heir:{v2:true,h:'#8A5530',s:'#FFD3A8',c:'#1E1A22',j:'#F5F0E6',y:'#1E1A22',p:'#3A4A6A',hair:'sidepart',acc:['bomber','shadesup','redkey'],face:'smug'},
 shark:{v2:true,h:'#2A1A12',s:'#D48C5A',c:'#3A4050',a:'#1E1A22',p:'#2A2A30',f:'#D9483A',hair:'short',acc:['hoodie','caplow','neckphones'],face:'poker'},
 madam:{v2:true,fem:true,h:'#2A1A12',s:'#FFE0C4',c:'#8A2232',j:'#EDE4D6',d:'#C8BCAA',z:'#C8303A',p:'#5A1420',l:'#C0303A',hair:'updo',acc:['stole','pearl','clutch'],face:'smile'},
 spade:{v2:true,fem:true,keepSkin:true,h:'#141018',s:'#F5E0D0',c:'#2A2030',d:'#4A3A58',a:'#141018',y:'#6A3A8A',l:'#C0303A',hair:'long',acc:['widehat','gown','gloves','spadepin'],face:'poker'},
 tycoon:{hair:'slick',h:'#4A4A50',s:'#F0B080',c:'#F5EBD8',j:'#1E1A22',n:'#8A2232',p:'#1E1A22',acc:['suit','goldglasses','teacup']}};
// 某類客人的長相（seed 決定膚色、小動作、相位）；路人（typeId＝'npc:底子'）改用 npcLook，pc＝情侶共用的上衣色
const isNpcId=id=>typeof id==='string'&&id.indexOf('npc:')===0;
// 無名大戶 'anon:原大戶id'：用路人底子（依 seed 挑一種單人底子），不用該大戶的招牌造型（避免看起來像兩個陳董）
const isAnonId=id=>typeof id==='string'&&id.indexOf('anon:')===0;
const ANON_BASES=()=>Object.keys(NPC_LOOKS).filter(k=>!/couple/.test(k));
function typedLook(typeId,seed,pc){if(isNpcId(typeId))return npcLook(typeId.slice(4),seed,pc);
  if(isAnonId(typeId)){const B=ANON_BASES();return npcLook(B[Math.abs(Math.floor(seed||0))%B.length],seed,pc);}const base=GUEST_LOOKS[typeId];if(!base)return makeGuest(seed);const r=rng(seed*7919+13);
  return Object.assign({},base,{s:base.keepSkin?base.s:pick(r,SKINS),habit:pick(r,['tea','chips','cards','chin']),phase:Math.floor(r()*40)})}
// 這個客人種類有固定造型嗎（圖鑑客人或路人）
const hasLook=id=>!!id&&(isNpcId(id)?!!NPC_LOOKS[id.slice(4)]:isAnonId(id)?true:!!GUEST_LOOKS[id]);

/* ===================== 路人客人 24 種底子（美術規範 20-1～20-2；design/mockup-npc.html）=====================
   規則：上衣只用路人色盤、配件最多 1 個、沒有表情臉、不用圖鑑角色的招牌配件。遊戲規則（權重、身分名）在 CONFIG_NPC */
const NPC_PAL={
  tops:['#6A7A8A','#B8A07A','#7A8A4A','#C8909A','#E0D8C8','#4A4A52','#A85A48','#2E3A5A','#C8A048','#A8A8B0','#3E5A4A','#8AA4C0'],
  pants:['#2E3448','#3A4A6A','#4A3626','#5A5048','#1E1A22','#8A7A60'],
  hairYoung:['#141018','#2A1A12','#4A2A18','#6B3A1E','#8A5530'],hairOld:['#A0A0A8','#C8C8D0','#5A5A60','#D8D8DC'],hairForeign:['#E8C060','#C89048','#A8402A'],
  skin:['#FFE0C4','#FFD3A8','#F0B080','#D48C5A','#9C5E38'],skinLight:['#FFE0C4','#FFD3A8','#F5C8A8'],skinSun:['#F0B080','#D48C5A','#9C5E38'],
  cap:['#5A6A7A','#3E5A4A','#B8A07A','#4A4A52','#E0D8C8','#A85A48'],helmet:['#E0D8C8','#4A4A52','#A85A48','#6A8AB0','#C8A048'],
  band:['#E0D8C8','#A85A48','#8AA4C0','#4A4A52'],mask:['#F0ECE4','#BFE0F5','#4A4A52'],tote:['#D8C8A0','#7A8A4A','#A85A48'],
  darkTops:['#4A4A52','#2E3A5A','#A85A48','#3E5A4A'],lightShirt:['#E0D8C8','#8AA4C0','#A8A8B0','#C8909A'],hairTie:['#4A4A52','#A85A48','#2E3A5A']};
const NP=NPC_PAL;
// sx 性別、hair 可抽的髮型、hp 髮色池、sk 膚色池、top 上衣款、tops 上衣色池（沒寫＝路人色盤全部）、acc／np 唯一配件、body 身形
const NPC_LOOKS={
 m_student:{sx:'m',hair:['short','sidepart'],top:'tee',body:'B'},
 m_office:{sx:'m',hair:['sidepart','short'],top:'shirt',tops:NP.lightShirt},
 m_worker:{sx:'m',hair:['buzz'],sk:NP.skinSun,top:'tee',tops:['#7A8A4A','#4A4A52','#A85A48','#6A7A8A'],np:['towel']},
 m_rider:{sx:'m',hair:['short'],top:'jacket',np:['helmet']},
 m_uncle:{sx:'m',hair:['bald'],hp:NP.hairOld,top:'polo',tops:['#E0D8C8','#8AA4C0','#A8A8B0','#B8A07A']},
 m_jog:{sx:'m',hair:['short'],top:'tee',np:['sweatband']},
 m_club:{sx:'m',hair:['slick','sidepart'],top:'jacket',tops:NP.darkTops,acc:['stud']},
 m_pack:{sx:'m',hair:['curly','short'],hp:NP.hairForeign,sk:NP.skinLight,top:'tee',acc:['cap']},
 m_mask:{sx:'m',hair:['short','sidepart'],top:'sweater',np:['mask']},
 m_couple:{sx:'m',hair:['sidepart','short'],top:'tee'},
 m_gamer:{sx:'m',hair:['bangs'],top:'tee',acc:['glasses'],body:'B'},
 m_fisher:{sx:'m',hair:['short','buzz'],hp:NP.hairOld,sk:NP.skinSun,top:'shirt',acc:['cap']},
 f_student:{sx:'f',hair:['long'],top:'sweater',body:'B'},
 f_office:{sx:'f',hair:['bob'],top:'shirt',tops:NP.lightShirt},
 f_mom:{sx:'f',hair:['wavy','long'],top:'tee',acc:['tote']},
 f_granny:{sx:'f',hair:['curly'],hp:NP.hairOld,top:'sweater',tops:['#A85A48','#3E5A4A','#B8A07A','#C8909A']},
 f_sport:{sx:'f',hair:['highpony'],top:'tee',np:['sweatband']},
 f_club:{sx:'f',hair:['long','wavy'],top:'tee',tops:NP.darkTops,acc:['earrings']},
 f_couple:{sx:'f',hair:['braid','bob'],top:'tee'},
 f_pack:{sx:'f',hair:['long','braid'],hp:NP.hairForeign,sk:NP.skinLight,top:'jacket',acc:['cap']},
 f_rider:{sx:'f',hair:['ponytail'],top:'jacket',np:['helmet']},
 f_auntie:{sx:'f',hair:['short'],hp:['#5A5A60','#4A2A18','#A0A0A8'],top:'polo',acc:['glasses']},
 f_vendor:{sx:'f',hair:['bun'],top:'tee',np:['mask']},
 f_arty:{sx:'f',hair:['bangs'],top:'shirt',acc:['glasses'],body:'B'}};
// 一位路人的長相：seed 決定髮型、髮色、膚色、上衣色、褲色、帽色、小動作、相位；pairColor＝情侶共用的上衣色
function npcLook(id,seed,pairColor){const b=NPC_LOOKS[id];if(!b)return makeGuest(seed);const r=rng((Number(seed)||0)*7919+13),pk=a=>pick(r,a);
  const g={v2:true,fem:b.sx==='f',hair:pk(b.hair),h:pk(b.hp||NP.hairYoung),s:pk(b.sk||NP.skin),top:b.top,c:pk(b.tops||NP.tops),p:pk(NP.pants),
    acc:(b.acc||[]).slice(),np:(b.np||[]).slice(),body:b.body,habit:pk(['tea','chips','cards','chin']),phase:Math.floor(r()*40),npc:id};
  if(pairColor&&/^#[0-9A-Fa-f]{6}$/.test(pairColor))g.c=pairColor;
  if(g.acc.includes('tote'))g.z=pk(NP.tote);
  if(g.acc.includes('cap'))g.a=pk(NP.cap);
  if(g.np.includes('helmet')){g.a=pk(NP.helmet);g.f='#2A2A30'}
  if(g.np.includes('sweatband'))g.y=pk(NP.band);
  if(g.np.includes('mask'))g.n=pk(NP.mask);
  if(g.hair==='highpony'||g.hair==='ponytail'||g.hair==='braid')g.y=g.y||pk(NP.hairTie);   // 髮圈不用亮色
  return g}

/* ---- 小圖：驚嘆號、閃光、金幣、愛心、撲克大牌、問號泡泡 ---- */
const ALERT=['.oooooo.','oyyyyyyo','oyyrryyo','oyyrryyo','oyyrryyo','oyyyyyyo','oyyrryyo','oyyyyyyo','.oooooo.','..oo....','..o.....'];
function drawAlert(ctx,x,y,t){const b=(t!=null&&((t>>1)%4<2))?-2:0;
  ALERT.forEach((row,j)=>{for(let i=0;i<8;i++){const ch=row[i];if(ch==='.')continue;ctx.fillStyle=ch==='o'?OUT:ch==='y'?'#FFC23D':'#D9483A';ctx.fillRect(x+i,y+j+b,1,1)}})}
function drawExcl(ctx,x,y){ctx.fillStyle=OUT;ctx.fillRect(x-1,y-1,5,8);ctx.fillStyle='#FFF1D6';ctx.fillRect(x,y,3,6);ctx.fillStyle='#D9483A';ctx.fillRect(x+1,y+1,1,2);ctx.fillRect(x+1,y+4,1,1)}
function drawSpark(ctx,x,y,big){ctx.fillStyle='#FFE08A';ctx.fillRect(x,y-1,1,3);ctx.fillRect(x-1,y,3,1);if(big){ctx.fillRect(x,y-2,1,5);ctx.fillRect(x-2,y,5,1);ctx.fillStyle='#FFF6C8';ctx.fillRect(x,y,1,1)}}
function drawCoinPx(ctx,x,y,f){ctx.fillStyle=OUT;ctx.fillRect(x+1,y,3,5);ctx.fillRect(x,y+1,5,3);ctx.fillStyle=f?'#D98A1E':'#FFC23D';ctx.fillRect(x+1,y+1,3,3);if(!f){ctx.fillStyle='#FFE08A';ctx.fillRect(x+1,y+1,1,1)}}
const HEART=['.oo.oo.','orrorro','orwrrro','orrrrro','.orrro.','..oro..','...o...'];
// 場務經理「蘇經理」點陣（美術規範第 23-1 節）：16×18，1px 外框 #160D08 自動補。半身＝canvas 高 14（只畫前 14 列）
const MGR_PAL={h:'#4A2A1C',H:'#8A5A3C',s:'#FFD3A8',e:'#1E1210',b:'#F08A7A',m:'#C0504A',n:'#2F4F92',N:'#4A70BE',d:'#1E3466',w:'#F5EBD8',g:'#FFD77A',G:'#D9A441',T:'#8A94A6',t:'#BFEAF5',l:'#4A90B8',k:'#1E1612'};
const MGR_ROWS=['................','.....hhhhhh.....','....hHHHhhhh....','...hHHhhhhhhh...','...hhhhhhhhhh...','...hhhhsssssh...','...hssessessh...','...hssessessh...','...hsbsmmsbsh...','...hh.ssss.hh...','....nnwwwwnn....','...nnNnwwnNnn...','...nggNwwTTTTT..','...nGGnnnTttlT..','...snnnnsTlttT..','....ddddsTttlT..','....dd.d.TTTTT..','....kk..kk......'];
function paintMgr(cv){
  const c=cv.getContext('2d'),W=16,H=cv.height;c.clearRect(0,0,W,H);
  const f=(x,y)=>x>=0&&x<W&&y>=0&&y<18&&MGR_ROWS[y][x]!=='.';
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(f(x,y))c.fillStyle=MGR_PAL[MGR_ROWS[y][x]];
    else if(f(x-1,y)||f(x+1,y)||f(x,y-1)||f(x,y+1))c.fillStyle=OUT;
    else continue;
    c.fillRect(x,y,1,1);
  }
  cv.dataset.painted='1';
}
function drawHeart(ctx,x,y){HEART.forEach((row,j)=>{for(let i=0;i<7;i++){const ch=row[i];if(ch==='.')continue;ctx.fillStyle=ch==='o'?OUT:ch==='w'?'#FFB0A8':'#E04A3A';ctx.fillRect(x+i,y+j,1,1)}})}
const GLYPH={'1':['.x.','xx.','.x.','.x.','xxx'],'0':['xxx','x.x','x.x','x.x','xxx'],J:['..x','..x','..x','x.x','.x.'],Q:['xxx','x.x','x.x','xxx','..x'],K:['x.x','x.x','xx.','x.x','x.x'],A:['.x.','x.x','xxx','x.x','x.x']};
const SPADE=['...x...','..xxx..','.xxxxx.','xxxxxxx','xxxxxxx','.x.x.x.','...x...'];
function drawBigCard(ctx,x,y,rank,face){ // 18×24，含金框
  ctx.fillStyle='#FFC23D';ctx.fillRect(x-1,y-1,20,26);ctx.fillStyle=OUT;ctx.fillRect(x,y,18,24);
  if(!face){ctx.fillStyle=PAL.cardBack;ctx.fillRect(x+1,y+1,16,22);ctx.fillStyle='#F08A7A';for(let j=3;j<22;j+=4)for(let i=3;i<16;i+=4)ctx.fillRect(x+i,y+j,2,2);return}
  ctx.fillStyle=PAL.card;ctx.fillRect(x+1,y+1,16,22);ctx.fillStyle='#E8CFA6';ctx.fillRect(x+1,y+22,16,1);
  ctx.fillStyle='#1E1210';let cx=x+2;rank.split('').forEach(ch=>{GLYPH[ch].forEach((row,j)=>{for(let i=0;i<3;i++)if(row[i]==='x')ctx.fillRect(cx+i,y+2+j,1,1)});cx+=4});
  SPADE.forEach((row,j)=>{for(let i=0;i<7;i++)if(row[i]==='x')ctx.fillRect(x+6+i,y+10+j,1,1)});
}
function drawBubbleQ(c,x,y){c.fillStyle=OUT;c.fillRect(x,y-1,8,9);c.fillRect(x-1,y,10,7);c.fillStyle='#FFF1D6';c.fillRect(x,y,8,7);
  c.fillStyle='#55331C';c.fillRect(x+3,y+1,2,1);c.fillRect(x+5,y+2,1,1);c.fillRect(x+4,y+3,1,1);c.fillRect(x+4,y+5,1,1)}
function chipPile(c,x,y,n,col){for(let i=0;i<n;i++){c.fillStyle=OUT;c.fillRect(x-1,y-i*2-1,7,3);c.fillStyle=col;c.fillRect(x,y-i*2,5,1);c.fillStyle='#FFF1D6';c.fillRect(x+1,y-i*2,1,1)}}

/* ---- 名氣段位徽章 12×12：木 → 銅 → 銀 → 金 → 金框紫寶石 → 黑金紅寶石（P13g 段位 6，老闆選方案 A；美術規範第 19 節）----
   c＝寶石中心色（沒給就用 l）；x＝額外補格 [[x,y,色], …]。之後段位 7～9 只要在清單後面加一列（寶石換祖母綠／藍寶石／鑽石）
   清單沒有的段位 → 退回用最後一枚（不報錯、不空白） */
const BADGE=['.oooooooooo.','olbbbbbbbbdo','olbbbggbbbdo','olbbgllgbbdo','olbbgllgbbdo','olbbbggbbbdo','olbbbbbbbbdo','.olbbbbbbdo.','.olbbbbbbdo.','..olbbbbdo..','...oddddo...','....oooo....'];
const BADGE_TIERS=[
  {b:'#9C6534',l:'#D08A48',d:'#5E3820',g:'#E8CFA6'},
  {b:'#C77B30',l:'#F0A860',d:'#7A4A1E',g:'#FFF1D6'},
  {b:'#A8B0BC',l:'#E8EEF6',d:'#5A6270',g:'#3D7BE0'},
  {b:'#FFC23D',l:'#FFE08A',d:'#D98A1E',g:'#E04A3A'},
  {b:'#FFC23D',l:'#FFF6C8',d:'#8A4E12',g:'#9B59D0',x:[[2,2,'#FFF6C8'],[9,2,'#FFF6C8']]},
  {b:'#26202C',l:'#FFD66B',d:'#9A6A1A',g:'#E0304A',c:'#FF9AAA',x:[[2,2,'#FFF6C8'],[9,2,'#FFF6C8'],[3,8,'#FFC23D'],[4,8,'#FFC23D'],[5,8,'#FFC23D'],[6,8,'#FFC23D'],[7,8,'#FFC23D'],[8,8,'#FFC23D']]}];
function paintBadge(cv,tier){const P=BADGE_TIERS[Math.max(0,Math.min(BADGE_TIERS.length-1,tier|0))];const c=cv.getContext('2d');c.clearRect(0,0,cv.width,cv.height);
  BADGE.forEach((row,j)=>{for(let i=0;i<12;i++){const ch=row[i];if(ch==='.')continue;let col=ch==='o'?OUT:P[ch];if(ch==='l'&&(j===3||j===4)&&i>3&&i<8)col=P.c||P.l;c.fillStyle=col;c.fillRect(i,j,1,1)}});
  (P.x||[]).forEach(([x,y,col])=>{c.fillStyle=col;c.fillRect(x,y,1,1)})}

/* ---- 段位 5：店門口金色招牌；圖鑑全收錄：牆上名人牆 ---- */
function drawGoldSign(ctx,x,y){box(ctx,x,y,30,9,'#FFC23D','#FFF6C8');ctx.fillStyle='#D98A1E';ctx.fillRect(x,y+8,30,1);
  ctx.fillStyle='#8A4E12';[[13,2],[12,3],[13,3],[14,3],[11,4],[12,4],[13,4],[14,4],[15,4],[13,5],[13,6]].forEach(([i,j])=>ctx.fillRect(x+i+1,y+j,1,1));
  ctx.fillStyle='#FFF6C8';ctx.fillRect(x+3,y+3,1,1);ctx.fillRect(x+26,y+3,1,1)}
function drawFameWall(ctx,x,y){box(ctx,x,y,26,14,'#3C2414');ctx.fillStyle='#FFC23D';ctx.fillRect(x,y,26,1);ctx.fillRect(x,y+13,26,1);ctx.fillRect(x,y,1,14);ctx.fillRect(x+25,y,1,14);
  ['#F2C14E','#E04A3A','#9B59D0','#2FB5A8'].forEach((c,k)=>{const fx=x+2+k*6;ctx.fillStyle=OUT;ctx.fillRect(fx,y+3,5,8);ctx.fillStyle='#FFD3A8';ctx.fillRect(fx+1,y+4,3,3);ctx.fillStyle=c;ctx.fillRect(fx+1,y+7,3,3)})}

// 界面整理（美術規範 28-6）：設定齒輪、客人圖鑑、營業數據、店貓（還沒收編時「去找牠」那一列用）
ICONS.gear={p:{o:OUT,l:'#F0F4FA',g:'#C8D0DC',d:'#8A94A6'},r:['.....oooo.....','..oo.ollo.oo..','.oggooggooggo.','.olggggggggdo.','..ogggggggdo..','ooogggoogggooo','olgggoooogggdo','olgggoooogggdo','ooogggoogggooo','..ogggggggdo..','.oggggggggddo.','.oddooggooddo.','..oo.oddo.oo..','.....oooo.....']};
ICONS.book={p:{o:OUT,b:'#3D7BE0',y:'#FFC23D',c:'#FFF1D6',h:'#4A2A1C',s:'#F0B080',r:'#D9483A'},r:['.oooooooooooo.','obbbbbbbbbbbbo','oybcccccccccbo','obbcchhhhhccbo','oybcchssshccbo','obbccsssssccbo','oybccsososccbo','obbccsssssccbo','oybcccrrrcccbo','obbccrrrrrccbo','oybcccccccccbo','obbbbbbbbbbbbo','.oooooooooooo.','..............']};
ICONS.bars={p:{o:OUT,g:'#4CAF50',y:'#FFC23D',r:'#E04A3A',w:'#A86A36'},r:['..............','..........oooo','..........oggo','.....oooo.oggo','.....oyyo.oggo','.....oyyo.oggo','oooo.oyyo.oggo','orro.oyyo.oggo','orro.oyyo.oggo','orro.oyyo.oggo','oooooooooooooo','owwwwwwwwwwwwo','oooooooooooooo','..............']};
ICONS.cat={p:{o:OUT,a:'#F0A050',d:'#C87430',w:'#FFF1D6',p:'#E88A8A'},r:['..............','..oo......oo..','.oaao....oaao.','.oapaooooapao.','.oaaadaadaaao.','oaaaadaadaaaao','oaaaaaaaaaaaao','oaaoaaaaaaoaao','oaaoaaaaaaoaao','oaaaawppwaaaao','odaawwwwwwaado','.oaaawwwwaaao.','..oooooooooo..','..............']};
ICONS.env={p:{o:OUT,w:'#FFF1D6',d:'#C9A060',r:'#D9483A'},r:['oooooooooooooo','odwwwwwwwwwwdo','owdwwwwwwwwdwo','owwdwwwwwwdwwo','owwwdwwwwdwwwo','owwwwdrrdwwwwo','owwwwwrrwwwwwo','owwwwwwwwwwwwo','owwwwwwwwwwwwo','owwwwwwwwwwwwo','oooooooooooooo']};
  return {OUT,PAL,SKINS,HAIRS,SHIRTS,PANTS,HATS,BASE_FRONT,BASE_BACK,LEGS_WALK,setCh,clone,styleRows,poseRows,rng,pick,makeGuest,drawRows,drawGuest,DEALER_ROWS,fillEllipse,strokeEllipse,box,GAME,T,SEATS,edgeY,seatHead,drawChairBack,drawBubble,drawPatience,drawRug,drawTable,drawFloor,drawWall,drawBar,drawDesk,drawPlant,drawQueue,drawDoorMat,drawLockedZone,buildPath,drawWalker,dealerOf,drawGlow,ICONS,paintIcon,shade,styleRowsV2,DEALER_LOOKS,dealerLook,tempDealerLook,drawSpadeAura,drawSpadeCard,
    has,cheerRows,GUEST_LOOKS,typedLook,hasLook,isNpcId,NPC_LOOKS,NPC_PAL,npcLook,drawAlert,drawExcl,drawSpark,drawCoinPx,drawHeart,paintMgr,MGR_ROWS,drawBigCard,drawBubbleQ,chipPile,paintBadge,BADGE_TIERS,drawGoldSign,drawFameWall,drawCarpet,drawPartition};
})();
