{
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.closest('.pic'))t.remove()},true);
const STYLES=['Pop','Rock','Variété française','Rap','R&B / Soul','Disco / Funk','Électro','Metal','Reggae','Crooner','Jazz','Comédie musicale / Film','Country','Autre'];
const DIFF={1:'Facile',2:'Moyen',3:'Difficile'};
const ERAS=[['','Toutes'],['old','Avant 1970'],['1970','Années 70'],['1980','Années 80'],['1990','Années 90'],['2000','Années 2000'],['2010','Années 2010'],['2020','Années 2020']];
const $=s=>document.querySelector(s);
const prefersReduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const tvUi=()=>document.documentElement.classList.contains('tv');
const pcTwo=()=>!tvUi()&&matchMedia('(min-width:1024px) and (pointer:fine)').matches;
function syncPcClass(){document.documentElement.classList.toggle('pc2',pcTwo())}
syncPcClass();
addEventListener('resize',()=>{syncPcClass();if(typeof paneSync==='function')paneSync();onProfResize();if(typeof placeSndbar==='function')placeSndbar();if(typeof fitSetSummary==='function')fitSetSummary()});
try{matchMedia('(min-width:1024px) and (pointer:fine)').addEventListener('change',()=>{syncPcClass();if(typeof paneSync==='function')paneSync();onProfResize()})}catch(e){}
/* change le contenu de l'écran du tirage (les transitions CSS font apparaître le nouveau contenu en fondu) */
function phaseSwap(sc,cls,html){sc.className=cls;sc.innerHTML=html}
function setScreen(sc,cls,html){
  if(sc.innerHTML===html){sc.className=cls;return false}
  phaseSwap(sc,cls,html);return true;
}
var sheetCloseT=null,nvCloseT=null,playerCloseT=null,profPc=null;
function onProfResize(){
  if(typeof renderProf!=='function'||typeof profState==='undefined'||!$('#prof-side'))return;
  const now=pcTwo()&&!tvUi();
  if(profPc!==null&&now!==profPc)syncProfMode(now);
  profPc=now;renderProf();
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let filterFor='T',filterOpen='',sheetReturn='',songs={},justDrawn=false,pendingArt='',found=[],audio=null,playing='',gBtTimer=null,pvGen=0;
const GENRES=[[/variét|chanson fran|french pop/i,'Variété française'],[/hip.?hop|rap/i,'Rap'],[/r&b|soul/i,'R&B / Soul'],[/disco|funk/i,'Disco / Funk'],[/dance|electro|électro|house|techno/i,'Électro'],[/metal/i,'Metal'],[/reggae/i,'Reggae'],[/vocal|standards|easy listening|crooner/i,'Crooner'],[/jazz|blues/i,'Jazz'],[/soundtrack|bande originale|musical|comédie|cinéma|film/i,'Comédie musicale / Film'],[/country/i,'Country'],[/rock|alternati|punk|grunge|indie/i,'Rock'],[/pop|k-pop/i,'Pop']];
function mapGenre(g){if(!g)return'';const m=GENRES.find(x=>x[0].test(g));return m?m[1]:'Autre'}
function safeImg(u){return typeof u==='string'&&/^https:\/\/([a-z0-9.-]+\.mzstatic\.com|(cdn-images|e-cdns-images)\.dzcdn\.net)\//i.test(u)?u:''}
function bigArt(u){return safeImg(u).replace(/\/\d+x\d+bb\./,'/300x300bb.')}
/* une seule file pour iTunes (1 appel toutes les 3,1 s), par priorité : 0 = recherche tapée par l'utilisateur, 1 = normal, 2 = tubes du karaoké */
let itQ=[],itRunning=false,itLast=0;
function itunes(term,limit,attr,prio){return new Promise((res,rej)=>{itQ.push({term,limit,attr,prio:prio===undefined?1:prio,res,rej});itQ.sort((a,b)=>a.prio-b.prio);itPump()})}
async function itPump(){if(itRunning)return;itRunning=true;while(itQ.length){const j=itQ.shift();const w=itLast+3100-Date.now();if(w>0)await new Promise(r=>setTimeout(r,w));itLast=Date.now();try{j.res(await itunesRaw(j.term,j.limit,j.attr))}catch(e){j.rej(e)}}itRunning=false}
function itunesRaw(term,limit,attr){return new Promise((res,rej)=>{
  const cb='itcb'+Date.now()+Math.floor(Math.random()*1e5),s=document.createElement('script');
  const done=()=>{clearTimeout(t);try{delete window[cb]}catch(e){window[cb]=undefined}s.remove()};
  const t=setTimeout(()=>{done();rej(new Error('timeout'))},10000);
  window[cb]=d=>{done();res(d&&Array.isArray(d.results)?d.results:[])};
  s.onerror=()=>{done();rej(new Error('network'))};
  s.src='https://itunes.apple.com/search?media=music&entity=song&country=fr&limit='+(limit||12)+'&term='+encodeURIComponent(term)+(attr?'&attribute='+attr:'')+'&callback='+cb;
  document.head.appendChild(s);
})}
function fromItunes(r){return{title:String(r.trackName||''),artist:String(r.artistName||''),year:parseInt(String(r.releaseDate||'').slice(0,4),10)||null,style:mapGenre(r.primaryGenreName),art:bigArt(r.artworkUrl100),preview:typeof r.previewUrl==='string'&&/^https:\/\//.test(r.previewUrl)?r.previewUrl:''}}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fT={mood:'roue',style:'',diff:'',era:'',lang:'',fav:false},fC={mood:'',style:'',diff:'',era:'',lang:'',q:'',sort:'title'};
try{const so=localStorage.getItem('karaoke-sort');if(so==='artist'||so==='sung'||so==='recent')fC.sort=so}catch(e){}
if(fC.mood==='none')fC.mood='';if(fT.mood==='none')fT.mood='roue';
const MOODL={festif:'Ça danse',energie:'Ça envoie',doux:'Émotion'};
const cmp=(x,y)=>x.localeCompare(y,'fr',{sensitivity:'base',numeric:true});
const LANG={fr:'Français',en:'Anglais',es:'Espagnol',it:'Italien',de:'Allemand',pt:'Portugais',other:'Autre'};
const STOP={
 fr:"le la les de des du et je tu il elle on nous vous un une est pas qui que dans pour mon ma mes ton ta tes sur au aux ce cette sans avec quand plus tout tous toi moi mais où amour coeur cœur vie nuit jour encore jamais toujours rien fait faire comme belle bonne bon petit ciel",
 en:"the you i me my a an of in on and is it be your love we to for with all what when this that don't i'm it's can't won't baby night girl boy heart time away like just never let get got go up down out over still look face eyes rain dream young",
 es:"el los las mi y amor corazón corazon te por vida noche quiero eres tus sin como poco tocando bésame besame cambiaré contigo siempre baila bailando mujer amigo nada todo nunca ahora besos",
 it:"il che di non mi ti sei amore per ci della vita sono gli una anima sempre cielo più dici stai bene voglio mamme amori ancora tutto cuore notte sole mare bella ciao io lei noi voi questo",
 de:"der die das und ich du nicht ein eine mein dich mich liebe ist wir",
 pt:"o os eu você voce não nao meu minha coração saudade"};
const STOPSET=Object.fromEntries(Object.entries(STOP).map(([k,v])=>[k,new Set(v.split(' '))]));
// mots communs à plusieurs langues : jamais comptés pour aucune
const AMBIG=new Set(['la','de','que','un','una','tu','te','me','mi','se','no','el','a']);
const FR_CHAR=/[éêâîôûçëïœ]/,FR_SUFFIX=/(?:ée?s?|er|ez|ons?|aient?|ais|ait|ions|iez|ment|tion|sion|oire|aire|ance|ence|eux|aux|eau|elle|ette|ique|able|ible|isme|iste|eur|euse)$/;
const FR_END_WORDS=new Set(['à','où','là','déjà','delà','deçà','voilà','holà']);
function frAccentWord(w){return FR_CHAR.test(w)||(w.length>1&&/è/.test(w)&&!/è$/.test(w))}
// renvoie {l, sc, margin} : l n'est rempli que si un gagnant strict existe (au moins faible) ; clair = sc ≥ 2 et marge ≥ 2
function guessTitleLangStrong(t){
  t=String(t||'').toLowerCase();
  if(/[şğı]/.test(t))return{l:'other',sc:2,margin:2};
  const sc={fr:0,en:0,es:0,it:0,de:0,pt:0};
  if(/[áíóúñ¿¡]/.test(t))sc.es+=2;if(/[ãõ]/.test(t))sc.pt+=2;if(/[äöüß]/.test(t))sc.de+=2;
  // élision française seulement devant un mot français ; devant un mot italien elle compte pour l'italien ; jamais c'mon
  const re=/(^|[\s(])(l|d|j|qu|c|m|t|s|n)['’]([\p{L}][\p{L}’'-]*)/gu;
  for(const m of t.matchAll(re)){
    const pre=m[2],w=m[3].toLowerCase();
    if(pre==='c'&&w==='mon')continue;
    if(AMBIG.has(w))continue;
    if(STOPSET.it.has(w))sc.it+=2;
    else if(STOPSET.fr.has(w)||frAccentWord(w)||FR_SUFFIX.test(w))sc.fr+=2;
  }
  if(/\b\w+'(s|t|re|ll|ve|m|d)\b/.test(t))sc.en+=2;
  let frAcc=false;
  for(const raw of t.split(/[^\p{L}'’]+/u).filter(Boolean)){
    const x=raw.replace('’',"'");
    // accents italiens : « è » seul, mot finissant par à/è/ù/ò/ì (sauf mots français connus), ou ò/ì intérieur
    if(x==='è')sc.it+=2;
    else if(/[àèùòì]$/.test(x)&&!FR_END_WORDS.has(x))sc.it+=2;
    else if(/[òì]/.test(x))sc.it+=2;
    // accent français typique (+1 une fois), sauf dans un mot espagnol/italien reconnu (ex. bésame) ; è intérieur compte français
    if(frAccentWord(x)&&!STOPSET.es.has(x)&&!STOPSET.it.has(x))frAcc=true;
    if(AMBIG.has(x))continue;
    for(const k in STOPSET)if(STOPSET[k].has(x))sc[k]++;
  }
  if(frAcc)sc.fr+=1;
  const r=Object.entries(sc).sort((a,b)=>b[1]-a[1]),margin=r[0][1]-r[1][1];
  const l=r[0][1]>=1&&margin>=1?r[0][0]:'';
  return{l,sc:r[0][1],margin};
}
function guessTitleLang(t){return guessTitleLangStrong(t).l}
function titleClearLang(t){const g=guessTitleLangStrong(t);return g.l&&g.sc>=2&&g.margin>=2?g.l:''}
// en revue, ne compter que les langues choisies à la main et celles des titres clairs du même artiste
function artistLang(artist,exceptId,review){
  const a=norm(artist);if(!a)return'';const c={};
  for(const [id,s] of Object.entries(songs)){
    if(id===exceptId||!s.lang||norm(s.artist)!==a)continue;
    if(review&&s.langAuto!==false&&!titleClearLang(s.title))continue;
    c[s.lang]=(c[s.lang]||0)+(s.langAuto?1:3);
  }
  const r=Object.entries(c).sort((x,y)=>y[1]-x[1]);return r.length?r[0][0]:'';
}
// ordre local (sans Deezer) : titre clair, style Variété française, langue de l'artiste au catalogue ; le titre faible vient après Deezer
function langLocalStrong(s){
  const g=guessTitleLangStrong(s.title);
  if(g.l&&g.sc>=2&&g.margin>=2)return g.l;
  if(s.style==='Variété française')return 'fr';
  return '';
}
function langLocalChoice(s,id,review){
  const strong=langLocalStrong(s);if(strong)return{l:strong,weak:''};
  const al=artistLang(s.artist,id,review);if(al)return{l:al,weak:''};
  return{l:'',weak:guessTitleLang(s.title)||''};
}
function withLang(id,s){
  if((s.lang===undefined||s.lang==='')&&s.langAuto!==false){const c=langLocalChoice(s,id);return{...s,lang:c.l||c.weak||'',langAuto:true}}
  return s;
}

function era(y){if(!y)return'';if(y<1970)return'old';return String(Math.floor(y/10)*10)}
function eraLabel(y){const e=era(y);const x=ERAS.find(r=>r[0]===e);return e&&x?x[1]:''}
function idTime(id){const m=/^s([0-9a-z]{6,10})[0-9a-z]{4}$/.exec(id||'');return m?parseInt(m[1],36)||0:0}
function newId(){return 's'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
// état de la synchronisation : affiché dans Réglages → À propos ; une pastille orange sur l'avatar en haut quand il y a un souci
const APP_VERSION='2026.12.26';
function setStatus(t,st){$('#status-t').textContent=t;$('#status').dataset.state=st||'local';$('#t-profil').classList.toggle('alert',st==='warn')}
function loadLocal(){try{songs=JSON.parse(localStorage.getItem('karaoke-songs')||'{}')||{}}catch(e){songs={}}}
/* si la mémoire du navigateur est pleine (ou bloquée), on prévient au lieu de perdre les changements sans rien dire */
var saveErr=false;
var resetPending=false;
function saveLocal(quiet){let ok=true;try{localStorage.setItem('karaoke-songs',JSON.stringify(songs))}catch(e){ok=false}if(ok!==!saveErr){saveErr=!ok;try{showSync()}catch(e){}const m=$('#bk-msg');if(m)m.textContent=saveErr?'Attention : la mémoire de ce navigateur est pleine, tes derniers changements ne sont pas enregistrés sur cet appareil. Télécharge la sauvegarde.':''}if(!quiet)scheduleSync()}
function put(id,s){s=withMood(withLang(id,s));songs[id]=s;saveLocal();render()}
function remove(id){delete songs[id];saveLocal();render()}
function all(){return Object.entries(songs).map(([id,s])=>({id,...s}))}
function searchFold(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\u2018\u2019\u201B\u02BC\u2032]/g,"'").replace(/\s+/g,' ').trim()}
function searchTextNorm(s){return searchFold([s.title,s.artist,s.style,DIFF[s.diff],LANG[s.lang],MOODL[s.mood]].join(' '))}
function filtered(useQ,normQ){const F=useQ?fC:fT,q=useQ?fC.q.trim().toLowerCase():'',nq=useQ&&normQ?searchFold(fC.q):'';return all().filter(s=>(!F.style||s.style===F.style)&&(!F.diff||String(s.diff)===F.diff)&&(!F.era||era(s.year)===F.era)&&(!F.mood||F.mood==='roue'||s.mood===F.mood)&&(!F.lang||(F.lang==='none'?!s.lang:s.lang===F.lang))&&(!F.fav||s.fav)&&(!(useQ&&(normQ?nq:q))||(normQ?searchTextNorm(s).includes(nq):[s.title,s.artist,s.style,DIFF[s.diff],LANG[s.lang],MOODL[s.mood]].join(' ').toLowerCase().includes(q)))).sort(useQ&&fC.sort==='recent'?(a,b)=>cmp(b.added||'',a.added||'')||(idTime(b.id)-idTime(a.id))||cmp(a.title,b.title):useQ&&fC.sort==='sung'?(a,b)=>((b.sung||0)-(a.sung||0))||cmp(b.lastSung||'',a.lastSung||'')||cmp(a.title,b.title):useQ&&fC.sort==='artist'?(a,b)=>(!a.artist-!b.artist)||cmp(a.artist||'',b.artist||'')||cmp(a.title,b.title):(a,b)=>cmp(a.title,b.title))}
function plural(n){return n+(n>1?' chansons':' chanson')}
function initial(t){return esc((String(t||'').match(/[\p{L}\p{N}]/u)||['♪'])[0].toUpperCase())}
function pic(s,cls){const u=safeImg(s.art);return '<span class="pic'+(cls?' '+cls:'')+'" aria-hidden="true"><b>'+initial(s.title)+'</b>'+(u?'<img alt="" loading="lazy" src="'+esc(u)+'">':'')+'</span>'}
function dots(d){d=+d;return DIFF[d]?'<span class="dots" role="img" aria-label="Difficulté : '+DIFF[d]+'" title="'+DIFF[d]+'">'+'★'.repeat(d)+'<b>'+'★'.repeat(3-d)+'</b></span>':''}
function metaLine(s){return '<span class="meta">'+(MOODL[s.mood]?'<span class="mm m-'+s.mood+'"><i></i>'+MOODL[s.mood]+'</span>':'')+(s.year?'<span>'+esc(s.year)+'</span>':'')+(s.nokar?'<span class="nokar">Hors tirage</span>':'')+'</span>'}
function ic(name){return '<svg class="ic" aria-hidden="true"><use href="#i-'+name+'"></use></svg>'}
const IC={plus:ic('plus'),x:ic('x'),play:ic('play'),stop:ic('stop'),yt:ic('play'),check:ic('check')};

const MOODE={festif:'🕺',energie:'🎸',doux:'💔'};
function chipGroups(F){
  const A=all(),cnt=f=>{const m={};for(const s of A){const k=f(s);m[k]=(m[k]||0)+1}return m},g=[];
  {const c=cnt(s=>s.lang||'none');g.push(['lang','Langue',[['','Toutes']].concat(Object.keys(LANG).filter(k=>c[k]).map(k=>[k,k==='other'?'Autres langues':LANG[k],c[k]])).concat(c.none?[['none','Non précisée',c.none]]:[])])}
  {const c=cnt(s=>era(s.year));g.push(['era','Époque',[['','Toutes']].concat(ERAS.slice(1).filter(e=>c[e[0]]).map(e=>[e[0],e[1],c[e[0]]]))])}
  {const c=cnt(s=>s.style||'');const st=Object.keys(c).filter(Boolean).sort((a,b)=>c[b]-c[a]||cmp(a,b));g.push(['style','Style',[['','Tous les styles']].concat(st.map(k=>[k,esc(k),c[k]]))])}
  return g.map(([k,lab,opts])=>'<div class="fgroup"><p class="flabel">'+lab+'</p><div class="chips" role="group" aria-label="'+lab+'">'+opts.map(([v,t,n])=>'<button class="chip sm" type="button" data-fk="'+k+'" data-fv="'+esc(v)+'" aria-pressed="'+(F[k]===v)+'">'+t+(n?'<small>'+n+'</small>':'')+'</button>').join('')+'</div></div>').join('');
}
function moodFilterTiles(F){
  return '<div class="fgroup fgtiles"><p class="glab">Ambiance</p><div class="tiles4" role="group" aria-label="Ambiance">'+[['','Au hasard'],['festif',MOODL.festif],['energie',MOODL.energie],['doux',MOODL.doux]].map(([v,lab])=>'<button class="tile" type="button" data-fk="mood" data-fv="'+v+'" aria-pressed="'+((F.mood||'')===v)+'">'+ficheMoodIco(v)+'<span>'+lab+'</span></button>').join('')+'</div></div>';
}
function diffFilterTiles(F){
  return '<div class="fgroup fgtiles"><p class="glab">Difficulté</p><div class="tiles3" role="group" aria-label="Difficulté">'+[1,2,3].map(k=>'<button class="tile" type="button" data-fk="diff" data-fv="'+k+'" aria-pressed="'+(String(F.diff||'')===String(k))+'">'+dmicsHTML(k)+'<span>'+DIFF[k]+'</span></button>').join('')+'</div></div>';
}
function openFilters(target){filterFor=target;filterOpen='';renderFilters();showSheet();$('#sheet-box').querySelector('[data-close]').focus({preventScroll:true})}
function renderFilters(){
  const F=filterFor==='T'?fT:fC,box=$('#sheet-box');box.dataset.kind='filters';
  const html=chipGroups(F);const tmp=document.createElement('div');tmp.innerHTML=html;
  const n=filtered(filterFor==='C').length;
  let rows='';
  tmp.querySelectorAll('.fgroup').forEach(g=>{
    const k=g.querySelector('[data-fk]').dataset.fk,lab=g.querySelector('.flabel').textContent;
    const val=!F[k]?(k==='style'?'Tous':'Toutes'):k==='era'?eraLabel(F.era==='old'?1960:+F.era):k==='lang'?(F.lang==='none'?'Non précisée':F.lang==='other'?'Autres langues':LANG[F.lang]):F.style;
    rows+='<div class="frow"><button class="frow-h" type="button" data-fopen="'+k+'" aria-expanded="'+(filterOpen===k)+'"><span>'+lab+'</span><span class="val'+(F[k]?' on':'')+'">'+esc(val)+'</span><span class="chev" aria-hidden="true">›</span></button>'+(filterOpen===k?g.querySelector('.chips').outerHTML:'')+'</div>';
  });
  const tog=filterFor==='T'?'<button class="fswitch" type="button" data-ftog="fav" aria-pressed="'+!!fT.fav+'"><span>♥ Favoris seulement</span><span class="sw" aria-hidden="true"></span></button>':'';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">'+(filterFor==='C'?'Filtres':'Filtres du tirage')+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
    +'<div class="frows">'+(filterFor==='C'?moodFilterTiles(F):'')+diffFilterTiles(F)+rows+tog+'</div>'
    +'<div class="ffoot"><button class="btn" type="button" data-freset>Tout effacer</button><button class="btn main" type="button" data-close'+(n?'':' disabled')+'>'+(n?'Voir '+plural(n):'Aucune chanson')+'</button></div>';
}
function fillSelects(){
  const used=[...new Set(all().map(s=>s.style).filter(Boolean))];
  const st=[...STYLES,...used.filter(x=>!STYLES.includes(x))];
  syncSel();if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='filters')renderFilters();
}
function syncSel(){$('#c-sort').value=fC.sort;if(typeof renderParty==='function')renderParty()}

function catLoading(){return !!fbUser&&!remoteLoaded&&!syncErr&&!Object.keys(songs).length}
function render(){
  fillSelects();
  const total=all().length;
  if(!total&&fC.q){fC.q='';const qi=$('#q');if(qi)qi.value=''}
  const list=filtered(true),q=fC.q.trim(),loading=catLoading(),tv=tvUi();
  const srOn=!!(tv&&total>0&&!loading&&q);
  $('#count2').textContent=total?plural(list.length):'';
  $('#ctools').hidden=!(total||loading);
  $('#count2').hidden=!total||srOn;
  $('#tv-hint').hidden=!total||srOn;
  const th=$('#tvhead');if(th)th.hidden=!(tv&&total>0&&!loading);
  const ls=$('#load-state');if(ls)ls.hidden=!loading;
  const ob=$('#offline-banner');if(ob)ob.hidden=!(fbUser&&syncErr);
  $('#empty-state').hidden=total>0||loading||srOn;
  $('#sugg').hidden=loading||srOn;
  $('#list').hidden=!total||srOn;
  $('#list').innerHTML=!total?'':list.length?list.map(s=>'<li><button class="card" type="button" data-id="'+esc(s.id)+'">'+pic(s)+'<span class="body"><span class="t">'+esc(s.title)+'</span><span class="a">'+esc(s.artist||'Artiste inconnu')+'</span>'+metaLine(s)+'</span></button><button class="favb" type="button" data-lfav="'+esc(s.id)+'" aria-pressed="'+!!s.fav+'" aria-label="'+(s.fav?'Retirer des favoris':'Ajouter aux favoris')+'">'+(s.fav?'♥':'♡')+'</button></li>').join(''):'<li class="hint">'+(q?'Aucune chanson trouvée.':'Aucune chanson ne correspond à ces filtres.')+'</li>';
  syncAddZone();
  if(typeof renderSugg==='function'&&!$('#v-catalogue').hidden&&!srOn)try{renderSugg()}catch(e){}
  const k=['mood','style','diff','era','lang'].filter(x=>fC[x]).length+(fC.fav?1:0);
  $('#c-active').textContent=k?String(k):'';
  const fc=$('#tv-fcount');if(fc)fc.textContent=k?String(k):'';
  const qc=$('#tv-qclear');if(qc){qc.hidden=!(tv&&total>0&&!loading&&q);const qt=$('#tv-qtext');if(qt)qt.textContent=q;}
  {const sv=$('#tv-search-view'),sb=$('#tv-search');if(sv)sv.hidden=!srOn;if(sb&&tv)sb.hidden=srOn;
   if(srOn){
     if(tvSr.q!==q){
       tvSr.q=q;tvSr.loading=true;tvSr.err=false;tvSr.autoFocus=true;tvSr.pendingAdd=null;found=[];searchErr=false;
       renderTvSearch();
       tvSearchStart(q);
     }else renderTvSearch();
   }else if(tvSr.q||tvSr.gen){
     tvSr.q='';tvSr.gen++;tvSr.loading=false;tvSr.err=false;tvSr.autoFocus=false;tvSr.pendingAdd=null;tvSr.right=[];tvSr.left=[];
   }
  }
  try{paneSync()}catch(e){}
  if(!$('#v-reglages').hidden&&pcTwo()&&!tvUi()){
    try{
      const ps=document.querySelector('#prof-pchead .pstats');
      if(ps){const t=document.createElement('div');t.innerHTML=profStatsHTML();const nu=t.firstElementChild;if(nu&&ps.innerHTML!==nu.innerHTML)ps.innerHTML=nu.innerHTML}
    }catch(e){}
  }
  showScreen();
}

const disco=window.KARA_DISCO;
const WHEEL_FILL=['#9c2a6b','#1f6f78','#b5542a','#4c3a99','#2f7a4a','#a02b3f','#2a5aa0','#8a3fa8','#1d7a63','#8a4a2a'];
const WHEEL_MOODS={festif:['danse','#9c2a6b'],energie:['rock','#4c3a99'],doux:['emotion','#a02b3f']};
const WHEEL_MOOD_ALT={festif:'#1f6f78',energie:'#2f7a4a',doux:'#2a5aa0'};
// Palette « pierres précieuses » des quartiers : jamais deux voisins de même couleur, dernier et premier compris.
function wheelFill(i,n){
  let c=WHEEL_FILL[i%WHEEL_FILL.length];
  if(i===n-1&&c===WHEEL_FILL[0]){
    const prev=i>0?WHEEL_FILL[(i-1)%WHEEL_FILL.length]:WHEEL_FILL[0];
    c=WHEEL_FILL.find(x=>x!==prev&&x!==WHEEL_FILL[0])||c;
  }
  return c;
}
function wheelArc(half){
  const t=half*Math.PI/180,r=187,x=r*Math.sin(t),y=256-r*Math.cos(t);
  return `${256-x} ${y} A${r} ${r} 0 0 1 ${256+x} ${y}`;
}
function wheelSVG(sec,title){
  const step=360/sec.length;
  const slices=sec.map((x,i)=>`<g transform="${disco.rotate(step*i)}"><path class="disco-slice" d="M256 256 L${wheelArc(step/2)}Z" fill="${x.fill}"/></g>`).join('');
  const faces=sec.map((x,i)=>{
    const angle=step*i;
    const anchorY=x.mood?130:133;
    const anchorR=256-anchorY;
    if(!x.fortune){
      // Participants et ambiances : icône seule, agrandie (~+35 %) et centrée dans son quartier.
      const base=x.person?Math.min(1,123*Math.sin(Math.PI/sec.length)/(sec.length>8?96:80)):1;
      const scale=x.person?Math.min(1.3,base*1.35):1.35;
      return `<g transform="${disco.rotate(angle)}"><g transform="translate(256 ${anchorY})">
        <g class="disco-face" transform="rotate(${-angle})"><g transform="scale(${scale})">${x.icon}</g></g></g></g>`;
    }
    // Roue de la fortune : le texte reste, avec compression seulement si sa largeur dépasse le quartier.
    const fs=20,iconBottom=23;
    const ty=Math.round((iconBottom+4+0.78*fs)*10)/10;
    // Le libellé descend vers le centre du disque : distance réelle de la ligne du texte au centre.
    const rLine=Math.max(1,anchorR-ty);
    const maxw=Math.round(2*rLine*Math.tan(Math.PI/sec.length)*0.92*10)/10;
    return `<g transform="${disco.rotate(angle)}"><g transform="translate(256 ${anchorY})">
      <g class="disco-face" transform="rotate(${-angle})"><g transform="scale(1)">${x.icon}</g><text class="disco-label disco-fortune-label" data-maxw="${maxw}" y="${ty}">${esc(x.label)}</text></g></g></g>`;
  }).join('');
  // Deux calques superposés (#108, #118) : en dessous ce qui tourne (svg.disco-spin-layer, où sont posées les copies fantômes),
  // au-dessus ce qui reste fixe (couronne, notes, moyeu, pointeur). Le titre accessible reste sur le calque qui tourne (classe .wheel).
  const attrs=title?'role="img" aria-label="'+esc(title.replace('&#8239;','\u202f'))+'"':'aria-hidden="true"';
  return disco.svg('disco-plate wheel disco-spin-layer',attrs,
      disco.wheelBack+`<g class="disco-record">${disco.record}${slices}
    <circle cx="256" cy="256" r="187" fill="none" stroke="#ee9cbe" stroke-opacity=".68" stroke-width="2"/>
    <circle cx="256" cy="256" r="181" fill="none" stroke="#ffd2de" stroke-opacity=".28" stroke-dasharray="2 5"/>
    <path class="disco-trim" visibility="hidden"/>${faces}</g>`)
    +`<svg class="disco-plate disco-fixed-layer" viewBox="0 0 512 512" aria-hidden="true">${disco.wheelFront}</svg>`;
}
// Compresse un libellé (jamais ne l'étire) seulement si sa largeur réelle dépasse la place du quartier.
function fitWheelLabels(root){
  (root||document).querySelectorAll('.disco-label[data-maxw]').forEach(l=>{
    const max=+l.getAttribute('data-maxw');
    l.removeAttribute('textLength');l.removeAttribute('lengthAdjust');
    if(l.getComputedTextLength()>max){l.setAttribute('textLength',max);l.setAttribute('lengthAdjust','spacingAndGlyphs')}
  });
}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>fitWheelLabels(document));
// icône d'un participant dans un secteur : son avatar (personnage, photo ou initiale), en rond
let wIc=0;
function wheelPersonIcon(p,fond,ring){
  const q=personOf(p),id='wpc'+(++wIc),box='x="-38.5" y="-38.5" width="77" height="77"';
  const ringSvg='<circle cy="0" r="39.5" fill="#2a0d26" stroke="'+(ring||'#ffcbba')+'" stroke-width="2"/>';
  if(goodPhoto(q.photo))return ringSvg+'<clipPath id="'+id+'"><circle cy="0" r="38.5"/></clipPath><image href="'+esc(q.photo)+'" '+box+' clip-path="url(#'+id+')" preserveAspectRatio="xMidYMid slice"/>';
  const av=avResolve(q.avatar);
  if(av)return ringSvg+AVS.svg(av,fond!==undefined?fond:q.fond,'w'+wIc).replace('<svg ','<svg '+box+' ');
  return ringSvg+'<text y="13" text-anchor="middle" font-family="var(--font-heading)" font-size="34" fill="var(--accent)">'+esc((String(q.pseudo||'?').match(/[\p{L}\p{N}]/u)||['?'])[0].toUpperCase())+'</text>';
}
function wheelPeople(list){
  const colorKeys=Object.keys(AVS.colors||{});
  const ringDefault='#ffcbba',ringOpts=['#ffd23f','#f396bd'];
  const items=list.map(p=>{
    const q=personOf(p),name=whoName(p),photo=goodPhoto(q.photo);
    const avatar=avResolve(q.avatar);
    const fondArg=AVS.colors[q.fond]?q.fond:'';
    return {p,q,name,photo,avatar,fondArg,fond:undefined,ring:''};
  });
  const effFond=it=>it.photo?'':(it.fond||it.fondArg||(it.avatar&&AVS.list[it.avatar]?AVS.list[it.avatar].color:''));
  const sig=it=>it.photo?('p:'+it.q.photo+'|'+(it.ring||ringDefault)):(it.avatar?('a:'+it.avatar+'|'+effFond(it)):('i:'+(it.q.pseudo||'')+'|'+(it.ring||ringDefault)));
  const vary=(it,avoid1,avoid2)=>{
    if(it.photo||!it.avatar){
      const used=[avoid1,avoid2].filter(Boolean).map(x=>x.ring||ringDefault);
      const pick=ringOpts.find(c=>!used.includes(c))||ringOpts[0];
      return {...it,ring:pick};
    }
    const used=[effFond(it),avoid1&&effFond(avoid1),avoid2&&effFond(avoid2)].filter(Boolean);
    const pick=colorKeys.find(k=>!used.includes(k))||colorKeys.find(k=>k!==effFond(it))||effFond(it);
    return {...it,fond:pick};
  };
  // Deux voisins avec le même avatar (même personnage et même fond) : on change seulement l'affichage de l'un.
  for(let i=1;i<items.length;i++)if(sig(items[i])===sig(items[i-1]))items[i]=vary(items[i],items[i-1],null);
  if(items.length>1&&sig(items[items.length-1])===sig(items[0]))items[items.length-1]=vary(items[items.length-1],items[items.length-2]||items[0],items[0]);
  return items.map((it,i)=>({person:true,label:it.name,fill:wheelFill(i,list.length),
    icon:wheelPersonIcon(it.p,it.fond,it.ring||undefined),
    win:avatarHTML(personOf(it.p),'av-party')+'<span><b>'+esc(it.name)+'</b>'+(it.p.kind==='me'?'<small>c\'est à toi&#8239;!</small>':'')+'</span>'}));
}
function wheelMoods(list){
  let first='',prev='';
  return list.map((m,i)=>{
    const [art,base]=WHEEL_MOODS[m];
    let fill=base;
    const last=i===list.length-1;
    const alt=WHEEL_MOOD_ALT[m]||base;
    if(fill===prev||(last&&fill===first)){
      fill=alt;
      if(fill===prev||(last&&fill===first))fill=WHEEL_FILL.find(c=>c!==prev&&!(last&&c===first))||fill;
    }
    if(!i)first=fill;
    prev=fill;
    return {mood:true,label:MOODL[m],fill,icon:disco.use(art,'x="-35" y="-35" width="70" height="70"'),
      win:'<span class="wemo">'+MOODE[m]+'</span><b>'+MOODL[m]+'</b>'};
  });
}
let skipAnim=false;
function animHint(){return document.documentElement.classList.contains('tv')?'Appuie sur OK pour passer':'Touche l\'écran pour passer'}
function animWait(ms){
  return new Promise(res=>{
    let done=false;const t0=performance.now();
    const end=()=>{if(done)return;done=true;clearTimeout(fallback);res()};
    const fallback=setTimeout(end,ms+50); // onglet masqué : requestAnimationFrame peut s'arrêter
    const tick=()=>{if(skipAnim||performance.now()-t0>=ms)return end();requestAnimationFrame(tick)};
    tick();
  });
}
document.addEventListener('pointerdown',()=>{if(partyBusy&&!skipAnim)skipAnim=true},true);
document.addEventListener('keydown',e=>{if(partyBusy&&!skipAnim&&(e.key==='Enter'||e.key===' '||e.key==='Spacebar'||e.keyCode===23))skipAnim=true},true);
// Rythmes (#108) : roue = recul pour l'élan, départ très rapide, pointe, long ralentissement qui traîne
const SPIN_PH=[[0.5,0,-0.12,'back'],[1,-0.12,1,'smooth'],[1,1,1,'lin'],[4,1,0,'tail']];
// Défilé : part tout de suite (pas de recul), pointe vers 1,6 s, ralentissement régulier (exposant 1)
const DRUM_PH=[[0.15,0.6,1,'lin'],[1.6,1,1,'lin'],[4.75,1,0,'tail']];
const SPIN_T=SPIN_PH.reduce((x,p)=>x+p[0],0); // 6,5 s
const DRUM_T=DRUM_PH.reduce((x,p)=>x+p[0],0); // 6,5 s
// Effet de vitesse de la roue (#108, #118) : copies fantômes de la roue, décalées en angle selon la vitesse (pic 1, profil r^1.5).
// 4 copies complètes sur téléphone/PC ; 2 copies allégées sur la télé (quartiers et reflets seulement, sans les avatars) ;
// nulles au centre (moyeu fixe), plus fortes au bord ; roue nette à l'arrêt.
const GHOST_FACTORS=[[-1,-.35,.35,1],[-1,1]],GHOST_HALF=5.5,GHOST_OP=.3,GHOST_OP_TV=.45;
function spinVel(ph,t,tail=2.6){let s=0;for(const [d,a,b,k] of ph){if(t<=s+d){const u=(t-s)/d;
  if(k==='tail')return a*Math.pow(1-u,tail);
  const f=k==='back'?Math.sin(u*Math.PI/2):k==='smooth'?u*u*(3-2*u):u;
  return a+(b-a)*f}s+=d}return 0}
// tables de position cumulée (0 → total) sur la durée T des phases, avec recul (roue) ou sans recul (défilé : vitesse ≥ 0)
// Exposant de la phase 'tail' : 2,6 pour la roue (longue traîne) ; 1 pour le défilé (ralentissement régulier, sinon le dernier titre dure trop)
function spinTable(ph,clamp,tail){const N=600,pos=[0],T=ph.reduce((x,p)=>x+p[0],0);let acc=0;for(let i=1;i<=N;i++){const t=T*(i-.5)/N;let v=spinVel(ph,t,tail);if(clamp&&v<0)v=0;acc+=v*T/N;pos.push(acc)}return pos}
const SPIN_POS=spinTable(SPIN_PH,false),DRUM_POS=spinTable(DRUM_PH,true,1);
// Copies fantômes du flou de rotation (#118) : quartiers, reflets et visages/libellés, sans les stries ni le moyeu fixe.
// Dans les clones, les classes .disco-slice/.disco-face/.disco-label deviennent -g et les ids sont retirés
// (les url(#…) pointent vers les originaux) : aucun id en double, et compteurs/libellés d'origine inchangés.
function wheelGhosts(w,faces){
  if(prefersReduced()||!w||!w.animate)return [];
  const tv=document.documentElement.classList.contains('tv');
  const factors=tv?GHOST_FACTORS[1]:GHOST_FACTORS[0],op=tv?GHOST_OP_TV:GHOST_OP,base=[];
  for(const el of w.children){
    if(el.classList.contains('disco-trim'))continue;
    const tag=(el.tagName||'').toLowerCase();
    if(tag==='path'){const fill=el.getAttribute('fill')||'';if(/disco-shine|#ffb5ce/.test(fill))base.push({el,face:false});continue}
    const a=el.children[0];if(!a)continue;
    if(a.classList.contains('disco-slice')){base.push({el,face:false});continue}
    const b=a.children[0];
    if(b&&b.classList.contains('disco-face'))base.push({el,face:true});
  }
  if(!base.length)return [];
  const out=[];
  for(const f of factors){
    const g=document.createElementNS('http://www.w3.org/2000/svg','g');
    g.setAttribute('class','disco-ghost');g.setAttribute('aria-hidden','true');
    g.dataset.f=String(f);g.dataset.op=String(op);
    for(const it of base){
      if(tv&&it.face)continue; // télé : copies allégées (quartiers et reflets seulement, les avatars restent nets)
      const el=it.el;
      const c=el.cloneNode(true);
      c.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
      c.querySelectorAll('.disco-slice').forEach(n=>{n.classList.remove('disco-slice');n.classList.add('disco-slice-g')});
      c.querySelectorAll('.disco-face').forEach(n=>{n.classList.remove('disco-face');n.classList.add('disco-face-g')});
      c.querySelectorAll('.disco-label').forEach(n=>{n.classList.remove('disco-label');n.classList.add('disco-label-g')});
      c.querySelectorAll('.disco-fortune-label').forEach(n=>{n.classList.remove('disco-fortune-label');n.classList.add('disco-fortune-label-g')});
      g.appendChild(c);
    }
    const gf=g.querySelectorAll('.disco-face-g');
    for(let j=0;j<gf.length&&j<faces.length;j++)gf[j].dataset.a=faces[j].dataset.a;
    w.appendChild(g);out.push(g);
  }
  return out;
}
// affiche la roue sur l'écran et la fait tourner jusqu'au secteur i (6,5 s : recul, accélération rapide, pointe, longue descente ; ralentie en #108)
function spinOn(sc,sec,i,title){
  const SPIN_EASE='cubic-bezier(.45,.05,.2,1)',SPIN_MS=SPIN_T*1000;
  return new Promise(res=>{
    const STEP=360/sec.length,base=(360-i*STEP)%360;
    // Pointe visée : 3 tours par seconde. Le nombre de tours suit la distance du rythme commun (SPIN_POS), angle gagnant compris.
    const tot=SPIN_POS[SPIN_POS.length-1];
    const turns=Math.max(2,Math.round(3*tot));
    const target=360*turns+base;
    // 61 images clés échantillonnées sur la position cumulée (easing linéaire entre elles).
    const spinFrames=(a,s)=>Array.from({length:61},(_,j)=>({offset:j/60,transform:'rotate('+(a+s*(j===60?target:SPIN_POS[Math.round(j/60*600)]/tot*target))+'deg)'}));
    const srNames=!sec.some(x=>x.fortune)?'<p class="sr">'+esc([...new Set(sec.map(x=>x.label).filter(Boolean))].join(', '))+'</p>':'';
    phaseSwap(sc,'screen anim','<div class="anim-phase disco-phase"><p class="slogan">'+title+'</p><div class="wheelbox spinning">'+wheelSVG(sec,title)+'</div>'+srNames+'<p class="anim-hint">'+animHint()+'</p></div>');
    fitWheelLabels(sc);
    const w=sc.querySelector('.disco-record'),spinLayer=sc.querySelector('.disco-spin-layer'),box=sc.querySelector('.wheelbox');
    const faces=[...w.querySelectorAll('.disco-face')];
    faces.forEach((f,j)=>{f.dataset.a=String(j)});
    const slices=[...w.querySelectorAll('.disco-slice')];
    const ghosts=wheelGhosts(w,faces);
    const ghostFaces=[];
    ghosts.forEach(g=>g.querySelectorAll('.disco-face-g').forEach(f=>ghostFaces.push(f)));
    let done=false,raf=null,anim=null,fAnims=[],safety=null;
    const finish=skipped=>{
      if(done)return;done=true;if(raf)cancelAnimationFrame(raf);clearTimeout(safety);
      if(anim){try{anim.cancel()}catch(e){}}
      fAnims.forEach(a=>{try{a.cancel()}catch(e){}});
      // roue nette à l'arrêt : copies fantômes retirées, aucun flou
      w.querySelectorAll('.disco-ghost').forEach(g=>g.remove());
      if(spinLayer)spinLayer.style.filter='';
      w.style.transition='none';w.style.transform='rotate('+(target%360)+'deg)';
      faces.forEach((face,j)=>{face.style.transition='none';face.style.transform='';face.setAttribute('transform','rotate('+(-((target+j*STEP)%360))+')')});
      faces[i].classList.add('is-winner');
      slices[i].classList.add('is-winner');
      const trim=w.querySelector('.disco-trim');
      trim.setAttribute('d','M'+wheelArc(STEP/2*.98));
      trim.setAttribute('transform',disco.rotate(i*STEP));
      trim.removeAttribute('visibility');
      box.classList.remove('spinning');box.classList.add('won');
      const person=sec[i]&&sec[i].person;
      if(sec[i]&&sec[i].win)box.insertAdjacentHTML('beforeend','<div class="wwin'+(person?' wwin-person':'')+'">'+sec[i].win+'</div>');
      try{navigator.vibrate&&navigator.vibrate([20,40,20])}catch(e){}
      if(!skipped&&!prefersReduced()&&window.KARA_SON)KARA_SON.play('ding');
      if(skipped)return res();
      const singer=person&&box.querySelector('.wwin .av');
      if(singer)avAnimate(singer,'sing');
      animWait(person?3000:1700).then(()=>{avStop(singer);res()});
    };
    // Web Animations : la roue tourne vraiment 6,5 s (la télé, lente, n'annonçait plus le résultat avant la fin) ; filet de sécurité à 12 s
    safety=setTimeout(()=>finish(false),12000);
    let lastAng=0,cumAng=0,lastTick=0,flip=0;
    const readAngle=()=>{
      try{
        const tr=getComputedStyle(w).transform;
        if(!tr||tr==='none')return null;
        let a=NaN,b=NaN,m=/^matrix\(([^)]+)\)/.exec(tr);
        if(m){const p=m[1].split(',');a=parseFloat(p[0]);b=parseFloat(p[1])}
        else{m=/^matrix3d\(([^)]+)\)/.exec(tr);if(!m)return null;const p=m[1].split(',');a=parseFloat(p[0]);b=parseFloat(p[1])}
        if(!isFinite(a)||!isFinite(b))return null;
        return Math.atan2(b,a)*180/Math.PI;
      }catch(e){return null}
    };
    const watch=()=>{
      if(done)return;if(skipAnim)return finish(true);
      // bruitages des tics de la roue à chaque quartier franchi (#91)
      if(!prefersReduced()){
        const ang=readAngle();
        if(ang!==null){
          let d=ang-lastAng;if(d>180)d-=360;else if(d<-180)d+=360;
          cumAng+=d;lastAng=ang;
          const st=Math.floor(cumAng/STEP);
          if(st>lastTick){lastTick=st;flip++;if(window.KARA_SON)KARA_SON.play(flip%2?'tic-1':'tic-2')}
        }
      }
      // Flou de rotation (#118) : copies fantômes décalées en angle et opacité selon la vitesse ; jamais de blur() uniforme.
      if(anim&&ghosts.length){
        const seg=Math.max(0,Math.min(SPIN_T,(anim.currentTime||0)/1000));
        const sp=Math.abs(spinVel(SPIN_PH,seg))*target/tot/360;
        const r=Math.min(1,sp/3.2),k=Math.pow(r,1.5);
        ghosts.forEach(g=>{
          g.style.transform='rotate('+((+g.dataset.f||0)*GHOST_HALF*k).toFixed(2)+'deg)';
          g.style.opacity=((+g.dataset.op||0)*k).toFixed(3);
        });
      }
      raf=requestAnimationFrame(watch);
    };watch();
    requestAnimationFrame(()=>{
      if(done)return;
      if(!w.animate){
        // Repli sans Web Animations : mêmes transitions CSS pour la roue et la contre-rotation des libellés.
        const ease=SPIN_EASE;
        w.style.transition='transform 6.5s '+ease;
        faces.forEach(face=>{face.style.transition='transform 6.5s '+ease});
        w.getBoundingClientRect();
        w.style.transform='rotate('+target+'deg)';
        faces.forEach((face,j)=>{face.style.transform='rotate('+(-(j*STEP+target))+'deg)'});
        const onEnd=e=>{if(e.target===w){w.removeEventListener('transitionend',onEnd);finish(false)}};
        w.addEventListener('transitionend',onEnd);
        return;
      }
      anim=w.animate(spinFrames(0,1),{duration:SPIN_MS,easing:'linear',fill:'forwards'});
      // Les libellés restent toujours à l'endroit : contre-rotation exacte, mêmes images clés et même durée que la roue (fin : rotate(-(a+target))).
      // Les copies fantômes ont la même contre-rotation (décalage constant de ±5,5° au plus, comme un flou de mouvement).
      // (Le repli CSS sans Web Animations n'a pas d'effet de vitesse : anim reste null et rien n'est appliqué.)
      [...faces,...ghostFaces].forEach(face=>{
        const a=(+face.dataset.a||0)*STEP;
        fAnims.push(face.animate(spinFrames(-a,-1),{duration:SPIN_MS,easing:'linear',fill:'forwards'}));
      });
      anim.finished.then(()=>finish(false),()=>{});
    });
  });
}
function showScreen(){const sc=$('#screen');if(!partyBusy)partyScreen(sc);updateChrome();if(sc.querySelector('svg.wheel'))fitWheelLabels(sc)}
function sung(id){const s=songs[id];if(!s)return;put(id,{...s,sung:(s.sung||0)+1,lastSung:new Date().toISOString().slice(0,10)})}

/* ===== Fiche chanson unique : enregistrement automatique + « Annuler » ===== */
let fiche=null,lastUndo=null,toastTimer=null,sheetPrevFocus=null,paneId=null;
function showToast(msg,actLabel,actFn,low){
  const t=$('#toast');if(!t)return;
  clearTimeout(toastTimer);
  t.querySelector('.t-msg').textContent=msg;
  const b=t.querySelector('[data-toast-act]');
  lastUndo=actFn||null;
  if(actLabel&&actFn){b.textContent=actLabel;b.hidden=false}else{b.hidden=true;b.textContent=''}
  t.classList.toggle('low',low===undefined?(!$('#sheet').hidden):!!low);
  t.hidden=false;
  toastTimer=setTimeout(()=>{t.hidden=true;lastUndo=null;const ub=document.querySelector('#tvcat [data-tvcatundo]');if(ub&&document.activeElement!==ub)ub.remove()},6000);
}
function hideToast(){clearTimeout(toastTimer);const t=$('#toast');if(t)t.hidden=true;lastUndo=null;const ub=document.querySelector('#tvcat [data-tvcatundo]');if(ub&&document.activeElement!==ub)ub.remove()}
$('#toast').addEventListener('click',e=>{const b=e.target.closest('[data-toast-act]');if(!b||!lastUndo)return;const fn=lastUndo;hideToast();try{fn()}catch(x){}});

function ficheDraft(s){return {title:s.title||'',artist:s.artist||'',year:s.year?String(s.year):'',style:s.style||'',link:s.link||'',fav:!!s.fav,mood:MOODL[s.mood]?s.mood:'',diff:String(s.diff||2),lang:s.lang||'',nokar:!!s.nokar,art:s.art||''}}
function ficheData(){return fiche.id?songs[fiche.id]:fiche.draft}
function ficheBox(){return fiche&&fiche.pane?$('#pane-fiche'):$('#sheet-box')}
function fq(sel){const b=ficheBox();return b?b.querySelector(sel):null}
function openSheet(id,o){
  o=o||{};sheetReturn='';
  if(id&&!songs[id])return;
  if(tvUi()&&!o.friend){if(id)openTvFiche(id);return}
  const pane=!!(o.pane||(pcTwo()&&!o.friend&&!tvUi()&&$('#v-catalogue')&&!$('#v-catalogue').hidden));
  const wasOpen=!pane&&!$('#sheet').hidden;
  if(!wasOpen&&!pane)sheetPrevFocus=document.activeElement;
  const s=id?songs[id]:{title:o.title||'',artist:'',diff:2};
  fiche={id:id||null,draft:ficheDraft(s),open:!id||!!o.open,langOpen:false,moodWait:!!(id&&autoIds.has(id)&&!s.mood),found:null,busy:false,note:o.note||'',friend:o.friend||'',fromAdd:!!o.fromAdd,pane};
  if(pane){
    paneId=id||paneId||null;
    const box=$('#pane-fiche');if(box){box.hidden=false;box.dataset.id=id||''}
    renderFiche();highlightPane();
    if(!id)setTimeout(()=>{const t=fq('#e-title');if(t)t.focus()},50);
    return;
  }
  renderFiche();showSheet();
  const box=$('#sheet-box');
  if(!wasOpen){const f=box.querySelector('[data-close]');if(f)f.focus({preventScroll:true})}
  if(!id)setTimeout(()=>{const t=$('#e-title');if(t)t.focus()},50);
}
function updateFicheHead(){
  if(!fiche)return;const d=ficheData();if(!d)return;
  const t=fq('#s-title'),a=fq('#f-artist');
  if(t)t.textContent=d.title||'Nouvelle chanson';
  if(a)a.textContent=d.artist||'Artiste inconnu';
}
const MOOD_ICON={festif:'danse',energie:'rock',doux:'emotion',roue:'hasard','':'hasard'};
function dmicsHTML(n){return '<span class="dmics" aria-hidden="true">'+[0,1,2].map(i=>'<svg class="dmic'+(i<n?'':' off')+'" viewBox="4 5 56 56"><use href="#disco-mic"></use></svg>').join('')+'</span>'}
function ficheMoodIco(k,cls){return '<svg class="mood-ico'+(cls?' '+cls:'')+'" viewBox="0 0 80 80" aria-hidden="true"><use href="#disco-'+(MOOD_ICON[k]||'hasard')+'"></use></svg>'}
function moodTvIco(k,cls){return '<svg class="'+(cls||'crow-ico')+'" viewBox="0 0 80 80" aria-hidden="true"><use href="#disco-'+(MOOD_ICON[k]||'hasard')+'"></use></svg>'}
function ficheAmbHTML(e){
  const id=e.id,s=id?songs[id]:null,d=id?s:e.draft;if(!d)return'';
  const mood=id?(MOODL[s.mood]?s.mood:''):d.mood;
  return '<p class="glab">Ambiance'+(e.moodWait&&!mood?' <span class="hint">· recherche en cours…</span>':'')+'</p><div class="tiles3" role="group" aria-label="Ambiance">'+Object.keys(MOODL).map(k=>'<button class="tile" type="button" data-fmood="'+k+'" aria-pressed="'+(mood===k)+'">'+ficheMoodIco(k)+'<span>'+MOODL[k]+'</span></button>').join('')+'</div>';
}
/* ne rafraîchit que la zone Ambiance (l'ambiance proposée arrive en arrière-plan sans toucher au texte tapé ni au focus) */
function refreshFicheMood(){
  if(!fiche||ficheBox().dataset.kind!=='song')return;
  const box=ficheBox().querySelector('#f-amb');if(!box){renderFiche();return}
  box.innerHTML=ficheAmbHTML(fiche);
}
function renderFiche(){
  if(!fiche)return;
  const e=fiche,id=e.id,pane=!!e.pane,box=pane?$('#pane-fiche'):$('#sheet-box');
  if(!box)return;
  if(id&&!songs[id]){if(pane){fiche=null;paneId=null;try{paneSync()}catch(x){}}else closeSheet();return}
  const s=id?songs[id]:null,d=id?s:e.draft;
  box.dataset.kind='song';const top=box.scrollTop;
  const title=d.title||'',artist=d.artist||'';
  const diff=id?String(s.diff||2):d.diff;
  const lang=id?(s.lang||''):d.lang;
  const fav=id?!!s.fav:!!d.fav;
  const nokar=id?!!s.nokar:!!d.nokar;
  const year=id?(s.year||''):d.year;
  const style=id?(s.style||''):d.style;
  const art=id?(s.art||''):(e.draft.art||'');
  const used=[...new Set(all().map(x=>x.style).filter(Boolean))],st=[...STYLES,...used.filter(x=>!STYLES.includes(x))];if(style&&!st.includes(style))st.push(style);
  const meta=[style||'',(id&&s.sung)?'Chantée '+s.sung+' fois':''].filter(Boolean);
  const langLabel=lang?(LANG[lang]||LANG.other):'Non précisée';
  const langPill='<div class="btn fsmall fnokar flang-pill"><svg class="ic" aria-hidden="true"><use href="#i-globe"></use></svg><span class="flang-txt"><span class="sr flang-pref">Langue : </span><b>'+esc(langLabel)+'</b></span><svg class="ic flang-chev" aria-hidden="true"><use href="#i-caret-right"></use></svg><select id="f-lang" aria-label="Langue">'+[['','Deviner']].concat(Object.entries(LANG)).map(([k,v])=>'<option value="'+k+'"'+(lang===k?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div>';
  const heart=id?'<button class="fheart'+(fav?' on':'')+'" type="button" data-ffav aria-pressed="'+fav+'" aria-label="Favori"><svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg></button>':'';
  let h=(pane?'':'<div class="grab" aria-hidden="true"></div>')
    +'<div class="fhead">'+pic({title:title,art:safeImg(art)},'fpic')+'<div class="fhead-txt"><h2 id="s-title">'+esc(title||'Nouvelle chanson')+'</h2><p class="fartist" id="f-artist">'+esc(artist||'Artiste inconnu')+'</p>'+(meta.length?'<p class="fmeta">'+esc(meta.join(' · '))+'</p>':'')+langPill+'</div>'
    +(pane?heart:'<div class="fhead-side"><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button>'+heart+'</div>')+'</div>';
  if(id)h+='<button class="btn main big" type="button" data-yt="'+esc(id)+'">'+IC.play+'Lancer la vidéo</button>';
  const showAdv=devOn||!id, advOpen=e.open&&showAdv;
  h+='<div class="fgroup" id="f-amb">'+ficheAmbHTML(e)+'</div>';
  h+='<div class="fgroup"><p class="glab">Difficulté</p><div class="tiles3" role="group" aria-label="Difficulté">'+[1,2,3].map(k=>'<button class="tile" type="button" data-fdiff="'+k+'" aria-pressed="'+(diff===String(k))+'">'+dmicsHTML(k)+'<span>'+DIFF[k]+'</span></button>').join('')+'</div></div>';
  if(showAdv){
    h+='<div class="fblock"><button class="btn fsmall fadv" type="button" data-ftoggle aria-expanded="'+advOpen+'"><svg class="ic" aria-hidden="true"><use href="#i-sliders-horizontal"></use></svg><span>Paramètres avancés</span><svg class="car'+(advOpen?' up':'')+'" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></button>';
    if(advOpen){
      h+='<div class="fedit">'
        +'<label>Titre<input type="text" id="e-title" autocomplete="off" value="'+esc(title)+'"></label>'
        +'<label>Artiste<input type="text" id="e-artist" autocomplete="off" value="'+esc(artist)+'"></label>'
        +'<div class="grid2"><label>Année<input type="number" id="e-year" inputmode="numeric" min="1900" max="2100" value="'+esc(year)+'"></label><label>Style<select id="e-style"><option value="">À définir</option>'+st.map(x=>'<option'+(x===style?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label></div>'
        +'<div class="eit"><button class="btn" type="button" data-eitunes'+(e.busy?' disabled':'')+'>'+(e.busy?'Recherche sur iTunes…':'Remplir avec iTunes')+'</button>'
        +(e.found?(e.found.length?'<ul class="results">'+e.found.map((r,i)=>'<li>'+pic(r)+'<div><div class="t">'+esc(r.title)+'</div><div class="a">'+esc(r.artist)+(r.year?' · '+esc(r.year):'')+(r.style?' · '+esc(r.style):'')+'</div></div><div class="acts"><button class="btn main small" type="button" data-efound="'+i+'">Choisir</button></div></li>').join('')+'</ul>':'<p class="hint">Rien trouvé sur iTunes pour ce titre et cet artiste.</p>'):'')
        +'</div>'
        +(e.note?'<p class="msg">'+esc(e.note)+'</p>':'')
        +'<p class="msg" id="e-msg" role="status"></p>'
        +'</div>';
    }
    h+='</div>';
  }
  if(id)h+='<div class="factions"><button class="btn fsmall fnokar'+(nokar?' on':'')+'" type="button" data-fnokar aria-pressed="'+nokar+'"><svg class="ic" aria-hidden="true"><use href="#'+(nokar?'i-check':'i-square')+'"></use></svg><span>Exclure du tirage</span></button><button class="btn fsmall fdel" type="button" data-fdel="'+esc(id)+'" aria-label="Supprimer cette chanson"><svg class="ic" aria-hidden="true"><use href="#i-trash"></use></svg><span>Supprimer</span></button></div>';
  else h+='<button class="btn main big" type="button" data-fcreate>Ajouter à mes chansons</button>';
  box.innerHTML=h;box.scrollTop=top;
  if(pane)box.dataset.id=id||'';
}
/* tient karaoke-novideo en accord avec l'interrupteur « Exclure du tirage » d'une chanson de mon catalogue */
function syncNoVideoKey(s){
  if(!s)return;const k=songKey(s);
  if(s.nokar){if(!noVideoKeys.includes(k)){noVideoKeys=[...noVideoKeys,k].slice(-500);saveNoVideo()}}
  else if(noVideoKeys.includes(k)){noVideoKeys=noVideoKeys.filter(x=>x!==k);saveNoVideo()}
}
function ficheSave(id,patch,opts){
  opts=opts||{};
  const s=songs[id];if(!s)return;
  const prev={};
  for(const k of Object.keys(patch))prev[k]=Object.prototype.hasOwnProperty.call(s,k)?s[k]:undefined;
  const undo=[{id,fields:prev}];
  const n={...s};
  for(const k of Object.keys(patch)){if(patch[k]===undefined)delete n[k];else n[k]=patch[k]}
  put(id,n);
  if('nokar' in patch)syncNoVideoKey(songs[id]);
  if(opts.propLang&&n.lang){const a=norm(n.artist);if(a)for(const [oid,o] of Object.entries(songs))if(oid!==id&&norm(o.artist)===a&&o.langAuto&&o.lang!==n.lang&&!titleClearLang(o.title)){undo.push({id:oid,fields:{lang:o.lang}});put(oid,{...o,lang:n.lang,langAuto:true})}}
  const doUndo=()=>{
    for(const u of undo){const o=songs[u.id];if(!o)continue;const r={...o};for(const k of Object.keys(u.fields)){if(u.fields[k]===undefined)delete r[k];else r[k]=u.fields[k]}put(u.id,r);if('nokar' in u.fields)syncNoVideoKey(songs[u.id])}
    if(fiche&&fiche.id===id)renderFiche();
  };
  if(fiche&&fiche.id===id){if(opts.noRerender)updateFicheHead();else renderFiche()}
  showToast('Enregistré','Annuler',doUndo,opts.low);
}
function readBlock(){
  const t=fq('#e-title');if(!t||!fiche)return null;
  const a=fq('#e-artist'),y=fq('#e-year'),st=fq('#e-style');
  return {title:t.value.trim(),artist:a?a.value.trim():'',year:y?y.value.trim():'',style:st?st.value:''};
}
function saveBlock(){
  if(!fiche)return true;
  const v=readBlock();if(!v)return true;
  const msg=fq('#e-msg');
  if(!fiche.id){const d=fiche.draft;if(v.year!==d.year)d.yearMine=true;if(v.style!==d.style)d.styleMine=true;d.title=v.title;d.artist=v.artist;d.year=v.year;d.style=v.style;updateFicheHead();return true}
  const s=songs[fiche.id];if(!s)return true;
  if(!v.title){if(msg)msg.textContent='Le titre ne peut pas être vide.';return false}
  if(msg)msg.textContent='';
  const y=parseInt(v.year,10),year=y>1800&&y<2200?y:null;
  const patch={};
  if(v.title!==(s.title||''))patch.title=v.title;
  if(v.artist!==(s.artist||''))patch.artist=v.artist;
  if((s.year||null)!==year){patch.year=year;patch.yearMine=true}
  if(v.style!==(s.style||'')){patch.style=v.style;patch.styleMine=true}
  if(Object.keys(patch).length)ficheSave(fiche.id,patch,{noRerender:true});
  return true;
}
async function ficheItunes(){
  if(!fiche)return;const e=fiche,d=ficheData();
  const q=(d.title+' '+(d.artist||'')).trim();
  const msg=fq('#e-msg');
  if(!q){if(msg)msg.textContent='Tape d\'abord un titre.';return}
  e.busy=true;renderFiche();
  try{e.found=(await itunes(q,6,'',0)).filter(r=>r.trackName).map(fromItunes)}catch(x){e.found=null;e.note='iTunes ne répond pas pour l\'instant. Réessaie dans une minute.'}
  e.busy=false;if(fiche===e)renderFiche();
}
function ficheCreate(){
  if(!fiche||fiche.id)return;
  saveBlock();
  const c=fiche.draft,msg=fq('#e-msg');
  if(!c.title){if(msg)msg.textContent='Indique au moins le titre.';const t=fq('#e-title');if(t)t.focus();return}
  const link=c.link&&/^https:\/\//.test(c.link)?c.link:'';
  const y=parseInt(c.year,10),year=y>1800&&y<2200?y:null,id=newId(),fromAdd=fiche.fromAdd,art=fiche.draft.art||'',paneMode=!!fiche.pane;
  const s={title:c.title,artist:c.artist,year,style:c.style,diff:+c.diff||2,link,...(link?{linkMine:true}:{}),fav:!!c.fav,nokar:!!c.nokar,sung:0,added:today()};
  if(c.yearMine)s.yearMine=true;if(c.styleMine)s.styleMine=true;
  if(c.lang){s.lang=c.lang;s.langAuto=false}
  if(c.mood){s.mood=c.mood;s.moodAuto=false;s.moodMine=true}
  if(art){s.art=art;s.meta='ok'}else{s.meta='pending';s.seq=seqN++}
  fiche=null;if(paneMode)paneId=id;
  put(id,s);if(!s.mood)autoMood(id,true);if(s.meta==='pending'){enqueue(1);runQueue()}
  if(!paneMode)closeSheet();
  if(fromAdd)resetAddSearch();
  if(paneMode){fiche=null;paneId=id;try{paneSync()}catch(e){}}
  showToast('Ajoutée à mes chansons','Modifier',()=>openSheet(id),false);
}
async function ficheDelete(id){
  const s=songs[id];if(!s)return;
  const label=s.title+(s.artist?' — '+s.artist:'');
  const ok=await askYesNo('Supprimer cette chanson ? '+label+' sera retirée de mes chansons.');
  if(!ok||!songs[id])return;
  const prev={...songs[id]},paneMode=!!(fiche&&fiche.pane);
  if(fiche&&fiche.id===id)fiche=null;
  catKeys=null;
  if(paneMode){paneId=null;remove(id);showToast('Supprimée','Annuler',()=>{catKeys=null;put(id,prev)},true)}
  else{remove(id);closeSheet();showToast('Supprimée','Annuler',()=>{catKeys=null;put(id,prev)},false)}
}
function resetAddSearch(){
  const q=$('#q');if(!q)return;
  q.value='';fC.q='';localFound=[];found=[];searchErr=false;stopAudio();
  const st=$('#s-status');if(st)st.textContent='';
  const rt=$('#s-retry');if(rt)rt.hidden=true;
  render();
}
function showSheet(){if(sheetCloseT){clearTimeout(sheetCloseT);sheetCloseT=null}const s=$('#sheet');s.classList.remove('closing');s.hidden=false;if(tvUi()){const tp=$('#tvprof');if(tp)tp.inert=true}}
function closeSheet(){
  const sheetOpen=!$('#sheet').hidden;
  if(fiche&&fiche.pane&&!sheetOpen){
    if(saveBlock()===false)return;
    fiche=null;paneId=null;
    const pane=$('#pane-fiche');if(pane){pane.hidden=true;pane.innerHTML='';pane.removeAttribute('data-id');pane.dataset.kind=''}
    return;
  }
  const keepPane=!!(fiche&&fiche.pane&&sheetOpen);
  if(!keepPane&&fiche&&saveBlock()===false)return;
  const friend=keepPane?'':(fiche?fiche.friend:'');
  const kind=$('#sheet-box').dataset.kind,ret=sheetReturn;sheetReturn='';
  const reopen=ret==='settings'&&party&&kind!=='party-settings'&&!(kind==='filters'&&document.documentElement.classList.contains('tv'));
  const onTv=document.documentElement.classList.contains('tv')&&((typeof tvSet!=='undefined'&&tvSet.open)||(typeof tvProf!=='undefined'&&tvProf.open));
  if(!keepPane)fiche=null;
  const syncPane=()=>{if(pcTwo()&&!tvUi()&&$('#v-catalogue')&&!$('#v-catalogue').hidden)try{paneSync()}catch(e){}};
  const finish=()=>{
    if(sheetCloseT){clearTimeout(sheetCloseT);sheetCloseT=null}
    const sh=$('#sheet');sh.classList.remove('closing');sh.hidden=true;$('#sheet-box').dataset.kind='';
    if(tvUi()){const tp=$('#tvprof');if(tp)tp.inert=false;}
    if(reopen){renderPartySheet('settings');syncPane();return}
    if(friend&&fbUser){syncPane();openFriend(friend,true,'');return}
    if(onTv){setTimeout(()=>{try{if(typeof tvSet!=='undefined'&&tvSet.open)tvSetFocus();else if(typeof tvProf!=='undefined'&&tvProf.open)tvProfFocus()}catch(e){}},0);return}
    if(sheetPrevFocus&&sheetPrevFocus.isConnected){try{sheetPrevFocus.focus({preventScroll:true})}catch(e){}}
    syncPane();
    try{autoEndCheck();lastTourCheck()}catch(e){}
  };
  const sh=$('#sheet');
  if(sh.hidden||prefersReduced()){finish();return}
  if(sh.classList.contains('closing'))return;
  sh.classList.add('closing');sheetCloseT=setTimeout(()=>{sheetCloseT=null;finish()},180);
}

function setView(v){
  stopAudio(false,STOP_SLOW);
  cancelAutoExtract();
  let goAmis=false;
  if(v==='ajouter')v='catalogue';
  if(v==='amis'){profState.sec='amis';profState.pcSec='amis';v='reglages';goAmis=true}
  else if(v==='reglages'&&!tvUi()){profState.sec='';profState.pcSec='profil'}
  if(tvUi()&&v!=='reglages'&&typeof tvProf!=='undefined'&&tvProf.open)closeTvProf();
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.v===v)));
  ['tirage','catalogue','reglages'].forEach(x=>$('#v-'+x).hidden=x!==v);
  if(v==='reglages'){if(tvUi())openTvProf();else renderProf()}
  if(v==='tirage'){try{showScreen();renderParty()}catch(e){}}
  if(v==='catalogue'){try{renderSugg()}catch(e){};if(tvUi()&&typeof tvSearchActive==='function'&&tvSearchActive())try{renderTvSearch()}catch(e){};try{paneSync()}catch(e){}}
  if(goAmis&&pcTwo()&&!tvUi())openProfSection('amis');else scrollTo(0,0);
  if(tvFocus)tvFocus();
  if(tvUi()&&v==='catalogue'){
    if(typeof tvSearchActive==='function'&&tvSearchActive()&&tvSearchFocusDefault()){/* focus dans les colonnes de la recherche */}
    else{const b=$('#empty-state:not([hidden]) .btn.main')||$('#list .card');if(b)try{b.focus({preventScroll:true})}catch(e){}}
  }
  if(window.KARA_SON)KARA_SON.update();
}
function renderPaneEmpty(){
  const pane=$('#pane-fiche');if(!pane)return;
  pane.hidden=false;pane.dataset.kind='empty';pane.removeAttribute('data-id');
  pane.innerHTML='<p class="pane-empty">Choisis une chanson</p>';
}
function highlightPane(){
  const on=pcTwo()&&!tvUi();
  document.querySelectorAll('#list button[data-id]').forEach(b=>{if(on&&b.dataset.id===paneId)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
}
function paneDraftFilled(){
  if(!fiche||!fiche.pane||fiche.id)return false;const d=fiche.draft||{};
  return !!(String(d.title||'').trim()||String(d.artist||'').trim()||String(d.year||'').trim()||String(d.style||'').trim()||String(d.link||'').trim()||d.mood||d.fav||d.nokar||d.lang||d.art);
}
function paneSync(){
  const pane=$('#pane-fiche'),view=$('#v-catalogue');if(!pane)return;
  if(!pcTwo()||tvUi()){
    pane.hidden=true;pane.innerHTML='';pane.removeAttribute('data-id');pane.dataset.kind='';
    if(fiche&&fiche.pane)fiche=null;
    highlightPane();return;
  }
  if(!view||view.hidden)return;
  const sh=$('#sheet');
  // étroit → large : une feuille de fiche ouverte passe dans le volet (jamais deux fiches à l'écran)
  if(!sh.hidden&&$('#sheet-box').dataset.kind==='song'&&fiche&&!fiche.pane){
    if(fiche.id){
      if(saveBlock()===false)return;
      const id=fiche.id;
      if(sheetCloseT){clearTimeout(sheetCloseT);sheetCloseT=null}
      sh.classList.remove('closing');sh.hidden=true;$('#sheet-box').dataset.kind='';fiche=null;
      paneId=id;openSheet(id,{pane:true});return;
    }
    if(sheetCloseT){clearTimeout(sheetCloseT);sheetCloseT=null}
    sh.classList.remove('closing');sh.hidden=true;$('#sheet-box').dataset.kind='';
    fiche.pane=true;pane.hidden=false;pane.dataset.id='';renderFiche();highlightPane();return;
  }
  const draft=!!(fiche&&fiche.pane&&!fiche.id);
  if(catLoading()||!all().length){
    if(draft){pane.hidden=false;highlightPane();return}
    pane.hidden=true;if(fiche&&fiche.pane)fiche=null;highlightPane();return;
  }
  const list=filtered(true);pane.hidden=false;
  if(draft){highlightPane();return} // brouillon de nouvelle chanson en cours : on le garde
  const cur=(fiche&&fiche.pane&&fiche.id)||paneId;
  const id=cur&&songs[cur]&&list.some(s=>s.id===cur)?cur:(list.length?list[0].id:null);
  if(fiche&&!fiche.pane){paneId=id;highlightPane();return} // feuille ouverte par-dessus
  if(!id){if(fiche&&fiche.pane)fiche=null;paneId=null;renderPaneEmpty();highlightPane();return}
  if(!fiche||!fiche.pane||fiche.id!==id||pane.dataset.id!==id){paneId=id;fiche=null;openSheet(id,{pane:true})}
  else highlightPane();
}


function parseDiff(v){v=String(v||'').trim().toLowerCase();if(/^[123]$/.test(v))return+v;if(v.startsWith('fac'))return 1;if(v.startsWith('dif'))return 3;if(v.startsWith('moy'))return 2;return 2}
function parseYear(v){const m=String(v||'').match(/\b(19|20)\d{2}\b/);return m?+m[0]:null}
function parseLang(v){v=String(v||'').trim().toLowerCase();if(!v)return'';const m={fr:/^(fr|fra|fre|fran)/,en:/^(en|eng|ang)/,es:/^(es|spa|esp)/,it:/^(it)/,de:/^(de|deu|ger|all)/,pt:/^(pt|por)/};for(const k in m)if(m[k].test(v))return k;return'other'}
function matchStyle(v){v=String(v||'').trim();if(!v)return'';const x=STYLES.find(s=>s.toLowerCase()===v.toLowerCase());return x||v}

/* events */
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;if(b.dataset.v==='tirage'&&!$('#v-tirage').hidden&&party&&party.cur&&!partyBusy){stopAudio();party.cur=null;partySave();showScreen();renderParty();return}setView(b.dataset.v)});
/* télé (#113) : dans les onglets du haut, ▼ descend dans la page Profil quand elle est ouverte sous le bandeau */
document.querySelector('nav.tabs').addEventListener('keydown',e=>{
  if(e.key!=='ArrowDown')return;
  if(typeof tvProf==='undefined'||!tvProf.open)return;
  const tp=$('#tvprof');if(!tp||!tp.classList.contains('tvprof-page'))return;
  e.preventDefault();e.stopPropagation();
  if(typeof tvProfFocus==='function')tvProfFocus(true);
});
$('#c-toggle').addEventListener('click',()=>openFilters('C'));
$('#app-version').textContent=APP_VERSION;
$('#c-sort').addEventListener('change',e=>{fC.sort=['artist','sung','recent'].includes(e.target.value)?e.target.value:'title';try{localStorage.setItem('karaoke-sort',fC.sort)}catch(x){}render()});
$('#q').addEventListener('input',e=>{
  fC.q=e.target.value;
  const q=fC.q.trim();
  localFound=q.length<2?[]:CLASSICS.filter(c=>norm(c[0]+' '+c[1]).includes(norm(q))).slice(0,5).map(c=>({title:c[0],artist:c[1],year:c[2],style:c[3],lang:c[4],langAuto:false,mood:c[5]}));
  found=[];searchErr=false;stopAudio();
  const st=$('#s-status');if(st)st.textContent='';
  const rt=$('#s-retry');if(rt)rt.hidden=true;
  render();
});
$('#q').addEventListener('keydown',e=>{if(e.key==='Enter'&&fC.q.trim()&&$('#saisie').hidden){e.preventDefault();searchItunes()}});
$('#s-go').addEventListener('click',searchItunes);
$('#s-retry').addEventListener('click',searchItunes);
$('#see-ideas').addEventListener('click',()=>{const z=$('#sugg');if(!z)return;z.scrollIntoView({block:'start',behavior:prefersReduced()?'auto':'smooth'})});
$('#imp-from-cat').addEventListener('click',()=>{setView('reglages');openProfSection('importer')});
$('#list').addEventListener('click',async e=>{const f=e.target.closest('button[data-lfav]');if(f){const o=songs[f.dataset.lfav];if(o)put(f.dataset.lfav,{...o,fav:!o.fav});return}const b=e.target.closest('button[data-id]');if(!b)return;if(tvUi()){openTvFiche(b.dataset.id);return}if(pcTwo()&&fiche&&fiche.pane&&!fiche.id){if(paneDraftFilled()){const ok=await askYesNo('Abandonner cette chanson ?');if(!ok||!songs[b.dataset.id])return}paneId=b.dataset.id;fiche=null;openSheet(b.dataset.id);return}openSheet(b.dataset.id)});
$('#tv-search').addEventListener('click',()=>{if(tvUi()&&typeof tvSearch==='function'&&tvSearch)tvSearch()});
$('#tv-qclear').addEventListener('click',()=>{if(!tvUi())return;tvSearchClear(true)});
$('#tv-filters').addEventListener('click',()=>{if(tvUi()&&typeof openTvFilters==='function')openTvFilters()});
$('#screen').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.open)openSheet(t.dataset.open);
  else if(t.dataset.go)setView(t.dataset.go);
});
function ficheClick(e){
  const inPane=e.currentTarget&&e.currentTarget.id==='pane-fiche';
  if(!inPane&&e.target.id==='sheet'){closeSheet();return}
  const t=e.target.closest('button');if(!t)return;
  const box=inPane?$('#pane-fiche'):$('#sheet-box');
  const kind=box.dataset.kind;
  if(kind==='song'&&fiche&&inPane===!!fiche.pane){
    const id=fiche.id;
    if(t.hasAttribute('data-close'))closeSheet();
    else if(t.dataset.yt){if(songs[t.dataset.yt])openPlayer({...songs[t.dataset.yt],id:t.dataset.yt})}
    else if(t.hasAttribute('data-ffav')){if(id)ficheSave(id,{fav:!songs[id].fav});else{fiche.draft.fav=!fiche.draft.fav;renderFiche()}}
    else if(t.hasAttribute('data-fmood')){const m=t.dataset.fmood;if(id)ficheSave(id,{mood:songs[id].mood===m?'':m,moodAuto:false,moodMine:true});else{fiche.draft.mood=fiche.draft.mood===m?'':m;renderFiche()}}
    else if(t.dataset.fdiff){if(id)ficheSave(id,{diff:+t.dataset.fdiff});else{fiche.draft.diff=t.dataset.fdiff;renderFiche()}}
    else if(t.hasAttribute('data-fnokar')){if(id)ficheSave(id,{nokar:!songs[id].nokar});else{fiche.draft.nokar=!fiche.draft.nokar;renderFiche()}}
    else if(t.hasAttribute('data-ftoggle')){if(fiche.open&&saveBlock()===false)return;fiche.open=!fiche.open;renderFiche();if(fiche.open){const ti=fq('#e-title');if(ti)ti.focus()}}
    else if(t.hasAttribute('data-eitunes'))ficheItunes();
    else if(t.dataset.efound!==undefined){const r=fiche.found&&fiche.found[+t.dataset.efound];if(!r)return;
      if(id){const s=songs[id],patch={title:r.title,artist:r.artist,year:r.year||s.year||null,style:STYLES.includes(r.style)?r.style:(r.style||s.style||''),art:r.art||s.art||'',meta:'ok',seq:undefined};
        if((r.year||null)!==(s.year||null))patch.yearMine=true;if(r.style&&r.style!==(s.style||''))patch.styleMine=true;ficheSave(id,patch)}
      else{const d=fiche.draft;if(r.year&&String(r.year)!==d.year)d.yearMine=true;if(r.style&&r.style!==d.style)d.styleMine=true;d.title=r.title;d.artist=r.artist;if(r.year)d.year=String(r.year);if(r.style)d.style=r.style;if(r.art)fiche.draft.art=r.art}
      fiche.found=null;fiche.note='';renderFiche()}
    else if(t.hasAttribute('data-fdel')){if(id)ficheDelete(id)}
    else if(t.hasAttribute('data-fcreate'))ficheCreate();
    return;
  }
  if(inPane)return;
  if(t.hasAttribute('data-close'))closeSheet();
  else if(t.dataset.fopen){filterOpen=filterOpen===t.dataset.fopen?'':t.dataset.fopen;renderFilters()}
  else if(t.dataset.fk){const F=filterFor==='T'?fT:fC;const cur=F[t.dataset.fk]||'';F[t.dataset.fk]=cur===t.dataset.fv?'':t.dataset.fv;render();renderFilters()}
  else if(t.dataset.ftog){const F=filterFor==='T'?fT:fC;F[t.dataset.ftog]=!F[t.dataset.ftog];render();renderFilters()}
  else if(t.hasAttribute('data-freset')){if(filterFor==='T')Object.assign(fT,{style:'',diff:'',era:'',lang:'',fav:false});else Object.assign(fC,{mood:'',style:'',diff:'',era:'',lang:'',fav:false});render();renderFilters()}
}
$('#sheet').addEventListener('click',ficheClick);
$('#pane-fiche').addEventListener('click',ficheClick);
// étiquettes qui ouvrent un choix de fichier (Importer « Un fichier », « Importer une photo ») : accessibles au clavier
document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.matches&&e.target.matches('label[for]')){
    const t=document.getElementById(e.target.getAttribute('for'));
    if(t&&t.type==='file'){e.preventDefault();t.click()}
  }
});
function ficheInput(e){
  const box=e.currentTarget&&e.currentTarget.id==='pane-fiche'?e.currentTarget:$('#sheet-box');
  if(!box||!fiche||box.dataset.kind!=='song'||fiche.id)return;
  if(!/^e-(title|artist|year)$/.test(e.target.id||''))return;
  const v=readBlock();if(!v)return;const d=fiche.draft;
  d.title=v.title;d.artist=v.artist;d.year=v.year;updateFicheHead();
}
function ficheChange(e){
  const box=e.currentTarget&&e.currentTarget.id==='pane-fiche'?e.currentTarget:$('#sheet-box');
  if(!box||!fiche||box.dataset.kind!=='song')return;
  if(e.target.id==='f-lang'){
    const k=e.target.value;
    if(fiche.id){ficheSave(fiche.id,{lang:k||undefined,langAuto:!k},{propLang:!!k});const s=fq('#f-lang');if(s)try{s.focus({preventScroll:true})}catch(x){}}
    else{fiche.draft.lang=k;renderFiche();const s=fq('#f-lang');if(s)try{s.focus({preventScroll:true})}catch(x){}}
    return;
  }
  if(/^e-(title|artist|year|style)$/.test(e.target.id||''))saveBlock();
}
$('#sheet').addEventListener('input',ficheInput);
$('#pane-fiche').addEventListener('input',ficheInput);
$('#sheet').addEventListener('change',ficheChange);
$('#pane-fiche').addEventListener('change',ficheChange);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheet').hidden&&$('#player').hidden){e.preventDefault();e.stopImmediatePropagation();closeSheet()}});

/* recherche iTunes */
// fondu : le son monte en 1,5 s au début, descend sur les 2,5 dernières secondes, et s'éteint en douceur quand on l'arrête
function fadeTo(a,v,ms,done){
  const from=a.volume,t0=performance.now(),dur=Math.max(1,ms);
  const id=(a.__fade=(a.__fade||0)+1);
  let raf=null,fallback=null,fini=false;
  const finish=()=>{
    if(fini)return;fini=true;
    if(raf)cancelAnimationFrame(raf);
    clearTimeout(fallback);
    try{a.volume=Math.max(0,Math.min(1,v))}catch(e){}
    if(done)done();
  };
  const step=now=>{
    if(fini||a.__fade!==id)return;
    const k=Math.min(1,(now-t0)/dur);
    try{a.volume=Math.max(0,Math.min(1,from+(v-from)*k))}catch(e){}
    if(k<1)raf=requestAnimationFrame(step);else finish();
  };
  // filet : même page cachée ou rAF ralenti, le fondu se termine et s'arrête (au plus tard ~1,15 s pour 1 s, < 1,5 s)
  fallback=setTimeout(()=>{if(a.__fade===id)finish()},dur+150);
  raf=requestAnimationFrame(step);
}
const STOP_FAST=350,STOP_SLOW=1000;
function stopAudio(quiet,fadeMs){
  pvGen++;
  if(!quiet)cancelAutoExtract();
  clearTimeout(gBtTimer);gBtTimer=null;
  if(audio){
    const a=audio,ms=fadeMs===undefined?STOP_FAST:Math.max(0,fadeMs);
    audio=null;a.ontimeupdate=null;
    if(ms<=0){try{a.pause()}catch(e){}}
    else fadeTo(a,0,ms,()=>{try{a.pause()}catch(e){}});
  }
  playing='';
  document.querySelectorAll('[data-play],[data-splay]').forEach(b=>{b.innerHTML=IC.play;b.setAttribute('aria-label','Écouter un extrait')});
  if(!quiet&&window.KARA_SON)KARA_SON.update();
}
// quitter la page / onglet du navigateur / téléphone verrouillé : l'extrait s'éteint en fondu (~1 s) et ne reprend pas
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stopAudio(false,STOP_SLOW)});
function playPreview(t,url){if(playing===url){stopAudio();return}stopAudio(true);const a=audio=new Audio(url);playing=url;a.volume=0;a.ontimeupdate=()=>{const r=a.duration-a.currentTime;if(r>0&&r<2.5&&!a.fading){a.fading=true;fadeTo(a,0,r*1000)}};audio.play().then(()=>{if(audio!==a){try{a.pause()}catch(e){};return}fadeTo(a,1,1500);t.innerHTML=IC.stop;t.setAttribute('aria-label','Arrêter l\'extrait')}).catch(()=>{if(audio===a)t.title='Lecture impossible'});audio.onended=()=>stopAudio();if(window.KARA_SON)KARA_SON.update()}
/* pochette du résultat dans le cadre d'ampoules (la pochette grandit sur ordinateur : 320 px) */
function bulbsHTML(s){const tv=document.documentElement.classList.contains('tv'),pc=!tv&&matchMedia('(min-width:761px)').matches;return '<div class="bulbs"><span class="cover '+(pc?'cover320':'cover200')+'">'+pic(s)+'</span></div>'}
function bulbsRing(W,H,d,base){
  const kx=Math.max(2,Math.round(W/(2.5*d))),ky=Math.max(2,Math.round(H/(2.5*d))),sx=W/kx,sy=H/ky;
  let h='',idx=0;
  for(let side=0;side<4;side++){
    const horiz=side===0||side===2,k=horiz?kx:ky,s=horiz?sx:sy;
    for(let j=0;j<k;j++){
      let x,y;
      if(side===0){x=base+j*s;y=base}else if(side===1){x=base+W;y=base+j*s}else if(side===2){x=base+W-j*s;y=base+H}else{x=base;y=base+H-j*s}
      h+='<span class="bulb'+(idx%2?' dim':'')+'" style="left:'+x.toFixed(1)+'px;top:'+y.toFixed(1)+'px"></span>';
      idx++;
    }
  }
  return h;
}
function placeBulbs(sc){
  sc.querySelectorAll('.bulbs').forEach(b=>{
    const cover=b.querySelector('.cover');if(!cover)return;
    const wide=document.documentElement.classList.contains('tv')||matchMedia('(min-width:761px)').matches;
    const d=wide?16:12,W=cover.offsetWidth+32;
    b.insertAdjacentHTML('beforeend',bulbsRing(W,W,d,16));
  });
}
/* le cadre vidéo réutilise exactement le composant .bulbs de la pochette, adapté au rectangle 16:9.
   Les ampoules sont centrées dans la bordure (padding) du cadre : la rangée va du milieu du padding
   gauche/droit au milieu du padding droit/bas (largeur du cadre - padding), donc aucune ne touche la vidéo. */
let plFrameRO=null;
function watchPlayerFrame(){
  if(typeof ResizeObserver!=='function')return;
  const f=document.querySelector('#player .pl-frame');if(!f||plFrameRO)return;
  plFrameRO=new ResizeObserver(()=>{const P=$('#player');if(P&&!P.hidden)placeVideoBulbs()});
  plFrameRO.observe(f);
}
function placeVideoBulbs(){
  const f=document.querySelector('#player .pl-frame');if(!f)return;
  watchPlayerFrame();
  [...f.children].forEach(c=>{if(c.classList&&c.classList.contains('bulb'))c.remove()});
  const pad=parseFloat(getComputedStyle(f).paddingLeft)||0,W=f.offsetWidth-pad,H=f.offsetHeight-pad;if(W<2||H<2)return;
  const tight=typeof playerLay==='function'&&(playerLay()==='phone'||playerLay()==='tv');
  f.insertAdjacentHTML('beforeend',bulbsRing(W,H,tight?8:16,pad/2));
}
/* l'extrait de 30 s se lance tout seul après le tirage (sans bouton visible sur le résultat) */
function autoExtract(title,artist){const t=document.createElement('button');t.dataset.xt=title||'';t.dataset.xa=artist||'';t.dataset.xauto='1';playExtract(t)}
/* bouton ▶ sur la pochette de la chanson tirée : extrait de 30 s trouvé sur Deezer (les liens d'extrait expirent : on le cherche à la demande, gardé 10 min) */
const pvCache={};
async function previewFor(title,artist){
  const k=norm(title)+'|'+norm(artist),c=pvCache[k];if(c&&Date.now()-c.at<6e5)return c.url;
  const pick=d=>{const l=(d&&Array.isArray(d.data)?d.data:[]).filter(x=>x&&x.preview);return l.find(x=>norm(x.title_short||x.title)===norm(title)&&sameArtist(artist,[x.artist&&x.artist.name]))||l.find(x=>sameArtist(artist,[x.artist&&x.artist.name]))||null};
  let x=pick(await deezer('search',{q:'artist:"'+artist+'" track:"'+stripVersions(title)+'"',limit:10}));
  if(!x)x=pick(await deezer('search',{q:stripVersions(title)+' '+artist,limit:10}));
  const url=x&&/^https:\/\/[a-z0-9-]+\.dzcdn\.net\//.test(x.preview)?x.preview:'';
  pvCache[k]={url,at:Date.now()};return url;
}
async function playExtract(t){
  if(playing&&t.innerHTML===IC.stop){stopAudio();return}
  const auto=t.dataset.xauto==='1',g=pvGen;
  t.disabled=true;t.classList.add('busy');
  try{
    const url=await previewFor(t.dataset.xt,t.dataset.xa);
    if(g!==pvGen)return;
    if(auto&&(document.visibilityState!=='visible'||!$('#player').hidden||$('#v-tirage').hidden||document.querySelector('.ask.gov')||!party||!party.cur||rebondWaiting(party.cur)))return;
    if(url)playPreview(t,url);else{t.title='Pas d\'extrait trouvé pour cette chanson';t.classList.add('none')}
  }
  catch(e){t.title='Extrait indisponible pour l\'instant (connexion ?)'}
  finally{t.disabled=false;t.classList.remove('busy')}
}
let localFound=[],searchErr=false;
/* ===== Recherche télé en deux colonnes (#113b) ===== */
let tvSr={q:'',gen:0,loading:false,err:false,autoFocus:false,pendingAdd:null,left:[],right:[]};
function tvSearchActive(){const v=$('#tv-search-view'),c=$('#v-catalogue');return !!(v&&!v.hidden&&c&&!c.hidden)}
function tvSearchFocusAfterBack(id,rank){
  if(!tvSearchActive())return false;
  const v=$('#tv-search-view');if(!v)return false;
  const rows=[...v.querySelectorAll('[data-tvsr-left]')];
  let el=id?rows.find(b=>b.dataset.tvsrLeft===id):null;
  if(!el&&rows.length){
    const i=Math.max(0,Math.min(Number.isFinite(rank)?rank:0,rows.length-1));
    el=rows[i];
  }
  if(!el)el=v.querySelector('[data-tvsr-right]');
  if(!el)el=$('#tv-qclear');
  if(el)try{el.focus({preventScroll:true});el.scrollIntoView&&el.scrollIntoView({block:'nearest'})}catch(e){}
  return true;
}
function tvSearchFocusDefault(){
  if(!tvSearchActive())return false;
  const v=$('#tv-search-view');if(!v)return false;
  const el=v.querySelector('[data-tvsr-left], [data-tvsr-right], [data-tvsr-retry]')||$('#tv-qclear');
  if(el)try{el.focus({preventScroll:true});el.scrollIntoView&&el.scrollIntoView({block:'nearest'})}catch(e){}
  return !!el;
}
function tvSearchRightItems(){
  const seen=new Set(),out=[];
  for(const r of [...localFound,...found]){
    if(!r||!r.title)continue;
    const k=norm(r.title)+'|'+norm(r.artist);
    if(seen.has(k)||inCatalogue(r.title,r.artist))continue;
    seen.add(k);out.push(r);
  }
  return out;
}
function tvSearchStart(q){
  const g=++tvSr.gen;
  const valid=()=>g===tvSr.gen&&fC.q.trim()===q&&tvUi();
  itunes(q,10,'',0).then(res=>{
    if(!valid())return;
    found=(res||[]).filter(r=>r&&r.trackName).map(fromItunes);
    tvSr.loading=false;tvSr.err=false;searchErr=false;
    if(tvSearchActive())renderTvSearch();
  }).catch(()=>{
    if(!valid())return;
    tvSr.loading=false;tvSr.err=true;searchErr=true;
    if(tvSearchActive())renderTvSearch();
  });
}
function tvSearchRowHTML(s,kind,i){
  const sub=esc(s.artist||(kind==='left'?'Artiste inconnu':''))+(s.year?' · '+esc(s.year):'');
  const attr=kind==='left'?'data-tvsr-left="'+esc(s.id)+'"':'data-tvsr-right="'+i+'"';
  return '<button class="tvsr-row" type="button" '+attr+'>'+pic(s,'tvsr-pic')
    +'<span class="tvsr-txt"><span class="tvsr-t">'+esc(s.title)+'</span><span class="tvsr-a">'+sub+'</span></span>'
    +(kind==='right'?'<span class="tvsr-add" aria-hidden="true">+ Ajouter</span>':'')+'</button>';
}
function renderTvSearch(){
  if(typeof tvUi==='function'&&!tvUi())return;
  const view=$('#tv-search-view');if(!view||view.hidden)return;
  const q=fC.q.trim();if(!q||!tvSearchActive())return;
  const left=filtered(true,true),right=tvSearchRightItems();
  tvSr.left=left;tvSr.right=right;
  const a=document.activeElement;
  let keep=null;
  if(a&&view.contains(a)){
    const row=a.closest('.tvsr-row');
    if(row){
      if(row.dataset.tvsrRetry!==undefined)keep={kind:'retry'};
      else if(row.dataset.tvsrLeft!==undefined)keep={kind:'left',id:row.dataset.tvsrLeft,index:left.findIndex(s=>s.id===row.dataset.tvsrLeft)};
      else if(row.dataset.tvsrRight!==undefined)keep={kind:'right',index:+row.dataset.tvsrRight};
    }
  }
  const pending=tvSr.pendingAdd;tvSr.pendingAdd=null;
  const nq=searchFold(q),allMatch=all().filter(s=>searchTextNorm(s).includes(nq)).length,hiddenN=Math.max(0,allMatch-left.length);
  const hiddenMsg=hiddenN?(hiddenN===1?'1 chanson masquée par tes filtres.':hiddenN+' chansons masquées par tes filtres.'):'';
  let leftHtml=left.length?left.map(s=>tvSearchRowHTML(s,'left')).join(''):'<p class="tvsr-state">Pas encore dans tes chansons.</p>';
  if(hiddenMsg)leftHtml=(left.length?leftHtml:'')+'<p class="tvsr-state tvsr-hidden">'+hiddenMsg+'</p>';
  let rightHtml=right.map((r,i)=>tvSearchRowHTML(r,'right',i)).join('');
  if(tvSr.loading)rightHtml+='<p class="tvsr-state">Recherche en ligne…</p>';
  else if(tvSr.err)rightHtml+='<p class="tvsr-state">La recherche en ligne ne répond pas.</p><button class="tvsr-row tvsr-retry" type="button" data-tvsr-retry="1"><span class="tvsr-txt"><span class="tvsr-t">Réessayer</span></span></button>';
  else if(!right.length)rightHtml='<p class="tvsr-state">Rien trouvé en ligne.</p>';
  view.innerHTML='<div class="tvsr">'
    +'<section class="tvsr-col" aria-label="Dans mes chansons"><div class="tvsr-head"><span class="tvsr-lab">Dans mes chansons</span> <span class="tvsr-count">· '+left.length+'</span></div><div class="tvsr-list" data-tvsr-col="left">'+leftHtml+'</div></section>'
    +'<section class="tvsr-col" aria-label="À ajouter"><div class="tvsr-head"><span class="tvsr-lab">À ajouter</span> <span class="tvsr-count">· '+right.length+'</span></div><div class="tvsr-list" data-tvsr-col="right">'+rightHtml+'</div></section>'
    +'</div>';
  const focusEl=el=>{if(!el)return;try{el.focus({preventScroll:true});el.scrollIntoView&&el.scrollIntoView({block:'nearest'})}catch(e){}};
  const leftRow=id=>view.querySelector('[data-tvsr-left="'+esc(id)+'"]');
  const rightRow=i=>view.querySelector('[data-tvsr-right="'+i+'"]');
  if(pending){
    if(right.length)focusEl(rightRow(Math.min(Math.max(0,pending.index),right.length-1)));
    else focusEl((pending.id&&leftRow(pending.id))||view.querySelector('[data-tvsr-left]'));
    tvSr.autoFocus=false;
    return;
  }
  if(keep){
    if(keep.kind==='left'){
      let el=left.find(s=>s.id===keep.id)?leftRow(keep.id):null;
      if(!el&&left.length)el=leftRow(left[Math.min(Math.max(0,keep.index),left.length-1)].id);
      if(el){focusEl(el);return}
    }else if(keep.kind==='right'&&right.length){
      focusEl(rightRow(Math.min(Math.max(0,keep.index),right.length-1)));return;
    }else if(keep.kind==='retry'&&tvSr.err){
      focusEl(view.querySelector('[data-tvsr-retry]'));return;
    }
  }
  if(tvSr.autoFocus){
    const a2=document.activeElement;
    const saisie=$('#saisie');
    if(saisie&&!saisie.hidden)return;
    const inSaisie=!!(a2&&a2.closest&&a2.closest('#saisie'));
    const libre=!a2||a2===document.body||a2===document.documentElement||a2.id==='q'||inSaisie;
    if(!libre)return;
    if(left.length){focusEl(view.querySelector('[data-tvsr-left]'));tvSr.autoFocus=false;return}
    if(right.length){focusEl(view.querySelector('[data-tvsr-right]'));tvSr.autoFocus=false;return}
    if(tvSr.err){focusEl(view.querySelector('[data-tvsr-retry]'));tvSr.autoFocus=false;return}
  }
}
function tvSearchAdd(i){
  const r=tvSr.right&&tvSr.right[i];if(!r)return;
  tvSr.pendingAdd={index:i,id:null};
  catKeys=null;
  const nid=addSuggestion(r);
  showToast('Ajoutée à mes chansons','Modifier',()=>openTvFiche(nid),false);
  tvSr.pendingAdd={index:i,id:nid};
  renderTvSearch();
}
function tvSearchClear(focusChercher){
  const q=$('#q');if(q)q.value='';
  resetAddSearch();
  if(focusChercher){const b=$('#tv-search');if(b)try{b.focus({preventScroll:true})}catch(e){}}
}
function tvSearchRetry(){
  const q=fC.q.trim();if(!q)return;
  tvSr.loading=true;tvSr.err=false;tvSr.autoFocus=true;
  renderTvSearch();
  tvSearchStart(q);
}
$('#tv-search-view').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!tvSearchActive())return;
  tvSr.autoFocus=false;
  if(t.dataset.tvsrLeft!==undefined){openTvFiche(t.dataset.tvsrLeft);return}
  if(t.dataset.tvsrRight!==undefined){tvSearchAdd(+t.dataset.tvsrRight);return}
  if(t.dataset.tvsrRetry!==undefined){tvSearchRetry();return}
});
document.addEventListener('keydown',e=>{
  if(!tvUi()||!tvSearchActive())return;
  const saisie=$('#saisie'),sheet=$('#sheet'),player=$('#player');
  if((saisie&&!saisie.hidden)||(sheet&&!sheet.hidden)||(player&&!player.hidden)||askNo)return;
  if(typeof tvCat!=='undefined'&&tvCat.open)return;
  if(typeof tvProf!=='undefined'&&tvProf.open)return;
  if(typeof tvSet!=='undefined'&&tvSet.open)return;
  const view=$('#tv-search-view'),a=document.activeElement;
  tvSr.autoFocus=false;
  const inHead=a&&a.closest&&a.closest('.tvhead-btns');
  if(e.key==='ArrowDown'&&inHead){
    e.preventDefault();e.stopPropagation();
    const f=view.querySelector('[data-tvsr-left], [data-tvsr-right], [data-tvsr-retry]');
    if(f)try{f.focus({preventScroll:true})}catch(x){}
    return;
  }
  if(!a||!view.contains(a))return;
  const row=a.closest&&a.closest('.tvsr-row');
  if(!row)return;
  if(e.key==='ArrowUp'){
    e.preventDefault();e.stopPropagation();
    const col=row.closest('[data-tvsr-col]'),rows=col?[...col.querySelectorAll('.tvsr-row')]:[],idx=rows.indexOf(row);
    if(idx<=0){const pill=$('#tv-qclear');if(pill)try{pill.focus({preventScroll:true})}catch(x){}}
    else{const b=rows[idx-1];try{b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}catch(x){}}
    return;
  }
  if(e.key==='ArrowDown'){
    e.preventDefault();e.stopPropagation();
    const col=row.closest('[data-tvsr-col]'),rows=col?[...col.querySelectorAll('.tvsr-row')]:[],idx=rows.indexOf(row);
    if(idx>=0&&idx<rows.length-1){const b=rows[idx+1];try{b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}catch(x){}}
    return;
  }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();e.stopPropagation();
    const colEl=row.closest('[data-tvsr-col]'),col=colEl?colEl.dataset.tvsrCol:'';
    const rows=colEl?[...colEl.querySelectorAll('.tvsr-row')]:[],idx=Math.max(0,rows.indexOf(row));
    const other=view.querySelector('[data-tvsr-col="'+(col==='left'?'right':'left')+'"]');
    const otherRows=other?[...other.querySelectorAll('.tvsr-row')]:[];
    if(!otherRows.length)return;
    const b=otherRows[Math.min(idx,otherRows.length-1)];
    try{b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}catch(x){}
    return;
  }
  if(e.keyCode===23&&e.key!=='Enter'){e.preventDefault();e.stopPropagation();row.click();return}
});
function resultRow(r,key,addAttr){
  const inCat=inCatalogue(r.title,r.artist);
  return '<li>'+pic(r)+'<div><div class="t">'+esc(r.title)+'</div><div class="a">'+esc(r.artist||'')+(r.year?' · '+esc(r.year):'')+(r.mood?' · '+MOODL[r.mood]:r.style?' · '+esc(r.style):'')+'</div></div><div class="acts">'+(r.preview?'<button class="btn icon" type="button" '+(addAttr==='data-sadd'?'data-splay':'data-play')+'="'+key+'" aria-label="Écouter un extrait">'+IC.play+'</button>':'')
   +(inCat?'<span class="done">✓ Déjà là</span>':'<button class="btn main icon" type="button" '+addAttr+'="'+key+'" aria-label="Ajouter '+esc(r.title)+'">'+IC.plus+'</button>')
   +(addAttr==='data-sadd'?'<button class="btn icon" type="button" data-sno="'+key+'" aria-label="Ne plus proposer '+esc(r.title)+'">'+IC.x+'</button>':'')+'</div></li>';
}
function renderResults(){
  catKeys=null;
  const ul=$('#results');if(!ul)return;
  ul.innerHTML=localFound.map((r,i)=>resultRow(r,'l'+i,'data-add')).join('')+found.map((r,i)=>resultRow(r,'i'+i,'data-add')).join('');
}
function itemFor(key){return key[0]==='l'?localFound[+key.slice(1)]:found[+key.slice(1)]}
function syncAddZone(){
  const zone=$('#add-zone');if(!zone)return;
  const total=all().length,q=fC.q.trim(),on=!!q&&total>0;
  const srOn=!!(tvUi()&&on&&!catLoading());
  zone.hidden=!total||srOn;
  $('#add-label').hidden=!on||srOn;$('#add-actions').hidden=!on||srOn;
  if(on&&!srOn)renderResults();else $('#results').innerHTML='';
}
let searchBusy=false;
async function searchItunes(){
  const q=fC.q.trim(),st=$('#s-status'),b=$('#s-go'),retry=$('#s-retry');
  if(!q||searchBusy)return;
  searchBusy=true;searchErr=false;found=[];b.disabled=true;retry.hidden=true;st.textContent='Recherche…';stopAudio();renderResults();
  try{
    const res=(await itunes(q,10,'',0)).filter(r=>r.trackName).map(fromItunes);
    if(fC.q.trim()!==q)return;
    found=res;
    st.textContent=found.length?'':'Rien trouvé sur iTunes : essaie avec le nom de l\'artiste, ou ajoute-la à la main.';
    renderResults();
  }catch(err){
    if(fC.q.trim()!==q)return;
    searchErr=true;st.textContent='iTunes ne répond pas pour l\'instant (connexion ou trop de recherches).';retry.hidden=false;
  }finally{searchBusy=false;b.disabled=false}
}
$('#results').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.play!==undefined){const r=itemFor(t.dataset.play);if(r&&r.preview)playPreview(t,r.preview)}
  else if(t.dataset.add!==undefined){const r=itemFor(t.dataset.add);if(!r)return;stopAudio();const nid=addSuggestion(r);resetAddSearch();showToast('Ajoutée à mes chansons','Modifier',()=>openSheet(nid),false)}
});

/* import + file d'attente iTunes */
let qRun=false,qPause=false,qNote='',qTotal=0,seqN=Date.now();
function loadQ(){try{qTotal=+(localStorage.getItem('karaoke-q-total')||0)}catch(e){qTotal=0}if(!pendingList().length)qTotal=0}
function saveQ(){try{localStorage.setItem('karaoke-q-total',String(qTotal))}catch(e){}}
function pendingList(){return all().filter(s=>s.meta==='pending').sort((a,b)=>(a.seq||0)-(b.seq||0))}
function enqueue(n){if(pendingList().length===n)qTotal=0;qTotal+=n;saveQ()}
function norm(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\(.*?\)|\[.*?\]/g,' ').replace(/\b(feat|ft)\b.*$/,' ').replace(/[^a-z0-9]+/g,' ').trim()}
function score(s,r){
  const t1=norm(s.title),t2=norm(r.title),a1=norm(s.artist),a2=norm(r.artist);let x=0;
  if(t1&&t1===t2)x+=3;else if(t1&&t2&&(t2.includes(t1)||t1.includes(t2)))x+=2;
  if(a1){if(a1===a2)x+=3;else if(a2&&(a2.includes(a1)||a1.includes(a2)))x+=2;else x-=2}
  return x;
}
function pickBestSong(s,res){
  let best=null,bs=-9,swap=false;
  for(const r of res){
    const sc=score(s,r);
    if(sc>bs){bs=sc;best=r;swap=false}
    // titre et artiste inversés (fréquent dans les titres de vidéos YouTube) : accepté si le score inversé est sûr (≥ 5) et dépasse le normal d'au moins 2
    if(s.artist){const sw=score({title:s.artist,artist:s.title},r);if(sw>=5&&sw>=sc+2&&sw>bs){bs=sw;best=r;swap=true}}
  }
  return{best,bs,swap,res:res||[]};
}
// année la plus ancienne parmi les résultats qui correspondent au même titre et au même artiste (score ≥ 5), années futures ignorées
function oldestYear(s,swap,res,extra){
  const nowY=new Date().getFullYear(),ys=[],sw={title:s.artist,artist:s.title};
  for(const r of res||[])if(r&&r.year&&(swap?score(sw,r):score(s,r))>=5)ys.push(r.year);
  if(extra)ys.push(extra);
  const ok=ys.filter(y=>Number.isInteger(y)&&y>1800&&y<=nowY);
  return ok.length?Math.min(...ok):null;
}
let dzInfoPause=0,dzWake=0;
// complément Deezer (recherche, puis fiche du titre et genre de l'album) : ne bloque jamais l'import, une erreur met Deezer de côté 1 minute
async function deezerInfo(s,needStyle){
  if(Date.now()<dzInfoPause||!/^https?:$/.test(location.protocol)||navigator.onLine===false)return null;
  const artist=s.artist||'',title=stripVersions(s.title||'');
  const map=x=>({id:x&&x.id,title:String(x&&(x.title_short||x.title)||''),artist:String(x&&x.artist&&x.artist.name||''),artistId:x&&x.artist&&x.artist.id,art:safeImg(x&&x.album&&(x.album.cover_big||x.album.cover_xl||x.album.cover_medium)),albumId:x&&x.album&&x.album.id});
  const search=async q=>{const d=await deezer('search',{q,limit:10});return (Array.isArray(d&&d.data)?d.data:[]).map(map).filter(x=>x.id&&x.title)};
  try{
    let res=await search('artist:"'+artist+'" track:"'+title+'"');
    let picked=pickBestSong(s,res);
    if(!picked.best||picked.bs<5){
      const free=await search((title+' '+artist).trim()).catch(()=>[]);
      if(free.length){res=res.concat(free);picked=pickBestSong(s,res)}
    }
    if(!picked.best||picked.bs<5)return null;
    const best=picked.best;let year=null,style='',art=best.art;
    try{
      const tr=await deezer('track/'+encodeURIComponent(best.id),{});
      const y=parseInt(String(tr&&(tr.release_date||(tr.album&&tr.album.release_date))||'').slice(0,4),10);
      if(y>1800&&y<=new Date().getFullYear())year=y;
      if(tr&&tr.album){const cov=tr.album.cover_big||tr.album.cover_xl||tr.album.cover_medium;if(cov)art=safeImg(cov)||art;if(tr.album.id)best.albumId=tr.album.id}
      if(tr&&tr.artist&&tr.artist.id!=null)best.artistId=tr.artist.id
    }catch(e){}
    if(needStyle&&best.albumId){try{const al=await deezer('album/'+encodeURIComponent(best.albumId),{});const gs=(al&&al.genres&&Array.isArray(al.genres.data)?al.genres.data:[]).map(g=>g&&g.name).filter(Boolean);for(const g of gs){const m=mapGenre(g);if(m&&m!=='Autre'){style=m;break}}}catch(e){}}
    return{best,bs:picked.bs,swap:picked.swap,year,style,art,artistId:best.artistId??null,res};
  }catch(e){dzInfoPause=Date.now()+60000;return null}
}
// garde-fou : une panne de Deezer ne retarde jamais fortement la file iTunes (15 s au plus ; un simple dépassement du délai ne met pas Deezer en pause)
async function deezerInfoSafe(s,needStyle){
  if(Date.now()<dzInfoPause||!/^https?:$/.test(location.protocol)||navigator.onLine===false)return null;
  let t=null;
  const r=await Promise.race([
    deezerInfo(s,needStyle),
    new Promise(res=>{t=setTimeout(()=>res(null),15000)})
  ]);
  clearTimeout(t);return r;
}
let artLangCache=null,artLangPending={};
// version du vote Deezer : vide une seule fois l'ancien cache (titres faibles comptés avant)
function ensureArtLangVersion(){
  try{
    if(localStorage.getItem('karaoke-artlang-v')!=='3'){
      localStorage.removeItem('karaoke-artlang');
      localStorage.setItem('karaoke-artlang-v','3');
      artLangCache=null;
    }
  }catch(e){}
}
function artLangStore(){
  if(artLangCache)return artLangCache;
  try{const o=JSON.parse(localStorage.getItem('karaoke-artlang')||'{}');artLangCache=o&&typeof o==='object'&&!Array.isArray(o)?o:{}}catch(e){artLangCache={}}
  return artLangCache;
}
function saveArtLangStore(){
  if(!artLangCache)return;
  try{
    const now=Date.now(),keep={};
    for(const [k,v] of Object.entries(artLangCache))if(v&&now-(+v.at||0)<30*864e5&&typeof v.l==='string')keep[k]={l:v.l,at:+v.at};
    artLangCache=Object.fromEntries(Object.entries(keep).sort((a,b)=>b[1].at-a[1].at).slice(0,500));
    localStorage.setItem('karaoke-artlang',JSON.stringify(artLangCache));
  }catch(e){}
}
async function artistLangDzRaw(cle,artist,knownId){
  const cache=artLangStore(),now=Date.now(),c=cache[cle];
  if(c&&now-(+c.at||0)<30*864e5)return typeof c.l==='string'?c.l:'';
  try{
    let id=knownId||null;
    if(!id){
      const d=await deezer('search/artist',{q:artist,limit:5});
      const list=Array.isArray(d&&d.data)?d.data:[];
      const hit=list.find(x=>x&&x.id!=null&&norm(x.name)===cle); // correspondance exacte seulement (pas de « contient »)
      if(hit)id=hit.id;
    }
    if(!id){cache[cle]={l:'',at:Date.now()};saveArtLangStore();return ''}
    const top=await deezer('artist/'+encodeURIComponent(id)+'/top',{limit:30});
    const cnt={};let total=0;
    for(const x of (Array.isArray(top&&top.data)?top.data:[])){
      const t=String(x&&(x.title_short||x.title)||'');if(!t)continue;
      const g=guessTitleLangStrong(t);if(g.l&&g.sc>=2&&g.margin>=2){cnt[g.l]=(cnt[g.l]||0)+1;total++}
    }
    let best='',n=0;for(const [l,v] of Object.entries(cnt))if(v>n){best=l;n=v}
    const out=best&&n>=3&&total&&n/total>=0.6?best:'';
    cache[cle]={l:out,at:Date.now()};saveArtLangStore();return out;
  }catch(e){
    // pas de réponse : on met Deezer de côté sauf si simplement hors ligne ou file://
    if(navigator.onLine!==false&&/^https?:$/.test(location.protocol))dzInfoPause=Date.now()+60000;
    return null;
  }
}
// langue d'un artiste d'après ses meilleurs titres Deezer (au moins 3 titres et ≥ 60 % des titres reconnus), cache 30 jours par artiste normalisé
// renvoie null si Deezer n'a pas répondu (pause, erreur, délai, hors ligne), '' s'il a répondu sans langue nette
function artistLangDz(artist,knownId){
  const cle=norm(artist);if(!cle)return Promise.resolve('');
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false)return Promise.resolve(null);
  if(Date.now()<dzInfoPause)return Promise.resolve(null);
  const cache=artLangStore(),c=cache[cle];
  if(c&&Date.now()-(+c.at||0)<30*864e5)return Promise.resolve(typeof c.l==='string'?c.l:'');
  let raw=artLangPending[cle];
  if(!raw){
    const p=artistLangDzRaw(cle,artist,knownId);
    raw=p.then(v=>{if(artLangPending[cle]===raw)delete artLangPending[cle];return v},()=>{if(artLangPending[cle]===raw)delete artLangPending[cle];return null});
    artLangPending[cle]=raw; // gardé jusqu'à la vraie fin : pas de second search+top après le délai de 15 s
  }
  return new Promise(resolve=>{
    let done=false;
    const t=setTimeout(()=>{if(!done){done=true;resolve(null)}},15000);
    raw.then(v=>{if(!done){done=true;clearTimeout(t);resolve(v)}});
  });
}
function langEligible(s,review){return review?s.langAuto===true:(!s.lang&&s.langAuto!==false)}
function applyArtistLangToEligible(artist,lang,review){
  const cle=norm(artist);if(!cle||!lang)return false;
  let ch=false;
  for(const [id,s] of Object.entries(songs)){
    if(norm(s.artist)!==cle||!langEligible(s,review))continue;
    if(langLocalStrong(s))continue; // titre clair ou style prioritaire
    if(s.lang===lang)continue;
    put(id,{...s,lang,langAuto:true});ch=true;
  }
  return ch;
}
// ordre : titre clair → style Variété française → artistLang (catalogue) → artistLangDz → titre faible → ''
// review=true : revoit aussi une langue devinée non vide (langAuto===true) ; '' recalculé ne l'efface jamais
async function fillLangFor(id,artistId,guard,review){
  const s=songs[id];if(!s||!langEligible(s,review))return false;
  const c=langLocalChoice(s,id,review);
  const applyWeak=()=>{
    if(!c.weak)return false;
    const cur=songs[id];if(!cur||!langEligible(cur,review))return false;
    if(cur.lang&&!review)return false;
    if(cur.lang!==c.weak||cur.langAuto!==true)put(id,{...cur,lang:c.weak,langAuto:true});
    return true;
  };
  if(c.l){
    if(s.lang!==c.l)put(id,{...s,lang:c.l,langAuto:true});
    return true;
  }
  const l=await artistLangDz(s.artist,artistId);
  if(l===null){ // pas de réponse Deezer : appliquer quand même le titre faible s'il existe, la langue sera revue plus tard
    if(!guard||guard())applyWeak();
    return null;
  }
  if(guard&&!guard())return false;
  if(l)return applyArtistLangToEligible(s.artist,l,review);
  applyWeak();
  return false;
}
async function lookup(id){
  const s=songs[id];if(!s)return;
  const pick=!!s.pick; // chanson choisie à l'écran (recherche, idée, ami) : titre, artiste et pochette gardés tels quels
  const dz=await deezerInfoSafe(s,true); // Deezer d'abord (style demandé pour savoir s'il est reconnu)
  if(!songs[id])return;
  const dzSafe=!!(dz&&dz.bs>=5),dzStyleOk=!!(dz&&dz.style&&dz.style!=='Autre');
  if(dzSafe&&dz.year&&dzStyleOk){ // Deezer sûr avec année et style reconnu : aucun appel iTunes
    const u={...songs[id]};
    if(!pick&&dz.swap&&s.artist){u.title=s.artist;u.artist=s.title}
    if(!u.artist&&dz.best)u.artist=dz.best.artist;
    const nowY=new Date().getFullYear(),curY=Number.isInteger(u.year)&&u.year>=1900&&u.year<=nowY?u.year:null;
    const y=curY&&dz.year?Math.min(curY,dz.year):(dz.year||curY);
    if(!u.yearMine&&y&&u.year!==y)u.year=y;
    if(!u.styleMine)u.style=dz.style;
    if(!u.art&&dz.art)u.art=dz.art;
    u.meta='ok';if(dz.best)u.itunes=dz.best.title+' — '+dz.best.artist;
    delete u.seq;delete u.pick;put(id,u);if(!u.mood)autoMood(id);
  }else{
    // sinon iTunes comme aujourd'hui, en réutilisant le résultat Deezer déjà obtenu
    const res=(await itunes((s.title+' '+(s.artist||'')).trim(),15)).filter(r=>r.trackName).map(fromItunes);
    if(!songs[id])return;
    const it=pickBestSong(s,res);
    const itOk=!!(it.best&&it.bs>=2);
    const itMeta=itOk?(norm(s.artist)&&it.bs>=4?'ok':'check'):'miss';
    const u={...songs[id]};let style='';
    if(itOk){
      if(!pick&&it.swap){u.title=s.artist;u.artist=s.title}
      if(!u.artist)u.artist=it.best.artist;
      style=it.best.style||'';
      if(!u.art&&it.best.art)u.art=it.best.art;
      u.meta=itMeta;u.itunes=it.best.title+' — '+it.best.artist;
    }else u.meta='miss';
    if(dzSafe){
      if(itMeta!=='ok'){
        if(!pick&&dz.swap&&!it.swap){u.title=s.artist;u.artist=s.title}
        if(dz.style&&dz.style!=='Autre')style=dz.style;else if(!style||style==='Autre')style=dz.style||style;
        if(!u.art&&dz.art)u.art=dz.art;
        u.meta='ok';
        if(!u.itunes&&dz.best)u.itunes=dz.best.title+' — '+dz.best.artist;
      }else{
        if((!style||style==='Autre')&&dz.style)style=dz.style;
        if(!u.art&&dz.art)u.art=dz.art;
      }
    }
    const swapForYear=pick?false:(itMeta!=='miss'?it.swap:(dzSafe?dz.swap:it.swap));
    let y=oldestYear(s,swapForYear,res,dzSafe?dz.year:null);
    if(pick){ // résultat choisi : une inversion de titre/artiste dans les infos ne cache pas l'année la plus ancienne
      const y2=oldestYear(s,true,res,null);if(y2&&(!y||y2<y))y=y2;
      const nowY=new Date().getFullYear();if(Number.isInteger(u.year)&&u.year>=1900&&u.year<=nowY)y=y?Math.min(y,u.year):u.year;
    }
    if(!u.yearMine&&y)u.year=y;
    if(!u.styleMine&&style&&u.style!==style&&!(style==='Autre'&&u.style&&u.style!=='Autre'))u.style=style;
    delete u.seq;delete u.pick;put(id,u);if(!u.mood)autoMood(id);
  }
  if(!songs[id])return;
  if(!songs[id].lang&&songs[id].langAuto!==false){
    // ne fait pas attendre la file d'import : la langue Deezer arrive plus tard par put
    try{fillLangFor(id,dz&&dz.artistId,()=>!!songs[id],false).catch(()=>{})}catch(e){}
  }
}
// passage automatique une fois par appareil : recalculer année et style (jamais à la main) et compléter la pochette absente, sans toucher au reste
function applyRecheck(id,s,it,dz,deezerOnly){
  const itSafe=!deezerOnly&&!!(it&&it.best&&it.bs>=5),dzSafe=!!(dz&&dz.bs>=5);
  if(!itSafe&&!dzSafe)return false;
  const u={...songs[id]},swap=itSafe?it.swap:dz.swap;
  let y;
  if(deezerOnly){ // Deezer seul : garder une année actuelle plausible plus ancienne que l'année Deezer (réédition)
    const nowY=new Date().getFullYear(),cur=Number.isInteger(u.year)&&u.year>=1900&&u.year<=nowY?u.year:null,dy=Number.isInteger(dz.year)?dz.year:null;
    y=cur&&dy?Math.min(cur,dy):(dy||cur||null);
  }else y=oldestYear(s,swap,it.res,dzSafe?dz.year:null);
  let style='';
  if(itSafe)style=it.best.style||'';
  if(!itSafe)style=dzSafe?(dz.style||''):'';
  else if(dzSafe&&(!style||style==='Autre')&&dz.style)style=dz.style;
  let changed=false;
  if(!u.yearMine&&y&&u.year!==y){u.year=y;changed=true}
  if(!u.styleMine&&style&&u.style!==style&&!(style==='Autre'&&u.style&&u.style!=='Autre')){u.style=style;changed=true}
  if(!u.art){const art=(itSafe&&it.best.art)||(dzSafe&&dz.art)||'';if(art){u.art=art;changed=true}}
  if(!changed)return false;
  delete u.seq;put(id,u);return true;
}
let recheckBusy=false,recheckProgress=null,recheckFailUntil=0;
function recheckBilanText(n){
  n=Number(n)||0;
  if(!n)return 'Infos vérifiées : tout était déjà juste';
  return 'Infos vérifiées : '+n+' chanson'+(n>1?'s':'')+' corrigée'+(n>1?'s':'');
}
function recheckLineText(){
  if(recheckProgress)return 'Vérification des infos : '+recheckProgress.processed+' sur '+recheckProgress.total;
  let b=null;try{b=JSON.parse(localStorage.getItem('karaoke-recheck-bilan')||'null')}catch(e){}
  if(b&&Number.isFinite(+b.at)&&Number.isFinite(+b.n)){
    if(Date.now()-(+b.at)<7*864e5)return recheckBilanText(b.n);
    try{localStorage.removeItem('karaoke-recheck-bilan')}catch(e){}
  }
  let raw=null;try{raw=localStorage.getItem('karaoke-recheck')}catch(e){}
  if(raw&&raw!=='1'){try{const o=JSON.parse(raw);if(o&&Array.isArray(o.done)&&o.done.length){const total=Object.keys(songs).length;if(total)return 'Vérification des infos : '+o.done.length+' sur '+total}}catch(e){}}
  return '';
}
function renderRecheck(){
  const el=$('#recheck-line');if(!el)return;
  const t=recheckLineText();el.textContent=t;el.hidden=!t;
}
async function recheckAll(){
  if(recheckBusy)return;
  if(TEST&&TEST.recheck!==true)return; // en test local : seulement si le test le demande (KARA_TEST.recheck)
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false)return;
  if(Date.now()<recheckFailUntil)return;
  let raw=null;try{raw=localStorage.getItem('karaoke-recheck')}catch(e){}
  if(raw==='1')return;
  let done=[],corrections=0;if(raw){try{const o=JSON.parse(raw);if(o&&Array.isArray(o.done)){done=o.done.slice();corrections=Number(o.n)||0}}catch(e){}}
  const uid0=accUid,emptySongs=()=>!Object.keys(songs).length;
  if(emptySongs())return;
  recheckBusy=true;
  let offlinePause=false,completed=false;
  const showProgress=()=>{
    const ids=Object.keys(songs),total=ids.length;if(!total)return;
    let processed=0;for(const id of ids){const s=songs[id];if(s&&done.includes(songKey(s)))processed++;}
    recheckProgress={processed,total};renderRecheck();
  };
  try{
    const saveProg=()=>{try{localStorage.setItem('karaoke-recheck',JSON.stringify({done,n:corrections}))}catch(e){}};
    let fails=0;
    showProgress();
    for(;;){
      if(accUid!==uid0||emptySongs())return;
      const ids=Object.keys(songs);
      for(const id of ids){
        if(accUid!==uid0||emptySongs())return;
        const s=songs[id];if(!s)continue;const k=songKey(s);if(done.includes(k))continue;
        for(;;){
          if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){offlinePause=true;return;} // hors ligne : on garde le dernier compteur affiché, reprise plus tard
          if(!pendingList().length&&!qRun&&!itQ.length&&!itRunning)break;
          await wait(1500); // en attente de la file d'import : le dernier compteur reste affiché
          if(accUid!==uid0||emptySongs())return;
        }
        if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){offlinePause=true;return;}
        let dz=null;try{dz=await deezerInfoSafe(s,!s.styleMine)}catch(e){dz=null} // les erreurs Deezer ne comptent pas comme échecs
        if(accUid!==uid0||emptySongs())return;
        const applyIt=(it,deezerOnly)=>{
          if(!songs[id])return;
          const before=songKey(songs[id]);
          if(applyRecheck(id,s,it,dz,deezerOnly))corrections++;
          // une inversion titre/artiste éventuelle ajoute aussi la nouvelle clé au passage fait
          const after=songs[id]&&songKey(songs[id]);
          if(after&&after!==before&&!done.includes(after))done.push(after);
        };
        if(dz&&dz.bs>=5&&dz.year){ // Deezer sûr avec une année : pas d'appel iTunes pour cette chanson
          applyIt(null,true);
          fails=0;
        }else{
          let ok=false;
          while(!ok){
            try{
              const res=(await itunes((s.title+' '+(s.artist||'')).trim(),15,'',2)).filter(r=>r.trackName).map(fromItunes);
              if(accUid!==uid0||emptySongs())return;
              applyIt(pickBestSong(s,res),false);
              fails=0;ok=true;
            }catch(e){
              if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){offlinePause=true;return;}
              fails++;
              if(fails>=3){recheckFailUntil=Date.now()+10*60000;return;} // pas de nouvelle tentative avant 10 minutes (l'événement online peut relancer)
              await wait(60000);
              if(accUid!==uid0||emptySongs())return;
              if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){offlinePause=true;return;}
            }
          }
        }
        if(songs[id]){
          try{await fillLangFor(id,dz&&dz.artistId,()=>accUid===uid0&&!emptySongs(),true)}catch(e){}
          if(accUid!==uid0||emptySongs())return;
          if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){offlinePause=true;return;}
        }
        if(!done.includes(k))done.push(k);
        saveProg();
        showProgress();
      }
      if(accUid!==uid0||emptySongs())return;
      const remaining=Object.keys(songs).filter(id=>songs[id]&&!done.includes(songKey(songs[id])));
      if(!remaining.length)break;
      showProgress(); // de nouvelles chansons sont arrivées pendant la passe : on refait une passe sur celles-là
    }
    if(accUid!==uid0||emptySongs())return;
    try{localStorage.setItem('karaoke-recheck-bilan',JSON.stringify({n:corrections,at:Date.now()}));localStorage.setItem('karaoke-recheck','1')}catch(e){}
    completed=true;
  }finally{
    recheckBusy=false;
    if(!offlinePause){recheckProgress=null;renderRecheck();}
  }
  if(completed){try{langFixAll()}catch(e){}}
}
function recheckManual(){
  const msg=$('#recheck-msg');
  if(recheckBusy||langFixBusy){if(msg)msg.textContent='Une vérification est déjà en cours.';return}
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false){if(msg)msg.textContent='Pas de connexion : réessaie quand tu es en ligne.';return}
  if(!Object.keys(songs).length){if(msg)msg.textContent='Tu n\'as pas encore de chansons.';return}
  try{
    localStorage.removeItem('karaoke-recheck');
    localStorage.removeItem('karaoke-langfix');
    localStorage.removeItem('karaoke-langfix3');
    localStorage.removeItem('karaoke-recheck-bilan');
    localStorage.removeItem('karaoke-langessai');langEssaiCache={};
    const o=JSON.parse(localStorage.getItem('karaoke-artlang')||'{}')||{};
    const keep={};for(const [k,v] of Object.entries(o))if(v&&typeof v.l==='string'&&v.l!=='')keep[k]=v;
    localStorage.setItem('karaoke-artlang',JSON.stringify(keep));
    artLangCache=keep;
  }catch(e){}
  recheckFailUntil=0;
  recheckProgress=null;
  renderRecheck();
  if(msg)msg.textContent='Vérification lancée. Suis l\'avancement dans À propos.';
  try{recheckAll()}catch(e){}
}
// passage unique séparé pour les appareils où la revérification est déjà terminée : revoit les langues automatiques (vides ou devinées), sans rien afficher
let langFixBusy=false;
async function langFixAll(){
  if(langFixBusy)return;
  if(TEST&&TEST.langfix!==true)return; // en test local : seulement si le test le demande (KARA_TEST.langfix)
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false)return;
  if(Date.now()<recheckFailUntil)return;
  let rf=null,lf=null;try{rf=localStorage.getItem('karaoke-recheck');lf=localStorage.getItem('karaoke-langfix3')}catch(e){}
  if(lf==='1'||rf!=='1')return;
  const uid0=accUid,emptySongs=()=>!Object.keys(songs).length,offline=()=>!/^https?:$/.test(location.protocol)||navigator.onLine===false;
  if(emptySongs())return;
  const todo=Object.keys(songs).filter(id=>{const s=songs[id];return s&&s.langAuto===true});
  if(!todo.length){try{localStorage.setItem('karaoke-langfix3','1')}catch(e){}return;}
  langFixBusy=true;
  try{
    for(const id of Object.keys(songs)){
      if(accUid!==uid0||emptySongs()||offline())return;
      const s=songs[id];if(!s||s.langAuto!==true)continue;
      for(;;){
        if(accUid!==uid0||emptySongs()||offline())return;
        if(!pendingList().length&&!qRun&&!itQ.length&&!itRunning)break;
        await wait(1500);
      }
      let res=null;try{res=await fillLangFor(id,null,()=>accUid===uid0&&!emptySongs(),true)}catch(e){res=null}
      if(res===null){ // pas de réponse Deezer (pause, erreur, délai) : attendre la fin de la pause puis un 2e essai
        if(accUid!==uid0||emptySongs()||offline())return;
        if(Date.now()<dzInfoPause){const w=dzInfoPause-Date.now();if(w>0)await wait(w+50)}
        if(accUid!==uid0||emptySongs()||offline())return;
        try{res=await fillLangFor(id,null,()=>accUid===uid0&&!emptySongs(),true)}catch(e){res=null}
        if(res===null){ // toujours pas de réponse : ne pas poser le drapeau, même délai de 10 min que recheckAll
          if(accUid!==uid0||emptySongs()||offline())return;
          recheckFailUntil=Date.now()+10*60000;return;
        }
      }
      if(accUid!==uid0||emptySongs()||offline())return;
    }
    if(accUid!==uid0||emptySongs()||offline())return;
    try{localStorage.setItem('karaoke-langfix3','1')}catch(e){}
  }finally{langFixBusy=false}
}
function showQueue(){
  const pend=pendingList().length,box=$('#queue'),done=Math.max(0,qTotal-pend);
  if(!qTotal&&!pend){box.hidden=true;showSync();return}
  box.hidden=false;
  const tot=Math.max(qTotal,pend);
  $('#q-bar').style.width=(tot?Math.round(done/tot*100):100)+'%';
  if(pend){
    const min=Math.max(1,Math.round(pend*3.4/60));
    $('#q-text').textContent=qNote||('Infos iTunes : '+done+' sur '+tot+(qPause||!qRun?' (en pause)':' · environ '+min+' min restante'+(min>1?'s':'')));
    $('#q-acts').innerHTML=qRun&&!qPause?'<button class="btn" type="button" data-q="pause">Mettre en pause</button>':'<button class="btn main" type="button" data-q="run">Reprendre</button>';
    setStatus('Infos iTunes : '+done+' sur '+tot,'busy');
  }else{
    $('#q-text').textContent='Terminé : '+tot+' chanson'+(tot>1?'s':'')+' traitée'+(tot>1?'s':'')+'.';
    $('#q-acts').innerHTML='<button class="btn" type="button" data-q="hide">Masquer</button>';
    showSync();
  }
}
async function runQueue(){
  if(qRun)return;qRun=true;qPause=false;qNote='';let fails=0;showQueue();
  while(!qPause){
    const next=pendingList()[0];if(!next)break;
    try{await lookup(next.id);fails=0}
    catch(e){
      fails++;
      if(fails>=3){qPause=true;qNote='iTunes ne répond plus. Réessaie plus tard avec « Reprendre ».';break}
      qNote='iTunes ne répond pas, nouvel essai dans une minute…';showQueue();await wait(60000);qNote='';continue;
    }
    showQueue();
  }
  qRun=false;if(!pendingList().length){qNote=''}showQueue();
  if(!pendingList().length){try{recheckAll()}catch(e){}try{langFixAll()}catch(e){}}
}
$('#q-acts').addEventListener('click',e=>{
  const t=e.target.closest('button[data-q]');if(!t)return;const a=t.dataset.q;
  if(a==='pause'){qPause=true;showQueue()}
  else if(a==='run'){qNote='';runQueue()}
  else if(a==='hide'){qTotal=0;saveQ();showQueue()}
});
/* lecture des fichiers d'import (CSV, TXT, exports Excel abîmés) */
const VERSION_RE=/\b(live|remaster(ed)?|version|mix|edit|mono|stereo|deluxe|expanded|acoustic|karaok\w*|instrumental|lyrics?|official|officiel(le)?|clip|paroles|video|vid[ée]o|audio|soundtrack|feat\.?|ft\.?|avec|with|bonus|demo|hd|key)\b|^\s*\d{4}\s*$/i;
function stripVersions(t){
  let prev;
  do{prev=t;t=t.replace(/\s*[\(\[]([^\(\)\[\]]*)[\)\]]/g,(m,inner)=>VERSION_RE.test(inner)?'':m)}while(t!==prev);
  // « feat. / ft. / featuring » en fin de titre (hors parenthèses) : on retire la fin, jamais tout ce qui suit un tiret
  t=t.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+[^\(\)\[\]]*$/i,'');
  t=t.replace(/\s*[\(\[][^\)\]]*$/,m=>VERSION_RE.test(m)?'':m);
  // « - suffixe » : retiré s'il commence par un mot de version, s'il est une année seule, ou s'il est court (≤ 4 mots) avec un mot de version ;
  // jamais s'il contient « feat/ft/featuring » (cas « Artiste - Titre ft. X » : le titre doit rester)
  t=t.replace(/\s+-\s+([^-]*)$/,(m,inner)=>{
    const x=inner.trim();if(!x)return m;
    if(/\b(?:feat\.?|ft\.?|featuring)\b/i.test(x))return m;
    const words=x.split(/\s+/).filter(Boolean),first=(words[0]||'').replace(/^[(\[]|[)\]]$/g,'');
    const starts=VERSION_RE.test(first)||/^\d{4}$/.test(x),has=words.some(w=>VERSION_RE.test(w));
    return starts||(words.length<=4&&has)?'':m;
  });
  return t.replace(/\s+/g,' ').trim();
}
function fromKaraokeChannel(title,artist){
  if(!/karaok|backing track|karafun|instrumental|arrangement/i.test(artist)&&!/karaok/i.test(title))return null;
  let t=title.split('|')[0];
  let prev;do{prev=t;t=t.replace(/\s*[\(\[][^\(\)\[\]]*[\)\]]/g,'')}while(t!==prev);
  const parts=t.split(/\s+-\s+/).map(x=>x.trim()).filter(p=>p&&!/karaok|instrumental|lyrics/i.test(p));
  if(parts.length<2)return{title:stripVersions(parts[0]||title),artist:''};
  const a=parts[1].replace(/\b(lower|higher|male|female|key|hd|slow|piano|with lyrics)\b/gi,'').replace(/\s+/g,' ').trim();
  return{title:parts[0],artist:a};
}
function splitCSV(line,d){
  const out=[];let cur='',q=false;
  for(let i=0;i<line.length;i++){const c=line[i];
    if(q){if(c==='"'){if(line[i+1]==='"'){cur+='"';i++}else q=false}else cur+=c}
    else if(c==='"')q=true;else if(c===d){out.push(cur);cur=''}else cur+=c}
  out.push(cur);return out.map(x=>x.trim());
}
function repairLine(l){
  l=l.replace(/;+\s*$/,'');
  if(/^".*,"".*"$/.test(l))l=l.replace(/";"/g,';').slice(1,-1).replace(/""/g,'"');
  return l;
}
function findCol(h,re){return h.findIndex(x=>re.test(x))}
function parseImport(text){
  const lines=text.replace(/^﻿/,'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(repairLine);
  if(!lines.length)return[];
  const head=lines[0];
  const d=[',',';','\t'].map(c=>[c,splitCSV(head,c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const h=splitCSV(head,d).map(x=>x.toLowerCase().replace(/[;"]/g,'').trim());
  const ti=findCol(h,/^(title|titre|track ?name|song|song ?name|chanson|morceau|name|nom|track)$/);
  const rows=[];
  if(ti>=0){
    const ar=findCol(h,/^(artist|artists|artiste|artistes|artist ?name|interprète|interprete|channel|chaîne)$/);
    const yr=findCol(h,/^(year|année|annee|release ?date|date)$/);
    const lgc=findCol(h,/^(language|langue|lang)$/),mdc=findCol(h,/^(ambiance|mood|humeur)$/);
    const lkc=findCol(h,/^(lien|lien karaoké|lien karaoke|link|url)$/),fvc=findCol(h,/^(favori|favoris|favorite|fav)$/),sgc=findCol(h,/^(chantée|chantee|fois chantée|nombre de fois chantée|sung)$/),lsc=findCol(h,/^(dernière fois|derniere fois|dernière fois chantée|last sung)$/);
    const st=findCol(h,/^(genre|style)$/);
    const df=findCol(h,/^(difficulty|difficulté|difficulte|niveau)$/);
    for(const l of lines.slice(1)){
      const c=splitCSV(l,d);let title=c[ti]||'',artist=ar>=0?c[ar]||'':'';
      if(!title)continue;
      const k=fromKaraokeChannel(title,artist);
      if(k){title=k.title;artist=k.artist}else title=stripVersions(title);
      artist=artist.replace(/\s+-\s+Topic$/i,'').trim();
      rows.push({title,artist,style:st>=0?c[st]:'',diff:df>=0?c[df]:'',year:yr>=0?c[yr]:'',lang:lgc>=0?c[lgc]:'',mood:mdc>=0?c[mdc]:'',link:lkc>=0?c[lkc]:'',fav:fvc>=0?c[fvc]:'',sung:sgc>=0?c[sgc]:'',lastSung:lsc>=0?c[lsc]:''});
    }
  }else{
    for(const l of lines){
      let p;
      if(l.includes(';')||l.includes('\t'))p=l.split(/[;\t]/).map(x=>x.trim());
      else{const i=l.indexOf(' - ');p=i>0?[l.slice(0,i),l.slice(i+3)]:[l]}
      if(p[0])rows.push({title:p[0],artist:p[1]||'',style:p[2]||'',diff:p[3]||'',year:p[4]||'',lang:p[5]||''});
    }
  }
  return rows;
}

const METAS=new Set(['pending','check','miss','ok']);
function cleanBackup(o){
  if(!o||typeof o!=='object'||typeof o.title!=='string'||!o.title.trim())return null;
  const str=v=>typeof v==='string'?v.trim():'';
  const has=k=>Object.prototype.hasOwnProperty.call(o,k),r={title:o.title.trim(),artist:str(o.artist)};
  if(has('style'))r.style=str(o.style);if([1,2,3].includes(+o.diff))r.diff=+o.diff;
  if(Number.isInteger(o.year)&&o.year>1800&&o.year<2200)r.year=o.year;
  if(has('link'))r.link=/^https:\/\//.test(str(o.link))?str(o.link):'';
  if(typeof o.linkMine==='boolean')r.linkMine=o.linkMine;
  if(typeof o.yearMine==='boolean')r.yearMine=o.yearMine;
  if(typeof o.styleMine==='boolean')r.styleMine=o.styleMine;
  if(typeof o.fav==='boolean')r.fav=o.fav;if(typeof o.nokar==='boolean')r.nokar=o.nokar;if(Number.isInteger(o.sung)&&o.sung>=0)r.sung=o.sung;
  if(/^\d{4}-\d{2}-\d{2}$/.test(str(o.added)))r.added=str(o.added);
  if(o.mood==='triste')o={...o,mood:'doux'};
  if(MOODL[o.mood]||o.mood===''){r.mood=o.mood;r.moodAuto=o.moodAuto===true;if(o.moodMine===true)r.moodMine=true}
  if(/^\d{4}-\d{2}-\d{2}$/.test(str(o.lastSung)))r.lastSung=str(o.lastSung);
  if(LANG[o.lang]){r.lang=o.lang;r.langAuto=o.langAuto===true}else if(o.lang===''){r.lang='';r.langAuto=o.langAuto!==false}
  if(safeImg(o.art))r.art=o.art;
  if(METAS.has(o.meta))r.meta=o.meta;if(r.meta==='pending'){r.seq=seqN++;if(o.pick===true)r.pick=true}
  if(typeof o.itunes==='string')r.itunes=o.itunes.slice(0,200);
  return r;
}
function restoreJSON(data){
  const list=Array.isArray(data)?data:data&&Array.isArray(data.songs)?data.songs:null;if(!list)return -1;
  const byKey={};for(const [id,s] of Object.entries(songs))byKey[norm(s.title)+'|'+norm(s.artist)]=id;
  let add=0,upd=0,pend=0;
  for(const o of list){const r=cleanBackup(o);if(!r)continue;const key=norm(r.title)+'|'+norm(r.artist);
    if(r.meta==='pending')pend++;
    if(byKey[key]){put(byKey[key],{...songs[byKey[key]],...r});upd++}else{const id=newId();byKey[key]=id;put(id,{style:'',diff:2,year:null,link:'',fav:false,sung:0,added:new Date().toISOString().slice(0,10),...r});add++}}
  $('#imp-msg').textContent='Sauvegarde restaurée : '+add+' chanson'+(add>1?'s':'')+' ajoutée'+(add>1?'s':'')+(upd?', '+upd+' mise'+(upd>1?'s':'')+' à jour':'')+'.';
  if(pend){enqueue(pend);runQueue()}
  return add+upd;
}
async function importText(text){
  const tt=String(text||'').replace(/^\uFEFF/,'').trim();
  if(tt[0]==='{'||tt[0]==='['){
    let data=null;try{data=JSON.parse(tt)}catch(e){}
    if(data!==null){
      const list=Array.isArray(data)?data:data&&Array.isArray(data.songs)?data.songs:null;
      if(!list){$('#imp-msg').textContent='Ce fichier n\'est pas une sauvegarde de Kararoulette.';return 0}
      if(!list.length){$('#imp-msg').textContent='Aucune chanson trouvée dans ce fichier.';return 0}
      const ok=await askYesNo('Restaurer cette sauvegarde ? Les chansons du fichier seront ajoutées ou mises à jour dans tes chansons.',{yes:'Restaurer',no:'Annuler'});
      if(!ok){$('#imp-msg').textContent='Restauration annulée.';return 0}
      return restoreJSON(data);
    }
  }
  const msg=$('#imp-msg'),{n,dup}=addRows(parseImport(text));
  if(!n){msg.textContent=dup?'Toutes ces chansons sont déjà dans tes chansons.':'Aucune chanson reconnue dans ce texte.';return 0}
  msg.textContent=plural(n)+' importée'+(n>1?'s':'')+(dup?' ('+dup+' doublon'+(dup>1?'s':'')+' ignoré'+(dup>1?'s':'')+')':'')+'.';
  return n;
}
// ajoute des lignes {title, artist, style, diff, year, lang, mood, link, fav, sung, lastSung} au catalogue, sans doublons, puis lance la file iTunes
function addRows(rows){
  const useIt=true,have=new Map(all().map(s=>[norm(s.title)+'|'+norm(s.artist),s.id]));let n=0,dup=0,linked=0;
  for(const r of rows){
    const key=norm(r.title)+'|'+norm(r.artist);if(!norm(r.title))continue;
    if(have.has(key)){dup++;const id=have.get(key);if(id&&songs[id]&&!songs[id].link&&/^https:\/\//.test(r.link||'')){put(id,{...songs[id],link:r.link});linked++}continue}have.set(key,'');
    const s={title:r.title,artist:r.artist,style:matchStyle(r.style),diff:parseDiff(r.diff),year:parseYear(r.year),link:'',fav:false,sung:0,added:new Date().toISOString().slice(0,10)};
    const pl=parseLang(r.lang);if(pl){s.lang=pl;s.langAuto=false}
    {const mv=norm(r.mood||'');const mk=!mv?null:/fest|dans|party/.test(mv)?'festif':/energ|envoi|rock/.test(mv)?'energie':/doux|trist|melan|emotion|ballad/.test(mv)?'doux':null;if(mk){s.mood=mk;s.moodAuto=false}}
    if(/^https:\/\//.test(r.link||''))s.link=r.link;
    if(/^(oui|yes|true|1|x|♥)$/i.test(String(r.fav||'').trim()))s.fav=true;
    const sg=parseInt(r.sung,10);if(sg>0)s.sung=sg;
    const ld=String(r.lastSung||'').match(/(\d{4})-(\d{2})-(\d{2})|(\d{2})\/(\d{2})\/(\d{4})/);if(ld)s.lastSung=ld[1]?ld[0]:ld[6]+'-'+ld[5]+'-'+ld[4];
    if(useIt){s.meta='pending';s.seq=seqN++}
    put(newId(),s);n++;
  }
  if(n){let ch=false;for(const id of Object.keys(songs)){const o=songs[id];if(o.langAuto&&!o.lang){const g=artistLang(o.artist,id);if(g){songs[id]={...o,lang:g};ch=true}}}if(ch){saveLocal();render()}}
  if(n&&useIt){enqueue(n);runQueue()}
  return{n,dup,linked};
}
/* mémoire des chansons restées sans réponse nette pour la langue : on ne redemande pas sans fin au démarrage */
let langEssaiCache=null;
function langEssaiStore(){
  if(langEssaiCache)return langEssaiCache;
  try{const o=JSON.parse(localStorage.getItem('karaoke-langessai')||'{}');langEssaiCache=o&&typeof o==='object'&&!Array.isArray(o)?o:{}}catch(e){langEssaiCache={}}
  return langEssaiCache;
}
const LANG_ESSAI_TTL=30*864e5;
function saveLangEssai(){
  if(!langEssaiCache)return;
  try{
    const now=Date.now(),keep={};for(const [k,v] of Object.entries(langEssaiCache))if(typeof v==='number'&&Number.isFinite(v)&&now-v<LANG_ESSAI_TTL)keep[k]=v;
    langEssaiCache=keep;localStorage.setItem('karaoke-langessai',JSON.stringify(keep));
  }catch(e){}
}
let langCatchBusy=false;
async function langCatchUp(){
  if(langCatchBusy)return;
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false)return;
  langCatchBusy=true;
  const cache=langEssaiStore(),now=Date.now();
  const offline=()=>!/^https?:$/.test(location.protocol)||navigator.onLine===false;
  try{
    for(const id of Object.keys(songs)){
      if(offline())return;
      let s=songs[id];if(!s||s.lang||s.langAuto===false)continue;
      const k=songKey(s),stamp=cache[k];if(stamp&&now-stamp<LANG_ESSAI_TTL)continue;
      for(;;){ // comme langFixAll : attendre la fin de la file d'import
        if(offline())return;
        if(!pendingList().length&&!qRun&&!itQ.length&&!itRunning)break;
        await wait(1500);
      }
      s=songs[id];if(!s||s.lang||s.langAuto===false)continue;
      const k2=songKey(s);if(cache[k2]&&now-cache[k2]<LANG_ESSAI_TTL)continue;
      let res=null,retried=false;
      for(;;){
        try{res=await fillLangFor(id,null,()=>!!songs[id],false)}catch(e){res=null}
        if(res!==null)break;
        if(Date.now()<dzInfoPause){ // panne Deezer : attendre la fin de la pause (pas de rafale) ; un retour en ligne la coupe et réessaie cette chanson
          const w0=dzWake;
          while(Date.now()<dzInfoPause){
            if(offline())return;
            await wait(Math.min(Math.max(dzInfoPause-Date.now(),0)+50,250));
          }
          if(offline())return;
          if(dzWake!==w0&&!retried){retried=true;continue}
        }
        break;
      }
      if(res===null)continue; // pas de réponse : chanson non mémorisée, on passe aux suivantes sans la marquer
      const cur=songs[id];
      if(cur&&!cur.lang&&cur.langAuto!==false){cache[k2]=Date.now();saveLangEssai()}
    }
  }finally{langCatchBusy=false}
}
$('#imp-file').addEventListener('change',e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  const input=e.target,rd=new FileReader();
  rd.onload=async()=>{try{await importText(String(rd.result||''))}finally{input.value=''}};
  rd.onerror=()=>{$('#imp-msg').textContent='Impossible de lire ce fichier.'};
  rd.readAsText(file,'utf-8');
});

/* sauvegarde */
function download(name,content,type){
  const blob=new Blob([content],{type}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
const today=()=>new Date().toISOString().slice(0,10);
$('#dl').addEventListener('click',()=>{
  const list=all().sort((a,b)=>a.title.localeCompare(b.title,'fr')).map(({id,seq,...s})=>s);
  download('karaoke-sauvegarde-'+today()+'.json',JSON.stringify({app:'ce-soir-je-chante',version:1,exported:new Date().toISOString(),songs:list},null,1),'application/json');
  $('#bk-msg').textContent='Sauvegarde téléchargée ('+plural(list.length)+').';
});

/* classiques du karaoké : titre, artiste, année, style, langue, ambiance */
const CLASSICS=[
['Don\'t Stop Believin\'','Journey',1981,'Rock','en','energie'],
['Sweet Caroline','Neil Diamond',1969,'Pop','en','festif'],
['Livin\' on a Prayer','Bon Jovi',1986,'Rock','en','energie'],
['Mamma Mia','ABBA',1975,'Pop','en','festif'],
['Total Eclipse of the Heart','Bonnie Tyler',1983,'Pop','en','triste'],
['I Wanna Dance with Somebody (Who Loves Me)','Whitney Houston',1987,'Pop','en','festif'],
['Girls Just Want to Have Fun','Cyndi Lauper',1983,'Pop','en','festif'],
['Billie Jean','Michael Jackson',1982,'Pop','en','energie'],
['Wannabe','Spice Girls',1996,'Pop','en','festif'],
['...Baby One More Time','Britney Spears',1998,'Pop','en','festif'],
['Africa','Toto',1982,'Rock','en','festif'],
['Take On Me','a-ha',1984,'Pop','en','energie'],
['Summer of \'69','Bryan Adams',1984,'Rock','en','energie'],
['Mr. Brightside','The Killers',2003,'Rock','en','energie'],
['Hey Jude','The Beatles',1968,'Rock','en','doux'],
['Let It Be','The Beatles',1970,'Rock','en','doux'],
['Respect','Aretha Franklin',1967,'R&B / Soul','en','energie'],
['My Heart Will Go On','Céline Dion',1997,'Pop','en','doux'],
['I Want It That Way','Backstreet Boys',1999,'Pop','en','doux'],
['Like a Prayer','Madonna',1989,'Pop','en','festif'],
['Proud Mary','Ike & Tina Turner',1971,'R&B / Soul','en','festif'],
['Purple Rain','Prince',1984,'Rock','en','triste'],
['Creep','Radiohead',1992,'Rock','en','triste'],
['Someone Like You','Adele',2011,'Pop','en','triste'],
['Rolling in the Deep','Adele',2010,'Pop','en','energie'],
['Shake It Off','Taylor Swift',2014,'Pop','en','festif'],
['Uptown Funk','Mark Ronson feat. Bruno Mars',2014,'Disco / Funk','en','festif'],
['Happy','Pharrell Williams',2013,'Pop','en','festif'],
['Zombie','The Cranberries',1994,'Rock','en','energie'],
['Hotel California','Eagles',1976,'Rock','en','triste'],
['Stand by Me','Ben E. King',1961,'R&B / Soul','en','doux'],
['Piano Man','Billy Joel',1973,'Pop','en','doux'],
['Dancing in the Moonlight','Toploader',2000,'Pop','en','festif'],
['Valerie','Mark Ronson feat. Amy Winehouse',2007,'Pop','en','festif'],
['Crazy in Love','Beyoncé',2003,'R&B / Soul','en','festif'],
['Bad Romance','Lady Gaga',2009,'Pop','en','energie'],
['Eye of the Tiger','Survivor',1982,'Rock','en','energie'],
['We Are the Champions','Queen',1977,'Rock','en','energie'],
['Don\'t Stop Me Now','Queen',1978,'Rock','en','festif'],
['I\'m Gonna Be (500 Miles)','The Proclaimers',1988,'Rock','en','festif'],
['Wake Me Up Before You Go-Go','Wham!',1984,'Pop','en','festif'],
['Careless Whisper','George Michael',1984,'Pop','en','doux'],
['Islands in the Stream','Kenny Rogers & Dolly Parton',1983,'Country','en','doux'],
['Jolene','Dolly Parton',1973,'Country','en','triste'],
['9 to 5','Dolly Parton',1980,'Country','en','festif'],
['I Love Rock \'n\' Roll','Joan Jett & the Blackhearts',1981,'Rock','en','energie'],
['Sweet Child O\' Mine','Guns N\' Roses',1987,'Rock','en','energie'],
['Smells Like Teen Spirit','Nirvana',1991,'Rock','en','energie'],
['Killing Me Softly with His Song','Fugees',1996,'R&B / Soul','en','doux'],
['No Scrubs','TLC',1999,'R&B / Soul','en','festif'],
['Torn','Natalie Imbruglia',1997,'Pop','en','triste'],
['Since U Been Gone','Kelly Clarkson',2004,'Pop','en','energie'],
['Rehab','Amy Winehouse',2006,'R&B / Soul','en','festif'],
['New York, New York','Frank Sinatra',1980,'Jazz','en','festif'],
['Can\'t Help Falling in Love','Elvis Presley',1961,'Pop','en','doux'],
['Suspicious Minds','Elvis Presley',1969,'Rock','en','festif'],
['Rocket Man','Elton John',1972,'Pop','en','doux'],
['Love Shack','The B-52\'s',1989,'Rock','en','festif'],
['Y.M.C.A.','Village People',1978,'Disco / Funk','en','festif'],
['September','Earth, Wind & Fire',1978,'Disco / Funk','en','festif'],
['Hips Don\'t Lie','Shakira',2006,'Pop','en','festif'],
['Despacito','Luis Fonsi feat. Daddy Yankee',2017,'Pop','es','festif'],
['La Bamba','Ritchie Valens',1958,'Rock','es','festif'],
['Macarena','Los del Río',1993,'Pop','es','festif'],
['Volare (Nel blu dipinto di blu)','Domenico Modugno',1958,'Pop','it','festif'],
['L\'italiano','Toto Cutugno',1983,'Pop','it','festif'],
['99 Luftballons','Nena',1983,'Pop','de','energie'],
['Femme Like U','K-Maro',2004,'Rap','fr','festif'],
['Je te promets','Johnny Hallyday',1986,'Variété française','fr','doux'],
['Allumer le feu','Johnny Hallyday',1998,'Rock','fr','energie'],
['Que je t\'aime','Johnny Hallyday',1969,'Variété française','fr','doux'],
['L\'Aventurier','Indochine',1982,'Rock','fr','energie'],
['J\'ai demandé à la lune','Indochine',2002,'Rock','fr','triste'],
['Mon mec à moi','Patricia Kaas',1988,'Variété française','fr','doux'],
['Joe le taxi','Vanessa Paradis',1987,'Variété française','fr','festif'],
['Dernière danse','Indila',2013,'Pop','fr','triste'],
['Je veux','Zaz',2010,'Variété française','fr','festif'],
['Balance ton quoi','Angèle',2019,'Pop','fr','festif'],
['Les Démons de minuit','Images',1986,'Variété française','fr','festif'],
['Ella, elle l\'a','France Gall',1987,'Variété française','fr','festif'],
['Résiste','France Gall',1981,'Variété française','fr','energie'],
['Il jouait du piano debout','France Gall',1980,'Variété française','fr','festif'],
['Sur ma route','Black M',2014,'Rap','fr','festif'],
['Djadja','Aya Nakamura',2018,'R&B / Soul','fr','festif'],
['Je l\'aime à mourir','Francis Cabrel',1979,'Variété française','fr','doux'],
['La Bohème','Charles Aznavour',1965,'Variété française','fr','triste'],
['Les Champs-Élysées','Joe Dassin',1969,'Variété française','fr','festif'],
['L\'Été indien','Joe Dassin',1975,'Variété française','fr','doux'],
['Comme d\'habitude','Claude François',1967,'Variété française','fr','triste'],
['Le Lion est mort ce soir','Pow Wow',1992,'Variété française','fr','festif'],
['Foule sentimentale','Alain Souchon',1993,'Variété française','fr','doux'],
['Ces soirées-là','Yannick',2000,'Disco / Funk','fr','festif'],
['Tous les cris les S.O.S.','Daniel Balavoine',1985,'Variété française','fr','triste'],
['L\'Aziza','Daniel Balavoine',1985,'Variété française','fr','energie'],
['Hélène','Roch Voisine',1989,'Variété française','fr','doux'],
['Pour que tu m\'aimes encore','Céline Dion',1995,'Variété française','fr','doux'],
['Le Sud','Nino Ferrer',1975,'Variété française','fr','doux'],
['Les Sunlights des tropiques','Gilbert Montagné',1984,'Variété française','fr','festif'],
['Aïcha','Khaled',1996,'Variété française','fr','doux'],
['Désenchantée','Mylène Farmer',1991,'Pop','fr','energie'],
['Libertine','Mylène Farmer',1986,'Pop','fr','energie'],
['Mistral gagnant','Renaud',1985,'Variété française','fr','triste'],
['Laisse-moi t\'aimer','Mike Brant',1970,'Variété française','fr','doux'],
['Les Lacs du Connemara','Michel Sardou',1981,'Variété française','fr','festif'],
['Alexandrie Alexandra','Claude François',1978,'Variété française','fr','festif'],
['Bohemian Rhapsody','Queen',1975,'Rock','en','energie'],
['I Will Survive','Gloria Gaynor',1978,'Disco / Funk','en','festif'],
['Dancing Queen','ABBA',1976,'Disco / Funk','en','festif'],
['Wonderwall','Oasis',1995,'Rock','en','doux'],
['Toxic','Britney Spears',2003,'Pop','en','energie'],
['Shallow','Lady Gaga & Bradley Cooper',2018,'Pop','en','doux'],
['My Way','Frank Sinatra',1969,'Jazz','en','doux'],
['Fly Me to the Moon','Frank Sinatra',1964,'Jazz','en','doux'],
['Superstition','Stevie Wonder',1972,'R&B / Soul','en','festif'],
['I\'m Still Standing','Elton John',1983,'Pop','en','festif'],
['Wicked Game','Chris Isaak',1989,'Rock','en','triste'],
['Quand la musique est bonne','Jean-Jacques Goldman',1982,'Variété française','fr','festif']
];

/* ambiance */
for(const c of CLASSICS)if(c[5]==='triste')c[5]='doux';
const CLASSIC_MOOD={};for(const c of CLASSICS)CLASSIC_MOOD[norm(c[0])+'|'+norm(c[1])]=c[5];
function withMood(s){if(s.mood===undefined){const m=CLASSIC_MOOD[norm(s.title)+'|'+norm(s.artist)];return m?{...s,mood:m,moodAuto:true}:{...s,mood:''}}return s}

/* idées pour vous : une seule liste mélangée (classiques, tubes des labels de karaoké, artistes proches d'iTunes) */
let dismissed=new Set();try{dismissed=new Set(JSON.parse(localStorage.getItem('karaoke-dismissed')||'[]'))}catch(e){}
function saveDismissed(){try{localStorage.setItem('karaoke-dismissed',JSON.stringify([...dismissed]))}catch(e){}}
let suggShown=6,artistIdeas=[],ideasBusy=false,artistIdeasDone=false,artistIdeasKey='',suggOrder=null;
const ARTIDEAS_TTL=7*864e5;
function ideaArtists(){
  const score={};
  for(const s of all()){const a=s.artist&&s.artist.trim();if(!a||/karaok|backing|instrumental/i.test(a))continue;score[a]=(score[a]||0)+1+(s.fav?2:0)+Math.min(s.sung||0,5)}
  return Object.entries(score).sort((x,y)=>y[1]-x[1]).slice(0,8).map(x=>x[0]);
}
function readArtistIdeasCache(key){
  try{const c=JSON.parse(localStorage.getItem('karaoke-artideas')||'null');
    if(c&&c.key===key&&Array.isArray(c.items)&&Date.now()-(+c.at||0)<ARTIDEAS_TTL)return c.items}catch(e){}
  return null;
}
function loadArtistIdeasCache(){
  const key=ideaArtists().join('|');if(!key)return;
  const items=readArtistIdeasCache(key);
  if(items){artistIdeas=items;artistIdeasKey=key;artistIdeasDone=true}
}
function saveArtistIdeasCache(key,items){
  try{localStorage.setItem('karaoke-artideas',JSON.stringify({at:Date.now(),key,items}))}catch(e){}
}
let catKeys=null;
function artistMatch(list,na){
  const parts=x=>x.split(/ (?:and|et|with|x|vs) /).map(y=>y.trim()).filter(Boolean);
  return list.some(x=>!x||!na||x===na||x.includes(na)||na.includes(x)||parts(x).some(p=>parts(na).includes(p)));
}
function inCatalogue(t,a){
  if(!catKeys){catKeys={};for(const s of all()){const k=norm(stripVersions(s.title));(catKeys[k]=catKeys[k]||[]).push(norm(s.artist))}}
  const list=catKeys[norm(stripVersions(t))];if(!list)return false;
  return artistMatch(list,norm(a));
}
function mixedIdeas(){
  if(!suggOrder){suggOrder=CLASSICS.map((c,i)=>i);for(let i=suggOrder.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[suggOrder[i],suggOrder[j]]=[suggOrder[j],suggOrder[i]]}}
  const hidden=r=>dismissed.has(norm(r.title)+'|'+norm(r.artist))||inCatalogue(r.title,r.artist);
  const classics=suggOrder.map(i=>CLASSICS[i]).filter(c=>!dismissed.has(norm(c[0])+'|'+norm(c[1]))&&!inCatalogue(c[0],c[1])).map(c=>({title:c[0],artist:c[1],year:c[2],style:c[3],lang:c[4],langAuto:false,mood:c[5]}));
  const fromHits=(hits||[]).filter(r=>!hidden(r)).map(r=>({title:r.title,artist:r.artist,lang:r.lang,langAuto:true,mood:knownMood(r)}));
  const fromArtists=artistIdeas.filter(r=>!hidden(r));
  const lists=[classics,fromHits,fromArtists],idx=[0,0,0],out=[],seen={};
  let progressed=true;
  while(progressed){
    progressed=false;
    for(let k=0;k<lists.length;k++){
      const l=lists[k];
      while(idx[k]<l.length){
        const r=l[idx[k]++];if(dismissed.has(norm(r.title)+'|'+norm(r.artist))||inCatalogue(r.title,r.artist))continue;
        const nk=norm(stripVersions(r.title));if(!nk&&!norm(r.artist))continue;
        const na=norm(r.artist),list=seen[nk]||[];
        if(artistMatch(list,na))continue;
        (seen[nk]=list).push(na);out.push(r);progressed=true;break;
      }
    }
  }
  return out;
}
function renderSugg(){
  catKeys=null;
  const open=!$('#v-catalogue').hidden;
  if(open){
    if(!hits&&!hitsBusy&&!hitsErr)loadHits();
    if(!ideasBusy&&(hits!==null||hitsErr)){
      const key=ideaArtists().join('|');
      if(key&&(!artistIdeasDone||key!==artistIdeasKey))findArtistIdeas();
    }
  }
  const items=mixedIdeas();
  window._sugg=items.slice(0,suggShown);
  $('#sg-list').innerHTML=window._sugg.map((r,i)=>resultRow(r,i,'data-sadd')).join('');
  $('#sg-more').hidden=items.length<=suggShown;
  $('#sg-retry').hidden=!(hitsErr&&!hits);
  let st='';
  if(hitsBusy)st=hitsNote||'Chargement des idées…';
  else if(ideasBusy)st='Recherche d\'autres idées pour toi…';
  else if(hitsErr&&!hits)st='Les idées ne se chargent pas pour l\'instant (connexion ou iTunes indisponible).';
  else if(!items.length)st='Aucune idée pour l\'instant : ajoute des chansons avec leur artiste, ou reviens plus tard.';
  $('#sg-status').textContent=st;
}
/* tubes du karaoké : catalogues des maisons de karaoké sur iTunes ("My Way (Karaoké - Rendu célèbre par Frank Sinatra)") */
const KLABELS=['Karaoké Playback Français','Univers Karaoké','Ameritz','Party Tyme Karaoke','The Karaoke Channel','Zoom Karaoke'];
const KPAT=/(?:originally performed by|made popular by|made famous by|as made famous by|in the style of|rendu c[ée]l[èe]bre par|popularis[ée] par)\s+(.+?)\s*(?:[\)\]\}]|$)/i;
const KCUT=/\s*(?:[\(\[\{]|—|\s-\s)\s*(?:karaok|version|instrumental|originally|made (?:popular|famous)|as made|in the style|rendu|popularis|performance|vocal|demonstration|backing)/i;
function fromKaraokeLabel(name){
  const m=String(name||'').match(KPAT);if(!m)return null;
  let artist=m[1].replace(/\s*[\(\[\{].*$/,'').replace(/^['"‘“]+|['"’”]+$/g,'').trim();
  let title=stripVersions(String(name).split(KCUT)[0].replace(/^['"“]+|['"”]+$/g,'').trim());
  if(!title||!artist||/karaok/i.test(title+' '+artist)||artist.length>60||title.length>80)return null;
  if(/^the /.test(artist))artist='T'+artist.slice(1);
  return {title,artist};
}
let hits=null,hitsBusy=false,hitsErr=false,hitsNote='';
try{const c=JSON.parse(localStorage.getItem('karaoke-hits')||'null');if(c&&Array.isArray(c.items)&&Date.now()-c.at<7*864e5)hits=c.items}catch(e){}
async function loadHits(){
  if(hitsBusy)return;hitsBusy=true;hitsErr=false;const seen={};let ok=0;
  for(let i=0;i<KLABELS.length;i++){
    hitsNote='Chargement des idées ('+(i+1)+' sur '+KLABELS.length+')…';if(!$('#v-catalogue').hidden)renderSugg();if(typeof renderParty==='function')renderParty();
    try{
      const res=await itunes(KLABELS[i],200,'artistTerm',2);ok++;
      res.forEach((r,pos)=>{const x=fromKaraokeLabel(r.trackName);if(!x)return;const k=norm(x.title)+'|'+norm(x.artist);if(!k.replace('|',''))return;
        const e=seen[k]||(seen[k]={title:x.title,artist:x.artist,n:0,best:999,fr:false});e.n++;e.best=Math.min(e.best,pos);if(/fran|univers/i.test(KLABELS[i]))e.fr=true});
    }catch(e){}
  }
  hitsBusy=false;
  if(!ok){hitsErr=true}else{
    hits=Object.values(seen).sort((a,b)=>b.n-a.n||a.best-b.best).map(e=>({title:e.title,artist:e.artist,lang:guessTitleLang(e.title)||(e.fr?'fr':'en')}));
    try{localStorage.setItem('karaoke-hits',JSON.stringify({at:Date.now(),items:hits}))}catch(e){}
  }
  if(!$('#v-catalogue').hidden)renderSugg();
  if(typeof renderParty==='function')renderParty();
}
async function findArtistIdeas(){
  if(ideasBusy)return;ideasBusy=true;
  const artists=ideaArtists(),key=artists.join('|');
  if(!artists.length){artistIdeasDone=true;artistIdeasKey=key;ideasBusy=false;if(!$('#v-catalogue').hidden)renderSugg();return}
  const cached=readArtistIdeasCache(key);
  if(cached){artistIdeas=cached;artistIdeasKey=key;artistIdeasDone=true;ideasBusy=false;if(!$('#v-catalogue').hidden)renderSugg();return}
  const out=[];artistIdeas=[];artistIdeasKey=key;artistIdeasDone=false;
  for(let i=0;i<artists.length;i++){
    const a=artists[i];
    try{
      const res=(await itunes(a,25,'artistTerm',2)).filter(r=>r.trackName&&norm(r.artistName).includes(norm(a))).map(fromItunes);
      const seen=new Set(),picked=[];
      for(const r of res){const t=stripVersions(r.title),k=norm(t);if(!k||seen.has(k)||/karaok|instrumental|remix|live/i.test(r.title)||inCatalogue(t,r.artist))continue;seen.add(k);picked.push({...r,title:t});if(picked.length>=4)break}
      out.push(...picked);artistIdeas=out.slice();
      if(!$('#v-catalogue').hidden)renderSugg();
    }catch(e){}
  }
  artistIdeas=out;artistIdeasDone=true;ideasBusy=false;saveArtistIdeasCache(key,out);if(!$('#v-catalogue').hidden)renderSugg();
}
/* ambiance proposée : ReccoBeats (énergie, dansabilité, gratuit, sans clé) + Wikipédia (catégories « ballads »),
   interrogés directement depuis l'appli. Règle : ballade (et pas très énergique) ou calme → Émotion ; sinon dansant → Ça danse, sinon → Ça envoie. */
const mkey=r=>norm(r.title)+'|'+norm(r.artist);
let ambWait=false,moodCache={},ambOffUntil=0,autoIds=new Set(),autoTimer=null;
try{moodCache=JSON.parse(localStorage.getItem('karaoke-moods2')||'{}')||{}}catch(e){moodCache={}}
try{localStorage.removeItem('karaoke-moods')}catch(e){}
function saveMoodCache(){try{localStorage.setItem('karaoke-moods2',JSON.stringify(moodCache))}catch(e){}}
// ambiance connue : analysée sur cet appareil, sinon liste des classiques, sinon calculée à l'avance pour les playlists Deezer proposées (ambiances-deezer.js)
const DZ_MOODS=window.KARA_DZ_MOODS||{};
function knownMood(r){const k=mkey(r);return MOODL[moodCache[k]]?moodCache[k]:(CLASSIC_MOOD[k]||(MOODL[DZ_MOODS[k]]?DZ_MOODS[k]:''))}
function ambAvailable(){return /^https?:$/.test(location.protocol)&&navigator.onLine!==false&&Date.now()>ambOffUntil}
function ambWhyText(){return !/^https?:$/.test(location.protocol)?'Les ambiances automatiques fonctionnent sur le site en ligne.':'Les ambiances automatiques ne répondent pas pour l\'instant (connexion ?). Réessaie dans une minute.'}
const pauseMs=ms=>new Promise(r=>setTimeout(r,ms));
async function getJSON(url,tries){
  for(let k=0;k<(tries||6);k++){
    let r;try{r=await fetch(url,{cache:'no-store'})}catch(e){if(!navigator.onLine)throw e;ambWait=true;await pauseMs(Math.min(60,10*(k+1))*1000);ambWait=false;continue}
    if(r.status===429||r.status===503){const w=+(r.headers.get('retry-after')||0);ambWait=true;await pauseMs(Math.min(60,w||3*(k+1))*1000);ambWait=false;continue}
    if(r.status===404)return null;
    if(!r.ok)throw new Error('http '+r.status);
    return r.json();
  }
  throw new Error('trop de demandes');
}
function sameArtist(a,list){a=norm(a);return !!a&&list.some(n=>{n=norm(n);return n&&(n===a||n.includes(a)||a.includes(n))})}
async function rbFeatures(title,artist){
  const t=norm(stripVersions(title));
  for(let page=0;page<2;page++){
    const d=await getJSON('https://api.reccobeats.com/v1/track/search?'+new URLSearchParams({searchText:stripVersions(title),size:50,page}));
    const list=(d&&d.content)||[];if(!list.length)break;
    const hit=list.find(x=>norm(x.trackTitle)===t&&sameArtist(artist,(x.artists||[]).map(a=>a.name)));
    if(hit)return getJSON('https://api.reccobeats.com/v1/track/'+encodeURIComponent(hit.id)+'/audio-features');
    await pauseMs(250);
  }
  return null;
}
const BALLAD=/ballad|ballade|songs about (death|heartache|heartbreak|loneliness|grief|depression|suicide)/i;
async function wpBallad(title,artist){
  for(const host of ['en','fr']){
    const d=await getJSON('https://'+host+'.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',list:'search',srsearch:stripVersions(title)+' '+artist+(host==='en'?' song':' chanson'),srlimit:5,format:'json',formatversion:2,origin:'*'}));
    const t=norm(stripVersions(title)),hit=((d&&d.query&&d.query.search)||[]).find(h=>norm(h.title).includes(t));
    if(!hit)continue;
    const c=await getJSON('https://'+host+'.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',prop:'categories',titles:hit.title,cllimit:'max',clshow:'!hidden',format:'json',formatversion:2,origin:'*'}));
    const cats=(((c&&c.query&&c.query.pages)||[])[0]||{}).categories||[];
    return {found:true,ballad:cats.some(x=>BALLAD.test(x.title))};
  }
  return {found:false,ballad:false};
}
async function moodOf(title,artist){
  const f=await rbFeatures(title,artist);
  let w;try{w=await wpBallad(title,artist)}catch(e){w={found:false,ballad:false}}
  if(w.ballad&&(!f||f.energy<0.85))return 'doux';
  if(!f)return '';
  if(f.energy<0.55)return 'doux';
  return f.danceability>=0.6?'festif':'energie';
}
async function askMoods(list,report){
  const todo=list.filter(r=>r.artist&&!(mkey(r) in moodCache)).slice(0,10);
  list.filter(r=>!r.artist).forEach(r=>moodCache[mkey(r)]='');
  if(!todo.length||!ambAvailable())return 0;
  let n=0;
  for(const x of todo){
    try{moodCache[mkey(x)]=await moodOf(x.title,x.artist);n++}
    catch(e){console.warn('ambiance',x.title,e);ambOffUntil=Date.now()+60000;if(report){report.failed=x;report.error=e}break}
    await pauseMs(300);
  }
  saveMoodCache();return n;
}
function scheduleAutoMood(delay){
  clearTimeout(autoTimer);autoTimer=null;
  if(!autoIds.size)return;
  if(!/^https?:$/.test(location.protocol))return;
  if(navigator.onLine===false)return; // reprise à l'événement online ou au démarrage suivant
  if(!ambAvailable()){autoTimer=setTimeout(flushAutoMood,Math.max(ambOffUntil-Date.now(),0)+250);return}
  autoTimer=setTimeout(flushAutoMood,delay||0);
}
let autoFails=new Map(),autoGaveUp=new Set(),autoFlushBusy=false,autoFlushAgain=false;
function moodNetDown(e){return navigator.onLine===false||!!(e&&(e.name==='TypeError'||/network|fetch|load failed/i.test(String(e.message||''))))}
function autoMood(id,now){
  const s=songs[id];if(!s)return;
  if(now){autoFails.delete(id);autoGaveUp.delete(id)}
  if(now&&moodCache[mkey(s)]===''){delete moodCache[mkey(s)];saveMoodCache()}
  autoIds.add(id);
  scheduleAutoMood(now?50:2500);
  if(now&&fiche&&fiche.id===id&&ambAvailable()){fiche.moodWait=true;refreshFicheMood()}
}
async function flushAutoMood(){
  if(autoFlushBusy){autoFlushAgain=true;return}
  autoFlushBusy=true;
  try{
    for(const id of [...autoIds]){const s=songs[id];if(!s||s.mood||s.moodMine||!s.artist){
      autoIds.delete(id);autoFails.delete(id);
      if(fiche&&fiche.id===id){fiche.moodWait=false;refreshFicheMood()}
    }}
    if(!autoIds.size)return;
    if(!ambAvailable()){scheduleAutoMood(0);return}
    const batch=[...autoIds].slice(0,10).map(id=>({id,s:songs[id]})).filter(b=>b.s);
    const report={};
    await askMoods(batch.map(b=>b.s),report);
    for(const b of batch){
      const id=b.id,s=songs[id];if(!s)continue;const key=mkey(s);
      if(key in moodCache){autoIds.delete(id);autoFails.delete(id);const m=moodCache[key];if(!s.mood&&!s.moodMine&&MOODL[m])put(id,{...s,mood:m,moodAuto:true})}
      if(fiche&&fiche.id===id){fiche.moodWait=false;refreshFicheMood()}
    }
    if(report.failed){
      const fk=mkey(report.failed),fid=(batch.find(b=>b.s&&mkey(b.s)===fk)||{}).id||null;
      if(fid&&autoIds.has(fid)){
        if(!moodNetDown(report.error)){
          const n=(autoFails.get(fid)||0)+1;autoFails.set(fid,n);
          if(n>=3){autoIds.delete(fid);autoGaveUp.add(fid);autoFails.delete(fid);if(fiche&&fiche.id===fid){fiche.moodWait=false;refreshFicheMood()}}
          else{autoIds.delete(fid);autoIds.add(fid)} // en fin de file pour ne pas bloquer les autres
        }else{autoIds.delete(fid);autoIds.add(fid)} // absence de réseau : on réessaiera sans compter d'essai
      }
    }
    if(autoIds.size)scheduleAutoMood(ambAvailable()?1500:0);
  }finally{
    autoFlushBusy=false;
    if(autoFlushAgain){autoFlushAgain=false;if(autoIds.size)scheduleAutoMood(0)}
  }
}
/* rattrapage en tâche de fond au démarrage et au retour en ligne : ambiance jamais analysée, langue encore vide */
function moodCatchUp(){
  for(const id of Object.keys(songs)){
    const s=songs[id];if(!s||s.mood||s.moodMine||!s.artist)continue;
    if(mkey(s) in moodCache||autoGaveUp.has(id))continue;
    autoIds.add(id);
  }
  if(autoIds.size)scheduleAutoMood(0);
}
function infoCatchUp(){
  if(TEST&&TEST.infos!==true)return; // en test local : seulement si le test le demande (KARA_TEST.infos)
  if(accUid&&canSync&&!remoteLoaded)return; // compte en ligne : attendre la lecture du compte (onRemote relance ensuite)
  if(!/^https?:$/.test(location.protocol)||navigator.onLine===false)return;
  try{moodCatchUp()}catch(e){}
  try{langCatchUp()}catch(e){}
}
async function reclassifyAll(){
  const btn=$('#reclass'),msg=$('#reclass-msg');
  if(!ambAvailable()){msg.textContent=ambWhyText();return}
  const list=all().filter(s=>s.artist&&!s.moodMine);
  if(!list.length){msg.textContent='Rien à reclasser : toutes les ambiances ont été choisies à la main.';return}
  btn.disabled=true;let done=0,changed=0;const count={festif:0,energie:0,doux:0},none=[];
  for(const x of list){
    delete moodCache[mkey(x)];await askMoods([x]);done++;
    const s=songs[x.id],m=moodCache[mkey(x)];
    if(s&&!s.moodMine&&MOODL[m]){count[m]++;if(s.mood!==m||!s.moodAuto){put(x.id,{...s,mood:m,moodAuto:true});changed++}}else if(s)none.push(s.title);
    msg.textContent='Analyse : '+done+' sur '+list.length+'…'+(ambWait?' (Wikipédia demande de patienter)':'');
    if(!ambAvailable()){msg.textContent=ambWhyText()+' '+done+' chansons traitées.';break}
  }
  btn.disabled=false;
  if(ambAvailable())msg.textContent='Terminé : '+MOODE.festif+' '+count.festif+' · '+MOODE.energie+' '+count.energie+' · '+MOODE.doux+' '+count.doux+(none.length?' · non trouvées : '+none.slice(0,6).join(', ')+(none.length>6?'…':'')+' (gardent leur ambiance actuelle).':'.');
}
function addSuggestion(r){
  const s={title:r.title,artist:r.artist,year:r.year||null,style:STYLES.includes(r.style)?r.style:(r.style||''),diff:2,link:'',fav:false,sung:0,added:today()};
  if(r.lang){s.lang=r.lang;s.langAuto=r.langAuto===false?false:true}
  if(r.mood){s.mood=r.mood;s.moodAuto=true}
  if(r.art)s.art=r.art;
  s.meta='pending';s.seq=seqN++;s.pick=true;
  const nid=newId();put(nid,s);if(!s.mood)autoMood(nid,true);
  enqueue(1);runQueue();
  return nid;
}
$('#sg-more').addEventListener('click',()=>{suggShown+=6;renderSugg()});
$('#sg-retry').addEventListener('click',()=>{if(hitsBusy)return;hitsErr=false;loadHits()});
$('#sg-list').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;const items=window._sugg||[];
  if(t.dataset.sadd!==undefined){const r=items[+t.dataset.sadd];if(!r)return;stopAudio();const nid=addSuggestion(r);renderSugg();showToast('Ajoutée à mes chansons','Modifier',()=>openSheet(nid),false)}
  else if(t.dataset.sno!==undefined){const r=items[+t.dataset.sno];if(!r)return;dismissed.add(norm(r.title)+'|'+norm(r.artist));saveDismissed();renderSugg()}
  else if(t.dataset.splay!==undefined){const r=items[+t.dataset.splay];if(r&&r.preview)playPreview(t,r.preview)}
});

/* ===== Comptes et catalogue en ligne (Firebase) =====
   Chaque compte a un document catalogues/{uid} = {songs:{id: chanson}, updated}.
   La copie locale (localStorage) reste la référence de l'affichage ; syncBase = dernier état connu en ligne.
   Les changements locaux = différence entre songs et syncBase, envoyés chanson par chanson (FieldPath),
   donc deux appareils qui modifient des chansons différentes ne s'écrasent pas.
   Le kit Firebase n'est chargé que si un compte est utilisé sur cet appareil. */
const FB_VER='13.2.0';
const FIREBASE={apiKey:'AIzaSyCSd64SAaSv7iFs9GCx-9EU6WftczLcmks',authDomain:'kararoulette.firebaseapp.com',projectId:'kararoulette',appId:'1:1087881384201:web:05f59c9523116f232383d8'}; // réglages publics du projet Firebase (pas des secrets)
const TEST=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&window.KARA_TEST||null; // simulateur, seulement en local
// hasard du jeu et du tirage : Math.random par défaut, forçable dans les tests (window.KARA_TEST.rand, en local seulement)
function rnd(){try{if(TEST&&typeof TEST.rand==='function'){const v=+TEST.rand();if(isFinite(v))return Math.min(.999999,Math.max(0,v))}}catch(e){}return Math.random()}
const FBCONF=TEST?TEST.config:FIREBASE;
const canSync=/^https?:$/.test(location.protocol)&&!!FBCONF.apiKey;
let fb=null,fbLoading=null,fbUser=null,fbUnsub=null,fbRef=null,accBusy=false,liveOk=false,pulling=null,creating=false,remoteLoaded=false;
let syncBase=null,syncTimer=null,syncBusy=false,syncAgain=false,syncAt='',syncNote='',syncErr=false;
let accUid='';
try{accUid=localStorage.getItem('karaoke-account')||'';syncBase=JSON.parse(localStorage.getItem('karaoke-fb-base')||'null');localStorage.removeItem('karaoke-sync-code');localStorage.removeItem('karaoke-sync-base')}catch(e){}
if(TEST&&TEST.fbUser)fbUser=TEST.fbUser; // audit local seulement : écrans connectés sans simulateur de comptes
if(!syncBase||typeof syncBase!=='object'||Array.isArray(syncBase))syncBase=null;
function saveSync(){try{if(accUid)localStorage.setItem('karaoke-account',accUid);else localStorage.removeItem('karaoke-account');if(syncBase)localStorage.setItem('karaoke-fb-base',JSON.stringify(syncBase));else localStorage.removeItem('karaoke-fb-base')}catch(e){}}
const sameSong=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function diffOps(from,to){const ops=[];for(const id of Object.keys(to))if(!from[id]||!sameSong(from[id],to[id]))ops.push({id,song:to[id]});for(const id of Object.keys(from))if(!Object.prototype.hasOwnProperty.call(to,id))ops.push({id,song:null});return ops}
function applyOps(base,ops){const r={...base};for(const o of ops){if(o.song===null)delete r[o.id];else r[o.id]=o.song}return r}
function cleanServer(d){const r={};if(d&&d.songs&&typeof d.songs==='object'&&!Array.isArray(d.songs))for(const [id,s] of Object.entries(d.songs))if(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(id)&&s&&typeof s==='object'&&typeof s.title==='string')r[id]=s.mood==='triste'?{...s,mood:'doux'}:s;return r}
function scheduleSync(ms){if(!fbUser||!syncBase)return;clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,ms===undefined?1500:ms)}
const hhmm=()=>new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const SYNC_TOAST=/^(Tu es déconnecté|Compte créé !|E-mail de confirmation renvoyé|Profil enregistré|Hors ligne|Pas de connexion au compte en ligne|Le compte en ligne a refusé|Accès au compte en ligne refusé|Impossible de joindre le service des comptes|Si un compte existe pour|Connexion annulée)/;
function showSync(text){
  const on=!!fbUser;
  const ob=$('#offline-banner');if(ob)ob.hidden=!(fbUser&&syncErr);
  if(text!==undefined){
    document.querySelectorAll('[data-sync-msg]').forEach(e=>{
      if(e.id==='about-msg'&&text==='Tout est à jour.'){e.innerHTML='<svg class="ic" aria-hidden="true"><use href="#i-check-plain"></use></svg><span>'+esc(text)+'</span>';e.classList.add('ok');}
      else{e.textContent=text;if(e.id==='about-msg')e.classList.remove('ok');}
    });
    // un message qui ne s'affiche dans aucun panneau visible (accueil, télé, autre rubrique) passe par le toast
    if(text&&SYNC_TOAST.test(text)&&![...document.querySelectorAll('[data-sync-msg]')].some(e=>e.offsetParent!==null))showToast(text,null,null);
  }
  if(saveErr){setStatus('Mémoire pleine · fais une sauvegarde','warn');}
  else if(qRun&&pendingList().length){}
  else if(!on){setStatus(accUid&&canSync?'Connexion…':'Sur cet appareil',accUid&&canSync?'busy':'local');}
  else{setStatus(syncErr?'Hors ligne · envoi plus tard':syncAt?'En ligne · à jour à '+syncAt:'Connexion…',syncErr?'warn':syncAt?'ok':'busy');}
  try{renderProf()}catch(e){}
}
const errCode=e=>e&&e.code?' ('+String(e.code).replace(/^[a-z]+\//,'')+')':'';
const offMsg=e=>'Pas de connexion au compte en ligne pour l\'instant'+errCode(e)+' : tes changements sont gardés sur cet appareil et seront envoyés plus tard.';
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Object.assign(new Error('timeout'),{code:'timeout'})),ms))]);
function loadFb(){
  if(fbLoading)return fbLoading;
  const u='https://www.gstatic.com/firebasejs/'+FB_VER+'/firebase-';
  fbLoading=Promise.all([import(u+'app.js'),import(u+'auth.js'),import(u+'firestore.js')]).then(([A,U,F])=>{
    const app=A.initializeApp(FBCONF),auth=U.getAuth(app),db=F.getFirestore(app);auth.languageCode='fr';
    if(TEST&&TEST.emulator){U.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});F.connectFirestoreEmulator(db,'127.0.0.1',8080)}
    fb={...U,...F,auth,db,initializeApp:A.initializeApp};
    U.onAuthStateChanged(auth,onUser);
    U.getRedirectResult(auth).catch(e=>showSync(authMsg(e)));
    return fb;
  });
  fbLoading.catch(()=>{fbLoading=null;syncErr=true;showSync('Impossible de joindre le service des comptes pour l\'instant. Tes chansons restent sur cet appareil.');try{render()}catch(e){}});
  return fbLoading;
}
function authMsg(e){
  const c=(e&&e.code)||'';
  return ({'auth/invalid-credential':'E-mail ou mot de passe incorrect. Réessaie ou demande un nouveau mot de passe.','auth/wrong-password':'Mot de passe incorrect. Réessaie ou demande un nouveau mot de passe.','auth/user-not-found':'Aucun compte avec cet e-mail.',
    'auth/email-already-in-use':'Un compte existe déjà avec cet e-mail : utilise « Se connecter » (ou « Continuer avec Google » si tu l\'as créé ainsi).',
    'auth/invalid-email':'Cette adresse e-mail n\'est pas valide.','auth/weak-password':'Mot de passe trop court : 8 caractères minimum.','auth/missing-password':'Tape ton mot de passe.',
    'auth/too-many-requests':'Trop d\'essais : patiente quelques minutes.','auth/network-request-failed':'Pas de connexion Internet pour l\'instant.',
    'auth/popup-closed-by-user':'','auth/cancelled-popup-request':'','auth/user-disabled':'Ce compte a été désactivé.',
    'auth/unauthorized-domain':(window.top!==window?'La connexion ne marche pas quand l\'appli est affichée à l\'intérieur d\'une autre page : ouvre l\'adresse directement dans un onglet du navigateur. ':'')+'Adresse vue par Firebase : '+location.hostname+' (à ajouter dans Authentication → Paramètres → Domaines autorisés si elle n\'y est pas).',
    'auth/operation-not-allowed':'Ce mode de connexion n\'est pas activé dans Firebase.'})[c]??'La connexion a échoué. Réessaie dans un instant.';
}
async function onUser(user){
  if(fbUnsub){fbUnsub();fbUnsub=null}
  fbUser=user||null;remoteLoaded=false;
  if(!user){if(accUid){accUid='';syncBase=null;syncAt='';saveSync()}stopSocial();profile=null;saveProfileCache();renderSocial();showSync();try{render()}catch(e){}return}
  if(accUid&&accUid!==user.uid){songs={};syncBase=null;saveLocal(true);render()} // chansons d'un autre compte : on ne les mélange pas
  accUid=user.uid;saveSync();showSync();try{render()}catch(e){}
  fbRef=fb.doc(fb.db,'catalogues',user.uid);liveOk=false;
  // mise à jour en direct si possible ; on lit aussi le catalogue une fois, pour ne pas dépendre du direct
  if(!(TEST&&TEST.noLive))fbUnsub=fb.onSnapshot(fbRef,snap=>{if(!snap.metadata.fromCache)liveOk=true;onRemote(snap,user)},e=>{liveOk=false;syncErr=true;showSync(e&&e.code==='permission-denied'?'Accès au compte en ligne refusé (règles Firebase).':offMsg(e));try{render()}catch(x){}});
  pullNow();
  startSocial(user);renderSocial();
}
/* lecture directe du catalogue en ligne (au démarrage, sur « Synchroniser maintenant », et quand le direct ne marche pas) */
function pullNow(){
  if(!fbUser||!fbRef)return Promise.resolve();
  if(pulling)return pulling;
  const user=fbUser;
  pulling=(async()=>{try{await onRemote(await withTimeout(fb.getDoc(fbRef),20000),user)}catch(e){syncErr=true;showSync(e&&e.code==='permission-denied'?'Accès au compte en ligne refusé (règles Firebase).':offMsg(e));try{render()}catch(x){}}finally{pulling=null;if(Object.keys(songs).length){try{recheckAll()}catch(e){}try{langFixAll()}catch(e){}}}})();
  return pulling;
}
async function onRemote(snap,user){
  if(snap.metadata.hasPendingWrites||user!==fbUser)return;
  remoteLoaded=true;
  if(!snap.exists()){if(creating)return;creating=true;try{await withTimeout(fb.setDoc(fbRef,{songs:{},updated:fb.serverTimestamp()}),20000);if(!liveOk)setTimeout(pullNow,300)}catch(e){syncErr=true;showSync(offMsg(e));try{render()}catch(x){}}finally{creating=false}return}
  const remote=cleanServer(snap.data());let extra,msg;
  if(!syncBase){ // première connexion de ce compte sur cet appareil : on garde la version en ligne, on ajoute les chansons absentes
    const keys=new Set(Object.values(remote).map(s=>norm(s.title)+'|'+norm(s.artist)));
    extra=Object.entries(songs).filter(([id,s])=>!remote[id]&&!keys.has(norm(s.title)+'|'+norm(s.artist))).map(([id,song])=>({id,song}));
    const n=Object.keys(remote).length;
    msg=(n?plural(n)+' dans ton compte':'Ton compte était vide')+(extra.length?', '+plural(extra.length)+' ajoutée'+(extra.length>1?'s':'')+' depuis cet appareil.':'.');
    syncNote=msg;
  }else extra=diffOps(syncBase,songs);
  syncBase=remote;songs=applyOps(remote,extra);saveSync();saveLocal(true);render();
  syncAt=hhmm();syncErr=false;showSync(syncNote||'Tout est à jour.');
  if(extra.length)scheduleSync(300);else syncNote='';
  if(Object.keys(songs).length){try{recheckAll()}catch(e){}try{langFixAll()}catch(e){}if(!snap.metadata.fromCache)try{infoCatchUp()}catch(e){}}
}
async function syncNow(){
  if(!fbUser||!fbRef)return;
  if(!syncBase){await pullNow();if(!syncBase)return}
  if(syncBusy){syncAgain=true;return}
  clearTimeout(syncTimer);
  const ops=diffOps(syncBase,songs);
  if(!ops.length){syncAt=hhmm();syncErr=false;showSync(syncNote||'Tout est à jour.');syncNote='';return}
  syncBusy=true;
  try{
    const args=[];
    for(const o of ops){args.push(new fb.FieldPath('songs',o.id),o.song===null?fb.deleteField():JSON.parse(JSON.stringify(o.song)))}
    args.push('updated',fb.serverTimestamp());
    await withTimeout(fb.updateDoc(fbRef,...args),20000);
    syncBase=applyOps(syncBase,ops);saveSync();syncAt=hhmm();syncErr=false;showSync(syncNote||'Tout est à jour.');syncNote='';
  }catch(e){
    syncErr=true;
    showSync(e&&e.code==='permission-denied'?'Le compte en ligne a refusé ce changement (trop de chansons ?). Tes chansons restent sur cet appareil.':offMsg(e));
    if(e&&e.code==='timeout')syncAgain=true;
  }finally{syncBusy=false;if(syncAgain&&fbUser){syncAgain=false;scheduleSync(syncErr?30000:300)}}
}
async function accRun(fn){
  if(accBusy)return;accBusy=true;
  const dis=()=>document.querySelectorAll('#prof-side button,#prof-pane button,#tvprof button').forEach(b=>b.disabled=accBusy);
  dis();
  try{await fn()}catch(e){loginErr(e)}
  finally{accBusy=false;dis()}
}
const accCreds=()=>{const email=$('#acc-email').value.trim(),pass=$('#acc-pass').value;return{email,pass}};
let loginMode='login';
var profState={sec:'',pcSec:'profil'};
const AUTH_FIELD={'auth/invalid-credential':'pass','auth/wrong-password':'pass','auth/user-not-found':'email','auth/email-already-in-use':'email','auth/invalid-email':'email','auth/weak-password':'pass','auth/missing-password':'pass'};
function setFieldErr(field,text){
  const wrap=$('#acc-'+field+'-f'),err=$('#acc-'+field+'-err');
  if(wrap)wrap.classList.toggle('err',!!text);
  if(err){err.hidden=!text;err.innerHTML=text?'<svg class="ic" aria-hidden="true"><use href="#i-warning-circle"></use></svg><span>'+esc(text)+'</span>':''}
}
function clearFieldErrs(){setFieldErr('email','');setFieldErr('pass','')}
function loginErr(e){const f=AUTH_FIELD[(e&&e.code)||''];if(f)setFieldErr(f,authMsg(e));else showSync(authMsg(e))}
// Appli Android : fenêtre Google native (plugin Capacitor), car Google refuse la connexion dans une page intégrée
const nativeGoogle=()=>/KararouletteApp/.test(navigator.userAgent)&&window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.FirebaseAuthentication||null;
$('#acc-google').addEventListener('click',()=>accRun(async()=>{
  const NG=nativeGoogle();
  if(NG){
    showSync('Connexion avec Google…');let r;
    try{r=await NG.signInWithGoogle({skipNativeAuth:true})}
    catch(e){if(/cancel|annul|dismiss/i.test(String(e&&(e.code||e.message))))showSync('Connexion annulée.');else showSync('Google n\'a pas pu ouvrir la connexion ('+String(e&&(e.code||e.message)||'erreur').slice(0,80)+'). Utilise ton e-mail et ton mot de passe.');return}
    const t=r&&r.credential&&r.credential.idToken;if(!t){showSync('Google n\'a pas renvoyé de jeton de connexion. Utilise ton e-mail et ton mot de passe.');return}
    const f=await loadFb();await f.signInWithCredential(f.auth,f.GoogleAuthProvider.credential(t));return;
  }
  showSync('Connexion avec Google…');const f=await loadFb();const p=new f.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
  try{await f.signInWithPopup(f.auth,p)}
  catch(e){if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].includes(e.code))await f.signInWithRedirect(f.auth,p);else throw e}
}));
$('#acc-switch').addEventListener('click',()=>{loginMode=loginMode==='create'?'login':'create';clearFieldErrs();renderLogin()});
['acc-email','acc-pass'].forEach(id=>$('#'+id).addEventListener('input',()=>setFieldErr(id==='acc-email'?'email':'pass','')));
$('#acc-submit').addEventListener('click',()=>accRun(async()=>{
  clearFieldErrs();const {email,pass}=accCreds();
  if(loginMode==='create'){
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setFieldErr('email','Tape une adresse e-mail valide.');return}
    if(pass.length<8){setFieldErr('pass','Choisis un mot de passe d\'au moins 8 caractères.');return}
    showSync('Création du compte…');const f=await loadFb();const r=await f.createUserWithEmailAndPassword(f.auth,email,pass);$('#acc-pass').value='';
    try{await f.sendEmailVerification(r.user)}catch(e){}
    syncNote='Compte créé ! Un e-mail de confirmation t\'a été envoyé.';showSync(syncNote);
  }else{
    if(!email){setFieldErr('email','Tape ton e-mail.');return}
    if(!pass){setFieldErr('pass','Tape ton mot de passe.');return}
    showSync('Connexion…');const f=await loadFb();await f.signInWithEmailAndPassword(f.auth,email,pass);$('#acc-pass').value='';
  }
}));
['acc-email','acc-pass'].forEach(id=>$('#'+id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#acc-submit').click()}}));
$('#acc-reset').addEventListener('click',()=>accRun(async()=>{
  clearFieldErrs();const {email}=accCreds();if(!email){setFieldErr('email','Tape d\'abord ton e-mail ci-dessus, puis touche « Mot de passe oublié ? ».');return}
  const f=await loadFb();
  try{await f.sendPasswordResetEmail(f.auth,email)}catch(e){if(e.code!=='auth/user-not-found')throw e}
  showSync('Si un compte existe pour '+email+', un e-mail pour choisir un nouveau mot de passe vient de partir.');
}));
async function accResend(){accRun(async()=>{await fb.sendEmailVerification(fbUser);showSync('E-mail de confirmation renvoyé.')})}
$('#acc-sync').addEventListener('click',async()=>{showSync('Synchronisation…');await pullNow();await syncNow()});
async function accSignOut(){
  await accRun(async()=>{
    const pending=syncBase?diffOps(syncBase,songs).length:0;
    if(pending){await syncNow();}
    const left=!!(syncBase&&diffOps(syncBase,songs).length);
    const ok=await askYesNo(left?'Te déconnecter quand même ? Des changements n\'ont pas encore pu être envoyés (pas de connexion) : ils seront perdus.':'Te déconnecter ? Tes chansons restent sauvegardées en ligne.');
    if(!ok)return;
    clearTimeout(syncTimer);await fb.signOut(fb.auth);
    songs={};syncBase=null;accUid='';syncAt='';syncErr=false;saveSync();saveLocal(true);stopSocial();profile=null;profAsked=false;saveProfileCache();renderSocial();
    try{localStorage.removeItem('karaoke-bag')}catch(e){}
    render();showSync('Tu es déconnecté. Tes chansons restent dans ton compte ; cet appareil a été vidé.');
    if(typeof tvProf!=='undefined'&&tvProf.open){tvProf.kind='main';tvProf.row='compte';tvProf.choices=false;renderTvProf(true)}
  });
}
document.addEventListener('visibilitychange',async()=>{if(!fbUser)return;if(!liveOk&&document.visibilityState==='visible')await pullNow();syncNow()});
addEventListener('online',async()=>{if(fbUser){syncErr=false;if(!liveOk)await pullNow();syncNow()}});
addEventListener('offline',()=>{if(fbUser){syncErr=true;showSync('Hors ligne');try{render()}catch(e){}}});

/* ===== Profil (pseudo unique + avatar) et amis =====
   profils/{uid} = {pseudo, cle (pseudo en minuscules), avatar}, pseudos/{cle} = {uid} (réservation),
   profils/{uid}/amis/{ami} = {depuis}, demandes/{de}_{pour} = {de, pour, le}. Règles : firestore.rules. */
const SEARCH_IC='<svg class="ic" aria-hidden="true"><use href="#i-magnifying-glass"></use></svg>';
const AVS=window.KARA_AVATARS||{list:{},colors:{},svg:()=>''},AV=AVS.list;
// identifiant d'avatar actuel : un ancien id (disco, micro…) devient son animal (#73), inconnu → ''
const avResolve=id=>{try{const f=typeof AVS.resolve==='function'?AVS.resolve:(x=>AV[x]?x:'');return f(id)||''}catch(e){return ''}};
const PSEUDO_RE=/^[A-Za-z0-9_.-]{3,20}$/,PHOTO_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/,PHOTO_MAX=40000;
let avN=0,profile=null,profAsked=false,socialUnsubs=[],reqIn=[],reqOut=[],friendIds=[],people={},friendView=null,pseudoTimer=null,amSearch=[];
try{profile=JSON.parse(localStorage.getItem('karaoke-profile')||'null')}catch(e){}
if(profile&&profile.avatar)profile.avatar=avResolve(profile.avatar);
const goodPhoto=v=>typeof v==='string'&&v.length<=PHOTO_MAX&&PHOTO_RE.test(v);
// #92 : les effets vivent sur l'avatar, pas sur le disque qui le porte.
function avStop(el){
  if(!el)return;
  clearTimeout(el.kavTimer);
  el.classList.remove('kav-sing','kav-party','kav-loop','kav-photo');
  el.querySelectorAll('.kav-note').forEach(note=>note.remove());
}
function avAnimate(el,kind,loop=false){
  if(!el)return;
  avStop(el);
  if(prefersReduced())return;
  void el.offsetWidth; // Relancer aussi deux animations identiques de suite.
  el.classList.toggle('kav-photo',!el.querySelector('svg'));
  el.classList.add('kav-'+kind);
  if(loop)el.classList.add('kav-loop');
  for(let i=0;i<(isTvUi()?1:3);i++){
    const note=document.createElement('i');
    note.className='kav-note';
    el.appendChild(note);
  }
  if(kind==='sing')el.kavTimer=setTimeout(()=>avStop(el),3000);
}
// p = {avatar, fond, photo, pseudo} : photo importée, sinon personnage dessiné sur sa couleur de fond, sinon l'initiale
function avatarHTML(p,cls){
  p=p||{};avN++;
  if(goodPhoto(p.photo))return '<span class="av'+(cls?' '+cls:'')+'" aria-hidden="true"><img alt="" src="'+esc(p.photo)+'"></span>';
  const av=avResolve(p.avatar);
  if(!av)return '<span class="av av-none'+(cls?' '+cls:'')+'" aria-hidden="true">'+initial(p.pseudo||'♪')+'</span>';
  return '<span class="av'+(cls?' '+cls:'')+'" aria-hidden="true">'+AVS.svg(av,AVS.colors[p.fond]?p.fond:'',avN)+'</span>';
}
const cleanProfile=d=>d&&typeof d.pseudo==='string'&&PSEUDO_RE.test(d.pseudo)?{pseudo:d.pseudo,cle:d.pseudo.toLowerCase(),avatar:avResolve(d.avatar),fond:AVS.colors[d.fond]?d.fond:'',photo:goodPhoto(d.photo)?d.photo:''}:null;
function saveProfileCache(){try{if(profile)localStorage.setItem('karaoke-profile',JSON.stringify(profile));else localStorage.removeItem('karaoke-profile')}catch(e){}}
// lecture une fois + écoute en direct (si le direct ne marche pas, la lecture suffit)
function watch(target,isQuery,cb){
  const get=isQuery?fb.getDocs:fb.getDoc;
  withTimeout(get(target),20000).then(cb).catch(()=>{});
  if(!(TEST&&TEST.noLive))socialUnsubs.push(fb.onSnapshot(target,cb,()=>{}));
}
async function person(uid,force){
  if(people[uid]&&!force)return people[uid];
  try{const s=await fb.getDoc(fb.doc(fb.db,'profils',uid));people[uid]=cleanProfile(s.data())||{pseudo:'',avatar:''}}catch(e){people[uid]=people[uid]||{pseudo:'',avatar:''}}
  return people[uid];
}
function startSocial(user){
  stopSocial();const uid=user.uid,db=fb.db;
  watch(fb.doc(db,'profils',uid),false,snap=>{
    if(user!==fbUser)return;
    profile=snap.exists()?cleanProfile(snap.data()):null;saveProfileCache();renderSocial();
    let asked='';try{asked=localStorage.getItem('karaoke-welcome')||''}catch(e){}
    if(!profile&&!snap.metadata.fromCache&&!profAsked&&asked!==uid&&$('#sheet').hidden){profAsked=true;try{localStorage.setItem('karaoke-welcome',uid)}catch(e){}openProfile(true)}
  });
  const list=async(snap,key)=>{
    if(user!==fbUser)return;
    const ids=snap.docs.map(d=>key==='amis'?d.id:key==='in'?d.data().de:d.data().pour).filter(x=>typeof x==='string');
    await Promise.all(ids.map(x=>person(x)));
    if(key==='amis')friendIds=ids;else if(key==='in')reqIn=ids;else reqOut=ids;
    renderSocial();
  };
  watch(fb.collection(db,'profils',uid,'amis'),true,s=>list(s,'amis'));
  watch(fb.query(fb.collection(db,'demandes'),fb.where('pour','==',uid)),true,s=>list(s,'in'));
  watch(fb.query(fb.collection(db,'demandes'),fb.where('de','==',uid)),true,s=>list(s,'out'));
}
function stopSocial(){socialUnsubs.forEach(u=>{try{u()}catch(e){}});socialUnsubs=[];reqIn=[];reqOut=[];friendIds=[];people={}}
const PROF_IC=$('#t-profil .tico').innerHTML;
function renderSocial(){
  const on=!!fbUser;
  $('#t-profil .tico').innerHTML=on&&profile?avatarHTML(profile,'av-top'):PROF_IC;
  $('#t-profil').classList.toggle('has-av',on&&!!profile);
  $('#t-profil').classList.toggle('dot',on&&reqIn.length>0);
  $('#t-profil').setAttribute('aria-label',on&&reqIn.length?'Profil (demande d\'ami en attente)':'Profil');
  renderProf();
  if(party){renderParty();if(on)partyFetch()}
}
/* --- Accueil du Profil (téléphone : liste de sections ; PC : deux volets) et Connexion --- */
const PROF_SECS=[['amis','Amis','users'],['importer','Importer','upload-simple'],['sauvegarde','Sauvegarde','download-simple'],['apropos','À propos','info']];
let devOn=false;try{devOn=localStorage.getItem('karaoke-dev')==='1'}catch(e){}
const DEV_SEC=['dev','Options développeur','sliders-horizontal'];
const profSecs=()=>devOn?PROF_SECS.concat([DEV_SEC]):PROF_SECS;
const profEmail=()=>fbUser?(fbUser.email||fbUser.displayName||'compte'):'';
const profPseudo=()=>profile&&profile.pseudo?profile.pseudo:(fbUser?(fbUser.displayName||(fbUser.email||'').split('@')[0]||'Toi'):'');
const accIntroText=()=>location.protocol==='file:'?'Les comptes fonctionnent sur le site publié, pas quand le fichier est ouvert directement sur l\'ordinateur. Tes chansons restent sur cet appareil.':'Les comptes ne sont pas encore activés sur ce site. Tes chansons restent sur cet appareil.';
const profVerifyHTML=()=>'<p class="hint acc-verify" id="acc-verify" hidden><svg class="ic" aria-hidden="true"><use href="#i-info"></use></svg><span class="acc-verify-t">Pense à confirmer ton adresse : un e-mail t\'a été envoyé. <button class="linkbtn" type="button" id="acc-resend">Renvoyer l\'e-mail</button></span></p>';
const profEmptyAv=cls=>'<span class="av-empty'+(cls?' '+cls:'')+'" aria-hidden="true"><svg class="ic"><use href="#i-user-circle"></use></svg></span>';
function syncProfMode(toPc){
  if(toPc){profState.pcSec=profState.sec||'profil';profState.sec='';}
  else{profState.sec=profState.pcSec==='amis'?'amis':'';}
}
function renderLogin(){
  const create=loginMode==='create',sub=$('#acc-submit'),hint=$('#acc-pass-hint'),rst=$('#acc-reset-wrap'),sw=$('#acc-switch'),lead=$('#acc-switch-lead');
  if(!sub)return;
  sub.innerHTML=ic(create?'user-plus':'sign-in')+(create?'Créer un compte':'Se connecter');
  const title=$('#acc-title');if(title)title.textContent=create?'Crée ton compte':'Connecte-toi';
  if(lead)lead.textContent=create?'Déjà un compte ?':'Pas encore de compte ?';
  if(sw)sw.textContent=create?'Se connecter':'Créer un compte';
  $('#acc-email').setAttribute('autocomplete',create?'email':'username');
  $('#acc-pass').setAttribute('autocomplete',create?'new-password':'current-password');
  if(hint)hint.hidden=!create;if(rst)rst.hidden=create;
}
const PROF_PERKS=[['music-notes','Tes chansons sur tous tes appareils','Téléphone, ordinateur et télé, toujours à jour.'],['users','Ajoute tes amis','Retrouve-les par leur pseudo.'],['shuffle','Tire au sort avec tes amis','En soirée, chacun chante ses propres chansons.']];
function profStatsData(){
  const list=all();
  const n=list.length;
  const chantees=list.filter(s=>(s.sung||0)>0).length;
  const fav=list.filter(s=>s.fav).length;
  let top=null;
  for(const s of list){
    const sg=s.sung||0;if(sg<=0)continue;
    if(!top||sg>(top.sung||0)||(sg===(top.sung||0)&&String(s.lastSung||'')>String(top.lastSung||'')))top=s;
  }
  return {n,chantees,fav,top};
}
function profStatsHTML(){
  const {n,chantees,fav,top}=profStatsData();
  const wide=top
   ?'<b class="pstat-n pstat-song">'+esc(top.title)+'</b>'+(top.artist?'<span class="pstat-a">'+esc(top.artist)+'</span>':'')+'<span class="pstat-s">Chantée '+(top.sung||0)+' fois</span>'
   :'<b class="pstat-t">Aucune pour l\'instant</b>';
  return '<div class="pstats">'
   +'<div class="pstat"><b class="pstat-n">'+n+'</b><span class="pstat-l">Chansons</span></div>'
   +'<div class="pstat"><b class="pstat-n">'+chantees+'</b><span class="pstat-l">Chansons chantées</span></div>'
   +'<div class="pstat"><b class="pstat-n">'+fav+'</b><span class="pstat-l">Chansons favorites</span></div>'
   +'<div class="pstat pstat-wide"><span class="pstat-l">Chanson la plus chantée</span>'+wide+'</div>'
   +'</div>';
}
function renderProf(){
  const on=!!fbUser,pc=pcTwo()&&!tvUi(),view=$('#v-reglages'),side=$('#prof-side');
  if(!view||!side)return;
  if(profPc!==null&&profPc!==pc)syncProfMode(pc);
  profPc=pc;
  if(on&&profState.sec==='login')profState.sec='';
  if(on&&profState.pcSec==='login')profState.pcSec='profil';
  if(!on&&profState.sec==='amis')profState.sec='';
  if(!on&&profState.pcSec==='amis')profState.pcSec='profil';
  if(!devOn&&profState.sec==='dev')profState.sec='apropos';
  if(!devOn&&profState.pcSec==='dev')profState.pcSec='apropos';
  if(typeof tvProf!=='undefined'&&tvProf.open&&tvProf.kind==='login'&&on){tvProf.kind='main';tvProf.row='profil';tvProf.choices=false;renderTvProf()}
  const hero=$('.prof-hero'),cols=$('.prof-cols'),out=$('.prof-out');
  if(hero)hero.classList.toggle('login',!on&&!!canSync);
  if(cols)cols.classList.toggle('solo',!on);
  if(pc){
    side.innerHTML='';side.hidden=true;
    if(out)out.innerHTML=on?'<button class="btn-quiet-danger" type="button" data-plogout>Se déconnecter</button>':'';
  }else{
    const secs=profSecs().filter(s=>on||s[0]!=='amis'),cnt=reqIn.length;
    const rowsHTML=secs.map(([k,lab,ico])=>'<button class="sect" type="button" data-psec="'+k+'"><svg class="ic" aria-hidden="true"><use href="#i-'+ico+'"></use></svg><span class="stxt">'+lab+'</span>'+(k==='amis'&&cnt?'<span class="count">'+cnt+'</span>':'')+'<svg class="ic caret" aria-hidden="true"><use href="#i-caret-right"></use></svg></button>').join('');
    let head='';
    if(on)head='<div class="phead">'+avatarHTML(profile||{pseudo:profPseudo()},'av72')+'<div class="pname" id="acc-name">'+esc(profPseudo())+'</div><div class="pmail">'+esc(profEmail())+'</div><button class="btn-link" type="button" id="acc-prof">'+ic('pencil-simple')+'Modifier le profil</button>'+profVerifyHTML()+'</div>';
    else if(canSync)head='<div class="phead">'+profEmptyAv()+'<p class="pnote">Connecte-toi pour retrouver tes chansons partout</p><button class="btn main" type="button" data-popenlogin>Se connecter</button></div>';
    else head='<div class="phead">'+profEmptyAv()+'<p class="pnote" id="acc-intro">'+esc(accIntroText())+'</p></div>';
    side.innerHTML=head+'<div class="pbody"><div class="sects">'+rowsHTML+'</div>'+(on?'<div class="quiet-end"><button class="btn-quiet-danger" type="button" data-plogout>Se déconnecter</button></div>':'')+'</div>';
    side.hidden=!!profState.sec;
    if(out)out.innerHTML='';
  }
  const secsEl=[...document.querySelectorAll('#prof-pane .prof-sec')];
  if(pc){
    const vis={profil:true,login:!on&&!!canSync,amis:on,importer:true,sauvegarde:true,apropos:true,dev:devOn};
    secsEl.forEach(s=>{s.hidden=!vis[s.dataset.sec]});
  }else{
    secsEl.forEach(s=>{s.hidden=s.dataset.sec!==profState.sec});
  }
  const pch=$('#prof-pchead');
  if(pch){
    if(pc){
      if(on)pch.innerHTML='<div class="pchead">'+avatarHTML(profile||{pseudo:profPseudo()},'av112')+'<div class="fhead-txt"><div class="f-title" id="acc-name">'+esc(profPseudo())+'</div><div class="f-artist">'+esc(profEmail())+'</div><button class="btn" type="button" id="acc-prof">'+ic('pencil-simple')+'Modifier le profil</button>'+profVerifyHTML()+'</div>'+profStatsHTML()+'</div>';
      else if(canSync)pch.innerHTML='<div class="pperks">'+PROF_PERKS.map(([ico,t,d])=>'<div class="pperk">'+ic(ico)+'<div><b class="pperk-t">'+t+'</b><span class="pperk-d">'+d+'</span></div></div>').join('')+'</div>';
      else pch.innerHTML='<div class="pchead">'+profEmptyAv('av96')+'<div class="fhead-txt"><div class="f-title">Profil</div><div class="f-artist">'+esc(accIntroText())+'</div></div>'+profStatsHTML()+'</div>';
    }else pch.innerHTML='';
  }
  const sync=$('#acc-sync');if(sync)sync.hidden=!on;
  const ver=$('#acc-verify');if(ver)ver.hidden=!(on&&!fbUser.emailVerified&&(fbUser.providerData||[]).some(p=>p.providerId==='password'));
  renderRecheck();
  view.dataset.on=on?'1':'0';
  renderLogin();
  if(!$('#prof-amis').hidden)renderAmis();
  if(typeof tvProf!=='undefined'&&tvProf.open)renderTvProf();
}
function openProfSection(sec){
  if(tvUi()){if(!tvProf.open)openTvProf();return}
  if(pcTwo()&&!tvUi()){
    profState.pcSec=sec;
    if(sec==='dev')renderJeuCfg();
    renderProf();
    const map={profil:'#prof-sec-profil',login:'#prof-sec-login',amis:'#prof-amis',importer:'.prof-grp-data',sauvegarde:'.prof-grp-data',apropos:'#prof-sec-apropos',dev:'#prof-sec-dev'};
    const card=$(map[sec]||'#prof-sec-profil');
    if(card)card.scrollIntoView({block:'start',behavior:prefersReduced()?'auto':'smooth'});
    let f=null;
    if(sec==='login')f=$('#acc-email');
    else{
      const scope=sec==='sauvegarde'?$('#prof-sec-sauvegarde'):card;
      if(scope)f=[...scope.querySelectorAll('button,[href],input,select,textarea,[tabindex="0"]')].find(x=>!x.hidden&&x.offsetParent!==null)||null;
    }
    if(f)try{f.focus({preventScroll:true})}catch(e){}
    return;
  }
  profState.sec=sec;if(sec==='dev')renderJeuCfg();renderProf();scrollTo(0,0);
  const b=$('#prof-pane .prof-sec:not([hidden]) [data-pback]');if(b)try{b.focus({preventScroll:true})}catch(e){}
}
function profBack(){
  if(tvUi())return;
  if(pcTwo()&&!tvUi())return;
  const was=profState.sec;profState.sec='';renderProf();
  const b=$('#prof-side [data-psec="'+(was==='login'?'':was)+'"]')||$('#prof-side [data-psec]');if(b)try{b.focus({preventScroll:true})}catch(e){}
}
const profSectionOpen=()=>!$('#v-reglages').hidden&&!tvUi()&&!pcTwo()&&!!profState.sec;
/* --- Options développeur : 7 appuis rapides sur la ligne Version de « À propos » --- */
let devTaps=0,devTapT=null;
function enableDev(){try{localStorage.setItem('karaoke-dev','1')}catch(e){}devOn=true;showToast('Options développeur activées',null,null);renderProf();}
function hideDev(){try{localStorage.removeItem('karaoke-dev')}catch(e){}devOn=false;if(profState.sec==='dev')profState.sec='apropos';if(profState.pcSec==='dev')profState.pcSec='apropos';renderProf();showToast('Options développeur masquées',null,null);}
function verTap(){if(devOn)return;clearTimeout(devTapT);devTapT=setTimeout(()=>{devTaps=0},2000);devTaps++;if(devTaps>=7){devTaps=0;clearTimeout(devTapT);enableDev();}}
{const v=$('#ver-line');if(v)v.addEventListener('click',verTap)}
/* --- Modifier le profil et Bienvenue (maquette lot5-profil.html, blocs 10 à 12) --- */
let profEdit=null;
function openProfile(first){
  if(!fbUser)return;
  const sugg=(fbUser.displayName||(fbUser.email||'').split('@')[0]||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9_.-]+/g,'').slice(0,20);
  profEdit={first,pseudo:profile?profile.pseudo:(sugg.length>=3?sugg:''),avatar:avResolve(profile&&profile.avatar),fond:profile&&profile.fond||'',photo:profile&&profile.photo||'',crop:null};
  if(tvUi()){openTvProfileEdit(first);return}
  sheetReturn='';renderProfile();showSheet();
  if(profEdit.pseudo)checkPseudo();
}
function openTvProfileEdit(first){
  if(!fbUser)return;
  tvProf.open=true;tvProf.kind='edit';tvProf.choices=false;tvProf.editRow='pseudo';tvProf.editGrid=false;tvProf.gridFocus='';
  const el=$('#tvprof');if(!el)return;el.hidden=false;tvProfInert(true);renderTvProf(true);
  if(profEdit&&profEdit.pseudo)checkPseudo();
}
function profNote(txt,icn){return txt?'<svg class="ic" aria-hidden="true"><use href="#i-'+icn+'"></use></svg><span>'+esc(txt)+'</span>':''}
function setProfMsg(txt,icn,cls){const m=$('#p-msg');if(!m)return;m.innerHTML=profNote(txt,icn||'warning-circle');m.className='msg prof-msg'+(cls?' '+cls:'')}
function setProfCheck(txt,icn,cls){const c=$('#p-check');if(!c)return;c.innerHTML=profNote(txt,icn||'info');c.className='pcheck'+(cls?' '+cls:'')}
function renderProfile(){
  const box=$('#sheet-box'),e=profEdit,keep=!!$('#p-pseudo')&&box.dataset.kind==='profile';
  if(keep)e.pseudo=$('#p-pseudo').value;
  const top=box.scrollTop;box.dataset.kind='profile';
  if(e.crop){
    const msg=keep&&$('#p-msg')?$('#p-msg').textContent:'';
    box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">Cadrer la photo</h2><button class="iconbtn" type="button" data-pcrop-no aria-label="Annuler">'+IC.x+'</button></div>'
      +'<div class="crop" id="p-crop"><img id="p-cimg" alt="" draggable="false"><span class="crop-ring" aria-hidden="true"></span></div>'
      +'<label class="zoom"><span class="sr">Zoom</span><svg class="ic" aria-hidden="true"><use href="#i-magnifying-glass"></use></svg><input type="range" id="p-zoom" min="1" max="4" step="0.01" value="'+e.crop.z+'"></label>'
      +'<p class="hint crop-hint">Glisse la photo sous le cercle, zoome avec le curseur ou deux doigts.</p>'
      +'<p class="msg prof-msg" id="p-msg" role="status">'+esc(msg)+'</p>'
      +'<div class="ffoot crop-foot"><button class="btn-link" type="button" data-pcrop-no>Annuler</button><button class="btn main" type="button" data-pcrop-ok>Utiliser la photo</button></div>';
    box.scrollTop=top;
    const im=$('#p-cimg');im.src=e.crop.url;requestAnimationFrame(()=>placeCrop(true));
    return;
  }
  const chk=keep&&$('#p-check')?$('#p-check').outerHTML:'<p class="pcheck" id="p-check" role="status" aria-live="polite">'+profNote('3 à 20 caractères : lettres sans accent, chiffres, point, tiret ou tiret bas.','info')+'</p>';
  const msg=keep&&$('#p-msg')?$('#p-msg').innerHTML:'';
  const fond=e.fond||(AV[e.avatar]&&AV[e.avatar].color)||'magenta';
  const avs=Object.entries(AV).map(([id,a])=>'<button type="button" class="avcell" data-av="'+id+'" aria-pressed="'+(!e.photo&&e.avatar===id)+'" aria-label="'+esc(a.name)+'" title="'+esc(a.name)+'">'+avatarHTML({avatar:id,fond:e.fond||a.color},'av48')+'</button>').join('');
  const cols=Object.entries(AVS.colors).map(([k,c])=>'<button type="button" class="colcell" data-fond="'+k+'" aria-pressed="'+(!e.photo&&fond===k)+'" aria-label="'+esc(c.name)+'" title="'+esc(c.name)+'"><span class="coldot" style="background:linear-gradient(135deg,'+esc(c.c1)+','+esc(c.c2)+')"></span></button>').join('');
  const tv=tvUi();
  const photoHTML=tv
    ?(e.photo?'<div class="prof-photo"><button class="btn-link" type="button" data-pnophoto>Retirer la photo</button></div>':'')
    :'<div class="prof-photo"><label class="btn-link" for="p-file" tabindex="0" role="button"><svg class="ic" aria-hidden="true"><use href="#i-camera"></use></svg>Importer une photo</label>'+(e.photo?'<button class="btn-link" type="button" data-pnophoto>Retirer la photo</button>':'')+'</div><input type="file" id="p-file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" hidden>';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">'+(e.first?'Bienvenue !':'Modifier le profil')+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +(e.first?'<p class="hint prof-intro">Choisis ton pseudo et ton avatar.</p>':'')
   +'<div class="prof-av">'+avatarHTML({...e,pseudo:e.pseudo||'?'},'av96')+'</div>'
   +photoHTML
   +'<div class="gsec"><label class="glab" for="p-pseudo">Pseudo</label><label class="field"><svg class="ic" aria-hidden="true"><use href="#i-user-circle"></use></svg><input type="text" id="p-pseudo" maxlength="20" autocomplete="nickname" autocapitalize="off" spellcheck="false"'+(tv?' readonly':'')+' value="'+esc(e.pseudo)+'"></label>'+chk+'</div>'
   +'<div class="gsec"><p class="glab">Avatar</p><div class="avgrid" role="group" aria-label="Avatar">'+avs+'</div></div>'
   +'<div class="gsec"><p class="glab">Couleur du fond</p><div class="colgrid" role="group" aria-label="Couleur du fond">'+cols+'</div></div>'
   +'<p class="msg prof-msg" id="p-msg" role="status">'+msg+'</p>'
   +'<div class="ffoot prof-foot"><button class="btn main big" type="button" data-psave>'+(e.first?'C\'est parti':'Enregistrer')+'</button>'+(e.first?'<button class="btn-link" type="button" data-close>Plus tard</button>':'')+'</div>';
  box.scrollTop=top;
}
/* recadrage de la photo : on déplace et on zoome l'image sous un masque rond, puis on découpe le carré visible */
function placeCrop(first){
  const c=profEdit&&profEdit.crop,v=$('#p-crop');if(!c||!v)return;
  const V=v.clientWidth,w=c.img.naturalWidth,h=c.img.naturalHeight,k=V/Math.min(w,h)*c.z;
  if(first&&c.ox==null){c.ox=(V-w*k)/2;c.oy=(V-h*k)/2}
  if(c.V&&c.V!==V){c.ox*=V/c.V;c.oy*=V/c.V}
  c.V=V;c.k=k;
  c.ox=Math.min(0,Math.max(V-w*k,c.ox));c.oy=Math.min(0,Math.max(V-h*k,c.oy));
  const im=$('#p-cimg');im.style.width=w+'px';im.style.height=h+'px';im.style.transform='translate('+c.ox+'px,'+c.oy+'px) scale('+k+')';
}
function zoomCrop(z){
  const c=profEdit&&profEdit.crop;if(!c||!c.V)return;
  z=Math.min(4,Math.max(1,z));const V=c.V,cx=(V/2-c.ox)/c.k,cy=(V/2-c.oy)/c.k;
  c.z=z;const k=V/Math.min(c.img.naturalWidth,c.img.naturalHeight)*z;c.ox=V/2-cx*k;c.oy=V/2-cy*k;placeCrop();
  const r=$('#p-zoom');if(r&&+r.value!==z)r.value=z;
}
function cropDone(ok){
  const c=profEdit.crop;if(!c)return;
  if(ok){
    const sz=c.V/c.k,can=document.createElement('canvas');can.width=can.height=160;
    can.getContext('2d').drawImage(c.img,-c.ox/c.k,-c.oy/c.k,sz,sz,0,0,160,160);
    let d='';for(const q of [.82,.7,.55,.4]){d=can.toDataURL('image/jpeg',q);if(d.length<=PHOTO_MAX)break}
    if(goodPhoto(d)){profEdit.photo=d}else ok=false;
  }
  URL.revokeObjectURL(c.url);profEdit.crop=null;renderProfile();
  if(ok)setProfMsg('Photo prête : touche « Enregistrer ».','check-circle','ok');
  if($('#p-pseudo'))checkPseudo();
}
const ptrs=new Map();let pinch=null;
$('#sheet').addEventListener('pointerdown',e=>{const v=e.target.closest('#p-crop');if(!v||!profEdit||!profEdit.crop)return;e.preventDefault();v.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:profEdit.crop.z}}});
$('#sheet').addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId),c=profEdit&&profEdit.crop;if(!p||!c)return;
  if(ptrs.size===1){c.ox+=e.clientX-p.x;c.oy+=e.clientY-p.y;placeCrop()}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2&&pinch){const [a,b]=[...ptrs.values()];zoomCrop(pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/(pinch.d||1))}});
const ptrEnd=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null};
$('#sheet').addEventListener('pointerup',ptrEnd);$('#sheet').addEventListener('pointercancel',ptrEnd);
$('#sheet').addEventListener('wheel',e=>{if(!e.target.closest('#p-crop')||!profEdit||!profEdit.crop)return;e.preventDefault();zoomCrop(profEdit.crop.z*(e.deltaY<0?1.08:1/1.08))},{passive:false});
$('#sheet').addEventListener('input',e=>{if(e.target.id==='p-zoom')zoomCrop(+e.target.value)});
addEventListener('resize',()=>{if(profEdit&&profEdit.crop)placeCrop()});
// photo importée : l'utilisateur la cadre lui-même, puis elle est réduite à 160 px en JPEG (environ 10 Ko) et gardée dans le profil
$('#sheet').addEventListener('change',e=>{
  if(e.target.id!=='p-file'||!profEdit)return;const f=e.target.files&&e.target.files[0];if(!f)return;
  const url=URL.createObjectURL(f),img=new Image();
  setProfMsg('Ouverture de la photo…','info','');
  img.onload=()=>{if(!img.naturalWidth){img.onerror();return}setProfMsg('','info');profEdit.crop={img,url,z:1,ox:null,oy:null};renderProfile()};
  img.onerror=()=>{URL.revokeObjectURL(url);setProfMsg('Cette image ne peut pas être ouverte. Essaie une photo JPEG ou PNG.','warning-circle','bad')};
  img.src=url;
});
async function checkPseudo(){
  const inp=$('#p-pseudo'),out=$('#p-check');if(!inp||!out)return false;
  const v=inp.value.trim();
  if(!PSEUDO_RE.test(v)){setProfCheck('3 à 20 caractères : lettres sans accent, chiffres, point, tiret ou tiret bas.','info');return false}
  if(profile&&profile.cle===v.toLowerCase()){setProfCheck('Pseudo libre','check-circle','ok');return true}
  try{
    const s=await fb.getDoc(fb.doc(fb.db,'pseudos',v.toLowerCase()));
    if(!$('#p-pseudo')||$('#p-pseudo').value.trim()!==v)return false;
    const free=!s.exists()||s.data().uid===fbUser.uid;
    setProfCheck(free?'Pseudo libre':'Déjà pris : essaie une variante.',free?'check-circle':'warning-circle',free?'ok':'bad');
    return free;
  }catch(e){setProfCheck('','info');return true}
}
async function saveProfile(){
  const tv=tvUi()&&tvProf.open&&tvProf.kind==='edit',inp=$('#p-pseudo');
  const pseudo=(tv?(profEdit.pseudo||''):inp.value).trim();
  const {fond,photo}=profEdit,avatar=avResolve(profEdit.avatar);
  if(!PSEUDO_RE.test(pseudo)){
    setProfMsg('Pseudo : 3 à 20 caractères, lettres sans accent, chiffres, point, tiret ou tiret bas.','warning-circle','bad');
    if(tv){const r=$('#tvprof [data-tvpropeditrow="pseudo"]');if(r)try{r.focus({preventScroll:true})}catch(e){}}
    else inp.focus();
    return;
  }
  if(!avatar&&!photo){setProfMsg('Choisis un avatar ou importe une photo.','warning-circle','bad');return}
  const cle=pseudo.toLowerCase(),uid=fbUser.uid,b=fb.writeBatch(fb.db);
  const data={pseudo,cle,avatar:avatar||'',fond:fond||'',updated:fb.serverTimestamp()};if(photo)data.photo=photo;
  b.set(fb.doc(fb.db,'profils',uid),data);
  if(!profile||profile.cle!==cle){b.set(fb.doc(fb.db,'pseudos',cle),{uid});if(profile&&profile.cle)b.delete(fb.doc(fb.db,'pseudos',profile.cle))}
  setProfMsg('Enregistrement…','info','');
  try{await withTimeout(b.commit(),20000)}
  catch(e){setProfMsg(e&&e.code==='permission-denied'?'Ce pseudo est déjà pris : essaie une variante.':'Enregistrement impossible pour l\'instant'+errCode(e)+'.','warning-circle','bad');return}
  profile={pseudo,cle,avatar:avatar||'',fond:fond||'',photo:photo||''};saveProfileCache();
  if(tv){if(profEdit&&profEdit.first){closeTvProf()}else{tvProf.kind='main';tvProf.row='profil';tvProf.choices=false;tvProf.editGrid=false;renderTvProf(true)}renderSocial();showSync('Profil enregistré : '+pseudo+'.')}
  else{closeSheet();renderSocial();showSync('Profil enregistré : '+pseudo+'.')}
}
$('#sheet').addEventListener('input',e=>{
  if(e.target.id==='p-pseudo'){
    if(profEdit)profEdit.pseudo=e.target.value;
    clearTimeout(pseudoTimer);setProfCheck('Vérification…','info');pseudoTimer=setTimeout(checkPseudo,400);
  }else if(e.target.id==='fr-q')renderFriendSongs();
});
$('#sheet').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!profEdit&&!friendView)return;
  const kind=$('#sheet-box').dataset.kind;
  if(kind==='profile'&&t.dataset.av){const id=t.dataset.av;profEdit.avatar=id;profEdit.photo='';renderProfile();const b=$('#sheet-box [data-av="'+id+'"]');if(b)try{b.focus({preventScroll:true})}catch(x){}}
  else if(kind==='profile'&&t.dataset.fond){const k=t.dataset.fond;profEdit.fond=k;profEdit.photo='';if(!profEdit.avatar)profEdit.avatar=Object.keys(AV)[0];renderProfile();const b=$('#sheet-box [data-fond="'+k+'"]');if(b)try{b.focus({preventScroll:true})}catch(x){}}
  else if(kind==='profile'&&t.hasAttribute('data-pnophoto')){profEdit.photo='';renderProfile()}
  else if(kind==='profile'&&t.hasAttribute('data-pcrop-ok'))cropDone(true);
  else if(kind==='profile'&&t.hasAttribute('data-pcrop-no'))cropDone(false);
  else if(kind==='profile'&&t.hasAttribute('data-psave'))accRun(saveProfile);
  else if(kind==='friend'&&t.dataset.borrow!==undefined){const s=friendView.list[+t.dataset.borrow];if(!s||inCatalogue(s.title,s.artist))return;
    const nid=addSuggestion({title:s.title,artist:s.artist||'',year:s.year,style:s.style,lang:s.lang,langAuto:s.langAuto,mood:s.mood,art:safeImg(s.art)});
    if(/^https:\/\//.test(s.link||''))put(nid,{...songs[nid],link:s.link});
    catKeys=null;renderFriendSongs();showToast('Ajoutée à mes chansons','Modifier',()=>openSheet(nid,{friend:friendView.uid}),false)}
  else if(kind==='friend'&&t.hasAttribute('data-unfriend'))unfriend(friendView.uid);
});
/* --- vue « Amis » (maquette lot5-profil.html, blocs 13 à 15) --- */
function amRow(uid,acts){const p=people[uid]||{};return '<li class="srow amrow">'+avatarHTML(p,'av48')+'<div class="srow-t"><div class="srow-title">'+esc(p.pseudo||'Profil sans pseudo')+'</div></div><div class="amacts">'+acts+'</div></li>'}
function amBlock(cls,title,inside,hint){return '<div class="secblock amblock am-'+cls+'"><div class="seclab">'+title+'</div>'+(inside?'<ul class="srows amlist">'+inside+'</ul>':'<p class="hint">'+hint+'</p>')+'</div>'}
function renderAmis(){
  const box=$('#am-body');if(!box)return;
  if(!fbUser){box.innerHTML='<p class="hint">Connecte-toi pour ajouter des amis.</p>';return}
  const pcGrid=pcTwo()&&!tvUi();
  let h='';
  if(!profile)h+='<div class="panel"><p>Pour que tes amis te trouvent, choisis d\'abord ton pseudo.</p><button class="btn main" type="button" data-amprof>Choisir mon pseudo</button></div>';
  const inRows=reqIn.map(u=>amRow(u,'<button class="btn main small" type="button" data-amacc="'+esc(u)+'">'+ic('check-plain')+'Accepter</button><button class="btn small" type="button" data-amref="'+esc(u)+'">'+ic('x-plain')+'Refuser</button>')).join('');
  const frSorted=[...friendIds].sort((a,b)=>(people[a]?.pseudo||'').localeCompare(people[b]?.pseudo||'','fr'));
  let frBlock;
  if(pcGrid){
    const frBtns=frSorted.map(u=>{const p=people[u]||{},nm=p.pseudo||'Profil sans pseudo';return '<button class="amfr" type="button" data-amopen="'+esc(u)+'" aria-label="Voir les chansons de '+esc(nm)+'">'+avatarHTML(p,'av64')+'<span>'+esc(nm)+'</span></button>'}).join('');
    frBlock='<div class="secblock amblock am-fr"><div class="seclab">Mes amis</div>'+(frBtns?'<div class="amfgrid">'+frBtns+'</div>':'<p class="hint">Tu n\'as pas encore d\'amis. Cherche un pseudo pour envoyer une demande.</p>')+'</div>';
  }else{
    const frRows=frSorted.map(u=>amRow(u,'<button class="btn small" type="button" data-amopen="'+esc(u)+'">Ses chansons</button>')).join('');
    frBlock=amBlock('fr','Mes amis',frRows,'Tu n\'as pas encore d\'amis. Cherche un pseudo pour envoyer une demande.');
  }
  const outRows=reqOut.map(u=>amRow(u,'<button class="btn small" type="button" data-amcancel="'+esc(u)+'">'+ic('x-plain')+'Annuler</button>')).join('');
  h+='<div class="amgrid">'
   +(inRows?amBlock('in','Demandes reçues',inRows):'')
   +frBlock
   +(outRows?amBlock('out','Demandes envoyées',outRows):'')
   +'</div>';
  box.innerHTML=h;renderAmSearch();
}
function amState(uid){
  if(uid===fbUser.uid)return '<span class="pill soft">C\'est toi</span>';
  if(friendIds.includes(uid))return '<span class="pill soft">✓ Ami</span>';
  if(reqOut.includes(uid))return '<span class="pill soft">Demande envoyée</span>';
  if(reqIn.includes(uid))return '<button class="btn main small" type="button" data-amacc="'+esc(uid)+'">'+ic('check-plain')+'Accepter</button>';
  return '<button class="btn main small" type="button" data-amadd="'+esc(uid)+'">Ajouter</button>';
}
function renderAmSearch(){const ul=$('#am-res');if(ul)ul.innerHTML=amSearch.map(u=>amRow(u,amState(u))).join('')}
let amTimer=null;
$('#am-q').addEventListener('input',()=>{clearTimeout(amTimer);amTimer=setTimeout(searchFriends,350)});
async function friendSearch(q){
  const s=await withTimeout(fb.getDocs(fb.query(fb.collection(fb.db,'profils'),fb.where('cle','>=',q),fb.where('cle','<=',q+''),fb.orderBy('cle'),fb.limit(10))),20000);
  return s.docs.map(d=>{const p=cleanProfile(d.data());if(p)people[d.id]=p;return p?d.id:null}).filter(Boolean);
}
async function searchFriends(){
  const q=$('#am-q').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,''),msg=$('#am-msg');
  if(q.length<2){amSearch=[];renderAmSearch();msg.textContent=q?'Tape au moins 2 caractères.':'';return}
  if(!fbUser){msg.textContent='Connecte-toi d\'abord.';return}
  try{
    const ids=await friendSearch(q);
    if($('#am-q').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,'')!==q)return;
    amSearch=ids;
    msg.textContent=amSearch.length?'':'Personne avec ce pseudo.';renderAmSearch();
  }catch(e){msg.textContent='Recherche impossible pour l\'instant'+errCode(e)+'.'}
}
async function addFriend(uid){
  if(reqIn.includes(uid))return acceptFriend(uid);
  await withTimeout(fb.setDoc(fb.doc(fb.db,'demandes',fbUser.uid+'_'+uid),{de:fbUser.uid,pour:uid,le:fb.serverTimestamp()}),20000);
  if(!reqOut.includes(uid))reqOut=[...reqOut,uid];renderSocial();
  const m=$('#am-msg');if(m)m.textContent='Demande envoyée à '+(people[uid]?.pseudo||'cette personne')+'.';
}
async function acceptFriend(uid){
  const me=fbUser.uid,b=fb.writeBatch(fb.db);
  b.set(fb.doc(fb.db,'profils',me,'amis',uid),{depuis:fb.serverTimestamp()});
  b.set(fb.doc(fb.db,'profils',uid,'amis',me),{depuis:fb.serverTimestamp()});
  b.delete(fb.doc(fb.db,'demandes',uid+'_'+me));
  if(reqOut.includes(uid))b.delete(fb.doc(fb.db,'demandes',me+'_'+uid));
  await withTimeout(b.commit(),20000);
  reqIn=reqIn.filter(x=>x!==uid);reqOut=reqOut.filter(x=>x!==uid);if(!friendIds.includes(uid))friendIds=[...friendIds,uid];
  renderSocial();
  const m=$('#am-msg');if(m)m.textContent='Tu es maintenant ami avec '+(people[uid]?.pseudo||'cette personne')+' 🎉';
}
async function dropRequest(de,pour){
  await withTimeout(fb.deleteDoc(fb.doc(fb.db,'demandes',de+'_'+pour)),20000);
  reqIn=reqIn.filter(x=>x!==de);reqOut=reqOut.filter(x=>x!==pour);renderSocial();
}
let unfriendBusy=false;
async function unfriend(uid){
  if(unfriendBusy||askNo)return false;
  const name=(people[uid]&&people[uid].pseudo)||'cette personne';
  const tvIdx=(typeof tvProf!=='undefined'&&tvProf.open&&tvProf.kind==='amis')?tvAmRowIndex('fr:'+uid):-1;
  unfriendBusy=true;
  let ok=false;
  try{ok=await askYesNo('Retirer '+name+' de tes amis ? Tu ne verras plus ses chansons depuis ton profil.',{yes:'Retirer',no:'Garder',danger:true})}
  finally{unfriendBusy=false}
  if(!ok||!fbUser)return false;
  const me=fbUser.uid,b=fb.writeBatch(fb.db);
  b.delete(fb.doc(fb.db,'profils',me,'amis',uid));b.delete(fb.doc(fb.db,'profils',uid,'amis',me));
  try{await withTimeout(b.commit(),20000)}catch(e){const m=$('#fr-msg');if(m)m.textContent='Impossible pour l\'instant'+errCode(e)+'.';return false}
  friendIds=friendIds.filter(x=>x!==uid);
  const tvAmis=typeof tvProf!=='undefined'&&tvProf.open&&tvProf.kind==='amis';
  if(tvAmis){tvProf.choices=false;tvProf.who='';}
  if(!$('#sheet').hidden)closeSheet();
  renderSocial();
  if(typeof tvProf!=='undefined'&&tvProf.open){
    renderTvProf(true);
    if(tvAmis)tvAmFocusAfter(tvIdx);
  }
  return true;
}
$('#prof-amis').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;const d=t.dataset,msg=$('#am-msg');
  const run=fn=>accRun(async()=>{try{await fn()}catch(err){msg.textContent='Impossible pour l\'instant'+errCode(err)+'.'}});
  if(d.amadd)run(()=>addFriend(d.amadd));
  else if(d.amacc)run(()=>acceptFriend(d.amacc));
  else if(d.amref)run(async()=>{await dropRequest(d.amref,fbUser.uid);msg.textContent='Demande refusée.'});
  else if(d.amcancel)run(async()=>{await dropRequest(fbUser.uid,d.amcancel);msg.textContent='Demande annulée.'});
  else if(d.amopen)openFriend(d.amopen);
  else if(t.hasAttribute('data-amprof'))openProfile(false);
});
/* --- chansons d'un ami (lecture seule, on peut lui « emprunter » des chansons) --- */
async function openFriend(uid,keep,note){
  if(tvUi()){openTvFriend(uid);return}
  const p=people[uid]||{},name=p.pseudo||'Ami';
  sheetReturn='';
  const cached=keep&&friendView&&friendView.uid===uid&&friendView.list;
  if(!cached)friendView={uid,list:null};
  const box=$('#sheet-box');box.dataset.kind='friend';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">Chansons de '+esc(name)+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<div class="fr-head">'+avatarHTML(p,'av48')+'<div class="fr-txt"><div class="fr-name">'+esc(name)+'</div><div class="fr-count" id="fr-count"></div></div></div>'
   +'<label class="search"><span class="sr">Chercher une chanson</span>'+SEARCH_IC+'<input type="search" id="fr-q" placeholder="Chercher une chanson" autocomplete="off"></label>'
   +'<p class="msg" id="fr-msg" role="status">Je charge ses chansons…</p><ul class="srows amlist frlist" id="fr-list"></ul>'
   +'<button class="btn-quiet-danger fr-unfriend" type="button" data-unfriend>Retirer '+esc(name)+' de mes amis</button>';
  showSheet();
  if(cached){catKeys=null;$('#fr-msg').textContent=note||'';renderFriendSongs();return}
  try{
    const s=await withTimeout(fb.getDoc(fb.doc(fb.db,'catalogues',uid)),20000);
    if(!friendView||friendView.uid!==uid)return;
    catKeys=null;
    friendView.list=Object.values(cleanServer(s.data()||{})).sort((a,b)=>a.title.localeCompare(b.title,'fr'));
    if($('#fr-msg'))$('#fr-msg').textContent=friendView.list.length?'':'Pas encore de chansons.';
    renderFriendSongs();
  }catch(e){if($('#fr-msg'))$('#fr-msg').textContent='Ses chansons sont inaccessibles pour l\'instant'+errCode(e)+'.'}
}
function renderFriendSongs(){
  if(!friendView||!friendView.list||!$('#fr-list'))return;
  const q=norm($('#fr-q').value);
  const cnt=$('#fr-count');if(cnt)cnt.textContent=plural(friendView.list.length);
  $('#fr-list').innerHTML=friendView.list.map((s,i)=>[s,i]).filter(([s])=>!q||norm(s.title+' '+s.artist).includes(q)).slice(0,200).map(([s,i])=>
    '<li class="srow frrow">'+pic({title:s.title,art:safeImg(s.art)})+'<div class="srow-t"><div class="srow-title">'+esc(s.title)+'</div><div class="srow-sub">'+esc(s.artist||'')+'</div></div>'
    +(inCatalogue(s.title,s.artist)?'<span class="pill soft done"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg>Déjà là</span>':'<button class="btn main icon fr-plus" type="button" data-borrow="'+i+'" aria-label="Ajouter '+esc(s.title)+'">'+IC.plus+'</button>')+'</li>').join('');
}
$('#v-reglages').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.psec){openProfSection(t.dataset.psec);return}
  if(t.hasAttribute('data-pback')){profBack();return}
  if(t.hasAttribute('data-popenlogin')){openProfSection('login');return}
  if(t.hasAttribute('data-plogout')){accSignOut();return}
  if(t.id==='acc-prof'){if(fbUser)openProfile(false);return}
  if(t.id==='acc-resend'){accResend();return}
  if(t.id==='dev-hide'){hideDev();return}
});

/* ===== Mode soirée (un seul téléphone, celui qui pilote YouTube sur la télé) =====
   Participants : moi (mon catalogue), mes amis (leur catalogue, lu dans Firebase), des invités (un prénom ;
   ils chantent dans l'ensemble des catalogues présents). « À qui le tour ? » choisit qui chante (chacun passe
   une fois par tour), puis une chanson de son catalogue, jamais une déjà chantée ce soir. Gardé dans karaoke-party. */
var party=null,partyCats={},partyBusy=false;
let autoEndT=null,lastTourT=null,lastTourEl=null,lastTourAsk=null;
try{party=JSON.parse(localStorage.getItem('karaoke-party')||'null')}catch(e){}
if(!party||!Array.isArray(party.people))party=null;
function partySave(){try{if(party)localStorage.setItem('karaoke-party',JSON.stringify(party));else localStorage.removeItem('karaoke-party')}catch(e){}}
// remet le tirage et les personnes à zéro (invités retirés, tours, chansons déjà tirées)
function doPartyReset(){cancelAutoExtract();stopAudio();pendingGain=null;closeGameOverlays();sheetReturn='';party=null;partySave();closePlayer();closeNoVideo();closeSheet();renderParty();showScreen();if(window.KARA_SON)KARA_SON.update()}
function partyReset(){if(partyBusy){skipAnim=true;resetPending=true;return}doPartyReset()}
// petite fenêtre « Oui / Non » (à la place de l'ancien double appui « Confirmer »)
let askNo=null;
function askYesNo(text,opts){staleFull();if(askNo)return Promise.resolve(false);opts=opts||{};return new Promise(res=>{
  const d=document.createElement('div');d.className='ask gwin';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');
  let body;
  if(opts.title!==undefined)body='<div class="win-h">'+esc(opts.title)+'</div>'+(opts.sub?'<div class="win-sub">'+esc(opts.sub)+'</div>':'');
  else{const m=String(text).match(/^(.*?\?)\s+(.+)$/);body=m?'<div class="win-h">'+esc(m[1])+'</div><div class="win-sub">'+esc(m[2])+'</div>':'<div class="win-h">'+esc(text)+'</div>'}
  const row=opts.danger
    ?'<div class="ask-row col"><button class="btn danger" type="button" data-ask="1"><svg class="ic" aria-hidden="true"><use href="#i-warning"></use></svg>'+esc(opts.yes||'Retirer')+'</button><button class="btn main" type="button" data-ask="0">'+esc(opts.no||'Garder')+'</button></div>'
    :'<div class="ask-row"><button class="btn" type="button" data-ask="0">'+esc(opts.no||'Non')+'</button><button class="btn main" type="button" data-ask="1">'+esc(opts.yes||'Oui')+'</button></div>';
  d.innerHTML='<div class="ask-box">'+body+row+'</div>';
  const prev=document.activeElement;
  const end=v=>{d.remove();document.removeEventListener('keydown',key,true);askNo=null;try{prev&&prev.focus&&prev.focus()}catch(e){}res(v)};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false)}};
  askNo=()=>end(false);
  d.addEventListener('click',e=>{const b=e.target.closest('button');if(b)end(b.dataset.ask==='1')});
  document.addEventListener('keydown',key,true);
  document.body.appendChild(d);d.querySelector('[data-ask="0"]').focus();
})}
/* fenêtres et écrans du jeu de soirée (#33) : un calque au-dessus de l'appli, piloté au clic ou à la télécommande.
   Échap / Retour = valeur de o.esc (null par défaut) ; avec o.noEsc, ni Échap ni Retour ne ferment la fenêtre
   (seul closeGameOverlays() peut la fermer). Les boutons portent data-gv="valeur". */
let gOv=null;
function gameOverlay(o){
  o=o||{};
  staleFull();
  return new Promise(res=>{
    if(askNo){res(null);return}
    const d=document.createElement('div');d.className='ask gov'+(o.cls?' '+o.cls:'');d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
    d.innerHTML=o.html||'';
    const prev=document.activeElement,escV=o.esc!==undefined?o.esc:null;
    const end=v=>{if(!gOv||gOv.d!==d)return;d.remove();document.removeEventListener('keydown',key,true);askNo=null;gOv=null;try{prev&&prev.focus&&prev.focus({preventScroll:true})}catch(e){}res(v)};
    const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!o.noEsc)end(escV)}};
    gOv={d,end};
    askNo=o.noEsc?()=>{}:()=>end(escV);
    d.addEventListener('click',e=>{
      const b=e.target.closest('[data-gv]');
      if(b&&d.contains(b)){e.stopPropagation();end(b.dataset.gv);return}
      if(o.scrimClose&&e.target===d)end(escV);
    });
    document.addEventListener('keydown',key,true);
    document.body.appendChild(d);
    if(o.place)try{o.place(d)}catch(e){}
    const f=d.querySelector(o.focusSel||'[data-gv]')||d.querySelector('button');
    if(f)try{f.focus({preventScroll:true})}catch(e){}
  });
}
function closeGameOverlays(){
  if(autoEndT){clearTimeout(autoEndT);autoEndT=null}
  if(gOv)try{gOv.end(null)}catch(e){}
  closeLastTour();
  closePodium();
  closeGain();
}
function partyEnsure(){
  if(!party)party={people:[],round:[],done:[],cur:null,started:new Date().toISOString()};
  if(/^dz:\d/.test(party.source||'')){party.pls=[party.source.slice(3)];party.source='pl'}
  if(!Array.isArray(party.pls))party.pls=[];
  const me=party.people.find(p=>p.kind==='me');
  const myName=profile?profile.pseudo:'Toi';
  if(!me)party.people.unshift({id:'me',kind:'me',name:myName});else me.name=myName;
  // avatars des participants : un ancien id (disco, micro…) devient son animal (#73)
  party.people.forEach(p=>{if(p.avatar!==undefined){const a=avResolve(p.avatar);if(a!==p.avatar)p.avatar=a}});
  gameEnsure();
  partySave();
}
const songKey=s=>norm(stripVersions(s.title))+'|'+norm(s.artist);
const partyMatch=s=>(!fT.style||s.style===fT.style)&&(!fT.diff||String(s.diff)===fT.diff)&&(!fT.era||era(s.year)===fT.era)&&(!fT.fav||s.fav)&&(!fT.mood||fT.mood==='roue'||s.mood===fT.mood)&&(!fT.lang||(fT.lang==='none'?!s.lang:s.lang===fT.lang));
function personOf(p){
  if(p.kind==='me')return profile?{...profile,pseudo:p.name}:{pseudo:p.name};
  if(p.kind==='friend')return {...(people[p.uid]||{}),pseudo:p.name};
  return {avatar:avResolve(p.avatar),fond:p.fond,pseudo:p.name};
}
// les chansons possibles pour une personne (sans les filtres ni les chansons déjà chantées)
function catalogueOf(p){
  if(p.kind==='me')return all();
  if(p.kind==='friend'&&(partyCats[p.uid]||[]).length)return partyCats[p.uid];
  return commonPool();
}
/* playlists Deezer : publiques, sans compte ni clé, lues en JSONP (comme iTunes). Gardées 7 jours dans karaoke-deezer.
   Sélection faite par les équipes éditoriales de Deezer (identifiants vérifiés en nov. 2026). */
const DZ_PLAYLISTS=[
  ['7280809544','🎤 Karaoke Hits'],['1601999415','🚿 Chanter sous la douche'],['700895155','🇫🇷 Essentiels chanson française'],
  ['1420459465','🇫🇷 Essentiels variété française'],['791349661','🇫🇷 Bleu blanc hits 80'],['713806955','🇫🇷 Bleu blanc hits 2000'],
  ['1109890291','🇫🇷 Top France'],['1682657281','👫 Duos français'],['8847611602','👫 Duos (international)'],
  ['867825522','📼 Hits années 80'],['878989033','📀 Hits années 90'],['248297032','💿 Hits années 2000'],
  ['715215865','🎉 Party hits années 2010'],['13650084141','🔥 Hits années 2020'],['3631248842','🪩 Flashback Party'],
  ['8403360702','💔 Slows années 80'],['613860315','🏰 Disney, les classiques'],
];
let dzCache={},dzBusy={},dzErr={},dzFound=null,dzSearching=false,dzSearchErr=false,dzMeta={},dzMetaBusy=false;
try{dzMeta=JSON.parse(localStorage.getItem('karaoke-dzmeta')||'{}')||{}}catch(e){dzMeta={}}
for(const [id,m] of Object.entries(window.KARA_DZ_META||{}))if(!dzMeta[id])dzMeta[id]={at:Date.now(),pic:safeImg(m.pic),n:+m.n||0};
// pochette et nombre de titres des playlists proposées (une demande par playlist, une seule fois par mois)
async function loadDzMeta(){
  if(dzMetaBusy)return;const todo=DZ_PLAYLISTS.map(p=>p[0]).filter(id=>!dzMeta[id]||Date.now()-dzMeta[id].at>30*864e5);if(!todo.length)return;
  dzMetaBusy=true;let got=false;
  try{for(const id of todo){try{const d=await deezer('playlist/'+id,{});dzMeta[id]={at:Date.now(),pic:safeImg(d.picture_medium),n:+d.nb_tracks||0};got=true;try{localStorage.setItem('karaoke-dzmeta',JSON.stringify(dzMeta))}catch(e){}
    if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='party-songs')renderPartySheet('songs');if(typeof tvPl!=='undefined'&&tvPl.open)renderTvPl()}catch(e){break}await pauseMs(250)}}
  finally{dzMetaBusy=false;if(got&&typeof tvPl!=='undefined'&&tvPl.open)try{renderTvPl()}catch(e){}}
}
try{dzCache=JSON.parse(localStorage.getItem('karaoke-deezer')||'{}')||{}}catch(e){dzCache={}}
// si la connexion coupe ou si Deezer demande de ralentir (« Quota limit exceeded »), on patiente puis on réessaie (3 essais)
async function deezer(path,params){for(let k=0;;k++){try{return await deezerRaw(path,params)}catch(e){if(k>=2||!/network|timeout|quota/i.test(e.message))throw e;await new Promise(r=>setTimeout(r,2000*(k+1)))}}}
let dzNext=0;
async function deezerRaw(path,params){const w=dzNext-Date.now();dzNext=Math.max(Date.now(),dzNext)+170;if(w>0)await pauseMs(w);return deezerCall(path,params)}
function deezerCall(path,params){return new Promise((res,rej)=>{
  const cb='dzcb'+Date.now()+Math.floor(Math.random()*1e5),s=document.createElement('script');
  const done=()=>{clearTimeout(t);try{delete window[cb]}catch(e){window[cb]=undefined}s.remove()};
  const t=setTimeout(()=>{done();rej(new Error('timeout'))},15000);
  window[cb]=d=>{done();d&&d.error?rej(new Error(String(d.error.message||'deezer'))):res(d||{})};
  s.onerror=()=>{done();rej(new Error('network'))};
  s.src='https://api.deezer.com/'+path+'?'+new URLSearchParams({...params,output:'jsonp',callback:cb});
  document.head.appendChild(s);
})}
const dzName=id=>{const x=DZ_PLAYLISTS.find(p=>p[0]===id);return x?x[1]:(dzCache[id]&&dzCache[id].name)||'Playlist Deezer'};
async function loadDzAll(){for(const id of plIds())if(!dzBusy[id]&&!dzErr[id]&&!(dzCache[id]&&Date.now()-dzCache[id].at<7*864e5))await loadDz(id)}
async function loadDz(id,name){
  if(dzBusy[id])return;const c=dzCache[id];if(c&&Date.now()-c.at<7*864e5)return;
  dzBusy[id]=true;dzErr[id]=false;renderParty();
  try{
    const seen=new Set(),items=[];let idx=0,total=1;
    while(idx<total&&idx<400){
      const d=await deezer('playlist/'+id+'/tracks',{limit:100,index:idx});total=+d.total||0;const list=Array.isArray(d.data)?d.data:[];
      for(const t of list){if(t.readable===false)continue;const title=stripVersions(String(t.title_short||t.title||'')).trim(),artist=String(t.artist&&t.artist.name||'').trim();
        const k=norm(title)+'|'+norm(artist);if(!title||seen.has(k))continue;seen.add(k);items.push({title,artist,art:safeImg(t.album&&t.album.cover_medium)})}
      if(!list.length)break;idx+=100;
    }
    dzCache[id]={at:Date.now(),name:name||dzName(id),items};
    const keep=Object.entries(dzCache).sort((a,b)=>b[1].at-a[1].at).slice(0,12);dzCache=Object.fromEntries(keep);
    try{localStorage.setItem('karaoke-deezer',JSON.stringify(dzCache))}catch(e){}
  }catch(e){dzErr[id]=true}
  finally{dzBusy[id]=false;renderParty();showScreen();partyMoodScan()}
}
async function searchDz(){
  const q=($('#dz-q').value||'').trim();if(q.length<2)return;
  dzSearching=true;dzFound=null;dzSearchErr=false;renderParty();
  if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='party-songs')renderPartySheet('songs');
  try{const d=await deezer('search/playlist',{q,limit:50});
    const ed=p=>/deezer/i.test(p.user&&p.user.name||'')?1:0;
    dzFound=(Array.isArray(d.data)?d.data:[]).filter(p=>p&&p.id&&p.nb_tracks>=10).sort((a,b)=>ed(b)-ed(a)||b.nb_tracks-a.nb_tracks).slice(0,8)
      .map(p=>({id:String(p.id),name:String(p.title||'Playlist'),n:+p.nb_tracks||0,by:String(p.user&&p.user.name||''),pic:safeImg(p.picture_medium)}));
  }catch(e){dzFound=null;dzSearchErr=true}
  dzSearching=false;renderParty();
  if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='party-songs')renderPartySheet('songs');
  const i=$('#dz-q');if(i)i.value=q;
}
/* Deezer ne donne ni l'ambiance ni la difficulté :
   - ambiance : analysée en arrière-plan (ReccoBeats + Wikipédia, comme pour vos chansons), voir partyMoodScan ;
   - difficulté : celle de mon catalogue ou du catalogue d'un ami présent. */
let partyMoodBusy=false,partyMoodDone=0,partyMoodPause=0;
function diffMap(){const m={};for(const q of (party?party.people:[]))if(q.kind==='friend')for(const x of partyCats[q.uid]||[])if(DIFF[x.diff])m[songKey(x)]=x.diff;for(const x of all())if(DIFF[x.diff])m[songKey(x)]=x.diff;return m}
function plSongs(key){
  if(!/^dz:/.test(key))return [];const dm=diffMap(),seen=new Set(),out=[];
  for(const id of key.slice(3).split(',')){const c=dzCache[id];if(!c)continue;
    for(const x of c.items){const k=songKey(x);if(seen.has(k))continue;seen.add(k);out.push({...x,dz:true,plId:id,lang:guessTitleLang(x.title)||'',mood:knownMood(x),diff:dm[k]||0})}}
  return out;
}
const plMatch=s=>(!fT.style||s.dz||s.style===fT.style)&&(!fT.era||s.dz||era(s.year)===fT.era)&&(!fT.mood||fT.mood==='roue'||s.mood===fT.mood)&&(!fT.lang||(fT.lang==='none'?!s.lang:s.lang===fT.lang));
// toutes les chansons apportées par la soirée (moi + amis présents), sans doublons
function commonPool(){const seen=new Set(),out=[];for(const q of party.people)if(q.kind!=='guest')for(const s of (q.kind==='me'?all():partyCats[q.uid]||[])){const k=songKey(s);if(!seen.has(k)){seen.add(k);out.push(s)}}return out}
const plIds=()=>party&&party.source==='pl'&&Array.isArray(party.pls)?party.pls:[];
const plSource=()=>{const ids=plIds();return ids.length?'dz:'+ids.join(','):''};
async function partyMoodScan(){
  if(partyMoodBusy||!party||Date.now()<partyMoodPause)return;const pl=plSource();if(!pl||!ambAvailable())return;
  const unknown=x=>x.artist&&!(mkey(x) in moodCache)&&!(mkey(x) in DZ_MOODS);
  if(!plSongs(pl).some(unknown))return;
  partyMoodBusy=true;
  try{
    for(;;){
      if(plSource()!==pl||!ambAvailable())break;
      const items=plSongs(pl),todo=items.filter(unknown);
      partyMoodDone=items.length-todo.length;renderParty();
      if(!todo.length)break;
      const n=await askMoods(todo.slice(0,1));if(!n){partyMoodPause=Date.now()+60000;break} // une chanson à la fois : le compteur avance au fur et à mesure
    }
  }finally{partyMoodBusy=false;renderParty();if(party&&!party.cur&&!partyBusy)showScreen()}
}
function poolFor(p){
  const done=new Set(party.done.map(d=>d.key)),pl=plSource();
  if(pl){
    const nok=new Set();for(const s of all())if(s.nokar)nok.add(songKey(s));
    const off=s=>noVideoKeys.includes(songKey(s))||nok.has(songKey(s));
    return plSongs(pl).filter(s=>plMatch(s)&&!done.has(songKey(s))&&!off(s));
  }
  // pour mes propres chansons, la source de vérité est l'interrupteur « Exclure du tirage » (nokar), pas karaoke-novideo ;
  // pour le catalogue d'un ami ou d'un invité, nokar ne compte pas (seule la liste locale karaoke-novideo exclut)
  const me=p.kind==='me';
  const off=s=>me?!!s.nokar:noVideoKeys.includes(songKey(s));
  return catalogueOf(p).filter(s=>partyMatch(s)&&!done.has(songKey(s))&&!off(s));
}
async function partyFetch(){
  if(!party)return;const fr=party.people.filter(p=>p.kind==='friend'&&!partyCats[p.uid]);
  if(!fr.length||!fbUser||!fb)return;
  await Promise.all(fr.map(async p=>{try{const s=await withTimeout(fb.getDoc(fb.doc(fb.db,'catalogues',p.uid)),20000);partyCats[p.uid]=Object.entries(cleanServer(s.data()||{})).map(([id,x])=>({...x,id:'f'+id}))}catch(e){}}));
  renderParty();
}
function nextSinger(){
  let cand=party.people.filter(p=>!party.round.includes(p.id));
  if(!cand.length){party.round=[];if(gameOn())party.game.tour=(Math.floor(party.game.tour)||1)+1;cand=party.people.slice()}
  const lastP=party.done.length?party.done[party.done.length-1].p:null;
  if(cand.length>1)cand=cand.filter(p=>p.id!==lastP);
  return cand[Math.floor(rnd()*cand.length)];
}
/* --- jeu de soirée : moteur prévu en #32/#33 ; l'appli lit seulement les scores et les jokers s'ils existent --- */
const modeLabel=m=>({tranquille:'Tranquille',show:'Show',delire:'Délire'})[m]||'';
const MODE_DESC={tranquille:'On chante, sans points ni jokers',show:'Points, jokers et défis de scène',delire:'Points, jokers et défis déjantés'};
function modeHelp(m){return modeLabel(m)+' : '+MODE_DESC[m]}
function gameOn(){return !!(party&&party.people&&party.people.length>1&&party.game&&typeof party.game==='object')}
/* fin de soirée (#99) : 3 ou 5 tours, puis podium automatique. Un tour = tout le monde a chanté (ou passé). */
function toursOn(){return gameOn()&&(party.game.mode||'show')!=='tranquille'}
function tourDone(){return !!(party&&Array.isArray(party.people)&&party.people.length&&!party.cur&&Array.isArray(party.round)&&party.people.every(p=>party.round.includes(p.id)))}
function tourShown(){const g=party&&party.game;if(!g)return 1;return tourDone()?(Math.floor(g.tour)||1)+1:(Math.floor(g.tour)||1)}
function soireeFinie(){return !!(toursOn()&&tourDone()&&(Math.floor(party.game.tour)||1)>=(party.game.tours===5?5:3))}
function gameScores(){
  const g=party&&party.game;if(!g||!g.scores)return null;
  const sc=g.scores,raw=Array.isArray(sc)?sc.map((v,i)=>[v&&(v.id||v.p)||String(i),v]):Object.entries(sc);
  return raw.map(([id,v])=>{
    const p=party.people.find(x=>x.id===id)||party.people.find(x=>x.id===(v&&(v.p||v.id)));if(!p)return null;
    const pts=typeof v==='number'?v:+(((v&&(v.pts!==undefined?v.pts:v.points!==undefined?v.points:v.score))||0))||0;
    return {p,pts,jokers:jokersOf(p)};
  }).filter(Boolean).sort((a,b)=>b.pts-a.pts);
}
function jokersOf(p){
  const g=party&&party.game;if(!g||!p)return 0;let v;
  if(g.jokers&&typeof g.jokers==='object')v=g.jokers[p.id]!==undefined?g.jokers[p.id]:g.jokers[p.uid];
  if(v===undefined||v===null){const s=g.scores&&(Array.isArray(g.scores)?g.scores.find(x=>x&&(x.id===p.id||x.p===p.id)):g.scores[p.id]);if(s&&typeof s==='object')v=s.jokers!==undefined?s.jokers:s.jk}
  if(Array.isArray(v))v=v.length;return Math.max(0,+v||0);
}
/* --- moteur de jeu (#32) : points, jokers, défis et rebondissements à plusieurs (2 personnes et plus) --- */
const GAME_PTS={chanter:10,defi:20,decouverte:10,courage:5,bonus:10};
const DEFIS={
  scene:[
    'Chante le refrain en chuchotant, version intimiste.',
    'Chante le dernier refrain comme un chanteur d\'opéra.',
    'Chante un couplet avec toute l\'émotion du monde, comme si tu allais pleurer.',
    'Fais une chorégraphie sur le refrain.',
    'Fais chanter le refrain au public.',
    'Fais lever tout le monde au dernier refrain.',
    'Présente la chanson comme un animateur de télé avant de commencer.',
    'Fais applaudir le public en rythme.',
    'Entre sur « scène » comme une rock star.',
    'Termine par un salut de théâtre et un « Merci ! » comme au Zénith.',
    'Chante comme si c\'était la chanson de ta vie.',
    'Fais une dédicace avant de commencer.',
    'Chante comme un crooner de Las Vegas, avec un clin d\'œil à chaque phrase.',
    'Chante en mode comédie musicale : raconte l\'histoire avec les mains et le visage.',
    'Descends dans le public et chante un couplet au milieu des gens.',
    'Tiens la dernière note le plus longtemps possible.',
    'Choisis un choriste dans le public pour le refrain.',
  ],
  delire:[
    'Chante un couplet avec un accent (belge, québécois, marseillais…).',
    'Chante le refrain en faisant l\'écho de toi-même.',
    'Chante comme un chanteur de metal, voix saturée et headbang compris.',
    'Chante comme un commentateur de foot surexcité.',
    'Chaque fois que le public tape dans ses mains, passe de la voix la plus aiguë à la plus grave (et inversement).',
    'Mime les paroles d\'un couplet sans chanter : le public chante à ta place.',
    'Statue ! Quand le public crie « Statue ! », tu te figes ; tu repars quand il crie « Go ! ».',
    'Remplace un mot du refrain par « banane » à chaque fois.',
    'Chante un couplet en te pinçant le nez.',
    'Chante comme un robot.',
    'Chante en sautant sur place pendant le refrain.',
    'Chante comme si tu avais 4 ans.',
    'Chante comme une diva capricieuse : interromps-toi pour te plaindre de la lumière, du public, du micro.',
    'Chante comme si tu avais respiré de l\'hélium.',
    'Chante comme un pirate, avec des « Arrr ! » à la fin de chaque phrase.',
    'Fais la poule pendant tout le refrain.',
    'Après chaque refrain, trouve une rime improvisée avec le prénom de quelqu\'un du public.',
    'Chante comme le grand méchant d\'un film, avec un rire diabolique entre les phrases.',
    'Chante en berceuse, pour endormir tout le public.',
    'Chante comme un super-héros qui sauve le monde, pose héroïque à chaque refrain.',
    'La ferme en chœur : le public fait les chœurs en cris d\'animaux (meuh, ouaf, cot-cot) pendant le refrain.',
  ]};
const JOKER_TYPES=['autre','choix','ami','bouclier'];
const JOKER_LABEL={autre:'Autre chanson',choix:'Au choix',ami:'Appel à un ami',bouclier:'Bouclier'};
const JOKER_HELP={
  autre:'Tire une autre chanson',
  choix:'Choisis parmi 3 chansons',
  ami:'Chante en duo avec un ami',
  bouclier:'Refuse un défi sans perdre de points'
};
const JOKER_ICON={autre:'shuffle',choix:'hand-pointing',ami:'hand-grabbing',bouclier:'shield'};
const REBOND_TYPES=['mystere','cadeau','relais','choeur','blindtest','roue','vol'];
const REBONDS={
  mystere:{name:'Chanson mystère',text:'Le titre et l\'artiste restent cachés jusqu\'au démarrage de la vidéo.'},
  cadeau:{name:'Le cadeau',text:'Offre ta chanson à quelqu\'un d\'autre : cette personne la chante et gagne 10 points de plus.'},
  relais:{name:'Relais',text:'Une deuxième personne alterne les couplets avec toi : toutes les deux gagnent les points.'},
  choeur:{name:'Tous en chœur',text:'Tout le monde chante : chacun gagne les points de chant.'},
  blindtest:{name:'Blind test',text:'Écoute l\'extrait de 10 secondes : le premier qui donne le titre gagne 10 points, puis la personne tirée chante.'},
  roue:{name:'Roue de la fortune',text:'Tente ta chance : +5, +10, +20, un joker ou perdu.'},
  vol:{name:'Vol de joker',text:'Prends un joker au hasard à quelqu\'un d\'autre.'}
};
const JEU_DEF={defisShow:4,rebShow:5,defisDelire:1,rebDelire:6,suite:true};
let jeuCfg=Object.assign({},JEU_DEF);
try{const o=JSON.parse(localStorage.getItem('karaoke-jeu')||'{}');if(o&&typeof o==='object'){
  for(const k of ['defisShow','rebShow','defisDelire','rebDelire'])if(typeof o[k]==='number'&&isFinite(o[k])&&o[k]>=0)jeuCfg[k]=Math.floor(o[k]);
  if(typeof o.suite==='boolean')jeuCfg.suite=o.suite;
}}catch(e){}
function jeuSave(){try{localStorage.setItem('karaoke-jeu',JSON.stringify(jeuCfg))}catch(e){}}
function jeuReset(){jeuCfg=Object.assign({},JEU_DEF);jeuSave()}
const JEU_FIELDS=[['gc-defshow','defisShow'],['gc-rebshow','rebShow'],['gc-defdelire','defisDelire'],['gc-rebdelire','rebDelire']];
function showJeuMsg(t){const m=$('#gc-msg');if(m)m.textContent=t;const n=$('#tv-gc-msg');if(n)n.textContent=t}
function renderJeuCfg(){
  for(const [id,k] of JEU_FIELDS){const e=$('#'+id);if(e&&document.activeElement!==e)e.value=String(jeuCfg[k])}
  const c=$('#gc-suite');if(c)c.checked=!!jeuCfg.suite;
  document.querySelectorAll('#tvprof [data-gckey]').forEach(e=>{if(document.activeElement!==e)e.value=String(jeuCfg[e.dataset.gckey]??0)});
  const tg=document.querySelector('#tvprof [data-gctoggle="suite"]');
  if(tg){tg.setAttribute('aria-pressed',String(!!jeuCfg.suite));tg.textContent='Jamais deux chansons spéciales d\'affilée : '+(jeuCfg.suite?'Oui':'Non')}
  const lv=document.querySelector('#tvprof [data-tvprofrow="jeu"] .lval');
  if(lv){const tn=[...lv.childNodes].find(n=>n.nodeType===3);if(tn)tn.nodeValue=jeuCfg.defisShow+'/'+jeuCfg.rebShow+'/'+jeuCfg.defisDelire+'/'+jeuCfg.rebDelire}
}
for(const [id,k] of JEU_FIELDS){const e=$('#'+id);if(e)e.addEventListener('change',()=>{
  const raw=String(e.value).trim(),v=raw===''?NaN:Math.floor(+raw);
  if(!isFinite(v)||v<0){e.value=String(jeuCfg[k]);showJeuMsg('Entre un nombre (0 = jamais).');return}
  jeuCfg[k]=Math.min(99,v);jeuSave();e.value=String(jeuCfg[k]);showJeuMsg('Réglage enregistré sur cet appareil.');
})}
{const c=$('#gc-suite');if(c)c.addEventListener('change',()=>{jeuCfg.suite=!!c.checked;jeuSave();showJeuMsg('Réglage enregistré sur cet appareil.')});
const r=$('#gc-reset');if(r)r.addEventListener('click',()=>{jeuReset();renderJeuCfg();showJeuMsg('Valeurs par défaut revenues.')});
renderJeuCfg();}
// party.game : mode, points par personne, jokers par personne (types), défis déjà tirés, type de la dernière chanson, compteur
function gameEnsure(){
  if(!party)return;
  let g=party.game;
  if(!g||typeof g!=='object'){
    if(party.people.length<2)return;
    g=party.game={mode:'show',scores:{},jokers:{},defis:[],last:'',seenDefis:{scene:[],delire:[]},nb:0,tours:3,tour:1,lastSaid:false};
  }
  if(!['tranquille','show','delire'].includes(g.mode))g.mode='show';
  if(!g.scores||typeof g.scores!=='object'||Array.isArray(g.scores))g.scores={};
  if(!g.jokers||typeof g.jokers!=='object'||Array.isArray(g.jokers))g.jokers={};
  if(!g.seenDefis||typeof g.seenDefis!=='object'||Array.isArray(g.seenDefis))g.seenDefis={scene:[],delire:[]};
  if(!Array.isArray(g.seenDefis.scene))g.seenDefis.scene=[];
  if(!Array.isArray(g.seenDefis.delire))g.seenDefis.delire=[];
  if(!Array.isArray(g.defis))g.defis=[];
  if(typeof g.last!=='string')g.last='';
  if(typeof g.nb!=='number'||!isFinite(g.nb))g.nb=0;
  if(g.tours!==3&&g.tours!==5)g.tours=3;
  if(typeof g.tour!=='number'||!isFinite(g.tour)||g.tour<1)g.tour=1;else g.tour=Math.floor(g.tour);
  if(typeof g.lastSaid!=='boolean')g.lastSaid=false;
  for(const p of party.people){
    if(typeof g.scores[p.id]!=='number'||!isFinite(g.scores[p.id]))g.scores[p.id]=0;
    if(!Array.isArray(g.jokers[p.id]))g.jokers[p.id]=['autre'];
    else g.jokers[p.id]=g.jokers[p.id].filter(t=>JOKER_LABEL[t]).slice(0,3);
  }
}
function gameAward(pid,pts){
  if(!gameOn()||!pid||!pts)return 0;
  const g=party.game;if(typeof g.scores[pid]!=='number'||!isFinite(g.scores[pid]))g.scores[pid]=0;
  g.scores[pid]+=pts;return pts;
}
function gameHasJoker(p,type){
  if(!gameOn()||!p)return false;
  const a=party.game.jokers[p.id];return Array.isArray(a)&&a.includes(type);
}
function gameListJokers(p){
  if(!gameOn()||!p)return[];
  const a=party.game.jokers[p.id];return Array.isArray(a)?a.slice():[];
}
function gameGiveJoker(pid,type){
  if(!gameOn()||!pid)return'';
  const g=party.game,id=typeof pid==='string'?pid:pid.id;
  if(!g.jokers||typeof g.jokers!=='object')g.jokers={};
  const arr=Array.isArray(g.jokers[id])?g.jokers[id]:[];
  if(arr.length>=3)return'';
  const t=type&&JOKER_LABEL[type]?type:JOKER_TYPES[Math.floor(rnd()*JOKER_TYPES.length)];
  arr.push(t);g.jokers[id]=arr;return t;
}
function gameUseJoker(pid,type){
  if(!gameOn()||!pid)return false;
  const g=party.game,id=typeof pid==='string'?pid:pid.id;
  const arr=g.jokers&&g.jokers[id];if(!Array.isArray(arr))return false;
  const i=arr.indexOf(type);if(i<0)return false;
  arr.splice(i,1);return true;
}
function gamePickDefi(){
  const g=party.game,list=g.mode==='delire'?'delire':'scene',arr=DEFIS[list];
  let seen=Array.isArray(g.seenDefis&&g.seenDefis[list])?g.seenDefis[list].filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length):[];
  if(seen.length>=arr.length)seen=[];
  const avail=arr.map((_,i)=>i).filter(i=>!seen.includes(i));
  if(!avail.length)return null;
  const idx=avail[Math.floor(rnd()*avail.length)];
  return {list,idx,text:arr[idx]};
}
function gamePickRebond(p){
  const g=party.game,others=party.people.filter(x=>x.id!==p.id);
  const canVol=others.some(x=>jokersOf(x)>0)&&jokersOf(p)<3;
  const types=REBOND_TYPES.filter(t=>t!=='vol'||canVol);
  const type=types[Math.floor(rnd()*types.length)],r={type};
  if(type==='cadeau')r.to=null;
  else if(type==='relais'){const o=others[Math.floor(rnd()*others.length)];r.other=o?o.id:''}
  else if(type==='blindtest')r.winner=null;
  else if(type==='roue')r.result=null;
  else if(type==='vol'){
    const cands=others.filter(x=>jokersOf(x)>0);
    const victim=cands[Math.floor(rnd()*cands.length)];
    if(victim){
      const a=g.jokers[victim.id]||[],ji=Math.floor(rnd()*Math.max(1,a.length)),jt=a[ji];
      if(jt){r.from=victim.id;r.joker=jt}else r.type='mystere';
    }else r.type='mystere';
  }
  return r;
}
// selon le mode et les fréquences (réglages du jeu) : 'normal', 'defi' ou 'rebond' ; jamais les deux sur la même chanson.
// Un seul tirage par chanson : [0, 1/N_rebond) = rebond, puis [1/N_rebond, 1/N_rebond + 1/N_défi) = défi, le reste = normal.
// Ne modifie pas game.last / nb / seenDefis : la chanson n'est validée qu'au démarrage réel de la vidéo (gameCommitDraw).
function gamePickSpecial(){
  if(!gameOn())return'normal';
  const g=party.game,mode=g.mode||'show';
  if(mode==='tranquille')return'normal';
  if(mode==='show'&&jeuCfg.suite&&g.last&&g.last!=='normal')return'normal';
  const reb=jeuCfg[mode==='show'?'rebShow':'rebDelire'],def=jeuCfg[mode==='show'?'defisShow':'defisDelire'];
  const pr=reb>0?1/reb:0,pd=def>0?1/def:0,x=rnd();
  if(pr>0&&x<pr)return'rebond';
  if(pd>0&&x<pr+pd)return'defi';
  return'normal';
}
function gameStealJoker(thiefId,victimId,want,c){
  if(!gameOn()||!thiefId||!victimId||thiefId===victimId)return'';
  const g=party.game,thief=Array.isArray(g.jokers[thiefId])?g.jokers[thiefId]:[],vict=Array.isArray(g.jokers[victimId])?g.jokers[victimId]:[];
  if(!vict.length||thief.length>=3)return'';
  let i=want?vict.indexOf(want):-1;if(i<0)i=0;
  const t=vict.splice(i,1)[0];if(!t)return'';
  thief.push(t);g.jokers[thiefId]=thief;g.jokers[victimId]=vict;
  if(c&&c.rebond)c.rebond.joker=t;
  return t;
}
// au premier vrai démarrage de la vidéo tirée : consomme le défi tiré (seenDefis), avance last/nb et applique le vol de joker
function gameCommitSpecial(c){
  if(!c||c.none||!gameOn())return;
  const g=party.game,mode=g.mode||'show';
  if(mode==='tranquille'){g.last='normal';c.committed=true;return}
  const kind=c.special||(c.defi?'defi':c.rebond?'rebond':'normal');
  g.last=kind;g.nb=(g.nb||0)+1;
  if(c.defiList&&Number.isInteger(c.defiIdx)){
    if(!g.seenDefis||typeof g.seenDefis!=='object')g.seenDefis={scene:[],delire:[]};
    const all=DEFIS[c.defiList]||[];
    let arr=Array.isArray(g.seenDefis[c.defiList])?g.seenDefis[c.defiList]:[];
    if(arr.length>=all.length)arr=[];
    if(!arr.includes(c.defiIdx)){arr.push(c.defiIdx);g.seenDefis[c.defiList]=arr;g.defis=[...(Array.isArray(g.defis)?g.defis:[]),c.defiIdx]}
  }
  if(c.rebond&&c.rebond.type==='vol'&&c.rebond.from&&c.rebond.joker)gameStealJoker(c.p,c.rebond.from,c.rebond.joker,c);
  c.committed=true;
}
function gameCommitDraw(y){
  const c=party&&party.cur;
  if(!c||c.none)return;
  if(!c.committed)gameCommitSpecial(c);
  if(c.rebond&&c.rebond.type==='mystere'&&!c.rebond.revealed)c.rebond.revealed=true;
  partySave();
  if(!partyBusy)showScreen();
}
// la personne n'a jamais chanté cette chanson (moi : compteur sung ; ami : son catalogue ; invité : chansons déjà chantées ce soir)
function gameDiscovery(p,c){
  const k=c.key||songKey(c);
  if(p.kind==='me'){const s=(c.id&&songs[c.id])||all().find(x=>songKey(x)===k);return !s||!(s.sung>0)}
  if(p.kind==='friend'){const m=(partyCats[p.uid]||[]).find(x=>songKey(x)===k);return !m||!(m.sung>0)}
  return !party.done.some(d=>d.key===k);
}
// points d'une chanson comptée (aux deux tiers) : chanter, découverte, bonus éventuel ;
// le défi (s'il y en a un) attend la réponse des participants à la fermeture du lecteur (gameDefiResolve)
function gameRewardSong(){
  if(!gameOn()||!party.cur)return[];
  const c=party.cur,g=party.game,p=party.people.find(x=>x.id===c.p);
  if(!p||(g.mode||'show')==='tranquille')return[];
  const rb=c.rebond||{};
  let ids=[p.id];const bonus={};
  if(rb.type==='cadeau')bonus[p.id]=(bonus[p.id]||0)+GAME_PTS.bonus;
  else if(rb.type==='relais'&&rb.other)ids=[p.id,rb.other];
  else if(rb.type==='choeur')ids=party.people.map(x=>x.id);
  if(c.duo&&!ids.includes(c.duo)&&party.people.some(x=>x.id===c.duo))ids=[...ids,c.duo];
  const gain=[];
  for(const id of new Set(ids)){
    const q=party.people.find(x=>x.id===id);if(!q)continue;
    const lines=[];
    let pts=GAME_PTS.chanter;lines.push({ic:'microphone-stage',label:'Chantée',pts:GAME_PTS.chanter});
    if(gameDiscovery(q,c)){pts+=GAME_PTS.decouverte;lines.push({ic:'compass',label:'Découverte',pts:GAME_PTS.decouverte})}
    if(bonus[id]){pts+=bonus[id];lines.push({ic:'gift',label:'Cadeau',pts:bonus[id]})}
    if(!pts)continue;
    gameAward(id,pts);
    const row={p:q,pts,lines};
    if(c.defi){
      row.defiPending=true;
      row.defiText=c.defi;
      row.defiKind=(c.defiList==='delire'||(!c.defiList&&g&&g.mode==='delire'))?'delire':'scene';
    }
    gain.push(row);
  }
  return gain;
}
// réponse des participants au défi d'une chanson comptée : « Réussi » = +20 points et un joker par personne créditée
// (plafond 3 en main), « Raté » = rien de plus (chant et découverte gardés)
function gameDefiResolve(rows,ok){
  const pending=(rows||[]).some(row=>row&&row.defiPending);
  if(pending&&window.KARA_SON)KARA_SON.play(ok?'defi-reussi':'defi-rate');
  for(const row of rows||[]){
    if(!row||!row.defiPending)continue;
    delete row.defiPending;
    const id=row.p&&row.p.id;
    if(ok){
      gameAward(id,GAME_PTS.defi);
      row.pts+=GAME_PTS.defi;
      row.lines.push({ic:'star',label:'Défi réussi',pts:GAME_PTS.defi});
      if(jokersOf(row.p)<3){const t=gameGiveJoker(id);if(t)row.joker=t}
      else row.jokerFull=true;
    }else{
      row.lines.push({ic:'x',label:'Défi raté',pts:0});
    }
  }
  if(party)partySave();
  return rows;
}
// carte « Défi réussi ? » montrée à la fermeture du lecteur, avant l'écran des points ; Échap/Retour ne répondent pas
async function askDefiResult(rows){
  const r=(rows||[]).find(x=>x&&x.defiPending)||{};
  const del=r.defiKind==='delire';
  const html='<div class="ask-box">'
    +'<span class="g-pill soft defi-kind">'+ic(del?'smiley-wink':'star')+(del?'Défi Délire':'Défi Scène')+'</span>'
    +'<div class="defi-text">'+esc(r.defiText||'')+'</div>'
    +'<div class="win-h">Défi réussi ?</div>'
    +'<div class="ask-row"><button class="btn main" type="button" data-gv="ok">'+ic('check')+'Réussi</button>'
    +'<button class="btn" type="button" data-gv="ko">'+ic('x')+'Raté</button>'
    +'</div></div>';
  return gameOverlay({cls:'gcard defi-win defi-result',html,noEsc:true,focusSel:'[data-gv="ok"]'});
}
// la question en attente est aussi gardée dans party.defiPending (sérialisable) : un rechargement pendant la carte la rouvre
function defiSaveRows(rows){
  return (rows||[]).filter(r=>r&&r.defiPending).map(r=>({
    p:{id:r.p.id,kind:r.p.kind,name:r.p.name,uid:r.p.uid,avatar:r.p.avatar,fond:r.p.fond},
    pts:r.pts,
    lines:(r.lines||[]).map(l=>({ic:l.ic,label:l.label,pts:l.pts})),
    defiPending:true,defiText:r.defiText,defiKind:r.defiKind
  }));
}
function defiLoadRows(){
  const list=party&&party.defiPending&&Array.isArray(party.defiPending.rows)?party.defiPending.rows:[];
  return list.map(r=>({
    p:{...(r.p||{})},pts:+r.pts||0,
    lines:(r.lines||[]).map(l=>({ic:l.ic,label:l.label,pts:l.pts})),
    defiPending:true,defiText:r.defiText,defiKind:r.defiKind
  }));
}
let defiPendingBusy=false;
async function runDefiPending(){
  if(defiPendingBusy||!party||!party.defiPending||!Array.isArray(party.defiPending.rows)||!party.defiPending.rows.length)return;
  defiPendingBusy=true;
  try{
    for(;;){
      if(!party||!party.defiPending)return;
      if(!$('#player').hidden){await pauseMs(200);continue} // jamais pendant que le lecteur est ouvert
      if(askNo){await pauseMs(150);continue}                // une autre fenêtre est ouverte : on réessaie dès qu'elle se ferme
      const rows=defiLoadRows();
      const v=await askDefiResult(rows);
      if(v==='ok'||v==='ko'){
        if(!party||!party.defiPending)return;
        delete party.defiPending;
        gameDefiResolve(rows,v==='ok');
        showGain(rows);
        return;
      }
      if(!party||!party.defiPending)return; // remise à zéro de la soirée : sans effet
      // la carte n'a pas pu s'ouvrir (autre fenêtre ouverte au même moment) : on réessaiera
      await pauseMs(200);
    }
  }finally{defiPendingBusy=false}
}
function finishGain(rows){
  if(!rows||!rows.length)return;
  if(rows.some(r=>r&&r.defiPending)){runDefiPending();return}
  showGain(rows);
}
// noms affichés (tutoiement) : « Toi » pour moi, le prénom sinon, le pseudo s'il existe
function whoName(p){if(!p)return'';if(p.kind==='me')return profile&&profile.pseudo?profile.pseudo:'Toi';return p.name||''}
// « 🎤 Léa, c'est à toi ! » / « 🎤 À toi de chanter ! »
function singerLine(p){return p.kind==='me'?(profile&&profile.pseudo?'🎤 <b>'+esc(profile.pseudo)+'</b>, c\'est à toi&#8239;!':'🎤 À toi de chanter&#8239;!'):'🎤 Au tour de <b>'+esc(p.name)+'</b>'}
function resultPill(p,many){
  if(!many)return '<span class="tagpill">À toi de chanter&#8239;!</span>';
  const mine=p.kind==='me'&&!(profile&&profile.pseudo);
  return '<span class="tagpill has-av">'+avatarHTML(personOf(p),'av32')+(mine?'À toi de chanter&#8239;!':'C\'est à toi, '+esc(whoName(p))+'&#8239;!')+'</span>';
}
function musicCtx(){
  if(!$('#player').hidden)return false;
  if(playing||audio)return false;
  if($('#gpodium'))return false;
  if(gainEl)return false;
  if(party&&party.cur)return false;
  if(document.querySelector('.ask.gov, .anno-stage'))return false;
  return true;
}
function placeSndbar(){
  const bar=$('#sndbar'),nav=document.querySelector('nav.tabs'),ti=$('#tirage'),main=document.querySelector('main');
  if(!bar||!nav||!ti||!main)return;
  const clear=()=>{bar.style.bottom='';bar.style.right='';ti.style.removeProperty('--snd-reserve')};
  if(tvUi()||bar.hidden||$('#v-tirage').hidden){clear();return}
  if(innerWidth>=761){
    ti.style.removeProperty('--snd-reserve');
    bar.style.bottom='';
    const tr=ti.getBoundingClientRect(),mr=bar.parentElement.getBoundingClientRect();
    let right=mr.right-tr.right;
    const rank=$('#rank-wrap');
    if(rank&&!rank.hidden){
      const rr=rank.getBoundingClientRect(),bw=bar.offsetWidth||88,bh=bar.offsetHeight||40,top=mr.bottom-bh;
      const collision=rr.width>0&&rr.height>0&&tr.right-bw<rr.right-0.5&&tr.right>rr.left+0.5&&top<rr.bottom-0.5&&mr.bottom>rr.top+0.5;
      if(collision)right=-(parseFloat(getComputedStyle(ti).paddingRight)||0);
    }
    bar.style.right=right+'px';
    return;
  }
  bar.style.right='';
  const nr=nav.getBoundingClientRect(),bottom=Math.max(0,innerHeight-nr.top)+16;
  bar.style.bottom=bottom+'px';
  const mp=parseFloat(getComputedStyle(main).paddingBottom)||0;
  ti.style.setProperty('--snd-reserve',Math.max(0,bottom+48+8-mp)+'px');
}
function updateHomeBar(){const b=$('#home-bar'),h=!!(partyBusy||(party&&party.cur));if(b)b.hidden=h;const s=$('#sndbar');if(s)s.hidden=h;placeSndbar()}
function updateChrome(){updateHomeBar();renderRank()}
/* mini-classement de l'accueil : seulement quand le moteur de jeu a créé party.game.scores */
function tourPillHTML(){
  const g=party&&party.game;if(!g)return'';
  const n=tourShown(),m=g.tours===5?5:3;
  if(n>=m)return '<span class="tour-pill last">Dernier tour</span>';
  return '<span class="tour-pill">Tour '+n+' <b>sur '+m+'</b></span>';
}
function renderRank(){
  const el=$('#rank-wrap'),root=$('#tirage'),th=$('#tour-home');if(!el)return;
  const tv=document.documentElement.classList.contains('tv');
  const pc2=!tv&&document.documentElement.classList.contains('pc2');
  const rows=(!partyBusy&&party&&!party.cur&&gameOn()&&(party.game.mode||'show')!=='tranquille')?gameScores():null;
  // sur la télé et sur ordinateur (html.pc2), le classement s'affiche dès le début de la soirée, même à 0 point ;
  // sur téléphone, il attend au moins un score > 0 (#111 lot 2, #113)
  const on=!!(rows&&rows.length&&(tv||pc2||rows.some(r=>r.pts>0)));
  const tourOn=!!(party&&!partyBusy&&!party.cur&&toursOn());
  el.hidden=!on;if(root)root.classList.toggle('has-rank',on);
  if(th){th.hidden=!(tourOn&&!on);th.innerHTML=tourOn&&!on?tourPillHTML():''}
  if(!on){el.innerHTML='';el.classList.remove('compact');return}
  const compact=tv&&rows.length>4,shown=tv&&rows.length>8?rows.slice(0,7):rows,more=shown.length<rows.length?rows.length-shown.length:0;
  el.classList.toggle('compact',compact);
  const max=Math.max(1,...rows.map(r=>r.pts));
  el.innerHTML='<div class="rank'+(compact?' compact':'')+'" role="list" aria-label="Classement"><div class="rank-title"><span>Classement</span>'+(tourOn?'<span class="tour-slot" role="status">'+tourPillHTML()+'</span>':'')+'</div>'+shown.map((r,i)=>{
    const first=i===0&&r.pts>0;
    return '<div class="rk-row'+(first?' first':'')+'" role="listitem"><span class="rk-pos">'+(i+1)+'</span><span class="rk-av">'+avatarHTML(personOf(r.p),'av40')+(first?'<svg class="ic rk-crown" aria-hidden="true"><use href="#i-crown"></use></svg>':'')+'</span><div class="rk-mid"><span class="rk-name">'+esc(whoName(r.p))+'</span><span class="rk-bar"><i style="width:'+Math.max(0,Math.min(100,Math.round(r.pts/max*100)))+'%"></i></span>'+(r.jokers?'<span class="rk-jk">'+ic('cards')+r.jokers+' joker'+(r.jokers>1?'s':'')+'</span>':'')+'</div><span class="rk-pts">'+esc(String(r.pts))+'</span></div>';
  }).join('')+(more?'<div class="rk-more" role="listitem">+ '+more+' autres</div>':'')+'</div>';
}
function renderSetSummary(){
  const el=$('#set-sum');if(!el)return;partyEnsure();
  const avs='<span class="avstack" data-prio="1">'+party.people.map(p=>avatarHTML(personOf(p),'av24')).join('')+'</span>';
  const src=party.source==='pl'?'<span class="pip" data-prio="3" aria-label="Playlists">'+ic('playlist')+'</span>':'<span class="pip" data-prio="3" aria-label="Mes chansons">'+ic('music-notes')+'</span>';
  const mk=fT.mood!=='roue'&&MOODL[fT.mood]?fT.mood:'roue';
  const mood='<span class="pip" data-prio="4" aria-label="Ambiance : '+(mk==='roue'?'Au hasard':esc(MOODL[mk]))+'">'+ficheMoodIco(mk)+'</span>';
  const ml=gameOn()?modeLabel(party.game.mode):'';
  el.innerHTML=avs+src+mood+(ml?'<span class="pipmode" data-prio="2">'+esc(ml)+'</span>':'')+'<svg class="caret" data-prio="5" aria-hidden="true"><use href="#i-caret-right"></use></svg>';
  fitSetSummary();
}
/* résumé de l'accueil : on garde des pastilles entières ; les moins importantes (flèche, ambiance, source, mode) s'effacent seulement si la place manque */
function fitSetSummary(){
  const el=$('#set-sum'),btn=$('#set-open');if(!el||!btn||!el.children.length)return;
  const kids=[...el.children];kids.forEach(k=>k.removeAttribute('hidden'));
  if(tvUi()||btn.offsetParent===null)return;
  const cs=getComputedStyle(el),bs=getComputedStyle(btn);if(cs.display==='none')return;
  const gap=parseFloat(cs.columnGap)||0,btnGap=parseFloat(bs.columnGap)||0,pad=(parseFloat(bs.paddingLeft)||0)+(parseFloat(bs.paddingRight)||0),sl=btn.querySelector('.sl'),maxW=parseFloat(bs.maxWidth);
  const avail=(isFinite(maxW)?maxW:btn.parentElement.clientWidth)-pad-(sl?sl.getBoundingClientRect().width:0)-btnGap;
  const widths=new Map(kids.map(k=>[k,k.getBoundingClientRect().width]));
  kids.forEach(k=>k.setAttribute('hidden',''));
  let used=0,n=0;
  for(const k of [...kids].sort((a,b)=>(+a.dataset.prio||0)-(+b.dataset.prio||0))){const need=widths.get(k)+(n?gap:0);if(used+need<=avail-0.5){k.removeAttribute('hidden');used+=need;n++}}
}
let autoPvT=null;
function cancelAutoExtract(){pvGen++;if(autoPvT){clearTimeout(autoPvT);autoPvT=null}}
// extrait automatique de 30 s : un seul par chanson tirée ; jamais pour le blind test ni une chanson mystère non révélée,
// ni pendant l'annonce d'un rebondissement ou une carte de jeu, ni pendant le lecteur.
function autoExtractPossible(c){
  if(!c||c.none||c.autoPvDone)return false;
  if(c.rebond&&c.rebond.type==='blindtest')return false;
  if(c.rebond&&c.rebond.type==='mystere'&&!c.rebond.revealed)return false;
  if(rebondWaiting(c))return false;
  if(!$('#player').hidden)return false;
  if(document.querySelector('.ask.gov'))return false;
  return true;
}
function queueAutoExtract(c,delay){
  if(!autoExtractPossible(c))return false;
  c.autoPvDone=true;partySave();
  if(delay>0){
    const g=pvGen;
    autoPvT=setTimeout(()=>{
      autoPvT=null;
      if(g!==pvGen)return;
      if(!party||party.cur!==c)return;
      if($('#player').hidden)autoExtract(c.title,c.artist);
    },delay);
  }else autoExtract(c.title,c.artist);
  return true;
}
function queueResultAutoExtract(){
  const c=party&&party.cur;
  if(c)queueAutoExtract(c,0);
}
async function partyDraw(pid,sameSinger){
  if(partyBusy)return;cancelAutoExtract();partyEnsure();stopAudio();skipAnim=false;
  // soirée déjà terminée (tours changés ou participant retiré après un tour fini) : jamais de tour en trop
  if(!sameSinger&&soireeFinie()){endSoiree();return}
  const sc=$('#screen'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,many=party.people.length>1;
  const p=pid?party.people.find(x=>x.id===pid):sameSinger&&party.cur?party.people.find(x=>x.id===party.cur.p):many?nextSinger():party.people[0];if(!p)return;
  partyBusy=true;sc.setAttribute('aria-busy','true');updateChrome();
  let tadaFinal=false;
  if(window.KARA_SON)KARA_SON.play('clac');
  try{
    // 1. la roue choisit qui chante (à plusieurs)
    if(many&&!pid&&!sameSinger&&!reduce)await spinOn(sc,wheelPeople(party.people),party.people.indexOf(p),'Qui chante&#8239;?');
    let pool=poolFor(p),wheelMood='';
    // 2. « 🎡 Au hasard » : la roue choisit l'ambiance parmi celles présentes
    if(fT.mood==='roue'){
      // la roue ne propose que les ambiances qui ont encore des chansons pas encore tirées (sinon, nouveau tour)
      const seen0=new Set(party.seen||[]);let base=pool.filter(s=>!seen0.has(songKey(s)));if(!base.length){const ks=new Set(pool.map(songKey));party.seen=(party.seen||[]).filter(k=>!ks.has(k));base=pool}
      const have=['festif','energie','doux'].filter(m=>base.some(s=>s.mood===m));
      if(sameSinger&&party.cur&&MOODL[party.cur.wheel])wheelMood=party.cur.wheel;
      else if(have.length){wheelMood=have[Math.floor(rnd()*have.length)];if(!reduce){const sec=[];while(sec.length<6||sec.length%have.length)sec.push(...have);const idx=sec.map((m,i)=>m===wheelMood?i:-1).filter(i=>i>=0);await spinOn(sc,wheelMoods(sec),idx[Math.floor(rnd()*idx.length)],'La roue choisit l\'ambiance')}}
      if(wheelMood)pool=pool.filter(s=>s.mood===wheelMood);
    }
    if(sameSinger&&party.cur&&pool.length>1)pool=pool.filter(s=>songKey(s)!==party.cur.key);
    // « Autre chanson » : s'il ne reste que la chanson en cours dans cette ambiance, on reprend dans tout le pool
    // (seulement à plusieurs : seul, on garde le comportement d'avant #32)
    if(many&&sameSinger&&party.cur&&pool.length===1&&pool[0]&&songKey(pool[0])===party.cur.key){
      const alt=poolFor(p).filter(s=>songKey(s)!==party.cur.key);
      if(alt.length){pool=alt;wheelMood=''}
    }
    if(!party.round.includes(p.id))party.round.push(p.id);
    if(!pool.length){party.cur={p:p.id,none:true};partySave();return}
    // sans répétition : chaque chanson sort une fois avant de pouvoir revenir (party.seen)
    const seen=new Set(party.seen||[]);let fresh=pool.filter(s=>!seen.has(songKey(s)));
    if(!fresh.length){const ks=new Set(pool.map(songKey));party.seen=(party.seen||[]).filter(k=>!ks.has(k));fresh=pool}
    const s=fresh[Math.floor(rnd()*fresh.length)];
    const mine=all().find(x=>songKey(x)===songKey(s)),pl=plSource();
    const pick={p:p.id,key:songKey(s),id:p.kind==='me'&&mine?mine.id:null,pl:pl?'Deezer · '+dzName(s.plId):'',wheel:wheelMood,title:s.title,artist:s.artist||'',year:s.year||null,style:s.style||'',mood:s.mood||'',diff:s.diff,lang:s.lang||'',art:safeImg(s.art),link:/^https:\/\//.test(s.link||'')?s.link:'',from:p.kind==='guest'?'':p.name};
    // jeu de soirée (#32) : défi, rebondissement ou chanson normale ; enregistré seulement au vrai démarrage de la vidéo
    if(gameOn()){
      let kind=gamePickSpecial();
      if(kind==='defi'){const d=gamePickDefi();if(d){pick.defi=d.text;pick.defiList=d.list;pick.defiIdx=d.idx}else kind='normal'}
      else if(kind==='rebond'){pick.rebond=gamePickRebond(p)}
      pick.special=kind;
    }
    party.seen=[...(party.seen||[]),pick.key].slice(-3000);
    if(pl&&!pick.mood&&pick.artist&&ambAvailable()&&!(mkey(pick) in moodCache)&&!(mkey(pick) in DZ_MOODS))askMoods([pick]).then(()=>{const m=knownMood(pick);if(m&&party&&party.cur&&party.cur.key===pick.key){party.cur.mood=m;partySave();showScreen()}});
    // 3. les titres défilent à leur propre rythme (départ immédiat), puis « Et ce sera… » (#108 : 26 changements de titre sur 6,5 s ; le 26e est le gagnant)
    // Défilé : ralentissement régulier (exposant 1) pour que les derniers titres arrivent à intervalles qui grandissent, sans traîne trop longue.
    try{navigator.vibrate&&navigator.vibrate(15)}catch(e){}
    if(!reduce&&fresh.length>=3){
      const who=many?'<div class="singer">'+avatarHTML(personOf(p),'av-row')+'<p>'+singerLine(p)+'</p></div>':'';
      await new Promise(res=>{
        const NT=26;let shown=0,curR=null,prev=null,ralentit=false,won=false,first=true,raf=null,safety=null,done=false;
        const finish=()=>{if(done)return;done=true;clearTimeout(safety);if(raf)cancelAnimationFrame(raf);res()};
        safety=setTimeout(finish,12000); // filet de sécurité (onglet masqué)
        const draw=inner=>{
          if(first){phaseSwap(sc,'screen anim shuffle','<div class="phase-content">'+inner+'</div>');first=false}
          else{
            const pc=[...sc.children].find(x=>x.classList.contains('phase-content'));
            if(pc)pc.innerHTML=inner;else sc.innerHTML='<div class="phase-content">'+inner+'</div>';
          }
        };
        const frameHTML=(r,lab,last)=>'<div class="drum'+(last?' winner':'')+'">'+who+'<p class="lab">'+lab+'</p><h2>'+esc(r.title)+'</h2><p class="art">'+esc(r.artist||'')+'</p></div><p class="anim-hint">'+animHint()+'</p>';
        // Effet de vitesse sur le texte (#108) : plus le titre vient vite, plus il arrive d'en bas, étiré et flou (téléphone, PC et télé).
        const speedText=gap=>{
          const s=Math.min(1,Math.max(0,(450-gap)/300)),ms=Math.max(80,Math.min(260,gap*.8));
          const k0={transform:'translateY(-'+(18*Math.max(.3,s))+'px) scaleY('+(1+.15*s)+')',opacity:.4,filter:'blur('+(2*s)+'px)'};
          const k1={transform:'none',opacity:1,filter:'blur(0)'};
          sc.querySelectorAll('.drum h2, .drum .art').forEach(el=>el.animate([k0,k1],{duration:ms,easing:'ease-out'}));
        };
        const t0=performance.now();let lastChange=t0;
        const tick=()=>{
          if(done)return;
          if(skipAnim)return finish();
          const now=performance.now(),t=(now-t0)/1000;
          if(t>=DRUM_T){
            if(!won){
              won=true;
              draw(frameHTML(s,'Et ce sera…',true));
              sc.className='screen anim shuffle win';try{navigator.vibrate&&navigator.vibrate([30,60,30])}catch(e){}
              if(!rebondWaiting(pick)&&window.KARA_SON){tadaFinal=true;KARA_SON.play('tada')}
              animWait(1300).then(finish);
            }
            return;
          }
          const idx=Math.min(NT-1,Math.floor(DRUM_POS[Math.min(600,Math.round(t/DRUM_T*600))]/DRUM_POS[600]*NT));
          const ral=t>=2.5;
          const newTitle=!curR||idx>shown;
          if(newTitle){
            let r=s;
            do{r=fresh[Math.floor(Math.random()*fresh.length)]}while(fresh.length>2&&(r===prev||r===s));
            prev=r;curR=r;shown=idx;ralentit=ral;
            draw(frameHTML(curR,ral?'Ça ralentit…':'Tirage…',false));
            if(window.KARA_SON)KARA_SON.play('bip-'+(1+shown%4));
            const gap=now-lastChange;lastChange=now;speedText(gap);
          }else if(ral!==ralentit){
            // Seul le libellé change : pas de reconstruction du HTML (évite un saut d'affichage à 2,5 s).
            ralentit=ral;
            const lab=sc.querySelector('.drum .lab');if(lab)lab.textContent=ral?'Ça ralentit…':'Tirage…';
          }
          raf=requestAnimationFrame(tick);
        };
        tick();
      });
    }
    party.cur=pick;partySave();justDrawn=!reduce&&!skipAnim;
  }finally{
    partyBusy=false;sc.removeAttribute('aria-busy');
    if(resetPending){resetPending=false;doPartyReset();return}
    showScreen();renderParty();
    const curFin=party&&party.cur;
    const tada=!!(curFin&&!curFin.none&&!skipAnim&&!reduce&&!rebondWaiting(curFin));
    if(!tadaFinal&&tada&&window.KARA_SON)KARA_SON.play('tada');
    if(curFin)queueAutoExtract(curFin,tadaFinal?400:tada?1200:0);
    if(window.KARA_SON)KARA_SON.update();
    const r=sc.getBoundingClientRect(),navh=innerWidth<761?76:0;if(r.top<70||r.bottom>innerHeight-navh)sc.scrollIntoView({block:'start',behavior:reduce?'auto':'smooth'});
  }
}
/* écran « Points gagnés » (#33) : montré à la fermeture du lecteur, jamais pendant la vidéo ; une page par personne,
   se ferme tout seul après ~4 s ou à un appui / OK ; en Tranquille, aucun écran (pas de points) */
let pendingGain=null,gainRows=[],gainIdx=0,gainTimer=null,gainEl=null;
function partyDone(){
  if(!party||!party.cur||party.cur.none)return;
  stopAudio();
  const c=party.cur,p=party.people.find(x=>x.id===c.p);
  // moteur de jeu (#32) : points et jokers avant de compter la chanson (la découverte lit le compteur d'avant)
  const gain=gameOn()?gameRewardSong():[];
  party.done.push({p:c.p,name:p?p.name:'',t:c.title,a:c.artist,key:c.key,at:new Date().toISOString()});
  if(c.id&&songs[c.id])sung(c.id);
  if(gain&&gain.some(r=>r&&r.defiPending))party.defiPending={rows:defiSaveRows(gain)};
  party.cur=null;partySave();showScreen();renderParty();
  if(gain&&gain.length)pendingGain=gain;
  if(window.KARA_SON)KARA_SON.update();
}
/* confettis statiques des écrans de fête (#33) : posés en haut et en bas, jamais sur le texte (aucune animation) */
const PARTY_CONFETTI='<span class="confetti c-a" style="left:3%;top:5%;width:14px;height:14px;transform:rotate(18deg)"></span><span class="confetti c-b round" style="left:9%;top:9%;width:12px;height:12px"></span><span class="confetti c-c" style="left:17%;top:4%;width:18px;height:8px;transform:rotate(-24deg)"></span><span class="confetti c-d round" style="left:24%;top:7%;width:10px;height:10px"></span><span class="confetti c-a round" style="left:66%;top:4%;width:12px;height:12px"></span><span class="confetti c-d" style="left:73%;top:8%;width:16px;height:8px;transform:rotate(22deg)"></span><span class="confetti c-b round" style="left:80%;top:4%;width:12px;height:12px"></span><span class="confetti c-a" style="left:88%;top:8%;width:12px;height:16px;transform:rotate(32deg)"></span><span class="confetti c-b round" style="left:95%;top:14%;width:12px;height:12px"></span><span class="confetti c-a" style="left:4%;top:84%;width:12px;height:12px;transform:rotate(-18deg)"></span><span class="confetti c-c round" style="left:10%;top:88%;width:10px;height:10px"></span><span class="confetti c-d" style="left:16%;top:91%;width:16px;height:8px;transform:rotate(16deg)"></span><span class="confetti c-a round" style="left:71%;top:88%;width:12px;height:12px"></span><span class="confetti c-b" style="left:78%;top:91%;width:12px;height:16px;transform:rotate(-28deg)"></span><span class="confetti c-c round" style="left:86%;top:86%;width:10px;height:10px"></span><span class="confetti c-d round" style="left:93%;top:91%;width:12px;height:12px"></span>';
function gainEntryHTML(row){
  const lines=(row.lines||[]).map(l=>'<div class="pts-row">'+ic(l.ic)+'<span>'+esc(l.label)+'</span><b>+'+l.pts+'</b></div>').join('');
  const pill=row.joker?'<span class="g-pill soft joker-pill">'+ic(JOKER_ICON[row.joker]||'cards')+'Nouveau joker : '+esc(JOKER_LABEL[row.joker])+'</span>'
    :row.jokerFull?'<span class="g-pill soft joker-pill">'+ic('cards')+'Joker perdu : tu en as déjà 3</span>':'';
  return PARTY_CONFETTI+'<div class="pts-col">'+avatarHTML(personOf(row.p),'av96')+'<div class="pts-name">'+esc(whoName(row.p))+'</div><div class="pts-big">+'+row.pts+'</div><div class="pts-rows">'+lines+'</div>'+pill+'</div>';
}
let gainAsk=null;
function showGain(list){
  if(!list||!list.length)return;
  staleFull();
  closeGain();
  gainRows=list.slice();gainIdx=0;
  const d=document.createElement('div');d.id='ggain';d.className='ask gpts';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.tabIndex=-1;
  document.body.appendChild(d);gainEl=d;
  if(window.KARA_SON)KARA_SON.update();
  d.addEventListener('click',()=>nextGain());
  gainAsk=()=>nextGain();askNo=gainAsk;
  document.addEventListener('keydown',gainKey,true);
  renderGain();
}
function gainKey(e){
  if(!gainEl)return;
  if(e.key==='Escape'||e.key==='Enter'||e.key===' '||e.keyCode===23){e.preventDefault();e.stopPropagation();nextGain()}
}
function renderGain(){
  if(!gainEl)return;
  const row=gainRows[gainIdx];if(!row){closeGain();return}
  avStop(gainEl.querySelector('.av96'));
  gainEl.innerHTML=gainEntryHTML(row);
  avAnimate(gainEl.querySelector('.av96'),'sing');
  if(window.KARA_SON){
    KARA_SON.play('points');
    if(row.joker)setTimeout(()=>{if(gainEl)KARA_SON.play('joker')},400);
  }
  clearTimeout(gainTimer);gainTimer=setTimeout(nextGain,4000);
  if(tvUi())try{gainEl.focus({preventScroll:true})}catch(e){}
}
function nextGain(){
  if(!gainEl)return;
  gainIdx++;
  if(gainIdx>=gainRows.length){closeGain();showScreen();renderParty();if(tvUi()){const b=$('#screen #spot:not([disabled])')||$('#screen [data-ytdraw]');if(b)try{b.focus({preventScroll:true})}catch(e){}}return}
  renderGain();
}
function closeGain(){
  clearTimeout(gainTimer);gainTimer=null;gainRows=[];gainIdx=0;
  document.removeEventListener('keydown',gainKey,true);
  if(gainEl){avStop(gainEl.querySelector('.av96'));gainEl.remove();gainEl=null;}
  if(askNo===gainAsk)askNo=null;
  gainAsk=null;
  if(window.KARA_SON)KARA_SON.update();
}
function partyScreen(sc){
  partyEnsure();
  if(party&&party.defiPending&&$('#player').hidden&&!defiPendingBusy)runDefiPending();
  const c=party.cur,p=c&&party.people.find(x=>x.id===c.p),many=party.people.length>1,pl=plSource();
  if(!c||!p){
    // relance après rechargement avec le podium ouvert : on rouvre le podium (les points ne sont pas modifiés)
    if(gameOn()&&(party.game.mode||'show')!=='tranquille'&&party.game.podiumShown&&!$('#gpodium'))showPodium(gameScores()||[],{instant:true});
    const n=poolFor(many?party.people[1]:party.people[0]).length,tv=document.documentElement.classList.contains('tv');
    if(party.source==='pl'&&!plIds().length){setScreen(sc,'screen idle','<p class="lab">Playlists</p><h2>Choisis tes playlists</h2><p class="empty'+(tv?' tv-line':'')+'">'+(tv?'Choisis une ou plusieurs playlists Deezer.':'Une ou plusieurs playlists Deezer : leurs chansons sont mises en commun.')+'</p><div class="actions"><button class="btn main" type="button" data-psheet="songs">Choisir des playlists</button></div>');return}
    if(!many&&!pl&&!all().length){setScreen(sc,'screen idle','<h2>'+(tv?'Rien à chanter pour l\'instant':'Rien à chanter… pour l\'instant')+'</h2><p class="empty'+(tv?' tv-line':'')+'">'+(tv?'Ajoute des chansons ou choisis une playlist Deezer.':'Ajoute quelques titres, importe ta sauvegarde, ou tire dans une playlist Deezer.')+'</p><div class="actions"><button class="btn main" type="button" data-go="catalogue">Ajouter des chansons</button><button class="btn" type="button" data-pplay>Une playlist Deezer</button></div>');return}
    // Garder le bouton (et le focus télé) si seul le catalogue a été rafraîchi.
    const spot=sc.querySelector('#spot');
    if(spot)spot.disabled=!(n||many);
    else phaseSwap(sc,'screen idle home','<div class="disco-home">'+disco.home+'<button class="roulette" id="spot" type="button" data-pnext'+(n||many?'':' disabled')+' aria-label="Tirer au sort">'+disco.mic+'<span>TIRER<br>AU SORT</span></button></div>');
    lastTourCheck();autoEndCheck();
    return;
  }
  if(c.none){
    setScreen(sc,'screen idle',(many?'<span class="tagpill has-av">'+avatarHTML(personOf(p),'av32')+'Au tour de '+esc(whoName(p))+'</span>':'<h2>Plus rien à tirer</h2>')
      +'<p class="empty">'+(partyMoodBusy&&fT.mood?'Analyse des ambiances de la playlist en cours : réessaie dans un instant, ou choisis « Au hasard ».':'Plus aucune chanson'+(many?' pour '+esc(whoName(p)):'')+' avec ces filtres : élargis l\'ambiance ou la difficulté'+(many?', ou passe son tour.':'.'))+'</p>'
      +'<div class="actions"><button class="btn" type="button" data-pskip>'+(many?'Passer son tour':'Retour')+'</button>'+(many?'<button class="btn" type="button" data-pnext>Quelqu\'un d\'autre</button>':'')+'</div>');
    return;
  }
  const game=gameOn();
  // vol de joker dont la cible tirée n'est plus une participante : on revient à une chanson normale (jamais d'annonce bloquée)
  if(game&&c.rebond&&c.rebond.type==='vol'&&!party.people.some(x=>x.id===c.rebond.from)){delete c.rebond;c.special='normal';partySave()}
  const jk=jokersOf(p);
  // rebondissement pas encore réglé : annonce plein écran (#33) à la place du résultat
  if(game&&c.rebond&&rebondWaiting(c)){
    setScreen(sc,'screen ganno-screen','<div class="anno-stage">'+rebondAnnoHTML(c,p)+'</div>');
    if(window.KARA_SON&&!c.rebondSnd){c.rebondSnd=true;partySave();KARA_SON.play('rebond')}
    if(tvUi()){const f=sc.querySelector('[data-gbwinner], [data-gcadeau], [data-groue], [data-gack]');if(f)try{f.focus({preventScroll:true})}catch(e){}}
    justDrawn=false;return;
  }
  const actions=many
    ?'<div class="res-actions row2">'+(game&&jk>0?'<button class="btn" type="button" data-pjokers>'+ic('cards')+'Jokers<span class="jk-count">'+jk+'</span></button>':'')+'<button class="btn" type="button" data-pskip>'+ic('skip-forward')+'Passer son tour</button></div>'
    :'<div class="res-actions"><button class="btn" type="button" data-pagain>'+ic('shuffle')+'Autre chanson</button></div>';
  const mine=(c.id&&songs[c.id])||(catKeys=null,inCatalogue(c.title,c.artist));
  const myst=c.rebond&&c.rebond.type==='mystere'&&!c.rebond.revealed;
  const hide=myst;
  const gblock=game?(gameRebondHTML(c)+(c.duo&&partyPerson(c.duo)?'<div class="gcard-inline"><b>En duo</b><p>'+esc(whoName(partyPerson(c.duo)))+' chante avec toi : tous les deux gagnent les points.</p></div>':'')):'';
  const big=!tvUi()&&matchMedia('(min-width:761px)').matches;
  const bulbsPart=hide
    ?'<div class="bulbs"><span class="cover '+(big?'cover320':'cover200')+'"><span class="q" aria-hidden="true">'+ic('question')+'</span></span></div>'
    :bulbsHTML(c);
  const titlePart=hide
    ?'<div class="rtitle-block"><h2 class="rtitle">Chanson mystère</h2><p class="hintline">Le titre apparaît au lancement de la vidéo.</p></div>'
    :'<div class="rtitle-block"><h2 class="rtitle">'+esc(c.title)+'</h2><p class="rartist">'+esc(c.artist||'Artiste inconnu')+'</p>'+gblock+'</div>';
  const html=resultPill(p,many)+bulbsPart+titlePart
    +'<div class="res-buttons"><button class="btn main" type="button" data-ytdraw>'+IC.play+'Lancer la vidéo</button>'+actions
    +(mine||hide?'':'<button class="addcat" type="button" data-padd>'+IC.plus+'Ajouter à mes chansons</button>')+'</div>';
  const changed=setScreen(sc,'screen result'+(justDrawn?' win':''),html);
  if(changed)placeBulbs(sc);
  justDrawn=false;
}
/* accueil : résumé des réglages + (si moteur) classement ; déclenche aussi le chargement des playlists et l'analyse des ambiances */
function renderParty(){
  partyEnsure();
  const pl=plSource(),ids=plIds(),busy=ids.some(id=>dzBusy[id]);
  if(ids.some(id=>!dzBusy[id]&&!dzErr[id]&&!(dzCache[id]&&Date.now()-dzCache[id].at<7*864e5)))setTimeout(loadDzAll,0);
  else if(pl&&!busy&&!partyMoodBusy)setTimeout(partyMoodScan,0);
  renderSetSummary();renderRank();
  if(typeof tvPl!=='undefined'&&tvPl.open)renderTvPl();
}
function fTCount(){return ['style','diff','era','lang'].filter(x=>fT[x]).length+(fT.fav?1:0)}
function fTValue(){const n=fTCount();return n?n+' actif'+(n>1?'s':''):'Aucun'}
function kindLabel(p){return p.kind==='me'?'Toi':p.kind==='friend'?'Ami':'Invité'}
function playlistCover(id,name){
  const m=dzMeta[id]||{},nm=String(name||'').replace(/^\S+\s/,'');
  return '<span class="plcover">'+(m.pic?pic({title:nm,art:m.pic}):ic('playlist'))+'</span>';
}
function renderPartySheet(which){
  const box=$('#sheet-box'),same=box.dataset.kind==='party-'+(which==='people'?'people':which),keep={};
  if(same)for(const id of ['p-guest','dz-q']){const i=$('#'+id);if(i)keep[id]={v:i.value,f:document.activeElement===i}}
  const top=same?box.scrollTop:0;
  partyEnsure();
  let h='';
  if(which==='settings'){
    box.dataset.kind='party-settings';
    const isPl=party.source==='pl',game=gameOn();
    const ppl=party.people.map(p=>'<span class="who">'+avatarHTML(personOf(p),'av56')+'<span>'+esc(whoName(p))+'</span></span>').join('');
    const moods=[['roue','Au hasard'],['festif','Ça danse'],['energie','Ça envoie'],['doux','Émotion']];
    const modeCards=game?'<div class="sec sec-wide"><div class="sec-label">Mode de soirée</div><div class="tiles3 modes" role="group" aria-label="Mode de soirée">'+['tranquille','show','delire'].map(m=>'<button class="tile mode-card" type="button" data-pmode="'+m+'" aria-pressed="'+((party.game.mode||'show')===m)+'"><span class="mode-badge" aria-hidden="true"><svg class="mode-ic" aria-hidden="true"><use href="#mode-'+m+'"></use></svg></span><b class="mode-name">'+modeLabel(m)+'</b><small class="mode-desc">'+esc(MODE_DESC[m])+'</small></button>').join('')+'</div></div>':'';
    const toursVal=party.game&&party.game.tours===5?5:3;
    const toursSec=toursOn()?'<div class="sec sec-tours"><div class="sec-label">Durée de la soirée</div><div class="seg2" role="group" aria-label="Durée de la soirée"><button class="seg'+(toursVal===3?' on':'')+'" type="button" data-ptours="3" aria-pressed="'+(toursVal===3)+'">3 tours</button><button class="seg'+(toursVal===5?' on':'')+'" type="button" data-ptours="5" aria-pressed="'+(toursVal===5)+'">5 tours</button></div><p class="help">Après le dernier tour, place au podium.</p></div>':'';
    h='<div class="grab" aria-hidden="true"></div><h2 class="sheet-title" id="s-title">Réglages du tirage</h2>'
      +'<div class="sbody tight">'
      +'<div class="sec sec-wide"><div class="sec-label">Qui chante&#8239;?</div><div class="who-row">'+ppl+'<button class="who addbtn" type="button" data-psheet="people"><span class="add-circle">'+IC.plus+'</span><span>Ajouter</span></button></div></div>'
      +modeCards
      +toursSec
      +'<div class="sec"><div class="sec-label">Chansons</div><div class="seg2" role="group" aria-label="Chansons"><button class="seg'+(isPl?'':' on')+'" type="button" data-pcat aria-pressed="'+(!isPl)+'">Mes chansons</button><button class="seg'+(isPl?' on':'')+'" type="button" data-pplay aria-pressed="'+isPl+'">Playlists</button></div></div>'
      +'<div class="sec sec-wide"><div class="sec-label">Ambiance</div><div class="tiles4" role="group" aria-label="Ambiance">'+moods.map(([k,lab])=>'<button class="tile" type="button" data-fmood="'+k+'" aria-pressed="'+(fT.mood===k)+'">'+ficheMoodIco(k)+'<span>'+lab+'</span></button>').join('')+'</div></div>'
      +'<button class="filtres-btn" type="button" data-pfilters><span>Filtres avancés</span><span class="fv">'+esc(fTValue())+'</span><svg class="caret" aria-hidden="true"><use href="#i-caret-right"></use></svg></button>'
      +'<button class="btn btn-quiet-danger quiet-end" type="button" data-pend>Terminer la soirée</button>'
      +'</div>'
      +'<div class="sheet-foot"><button class="btn main" type="button" data-close>C\'est réglé</button></div>';
  }else if(which==='songs'){
    box.dataset.kind='party-songs';
    const ids=plIds();loadDzMeta();
    const rows=ids.filter(id=>!DZ_PLAYLISTS.some(p=>p[0]===id)).map(id=>[id,dzName(id)]).concat(DZ_PLAYLISTS);
    const listRows=rows.map(([id,name])=>{const m=dzMeta[id]||{},on=ids.includes(id),k=dzCache[id]?dzCache[id].items.length:m.n;
      return '<button class="plrow" type="button" data-pdz="'+esc(id)+'" aria-pressed="'+on+'">'+playlistCover(id,name)+'<span class="pinfo"><span class="pname">'+esc(name)+'</span><span class="pkind">'+(dzBusy[id]?'chargement…':k?plural(k):'Playlist Deezer')+'</span></span><svg class="ic plstate '+(on?'on':'off')+'" aria-hidden="true"><use href="#i-'+(on?'check-circle':'plus-circle')+'"></use></svg></button>';
    }).join('');
    const found=dzSearching?'<p class="help">Recherche sur Deezer…</p>':dzSearchErr?'<p class="help">Deezer ne répond pas pour l\'instant (connexion ?). Réessaie dans un moment.</p>':dzFound?(dzFound.length?'<div class="sec"><div class="sec-label">Playlists trouvées</div>'+dzFound.map((x,i)=>{const on=ids.includes(x.id);return '<button class="plrow" type="button" data-pdzf="'+i+'">'+(x.pic?'<span class="plcover">'+pic({title:x.name,art:x.pic})+'</span>':ic('playlist').replace('class="ic"','class="ic plcover"'))+'<span class="pinfo"><span class="pname">'+esc(x.name)+'</span><span class="pkind">'+x.n+' titres · '+esc(x.by)+'</span></span><svg class="ic plstate '+(on?'on':'off')+'" aria-hidden="true"><use href="#i-'+(on?'check-circle':'plus-circle')+'"></use></svg></button>'}).join('')+'</div>':'<p class="help">Aucune playlist trouvée.</p>'):'';
    h='<div class="grab" aria-hidden="true"></div><h2 class="sheet-title" id="s-title">Playlists</h2>'
      +'<div class="sbody tight">'
      +'<label class="plsearch">'+SEARCH_IC+'<span class="sr">Chercher une playlist Deezer</span><input type="search" id="dz-q" placeholder="Chercher une playlist Deezer" autocomplete="off" enterkeyhint="search"></label>'
      +'<div class="sec">'+listRows+'</div>'
      +found
      +'<p class="credit">Playlists et pochettes fournies par <a href="https://www.deezer.com/" target="_blank" rel="noopener">Deezer</a></p>'
      +'</div>'
      +'<div class="sheet-foot"><button class="btn main" type="button" data-close'+(ids.length?'':' disabled')+'>'+(ids.length?'Choisir '+ids.length+' playlist'+(ids.length>1?'s':''):'Choisis une playlist')+'</button></div>';
  }else{
    box.dataset.kind='party-people';
    const fr=fbUser?friendIds.filter(u=>!party.people.some(p=>p.uid===u)):[];
    h='<div class="grab" aria-hidden="true"></div><h2 class="sheet-title" id="s-title">Participants</h2>'
      +'<div class="sbody">'
      +'<div class="sec">'+party.people.map(p=>'<div class="person">'+avatarHTML(personOf(p),'av40')+'<div class="pinfo"><div class="pname">'+esc(whoName(p))+'</div><div class="pkind">'+kindLabel(p)+'</div></div>'+(p.kind==='me'?'':'<button class="iconbtn plain" type="button" data-prm="'+esc(p.id)+'" aria-label="Retirer '+esc(whoName(p))+'"><svg class="ic" aria-hidden="true"><use href="#i-x-circle"></use></svg></button>')+'</div>').join('')+'</div>'
      +'<div class="sec"><div class="sec-label">Ajouter un invité</div><div class="addrow"><input type="text" id="p-guest" maxlength="20" placeholder="Prénom" autocomplete="off" enterkeyhint="done" aria-label="Prénom de l\'invité"><button class="btn" type="button" data-pguest>Ajouter</button></div></div>'
      +(fr.length?'<div class="sec"><div class="sec-label">Tes amis</div><div class="fchips">'+fr.map(u=>'<button class="fchip" type="button" data-pfriend="'+esc(u)+'">'+avatarHTML(people[u]||{},'av24')+esc(people[u]?.pseudo||'Ami')+'<svg class="ic" aria-hidden="true"><use href="#i-plus-circle"></use></svg></button>').join('')+'</div></div>':'')
      +'</div>'
      +'<div class="sheet-foot"><button class="btn main" type="button" data-close>Retour aux réglages</button></div>';
  }
  box.innerHTML=h;box.scrollTop=top;showSheet();
  if(document.documentElement.classList.contains('tv')&&!same){const f=box.querySelector('input:not([type=hidden]),button:not([disabled])');if(f)try{f.focus({preventScroll:true})}catch(e){}}
  for(const [id,k] of Object.entries(keep)){const i=$('#'+id);if(i){i.value=k.v;if(k.f)i.focus()}}
}
function addGuestNamed(raw){
  const name=String(raw||'').trim().replace(/\s+/g,' ').slice(0,20);if(!name)return false;
  partyEnsure();const ids=Object.keys(AV),cols=Object.keys(AVS.colors);
  party.people.push({id:'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),kind:'guest',name,avatar:ids[Math.floor(Math.random()*ids.length)],fond:cols[Math.floor(Math.random()*cols.length)]});
  partySave();renderParty();showScreen();return true;
}
function removePerson(id){
  if(party.cur&&party.cur.p===id)stopAudio();
  party.people=party.people.filter(p=>p.id!==id);party.round=party.round.filter(x=>x!==id);
  if(party.cur&&party.cur.p===id)party.cur=null;
  partySave();renderParty();showScreen();
}
function addFriendToParty(u){
  partyEnsure();const nm=(people[u]&&people[u].pseudo)||'Ami';
  if(!party.people.some(p=>p.uid===u))party.people.push({id:'f:'+u,kind:'friend',uid:u,name:nm});
  partySave();renderParty();partyFetch();
}
function addGuest(){
  const inp=$('#p-guest'),name=(inp.value||'').trim().replace(/\s+/g,' ').slice(0,20);if(!name){inp.focus();return}
  addGuestNamed(name);inp.value='';
  if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='party-people'){renderPartySheet('people');const n=$('#p-guest');if(n)n.focus()}
}
/* --- écrans du jeu de soirée (#32) : jokers, choix de chanson, appel à un ami, rebondissements, podium --- */
const ROUE_SECTORS=[{label:'+5',pts:5,w:30},{label:'+10',pts:10,w:25},{label:'+20',pts:20,w:5},{label:'Joker',w:10},{label:'Perdu',w:30}];
// tirage pondéré de la roue de la fortune (#59) : r entre 0 et 1 → index de la part, les parts restent de taille égale à l'écran
function roueIndex(r){
  const total=ROUE_SECTORS.reduce((a,s)=>a+s.w,0);
  let x=Math.max(0,Math.min(1,r))*total;
  for(let i=0;i<ROUE_SECTORS.length;i++){x-=ROUE_SECTORS[i].w;if(x<0)return i}
  return ROUE_SECTORS.length-1;
}
function partyPerson(id){return party&&party.people?party.people.find(x=>x.id===id)||null:null}
function wheelRoue(){
  const art=['five','ten','twenty','joker','perdu'],colors=['#9c2a6b','#1f6f78','#b5542a','#4c3a99','#8a4a2a'];
  return ROUE_SECTORS.map((s,i)=>({fortune:true,label:s.label,fill:colors[i],
    icon:disco.use(art[i],'x="-35" y="-47" width="70" height="70"'),
    win:'<b>'+(s.pts?s.label+' points':s.label==='Joker'?'Un joker !':'Perdu…')+'</b>'}));
}
function makePick(p,s){
  const mine=all().find(x=>songKey(x)===songKey(s)),pl=plSource();
  return {p:p.id,key:songKey(s),id:p.kind==='me'&&mine?mine.id:null,pl:pl?'Deezer · '+dzName(s.plId):'',wheel:'',title:s.title,artist:s.artist||'',year:s.year||null,style:s.style||'',mood:s.mood||'',diff:s.diff,lang:s.lang||'',art:safeImg(s.art),link:/^https:\/\//.test(s.link||'')?s.link:'',from:p.kind==='guest'?'':p.name};
}
async function openJokers(){
  if(!gameOn()||!party.cur)return;
  const p=partyPerson(party.cur.p);if(!p)return;
  const list=gameListJokers(p);
  if(!list.length){showToast('Plus de joker pour cette chanson.');return}
  const tv=tvUi(),title='Tes jokers · '+esc(whoName(p));
  let html;
  if(tv){
    // télé : écran plein, une grande carte par joker, halo sur la sélectionnée
    html='<div class="jokertv"><h2 class="jv-title">'+title+'</h2><div class="jv-cards">'
      +list.map((t,i)=>'<button class="jokcard" type="button" data-gv="'+i+'">'+ic(JOKER_ICON[t]||'cards')+'<span class="jv-name">'+esc(JOKER_LABEL[t])+'</span><span class="jv-help">'+esc(JOKER_HELP[t])+'</span></button>').join('')
      +'</div><div class="jv-hint">OK pour utiliser · Retour pour fermer</div></div>';
  }else{
    // téléphone et PC : feuille du bas (centrée sur PC)
    html='<section class="jsheet" role="dialog" aria-modal="true" aria-label="Tes jokers"><div class="handle" aria-hidden="true"></div><h2 class="jtitle">'+title+'</h2><div class="jbody">'
      +list.map((t,i)=>'<div class="jc"><span class="jc-ico">'+ic(JOKER_ICON[t]||'cards')+'</span><div class="jc-txt"><div class="jname">'+esc(JOKER_LABEL[t])+'</div><div class="jhelp">'+esc(JOKER_HELP[t])+'</div></div><button class="btn" type="button" data-gv="'+i+'">Utiliser</button></div>').join('')
      +'<div class="credit">3 jokers au maximum</div></div><div class="jfoot"><button class="btn" type="button" data-gv="close">Fermer</button></div></section>';
  }
  const v=await gameOverlay({cls:tv?'jokertv-wrap':'gjokers',html,esc:'close',scrimClose:!tv,focusSel:tv?'.jokcard':'[data-gv]'});
  if(v===null||v===undefined||v==='close')return;
  const type=list[+v];if(type)useJokerForCurrent(p,type);
}
async function useJokerForCurrent(p,type){
  const cur=party&&party.cur;if(!cur||cur.p!==p.id)return;
  if(type==='autre'){
    if(!gameUseJoker(p.id,'autre'))return;
    if(window.KARA_SON)KARA_SON.play('joker');
    partySave();skipAnim=false;await partyDraw(p.id,true);return;
  }
  if(type==='choix'){openChoix(p);return}
  if(type==='ami'){
    const others=party.people.filter(x=>x.id!==p.id);
    if(!others.length){showToast('Personne pour le duo.');return}
    const tv=tvUi();
    let html;
    if(tv){
      html='<div class="annop"><span class="g-pill">Joker</span><span class="g-ico" aria-hidden="true">'+ic('hand-grabbing')+'</span><div class="g-ann-title">APPEL À UN AMI</div><p class="g-ann-text">Chante en duo avec un ami : tous les deux, vous gagnez les points.</p><div class="g-ask">Avec qui ?</div><div class="tgts">'
        +others.map(o=>'<button class="tgt" type="button" data-gv="'+esc(o.id)+'">'+avatarHTML(personOf(o),'av32')+'<span>'+esc(whoName(o))+'</span></button>').join('')+'</div></div>';
    }else{
      html='<div class="gbox"><h2 class="g-h">Appel à un ami</h2><p class="g-sub">Chante en duo avec qui ?</p><div class="grows">'
        +others.map(o=>'<button class="grow" type="button" data-gv="'+esc(o.id)+'">'+avatarHTML(personOf(o),'av40')+'<span class="grow-t"><span class="g-name">'+esc(whoName(o))+'</span></span></button>').join('')
        +'</div><button class="btn g-cancel" type="button" data-gv="cancel">Annuler</button></div>';
    }
    const j=await gameOverlay({cls:tv?'gappel':'glist',html,esc:null});
    if(j===null||j===undefined||j==='cancel')return;
    if(!party.cur||party.cur!==cur||!party.people.some(x=>x.id===j))return;
    if(!gameUseJoker(p.id,'ami'))return;
    if(window.KARA_SON)KARA_SON.play('joker');
    cur.duo=j;partySave();showScreen();renderParty();return;
  }
  if(type==='bouclier'){
    if(!cur.defi){showToast('Le bouclier sert quand un défi tombe.');return}
    if(!gameUseJoker(p.id,'bouclier'))return;
    if(window.KARA_SON)KARA_SON.play('joker');
    delete cur.defi;partySave();showScreen();renderParty();
  }
}
async function openChoix(p){
  const cur=party&&party.cur;if(!cur||cur.p!==p.id)return;
  cancelAutoExtract();
  stopAudio();
  const arr=poolFor(p).filter(s=>songKey(s)!==cur.key),out=[];
  while(out.length<3&&arr.length){const i=Math.floor(rnd()*arr.length);out.push(arr.splice(i,1)[0])}
  if(!out.length){showToast('Plus rien d\'autre à proposer.');return}
  const tv=tvUi();
  let html;
  if(tv){
    // télé : 3 tuiles (pochette, titre, artiste)
    html='<div class="choix"><h2 class="ch-title">Au choix : prends ta chanson</h2><div class="ch-row">'
      +out.map((s,i)=>'<button class="chtile" type="button" data-gv="'+i+'"><span class="cover">'+pic(s)+'</span><span class="ch-name">'+esc(s.title)+'</span><span class="ch-art">'+esc(s.artist||'')+'</span></button>').join('')
      +'</div></div>';
  }else{
    // téléphone et PC : 3 lignes avec pochette
    html='<div class="gbox"><h2 class="g-h">Au choix</h2><p class="g-sub">Prends ta chanson</p><div class="grows">'
      +out.map((s,i)=>'<button class="grow" type="button" data-gv="'+i+'">'+pic(s)+'<span class="grow-t"><span class="g-name">'+esc(s.title)+'</span><span class="grow-a">'+esc(s.artist||'')+'</span></span></button>').join('')
      +'</div><button class="btn g-cancel" type="button" data-gv="cancel">Annuler</button></div>';
  }
  const v=await gameOverlay({cls:tv?'gchoix':'glist',html,esc:null});
  if(v===null||v===undefined||v==='cancel')return;
  const k=+v;if(!out[k])return;
  if(!party.cur||party.cur!==cur)return;
  if(!gameUseJoker(p.id,'choix'))return;
  if(window.KARA_SON)KARA_SON.play('joker');
  const s=out[k],pick=makePick(p,s);
  // la nouvelle chanson garde le défi et le rebondissement de la chanson remplacée (pas de bouclier gratuit)
  if(cur.special)pick.special=cur.special;
  if(cur.defi){pick.defi=cur.defi;pick.defiList=cur.defiList;pick.defiIdx=cur.defiIdx}
  if(cur.rebond)pick.rebond=JSON.parse(JSON.stringify(cur.rebond));
  if(cur.rebondSnd)pick.rebondSnd=true;
  if(cur.duo)pick.duo=cur.duo;
  if(cur.committed)pick.committed=true;
  stopAudio();party.seen=[...(party.seen||[]),pick.key].slice(-3000);
  if(!party.round.includes(p.id))party.round.push(p.id);
  party.cur=pick;partySave();showScreen();renderParty();
  queueAutoExtract(pick,0);
}
function gameAckRebond(){const c=party&&party.cur;if(!c||!c.rebond||c.rebond.ack)return;if(c.rebond.type==='vol'&&window.KARA_SON)KARA_SON.play('choix');c.rebond.ack=true;partySave();showScreen();renderParty();queueResultAutoExtract()}
function gameCadeau(to){
  const c=party&&party.cur;if(!c||!c.rebond||c.rebond.type!=='cadeau'||c.rebond.to)return;
  const q=partyPerson(to);if(!q||to===c.p)return;
  if(window.KARA_SON)KARA_SON.play('choix');
  c.rebond.to=to;c.rebond.ack=true;c.p=to;if(!party.round.includes(to))party.round.push(to);
  if(q.kind==='me'&&!c.id){const m=all().find(x=>songKey(x)===c.key);if(m)c.id=m.id}
  partySave();showScreen();renderParty();queueResultAutoExtract();
}
async function gameBlindListen(){
  const c=party&&party.cur;if(!c||!c.rebond||c.rebond.type!=='blindtest'||c.rebond.winner!==null)return;
  stopAudio();
  const g=pvGen;
  try{
    const url=await previewFor(c.title,c.artist||'');
    if(g!==pvGen)return;
    if(!party.cur||party.cur!==c)return;
    if(document.visibilityState!=='visible'||!$('#player').hidden)return;
    if(!c.rebond||c.rebond.type!=='blindtest'||c.rebond.winner!==null)return;
    if(!url){blindPill('idle');showToast('Pas d\'extrait trouvé pour cette chanson.');return}
    const t=document.createElement('button');
    playPreview(t,url);
    clearTimeout(gBtTimer);gBtTimer=setTimeout(()=>{stopAudio();blindPill('done');showToast('Extrait terminé : qui a le titre ?')},10000);
  }catch(e){showToast('Extrait indisponible pour l\'instant.');blindPill('idle')}
}
// état de la pastille d'extrait du blind test : neutre, en cours (ondes animées) ou terminé
function blindPill(state){
  const pl=document.querySelector('#screen .g-play');if(!pl)return;
  const sp=pl.querySelector('.g-play-t');
  pl.classList.toggle('wave',state==='playing');
  if(sp)sp.textContent=state==='playing'?'Extrait de 10 s en cours':state==='done'?'Extrait terminé':'Écouter l\'extrait (10 s)';
}
function gameBlindWinner(id){
  const c=party&&party.cur;if(!c||!c.rebond||c.rebond.type!=='blindtest'||c.rebond.winner!==null)return;
  if(window.KARA_SON)KARA_SON.play('choix');
  stopAudio();clearTimeout(gBtTimer);
  const w=id?partyPerson(id):null;
  c.rebond.winner=w?id:'';c.rebond.ack=true;
  if(w)gameAward(w.id,GAME_PTS.bonus);
  partySave();showScreen();renderParty();
  queueResultAutoExtract();
  showToast(w?whoName(w)+' +'+GAME_PTS.bonus+' (blind test)':'Personne n\'a trouvé le titre.');
}
function gameRoueSet(i){
  const c=party&&party.cur;if(!c||!c.rebond||c.rebond.type!=='roue'||c.rebond.result)return;
  const sec=ROUE_SECTORS[i]||ROUE_SECTORS[ROUE_SECTORS.length-1];
  c.rebond.ack=true;
  if(sec.pts){c.rebond.result={kind:'pts',pts:sec.pts};gameAward(c.p,sec.pts)}
  else if(sec.label==='Joker'){const t=gameGiveJoker(c.p);c.rebond.result=t?{kind:'joker',joker:t}:{kind:'none'}}
  else c.rebond.result={kind:'none'};
  partySave();
}
async function gameSpinRoue(){
  const c=party&&party.cur;if(!c||!c.rebond||c.rebond.type!=='roue'||c.rebond.result||partyBusy)return;
  const i=roueIndex(rnd()),sc=$('#screen');
  if(prefersReduced()){gameRoueSet(i);showScreen();renderParty();queueResultAutoExtract();return}
  partyBusy=true;skipAnim=false;sc.setAttribute('aria-busy','true');updateChrome();
  try{await spinOn(sc,wheelRoue(),i,'La roue de la fortune')}
  finally{
    partyBusy=false;sc.removeAttribute('aria-busy');
    if(resetPending){resetPending=false;return}
    gameRoueSet(i);showScreen();renderParty();queueResultAutoExtract();
  }
}
/* --- écrans des rebondissements (#33) : annonce plein écran, puis résultat --- */
// tant que l'annonce n'est pas réglée (OK, choix, roue tournée, gagnant du blind test), l'écran plein remplace le résultat
function rebondWaiting(c){
  const rb=c&&c.rebond;if(!rb||!REBONDS[rb.type])return false;
  if(!rb.ack)return true;
  if(rb.type==='cadeau'&&!rb.to)return true;
  if(rb.type==='blindtest'&&rb.winner===null)return true;
  if(rb.type==='roue'&&!rb.result)return true;
  return false;
}
function roueFortuneHTML(){
  return '<button class="fwbtn" type="button" data-groue aria-label="Lancer la roue">'+wheelSVG(wheelRoue())+'</button>';
}
function rebondAnnoHTML(c,p){
  const rb=c.rebond,type=rb.type,info=REBONDS[type];
  const pill='<span class="g-pill">Rebondissement</span>';
  let inner='';
  if(type==='mystere'){
    inner=pill+'<span class="g-ico" aria-hidden="true">'+ic('question')+'</span><div class="g-ann-title">CHANSON MYSTÈRE</div><p class="g-ann-text">'+esc(info.text)+'</p><div class="g-ann-ok"><button class="btn main" type="button" data-gack>OK</button></div>';
  }else if(type==='cadeau'){
    const others=party.people.filter(x=>x.id!==c.p);
    inner=pill+'<span class="g-ico" aria-hidden="true">'+ic('gift')+'</span><div class="g-ann-title">LE CADEAU</div><p class="g-ann-text">'+esc(whoName(p))+' offre sa chanson à quelqu\'un d\'autre : cette personne la chante et gagne +'+GAME_PTS.bonus+' points.</p><div class="g-ask">À qui ?</div><div class="pickrow">'+others.map(o=>'<button class="pick" type="button" data-gcadeau="'+esc(o.id)+'">'+avatarHTML(personOf(o),'av64')+esc(whoName(o))+'</button>').join('')+'</div>';
  }else if(type==='relais'){
    inner=pill+'<span class="g-ico" aria-hidden="true">'+ic('hand-pointing')+'</span><div class="g-ann-title">RELAIS</div><p class="g-ann-text">'+esc(info.text)+'</p><div class="g-ann-ok"><button class="btn main" type="button" data-gack>OK</button></div>';
  }else if(type==='choeur'){
    inner=pill+'<span class="g-ico" aria-hidden="true">'+ic('microphone-stage')+'</span><div class="g-ann-title">TOUS EN CHŒUR</div><p class="g-ann-text">'+esc(info.text)+'</p><div class="g-ann-ok"><button class="btn main" type="button" data-gack>OK</button></div>';
  }else if(type==='blindtest'){
    inner='<div class="g-ann-title">BLIND TEST</div><button class="g-pill g-play" type="button" data-gblisten>'+ic('waveform')+'<span class="g-play-t">Écouter l\'extrait (10 s)</span></button><div class="g-ask">Qui a trouvé le titre ?</div><div class="pickrow">'+party.people.map(o=>'<button class="pick" type="button" data-gbwinner="'+esc(o.id)+'">'+avatarHTML(personOf(o),'av64')+esc(whoName(o))+'</button>').join('')+'<button class="pick" type="button" data-gbwinner=""><span class="pico">'+ic('x-circle')+'</span>Personne</button></div>';
  }else if(type==='roue'){
    inner='<div class="g-ann-title">ROUE DE LA FORTUNE</div>'+roueFortuneHTML()+'<span class="g-pill avpill">'+avatarHTML(personOf(p),'av32')+esc(whoName(p))+' tente sa chance</span>';
  }else if(type==='vol'){
    const others=party.people.filter(x=>x.id!==c.p&&(x.id===rb.from||jokersOf(x)>0));
    inner=pill+'<span class="g-ico" aria-hidden="true">'+ic('hand-grabbing')+'</span><div class="g-ann-title">VOL DE JOKER</div><p class="g-ann-text">'+esc(whoName(p))+' prend un joker à quelqu\'un.</p><div class="g-ask">À qui ?</div><div class="tgts">'+others.map(o=>{const n=jokersOf(o),sel=o.id===rb.from;return '<'+(sel?'button':'div')+' class="tgt'+(sel?' sel':'')+'"'+(sel?' type="button" data-gack':'')+'>'+avatarHTML(personOf(o),'av32')+'<span>'+esc(whoName(o))+'</span><span class="tjk">'+ic('cards')+n+' joker'+(n>1?'s':'')+'</span></'+(sel?'button':'div')+'>'}).join('')+'</div>';
  }
  return '<div class="'+(tvUi()?'anno':'annop')+(type==='roue'?' fortune':'')+'">'+inner+'</div>';
}
function gameRebondHTML(c){
  const rb=c.rebond;if(!rb||!REBONDS[rb.type])return'';
  const info=REBONDS[rb.type],name=info.name;
  if(!rb.ack)return '';
  if(rb.type==='cadeau'){
    const to=partyPerson(rb.to);
    return '<div class="gcard-inline"><b>Le cadeau</b><p>'+esc(to?whoName(to):'')+' chante la chanson et gagne +'+GAME_PTS.bonus+' points.</p></div>';
  }
  if(rb.type==='relais')return '<div class="gcard-inline"><b>Relais</b><p>'+esc(info.text)+'</p></div>';
  if(rb.type==='choeur')return '<div class="gcard-inline"><b>Tous en chœur</b><p>'+esc(info.text)+'</p></div>';
  if(rb.type==='blindtest'){
    if(rb.winner===null){
      return '<div class="gcard-inline"><b>Blind test</b><p>'+esc(info.text)+'</p><div class="gchoices"><button class="btn" type="button" data-gblisten>'+IC.play+'Écouter l\'extrait (10 s)</button></div><p class="gq">Qui a le titre ?</p><div class="gchoices">'+party.people.map(o=>'<button class="btn" type="button" data-gbwinner="'+esc(o.id)+'">'+esc(whoName(o))+'</button>').join('')+'<button class="btn" type="button" data-gbwinner="">Personne</button></div></div>';
    }
    const w=rb.winner?partyPerson(rb.winner):null;
    return '<div class="gcard-inline"><b>Blind test</b><p>'+esc(w?whoName(w)+' a trouvé le titre : +'+GAME_PTS.bonus:'Personne n\'a trouvé le titre.')+'</p></div>';
  }
  if(rb.type==='roue'){
    if(!rb.result)return '<div class="gcard-inline"><b>Roue de la fortune</b><p>'+esc(info.text)+'</p><button class="btn main" type="button" data-groue>Lancer la roue</button></div>';
    const r=rb.result,txt=r.kind==='pts'?'+'+r.pts+' points':r.kind==='joker'?'Un joker gagné : '+esc(JOKER_LABEL[r.joker]||''):'Perdu… rien cette fois.';
    return '<div class="gcard-inline"><b>Roue de la fortune</b><p>'+txt+'</p></div>';
  }
  if(rb.type==='vol'){
    const v=partyPerson(rb.from),pris=!!c.committed;
    return '<div class="gcard-inline"><b>Vol de joker</b><p>Joker « '+esc(JOKER_LABEL[rb.joker]||rb.joker)+' » '+(pris?'pris à ':'à prendre à ')+esc(v?whoName(v):'quelqu\'un')+'.</p></div>';
  }
  if(rb.type==='mystere')return '';
  return '';
}
async function startDrawVideo(){
  const c=party&&party.cur;if(!c||c.none||partyBusy)return;
  clearTimeout(gBtTimer);gBtTimer=null;
  if(!c.committed&&c.rebond){
    const rb=c.rebond;
    if(!rb.ack){showToast('Valide d\'abord le rebondissement.');return}
    if(rb.type==='cadeau'&&!rb.to){showToast('Choisis d\'abord à qui offrir la chanson.');return}
    if(rb.type==='roue'&&!rb.result){showToast('Lance d\'abord la roue.');return}
    if(rb.type==='blindtest'&&rb.winner===null){showToast('Désigne d\'abord qui a trouvé le titre.');return}
  }
  const p=partyPerson(c.p);if(!p)return;
  if(c.defi&&!c.committed){
    // carte défi (#33) : pastille du mode, texte en grand, points + joker, « C'est parti » et « Bouclier » (seulement s'il en a un)
    const del=c.defiList==='delire'||(!c.defiList&&party.game&&party.game.mode==='delire');
    const hasShield=gameHasJoker(p,'bouclier');
    stopAudio();
    cancelAutoExtract();
    if(window.KARA_SON)KARA_SON.play('defi-carte');
    const html='<div class="ask-box">'
      +'<span class="g-pill soft defi-kind">'+ic(del?'smiley-wink':'star')+(del?'Défi Délire':'Défi Scène')+'</span>'
      +'<div class="defi-text">'+esc(c.defi)+'</div>'
      +'<span class="g-pill soft defi-reward">'+ic('trophy')+'+'+GAME_PTS.defi+' points et un joker</span>'
      +'<div class="ask-row"><button class="btn main" type="button" data-gv="ok">'+ic('play')+'C\'est parti</button>'
      +(hasShield?'<button class="btn" type="button" data-gv="shield">'+ic('shield')+'Bouclier</button>':'')
      +'</div></div>';
    const r=await gameOverlay({cls:'gcard defi-win',html,focusSel:'[data-gv="ok"]'});
    if(r==='shield'){if(gameUseJoker(p.id,'bouclier')){if(window.KARA_SON)KARA_SON.play('joker');delete c.defi;partySave();showScreen();renderParty()}}
    else if(r!=='ok')return;
    if(!party||party.cur!==c)return;
  }
  if(!party||!party.cur||party.cur!==c)return;
  clearTimeout(gBtTimer);gBtTimer=null;
  openPlayer(c,true);
}
/* écran PODIUM (#33) : marches, couronne, confettis statiques ; « Nouvelle soirée » remet tout à zéro */
var podiumAsk=null,disposePodium=null;
function podRepeat(n,draw){return Array.from({length:n},(_,i)=>draw(i)).join('')}
function podiumColHTML(r,pos){
  if(!r)return '';
  const first=pos===1,n=first?48:pos===2?38:14;
  const rays=podRepeat(n,i=>`<i class="${!first&&(pos===3||i%4===0)?'pod-star':''}" style="--angle:${first?i*360/n:-112+i*224/(n-1)}deg;--length:${5+i*11%13}%"></i>`);
  const gold=first?`<div class="pod-lights">${podRepeat(28,i=>`<i class="bulb" style="--i:${i}"></i>`)}</div>
    <svg class="pod-crown" viewBox="0 0 100 68"><path fill="var(--podium-gold)" d="M5 13L30 28 50 4 70 28 95 13 83 63H17Z"/><path fill="currentColor" d="M5 13L30 28 50 4 70 28 95 13 80 50H20Z"/><path d="M20 59H80" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><g fill="var(--podium-light)"><circle cx="7" cy="13" r="6"/><circle cx="50" cy="7" r="6"/><circle cx="93" cy="13" r="6"/></g><path fill="var(--brand)" d="M50 23l8 10-8 10-8-10Z"/></svg>
    <svg class="pod-arm" viewBox="0 0 100 200"><circle cx="77" cy="25" r="21" fill="var(--bg)" stroke="currentColor" stroke-width="4"/><path stroke="var(--bg)" stroke-width="15" fill="none" d="M77 25V112L30 165"/><path stroke="var(--text)" stroke-width="8" fill="none" d="M77 25V112L30 165"/><circle cx="77" cy="25" r="10" fill="currentColor"/><path stroke="var(--bg)" stroke-width="28" d="M38 155L12 184"/><path stroke="var(--podium-pink)" stroke-width="19" d="M38 155L12 184"/></svg>`:'';
  return `<div class="pod-col p${pos}">
    <div class="pod-av${first?' bulbs':''}">
      <div class="pod-rays" aria-hidden="true">${rays}</div><div class="pod-record"></div>${avatarHTML(personOf(r.p))}${gold}
      <div class="step s${pos}"><span class="step-medal">${pos}</span></div>
    </div>
    <div class="step-name">${esc(whoName(r.p))}</div>
    <div class="pod-score"><span class="step-pts">${r.pts}</span> pts</div>
  </div>`;
}
function podiumHTML(rows){
  const order=[2,1,3].map(pos=>podiumColHTML(rows[pos-1],pos)).join(''),more=rows.slice(3);
  const moreHTML=more.length?'<ol class="pod-more">'+more.map((r,i)=>'<li><span class="pz-pos">'+(i+4)+'e</span>'+avatarHTML(personOf(r.p),'av32')+'<span class="pz-name">'+esc(whoName(r.p))+'</span><span class="pz-pts">'+r.pts+'</span></li>').join('')+'</ol>':'';
  const tv=isTvUi();
  return `<div class="podium${rows.length===2?' pod-duo':''}${more.length?' pod-long':''}">
    <div class="pod-decor" aria-hidden="true">
      <div class="pod-shade"></div><div class="pod-beam"></div><div class="pod-beam right"></div>
      <div class="pod-eq">${podRepeat(tv?24:90,i=>`<i style="height:${12+Math.sin(i*.35)**2*44+(i*23%37)}%"></i>`)}</div>
      <div class="pod-notes">${podRepeat(2,j=>podRepeat(9,i=>`<i data-note="${i%5===0?'♫':i%4===0?'♪':'✦'}" style="${j?'right':'left'}:${3+i*11%25}%;top:${14+(i*37+j*11)%24}%;rotate:${i*41%54-27}deg"></i>`))}</div>
      <div class="pod-flash"></div>${podRepeat(tv?36:125,()=>'<i class="confetti"></i>')}
    </div>
    <h2 class="pod-title" id="pod-title">PODIUM</h2>
    <div class="pod-question" aria-hidden="true"></div>
    <div class="pod-row">${order}</div>${moreHTML}
    <button class="btn main" type="button" data-gpnew>Nouvelle soirée</button>
    <button class="pod-sound" type="button"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9H7L12 5V19L7 15H3Z"/><path class="waves" d="M16 8Q20 12 16 16M19 5Q26 12 19 19"/><path class="mute" d="M16 9L22 15M16 15L22 9"/></svg></button>
  </div>`;
}
// Les cadres de départ sont calculés depuis les places finales, sans déplacer la grille.
function animatePodium(d,tracks,finish,etatPodium){
  const find=s=>d.querySelector(s),third=find('.p3'),drum=third?12000:6500,reveal=drum+5000;
  const animations=[],scores=[],entrances=[],start=performance.now();
  function animate(el,frames,duration,delay,fill='backwards',easing='ease-in-out'){
    animations.push(el.animate(frames,{duration,delay,fill,easing}));
  }
  function count(col,delay){
    const el=col.querySelector('.step-pts');
    scores.push({el,value:Number(el.textContent),delay});
  }
  function present(col,delay,length){
    entrances.push({el:col.querySelector('.av'),delay,kind:'sing'});
    // pixels de mise en page : getBoundingClientRect() est agrandi par le zoom télé (#111 lot 2)
    const z=tvScale(),rb=col.getBoundingClientRect(),r={left:rb.left/z,top:rb.top/z,width:rb.width/z,height:rb.height/z};
    const cw=d.clientWidth,ch=d.clientHeight,portrait=cw<ch;
    const scale=Math.min(cw*.93/r.width,ch*(portrait ? .395 : .59)/r.height);
    const x=cw/2-r.left-r.width/2,y=d.offsetTop+ch*(portrait ? .437 : .54)-r.top-r.height/2;
    const pos=s=>`translate(${x}px,${y}px) scale(${scale*s})`;
    animate(col,[{opacity:0,transform:pos(.52)},{opacity:1,transform:pos(1.05),offset:.19},
      {transform:pos(1),offset:.27},{transform:pos(1),offset:1-1450/length},{transform:'translate(0,0) scale(1)'}],length,delay);
    animate(col.querySelector('.pod-av'),[{rotate:'-55deg'},{rotate:'0deg'}],1320,delay);
    animate(col.querySelector('.pod-rays'),[{opacity:0,scale:.4},{opacity:1,scale:1,offset:.21},
      {opacity:.88,scale:1.04,offset:.84},{opacity:0,scale:1.15}],length-1450,delay+150,'none');
    count(col,delay+(col===third?680:800));
  }
  if(third){
    present(third,0,5500);
    animate(third,[{opacity:1},{opacity:.26,offset:.1},{opacity:.26,offset:.84},{opacity:1}],6500,5500,'none');
  }
  present(find('.p2'),drum-6500,6500);
  entrances.push({el:find('.p1 .av'),delay:reveal,kind:'party'});
  const suspense=(el,frames)=>animate(el,frames,5000,drum,'none','linear');
  suspense(find('.pod-shade'),[{opacity:0},{opacity:.82,offset:.18},{opacity:.94,offset:.99},{opacity:0}]);
  d.querySelectorAll('.pod-beam').forEach((el,i)=>suspense(el,[20,47,-6,39,7,50,5,42,22].map(deg=>({rotate:`${(i?1:-1)*deg}deg` }))));
  const beats=Array.from({length:31},(_,i)=>({offset:1-(1-i/30)**1.65,scale:i%2?1.13:.8,opacity:i===0?0:i%2?1:.66}));
  suspense(find('.pod-question'),beats);
  suspense(find('.pod-eq'),[{opacity:.25},{opacity:.85},{opacity:1}]);
  d.querySelectorAll('.pod-eq i').forEach((el,i)=>suspense(el,beats.map(({offset},k)=>({offset,scale:`1 ${.25+((i*37+k*17)%23)/12}`}))));
  animate(find('.p1'),[{opacity:0,transform:'scale(.25)'},{opacity:1,transform:'scale(1.1)',offset:.7},{transform:'scale(1)'}],1350,reveal);
  animate(find('.pod-flash'),[{opacity:0},{opacity:.75,offset:.14},{opacity:0}],860,reveal-120,'none','ease-out');
  animate(find('.pod-crown'),[{opacity:0,translate:'0 -55vh',rotate:'-35deg'},{opacity:1,translate:'0 0',offset:.72},
    {translate:'0 -22%',offset:.88},{translate:'0 0'}],1400,reveal+520);
  animate(find('.p1 .step-name'),[{clipPath:'inset(0 50%)'},{clipPath:'inset(0 0%)'}],1420,reveal+1030);
  animate(find('.p1 .pod-score'),[{opacity:0},{opacity:1}],590,reveal+1670);
  count(find('.p1'),reveal+1820);
  d.querySelectorAll('.confetti').forEach((el,i)=>{
    const x=(i%2?1:-1)*(20+i*19%45),y=18+i*13%36;
    animate(el,[{opacity:0,transform:'none'},{opacity:1,transform:`translate(${x*.65}vw,-${y}vh) rotate(195deg)`,offset:.3},
      {opacity:1,transform:`translate(${x*.92}vw,5vh) rotateX(370deg) rotate(405deg)`,offset:.66},
      {opacity:0,transform:`translate(${x}vw,63vh) rotateX(720deg) rotate(665deg)`}],3300+i*19%980,reveal+360+i%9*32,'none','linear');
  });
  const arrivees=third?[{t:0,nom:'podium-3e'},{t:300,nom:'applaudissements-1'},{t:drum-6500,nom:'podium-2e'},{t:drum-6500+300,nom:'applaudissements-2'}]
    :[{t:drum-6500,nom:'podium-2e'},{t:drum-6500+300,nom:'applaudissements-2'}];
  let frame,next=0,idxArrivee=0,feteFaite=false;
  function tick(now){
    const t=now-start;
    if(t>=reveal+5000){finish();return}
    while(entrances.length&&t>=entrances[0].delay){
      const {el,delay,kind}=entrances.shift();
      if(kind==='party'||t-delay<3000)avAnimate(el,kind);
    }
    // La cymbale est à 5 s du début du roulement. Ne pas rejouer une étape manquée en arrière-plan :
    // si le premier passage arrive après le roulement, passer directement au feutre puis à la fanfare.
    if(next===0&&t>=reveal){if(window.KARA_SON)KARA_SON.podium('feutre');next=1}
    if(next<2&&t>=(next?reveal:drum)){
      if(next===0&&window.KARA_SON)KARA_SON.podium('feutre');
      if(next===1&&window.KARA_SON){
        if(!etatPodium.ovation){etatPodium.ovation=true;KARA_SON.play('ovation')}
      }
      tracks[next++].play().catch(()=>{});
    }
    if(!feteFaite&&t>=reveal+2800){
      feteFaite=true;
      if(window.KARA_SON)KARA_SON.podium('fete');
    }
    if(idxArrivee<arrivees.length){
      while(idxArrivee<arrivees.length){
        const entree=arrivees[idxArrivee];
        // les applaudissements font partie de l'étape d'arrivée : ils ne la dépassent pas
        let limite=reveal;
        for(let j=idxArrivee+1;j<arrivees.length;j++){if(!/^applaudissements-/.test(arrivees[j].nom)){limite=arrivees[j].t;break}}
        if(t>=limite){idxArrivee++;continue}
        if(t>=entree.t){if(window.KARA_SON)KARA_SON.play(entree.nom);idxArrivee++}
        break;
      }
    }
    for(const {el,value,delay} of scores){
      const progress=Math.min(1,Math.max(0,(t-delay)/2480));
      const text=String(Math.floor(value*(1-(1-progress)**2)));
      if(el.textContent!==text)el.textContent=text;
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>{
    cancelAnimationFrame(frame);
    animations.forEach(a=>a.cancel());
    scores.forEach(({el,value})=>el.textContent=value);
  };
}
function closePodium(){
  if(disposePodium){disposePodium();disposePodium=null}
  if(askNo===podiumAsk)askNo=null;
  podiumAsk=null;
  if(window.KARA_SON)KARA_SON.stopFoule();
  if(window.KARA_SON)KARA_SON.podium(null);
  if(window.KARA_SON)KARA_SON.update();
}
function showPodium(rows,{instant=false}={}){
  staleFull();
  closePodium();
  if(party&&party.game){party.game.podiumShown=true;partySave()}
  const d=document.createElement('div');d.id='gpodium';d.className='ask gpodium';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.tabIndex=-1;d.setAttribute('aria-labelledby','pod-title');d.innerHTML=podiumHTML(rows);
  document.body.appendChild(d);
  if(window.KARA_SON)KARA_SON.update();
  podiumAsk=()=>{};askNo=podiumAsk; // Retour ne ferme pas le podium : seul « Nouvelle soirée » remet la soirée à zéro
  const sound=d.querySelector('.pod-sound'),button=d.querySelector('[data-gpnew]'),more=d.querySelector('.pod-more');
  const playing=!instant&&!prefersReduced()&&rows.length>=2;
  const tracks=playing?['tambour','victoire'].map(name=>new Audio('sons/'+name+'.mp3')):[];
  let muted=false,stop=null;
  const etatPodium={ovation:false};
  try{muted=window.KARA_SON?!KARA_SON.sonsOn():localStorage.getItem('karaoke-son')==='0'}catch(e){}
  function volume(){
    sound.setAttribute('aria-label',muted?'Remettre le son':'Couper le son');
    sound.classList.toggle('muted',muted);
    tracks.forEach(a=>{a.volume=.8;a.muted=muted});
  }
  function halt(){
    if(stop){stop();stop=null}
    d.querySelectorAll('.pod-av .av').forEach(avStop);
    tracks.forEach(a=>a.pause());
  }
  function finish(saute){
    if(window.KARA_SON){
      KARA_SON.podium('fete');
      if(saute&&!etatPodium.ovation){etatPodium.ovation=true;KARA_SON.play('ovation')}
    }
    halt();d.classList.remove('pod-playing');
    avAnimate(d.querySelector('.p1 .av'),'party',true);
    button.focus({preventScroll:true});
  }
  d.addEventListener('click',e=>{
    if(e.target.closest('.pod-sound')){
      muted=!muted;volume();
      if(window.KARA_SON)KARA_SON.setSons(!muted);else try{localStorage.setItem('karaoke-son',muted?'0':'1')}catch(err){}
      if(stop)d.focus({preventScroll:true});
    }else if(stop)finish(true);
    else if(e.target.closest('[data-gpnew]'))partyReset();
  });
  // Le focus passe au bouton dès l'appui : son relâchement ne doit pas l'activer.
  const remoteOK=e=>e.keyCode===23||e.key==='OK'||e.key==='Select';
  let skipKey=null;
  d.addEventListener('keyup',e=>{
    if(skipKey&&(remoteOK(e)?'Enter':e.key)===skipKey){
      skipKey=null;e.preventDefault();e.stopPropagation();
    }
  },true);
  function key(e){
    const remote=remoteOK(e);
    const ok=remote||e.key==='Enter'||e.key===' '||e.key==='Spacebar';
    if(ok&&!e.repeat)skipKey=null;
    if(ok&&(stop||e.repeat)){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat&&stop){
        if(e.target===sound)sound.click();
        else{skipKey=remote?'Enter':e.key;finish(true)}
      }
    }else if(remote){
      e.preventDefault();e.stopPropagation();
      if(e.target===sound||e.target===button)e.target.click();
    }else if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}
    else if(e.key==='Tab'||(isTvUi()&&e.key.startsWith('Arrow'))){
      e.preventDefault();e.stopPropagation();
      if(more&&!stop&&e.key==='ArrowDown'&&more.scrollTop+more.clientHeight<more.scrollHeight){more.scrollTop+=more.clientHeight;return}
      if(more&&!stop&&e.key==='ArrowUp'&&more.scrollTop>0){more.scrollTop-=more.clientHeight;return}
      (document.activeElement===sound?(stop?d:button):sound).focus({preventScroll:true});
    }
  }
  document.addEventListener('keydown',key,true);
  disposePodium=()=>{halt();document.removeEventListener('keydown',key,true);d.remove()};
  volume();
  if(!playing){finish();return}
  if(window.KARA_SON)KARA_SON.podium('groove');
  d.classList.add('pod-playing');d.focus({preventScroll:true});
  stop=animatePodium(d,tracks,finish,etatPodium);
}
function endSoiree(){
  clearTimeout(gBtTimer);gBtTimer=null;
  if(!party){partyReset();return}
  if(gameOn()&&(party.game.mode||'show')!=='tranquille'){
    // bonus courage : une seule fois par soirée (même si l'écran de fin est rouvert)
    if(!party.game.courageDone){
      party.game.courageDone=true;
      for(const p of party.people)gameAward(p.id,jokersOf(p)*GAME_PTS.courage);
      partySave();
    }
    const rows=gameScores()||[];
    showPodium(rows);
  }else partyReset();
}
function finishSoiree(){endSoiree()}
/* fin automatique (#99) : rien d'autre à l'écran (ni points, ni fenêtre, ni lecteur, ni réglages, ni podium) */
function partyCalm(){
  return !!(party&&!partyBusy&&!pendingGain&&!party.defiPending&&!gainEl&&$('#player').hidden&&!askNo&&!$('#gpodium')&&$('#sheet').hidden&&!(typeof tvSet!=='undefined'&&tvSet.open));
}
function autoEndCheck(){
  if(!soireeFinie()||!partyCalm()||party.game.podiumShown||autoEndT)return;
  autoEndT=setTimeout(()=>{
    autoEndT=null;
    if(soireeFinie()&&partyCalm()&&party&&party.game&&!party.game.podiumShown)endSoiree();
  },500);
}
/* annonce « Dernier tour ! » (#99) : une seule fois par soirée, au début du dernier tour */
function lastTourKey(e){
  if(!lastTourEl)return;
  if(e.key==='Escape'||e.key==='Enter'||e.key===' '||e.keyCode===23){e.preventDefault();e.stopPropagation();closeLastTour()}
}
function closeLastTour(){
  if(lastTourT){clearTimeout(lastTourT);lastTourT=null}
  document.removeEventListener('keydown',lastTourKey,true);
  if(lastTourEl){lastTourEl.remove();lastTourEl=null}
  if(lastTourAsk&&askNo===lastTourAsk)askNo=null;
  lastTourAsk=null;
}
function showLastTour(){
  if(lastTourEl||!party||!party.game)return;
  staleFull();
  party.game.lastSaid=true;partySave();
  const d=document.createElement('div');d.className='ask last-tour';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.tabIndex=-1;
  d.innerHTML='<div class="last-tour-box"><h2>Dernier tour&#8239;!</h2><p>Chacun chante encore une fois,<br>puis place au podium.</p></div>';
  document.body.appendChild(d);lastTourEl=d;
  if(window.KARA_SON)KARA_SON.play('dernier-tour');
  lastTourAsk=()=>closeLastTour();askNo=lastTourAsk;
  d.addEventListener('click',()=>closeLastTour());
  document.addEventListener('keydown',lastTourKey,true);
  lastTourT=setTimeout(closeLastTour,3000);
  if(tvUi())try{d.focus({preventScroll:true})}catch(e){}
}
function lastTourCheck(){
  if(!toursOn()||!partyCalm())return;
  const g=party.game;
  if(g.lastSaid||tourShown()!==(g.tours===5?5:3))return;
  // seulement au début réel du dernier tour : un tour vient de finir, ou le tour n'a pas encore commencé
  if(!tourDone()&&Array.isArray(party.round)&&party.round.length){g.lastSaid=true;partySave();return}
  showLastTour();
}
function partyClick(t){
  const d=t.dataset,openKind=$('#sheet').hidden?'':$('#sheet-box').dataset.kind;
  if(d.psheet){partyEnsure();if(openKind==='party-settings')sheetReturn='settings';renderPartySheet(d.psheet)}
  else if(d.prm){removePerson(d.prm);if(openKind==='party-people')renderPartySheet('people');else if(openKind==='party-settings')renderPartySheet('settings')}
  else if(t.hasAttribute('data-pguest'))addGuest();
  else if(t.hasAttribute('data-pcat')){partyEnsure();party.source='cats';partySave();renderParty();showScreen();if(openKind==='party-settings')renderPartySheet('settings')}
  else if(t.hasAttribute('data-pplay')){partyEnsure();party.source='pl';partySave();renderParty();showScreen();if(openKind==='party-settings')sheetReturn='settings';renderPartySheet('songs')}
  else if(d.pdz){partyEnsure();const id=d.pdz;party.source='pl';party.pls=party.pls.includes(id)?party.pls.filter(x=>x!==id):[...party.pls,id];partySave();renderParty();showScreen();renderPartySheet('songs')}
  else if(d.pdzf!==undefined){const x=dzFound&&dzFound[+d.pdzf];if(!x)return;partyEnsure();dzErr[x.id]=false;if(!dzCache[x.id])loadDz(x.id,x.name);party.source='pl';if(!party.pls.includes(x.id))party.pls=[...party.pls,x.id];partySave();renderParty();showScreen();renderPartySheet('songs')}
  else if(d.pfriend){addFriendToParty(d.pfriend);if(openKind==='party-people')renderPartySheet('people')}
  else if(d.pmode){if(gameOn()){party.game.mode=d.pmode;partySave();renderParty();if(openKind==='party-settings')renderPartySheet('settings');if(tvSet.open)renderTvSet()}}
  else if(d.ptours){if(gameOn()){const n=+d.ptours;if(n===3||n===5){if(party.game.tours!==n){party.game.tours=n;party.game.lastSaid=false}partySave();renderParty();if(openKind==='party-settings')renderPartySheet('settings');if(tvSet.open)renderTvSet()}}}
  else if(d.fmood){fT.mood=fT.mood===d.fmood?'roue':d.fmood;render();if(openKind==='party-settings')renderPartySheet('settings');if(tvSet.open)renderTvSet()}
  else if(t.hasAttribute('data-pfilters')){if(!document.documentElement.classList.contains('tv'))sheetReturn='settings';openFilters('T')}
  else if(t.hasAttribute('data-pend')){
    const many=party&&party.people.length>1;
    const o=many?{title:'Terminer la soirée ?',sub:'Les points et les jokers seront remis à zéro.',yes:'Oui, terminer',no:'Non, continuer'}:{title:'Tout remettre à zéro ?',sub:'Les invités et les tours seront effacés.',yes:'Oui, remettre à zéro',no:'Non, continuer'};
    askYesNo('',o).then(ok=>{if(!ok)return;if(!$('#sheet').hidden)closeSheet();finishSoiree()});
  }
}
/* --- réglages du tirage sur la télé : une seule page (#111 lot 2) --- */
var tvSet={open:false,view:'main',peopleFrom:'',focusSel:''};
function tvPeopleHTML(){
  const fr=fbUser?friendIds.filter(u=>!party.people.some(p=>p.uid===u)):[];
  const prow=p=>{
    const inner='<span class="tvp-pav">'+avatarHTML(personOf(p),'av36')+'</span><span class="tvp-pname">'+esc(whoName(p))+'<span class="tvp-pkind">· '+esc(kindLabel(p))+'</span></span>';
    if(p.kind==='me')return '<div class="crow tvp-prow static">'+inner+'</div>';
    return '<button class="crow tvp-prow" type="button" data-tvchoice="rm:'+esc(p.id)+'">'+inner+'<span class="tvp-pact">'+ic('x')+'Retirer</span></button>';
  };
  const frow=u=>'<button class="crow tvp-prow" type="button" data-tvchoice="addfriend:'+esc(u)+'"><span class="tvp-pav">'+avatarHTML(people[u]||{},'av36')+'</span><span class="tvp-pname">'+esc(tvAmName(u))+'<span class="tvp-pkind">· Ami</span></span><span class="tvp-pact">'+ic('plus')+'Ajouter</span></button>';
  return '<div class="tvs-colhead">Qui chante ?</div><div class="tvs-choices tvp-people">'
    +party.people.map(prow).join('')
    +'<button class="crow tvp-prow tvp-addrow" type="button" data-tvchoice="addguest"><span class="tvp-pico">'+ic('plus-circle')+'</span><span class="crow-lab">Ajouter un invité</span></button>'
    +fr.map(frow).join('')
    +'</div><input type="search" id="p-guest" class="sr" tabindex="-1" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Prénom de l\'invité">';
}
function tvSetMainHTML(logoSVG){
  const game=gameOn(),tours=toursOn(),src=party.source==='pl';
  const who='<div class="tvset-sec"><h3 class="tvset-h3">Qui chante ?</h3><div class="tvset-row tvset-who-row">'
    +party.people.map(p=>'<button class="tvset-who" type="button" data-tvset-act="who:'+esc(p.id)+'" aria-label="'+esc(whoName(p))+'"><span class="tvset-who-face">'+avatarHTML(personOf(p),'av56')+'</span><span class="tvset-who-name">'+esc(whoName(p))+'</span></button>').join('')
    +'<button class="tvset-who tvset-add-who" type="button" data-tvset-act="add" aria-label="Ajouter un participant"><span class="tvset-who-face tvset-add-face" aria-hidden="true">'+ic('plus')+'</span><span class="tvset-who-name">Ajouter</span></button>'
    +'</div></div>';
  const songs='<div class="tvset-sec"><h3 class="tvset-h3">Chansons</h3><div class="tvset-row">'
    +'<button class="tvset-pill'+(src?'':' on')+'" type="button" data-tvset-act="cats" aria-pressed="'+(!src)+'">'+ic('music-notes')+'<span>Mes chansons</span></button>'
    +'<button class="tvset-pill'+(src?' on':'')+'" type="button" data-tvset-act="pl" aria-pressed="'+src+'">'+ic('playlist')+'<span>Playlists</span></button>'
    +'</div></div>';
  const filters='<div class="tvset-sec"><h3 class="tvset-h3">Filtres avancés</h3><div class="tvset-row">'
    +'<button class="tvset-filter" type="button" data-tvset-act="filters">'+ic('sliders-horizontal')+'<span>Filtres</span><span class="tvset-fval">'+esc(fTValue())+'</span></button>'
    +'</div></div>';
  const moods=[['roue','Au hasard'],['festif','Ça danse'],['energie','Ça envoie'],['doux','Émotion']];
  const mood='<div class="tvset-sec"><h3 class="tvset-h3">Ambiance</h3><div class="tvset-row tvset-row-tiles">'
    +moods.map(([v,l])=>'<button class="tvset-tile'+(fT.mood===v?' on':'')+'" type="button" data-tvset-act="mood:'+v+'" aria-pressed="'+(fT.mood===v)+'">'+moodTvIco(v,'tvset-ico')+'<span>'+esc(l)+'</span></button>').join('')
    +'</div></div>';
  const gm=party.game?(party.game.mode||'show'):'show';
  const mode=game?'<div class="tvset-sec"><h3 class="tvset-h3">Mode de soirée</h3><div class="tvset-row tvset-row-tiles">'
    +['tranquille','show','delire'].map(m=>'<button class="tvset-tile'+(gm===m?' on':'')+'" type="button" data-tvset-act="mode:'+m+'" aria-pressed="'+(gm===m)+'"><svg class="tvset-ico tvset-mode-ico" aria-hidden="true" viewBox="0 0 64 64"><use href="#mode-'+m+'"></use></svg><span>'+esc(modeLabel(m))+'</span></button>').join('')
    +'</div></div>':'';
  const t=party.game&&party.game.tours===5?5:3;
  const durations=tours?'<div class="tvset-sec"><h3 class="tvset-h3">Durée de la soirée</h3><div class="tvset-row">'
    +'<button class="tvset-pill'+(t===3?' on':'')+'" type="button" data-tvset-act="tours:3" aria-pressed="'+(t===3)+'">3 tours</button>'
    +'<button class="tvset-pill'+(t===5?' on':'')+'" type="button" data-tvset-act="tours:5" aria-pressed="'+(t===5)+'">5 tours</button>'
    +'</div></div>':'';
  const left=who+songs+(game?filters:'');
  const right=mood+mode+durations+(game?'':filters);
  return '<header class="topbar"><span class="tvset-logo">'+logoSVG+'</span><h2 class="tvset-title">Réglages du tirage</h2></header>'
    +'<div class="tvset-body'+(party.people.length>4?' tvset-many':'')+'"><div class="tvset-col tvset-left">'+left+'</div><div class="tvset-col tvset-right">'+right+'</div></div>'
    +'<div class="tvs-foot"><button class="btn main" type="button" data-tvclose>C\'est réglé</button>'+(party.people.length>1?'<button class="btn btn-quiet-danger" type="button" data-pend>Terminer la soirée</button>':'')+'</div>';
}
function renderTvSet(){
  const el=$('#tvset');if(!el||!tvSet.open)return;
  partyEnsure();
  const logo=$('header.top .brand h1 svg.logo'),logoSVG=logo?logo.outerHTML:'';
  if(tvSet.view==='people'){
    el.innerHTML='<header class="topbar"><span class="tvset-logo">'+logoSVG+'</span><h2 class="tvset-title">Réglages du tirage</h2></header>'
      +'<div class="tvset-people-wrap">'+tvPeopleHTML()+'</div>'
      +'<div class="tvs-foot"><button class="btn" type="button" data-tvset-back>Retour</button><span></span></div>';
  }else{
    tvSet.view='main';
    el.innerHTML=tvSetMainHTML(logoSVG);
  }
  focusTvSet();
}
function focusTvSet(){
  const el=$('#tvset');if(!el||!tvSet.open)return;
  let b=null;
  if(tvSet.focusSel)b=el.querySelector(tvSet.focusSel);
  if(!b){
    if(tvSet.view==='people')b=el.querySelector('[data-tvchoice]')||el.querySelector('[data-tvset-back]');
    else b=el.querySelector('[data-tvset-act^="who:"]')||el.querySelector('[data-tvset-act]')||el.querySelector('.tvs-foot button');
  }
  tvSet.focusSel='';
  if(b)try{b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}catch(e){}
}
function tvSetFocus(){focusTvSet()}
function openTvSet(){
  partyEnsure();tvSet.open=true;tvSet.view='main';tvSet.peopleFrom='';tvSet.focusSel='';
  const el=$('#tvset');if(!el)return;el.hidden=false;$('#v-tirage').classList.add('setopen');
  ['header.top','nav.tabs','#tirage'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=true});
  renderTvSet();
}
function closeTvSet(){
  tvSet.open=false;tvSet.view='main';tvSet.peopleFrom='';tvSet.focusSel='';const el=$('#tvset');if(el)el.hidden=true;$('#v-tirage').classList.remove('setopen');
  ['header.top','nav.tabs','#tirage'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=false});
  const b=$('#screen #spot:not([disabled])')||$('#screen [data-ytdraw]')||$('#set-open');if(b)try{b.focus({preventScroll:true})}catch(e){}
  try{autoEndCheck();lastTourCheck()}catch(e){}
}
function tvSetSpatial(dir){
  const el=$('#tvset');if(!el)return;
  const all=[...el.querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent!==null);
  if(!all.length)return;
  const a=document.activeElement;
  if(!a||!all.includes(a)){try{all[0].focus({preventScroll:true})}catch(e){};return}
  const r=a.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let best=null,bs=Infinity;
  for(const b of all){
    if(b===a)continue;const q=b.getBoundingClientRect();if(q.width<1||q.height<1)continue;
    const dx=q.left+q.width/2-cx,dy=q.top+q.height/2-cy;
    if(dir==='left'&&dx>=-4)continue;if(dir==='right'&&dx<=4)continue;if(dir==='up'&&dy>=-4)continue;if(dir==='down'&&dy<=4)continue;
    const hor=dir==='left'||dir==='right',main=hor?Math.abs(dx):Math.abs(dy),cross=hor?Math.abs(dy):Math.abs(dx);
    const sc=main+cross*2.2;if(sc<bs){bs=sc;best=b}
  }
  if(best)try{best.focus({preventScroll:true});best.scrollIntoView({block:'nearest'})}catch(e){}
}
function tvSetBack(){
  if(!tvSet.open)return false;
  if(tvSet.view==='people'){tvSet.view='main';tvSet.focusSel='[data-tvset-act="'+(tvSet.peopleFrom||'add')+'"]';renderTvSet();return true}
  closeTvSet();return true;
}
function tvSetAct(act){
  if(act.indexOf('who:')===0||act==='add'){
    tvSet.focusSel='[data-tvset-act="'+act.replace(/"/g,'\\"')+'"]';
    tvSet.peopleFrom=act;tvSet.view='people';if(act==='add')tvSet.focusSel='[data-tvchoice="addguest"]';
    renderTvSet();return;
  }
  tvSet.focusSel='[data-tvset-act="'+act.replace(/"/g,'\\"')+'"]';
  if(act==='cats'){party.source='cats';partySave();renderParty();showScreen();renderTvSet();return}
  if(act==='pl'){party.source='pl';partySave();renderParty();showScreen();openTvPlaylists();return}
  if(act==='filters'){openTvFilters('T');return}
  if(act.indexOf('mood:')===0){const v=act.slice(5);fT.mood=fT.mood===v?'roue':v;render();renderTvSet();return}
  if(act.indexOf('mode:')===0){const m=act.slice(5);if(gameOn()){party.game.mode=m;partySave();renderParty();renderTvSet()}return}
  if(act.indexOf('tours:')===0){const n=+act.slice(6);if(toursOn()&&(n===3||n===5)){if((party.game.tours===5?5:3)!==n){party.game.tours=n;party.game.lastSaid=false}partySave();renderParty();renderTvSet()}return}
}
function tvSetPeopleAct(v){
  if(v.indexOf('rm:')===0){const list=[...document.querySelectorAll('#tvset [data-tvchoice^="rm:"]')].map(b=>b.dataset.tvchoice),i=list.indexOf(v),next=i>=0&&list[i+1]?list[i+1]:'addguest';removePerson(v.slice(3));tvSet.focusSel='[data-tvchoice="'+next+'"]';renderTvSet();return}
  if(v.indexOf('addfriend:')===0){addFriendToParty(v.slice(10));tvSet.focusSel='[data-tvchoice="addguest"]';renderTvSet();return}
  if(v==='addguest'){if(typeof tvOpenSaisie==='function')tvOpenSaisie($('#p-guest'));return}
}
$('#tvset').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!tvSet.open)return;
  if(tvSet.view==='people'){
    if(t.hasAttribute('data-tvset-back')){tvSetBack();return}
    if(t.dataset.tvchoice!==undefined){tvSetPeopleAct(t.dataset.tvchoice);return}
    return;
  }
  if(t.dataset.tvsetAct){tvSetAct(t.dataset.tvsetAct);return}
  if(t.hasAttribute('data-tvclose')){closeTvSet();return}
  if(t.hasAttribute('data-pend')){
    const many=party&&party.people.length>1;
    const o=many?{title:'Terminer la soirée ?',sub:'Les points et les jokers seront remis à zéro.',yes:'Oui, terminer',no:'Non, continuer'}:{title:'Tout remettre à zéro ?',sub:'Les invités et les tours seront effacés.',yes:'Oui, remettre à zéro',no:'Non, continuer'};
    askYesNo('',o).then(ok=>{if(ok){closeTvSet();finishSoiree()}})
  }
});
$('#tvset').addEventListener('change',e=>{
  if(!tvSet.open||e.target.id!=='p-guest')return;
  const ok=addGuestNamed(e.target.value);
  if(ok)tvSet.focusSel='[data-tvchoice="addguest"]';
  renderTvSet();
});
$('#tvset').addEventListener('keydown',e=>{
  if(!tvSet.open)return;
  const el=$('#tvset'),a=document.activeElement;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();tvSetBack();return}
  const ok=e.key==='Enter'||e.key===' '||e.keyCode===23;
  if(tvSet.view==='people'){
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();e.stopPropagation();const dir=e.key==='ArrowDown'?1:-1;
      const cs=[...el.querySelectorAll('[data-tvchoice], [data-tvset-back]')];if(!cs.length)return;
      let i=cs.indexOf(a);if(i<0)i=dir>0?-1:0;i=(i+dir+cs.length)%cs.length;
      try{cs[i].focus({preventScroll:true});cs[i].scrollIntoView({block:'nearest'})}catch(x){}return;
    }
    if(ok){e.preventDefault();e.stopPropagation();if(a&&a.tagName==='BUTTON'&&!a.disabled)a.click();return}
    return;
  }
  const dirs={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
  if(dirs[e.key]){e.preventDefault();e.stopPropagation();tvSetSpatial(dirs[e.key]);return}
  if(ok){e.preventDefault();e.stopPropagation();if(a&&a.tagName==='BUTTON'&&!a.disabled)a.click();return}
});
/* --- Playlists sur la télé (#111) : écran dédié, cocher / décocher, aperçu à droite --- */
var tvPl={open:false,focusKey:''};
function tvPlInert(on){
  ['#v-reglages','#screen','#tvprof','#tvset','#tvcat'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=!!on});
  ['header.top','nav.tabs','#tirage'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=on?true:!!(typeof tvSet!=='undefined'&&tvSet.open)});
}
function tvPlAFocus(){
  const el=$('#tvpl'),a=document.activeElement;if(!el||!a||!el.contains(a))return '';
  if(a.dataset&&a.dataset.tvplkey)return a.dataset.tvplkey;
  if(a.closest&&a.closest('.tvs-foot'))return 'foot:'+[...el.querySelectorAll('.tvs-foot button')].indexOf(a);
  return '';
}
function tvPlCountTxt(id){
  const k=(dzCache[id]&&dzCache[id].items.length)||(dzMeta[id]&&dzMeta[id].n)||0;
  if(dzBusy[id])return '…';
  if(k)return String(k);
  return dzMetaBusy?'…':'';
}
function tvPlCov(name,picUrl,big){
  const cls=big?'tvpl-big':'tvpl-cov';
  if(picUrl)return '<span class="'+cls+'">'+pic({title:String(name||'').replace(/^\S+\s/,''),art:safeImg(picUrl)})+'</span>';
  return '<span class="'+cls+(big?' tvpl-big-ic':'')+'" aria-hidden="true">'+ic('playlist')+'</span>';
}
function tvPlPreview(){
  const k=tvPl.focusKey;
  if(!k||k==='search')return '<div class="tvpl-prev"><p class="tvp-hint">Choisis une playlist dans la liste : OK pour l\'ajouter ou la retirer de ta sélection.</p></div>';
  let item=null,id='',on=false;
  if(k.indexOf('pl:')===0){id=k.slice(3);const m=dzMeta[id]||{},c=dzCache[id];item={name:dzName(id),namePlain:String(dzName(id)).replace(/^\S+\s/,''),pic:m.pic,n:(c&&c.items.length)||m.n||0};on=plIds().includes(id)}
  else if(k.indexOf('f:')===0){const x=dzFound&&dzFound[+k.slice(2)];if(!x)return '<div class="tvpl-prev"></div>';id=x.id;item={name:x.name,namePlain:x.name,pic:x.pic,n:x.n};on=plIds().includes(id)}
  if(!item)return '<div class="tvpl-prev"></div>';
  return '<div class="tvpl-prev">'+tvPlCov(item.namePlain,item.pic,true)
    +'<b class="tvpl-bname">'+esc(item.namePlain)+'</b>'
    +'<span class="tvpl-bmeta">'+(item.n?esc(plural(item.n))+' · ':'')+'Playlist Deezer</span>'
    +'<span class="tvpl-bok">'+(on?'OK pour la retirer de ta sélection':'OK pour l\'ajouter à ta sélection')+'</span></div>';
}
function renderTvPl(forceKey){
  const el=$('#tvpl');if(!el||!tvPl.open)return;
  partyEnsure();
  const hadFocusInside=!!(document.activeElement&&el.contains(document.activeElement));
  const aKey=tvPlAFocus();
  const key=forceKey!==undefined?forceKey:(aKey||tvPl.focusKey||'');
  tvPl.focusKey=key;
  const logo=$('header.top .brand h1 svg.logo'),logoSVG=logo?logo.outerHTML:'';
  const ids=plIds();
  const rows=ids.filter(id=>!DZ_PLAYLISTS.some(p=>p[0]===id)).map(id=>[id,dzName(id)]).concat(DZ_PLAYLISTS);
  const rowHTML=rows.map(([id,name])=>{const on=ids.includes(id);return '<button class="crow tvpl-row'+(on?' on':'')+'" type="button" data-tvplkey="pl:'+esc(id)+'"><span class="chk" aria-hidden="true"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>'+tvPlCov(name,(dzMeta[id]||{}).pic,false)+'<span class="crow-lab tvpl-name">'+esc(name)+'</span><span class="crow-count tvpl-n">'+esc(tvPlCountTxt(id))+'</span></button>'}).join('');
  let found='';
  if(dzSearching)found='<p class="tvpl-note">Recherche sur Deezer…</p>';
  else if(dzSearchErr)found='<p class="tvpl-note">Deezer ne répond pas pour l\'instant (connexion ?). Réessaie dans un moment.</p>';
  else if(dzFound)found=dzFound.length?'<div class="tvpl-sec">Playlists trouvées</div>'+dzFound.map((x,i)=>{const on=ids.includes(x.id);return '<button class="crow tvpl-row'+(on?' on':'')+'" type="button" data-tvplkey="f:'+i+'"><span class="chk" aria-hidden="true"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>'+tvPlCov(x.name,x.pic,false)+'<span class="crow-lab tvpl-name">'+esc(x.name)+'</span><span class="crow-count tvpl-n">'+esc(String(x.n||''))+'</span></button>'}).join(''):'<p class="tvpl-note">Aucune playlist trouvée.</p>';
  const n=ids.length;
  const oldQ=$('#dz-q');
  let html='<header class="topbar"><span class="tvset-logo">'+logoSVG+'</span><h2 class="tvset-title">Playlists</h2></header>'
    +'<div class="tvs-body"><div class="tvs-left"><div class="tvs-list tvpl-list">'
    +'<button class="crow tvpl-row tvpl-searchrow" type="button" data-tvplkey="search">'+ic('magnifying-glass')+'<span class="crow-lab">Chercher une playlist</span></button>'
    +rowHTML+found+'</div></div>'
    +'<div class="tvs-right">'+tvPlPreview()+'<p class="tvpl-credit">Playlists et pochettes fournies par Deezer.</p></div></div>'
    +'<div class="tvs-foot"><button class="btn main" type="button" data-tvplclose'+(n?'':' disabled')+'>'+(n?'Choisir '+n+' playlist'+(n>1?'s':''):'Choisis une playlist')+'</button><span></span></div>';
  el.innerHTML=html;
  // le champ caché de recherche reste le même élément (la saisie télé ne perd pas sa cible si l'écran se redessine)
  const qEl=oldQ||document.createElement('input');
  if(!oldQ){qEl.type='search';qEl.id='dz-q';qEl.className='sr';qEl.tabIndex=-1;qEl.autocomplete='off';qEl.setAttribute('enterkeyhint','search');qEl.setAttribute('aria-label','Chercher une playlist Deezer')}
  el.appendChild(qEl);qEl.value='';
  let b=null;
  if(key.indexOf('foot:')===0)b=[...el.querySelectorAll('.tvs-foot button')][+key.slice(5)]||null;
  else if(key)b=el.querySelector('[data-tvplkey="'+key.replace(/"/g,'\\"')+'"]');
  if(!b)b=el.querySelector('[data-tvplkey^="pl:"]')||el.querySelector('[data-tvplkey="search"]')||el.querySelector('.tvs-foot button');
  const S=$('#saisie'),saisieOpen=!!(S&&!S.hidden);
  if(b&&!saisieOpen&&(forceKey!==undefined||hadFocusInside)){tvPl.focusKey=b.dataset&&b.dataset.tvplkey?b.dataset.tvplkey:key;try{b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}catch(e){}}
}
function openTvPlaylists(){
  partyEnsure();stopAudio();
  tvPl.open=true;tvPl.focusKey='';
  const el=$('#tvpl');if(!el)return;el.hidden=false;tvPlInert(true);loadDzMeta();
  const ids=plIds();const first=ids.find(id=>!DZ_PLAYLISTS.some(p=>p[0]===id))||DZ_PLAYLISTS[0][0];
  renderTvPl('pl:'+first);
}
function closeTvPl(){
  tvPl.open=false;tvPl.focusKey='';
  const el=$('#tvpl');if(el){el.hidden=true;el.innerHTML='';}
}
function tvPlBack(){
  if(!tvPl.open)return false;
  closeTvPl();tvPlInert(false);
  if(typeof tvSet!=='undefined'&&tvSet.open){tvSet.view='main';tvSet.focusSel='[data-tvset-act="pl"]';renderTvSet()}
  return true;
}
function tvPlToggle(key){
  if(!tvPl.open||!key)return;
  partyEnsure();const ids=plIds().slice();
  let id='',name='';
  if(key.indexOf('pl:')===0){id=key.slice(3);name=dzName(id)}
  else if(key.indexOf('f:')===0){const x=dzFound&&dzFound[+key.slice(2)];if(!x)return;id=x.id;name=x.name;dzErr[id]=false}
  if(!id)return;
  party.source='pl';
  if(ids.includes(id))party.pls=ids.filter(x=>x!==id);
  else party.pls=[...ids,id];
  partySave();tvPl.focusKey=key;
  renderParty();showScreen();
  if(party.pls.includes(id)&&!dzCache[id]&&!dzBusy[id])loadDz(id,name);
  if(tvPl.open)renderTvPl(key);
}
$('#tvpl').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!tvPl.open)return;
  if(t.dataset.tvplkey==='search'){tvPl.focusKey='search';if(typeof tvOpenSaisie==='function')tvOpenSaisie($('#dz-q'));return}
  if(t.dataset.tvplkey){tvPl.focusKey=t.dataset.tvplkey;tvPlToggle(t.dataset.tvplkey);return}
  if(t.hasAttribute('data-tvplclose')){tvPlBack();return}
});
$('#tvpl').addEventListener('change',e=>{
  if(!tvPl.open||e.target.id!=='dz-q')return;
  const v=(e.target.value||'').trim();
  if(v.length>=2){tvPl.focusKey='search';searchDz()}
  setTimeout(()=>{const S=$('#saisie');if(tvPl.open&&(!S||S.hidden)){const b=$('#tvpl [data-tvplkey="search"]');if(b)try{b.focus({preventScroll:true})}catch(x){}}},0);
});
$('#tvpl').addEventListener('keydown',e=>{
  if(!tvPl.open)return;
  const el=$('#tvpl'),a=document.activeElement;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();tvPlBack();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();e.stopPropagation();const dir=e.key==='ArrowDown'?1:-1;
    const rows=[...el.querySelectorAll('[data-tvplkey]')],foots=[...el.querySelectorAll('.tvs-foot button')].filter(b=>!b.disabled);
    const seq=rows.concat(foots);if(!seq.length)return;
    let cur=seq.indexOf(a);if(cur<0)cur=dir>0?-1:0;
    const b=seq[(cur+dir+seq.length)%seq.length];
    if(b.hasAttribute('data-tvplkey')){tvPl.focusKey=b.dataset.tvplkey;renderTvPl(tvPl.focusKey)}
    else try{b.focus({preventScroll:true})}catch(x){}
    return;
  }
  if(e.key==='Enter'||e.key===' '||e.keyCode===23){
    e.preventDefault();e.stopPropagation();if(!a||a.tagName!=='BUTTON'||a.disabled)return;
    if(a.hasAttribute('data-tvplclose')){tvPlBack();return}
    if(a.dataset.tvplkey){tvPl.focusKey=a.dataset.tvplkey;a.click()}
  }
});
/* --- Profil sur la télé : liste + choix (même modèle que les réglages du tirage) --- */
var tvProf={open:false,kind:'main',row:'compte',choices:false,who:'',fuid:'',fdata:null,fmsg:'',amRes:null,amQ:'',editRow:'pseudo',editGrid:false,gridFocus:'',ytFocus:'',ytMsg:''};
const TVP_IC={profil:'user-circle',compte:'sign-in',amis:'users',donnees:'upload-simple',apropos:'info',jeu:'sliders-horizontal'};
const TVP_LAB={profil:'Mon profil',compte:'Se connecter',amis:'Amis',donnees:'Importer',apropos:'À propos',jeu:'Réglages du jeu'};
const TVP_CARET=['profil','compte','amis','donnees','jeu'];
function tvProfRows(){const r=[];if(fbUser)r.push('profil','amis');else r.push('compte');r.push('donnees','apropos');if(devOn)r.push('jeu');return r}
function tvProfCaret(k){return TVP_CARET.includes(k)&&(k!=='donnees'||ytImpAvailable())}
function tvProfRowVal(k){
  if(k==='profil')return profile?profile.pseudo:profPseudo();
  if(k==='amis'){const n=reqIn.length;return n?n+' demande'+(n>1?'s':''):(friendIds.length?friendIds.length+' ami'+(friendIds.length>1?'s':''):'')}
  if(k==='apropos')return APP_VERSION;
  if(k==='jeu')return jeuCfg.defisShow+'/'+jeuCfg.rebShow+'/'+jeuCfg.defisDelire+'/'+jeuCfg.rebDelire;
  return '';
}
const TV_JEU_FIELDS=[['defisShow','Défis Show'],['rebShow','Rebondissements Show'],['defisDelire','Défis Délire'],['rebDelire','Rebondissements Délire']];
function tvJeuHTML(){
  return '<div class="tvjrows">'
   +TV_JEU_FIELDS.map(([k,lab])=>'<div class="tvjrow"><span class="tvjlab">'+esc(lab)+'<small>1 chanson sur</small></span><button class="btn icon" type="button" data-gcstep="'+k+':-1" aria-label="Diminuer '+esc(lab)+'">−</button><input type="number" id="tvgc-'+k+'" data-gckey="'+k+'" min="0" max="99" step="1" inputmode="numeric" value="'+esc(String(jeuCfg[k]))+'" aria-label="'+esc(lab)+' : 1 chanson sur N"><button class="btn icon" type="button" data-gcstep="'+k+':1" aria-label="Augmenter '+esc(lab)+'">+</button></div>').join('')
   +'<button class="btn" type="button" data-gctoggle="suite" aria-pressed="'+!!jeuCfg.suite+'">Jamais deux chansons spéciales d\'affilée : '+(jeuCfg.suite?'Oui':'Non')+'</button>'
   +'<div class="tvjfoot"><button class="btn main" type="button" data-gcreset>Revenir aux valeurs par défaut</button></div>'
   +'<p class="msg tvjmsg" id="tv-gc-msg" role="status"></p>'
   +'</div>';
}
function tvJeuStep(k,d){
  if(!(k in jeuCfg))return;
  jeuCfg[k]=Math.max(0,Math.min(99,(+jeuCfg[k]||0)+d));jeuSave();renderJeuCfg();showJeuMsg('Réglage enregistré sur cet appareil.');
}
function tvProfCard(k){
  if(k==='profil'){
    const d=profStatsData();
    const verify=fbUser&&!fbUser.emailVerified&&(fbUser.providerData||[]).some(p=>p.providerId==='password');
    const top=d.top?'<b class="tvp-song">'+esc(d.top.title)+(d.top.artist?' – '+esc(d.top.artist):'')+'</b><span class="tvp-sub">Chantée '+(d.top.sung||0)+' fois</span>':'<b class="tvp-song">Aucune pour l\'instant</b>';
    return '<div class="tvp-card tvp-profil"><div class="tvp-head"><span class="tvp-av">'+avatarHTML(profile||{pseudo:profPseudo()},'av112')+'</span>'
      +'<div class="tvp-id"><b class="tvp-name">'+esc(profPseudo())+'</b><span class="tvp-hint">Appuie sur OK pour modifier ton profil</span></div></div>'
      +'<div class="tvp-stats"><div class="tvp-stat"><b>'+d.n+'</b><span>Chansons</span></div><div class="tvp-stat"><b>'+d.chantees+'</b><span>Chantées</span></div><div class="tvp-stat"><b>'+d.fav+'</b><span>Favorites</span></div></div>'
      +'<div class="tvp-wide"><span class="tvp-sub">Chanson la plus chantée</span>'+top+'</div>'
      +(verify?'<button class="tvp-notice" type="button" data-tvprofpick="resend">'+ic('info')+'Renvoyer l\'e-mail de confirmation</button>':'')
      +'</div>';
  }
  if(k==='amis'){
    const list=[...reqIn.map(u=>[u,true]),...friendIds.filter(u=>!reqIn.includes(u)).map(u=>[u,false])].slice(0,8);
    const grid=list.length?'<div class="tvp-amgrid">'+list.map(([u,ask])=>{const ps=people[u]||{};return '<div class="tvp-am">'+(ask?'<span class="tvp-badge">Demande</span>':'')+avatarHTML(ps,'av64')+'<span class="tvp-amname">'+esc(tvAmName(u))+'</span></div>'}).join('')+'</div>':'';
    const txt=list.length?'Appuie sur OK pour voir leurs chansons, accepter une demande ou chercher un ami par son pseudo.':'Pas encore d\'amis. Appuie sur OK pour chercher un pseudo.';
    return '<div class="tvp-card"><div class="tvp-card-h">'+ic('users')+'Amis</div>'+grid+'<p class="tvp-hint">'+txt+'</p></div>';
  }
  if(k==='donnees'){
    const ok=ytImpAvailable();
    const box='<div class="tvp-infobox">'+ic('playlist')+'<div class="tvp-inftxt"><b>Une playlist YouTube</b><span>Chaque vidéo devient une chanson</span></div></div>';
    if(!ok)return '<div class="tvp-card"><div class="tvp-card-h">'+ic('upload-simple')+'Importer</div>'+box+'<p class="tvp-hint">Pas disponible sur cet appareil.</p></div>';
    const list=ytSaved.slice(0,4),rest=ytSaved.length-list.length;
    return '<div class="tvp-card"><div class="tvp-card-h">'+ic('upload-simple')+'Importer</div>'+box
      +'<p class="tvp-hint">Appuie sur OK pour choisir une playlist.</p>'
      +(list.length?'<div class="tvp-ytlist">'+list.map(p=>'<div class="tvp-ytitem">'+ic('playlist')+'<span>'+esc(p.name)+'</span></div>').join('')+(rest?'<span class="tvp-ytmore">+ '+rest+' autres</span>':'')+'</div>':'')
      +'</div>';
  }
  if(k==='apropos'){
    const st=$('#status-t')?$('#status-t').textContent:'',state=($('#status')&&$('#status').dataset.state)||'local';
    return '<div class="tvp-card"><div class="tvp-card-h">'+ic('info')+'À propos</div>'
      +'<div class="tvp-row"><span>Version</span><b>'+esc(APP_VERSION)+'</b></div>'
      +'<div class="tvp-row"><span>Synchronisation</span><span class="status tvp-state" data-state="'+esc(state)+'"><i class="dot" aria-hidden="true"></i>'+esc(st)+'</span></div>'
      +(fbUser?'<button class="btn tvp-syncbtn" type="button" data-tvprofpick="sync">'+ic('arrow-clockwise')+'Synchroniser maintenant</button>':'')
      +'<div class="tvp-src"><span>Infos des chansons et aperçus : Apple (iTunes)</span><span>Playlists et pochettes fournies par Deezer</span><span>Ambiances : ReccoBeats et Wikipédia</span><span>Musique du podium&nbsp;: «&nbsp;Who Likes to Party&nbsp;», Kevin MacLeod (incompetech.com), licence CC BY 4.0</span><span>Vidéos : YouTube</span></div></div>';
  }
  if(k==='compte'){
    if(!canSync)return '<div class="tvp-card"><div class="tvp-card-h">'+ic('sign-in')+'Connecte-toi</div><p class="tvp-hint">Pas de comptes sur cet appareil.</p></div>';
    return '<div class="tvp-card"><div class="tvp-card-h">'+ic('sign-in')+'Connecte-toi</div><div class="tvp-perks">'
      +PROF_PERKS.map(([i,t,d])=>'<div class="tvp-perk">'+ic(i)+'<div class="tvp-perktxt"><b>'+esc(t)+'</b><span>'+esc(d)+'</span></div></div>').join('')
      +'</div></div>';
  }
  if(k==='jeu'){
    return '<div class="tvp-card"><div class="tvp-card-h">'+ic('sliders-horizontal')+'Réglages du jeu</div>'
      +TV_JEU_FIELDS.map(([key,lab])=>'<div class="tvp-row"><span>'+esc(lab)+'</span><b>1 sur '+esc(String(jeuCfg[key]))+'</b></div>').join('')
      +'<p class="tvp-hint">Appuie sur OK pour régler les défis et rebondissements.</p></div>';
  }
  return '';
}
function ytTvActive(){return !!(tvProf.open&&tvProf.kind==='yt')}
function ytImpAvailable(){const b=$('#imp-yt');return !!(b&&!b.hidden)}
function ytThumb(u){return typeof u==='string'&&/^https:\/\/i\.ytimg\.com\//.test(u)?u:''}
function ytPlCountText(p){return p.n===null||p.n===undefined?'Playlist':p.n+' vidéo'+(p.n>1?'s':'')}
function ytCoverHTML(p,big){
  const name=String((p&&p.name)||'').replace(/^👍\s*/,''),cls=big?'tvyt-big':'tvyt-cov';
  if(p&&p.likes)return '<span class="'+cls+'" aria-hidden="true">'+ic('thumbs-up')+'</span>';
  const u=ytThumb(p&&p.img);
  return '<span class="'+cls+'"><span class="pic" aria-hidden="true"><b>'+esc(initial(name||'?'))+'</b>'+(u?'<img alt="" loading="lazy" src="'+esc(u)+'">':'')+'</span></span>';
}
function tvYtKeyOf(e){
  if(!e||!e.dataset)return '';
  if(e.dataset.tvytkey!==undefined)return e.dataset.tvytkey;
  const f=e.closest&&e.closest('#tvprof .tvs-foot');
  if(f){const bs=[...f.querySelectorAll('button')],i=bs.indexOf(e);if(i>=0)return 'foot:'+i}
  return '';
}
function tvYtPreview(){
  const k=tvProf.ytFocus||'';
  if(k.indexOf('pl:')===0&&ytPls&&ytPls[+k.slice(3)]){
    const p=ytPls[+k.slice(3)],n=ytPlCountText(p);
    return '<div class="tvyt-prev">'+ytCoverHTML(p,true)+'<b class="tvyt-bname">'+esc(p.name)+'</b><span class="tvyt-bmeta">'+esc(n)+'</span></div>';
  }
  if(k.indexOf('up:')===0){
    if(k==='up:all')return '<div class="tvyt-prev"><p class="tvp-hint">Appuie sur OK pour mettre à jour toutes les playlists importées.</p></div>';
    const p=ytSaved.find(x=>String(x.id)===k.slice(3));
    if(p)return '<div class="tvyt-prev">'+ytCoverHTML({name:p.name},true)+'<b class="tvyt-bname">'+esc(p.name)+'</b><span class="tvyt-bmeta">Playlist importée'+(p.at?' · '+esc(frDate(p.at)):'')+'</span><p class="tvp-hint">Appuie sur OK pour mettre à jour cette playlist.</p></div>';
  }
  if(k==='login'||((!Array.isArray(ytPls)||!ytPls.length)&&!k))return '';
  return '<div class="tvyt-prev"><p class="tvp-hint">Choisis une playlist dans la liste.</p></div>';
}
function tvYtPick(key){
  if(!tvProf.open||tvProf.kind!=='yt'||!key)return;
  if(ytImpBusy){tvProf.ytFocus=key;tvProf.ytMsg='Un import est déjà en cours…';renderTvProf();return}
  tvProf.ytFocus=key;
  if(key==='login'){openYtPlaylists();return}
  if(key.indexOf('pl:')===0){importYtPlaylist(+key.slice(3));return}
  if(key==='up:all'){ytUpdate('all');return}
  if(key.indexOf('up:')===0){const id=key.slice(3),i=ytSaved.findIndex(x=>String(x.id)===id);if(i>=0)ytUpdate(i)}
}
function tvProfFocus(force){
  const el=$('#tvprof');if(!el||!tvProf.open)return;
  if(!$('#sheet').hidden||!$('#player').hidden||askNo||!$('#novideo').hidden)return;
  const a=document.activeElement;
  if(!force){
    if(a&&a!==el&&el.contains(a))return;
    if(a&&a!==document.body&&a!==document.documentElement&&a!==el)return;
  }
  let b=null;
  if(tvProf.kind==='login')b=el.querySelector('[data-tvproflogin]');
  else if(tvProf.kind==='edit'){
    if(tvProf.editGrid){
      const attr=tvProf.editGrid==='avatar'?'data-tvpeditav':'data-tvpeditfond';
      b=(tvProf.gridFocus&&el.querySelector('['+attr+'="'+tvProf.gridFocus+'"]'))||el.querySelector('['+attr+'][aria-pressed="true"]')||el.querySelector('['+attr+']');
    }else b=el.querySelector('[data-tvpropeditrow="'+tvProf.editRow+'"]')||el.querySelector('[data-tvpropeditrow]')||el.querySelector('.tvs-foot button');
  }
  else if(tvProf.kind==='amis'){
    if(tvProf.choices)b=el.querySelector('[data-tvampick]')||el.querySelector('[data-tvamwho="'+tvProf.who+'"]');
    else if(tvProf.amRes!==null)b=el.querySelector('[data-tvamres]');
    else b=el.querySelector('[data-tvamwho="'+tvProf.who+'"]')||el.querySelector('[data-tvamwho]')||el.querySelector('[data-tvamsearch]');
  }else if(tvProf.kind==='yt'){
    const k=tvProf.ytFocus||'';
    if(k.indexOf('foot:')===0)b=[...el.querySelectorAll('.tvs-foot button')][+k.slice(5)]||null;
    else if(k)b=[...el.querySelectorAll('[data-tvytkey]')].find(x=>x.dataset.tvytkey===k)||null;
    if(!b)b=el.querySelector('[data-tvytkey="login"], [data-tvytkey^="pl:"], [data-tvytkey^="up:"]')||el.querySelector('.tvs-foot button');
  }else if(tvProf.kind==='friend')b=el.querySelector('[data-tvfadd]')||el.querySelector('[data-tvfriendback]');
  else if(tvProf.choices&&tvProf.row==='jeu')b=el.querySelector('.tvjrows button, .tvjrows input')||el.querySelector('[data-tvprofrow="jeu"]');
  else b=el.querySelector('[data-tvprofrow="'+tvProf.row+'"]')||el.querySelector('[data-tvprofrow]')||el.querySelector('.tvs-foot button');
  if(b)try{b.focus({preventScroll:true})}catch(e){}
}
function tvProfFull(){return !!(tvProf.open&&tvProf.kind==='main'&&tvProf.choices&&tvProf.row==='jeu')}
function tvProfInert(on){
  const full=!!(on&&$('#tvprof')&&$('#tvprof').classList.contains('tvprof-full'));
  ['header.top','nav.tabs'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=full});
  ['#v-reglages','#screen'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=!!on});
}
function tvAmName(u){const p=people[u]||{};return p.pseudo||'Profil sans pseudo'}
function tvAmRowIndex(who){const rows=[...document.querySelectorAll('#tvprof [data-tvamwho]')];return rows.findIndex(x=>x.dataset.tvamwho===who)}
function tvAmFocusAfter(idx){
  const el=$('#tvprof');if(!el)return;
  const rows=[...el.querySelectorAll('[data-tvamwho]')];
  const b=(idx>=0&&(rows[Math.min(idx,rows.length-1)]||rows[idx-1]))||rows[0]||el.querySelector('[data-tvamsearch]');
  if(b)try{b.focus({preventScroll:true})}catch(e){}
}
function tvAmState(u){
  if(u===fbUser.uid)return'C\'est toi';
  if(friendIds.includes(u))return'✓ Ami';
  if(reqOut.includes(u))return'Demande envoyée';
  if(reqIn.includes(u))return'Accepter';
  return'Ajouter';
}
function tvAmRight(){
  if(!tvProf.who)return '<div class="tvs-colhead">Choisis un ami à gauche.</div>';
  const i=tvProf.who.indexOf(':'),k=tvProf.who.slice(0,i),u=tvProf.who.slice(i+1);
  if(!tvProf.choices)return '';
  const name=tvAmName(u);
  const items=k==='in'?[['acc:'+u,'Accepter'],['ref:'+u,'Refuser']]:[['open:'+u,'Ses chansons'],['rm:'+u,'Retirer']];
  return '<div class="tvs-colhead">'+(k==='in'?'Demande de ':'')+esc(name)+'</div><div class="tvs-choices">'+items.map(([v,l])=>'<button class="crow" type="button" data-tvampick="'+esc(v)+'"><span class="chk" aria-hidden="true"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>'+esc(l)+'</button>').join('')+'</div>';
}
function renderTvProf(force){
  const el=$('#tvprof');if(!el||!tvProf.open)return;
  const activeBefore=document.activeElement,activeInside=!!(activeBefore&&el.contains(activeBefore));
  const ytListBefore=tvProf.kind==='yt'?el.querySelector('.tvyt-list'):null,ytScrollTop=ytListBefore?ytListBefore.scrollTop:0;
  if(tvProf.kind==='yt'&&activeInside){const k=tvYtKeyOf(activeBefore);if(k)tvProf.ytFocus=k}
  const externalFocus=!!(tvProf.kind==='yt'&&activeBefore&&activeBefore!==document.body&&activeBefore!==document.documentElement&&!activeInside);
  const logo=$('header.top .brand h1 svg.logo'),logoSVG=logo?logo.outerHTML:'';
  let left='',right='',foot='',title='Profil',editRestore=null;
  if(tvProf.kind==='login'){
    const inApp=/KararouletteApp/.test(navigator.userAgent),g=inApp?!!nativeGoogle():canSync,rows=[];
    if(g)rows.push(['google','Continuer avec Google','play']);
    rows.push(['email','Se connecter par e-mail','envelope']);
    left='<div class="tvs-list">'+rows.map(([k,lab,ico])=>'<button class="lrow" type="button" data-tvproflogin="'+k+'"><svg class="ic" aria-hidden="true"><use href="#i-'+ico+'"></use></svg><span class="ltxt">'+lab+'</span></button>').join('')+'</div>';
    right='<div class="tvs-colhead">'+(g?'Utilise le compte Google de la télé, ou tape ton e-mail.':'Tape ton e-mail.')+'</div>';
  }else if(tvProf.kind==='amis'){
    title='Amis';
    const byName=(a,b)=>tvAmName(a).localeCompare(tvAmName(b),'fr');
    let rows='';
    if(tvProf.amRes!==null){
      rows=tvProf.amRes.map(u=>'<button class="lrow" type="button" data-tvamres="'+esc(u)+'">'+avatarHTML(people[u]||{},'av32')+'<span class="ltxt">'+esc(tvAmName(u))+'</span><span class="lval">'+esc(tvAmState(u))+'<svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg></span></button>').join('');
      if(!rows)rows='<div class="tvs-colhead">Personne avec ce pseudo.</div>';
      right='<div class="tvs-colhead">Chercher un ami</div>';
    }else{
      rows=reqIn.slice().sort(byName).map(u=>'<button class="lrow" type="button" data-tvamwho="in:'+esc(u)+'">'+avatarHTML(people[u]||{},'av32')+'<span class="ltxt">'+esc(tvAmName(u))+'</span><span class="lval">demande reçue<svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg></span></button>').join('')
        +friendIds.slice().sort(byName).map(u=>'<button class="lrow" type="button" data-tvamwho="fr:'+esc(u)+'">'+avatarHTML(people[u]||{},'av32')+'<span class="ltxt">'+esc(tvAmName(u))+'</span><span class="lval"><svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg></span></button>').join('')
        +'<button class="lrow" type="button" data-tvamsearch><svg class="ic" aria-hidden="true"><use href="#i-magnifying-glass"></use></svg><span class="ltxt">Chercher un ami</span><span class="lval"><svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg></span></button>';
      right=tvProf.choices?tvAmRight():(reqIn.length||friendIds.length?'':'<div class="tvs-colhead">Pas encore d\'amis. Cherche un pseudo pour envoyer une demande.</div>');
    }
    left='<div class="tvs-list">'+rows+'</div><input type="search" id="tvam-q" class="sr" tabindex="-1" value="'+esc(tvProf.amQ)+'" autocomplete="off" autocapitalize="off" spellcheck="false">';
  }else if(tvProf.kind==='friend'){
    const p=people[tvProf.fuid]||{},name=tvAmName(tvProf.fuid);title='Chansons de '+name;
    const fhead='<div class="tvfhead"><span class="pill has-av">'+avatarHTML(p,'av32')+esc(name)+'</span></div>';
    if(tvProf.fdata===null)left=fhead+'<p class="tvf-msg">'+esc(tvProf.fmsg||'Je charge ses chansons…')+'</p>';
    else if(!tvProf.fdata.length)left=fhead+'<p class="tvf-msg">'+esc(tvProf.fmsg||'Pas encore de chansons.')+'</p>';
    else left=fhead+'<div class="tvfriend">'+tvProf.fdata.map((s,i)=>{
      const cover=pic({title:s.title,art:safeImg(s.art)}),txt='<span class="tr-txt"><span class="tvf-t">'+esc(s.title)+'</span><span class="tvf-a">'+esc(s.artist||'')+'</span></span>';
      return inCatalogue(s.title,s.artist)
        ?'<div class="tvfrow">'+cover+txt+'<span class="pill soft"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg>Déjà là</span></div>'
        :'<button class="tvfrow" type="button" data-tvfadd="'+i+'">'+cover+txt+'<span class="pill"><svg class="ic" aria-hidden="true"><use href="#i-plus"></use></svg>Ajouter</span></button>';
    }).join('')+'</div>';
    foot='<span></span><button class="btn btn-quiet-danger" type="button" data-tvfriendback>Retour</button>';
  }else if(tvProf.kind==='edit'){
    title=profEdit&&profEdit.first?'Bienvenue !':'Modifier le profil';
    const e=profEdit||{};
    const oldChk=$('#p-check'),oldMsg=$('#p-msg'),chkH=oldChk?oldChk.innerHTML:'',chkC=oldChk?oldChk.className:'',msgH=oldMsg?oldMsg.innerHTML:'';
    const fondE=e.fond||(AV[e.avatar]&&AV[e.avatar].color)||'magenta';
    const avName=e.photo?'Photo':(AV[e.avatar]?AV[e.avatar].name:'—');
    const fondName=AVS.colors[e.fond]?AVS.colors[e.fond].name:'—';
    const erow=(k,ico,lab,val)=>'<button class="lrow" type="button" data-tvpropeditrow="'+k+'"><svg class="ic" aria-hidden="true"><use href="#i-'+ico+'"></use></svg><span class="ltxt">'+lab+'</span>'+(val!==undefined?'<span class="lval">'+esc(val)+'</span>':'')+'</button>';
    left='<div class="tvp-edit-left"><div class="tvp-preview"><span class="tvp-av tvp-av88">'+avatarHTML({avatar:e.avatar,fond:e.fond,photo:e.photo,pseudo:e.pseudo||'?'},'av88')+'</span><b class="tvp-name">'+esc(e.pseudo||'')+'</b></div>'
      +'<div class="tvs-list tvp-editrows">'
      +erow('pseudo','user-circle','Pseudo',e.pseudo||'')
      +erow('avatar','smiley-wink','Avatar',avName)
      +erow('fond','squares-four','Couleur du fond',fondName)
      +(e.photo?erow('photo','trash','Retirer la photo'):'')
      +'</div>'
      +'<p class="pcheck" id="p-check" role="status" aria-live="polite">'+profNote('3 à 20 caractères : lettres sans accent, chiffres, point, tiret ou tiret bas.','info')+'</p>'
      +'<p class="msg prof-msg" id="p-msg" role="status"></p>'
      +'<input type="text" id="p-pseudo" class="sr" tabindex="-1" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" readonly value="'+esc(e.pseudo||'')+'">'
      +'</div>';
    if(tvProf.editRow==='avatar'){
      right='<div class="tvs-colhead">Avatar</div><div class="tvp-avgrid" role="group" aria-label="Avatar">'+Object.entries(AV).map(([id,a])=>'<button class="tvp-avcell" type="button" data-tvpeditav="'+esc(id)+'" aria-pressed="'+(!e.photo&&e.avatar===id)+'" aria-label="'+esc(a.name)+'">'+avatarHTML({avatar:id,fond:e.fond||a.color},'av64')+'</button>').join('')+'</div>';
    }else if(tvProf.editRow==='fond'){
      right='<div class="tvs-colhead">Couleur du fond</div><div class="tvp-colgrid" role="group" aria-label="Couleur du fond">'+Object.entries(AVS.colors).map(([k,c])=>'<button class="tvp-colcell" type="button" data-tvpeditfond="'+esc(k)+'" aria-pressed="'+(!e.photo&&fondE===k)+'" aria-label="'+esc(c.name)+'"><span class="coldot" style="background:linear-gradient(135deg,'+esc(c.c1)+','+esc(c.c2)+')"></span></button>').join('')+'</div>';
    }else if(tvProf.editRow==='pseudo'){
      right='<div class="tvs-colhead">Pseudo</div><p class="tvp-hint">Appuie sur OK pour écrire ton pseudo avec la télécommande.</p>';
    }else if(tvProf.editRow==='photo'){
      right='<div class="tvs-colhead">Photo</div><p class="tvp-hint">Appuie sur OK pour retirer la photo.</p>';
    }
    foot='<button class="btn main" type="button" data-tvpeditsave>'+(e.first?'C\'est parti':'Enregistrer')+'</button><button class="btn-link tvp-cancel" type="button" data-tvpeditcancel>'+(e.first?'Plus tard':'Annuler')+'</button>';
    editRestore={chkH,chkC,msgH};
  }else if(tvProf.kind==='yt'){
    title='Importer une playlist YouTube';
    const hasList=Array.isArray(ytPls)&&ytPls.length>0;
    const login=hasList?'':'<button class="crow tvyt-row" type="button" data-tvytkey="login">'+ic('sign-in')+'<span class="crow-lab tvyt-name">Autoriser l\'accès à YouTube</span></button>';
    const rows=hasList?ytPls.map((p,i)=>{
      const state=p.done?'Importée':ytPlCountText(p);
      return '<button class="crow tvyt-row'+(p.done?' done':'')+'" type="button" data-tvytkey="pl:'+i+'"'+(p.done?' aria-pressed="true"':'')+'>'+ytCoverHTML(p,false)+'<span class="crow-lab tvyt-name">'+esc(p.name)+'</span><span class="tvyt-n">'+esc(state)+'</span></button>';
    }).join(''):'';
    const saved=ytSaved.length?'<div class="tvyt-sec">Playlists importées</div>'+ytSaved.map(p=>'<button class="crow tvyt-row" type="button" data-tvytkey="up:'+esc(String(p.id))+'">'+ic('arrow-clockwise')+'<span class="crow-lab tvyt-name">'+esc(p.name)+'</span><span class="tvyt-n">Mettre à jour</span></button>').join('')+(ytSaved.length>1?'<button class="crow tvyt-row" type="button" data-tvytkey="up:all">'+ic('arrow-clockwise')+'<span class="crow-lab tvyt-name">Tout mettre à jour</span></button>':''):'';
    left='<div class="tvs-list tvyt-list">'+login+rows+saved+'</div>';
    right=tvYtPreview()+(hasList?'':'<p class="tvp-hint tvyt-help">Google te demande ton accord pour lire tes playlists. Cet accord dure environ une heure, ensuite il te sera redemandé.</p>')+'<p class="msg tvyt-msg" role="status">'+esc(tvProf.ytMsg||'')+'</p>'
      +'<p class="tvyt-credit">L\'appli lit seulement tes playlists, elle ne change rien sur YouTube.</p>';
    foot='<span></span><button class="btn" type="button" data-tvytback>Retour</button>';
  }else{
    const rows=tvProfRows();if(!rows.includes(tvProf.row))tvProf.row=rows[0];
    left='<div class="tvs-list">'+rows.map(k=>'<button class="lrow" type="button" data-tvprofrow="'+k+'"><svg class="ic" aria-hidden="true"><use href="#i-'+TVP_IC[k]+'"></use></svg><span class="ltxt">'+TVP_LAB[k]+'</span><span class="lval">'+esc(tvProfRowVal(k))+(tvProfCaret(k)?'<svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg>':'')+'</span></button>').join('')+'</div>';
    if(tvProf.row==='jeu'&&tvProf.choices)right='<div class="tvs-colhead">Réglages du jeu</div>'+tvJeuHTML();
    else right=tvProfCard(tvProf.row);
    foot='<span></span>'+(fbUser?'<button class="btn btn-quiet-danger" type="button" data-tvplogout>Se déconnecter</button>':'');
  }
  const full=!!tvProfFull();
  const rootClass='tvset tvprof'+(full?' tvprof-full':' tvprof-page')+(tvProf.kind==='edit'?' tvprof-edit':tvProf.kind==='yt'?' tvyt':'');
  el.className=rootClass;
  const head=full
    ?'<header class="topbar"><span class="tvset-logo">'+logoSVG+'</span><h2 class="tvset-title">'+esc(title)+'</h2></header>'
    :'<div class="tvp-pagehead"><h2 class="tvhead-t tvprof-title">'+esc(title)+'</h2></div>';
  const body=tvProf.kind==='friend'?'<div class="tvs-body tvfbody"><div class="tvs-left">'+left+'</div></div>':'<div class="tvs-body"><div class="tvs-left">'+left+'</div><div class="tvs-right">'+right+'</div></div>';
  el.innerHTML=head+body+(foot?'<div class="tvs-foot">'+foot+'</div>':'');
  if(editRestore){
    if(editRestore.chkH){const c=$('#p-check');if(c){c.innerHTML=editRestore.chkH;c.className=editRestore.chkC}}
    if(editRestore.msgH){const m=$('#p-msg');if(m)m.innerHTML=editRestore.msgH}
  }
  tvProfInert(true);
  if(tvProf.kind==='yt'){const list=el.querySelector('.tvyt-list');if(list)list.scrollTop=ytScrollTop}
  if(tvProf.kind==='yt'&&externalFocus&&!force)return;
  tvProfFocus(force);
  if(tvProf.kind==='yt'){
    const list=el.querySelector('.tvyt-list'),a=document.activeElement;
    if(list&&a&&list.contains(a))try{a.scrollIntoView({block:'nearest'})}catch(e){}
  }
}
function openTvProf(){
  tvProf.open=true;tvProf.kind='main';tvProf.row=fbUser?'profil':'compte';tvProf.choices=false;tvProf.who='';tvProf.fuid='';tvProf.fdata=null;tvProf.fmsg='';tvProf.amRes=null;tvProf.amQ='';tvProf.editRow='pseudo';tvProf.editGrid=false;tvProf.gridFocus='';tvProf.ytFocus='';tvProf.ytMsg='';
  const el=$('#tvprof');if(!el)return;el.hidden=false;el.className='tvset tvprof';tvProfInert(true);renderTvProf(true);
}
function closeTvProf(){
  tvProf.open=false;tvProf.choices=false;tvProf.kind='main';
  const el=$('#tvprof');if(el){el.hidden=true;el.innerHTML='';}
  tvProfInert(false);
}
let tvDevTaps=0,tvDevT=null;
function tvVerTap(){
  if(devOn)return false;
  clearTimeout(tvDevT);tvDevT=setTimeout(()=>{tvDevTaps=0},2000);tvDevTaps++;
  if(tvDevTaps>=7){
    tvDevTaps=0;clearTimeout(tvDevT);enableDev();tvProf.row='jeu';tvProf.choices=true;renderTvProf(true);return true;
  }
  return false;
}
function tvEditAvPick(id){
  if(!profEdit)return;
  profEdit.avatar=id;profEdit.photo='';tvProf.gridFocus=id;renderTvProf(true);
}
function tvEditFondPick(k){
  if(!profEdit)return;
  profEdit.fond=k;profEdit.photo='';if(!profEdit.avatar)profEdit.avatar=Object.keys(AV)[0];tvProf.gridFocus=k;renderTvProf(true);
}
function tvProfRowOpen(k){
  tvProf.row=k;
  if(k==='apropos'){
    if(tvVerTap())return;
    if(fbUser){const b=$('#tvprof [data-tvprofpick="sync"]');if(b)try{b.focus({preventScroll:true})}catch(e){}}
    return;
  }
  if(k==='donnees'){
    if(!ytImpAvailable())return;
    tvProf.kind='yt';tvProf.ytMsg='';tvProf.ytFocus=Array.isArray(ytPls)&&ytPls.length?'pl:0':'login';
    renderTvProf(true);return;
  }
  if(k==='profil'){openProfile(false);return}
  if(k==='compte'&&!fbUser){if(canSync){tvProf.kind='login';tvProf.choices=false;renderTvProf(true)}return}
  if(k==='amis'){tvProf.kind='amis';tvProf.choices=false;tvProf.who='';tvProf.amRes=null;tvProf.amQ='';renderTvProf(true);return}
  if(k==='jeu'&&devOn){tvProf.choices=true;renderTvProf(true);return}
}
function tvProfBack(){
  if(!tvProf.open)return false;
  if(tvProf.kind==='edit'){
    if(tvProf.editGrid){tvProf.editGrid=false;renderTvProf(true);return true}
    if(profEdit&&profEdit.first){closeTvProf();return true}
    tvProf.kind='main';tvProf.row=fbUser?'profil':'compte';tvProf.choices=false;tvProf.editGrid=false;tvProf.editRow='pseudo';renderTvProf(true);return true;
  }
  if(tvProf.kind==='friend'){tvProf.kind='amis';tvProf.choices=false;tvProf.fuid='';tvProf.fdata=null;tvProf.fmsg='';renderTvProf(true);return true}
  if(tvProf.kind==='yt'){tvProf.kind='main';tvProf.row='donnees';tvProf.ytFocus='';tvProf.ytMsg='';renderTvProf(true);return true}
  if(tvProf.kind==='amis'){
    if(tvProf.choices){tvProf.choices=false;renderTvProf(true);return true}
    if(tvProf.amRes!==null){tvProf.amRes=null;tvProf.amQ='';renderTvProf(true);return true}
    tvProf.kind='main';tvProf.row='amis';tvProf.choices=false;renderTvProf(true);return true;
  }
  if(tvProf.kind==='login'){tvProf.kind='main';tvProf.row=fbUser?'profil':'compte';tvProf.choices=false;renderTvProf(true);return true}
  if(tvProf.choices&&tvProf.row==='jeu'){tvProf.choices=false;renderTvProf(true);return true}
  const a=document.activeElement;
  if(a&&a.dataset&&a.dataset.tvprofpick!==undefined){const r=$('#tvprof [data-tvprofrow="'+tvProf.row+'"]');if(r)try{r.focus({preventScroll:true})}catch(e){};return true}
  closeTvProf();setView('tirage');return true;
}
function openTvFriend(uid){
  if(!fbUser&&!people[uid])return;
  catKeys=null;
  tvProf.open=true;tvProf.kind='friend';tvProf.fuid=uid;tvProf.fdata=null;tvProf.fmsg='';tvProf.choices=false;
  const el=$('#tvprof');if(!el)return;el.hidden=false;tvProfInert(true);renderTvProf(true);
  if(!fbUser){tvProf.fdata=[];renderTvProf(true);return}
  withTimeout(fb.getDoc(fb.doc(fb.db,'catalogues',uid)),20000).then(s=>{
    if(!tvProf.open||tvProf.kind!=='friend'||tvProf.fuid!==uid)return;
    catKeys=null;
    tvProf.fdata=Object.values(cleanServer(s.data()||{})).sort((a,b)=>a.title.localeCompare(b.title,'fr'));
    renderTvProf(true);
  }).catch(e=>{
    if(!tvProf.open||tvProf.kind!=='friend'||tvProf.fuid!==uid)return;
    tvProf.fdata=[];tvProf.fmsg='Ses chansons sont inaccessibles pour l\'instant'+errCode(e)+'.';renderTvProf(true);
  });
}
function tvBorrow(i){
  const s=tvProf.fdata&&tvProf.fdata[i];if(!s||inCatalogue(s.title,s.artist))return;
  const el=$('#tvprof'),sc0=el?el.querySelector('.tvfbody .tvs-left'):null,top=sc0?sc0.scrollTop:0;
  const nid=addSuggestion({title:s.title,artist:s.artist||'',year:s.year,style:s.style,lang:s.lang,langAuto:s.langAuto,mood:s.mood,art:safeImg(s.art)});
  if(/^https:\/\//.test(s.link||''))put(nid,{...songs[nid],link:s.link});
  catKeys=null;renderTvProf(true);
  const sc=el?el.querySelector('.tvfbody .tvs-left'):null;if(sc)sc.scrollTop=top;
  if(el){
    const adds=[...el.querySelectorAll('[data-tvfadd]')];
    const b=adds.find(x=>+x.dataset.tvfadd>i)||adds[adds.length-1]||el.querySelector('[data-tvfriendback]');
    if(b)try{b.focus({preventScroll:true})}catch(e){}
  }
  showToast('Ajoutée à mes chansons','Modifier',()=>openTvFiche(nid),true);
}
let tvAmTimer=null;
function tvAmSearch(){
  clearTimeout(tvAmTimer);
  const inp=$('#tvam-q');if(!inp||!fbUser)return;
  const q=inp.value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,'');tvProf.amQ=q;
  if(q.length<2){tvProf.amRes=[];tvProf.choices=false;renderTvProf(true);return}
  tvAmTimer=setTimeout(async()=>{
    try{
      const ids=await friendSearch(q);
      if(!tvProf.open||tvProf.kind!=='amis')return;
      if(!$('#tvam-q')||$('#tvam-q').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,'')!==q)return;
      tvProf.amRes=ids;tvProf.choices=false;renderTvProf(true);
    }catch(e){if(tvProf.open&&tvProf.kind==='amis'){tvProf.amRes=[];renderTvProf(true)}}
  },350);
}
function tvAmResPick(uid){
  accRun(async()=>{
    try{
      if(friendIds.includes(uid)){openTvFriend(uid);return}
      if(reqIn.includes(uid)){await acceptFriend(uid);renderTvProf(true);return}
      if(reqOut.includes(uid))return;
      await addFriend(uid);renderTvProf(true);
    }catch(err){showSync('Impossible pour l\'instant'+errCode(err)+'.')}
  });
}
function tvProfPick(v){
  if(v==='edit'){openProfile(false);return}
  if(v==='sync'){accRun(async()=>{showSync('Synchronisation…');await pullNow();await syncNow();renderTvProf()});return}
  if(v==='resend'){accRun(async()=>{await fb.sendEmailVerification(fbUser);showSync('E-mail de confirmation renvoyé.');renderTvProf()});return}
  if(v.indexOf('acc:')===0||v.indexOf('ref:')===0){
    const k=v.slice(0,v.indexOf(':')),u=v.slice(v.indexOf(':')+1),idx=tvAmRowIndex('in:'+u);
    accRun(async()=>{
      let ok=true;
      try{if(k==='acc')await acceptFriend(u);else await dropRequest(u,fbUser.uid)}
      catch(err){ok=false;showSync('Impossible pour l\'instant'+errCode(err)+'.')}
      if(ok){tvProf.choices=false;tvProf.who='';renderTvProf(true);tvAmFocusAfter(idx)}
      else renderTvProf(true);
    });
    return;
  }
  if(v.indexOf('open:')===0){openTvFriend(v.slice(5));return}
  if(v.indexOf('rm:')===0){unfriend(v.slice(3));return}
}
$('#tvprof').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!tvProf.open)return;
  if(tvProf.kind==='yt'){
    if(t.hasAttribute('data-tvytback')){tvProfBack();return}
    if(t.dataset.tvytkey!==undefined){tvYtPick(t.dataset.tvytkey);return}
    return;
  }
  if(t.dataset.tvproflogin==='google'){$('#acc-google').click();return}
  if(t.dataset.tvproflogin==='email'){if(tvOpenSaisie)tvOpenSaisie($('#acc-email'));return}
  if(tvProf.kind==='edit'){
    if(t.dataset.tvpropeditrow){
      const k=t.dataset.tvpropeditrow;
      tvProf.editRow=k;tvProf.editGrid=false;
      if(k==='pseudo'){renderTvProf(true);if(tvOpenSaisie)tvOpenSaisie($('#p-pseudo'));return}
      if(k==='avatar'||k==='fond'){tvProf.editGrid=k;tvProf.gridFocus=k==='avatar'?(profEdit.avatar||''):(profEdit.fond||'');renderTvProf(true);return}
      if(k==='photo'){profEdit.photo='';profEdit.avatar=profEdit.avatar||Object.keys(AV)[0];renderTvProf(true);return}
      return;
    }
    if(t.dataset.tvpeditav){tvEditAvPick(t.dataset.tvpeditav);return}
    if(t.dataset.tvpeditfond){tvEditFondPick(t.dataset.tvpeditfond);return}
    if(t.hasAttribute('data-tvpeditsave')){accRun(saveProfile);return}
    if(t.hasAttribute('data-tvpeditcancel')){tvProf.editGrid=false;tvProfBack();return}
    return;
  }
  if(t.dataset.gcstep){const p=t.dataset.gcstep.split(':');tvJeuStep(p[0],+p[1]||0);return}
  if(t.dataset.gctoggle==='suite'){jeuCfg.suite=!jeuCfg.suite;jeuSave();renderJeuCfg();showJeuMsg('Réglage enregistré sur cet appareil.');return}
  if(t.hasAttribute('data-gcreset')){jeuReset();renderJeuCfg();showJeuMsg('Valeurs par défaut revenues.');return}
  if(t.dataset.tvprofrow){tvProfRowOpen(t.dataset.tvprofrow);return}
  if(t.dataset.tvprofpick!==undefined){tvProfPick(t.dataset.tvprofpick);return}
  if(t.dataset.tvamwho!==undefined){tvProf.who=t.dataset.tvamwho;tvProf.choices=true;renderTvProf(true);return}
  if(t.hasAttribute('data-tvamsearch')){if(tvOpenSaisie)tvOpenSaisie($('#tvam-q'));return}
  if(t.dataset.tvamres!==undefined){tvAmResPick(t.dataset.tvamres);return}
  if(t.dataset.tvampick!==undefined){tvProfPick(t.dataset.tvampick);return}
  if(t.dataset.tvfadd!==undefined){tvBorrow(+t.dataset.tvfadd);return}
  if(t.hasAttribute('data-tvfriendback')){tvProfBack();return}
  if(t.hasAttribute('data-tvplogout')){accSignOut();return}
});
$('#tvprof').addEventListener('input',e=>{
  if(e.target.id==='p-pseudo'&&profEdit&&tvProf.open&&tvProf.kind==='edit'){
    profEdit.pseudo=e.target.value;
    const pv=$('#tvprof .tvp-preview .tvp-name');if(pv)pv.textContent=e.target.value;
    const rv=$('#tvprof [data-tvpropeditrow="pseudo"] .lval');if(rv)rv.textContent=e.target.value;
    clearTimeout(pseudoTimer);setProfCheck('Vérification…','info');pseudoTimer=setTimeout(checkPseudo,400);
    setTimeout(()=>{if(tvProf.open&&tvProf.kind==='edit'){const r=$('#tvprof [data-tvpropeditrow="pseudo"]');if(r)try{r.focus({preventScroll:true})}catch(x){}}},0);
  }
});
$('#tvprof').addEventListener('change',e=>{
  if(e.target.id==='tvam-q'){tvAmSearch();return}
  const k=e.target.dataset&&e.target.dataset.gckey;
  if(k&&(k in jeuCfg)){
    const raw=String(e.target.value).trim(),v=raw===''?NaN:Math.floor(+raw);
    if(!isFinite(v)||v<0){e.target.value=String(jeuCfg[k]);showJeuMsg('Entre un nombre (0 = jamais).');return}
    jeuCfg[k]=Math.min(99,v);jeuSave();renderJeuCfg();showJeuMsg('Réglage enregistré sur cet appareil.');
  }
});
$('#tvprof').addEventListener('keydown',e=>{
  if(!tvProf.open)return;
  const el=$('#tvprof'),a=document.activeElement;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();tvProfBack();return}
  // ▲ depuis la première ligne de la liste remonte sur l'onglet Profil (#113)
  if(e.key==='ArrowUp'&&el.classList.contains('tvprof-page')){
    const lst=a&&a.closest&&a.closest('.tvs-list');
    const inChoices=(tvProf.kind==='amis'&&tvProf.choices)||(tvProf.kind==='main'&&tvProf.choices&&tvProf.row==='jeu')||tvProf.editGrid;
    if(lst&&!inChoices&&a===lst.querySelector('button:not([disabled])')){
      e.preventDefault();e.stopPropagation();const tab=$('#t-profil');if(tab)try{tab.focus({preventScroll:true})}catch(x){}return;
    }
  }
  const isRow=!!(a&&a.dataset&&a.dataset.tvprofrow!==undefined),isPick=!!(a&&a.dataset&&a.dataset.tvprofpick!==undefined),isLogin=!!(a&&a.dataset&&a.dataset.tvproflogin!==undefined);
  const ok=e.key==='Enter'||e.key===' '||e.keyCode===23,dirKey=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
  if(tvProf.kind==='login'){
    if(dirKey){e.preventDefault();e.stopPropagation();const cs=[...el.querySelectorAll('[data-tvproflogin]')];if(!cs.length)return;let i=cs.indexOf(a)+dirKey;if(i<0)i=cs.length-1;if(i>=cs.length)i=0;try{cs[i].focus({preventScroll:true})}catch(x){}return}
    if(ok){e.preventDefault();e.stopPropagation();if(isLogin)a.click();return}
    return;
  }
  if(tvProf.kind==='edit'){
    if(tvProf.editGrid){
      const attr=tvProf.editGrid==='avatar'?'data-tvpeditav':'data-tvpeditfond',cols=tvProf.editGrid==='avatar'?5:4;
      const cells=[...el.querySelectorAll('['+attr+']')].filter(b=>b.offsetParent!==null);
      if(!cells.length)return;
      const idx=cells.indexOf(a);
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();e.stopPropagation();
        let i=idx<0?0:idx;
        if(e.key==='ArrowRight')i=(i+1)%cells.length;
        else if(e.key==='ArrowLeft')i=(i-1+cells.length)%cells.length;
        else if(e.key==='ArrowDown')i=(i+cols)%cells.length;
        else i=(i-cols+cells.length*2)%cells.length;
        tvProf.gridFocus=cells[i].dataset.tvpeditav!==undefined?cells[i].dataset.tvpeditav:cells[i].dataset.tvpeditfond;
        try{cells[i].focus({preventScroll:true});cells[i].scrollIntoView({block:'nearest'})}catch(x){}
        return;
      }
      if(ok){
        e.preventDefault();e.stopPropagation();
        if(a&&a.dataset&&a.dataset.tvpeditav!==undefined)tvEditAvPick(a.dataset.tvpeditav);
        else if(a&&a.dataset&&a.dataset.tvpeditfond!==undefined)tvEditFondPick(a.dataset.tvpeditfond);
        return;
      }
      return;
    }
    if(dirKey){
      e.preventDefault();e.stopPropagation();
      const bs=[...el.querySelectorAll('[data-tvpropeditrow], .tvs-foot button')].filter(b=>b.offsetParent!==null);
      if(!bs.length)return;
      let i=bs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+bs.length)%bs.length;
      const b=bs[i];
      if(b.dataset.tvpropeditrow!==undefined){tvProf.editRow=b.dataset.tvpropeditrow;tvProf.editGrid=false;renderTvProf(true)}
      else try{b.focus({preventScroll:true})}catch(x){}
      return;
    }
    if(e.key==='ArrowRight'&&a&&a.dataset&&a.dataset.tvpropeditrow!==undefined){
      e.preventDefault();e.stopPropagation();
      const k=a.dataset.tvpropeditrow;tvProf.editRow=k;
      if(k==='pseudo'){renderTvProf(true);if(tvOpenSaisie)tvOpenSaisie($('#p-pseudo'));return}
      if(k==='avatar'||k==='fond'){tvProf.editGrid=k;tvProf.gridFocus=k==='avatar'?(profEdit.avatar||''):(profEdit.fond||'');renderTvProf(true);return}
      if(k==='photo'){profEdit.photo='';profEdit.avatar=profEdit.avatar||Object.keys(AV)[0];renderTvProf(true);return}
      return;
    }
    if(ok){
      e.preventDefault();e.stopPropagation();
      if(a&&a.dataset&&a.dataset.tvpropeditrow!==undefined){
        const k=a.dataset.tvpropeditrow;tvProf.editRow=k;
        if(k==='pseudo'){renderTvProf(true);if(tvOpenSaisie)tvOpenSaisie($('#p-pseudo'));return}
        if(k==='avatar'||k==='fond'){tvProf.editGrid=k;tvProf.gridFocus=k==='avatar'?(profEdit.avatar||''):(profEdit.fond||'');renderTvProf(true);return}
        if(k==='photo'){profEdit.photo='';profEdit.avatar=profEdit.avatar||Object.keys(AV)[0];renderTvProf(true);return}
        return;
      }
      if(a&&a.tagName==='BUTTON')a.click();
      return;
    }
    return;
  }
  if(tvProf.kind==='amis'){
    const isWho=!!(a&&a.dataset&&a.dataset.tvamwho!==undefined),isAmPick=!!(a&&a.dataset&&a.dataset.tvampick!==undefined),isRes=!!(a&&a.dataset&&a.dataset.tvamres!==undefined),isSearch=!!(a&&a.hasAttribute&&a.hasAttribute('data-tvamsearch'));
    if(e.key==='ArrowRight'&&(isWho||isRes)){e.preventDefault();e.stopPropagation();if(isWho){tvProf.who=a.dataset.tvamwho;tvProf.choices=true;renderTvProf(true)}else a.click();return}
    if(e.key==='ArrowLeft'&&(isAmPick||tvProf.choices)){e.preventDefault();e.stopPropagation();tvProf.choices=false;renderTvProf(true);return}
    if(dirKey){
      e.preventDefault();e.stopPropagation();
      const sel=tvProf.choices?'[data-tvampick]':tvProf.amRes!==null?'[data-tvamres]':'[data-tvamwho], [data-tvamsearch]';
      const cs=[...el.querySelectorAll(sel)];if(!cs.length)return;let i=cs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+cs.length)%cs.length;try{cs[i].focus({preventScroll:true})}catch(x){}return;
    }
    if(ok){
      e.preventDefault();e.stopPropagation();if(!a)return;
      if(isAmPick){tvProfPick(a.dataset.tvampick);return}
      if(isWho){tvProf.who=a.dataset.tvamwho;tvProf.choices=true;renderTvProf(true);return}
      if(isRes){a.click();return}
      if(isSearch){a.click();return}
      if(a.tagName==='BUTTON')a.click();
    }
    return;
  }
  if(tvProf.kind==='friend'){
    if(dirKey){
      e.preventDefault();e.stopPropagation();const cs=[...el.querySelectorAll('[data-tvfadd], [data-tvfriendback]')];if(!cs.length)return;let i=cs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+cs.length)%cs.length;try{cs[i].focus({preventScroll:true})}catch(x){}return;
    }
    if(ok){e.preventDefault();e.stopPropagation();if(a&&((a.dataset&&a.dataset.tvfadd!==undefined)||a.hasAttribute&&a.hasAttribute('data-tvfriendback')))a.click();return}
    return;
  }
  if(tvProf.kind==='yt'){
    if(dirKey){
      e.preventDefault();e.stopPropagation();
      const cs=[...el.querySelectorAll('[data-tvytkey], .tvs-foot button')].filter(b=>b.offsetParent!==null&&!b.disabled);
      if(!cs.length)return;
      let i=cs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+cs.length)%cs.length;
      const b=cs[i],k=tvYtKeyOf(b);
      try{b.focus({preventScroll:true})}catch(x){}
      if(k)tvProf.ytFocus=k;
      if(b.dataset&&b.dataset.tvytkey!==undefined){renderTvProf();return}
      try{b.scrollIntoView({block:'nearest'})}catch(x){}
      return;
    }
    if(ok){
      e.preventDefault();e.stopPropagation();if(!a)return;
      if(a.hasAttribute('data-tvytback')){tvProfBack();return}
      if(a.dataset&&a.dataset.tvytkey!==undefined){tvProf.ytFocus=a.dataset.tvytkey;tvYtPick(a.dataset.tvytkey);return}
      if(a.tagName==='BUTTON')a.click();
    }
    return;
  }
  if(e.key==='ArrowRight'&&isRow){e.preventDefault();e.stopPropagation();tvProfRowOpen(a.dataset.tvprofrow);return}
  if(e.key==='ArrowLeft'&&isPick){e.preventDefault();e.stopPropagation();const r=el.querySelector('[data-tvprofrow="'+tvProf.row+'"]');if(r)try{r.focus({preventScroll:true})}catch(x){};return}
  if(tvProf.choices&&tvProf.row==='jeu'){
    const fs=[...el.querySelectorAll('.tvjrows button, .tvjrows input')].filter(x=>!x.disabled&&x.offsetParent!==null);
    if(dirKey){
      e.preventDefault();e.stopPropagation();if(!fs.length)return;let i=fs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+fs.length)%fs.length;try{fs[i].focus({preventScroll:true});fs[i].scrollIntoView({block:'nearest'})}catch(x){};return;
    }
    if(ok){
      e.preventDefault();e.stopPropagation();
      if(a&&a.tagName==='INPUT'){if($('#saisie').hidden&&tvOpenSaisie)tvOpenSaisie(a);return}
      if(a&&a.tagName==='BUTTON')a.click();
      return;
    }
    return;
  }
  if(isPick&&(dirKey||e.key==='ArrowRight'||e.key==='ArrowLeft')){
    e.preventDefault();e.stopPropagation();const r=el.querySelector('[data-tvprofrow="'+tvProf.row+'"]');if(r)try{r.focus({preventScroll:true})}catch(x){}
    return;
  }
  if(dirKey){
    e.preventDefault();e.stopPropagation();
    const bs=[...el.querySelectorAll('[data-tvprofrow], .tvs-foot button')].filter(b=>b.offsetParent!==null);if(!bs.length)return;
    let i=bs.indexOf(a);if(i<0)i=dirKey>0?-1:0;i=(i+dirKey+bs.length)%bs.length;
    const b=bs[i];
    if(b.dataset.tvprofrow!==undefined){tvProf.row=b.dataset.tvprofrow;tvProf.choices=false;renderTvProf(true)}
    else try{b.focus({preventScroll:true})}catch(x){}
    return;
  }
  if(ok){
    e.preventDefault();e.stopPropagation();if(!a)return;
    if(isPick){tvProfPick(a.dataset.tvprofpick);return}
    if(isRow){tvProfRowOpen(a.dataset.tvprofrow);return}
    if(a.tagName==='BUTTON')a.click();
  }
});
/* --- Mes chansons sur la télé : fiche et filtres en liste + choix (même modèle que les réglages du tirage) --- */
var tvCat={open:false,kind:'',id:null,row:'mood',choices:false,returnId:'',returnIdx:-1,view:'main',filterFor:'C'};
const TVC_FILTERS=[['mood','Ambiance','#disco-hasard'],['diff','Difficulté','#disco-mic'],['lang','Langue','#i-compass'],['era','Époque','#i-arrow-counter-clockwise'],['style','Style','#i-playlist'],['fav','Favoris seulement','#i-heart'],['tri','Tri','#i-list']];
const TVF_FILTERS=[['diff','Difficulté','#disco-mic'],['lang','Langue','#i-compass'],['era','Époque','#i-arrow-counter-clockwise'],['style','Style','#i-playlist'],['fav','Favoris seulement','#i-heart']];
function tvCatIco(href){return href?'<svg class="ic" aria-hidden="true"><use href="'+href+'"></use></svg>':''}
function tvCatFilterSource(){return tvCat.filterFor==='T'?fT:fC}
function tvCatFilters(){return tvCat.filterFor==='T'?(party&&party.source==='pl'?TVF_FILTERS.filter(x=>x[0]!=='diff'):TVF_FILTERS):TVC_FILTERS}
function tvCatFilterVal(k){
  const F=tvCatFilterSource();
  if(k==='mood')return F.mood&&MOODL[F.mood]?MOODL[F.mood]:'Au hasard';
  if(k==='diff')return F.diff?DIFF[F.diff]:'Toutes';
  if(k==='era')return F.era?eraLabel(F.era==='old'?1960:+F.era):'Toutes';
  if(k==='lang')return !F.lang?'Toutes':F.lang==='none'?'Non précisée':F.lang==='other'?'Autres langues':LANG[F.lang];
  if(k==='style')return F.style||'Tous les styles';
  if(k==='fav')return F.fav?'Oui':'Non';
  if(k==='tri')return ({title:'Titre',artist:'Artiste',recent:'Ajoutées récemment',sung:'Les plus chantées'})[F.sort]||'Titre';
  return '';
}
function tvCatFilterChoices(k){
  const F=tvCatFilterSource(),A=all(),noCount=tvCat.filterFor==='T'&&party&&party.source==='pl',N=n=>noCount?null:n,cnt=f=>{const m={};for(const s of A){const v=f(s);m[v]=(m[v]||0)+1}return m};
  if(k==='mood'){const c=cnt(s=>s.mood||'');return {head:'Ambiance',items:[['','Au hasard',0],['festif','Ça danse',c.festif||0],['energie','Ça envoie',c.energie||0],['doux','Émotion',c.doux||0]].map(([v,l,n])=>({v,label:l,count:v?N(n):null,on:(F.mood||'')===v,ico:moodTvIco(v)}))}}
  if(k==='diff'){const c=cnt(s=>String(s.diff||''));return {head:'Difficulté',items:[['','Toutes',null],['1','Facile',c['1']||0],['2','Moyen',c['2']||0],['3','Difficile',c['3']||0]].map(([v,l,n])=>({v,label:l,count:N(n),on:String(F.diff||'')===v,ico:tvfDmics(+v||0)}))}}
  if(k==='era'){const c=cnt(s=>era(s.year)||'');return {head:'Époque',items:ERAS.map(([v,l])=>({v,label:l,count:v?N(c[v]||0):null,on:(F.era||'')===v}))}}
  if(k==='lang'){const c=cnt(s=>s.lang||'none');return {head:'Langue',items:['',...Object.keys(LANG),'none'].map(v=>{const l=v===''?'Toutes':v==='none'?'Non précisée':v==='other'?'Autres langues':LANG[v];return {v,label:l,count:v===''?null:N(c[v]||0),on:(F.lang||'')===v}})}}
  if(k==='style'){const c=cnt(s=>s.style||'');const st=Object.keys(c).filter(Boolean).sort((a,b)=>c[b]-c[a]||cmp(a,b));return {head:'Style',items:[['','Tous les styles',null]].concat(st.map(x=>[x,x,c[x]])).map(([v,l,n])=>({v,label:l,count:N(n),on:(F.style||'')===v}))}}
  if(k==='fav'){const f=A.filter(s=>s.fav).length;return {head:'Favoris seulement',items:[['0','Non',A.length-f],['1','Oui',f]].map(([v,l,n])=>({v,label:l,count:N(n),on:!!F.fav===(v==='1')}))}}
  return {head:'Tri',items:[['title','Titre'],['artist','Artiste'],['recent','Ajoutées récemment'],['sung','Les plus chantées']].map(([v,l])=>({v,label:l,on:(F.sort||'title')===v}))};
}
function tvCatFicheChoices(k){
  const s=songs[tvCat.id]||{};
  if(k==='lang')return {head:'Langue',items:[['','Deviner']].concat(Object.entries(LANG)).map(([v,l])=>({v,label:l,on:(s.lang||'')===v}))};
  if(k==='style'){const used=[...new Set(all().map(x=>x.style).filter(Boolean))],st=[...STYLES,...used.filter(x=>!STYLES.includes(x))];if(s.style&&!st.includes(s.style))st.push(s.style);return {head:'Style',items:[['','À définir']].concat(st.map(x=>[x,x])).map(([v,l])=>({v,label:l,on:(s.style||'')===v}))}}
  return {head:'',items:[]};
}
function tvCatRowInfo(k){
  const f=tvCatFilters().find(x=>x[0]===k);if(!f)return null;
  return {icon:f[2],label:f[1],val:tvCatFilterVal(k),choices:true};
}
function tvCatFocusEl(el){if(!el)return;try{el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'})}catch(e){}}
function tvCatKey(el){
  if(!el||!el.dataset)return null;
  for(const k of ['fmood','fdiff','ffav','fnokar','tvcatplay','tvcatadv','tvcatadvrow','tvcatdel','tvcatundo','tvcatchoice','tvcatrow'])if(k in el.dataset)return {k,v:el.dataset[k]};
  return null;
}
function tvCatByKey(key){
  if(!key)return null;const el=$('#tvcat');if(!el)return null;
  for(const b of el.querySelectorAll('button'))if(b.dataset&&key.k in b.dataset&&b.dataset[key.k]===key.v)return b;
  return null;
}
function tvCatFocus(keep){
  const el=$('#tvcat');if(!el||!tvCat.open)return;
  const ignoreKeep=keep&&tvCat.choices&&(keep.k==='tvcatrow'||keep.k==='tvcatadvrow');
  let target=keep&&!ignoreKeep?tvCatByKey(keep):null;
  if(!target){
    if(tvCat.kind==='fiche'){
      if(tvCat.choices){const on=el.querySelector('[data-tvcatchoice].on');target=on||el.querySelector('[data-tvcatchoice]')}
      else if(tvCat.view==='adv')target=el.querySelector('[data-tvcatadvrow="lang"]')||el.querySelector('[data-tvcatadvrow]');
      else target=el.querySelector('[data-tvcatplay]');
    }else if(tvCat.choices){const on=el.querySelector('[data-tvcatchoice].on');target=on||el.querySelector('[data-tvcatchoice]')}
    else target=el.querySelector('[data-tvcatrow="'+tvCat.row+'"]')||el.querySelector('[data-tvcatrow]')||el.querySelector('.tvs-foot button');
  }
  tvCatFocusEl(target);
}
function tvCatInert(on){['header.top','nav.tabs','#screen','#tvprof','#tvset'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=!!on})}
function tvfDmics(n){return '<span class="tvf-dmics" aria-hidden="true">'+[0,1,2].map(i=>'<svg class="tvf-dmic'+(i<n?'':' off')+'" viewBox="4 5 56 56"><use href="#disco-mic"></use></svg>').join('')+'</span>'}
function tvCatFicheHTML(s){
  const meta=[s.style||'',s.sung?'Chantée '+s.sung+' fois':''].filter(Boolean);
  const left='<div class="tvf-l"><div class="tvf-cov">'+pic(s)+'</div>'
    +'<div class="tvf-id"><h2 class="tvf-title">'+esc(s.title)+'</h2><p class="tvf-artist">'+esc(s.artist||'Artiste inconnu')+'</p>'+(meta.length?'<p class="tvf-m">'+esc(meta.join(' · '))+'</p>':'')+'</div>'
    +'<div class="tvf-act"><button class="btn main tvf-play" type="button" data-tvcatplay><svg class="ic" aria-hidden="true"><use href="#i-play"></use></svg>Lancer la vidéo</button>'
    +'<button class="btn tvf-heart'+(s.fav?' on':'')+'" type="button" data-ffav aria-pressed="'+!!s.fav+'" aria-label="Favori"><svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg></button></div></div>';
  let right='';
  if(tvCat.view==='adv'&&!tvCat.choices&&devOn){
    const lang=s.lang?(LANG[s.lang]||LANG.other):'Deviner';
    const car='<svg class="ic car" aria-hidden="true"><use href="#i-caret-right"></use></svg>';
    right='<div class="tvf-r"><p class="tvf-cap">Paramètres avancés</p><div class="tvf-rows">'
      +'<button class="tvf-row" type="button" data-tvcatadvrow="lang"><svg class="ic" aria-hidden="true"><use href="#i-list"></use></svg><span class="tvf-lbl">Langue</span><span class="tvf-v">'+esc(lang)+car+'</span></button>'
      +'<button class="tvf-row" type="button" data-tvcatadvrow="style"><svg class="ic" aria-hidden="true"><use href="#i-playlist"></use></svg><span class="tvf-lbl">Style</span><span class="tvf-v">'+esc(s.style||'À définir')+car+'</span></button>'
      +'</div></div>';
  }else if(tvCat.choices){
    const ch=tvCatFicheChoices(tvCat.row);
    right='<div class="tvf-r tvf-r-list"><p class="tvf-cap">'+esc(ch.head)+'</p><div class="tvf-choices">'+ch.items.map(it=>'<button class="crow'+(it.on?' on':'')+'" type="button" data-tvcatchoice="'+esc(it.v)+'"><span class="chk" aria-hidden="true"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>'+esc(it.label)+'</button>').join('')+'</div></div>';
  }else{
    const undo=!!(lastUndo&&$('#toast')&&!$('#toast').hidden);
    right='<div class="tvf-r"><p class="tvf-cap">Ambiance</p><div class="tvf-tiles" role="group" aria-label="Ambiance">'
      +Object.keys(MOODL).map(k=>'<button class="tile" type="button" data-fmood="'+k+'" aria-pressed="'+(s.mood===k)+'">'+moodTvIco(k,'tvf-ico')+'<span>'+MOODL[k]+'</span></button>').join('')
      +'</div><p class="tvf-cap">Difficulté</p><div class="tvf-tiles" role="group" aria-label="Difficulté">'
      +[1,2,3].map(n=>'<button class="tile" type="button" data-fdiff="'+n+'" aria-pressed="'+((+s.diff||2)===n)+'">'+tvfDmics(n)+'<span>'+DIFF[n]+'</span></button>').join('')
      +'</div><div class="tvf-foot">'
      +(devOn?'<button class="btn tvf-small" type="button" data-tvcatadv><svg class="ic" aria-hidden="true"><use href="#i-sliders-horizontal"></use></svg>Paramètres avancés</button>':'')
      +'<button class="btn tvf-small tvf-nokar'+(s.nokar?' on':'')+'" type="button" data-fnokar aria-pressed="'+!!s.nokar+'"><svg class="ic" aria-hidden="true"><use href="#'+(s.nokar?'i-check':'i-square')+'"></use></svg>Exclure du tirage</button>'
      +'<button class="btn tvf-small tvf-del" type="button" data-tvcatdel aria-label="Supprimer cette chanson"><svg class="ic" aria-hidden="true"><use href="#i-trash"></use></svg>Supprimer</button>'
      +(undo?'<button class="btn tvf-small" type="button" data-tvcatundo>Annuler</button>':'')
      +'</div></div>';
  }
  return left+right;
}
function renderTvCat(keep){
  const el=$('#tvcat');if(!el||!tvCat.open)return;
  const fiche=tvCat.kind==='fiche';
  if(fiche&&!songs[tvCat.id]){
    const ret=tvCat.returnId,ridx=tvCat.returnIdx;
    tvCat.open=false;tvCat.choices=false;tvCat.view='main';tvCatInert(false);el.hidden=true;el.innerHTML='';
    if(typeof tvProf!=='undefined'&&tvProf.open){renderTvProf(true);return}
    if(typeof tvSearchActive==='function'&&tvSearchActive()){tvSearchFocusAfterBack(ret,ridx);return}
    const target=[...document.querySelectorAll('#list button[data-id]')].find(b=>b.dataset.id===ret)||$('#list button[data-id]')||$('#empty-state .btn.main');
    if(target)try{target.focus({preventScroll:true})}catch(e){}
    return;
  }
  const prevKey=keep!==undefined?keep:(el.contains(document.activeElement)?tvCatKey(document.activeElement):null);
  if(fiche&&!devOn&&tvCat.view==='adv'){tvCat.view='main';tvCat.choices=false}
  el.className='tvset tvcat '+(fiche?'tvcat-fiche':'tvcat-filt');
  const logo=$('header.top .brand h1 svg.logo'),logoSVG=logo?logo.outerHTML:'';
  let head='',left='',right='',foot='';
  if(fiche){
    const s=songs[tvCat.id];
    el.innerHTML='<div class="tvf">'+tvCatFicheHTML(s)+'</div>';
    tvCatFocus(prevKey);
    return;
  }
  const fRows=tvCatFilters();
  if(!fRows.some(x=>x[0]===tvCat.row))tvCat.row=fRows[0]?fRows[0][0]:'mood';
  left='<div class="tvs-list">'+fRows.map(([k,,icn])=>{const r=tvCatRowInfo(k);return '<button class="lrow" type="button" data-tvcatrow="'+k+'">'+tvCatIco(icn)+'<span class="ltxt">'+r.label+'</span><span class="lval">'+esc(r.val)+'<svg class="ic lcaret" aria-hidden="true"><use href="#i-caret-right"></use></svg></span></button>'}).join('')+'</div>';
  head='<header class="topbar"><span class="tvset-logo">'+logoSVG+'</span><h2 class="tvset-title">'+(tvCat.filterFor==='T'?'Filtres du tirage':'Filtres')+'</h2></header>';
  {const ch=tvCatFilterChoices(tvCat.row);right='<div class="tvs-colhead">'+esc(ch.head)+'</div><div class="tvs-choices">'+ch.items.map(it=>'<button class="crow'+(it.on?' on':'')+'" type="button" data-tvcatchoice="'+esc(it.v)+'"><span class="chk" aria-hidden="true"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg></span>'+(it.ico||'')+'<span class="crow-lab">'+esc(it.label)+'</span>'+(it.count!==null&&it.count!==undefined?'<span class="crow-count">'+it.count+'</span>':'')+'</button>').join('')+'</div>'}
  const n=tvCat.filterFor==='C'?filtered(true,true).length:filtered(false).length;
  foot='<button class="btn main" type="button" data-tvcatclose>'+(n?'Voir '+plural(n):'Aucune chanson')+'</button><button class="btn btn-quiet-danger" type="button" data-tvcatreset>Tout effacer</button>';
  el.innerHTML=head+'<div class="tvs-body"><div class="tvs-left">'+left+'</div><div class="tvs-right">'+right+'</div></div><div class="tvs-foot">'+foot+'</div>';
  tvCatFocus(prevKey);
}
function openTvFiche(id){
  if(!songs[id])return;stopAudio();
  tvCat.open=true;tvCat.kind='fiche';tvCat.id=id;tvCat.row='';tvCat.choices=false;tvCat.returnId=id;tvCat.returnIdx=-1;tvCat.view='main';
  if(typeof tvSearchActive==='function'&&tvSearchActive()){
    const rows=[...document.querySelectorAll('#tv-search-view [data-tvsr-left]')];
    const i=rows.findIndex(b=>b.dataset.tvsrLeft===id);if(i>=0)tvCat.returnIdx=i;
  }
  const el=$('#tvcat');if(!el)return;el.hidden=false;tvCatInert(true);renderTvCat();
}
function openTvFilters(target){
  const t=(target==='T'||(!target&&document.documentElement.classList.contains('tv')&&tvSet.open))?'T':'C';
  tvCat.open=true;tvCat.kind='filters';tvCat.id=null;tvCat.filterFor=t;tvCat.row=t==='T'?'diff':'mood';tvCat.choices=false;tvCat.returnId='';tvCat.view='main';
  const el=$('#tvcat');if(!el)return;el.hidden=false;tvCatInert(true);renderTvCat();
}
function tvCatBack(){
  if(!tvCat.open)return false;
  const filt=tvCat.kind==='filters'?tvCat.filterFor:'';
  if(tvCat.kind==='fiche'){
    if(tvCat.choices){tvCat.choices=false;renderTvCat({k:'tvcatadvrow',v:tvCat.row});return true}
    if(tvCat.view==='adv'){tvCat.view='main';renderTvCat({k:'tvcatadv',v:''});return true}
  }else if(filt&&tvCat.choices){tvCat.choices=false;renderTvCat({k:'tvcatrow',v:tvCat.row});return true}
  const kind=tvCat.kind,ret=tvCat.returnId,ridx=tvCat.returnIdx;tvCat.open=false;tvCat.choices=false;tvCat.view='main';
  const el=$('#tvcat');if(el){el.hidden=true;el.innerHTML='';}
  tvCatInert(false);
  if(typeof tvProf!=='undefined'&&tvProf.open){renderTvProf(true);return true}
  if(filt==='T'&&typeof tvSet!=='undefined'&&tvSet.open){['header.top','nav.tabs','#tirage'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=true});tvSet.view='main';tvSet.focusSel='[data-tvset-act="filters"]';renderTvSet();return true}
  if(kind==='fiche'&&typeof tvSearchActive==='function'&&tvSearchActive()){tvSearchFocusAfterBack(ret,ridx);return true}
  let target=null;
  if(kind==='fiche')target=[...document.querySelectorAll('#list button[data-id]')].find(b=>b.dataset.id===ret)||$('#list button[data-id]')||$('#empty-state .btn.main');
  else target=$('#tv-filters')||$('#tv-search');
  if(target)try{target.focus({preventScroll:true})}catch(e){}
  return true;
}
function tvCatClose(){if(!tvCat.open)return;tvCat.choices=false;tvCatBack()}
function tvCatRow(k){
  const r=tvCatRowInfo(k);if(!r)return;
  tvCat.row=k;tvCat.choices=true;renderTvCat();
}
function tvCatChoose(v){
  const el=$('#tvcat');if(!el||!tvCat.open)return;
  if(tvCat.kind==='fiche'){
    const id=tvCat.id;if(!songs[id])return;
    if(tvCat.row==='lang')ficheSave(id,{lang:v||undefined,langAuto:!v},{propLang:!!v,low:true});
    else if(tvCat.row==='style'){const cur=songs[id].style||'';if(v!==cur)ficheSave(id,{style:v,styleMine:true},{low:true})}
    tvCat.choices=false;renderTvCat({k:'tvcatadvrow',v:tvCat.row});return;
  }
  const k=tvCat.row,F=tvCatFilterSource();
  if(k==='tri'){fC.sort=['artist','sung','recent'].includes(v)?v:'title';try{localStorage.setItem('karaoke-sort',fC.sort)}catch(e){}}
  else if(k==='fav')F.fav=v==='1';
  else F[k]=v;
  render();renderTvCat();
}
function tvCatSpatial(dir){
  const el=$('#tvcat');if(!el)return;
  const all=[...el.querySelectorAll('button')].filter(b=>b.offsetParent!==null&&!b.disabled);
  if(!all.length)return;
  const a=document.activeElement;
  if(!a||!all.includes(a)){tvCatFocusEl(all[0]);return}
  const r=a.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let best=null,bs=Infinity;
  for(const b of all){
    if(b===a)continue;const q=b.getBoundingClientRect();if(q.width<1||q.height<1)continue;
    const dx=(q.left+q.width/2)-cx,dy=(q.top+q.height/2)-cy;
    if(dir==='left'&&dx>=-4)continue;if(dir==='right'&&dx<=4)continue;if(dir==='up'&&dy>=-4)continue;if(dir==='down'&&dy<=4)continue;
    const hor=dir==='left'||dir==='right',main=hor?Math.abs(dx):Math.abs(dy),cross=hor?Math.abs(dy):Math.abs(dx);
    const sc=main+cross*2.2;
    if(sc<bs){bs=sc;best=b}
  }
  if(best)tvCatFocusEl(best);
}
async function tvCatDelete(){
  const id=tvCat.id,s=songs[id];if(!s)return;
  const label=s.title+(s.artist?' — '+s.artist:'');
  const ok=await askYesNo('Supprimer cette chanson ? '+label+' sera retirée de mes chansons.');
  if(!ok||!songs[id])return;
  const wasSearch=typeof tvSearchActive==='function'&&tvSearchActive(),ridx=tvCat.returnIdx;
  const prev={...songs[id]};
  tvCat.open=false;tvCat.choices=false;const el=$('#tvcat');if(el){el.hidden=true;el.innerHTML=''}
  tvCatInert(false);
  catKeys=null;remove(id);
  showToast('Supprimée','Annuler',()=>{catKeys=null;put(id,prev)},true);
  if(wasSearch&&tvSearchActive()){tvSearchFocusAfterBack('',ridx);return}
  const f=$('#list button[data-id]')||$('#empty-state .btn.main');if(f)try{f.focus({preventScroll:true})}catch(e){}
}
$('#tvcat').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!tvCat.open)return;
  if(tvCat.kind==='fiche'){
    const id=tvCat.id,s=songs[id];if(!s)return;
    const keep=tvCatKey(t);
    if(t.dataset.fmood!==undefined){ficheSave(id,{mood:s.mood===t.dataset.fmood?'':t.dataset.fmood,moodAuto:false,moodMine:true},{low:true});renderTvCat(keep);return}
    if(t.dataset.fdiff!==undefined){ficheSave(id,{diff:+t.dataset.fdiff},{low:true});renderTvCat(keep);return}
    if(t.hasAttribute('data-ffav')){ficheSave(id,{fav:!s.fav},{low:true});renderTvCat(keep);return}
    if(t.hasAttribute('data-fnokar')){ficheSave(id,{nokar:!s.nokar},{low:true});renderTvCat(keep);return}
    if(t.hasAttribute('data-tvcatadv')&&devOn){tvCat.view='adv';tvCat.choices=false;renderTvCat({k:'tvcatadvrow',v:'lang'});return}
    if(t.dataset.tvcatadvrow!==undefined&&devOn){
      const k=t.dataset.tvcatadvrow;
      if(k==='lang'||k==='style'){tvCat.row=k;tvCat.choices=true;renderTvCat();return}
      return;
    }
    if(t.hasAttribute('data-tvcatplay')){openPlayer({...s,id});return}
    if(t.hasAttribute('data-tvcatundo')){const fn=lastUndo;hideToast();if(fn)try{fn()}catch(e){};renderTvCat();return}
    if(t.hasAttribute('data-tvcatdel')){tvCatDelete();return}
    if(t.dataset.tvcatchoice!==undefined){tvCatChoose(t.dataset.tvcatchoice);return}
    return;
  }
  if(t.dataset.tvcatrow){tvCatRow(t.dataset.tvcatrow);return}
  if(t.dataset.tvcatchoice!==undefined){tvCatChoose(t.dataset.tvcatchoice);return}
  if(t.hasAttribute('data-tvcatclose')){tvCatClose();return}
  if(t.hasAttribute('data-tvcatreset')){
    if(tvCat.filterFor==='C')Object.assign(fC,{mood:'',style:'',diff:'',era:'',lang:'',fav:false});
    else Object.assign(fT,{style:'',diff:'',era:'',lang:'',fav:false});
    render();renderTvCat({k:'tvcatrow',v:tvCat.row});return;
  }
});
$('#tvcat').addEventListener('keydown',e=>{
  if(!tvCat.open)return;
  const el=$('#tvcat'),a=document.activeElement;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();tvCatBack();return}
  if(tvCat.kind==='fiche'){
    if(tvCat.choices){
      const cs=[...el.querySelectorAll('[data-tvcatchoice]')];
      if(e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();tvCat.choices=false;renderTvCat({k:'tvcatadvrow',v:tvCat.row});return}
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();e.stopPropagation();const dir=e.key==='ArrowDown'?1:-1;if(!cs.length)return;let i=cs.indexOf(a);if(i<0)i=dir>0?-1:0;i=(i+dir+cs.length)%cs.length;tvCatFocusEl(cs[i]);return;
      }
      if(e.key==='Enter'||e.key===' '||e.keyCode===23){e.preventDefault();e.stopPropagation();if(a&&a.dataset&&a.dataset.tvcatchoice!==undefined)tvCatChoose(a.dataset.tvcatchoice);return}
      return;
    }
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault();e.stopPropagation();
      if(e.key==='ArrowRight'&&tvCat.view==='adv'&&devOn&&a&&a.dataset&&(a.dataset.tvcatadvrow==='lang'||a.dataset.tvcatadvrow==='style')){tvCat.row=a.dataset.tvcatadvrow;tvCat.choices=true;renderTvCat();return}
      tvCatSpatial(e.key.replace(/^Arrow/,'').toLowerCase());return;
    }
    if(e.key==='Enter'||e.key===' '||e.keyCode===23){e.preventDefault();e.stopPropagation();if(a&&a.tagName==='BUTTON')a.click();return}
    return;
  }
  const isChoice=!!(a&&a.dataset&&a.dataset.tvcatchoice!==undefined),isRow=!!(a&&a.dataset&&a.dataset.tvcatrow!==undefined);
  if(e.key==='ArrowLeft'&&tvCat.choices){e.preventDefault();e.stopPropagation();tvCat.choices=false;renderTvCat({k:'tvcatrow',v:tvCat.row});return}
  if(e.key==='ArrowRight'&&!tvCat.choices&&isRow){e.preventDefault();e.stopPropagation();tvCat.row=a.dataset.tvcatrow;tvCat.choices=true;renderTvCat();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();e.stopPropagation();const dir=e.key==='ArrowDown'?1:-1;
    if(tvCat.choices){const cs=[...el.querySelectorAll('[data-tvcatchoice]')];if(!cs.length)return;let i=cs.indexOf(a);if(i<0)i=dir>0?-1:0;i=(i+dir+cs.length)%cs.length;tvCatFocusEl(cs[i]);return}
    const rows=tvCatFilters().map(x=>x[0]),foots=[...el.querySelectorAll('.tvs-foot button')].filter(b=>b.offsetParent!==null);
    const seq=rows.map(k=>({row:k})).concat(foots.map(b=>({foot:b})));
    if(!seq.length)return;
    let cur=-1;
    if(isRow)cur=rows.indexOf(a.dataset.tvcatrow);
    else if(a&&a.closest&&a.closest('.tvs-foot'))cur=rows.length+foots.indexOf(a);
    if(cur<0)cur=dir>0?-1:0;
    const t=seq[(cur+dir+seq.length)%seq.length];
    if(t.row!==undefined){tvCat.row=t.row;tvCat.choices=false;renderTvCat({k:'tvcatrow',v:t.row})}
    else try{t.foot.focus({preventScroll:true})}catch(x){}
    return;
  }
  if(e.key==='Enter'||e.key===' '||e.keyCode===23){
    e.preventDefault();e.stopPropagation();if(!a)return;
    if(isChoice){tvCatChoose(a.dataset.tvcatchoice);return}
    if(isRow){tvCatRow(a.dataset.tvcatrow);return}
    if(a.tagName==='BUTTON')a.click();
  }
});
function openPartySettings(){stopAudio();if(document.documentElement.classList.contains('tv'))openTvSet();else{sheetReturn='';renderPartySheet('settings')}}
$('#set-open').addEventListener('click',openPartySettings);
$('#sheet').addEventListener('click',e=>{const t=e.target.closest('button');if(t&&/^party-/.test($('#sheet-box').dataset.kind||'')&&!t.hasAttribute('data-close'))partyClick(t)});
$('#sheet').addEventListener('keydown',e=>{if(!/^party-/.test($('#sheet-box').dataset.kind||''))return;if(e.target.id==='p-guest'&&e.key==='Enter'){e.preventDefault();addGuest()}else if(e.target.id==='dz-q'&&e.key==='Enter'){e.preventDefault();clearTimeout(dzInputT);searchDz()}});
let dzInputT=null;
$('#sheet').addEventListener('input',e=>{
  if(e.target.id!=='dz-q')return;
  clearTimeout(dzInputT);const v=e.target.value.trim();
  if(v.length<2){if(dzFound||dzSearchErr){dzFound=null;dzSearchErr=false;dzSearching=false;renderPartySheet('songs')}return}
  dzInputT=setTimeout(()=>{const i=$('#dz-q');if(i&&i.value.trim()===v)searchDz()},550);
});
$('#screen').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.psheet||t.hasAttribute('data-pplay')){partyClick(t);return}
  if(t.hasAttribute('data-ytdraw')){startDrawVideo();return}
  if(t.hasAttribute('data-pnext')){if(partyBusy)return;party.cur=null;partyDraw()}
  else if(t.hasAttribute('data-pagain')&&party.cur)partyDraw(party.cur.p,true);
  else if(t.hasAttribute('data-pskip')){stopAudio();party.cur=null;partySave();showScreen();renderParty()}
  else if(t.hasAttribute('data-padd')&&party.cur){const c=party.cur;const nid=addSuggestion({title:c.title,artist:c.artist,year:c.year,style:c.style,lang:c.lang,mood:c.mood,art:c.art});if(DIFF[c.diff]&&songs[nid])put(nid,{...songs[nid],diff:c.diff});catKeys=null;showScreen();renderParty();openSheet(nid)}
  else if(t.hasAttribute('data-pjokers')){openJokers();return}
  else if(t.hasAttribute('data-gack')){gameAckRebond();return}
  else if(t.dataset.gcadeau){gameCadeau(t.dataset.gcadeau);return}
  else if(t.hasAttribute('data-gbwinner')){gameBlindWinner(t.dataset.gbwinner);return}
  else if(t.hasAttribute('data-gblisten')){blindPill('playing');gameBlindListen();return}
  else if(t.hasAttribute('data-groue')){gameSpinRoue();return}
});
/* « Pas de version karaoké » : chanson retirée du tirage pour cet appareil, sans coût */
let noVideoKeys=[];try{const v=JSON.parse(localStorage.getItem('karaoke-novideo')||'[]');if(Array.isArray(v))noVideoKeys=v.filter(x=>typeof x==='string').slice(-500)}catch(e){}
function saveNoVideo(){try{localStorage.setItem('karaoke-novideo',JSON.stringify(noVideoKeys.slice(-500)))}catch(e){}}
function showNoVideo(){staleFull();if(nvCloseT){clearTimeout(nvCloseT);nvCloseT=null}const m=$('#novideo');if(!m)return;m.classList.remove('closing');m.hidden=false}
function closeNoVideo(){const m=$('#novideo');if(!m||m.hidden)return;if(prefersReduced()){m.classList.remove('closing');m.hidden=true;return}if(m.classList.contains('closing'))return;m.classList.add('closing');nvCloseT=setTimeout(()=>{nvCloseT=null;m.classList.remove('closing');m.hidden=true},180)}
function noVideo(key){
  if(!key)return;
  noVideoKeys=[...noVideoKeys.filter(k=>k!==key),key].slice(-500);saveNoVideo();
  const mine=all().find(x=>songKey(x)===key);
  if(mine&&songs[mine.id]&&!songs[mine.id].nokar)put(mine.id,{...songs[mine.id],nokar:true});
  const m=$('#novideo');if(!m)return;m.dataset.key=key;showNoVideo();
  const b=m.querySelector('[data-nvother]')||m.querySelector('[data-nvok]');if(b)try{b.focus({preventScroll:true})}catch(e){}
}
$('#novideo').addEventListener('click',e=>{
  if(e.target.closest('[data-nvother]')){
    closeNoVideo();
    if(yt){
      const y=yt,oldSkip=ytSkip20(y.skip||[]);y.list=null;y.skip=[];y.v2=false;y.busy=false;y.msg='';y.vid='';
      const c=ytCacheFix(ytCache[y.key]||{});const oldPick=c.pick;delete c.list;delete c.v2;delete c.mine;if(oldSkip.includes(oldPick))delete c.pick;c.skip=[];c.r=2;ytCache[y.key]=c;ytSave();
      if(ytKey())ytFind();
      else{renderPlayer();ytNoVideo(y)} // sans clé : rien à rechercher, la fenêtre revient
    }
    return;
  }
  if(!e.target.closest('[data-nvok]'))return;
  closeNoVideo();closePlayer();
  if(party&&party.cur&&!party.cur.none){const pid=party.cur.p;party.cur=null;partySave();partyDraw(pid)}
});
document.addEventListener('keydown',e=>{const m=$('#novideo');if(e.key==='Escape'&&m&&!m.hidden){closeNoVideo();closePlayer()}});

/* ===== Vidéos karaoké YouTube, lues dans l'appli =====
   Lecteur intégré (youtube-nocookie, sans clé). La vidéo d'une chanson : le lien retenu (song.link),
   sinon celle trouvée par la recherche YouTube (seulement si YOUTUBE_KEY est remplie : clé gratuite,
   environ 100 recherches par jour), mémorisée sur cet appareil dans karaoke-yt2 pour ne pas rechercher deux fois.
   Avec la clé : un lien non choisi à la main est vérifié, puis la liste karaoké sert à « Autre vidéo » et saute une
   vidéo illisible (onError). Sans clé : seule la vidéo du lien de la chanson (modifiable dans sa fiche) est lue. */
const YOUTUBE_KEY='AIzaSyD4guLFgb45GiQD7PrR4m2QFlfSFu7Tygs'; // clé « YouTube Data API v3 » (publique, limitée au site dans la console Google) ; vide = pas de recherche automatique
const ytKey=()=>TEST&&typeof TEST.ytKey==='string'?TEST.ytKey:YOUTUBE_KEY;
const YT_ID=/^[A-Za-z0-9_-]{11}$/;
function ytId(u){if(typeof u!=='string')return'';const m=u.trim().match(/^(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i);return m?m[1]:''}
const ytWatch=id=>'https://www.youtube.com/watch?v='+id;
const ytDec=s=>String(s||'').replace(/&(amp|quot|#39|lt|gt);/g,(m,k)=>({amp:'&',quot:'"','#39':"'",lt:'<',gt:'>'}[k]));
let ytCache={};try{localStorage.removeItem('karaoke-yt');const o=JSON.parse(localStorage.getItem('karaoke-yt2')||'{}');if(o&&typeof o==='object'&&!Array.isArray(o))ytCache=o}catch(e){}
function ytSave(){try{const ks=Object.keys(ytCache);if(ks.length>400)ks.sort((a,b)=>(ytCache[a].at||0)-(ytCache[b].at||0)).slice(0,ks.length-400).forEach(k=>delete ytCache[k]);localStorage.setItem('karaoke-yt2',JSON.stringify(ytCache))}catch(e){}}
// chaînes karaoké connues : leurs vidéos passent devant
const YT_GOOD=/sing king|karafun|karaoké playback|karaoke playback|univers karaok|zoom karaoke|party tyme|karaoke version|stingray|lugn|sing2piano|karaoké studio|ameritz/i;
// vraie vidéo karaoké (#87) : « karaok » obligatoire dans le titre, sauf live, réaction, cover ou tuto,
// version sans paroles (guide vocal, backing track…), remix/ralenti/nightcore/8d, et chaînes « - Topic » (son seul, sans paroles)
const YT_BAD=/(?:[\(\[\-–]\s*live\b|\blive\b\s*(?:version|at|from|performance)|\breaction\b|\bcover\b|\btuto\b)/i;
const YT_NOTKAR=/\b(?:vocal guide|guide vocal|with vocals|with lead vocal|avec voix|backing track|remix|slowed|sped up|nightcore|8d)\b/i;
const ytTopic=c=>/(?:^|\s)-\s*topic$/i.test(String(c||'').trim());
const isKaraoke=v=>!!v&&/karaok/i.test(v.t||'')&&!YT_BAD.test(v.t||'')&&!YT_NOTKAR.test(v.t||'')&&!ytTopic(v.c);
// mémoire des chaînes (cet appareil) : +1 quand une vidéo de la chaîne est lue, −1 quand le lecteur la refuse
const YT_NOMSG='Aucune vidéo karaoké lisible ici pour cette chanson. Tire une autre chanson, ou mets un lien dans sa fiche.';
let ytChan={};try{const o=JSON.parse(localStorage.getItem('karaoke-ytchan')||'{}');if(o&&typeof o==='object'&&!Array.isArray(o))for(const k of Object.keys(o))if(k&&typeof o[k]==='number'&&o[k])ytChan[k]=o[k]}catch(e){}
function ytChanSave(){try{const ks=Object.keys(ytChan);if(ks.length>100)ks.sort((a,b)=>Math.abs(ytChan[b])-Math.abs(ytChan[a])).slice(100).forEach(k=>delete ytChan[k]);localStorage.setItem('karaoke-ytchan',JSON.stringify(ytChan))}catch(e){}}
const ytChanName=c=>String(c||'').trim().slice(0,80);
function ytChanScore(c){const n=ytChanName(c);return n&&typeof ytChan[n]==='number'?ytChan[n]:0}
function ytChanBump(c,d){const n=ytChanName(c);if(!n)return;const v=(ytChan[n]||0)+d;ytChan[n]=v;ytChanSave()}
function ytChanOf(y){if(!y||!y.vid||!Array.isArray(y.list))return'';const v=y.list.find(x=>x&&x.id===y.vid);return v?ytChanName(v.c):''}
async function ytQuery(q){
  const key=ytKey();if(!key)return null;
  const u='https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&regionCode=FR&q='+encodeURIComponent(q)+'&key='+encodeURIComponent(key);
  let r;try{r=await fetch(u)}catch(e){throw new Error('net')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){
    // vraie raison de l'échec : quota épuisé, clé refusée / adresse non autorisée (403 sans « quota »), autre
    const er=(d||{}).error||{},why=(((er.errors||[])[0]||{}).reason)||'',em=String(er.message||'');
    if(/quota|limit/i.test(why)||(/quota|limit|exceeded/i.test(em)&&r.status===403))throw new Error('quota');
    if(r.status===403||/keyInvalid|ipRefererBlocked|referer|forbidden|accessNotConfigured/i.test(why))throw new Error('key');
    throw new Error('err');
  }
  return (Array.isArray(d.items)?d.items:[]).map(it=>({id:String(((it||{}).id||{}).videoId||''),t:ytDec(((it||{}).snippet||{}).title).slice(0,160),c:ytDec(((it||{}).snippet||{}).channelTitle).slice(0,80)})).filter(v=>YT_ID.test(v.id));
}
// lecture possible ici : la vidéo doit être intégrable, publique ou non listée, pas bloquée hors de France.
// En cas de doute (réponse inhabituelle, erreur réseau, quota), on ne filtre pas : la liste reste telle quelle.
async function ytVideos(ids){
  const key=ytKey();if(!key||!ids.length)return null;
  let d=null;
  try{
    const u='https://www.googleapis.com/youtube/v3/videos?part=snippet,status,contentDetails&id='+ids.map(encodeURIComponent).join(',')+'&key='+encodeURIComponent(key);
    const r=await fetch(u);if(r.ok)d=await r.json().catch(()=>null);
  }catch(e){d=null}
  const items=d&&Array.isArray(d.items)?d.items:[];
  const usable=items.some(it=>it&&typeof it==='object'&&((it.status&&typeof it.status==='object')||(it.contentDetails&&typeof it.contentDetails==='object')));
  return usable?items:null;
}
function ytPlayable(it){
  const st=it.status&&typeof it.status==='object'?it.status:{};
  if(st.embeddable===false)return false;
  if(typeof st.privacyStatus==='string'&&st.privacyStatus&&st.privacyStatus!=='public'&&st.privacyStatus!=='unlisted')return false;
  const rr=it.contentDetails&&it.contentDetails.regionRestriction;
  if(rr&&typeof rr==='object'){
    if(Array.isArray(rr.blocked)&&rr.blocked.includes('FR'))return false;
    if(Array.isArray(rr.allowed)&&!rr.allowed.includes('FR'))return false;
  }
  return true;
}
async function ytFilter(list){
  if(!ytKey()||!list.length)return list;
  const items=await ytVideos(list.map(v=>v.id));if(!items)return list;
  const by={};items.forEach(it=>{if(it&&typeof it.id==='string')by[it.id]=it});
  return list.filter(v=>{const it=by[v.id];return !!it&&ytPlayable(it)}); // vidéo supprimée : écartée
}
// lien d'une chanson non choisi à la main (#87) : true = karaoké lisible, false = à ignorer, null = réponse inutilisable (on joue le lien comme avant)
async function ytCheckLink(id){
  const items=await ytVideos([id]);if(!items)return null;
  const it=items.find(x=>x&&x.id===id);if(!it)return false;
  const sn=it.snippet&&typeof it.snippet==='object'?it.snippet:{};
  if(typeof sn.title!=='string'&&typeof sn.channelTitle!=='string')return null;
  const v={id,t:ytDec(sn.title).slice(0,160),c:ytDec(sn.channelTitle).slice(0,80)};
  return ytPlayable(it)&&isKaraoke(v);
}
// entrée du cache karaoke-yt2 : les anciennes (sans r:2) sont refiltrées avec les règles #87 ;
// un choix fait à la main (mine:true) reste, sinon on prend la 1re vidéo restante, ou on relancera une recherche
function ytCacheFix(c){
  if(!c||typeof c!=='object')return {};
  if(c.r===2)return c;
  const r={...c,r:2},list=Array.isArray(c.list)?c.list.filter(isKaraoke):c.list;
  let pick=YT_ID.test(c.pick||'')?c.pick:'';
  if(c.mine!==true){
    const has=Array.isArray(list)&&list.some(v=>v&&v.id===pick);
    if(!pick||!has)pick=Array.isArray(list)&&list.length?list[0].id:'';
  }
  r.pick=pick;
  if(Array.isArray(list))r.list=list.length?list:(pick?[]:null);
  return r;
}
async function ytSearch(s){
  if(!ytKey())return {list:[],done2:false};
  const q=s.title+' '+(s.artist||'');
  let list=ytRank((await ytFilter(await ytQuery(q+' karaoke'))).filter(isKaraoke)),done2=false;
  if(!list.length){list=ytRank((await ytFilter(await ytQuery(q+' karaoke version'))).filter(isKaraoke));done2=true} // une seule 2e recherche si aucun karaoké lisible
  return {list,done2};
}
// 2e recherche « karaoke version » (classée), demandée à la main quand la liste est épuisée (« Autre vidéo »)
async function ytSearchSecond(s){
  if(!ytKey())return [];
  return ytRank((await ytFilter(await ytQuery(s.title+' '+(s.artist||'')+' karaoke version'))).filter(isKaraoke));
}
function ytRank(list){
  // « instrumental » passe après les autres karaokés (pénalité 4 : au-delà des autres écarts de classement)
  const rank=v=>(/karaok/i.test(v.t)?0:2)+(YT_GOOD.test(v.c)?0:1)+(ytChanScore(v.c)>0?-1:ytChanScore(v.c)<0?2:0)+(/instrumental/i.test(v.t||'')?4:0);
  return list.map((v,i)=>[v,i]).sort((a,b)=>rank(a[0])-rank(b[0])||a[1]-b[1]).map(x=>x[0]);
}
let yt=null,ytShown=null,rotPaused=false;
// plein écran du lecteur (téléphone et ordinateur, jamais en mode télé) : tout #player passe en plein écran,
// pour garder le cadre d'ampoules, les rideaux et la barre ; l'appel doit être fait pendant le clic de l'utilisateur.
const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
function enterFull(P){
  if(!P||isTvUi()||P.hidden||fsEl()===P)return;
  try{
    const rq=P.requestFullscreen||P.webkitRequestFullscreen;if(!rq)return;
    const p=rq.call(P);
    // la demande peut aboutir après la fermeture du lecteur : ne jamais laisser #player caché en plein écran
    if(p&&typeof p.then==='function')p.then(()=>{
      if(P.hidden||P.classList.contains('closing')||!yt){if(fsEl()===P)exitFull();return}
      if(playerLay()==='phone'&&yt&&yt.vid)lockLand(true);
    }).catch(()=>{});
  }catch(e){}
}
function exitFull(){
  const P=$('#player');if(!P||fsEl()!==P)return;   // ne quitte le plein écran que si c'est le lecteur
  try{
    if(document.fullscreenElement&&document.exitFullscreen){const p=document.exitFullscreen.call(document);if(p&&typeof p.catch==='function')p.catch(()=>{})}
    else if(document.webkitFullscreenElement){const ex=document.webkitExitFullscreen||document.webkitCancelFullScreen;if(ex){const p=ex.call(document);if(p&&typeof p.catch==='function')p.catch(()=>{})}}
  }catch(e){}
}
// filet de sécurité : un lecteur caché ne doit jamais rester en plein écran (sinon les fenêtres ajoutées à body sont invisibles)
function staleFull(){const P=$('#player');if(P&&(P.hidden||P.classList.contains('closing'))&&fsEl()===P)exitFull()}
// hauteur réellement disponible : sous le bandeau d'aperçu s'il est affiché (jamais en plein écran)
const tvScale=()=>{const d=document.documentElement;if(!d.classList.contains('tv'))return 1;const v=parseFloat(getComputedStyle(d).getPropertyValue('--tv-scale'));return v>0?v:1};
function fitPlayer(){
  const P=$('#player');if(!P)return;
  const scale=tvScale(),pv=document.querySelector('#preview-bar');
  let topV=0;
  if(pv&&!pv.hidden&&fsEl()!==P){const r=pv.getBoundingClientRect();if(r.height>0)topV=r.height}
  // mode télé agrandi (#111 lot 2) : la zone du lecteur est en pixels de mise en page (divisés par l'agrandissement)
  const top=Math.round(topV/scale),h=Math.max(0,Math.round((window.innerHeight-topV)/scale));
  const cur=P.style.getPropertyValue('--pl-top'),curH=P.style.getPropertyValue('--pl-vh');
  if(cur!==top+'px')P.style.setProperty('--pl-top',top+'px');
  if(curH!==h+'px')P.style.setProperty('--pl-vh',h+'px');
}
// sortir du plein écran (Échap, geste retour) ne ferme pas le lecteur : on recalcule le cadre et ses ampoules.
// Android libère le verrou d'orientation en quittant le plein écran : sur téléphone on le reprend aussitôt,
// sans mettre la vidéo en pause à cause de cette seule sortie.
let plFsOn=false,fsExitUntil=0;
function onFsChange(){
  const P=$('#player');if(!P)return;
  const on=fsEl()===P,left=plFsOn&&!on;plFsOn=on;
  // plein écran obtenu alors que le lecteur est caché ou en fermeture (promesse requestFullscreen tardive, webkit, etc.)
  if(on&&(P.hidden||P.classList.contains('closing')||!yt)){exitFull();return}
  fitPlayer();if(P.hidden||!yt)return;
  if(left&&playerLay()==='phone'){
    if(P.classList.contains('closing'))return;
    fsExitUntil=Date.now()+2000;
    lockLand(true).then(()=>{if(!P.hidden&&!P.classList.contains('closing')&&yt){syncLay();placeVideoBulbs();pvNarrow()}});
    return;
  }
  syncLay();placeVideoBulbs();pvNarrow();
}
document.addEventListener('fullscreenchange',onFsChange);
document.addEventListener('webkitfullscreenchange',onFsChange);
// disposition du lecteur : télé (html.tv), téléphone (écran tactile seulement) ou ordinateur (une fenêtre étroite reste en PC)
const isTvUi=()=>document.documentElement.classList.contains('tv');
function playerLay(){
  if(isTvUi())return 'tv';
  const w=window.innerWidth||screen.width,h=window.innerHeight||screen.height;
  if(matchMedia('(pointer: coarse)').matches&&Math.min(w,h)<600)return 'phone';
  return 'pc';
}
const phonePortrait=()=>playerLay()==='phone'&&matchMedia('(orientation: portrait)').matches;
// verrouille / libère l'orientation en paysage sur téléphone (refusé sur iPhone : écran « Tourne ton téléphone »)
async function lockLand(on){
  try{const o=screen.orientation;if(!o)return;if(on){if(playerLay()==='phone'&&o.lock)await o.lock('landscape')}else if(o.unlock)o.unlock()}catch(e){}
}
function singerPillLabel(p){if(p.kind==='me'&&!(profile&&profile.pseudo))return 'À toi de chanter\u202f!';return 'Au tour de '+whoName(p)}
// le chanteur et le défi sont gardés dans yt à l'ouverture : la pastille ne change pas après le comptage aux deux tiers (party.cur est alors vidé)
function playerWhoHTML(cls){if(yt&&yt.whoPerson)return '<span class="tagpill has-av">'+avatarHTML(yt.whoPerson,cls||'av32')+esc(yt.whoLabel)+'</span>';return '<span class="tagpill">'+(yt&&yt.fromDraw?'À toi de chanter\u202f!':'Karaoké')+'</span>'}
// défi de la soirée (moteur de jeu à venir) : pastille masquée tant qu'aucun défi n'existe
function playerDefi(){return yt&&yt.fromDraw&&yt.defi?yt.defi:''}
const CONFETTI='<span class="confetti c-a" style="left:4%;top:10%;width:14px;height:14px;transform:rotate(18deg)"></span><span class="confetti c-b round" style="left:9%;top:30%;width:12px;height:12px"></span><span class="confetti c-c" style="left:14%;top:54%;width:18px;height:8px;transform:rotate(-24deg)"></span><span class="confetti c-d round" style="left:6%;top:72%;width:12px;height:12px"></span><span class="confetti c-a round" style="left:12%;top:88%;width:12px;height:12px"></span><span class="confetti c-a" style="left:82%;top:8%;width:12px;height:16px;transform:rotate(32deg)"></span><span class="confetti c-b round" style="left:90%;top:24%;width:12px;height:12px"></span><span class="confetti c-c round" style="left:94%;top:46%;width:10px;height:10px"></span><span class="confetti c-d" style="left:84%;top:62%;width:16px;height:8px;transform:rotate(-16deg)"></span><span class="confetti c-a round" style="left:91%;top:80%;width:12px;height:12px"></span>';
// barre et pastille du défi (#63) : une seule classe .menu sur #player, même minuteur de 4 s pour toutes les dispositions
const PL_MENU_MS=4000;
let plMenuT=null,pcBarHover=false,plManualGuard=null;
const pcFsOn=()=>{const P=$('#player');return !!P&&!P.hidden&&playerLay()==='pc'&&fsEl()===P};
function plBlocked(){return !!pvDrag||ytP.state===2||(pcFsOn()&&pcBarHover)}
function plExpire(){
  if(!yt||!yt.vid)return;
  if(plBlocked()){plMenuT=setTimeout(plExpire,1000);return}
  const P=$('#player');if(P)P.classList.remove('menu');
}
function plSchedule(delay){
  clearTimeout(plMenuT);
  if(!yt||!yt.vid||ytP.state===2)return; // en pause : la barre reste visible, sans minuteur
  plMenuT=setTimeout(plExpire,delay||PL_MENU_MS);
}
function plShow(){
  const P=$('#player');if(!P||P.hidden||!yt||!yt.vid)return;
  plManualGuard=null;
  P.classList.add('menu');
  plSchedule();
}
function plHide(){
  clearTimeout(plMenuT);
  const P=$('#player');if(P)P.classList.remove('menu');
}
// clic sur le fond de la barre ou la pastille du défi : masquage immédiat ; les mouvements de souris ne rouvrent
// qu'après ~600 ms ET plus de 6 px de déplacement (sinon la souris sous le curseur la rouvrirait aussitôt)
function plHideManual(e){
  const x=e&&typeof e.clientX==='number'?e.clientX:null,y=e&&typeof e.clientY==='number'?e.clientY:null;
  plManualGuard={x,y,until:Date.now()+600};
  pcBarHover=false;
  plHide();
}
function plGuardBlocks(x,y){
  const g=plManualGuard;if(!g)return false;
  if(Date.now()<g.until)return true;
  if(g.x===null||g.y===null||Math.hypot(x-g.x,y-g.y)<=6)return true;
  plManualGuard=null;return false;
}
function plPause(){
  clearTimeout(plMenuT);
  const P=$('#player');if(P&&!P.hidden&&yt&&yt.vid)P.classList.add('menu');
}
function plOnPlayStart(first){
  if(first)plShow();
  else if($('#player').classList.contains('menu'))plSchedule();
}
// met la disposition à jour (téléphone couché / vertical, ordinateur, télé) et met la vidéo en pause tant que le téléphone est vertical
function pvNarrow(){const z=tvScale();document.querySelectorAll('#player .pvbar,#player .pcp-band').forEach(x=>{const w=x.getBoundingClientRect().width/z;if(w>0){x.classList.toggle('pv-narrow',w<700);x.classList.toggle('pv-tiny',w<520)}})}
function syncLay(){
  const P=$('#player');if(P.hidden||!yt)return;
  fitPlayer();
  const lay=playerLay();P.dataset.lay=lay;
  P.classList.toggle('pl-full',fsEl()===P);
  const rot=phonePortrait()&&!!yt.vid;
  P.classList.toggle('rot-on',rot);
  const r=P.querySelector('#pl-rot');if(r)r.hidden=!rot;
  const o=P.querySelector('.pl-outer');if(o)o.hidden=rot;
  const band=P.querySelector('#pl-band');if(band)band.hidden=lay!=='pc';
  const pcFs=lay==='pc'&&P.classList.contains('pl-full');
  if(!pcFs)pcBarHover=false;
  if(rot&&!rotPaused&&(ytP.state===1||ytP.state===3)&&Date.now()>fsExitUntil){ytCmd('pauseVideo');ytP.state=2;rotPaused=true;plPause();ytBar()}
  else if(!rot&&rotPaused){rotPaused=false;ytControl('play')}
}
function ytMine(s){if(s.id&&songs[s.id])return s.id;const k=songKey(s),m=all().find(x=>songKey(x)===k);return m?m.id:''}
// l'écran (la télé) ne se met pas en veille pendant une chanson
let wakeLock=null;
async function keepAwake(on){try{if(on){if(!wakeLock&&navigator.wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}}else if(wakeLock){const w=wakeLock;wakeLock=null;await w.release()}}catch(e){wakeLock=null}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!$('#player').hidden)keepAwake(true)});
function ytSkip20(a){return [...new Set((Array.isArray(a)?a:[]).filter(x=>YT_ID.test(String(x||''))))].slice(-20)}
function ytNoVideo(y){if(y&&y.key)noVideo(y.key)}
function openPlayer(s,fromDraw){
  if(!s||!s.title)return;cancelAutoExtract();stopAudio();
  const key=songKey(s),mid=ytMine(s),ms=mid&&songs[mid]?songs[mid]:null;
  let msLink=ms?ytId(ms.link):'',sLink=ytId(s.link),own=msLink||sLink;
  let ownMine=!!own&&(msLink?ms.linkMine===true:s.linkMine===true);
  if(!own&&!ytKey()&&TEST&&typeof TEST.ytAuto==='string'&&YT_ID.test(TEST.ytAuto)){own=TEST.ytAuto;ownMine=true} // test local seulement (lecteur sans clé)
  let c=ytCache[key];if(!c||c.r!==2){const had=!!c;c=ytCacheFix(c||{});if(had){ytCache[key]=c;ytSave()}}
  const skip=ytSkip20(c.skip);
  // lien non choisi à la main (#87) : en ligne et avec une clé YouTube, vérifier que la vidéo est un vrai karaoké
  // (résultat gardé 30 jours dans karaoke-yt2 ; sans clé ou réponse inutilisable, on joue le lien comme avant)
  const vc=c.vc;let useOwn=!!own,pending='';
  if(own&&!ownMine&&ytKey()){
    if(vc&&vc.id===own&&Date.now()-(vc.at||0)<30*864e5)useOwn=vc.ok===true;
    else{useOwn=false;pending=own}
  }
  const cachedPick=YT_ID.test(c.pick||'')&&!skip.includes(c.pick)?c.pick:'';
  const fresh=Array.isArray(c.list)&&Date.now()-(c.at||0)<30*864e5;
  const who=fromDraw&&party&&party.cur&&!party.cur.none?party.people.find(x=>x.id===party.cur.p)||null:null;
  const defi=fromDraw&&party&&party.cur&&typeof party.cur.defi==='string'?party.cur.defi:'';
  yt={s:{title:s.title,artist:s.artist||'',art:s.art||''},key,mid,vid:useOwn?own:(pending?'':cachedPick),list:fresh?c.list:null,own:useOwn,pending,ownMine,skip,v2:c.v2===true,fromDraw:!!fromDraw,busy:!!pending,msg:'',counted:false,whoPerson:who?personOf(who):null,whoLabel:who?singerPillLabel(who):'',defi};
  if(!yt.vid&&!pending&&Array.isArray(yt.list)&&!yt.list.length)yt.msg=YT_NOMSG; // échec mémorisé (< 30 jours) : même message, sans nouvelle recherche
  ytShown=null;rotPaused=false;clearTimeout(plMenuT);plManualGuard=null;const pb=$('#player');if(playerCloseT){clearTimeout(playerCloseT);playerCloseT=null}pb.classList.remove('closing');pb.hidden=false;pb.classList.remove('menu');pcBarHover=false;keepAwake(true);
  fitPlayer();enterFull(pb);
  if(yt.vid&&playerLay()==='phone')lockLand(true);
  renderPlayer();
  pvNarrow();
  if(isTvUi()){try{pb.focus({preventScroll:true})}catch(e){}}
  else{const x=pb.querySelector('.pl-x');if(x)try{x.focus({preventScroll:true})}catch(e){}}
  if(pending)ytVerify(yt);
  else if(!yt.list&&ytKey())ytFind();
  else if(!yt.vid&&Array.isArray(yt.list)&&!yt.list.length)ytNoVideo(yt);
  else if(!yt.vid&&!ytKey())ytNoVideo(yt);
  if(window.KARA_SON)KARA_SON.update();
}
async function ytVerify(y){
  const id=y&&y.pending;if(!id)return;
  const res=await ytCheckLink(id);if(yt!==y)return;
  // une vidéo a été choisie à la main pendant la vérification : ne rien écraser
  if(y.vid){y.pending='';y.busy=false;renderPlayer();return}
  y.pending='';
  const c=ytCacheFix(ytCache[y.key]||{});
  if(res===false){
    c.vc={id,ok:false,at:Date.now()};ytCache[y.key]=c;ytSave();
    y.own=false;y.busy=false;
    const fresh=Array.isArray(c.list)&&Date.now()-(c.at||0)<30*864e5;
    const first=fresh&&c.list.length&&YT_ID.test((c.list[0]||{}).id||'')?c.list[0].id:'';
    const pick=(YT_ID.test(c.pick||'')?c.pick:'')||first;
    y.list=fresh?c.list:null;
    if(pick){y.vid=pick;if(playerLay()==='phone')lockLand(true);renderPlayer()}
    else if(y.list&&!y.list.length){y.msg=YT_NOMSG;renderPlayer();if(!y.vid)ytNoVideo(y)}
    else{renderPlayer();ytFind()}
    return;
  }
  if(res===true){c.vc={id,ok:true,at:Date.now()};ytCache[y.key]=c;ytSave()}
  y.own=true;y.vid=id;y.busy=false;
  if(playerLay()==='phone')lockLand(true);
  renderPlayer();
  if(!y.list&&ytKey())ytFind(); // comme avant : liste des autres vidéos pour « Autre vidéo »
}
async function ytFind(){
  const y=yt;if(!y||y.busy)return;y.busy=true;y.msg='';renderPlayer();
  try{
    const r=await ytSearch(y.s)||{list:[],done2:false},list=r.list||[];
    if(yt!==y)return;
    y.list=list;
    if(!y.vid&&list.length){y.vid=list[0].id;if(playerLay()==='phone')lockLand(true)}
    ytCache[y.key]={...(ytCache[y.key]||{}),at:Date.now(),pick:y.vid,list,r:2,...(r.done2?{v2:true}:{})};
    if(r.done2)y.v2=true;
    ytSave();
    if(!list.length){y.msg=YT_NOMSG;if(!y.vid)ytNoVideo(y)}
  }
  catch(e){if(yt!==y)return;const c=e&&e.message;y.msg=c==='quota'?'Le quota de recherches du jour est atteint, réessaie demain.':c==='key'?'La clé YouTube refuse cette adresse':c==='net'?'Pas de réponse de YouTube':'La recherche YouTube n\'a pas répondu. Réessaie dans un moment.'}
  y.busy=false;renderPlayer();
}
// change la vidéo lue sans toucher au compteur 2/3 ni au défi ; la nouvelle vidéo devient le lien de la chanson
// dans mon catalogue (sans linkMine : lien choisi par l'appli), sinon le pick du cache (sans mine:true)
function ytSwitch(y,id,toast){
  const played=ytP.played||ytP.cur>8;
  y.vid=id;y.busy=false;y.pending='';y.own=false;y.ownMine=false;
  clearTimeout(ytP.endT);ytP.endDone=false;
  if(playerLay()==='phone')lockLand(true);
  if(toast!==undefined)y.msg=toast;
  renderPlayer();
  if(played)ytP.played=true; // le rideau « C'est parti ! » ne se rejoue pas inutilement
  if(y.mid&&songs[y.mid]){const s={...songs[y.mid],link:ytWatch(id)};delete s.linkMine;put(y.mid,s)}
  const c=ytCacheFix(ytCache[y.key]||{});
  c.pick=id;c.r=2;delete c.mine;delete c.vc;if(y.list)c.list=y.list;c.skip=ytSkip20(y.skip||[]);if(y.v2)c.v2=true;
  ytCache[y.key]=c;ytSave();
}
// « Autre vidéo » (fromError=false) ou vidéo refusée par le lecteur (fromError=true) : vidéo suivante de la liste,
// 2e recherche « karaoke version » une fois si la liste est épuisée, sinon retour à la première (vidéos refusées oubliées)
async function ytNext(fromError){
  const y=yt;
  if(!y||y.busy){
    // erreur pendant une recherche : noter la vidéo refusée pour qu'elle ne soit pas reprise ensuite
    if(fromError&&y&&y.vid&&YT_ID.test(y.vid)){
      const skip=ytSkip20([...(y.skip||[]),y.vid]);y.skip=skip;
      const c=ytCacheFix(ytCache[y.key]||{});c.r=2;c.skip=skip;ytCache[y.key]=c;ytSave();
    }
    return;
  }
  let skip=ytSkip20(y.skip||[]);
  if(fromError&&y.vid){if(skip.includes(y.vid))return;skip=ytSkip20([...skip,y.vid])}
  y.skip=skip;
  const list=Array.isArray(y.list)?y.list:[];
  const findNext=(arr)=>{const ci=arr.findIndex(v=>v&&v.id===y.vid);for(let i=(ci<0?0:ci+1);i<arr.length;i++){const v=arr[i];if(v&&v.id!==y.vid&&!skip.includes(v.id)&&YT_ID.test(v.id||''))return [v,i]}return [null,-1]};
  let [cand,ci]=findNext(list);
  const errMsg='Cette vidéo ne peut pas être lue ici, on passe à la suivante';
  if(cand){ytSwitch(y,cand.id,fromError?errMsg:('Autre vidéo karaoké ('+(ci+1)+' sur '+list.length+')'));return}
  // liste épuisée : 2e recherche « karaoke version », une seule fois par chanson
  if(!y.v2&&ytKey()){
    y.busy=true;renderPlayer();
    let more=null;
    try{more=await ytSearchSecond(y.s)}catch(e){more=null}
    if(yt!==y)return;
    y.busy=false;
    skip=ytSkip20(y.skip||[]);
    if(Array.isArray(more)){
      y.v2=true;
      const have=new Set(list.map(v=>v&&v.id));
      y.list=[...list,...more.filter(v=>v&&v.id&&!have.has(v.id))];
      const c=ytCacheFix(ytCache[y.key]||{});c.r=2;c.list=y.list;c.v2=true;c.skip=ytSkip20(skip);delete c.mine;ytCache[y.key]=c;ytSave();
      [cand,ci]=findNext(y.list);
      if(cand){ytSwitch(y,cand.id,fromError?errMsg:('Autre vidéo karaoké ('+(ci+1)+' sur '+y.list.length+')'));return}
    }
  }
  // appel venu d'une erreur de lecture et plus rien à essayer : fenêtre « Pas de vidéo », sans vider skip ni boucler
  if(fromError){
    const c=ytCacheFix(ytCache[y.key]||{});c.r=2;c.skip=ytSkip20(skip);delete c.mine;if(y.v2)c.v2=true;if(y.list)c.list=y.list;ytCache[y.key]=c;ytSave();
    y.skip=skip;renderPlayer();ytNoVideo(y);return;
  }
  // appui manuel : sans autre vidéo que celle en cours, simple message et on garde la vidéo (jamais « Pas de vidéo »)
  const listNow=Array.isArray(y.list)?y.list:[];
  if(!listNow.some(v=>v&&v.id!==y.vid&&YT_ID.test(v.id||''))){
    y.msg='Plus d\'autre vidéo karaoké pour cette chanson';renderPlayer();return;
  }
  // plus rien de nouveau : retour à la première vidéo de la liste, en vidant les vidéos refusées
  y.skip=[];
  const c=ytCacheFix(ytCache[y.key]||{});c.r=2;c.skip=[];delete c.mine;if(y.v2)c.v2=true;if(y.list)c.list=y.list;ytCache[y.key]=c;ytSave();
  const first=listNow[0];
  if(!first||!YT_ID.test(first.id||'')){y.msg='Plus d\'autre vidéo karaoké pour cette chanson';renderPlayer();return}
  if(first.id===y.vid){y.msg='Plus d\'autre vidéo karaoké, retour à la première';renderPlayer();return}
  ytSwitch(y,first.id,'Plus d\'autre vidéo karaoké, retour à la première');
}
/* nos propres commandes : la barre de YouTube est masquée (controls=0) et l'appli pilote le lecteur officiel
   par messages (le même échange que le kit officiel de YouTube, sans charger de script en plus).
   YouTube garde son logo et le titre de la vidéo (au début et en pause) : ses règles interdisent de les cacher. */
const YT_HOST='https://www.youtube-nocookie.com';
let ytP={win:null,ready:false,state:-1,real:-1,cur:0,lastRep:0,seekPend:false,seekTo:0,seekUntil:0,dur:0,muted:false,hello:null,noCover:false,check:null,since:0,played:false,first:false,chanDone:false,coverT:null,endT:null,endDone:false};
let pvDrag=null; // glissement en cours de la barre de défilement : {trk, id, t}
function pvFmt(t){t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0')}
function ytBarReset(){clearInterval(ytP.hello);clearTimeout(ytP.check);clearTimeout(ytP.coverT);clearTimeout(ytP.endT);ytP={win:null,ready:false,state:-1,real:-1,cur:0,lastRep:0,seekPend:false,seekTo:0,seekUntil:0,dur:0,muted:false,hello:null,noCover:false,check:null,since:0,played:false,first:false,chanDone:false,coverT:null,endT:null,endDone:false};pvDrag=null;plManualGuard=null;document.querySelectorAll('#player .pvtrk.drag').forEach(x=>x.classList.remove('drag'));clearTimeout(plMenuT);const P0=$('#player');if(P0)P0.classList.remove('menu');const b=$('#player #pl-bar');if(b)b.hidden=true}
function ytPost(o){try{if(ytP.win)ytP.win.postMessage(JSON.stringify({...o,id:1,channel:'widget'}),YT_HOST)}catch(e){}}
function ytCmd(func,args){ytPost({event:'command',func,args:args||[]})}
// on « frappe à la porte » du lecteur jusqu'à ce qu'il réponde (comme le kit officiel)
function ytHello(){
  const f=$('#player .pl-video iframe');if(!f)return;ytP.win=f.contentWindow;let n=0;
  clearInterval(ytP.hello);ytP.hello=setInterval(()=>{if(ytP.ready||++n>60){clearInterval(ytP.hello);return}ytPost({event:'listening'});ytCmd('addEventListener',['onStateChange']);ytCmd('addEventListener',['onError'])},250);
}
function ytBar(){
  const b=$('#player #pl-bar');if(!b||!yt||!yt.vid)return;const wasHidden=b.hidden;b.hidden=!ytP.ready;if(wasHidden&&!b.hidden)pvNarrow();
  const playing=ytP.state===1||ytP.state===3;
  document.querySelectorAll('#player [data-yc="play"]:not(.pl-cover)').forEach(pb=>{
    const u=pb.querySelector('use');if(u)u.setAttribute('href',playing?'#i-pause':'#i-play');
    pb.setAttribute('aria-label',playing?'Pause':'Lecture');
  });
  // barre de défilement (barre flottante, bande PC et barre plein écran) : temps écoulé, durée et remplissage
  const dur=ytP.dur>0?ytP.dur:0;
  const raw=pvDrag?pvDrag.t:ytP.cur, cur=dur>0?Math.max(0,Math.min(dur,raw)):Math.max(0,raw);
  const frac=dur>0?cur/dur:0, off=dur<=0;
  document.querySelectorAll('#player .pvsc').forEach(sc=>{
    const trk=sc.querySelector('.pvtrk'), fill=sc.querySelector('.pvfill'), dot=sc.querySelector('.pvdot');
    const tc=sc.querySelector('.pvt-c'), td=sc.querySelector('.pvt-d');
    sc.classList.toggle('off',off);
    if(tc)tc.textContent=pvFmt(cur);
    if(td)td.textContent=pvFmt(dur);
    if(fill)fill.style.width=(frac*100)+'%';
    if(dot)dot.style.left=(frac*100)+'%';
    if(trk){
      trk.setAttribute('aria-valuemin','0');
      trk.setAttribute('aria-valuemax',String(Math.round(dur)));
      trk.setAttribute('aria-valuenow',String(Math.round(cur)));
      trk.setAttribute('aria-valuetext',pvFmt(cur)+' sur '+pvFmt(dur));
      trk.setAttribute('aria-disabled',off?'true':'false');
    }
  });
  ytCover();
}
// comptage automatique : la chanson tirée est comptée « Chantée » une seule fois, aux deux tiers de la vidéo.
// Appelé seulement sur un temps de lecture réellement rapporté par le lecteur (jamais sur un saut de commande).
function ytCount(){
  if(!yt||!yt.fromDraw||yt.counted)return;
  if(!(ytP.dur>0)||ytP.cur<ytP.dur*2/3)return;
  yt.counted=true;
  if(party&&party.cur&&!party.cur.none)partyDone();
}
/* notre écran par-dessus celui de YouTube (choix du propriétaire, malgré les règles d'affichage de YouTube) :
   en lecture, une vitre transparente qui laisse voir la vidéo (et le coin du logo YouTube) et met en pause au toucher ;
   au démarrage, en pause et à la fin, un rideau aux couleurs de l'appli à la place du titre et des « Plus de vidéos ».
   Rien tant que le lecteur ne répond pas, et plus rien si une commande n'est pas suivie d'effet (iPhone) : on ne bloque jamais la vidéo. */
// juste après le lancement, YouTube montre ses boutons quelques secondes : au tout début, notre rideau « C'est parti ! » (l'intro, sans paroles) ;
// après une pause, seulement deux bandes en haut et en bas (titre, « Plus de vidéos »), pour laisser voir les paroles au milieu
const YT_HIDE_MS=5500; // YouTube laisse ses boutons 4 à 5 s après le lancement (vu sur les vidéos du propriétaire)
function ytCover(){
  const c=$('#player .pl-cover');if(!c||!yt)return;
  clearTimeout(ytP.coverT);
  if(!ytP.ready||ytP.noCover){c.hidden=true;return}
  const st=ytP.state,left=ytP.since+YT_HIDE_MS-Date.now();
  let mode=st===1||st===3?'play':st===0?'end':st===2?'pause':'start';
  // seulement au tout début de la chanson ; après une pause ou un saut, la vidéo reste entièrement visible (choix du propriétaire : ne jamais cacher les paroles)
  if(mode==='play'&&left>0&&ytP.first){mode='go';ytP.coverT=setTimeout(ytCover,left+50)}
  c.hidden=false;if(c.dataset.mode===mode)return;c.dataset.mode=mode;
  c.setAttribute('aria-label',mode==='play'?'Mettre en pause':mode==='end'&&!yt.fromDraw?'Rejouer':'Lancer la vidéo');
  if(mode==='play'){c.innerHTML='';return}
  const yt1='<span class="pl-c-yt">Vidéo YouTube</span>';
  const title='<p class="cur-song">'+esc(yt.s.title)+'</p><p class="cur-artist">'+esc(yt.s.artist||'Artiste inconnu')+'</p>';
  let inner='';
  if(mode==='go')inner='<p class="cur-h bungee">C\'est parti&#8239;!</p>';
  else if(mode==='start')inner=playerWhoHTML('av48')+'<p class="cur-h bungee">Prêt ?</p>'+title+'<span class="pl-c-btn btn main">'+IC.play+'Lancer la vidéo</span>';
  else if(mode==='pause')inner=playerWhoHTML('av48')+'<p class="cur-h bungee">En pause</p>'+title+'<span class="pl-c-btn btn main">'+IC.play+'Reprendre</span>';
  else if(mode==='end'){
    if(yt.fromDraw)inner=CONFETTI+'<p class="cur-h bungee">Bravo&#8239;!</p><p class="cur-msg">La roue arrive…</p><div class="seek"><span></span></div>';
    else inner=CONFETTI+'<p class="cur-h bungee">Bravo&#8239;!</p>'+title+'<span class="pl-c-btn btn main">↺ Rejouer</span>';
  }
  c.innerHTML='<div class="pl-curtain">'+inner+yt1+'</div>';
}
function ytWatchPlay(){clearTimeout(ytP.check);ytP.check=setTimeout(()=>{if(!(ytP.real===1||ytP.real===3)&&yt){ytP.noCover=true;yt.msg='Touche la vidéo pour la lancer.';ytCover();renderPlayer()}},2500)}
window.addEventListener('message',e=>{
  if(e.origin!==YT_HOST||!ytP.win||e.source!==ytP.win)return;
  let d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data}catch(x){return}if(!d||typeof d!=='object')return;
  if(!ytP.ready){ytP.ready=true;clearInterval(ytP.hello)}
  const i=d.info;
  const prev=ytP.real;
  if(d.event==='onStateChange'&&typeof i==='number')ytP.state=ytP.real=i;
  else if(d.event==='onError'&&yt){const cn=ytChanOf(yt);if(cn)ytChanBump(cn,-1);ytNext(true)}
  else if(i&&typeof i==='object'){if(typeof i.playerState==='number')ytP.state=ytP.real=i.playerState;if(typeof i.currentTime==='number'&&!pvDrag)ytP.cur=i.currentTime;if(typeof i.duration==='number'&&i.duration>0)ytP.dur=i.duration;if(typeof i.muted==='boolean')ytP.muted=i.muted}
  const on=x=>x===1||x===3;if(on(ytP.real)&&!on(prev)){
    ytP.since=Date.now();ytP.first=!ytP.played&&ytP.cur<8;ytP.played=true;
    if(yt)plOnPlayStart(ytP.first); // début de lecture : barre + défi visibles 4 s (ou minuteur relancé à la reprise)
    if(yt&&yt.fromDraw)gameCommitDraw(yt);
    if(yt&&!ytP.chanDone){const cn=ytChanOf(yt);if(cn){ytChanBump(cn,1);ytP.chanDone=true}}
  }
  if(yt&&ytP.real===2&&prev!==2)plPause(); // pause : la barre (et le défi) restent visibles, sans minuteur
  const hasCur=!!(i&&typeof i==='object'&&typeof i.currentTime==='number');
  if(yt){
    // comptage aux deux tiers : seulement sur un temps de lecture réellement rapporté par le lecteur, qui avance en lecture.
    // Après un saut ±10 s (seekPend) : on mémorise le temps visé (seekTo) et on ignore tout rapport tant que le temps
    // rapporté n'a pas rejoint la cible (tolérance 2 s) ou que 3 s ne se sont pas écoulées ; ensuite seulement, la lecture doit avancer.
    if(hasCur){
      if(pvDrag){ytP.lastRep=ytP.cur}
      else if(ytP.seekPend){
        const reached=Math.abs(ytP.cur-ytP.seekTo)<=2;
        if(reached||Date.now()>ytP.seekUntil)ytP.seekPend=false;
        ytP.lastRep=ytP.cur;
      }
      else{
        const playing=ytP.state===1||ytP.state===3;
        if(playing&&ytP.cur>ytP.lastRep)ytCount();
        ytP.lastRep=ytP.cur;
      }
    }
    // fin de la vidéo : la chanson est comptée si ce n'est pas déjà fait ; sur un tirage, rideau « Bravo ! » 3,5 s puis retour au tirage
    if(ytP.state===0&&prev!==0&&ytP.played&&!ytP.endDone){
      ytP.endDone=true;ytCount();
      if(yt.fromDraw){const k=ytShown;clearTimeout(ytP.endT);ytP.endT=setTimeout(()=>{if(yt&&ytShown===k){if(party&&party.cur&&!party.cur.none)partyDone();closePlayer()}},3500)}
    }
    syncLay();ytBar();
  }
});
function ytSeek(to){ytP.seekPend=true;ytP.seekTo=to;ytP.seekUntil=Date.now()+3000}
function ytControl(c){
  if(c==='play'){if(ytP.state===1||ytP.state===3){ytCmd('pauseVideo');ytP.state=2}else if(ytP.state===0){ytP.endDone=false;clearTimeout(ytP.endT);ytSeek(0);ytCmd('seekTo',[0,true]);ytCmd('playVideo');ytP.state=1;ytWatchPlay()}else{ytCmd('playVideo');ytP.state=1;ytWatchPlay()}}
  else if(c==='restart'){ytP.endDone=false;clearTimeout(ytP.endT);ytSeek(0);ytCmd('seekTo',[0,true]);ytCmd('playVideo');ytP.cur=0;ytP.state=1;ytWatchPlay()}
  else if(c==='back'){ytP.cur=Math.max(0,ytP.cur-10);ytSeek(ytP.cur);ytCmd('seekTo',[ytP.cur,true])}
  else if(c==='fwd'){ytP.cur=Math.min(Math.max(0,ytP.dur-1),ytP.cur+10);ytSeek(ytP.cur);ytCmd('seekTo',[ytP.cur,true])}
  else if(c==='mute'){ytCmd(ytP.muted?'unMute':'mute');ytP.muted=!ytP.muted}
  if(ytP.state===2)plPause();
  ytBar();
}
function renderPlayer(){
  const y=yt,box=$('#player');if(!y||box.hidden)return;
  const vbox=box.querySelector('.pl-video');
  const vk=y.vid||('-'+y.busy+(y.list?y.list.length:''));
  if(ytShown!==vk){
    ytShown=vk;
    ytBarReset();
    // télé : la vidéo attend le rideau « Prêt ? » (bouton « Lancer la vidéo ») ; téléphone et ordinateur : lecture automatique
    const auto=isTvUi()?'0':'1';
    vbox.innerHTML=y.vid?'<iframe tabindex="-1" src="'+YT_HOST+'/embed/'+y.vid+'?autoplay='+auto+'&playsinline=1&rel=0&controls=0&fs=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'" title="Vidéo karaoké : '+esc(y.s.title)+'" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button class="pl-cover" type="button" data-yc="play" hidden></button>'
      :'';
  }
  const frame=box.querySelector('.pl-frame');frame.classList.toggle('on',!!y.vid);frame.classList.add('bulbs');
  vbox.classList.toggle('on',!!y.vid);
  if(y.vid&&ytShown===vk&&!ytP.win)ytHello();
  const empty=box.querySelector('#pl-empty');
  if(empty){
    empty.hidden=!!y.vid;
    if(!y.vid)empty.innerHTML='<p class="pl-big">'+(y.busy?'Recherche de la vidéo karaoké…':'Pas encore de vidéo pour cette chanson')+'</p>'+(y.msg?'<p class="pl-err">'+esc(y.msg)+'</p>':'');
  }
  // titre et artiste (barre téléphone, bande ordinateur, aria)
  box.querySelector('#pl-pc-h').textContent=y.s.title;
  box.querySelector('#pl-pc-a').textContent=y.s.artist||'Artiste inconnu';
  box.querySelector('#pl-bt').textContent=y.s.title;
  box.querySelector('#pl-ba').textContent=y.s.artist||'Artiste inconnu';
  box.setAttribute('aria-label','Vidéo : '+y.s.title+(y.s.artist?' — '+y.s.artist:''));
  // pastille « Au tour de Léa » avec avatar (bande ordinateur et barre plein écran ; chanteur gardé à l'ouverture : ne change pas après le comptage)
  for(const wid of ['pl-who','pl-who-bar']){
    const w=box.querySelector('#'+wid);
    if(y.fromDraw&&w){w.hidden=false;w.outerHTML=playerWhoHTML('av32').replace('<span class="tagpill','<span id="'+wid+'" class="tagpill')}
    else if(w)w.hidden=true;
  }
  // défi (masqué tant qu'aucun défi n'existe)
  const df=playerDefi();
  box.querySelectorAll('.pvdefi').forEach(e=>{e.hidden=!df;const t=e.querySelector('.pvdefi-t');if(t)t.textContent=df||''});
  const bar=box.querySelector('#pl-bar');bar.hidden=!(y.vid&&ytP.ready);
  box.querySelectorAll('[data-ytmore]').forEach(b=>{b.disabled=!!y.busy});
  box.querySelector('#pl-msg').textContent=(y.msg||'')+(y.busy&&y.vid?' Recherche…':'');
  syncLay();
  placeVideoBulbs();
  ytBar();
}
window.addEventListener('resize',()=>{if($('#player').hidden)return;fitPlayer();syncLay();pvNarrow();placeVideoBulbs()});
window.addEventListener('orientationchange',()=>{if(!$('#player').hidden)setTimeout(()=>{syncLay();pvNarrow();placeVideoBulbs()},60)});
function closePlayer(){
  const b=$('#player');if(b.hidden||b.classList.contains('closing'))return;
  exitFull();
  lockLand(false);rotPaused=false;clearTimeout(plMenuT);plManualGuard=null;pcBarHover=false;b.classList.remove('menu');clearTimeout(ytP.endT);ytP.endT=null;
  const finish=()=>{
    if(playerCloseT){clearTimeout(playerCloseT);playerCloseT=null}
    b.classList.remove('closing');b.classList.remove('rot-on');b.classList.remove('pl-full');b.hidden=true;keepAwake(false);b.querySelector('.pl-video').innerHTML='';ytBarReset();ytShown=null;const y=yt;yt=null;if(fsEl()===b)exitFull();if(y&&y.mid&&$('#sheet-box').dataset.kind==='song'&&!$('#sheet').hidden){const fr=fiche?fiche.friend:'';openSheet(y.mid,{friend:fr})}
    if(typeof tvCat!=='undefined'&&tvCat.open)setTimeout(()=>{try{tvCatFocus()}catch(e){}},0);
    if(pcTwo()&&!tvUi()&&$('#v-catalogue')&&!$('#v-catalogue').hidden)try{paneSync()}catch(e){}
    // points gagnés (#33) : seulement quand le lecteur s'est fermé, jamais pendant la vidéo ;
    // s'il y a un défi, la carte « Défi réussi ? » vient d'abord (finishGain)
    if(pendingGain){const q=pendingGain;pendingGain=null;finishGain(q)}
    if(window.KARA_SON)KARA_SON.update();
  };
  if(prefersReduced()){finish();return}
  b.classList.add('closing');playerCloseT=setTimeout(finish,180);
}
let pcWinMx=null,pcWinMy=null;
$('#player').addEventListener('mousemove',e=>{
  if(!yt||!yt.vid)return;
  if(pcFsOn()){if(plGuardBlocks(e.clientX,e.clientY))return;plShow();return}
  const P=$('#player');
  if(!P.hidden&&playerLay()==='pc'&&!P.classList.contains('pl-full')){
    if(plGuardBlocks(e.clientX,e.clientY))return;
    if(pcWinMx===null){pcWinMx=e.clientX;pcWinMy=e.clientY;return}
    if(Math.hypot(e.clientX-pcWinMx,e.clientY-pcWinMy)<6)return;
    pcWinMx=e.clientX;pcWinMy=e.clientY;plShow();
  }
});
$('#pl-bar').addEventListener('mouseenter',()=>{if(!pcFsOn())return;pcBarHover=true;clearTimeout(plMenuT)});
$('#pl-bar').addEventListener('mouseleave',()=>{if(!pcFsOn())return;pcBarHover=false;if(yt&&yt.vid&&$('#player').classList.contains('menu'))plSchedule()});
// barre de défilement du lecteur (#63) : glissement au doigt / à la souris, clavier (◀ ▶ = ±10 s, Début/Fin) ; la télécommande télé garde ◀ ▶ = ±10 s
function pvFrac(trk,e){
  const r=trk.getBoundingClientRect(),z=tvScale();
  let left=r.left,width=r.width;
  // anciens WebView (Chrome < 128) : le zoom CSS n'est pas standardisé, getBoundingClientRect() peut rester en pixels de mise en page
  if(z>1&&trk.offsetWidth>0){
    const vis=trk.offsetWidth*z;
    if(Math.abs(r.width-vis)>2&&Math.abs(r.width-trk.offsetWidth)<Math.abs(r.width-vis)){left*=z;width*=z}
  }
  return Math.max(0,Math.min(1,(e.clientX-left)/Math.max(1,width)));
}
function pvStart(trk,e){
  if(!yt||!yt.vid||!(ytP.dur>0))return;
  if(e.pointerType==='mouse'&&e.button!==0)return;
  e.preventDefault();
  try{trk.setPointerCapture(e.pointerId)}catch(x){}
  pvDrag={trk,id:e.pointerId,t:pvFrac(trk,e)*ytP.dur};
  trk.classList.add('drag');
  plShow();
  ytBar();
}
function pvMove(e){
  if(!pvDrag||e.pointerId!==pvDrag.id||!(ytP.dur>0))return;
  pvDrag.t=pvFrac(pvDrag.trk,e)*ytP.dur;
  ytBar();
}
function pvEnd(e){
  if(!pvDrag||(e&&e.pointerId!==undefined&&e.pointerId!==pvDrag.id))return;
  const trk=pvDrag.trk,id=pvDrag.id,dur=ytP.dur;
  const t=Math.min(Math.max(0,dur-1),Math.max(0,pvDrag.t));
  pvDrag=null;
  trk.classList.remove('drag');
  try{trk.releasePointerCapture(id)}catch(x){}
  plShow();
  if(!(dur>0)||!yt||!yt.vid){ytBar();return}
  ytP.cur=t;ytSeek(t);ytCmd('seekTo',[t,true]);ytBar();
}
function pvCancel(e){
  if(!pvDrag||(e&&e.pointerId!==undefined&&e.pointerId!==pvDrag.id))return;
  const trk=pvDrag.trk,id=pvDrag.id;
  pvDrag=null;
  trk.classList.remove('drag');
  try{trk.releasePointerCapture(id)}catch(x){}
  plShow();
  ytBar();
}
document.querySelectorAll('#player .pvtrk').forEach(trk=>{
  trk.addEventListener('pointerdown',e=>pvStart(trk,e));
  trk.addEventListener('pointermove',pvMove);
  trk.addEventListener('pointerup',pvEnd);
  trk.addEventListener('pointercancel',pvCancel);
  trk.addEventListener('lostpointercapture',()=>{if(pvDrag&&pvDrag.trk===trk)pvCancel()});
  trk.addEventListener('keydown',e=>{
    if(!yt||!yt.vid||!(ytP.dur>0))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();ytControl(e.key==='ArrowLeft'?'back':'fwd');return}
    if(e.key==='Home'||e.key==='End'){
      e.preventDefault();e.stopPropagation();
      const t=e.key==='Home'?0:Math.max(0,ytP.dur-1);
      ytP.cur=t;ytSeek(t);ytCmd('seekTo',[t,true]);ytBar();
    }
  });
});
$('#player').addEventListener('click',async e=>{
  // barre ou pastille du défi : le fond et la pastille masquent tout de suite barre + défi ; les boutons,
  // la barre de défilement (étiquettes de temps comprises) et la pastille du chanteur gardent leur action et prolongent le minuteur
  const overlay=e.target.closest('.pvbar,.pvdefi');
  if(overlay){
    const P=$('#player'),pcWin=playerLay()==='pc'&&!P.classList.contains('pl-full'),defi=!!e.target.closest('.pvdefi');
    const keep=e.target.closest('button,a,input,select,textarea,[role="slider"],.pvsc,.tagpill');
    if(!keep&&(!pcWin||defi)){plHideManual(e);return}
    if(keep&&!e.target.closest('button,a')){plShow();return}
    if(pcWin&&!defi&&!keep)return; // fond de la bande PC fenêtre : la bande reste toujours visible
  }else if(pcFsOn()&&yt&&yt.vid)plShow();
  const t=e.target.closest('button,a');if(!t||!yt)return;
  if(t.classList.contains('pl-cover')){
    // téléphone couché : toucher la vidéo réaffiche la barre (et le défi) 4 s ; sinon : lancer / mettre en pause / rejouer
    if(playerLay()==='phone'&&(t.dataset.mode==='play'||t.dataset.mode==='go')){plShow();return}
    ytControl('play');return;
  }
  if(t.hasAttribute('data-ytclose'))closePlayer();
  else if(t.hasAttribute('data-ytmore')){ytNext(false).then(()=>{if(yt)plShow()})}
  else if(t.dataset.yc){ytControl(t.dataset.yc);plShow()}
});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#player').hidden&&$('#saisie').hidden){e.stopImmediatePropagation();const P=$('#player');if(fsEl()===P){exitFull();return}const m=$('#novideo');if(m&&!m.hidden)closeNoVideo();closePlayer()}},true);

/* démarrage */
if(window.KARA_SON){KARA_SON.setContexte(musicCtx);KARA_SON.setBloque(()=>!$('#player').hidden)}
loadLocal();
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{try{placeSndbar()}catch(e){}try{fitSetSummary()}catch(e){}}).catch(()=>{});
addEventListener('load',()=>{try{placeSndbar()}catch(e){}try{fitSetSummary()}catch(e){}});
loadArtistIdeasCache();
ensureArtLangVersion();
for(let pass=0;pass<2;pass++)for(const id of Object.keys(songs))songs[id]=withLang(id,pass?{...songs[id],...(songs[id].langAuto&&!songs[id].lang?{lang:''}:{})}:songs[id]);
saveLocal();render();
showSync();
for(const id of Object.keys(songs)){if(songs[id].mood==='triste')songs[id]={...songs[id],mood:'doux'};songs[id]=withMood(songs[id])}saveLocal();render();renderSugg();
$('#reclass').addEventListener('click',reclassifyAll);
$('#recheck-btn').addEventListener('click',recheckManual);
loadQ();showQueue();if(pendingList().length)runQueue();
try{renderRecheck()}catch(e){}
try{recheckAll()}catch(e){}
try{langFixAll()}catch(e){}
try{infoCatchUp()}catch(e){}
addEventListener('online',()=>{try{dzInfoPause=0;dzWake++;ambOffUntil=0;recheckFailUntil=0;recheckAll()}catch(e){}try{langFixAll()}catch(e){}if(accUid&&canSync){if(fbUser&&fbRef){try{pullNow()}catch(e){}}else try{infoCatchUp()}catch(e){}}else try{infoCatchUp()}catch(e){}});
if(accUid&&canSync)loadFb();


// --- Importer une playlist YouTube depuis le compte Google ---
/* L'appli demande à Google la permission de LIRE les playlists YouTube (youtube.readonly : rien n'est modifié sur YouTube).
   Sur le site : fenêtre Google via une 2e connexion Firebase « jetable » (en mémoire seulement), qui ne touche pas au compte
   connecté dans l'appli. Dans l'appli Android : fenêtre Google native. Le jeton reçu dure 1 heure, gardé en mémoire seulement.
   Chaque vidéo devient une chanson du catalogue (titre et artiste lus dans le titre de la vidéo, puis complétés par iTunes)
   avec la vidéo comme lien karaoké : le lecteur jouera exactement cette vidéo. */
const YT_SCOPE='https://www.googleapis.com/auth/youtube.readonly',YT_API='https://www.googleapis.com/youtube/v3/';
let ytTok=null,ytAuthInst=null,ytPls=null,ytImpBusy=false;
function ytChannelArtist(c){return String(c||'').replace(/\s+-\s+(Topic|Sujet)$/i,'').replace(/\s*vevo$/i,'').replace(/\s*\b(official|officiel(le)?)\b.*$/i,'').trim()}
function fromYtVideo(title,channel){
  title=String(title||'').trim();channel=String(channel||'').trim();
  if(!title||!channel)return null; // vidéo supprimée ou privée : YouTube ne donne plus sa chaîne
  const k=fromKaraokeChannel(title,channel);if(k)return k.title?k:null;
  if(/\s+-\s+(Topic|Sujet)$/i.test(channel))return{title:stripVersions(title),artist:ytChannelArtist(channel)};
  // reprise : la chaîne est l'interprète de la reprise, on garde l'artiste d'origine lu dans le titre
  let cover=false,t=title;
  const covCut=(re)=>{t=t.replace(re,()=>{cover=true;return''})};
  covCut(/\s*\|\s*(?:cover|reprise)\b[^|]*/gi);
  covCut(/\s*[\(\[][^()\[\]]*\b(?:cover|reprise)(?:\s+(?:by|par)\s+[^()\[\]]*)?[\)\]]/gi);
  covCut(/\s+[-–—]\s*(?:cover|reprise)\s+(?:by|par)\s+[^|()\[\]]*/gi);
  covCut(/\s+\b(?:cover|reprise)\s+(?:by|par)\s+[^|()\[\]]*$/gi);
  t=stripVersions(t.split('|')[0]).trim();
  // forme Artiste "Titre" / Artiste « Titre » / Artiste “Titre” (seulement sans tiret avant le guillemet ouvrant)
  const qm=t.match(/^(.+?)\s*["“«]\s*(.+?)\s*["”»]\s*$/);
  if(qm&&!/(?:^|\s)[-–—](?:\s|$)/.test(qm[1])){const a=qm[1].replace(/["“”«»]/g,'').replace(/\s+/g,' ').trim(),b=qm[2].replace(/["“”«»]/g,'').replace(/\s+/g,' ').trim();if(a&&b)return{title:b,artist:a}}
  const tt=t.replace(/["“”«»]/g,'').replace(/\s+/g,' ').trim(),parts=tt.split(/\s+[-–—]\s+/),ch=norm(ytChannelArtist(channel));
  if(parts.length>=2){const a=parts[0].trim(),b=parts.slice(1).join(' - ').trim(),na=norm(a),nb=norm(b);
    if(ch&&!cover&&nb&&(ch.includes(nb)||nb.includes(ch))&&!(na&&(ch.includes(na)||na.includes(ch))))return{title:a,artist:b};
    return{title:b,artist:a}}
  if(cover)return{title:tt,artist:''};
  return{title:tt,artist:ytChannelArtist(channel)};
}
async function ytAuth(){
  if(TEST&&typeof TEST.ytToken==='string')return TEST.ytToken;
  if(ytTok&&ytTok.until>Date.now())return ytTok.t;
  const NG=nativeGoogle();let t='';
  if(NG){const r=await NG.signInWithGoogle({skipNativeAuth:true,scopes:[YT_SCOPE]});t=r&&r.credential&&r.credential.accessToken||''}
  else{
    const f=await loadFb();
    if(!ytAuthInst){const app=f.initializeApp(FBCONF,'youtube');ytAuthInst=f.initializeAuth(app,{persistence:f.inMemoryPersistence,popupRedirectResolver:f.browserPopupRedirectResolver});ytAuthInst.languageCode='fr'}
    const p=new f.GoogleAuthProvider();p.addScope(YT_SCOPE);p.setCustomParameters({prompt:'select_account'});
    const res=await f.signInWithPopup(ytAuthInst,p),c=f.GoogleAuthProvider.credentialFromResult(res);t=c&&c.accessToken||'';
    f.signOut(ytAuthInst).catch(()=>{});
  }
  if(!t)throw Object.assign(new Error('jeton'),{code:'yt/no-token'});
  ytTok={t,until:Date.now()+50*60000};return t;
}
async function ytApi(path){
  const tok=await ytAuth();let r;
  try{r=await withTimeout(fetch(YT_API+path,{headers:{Authorization:'Bearer '+tok}}),20000)}catch(e){throw Object.assign(new Error('réseau'),{code:'yt/network'})}
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const er=j&&j.error||{},why=(er.errors&&er.errors[0]&&er.errors[0].reason)||'';if(r.status===401)ytTok=null;
    throw Object.assign(new Error(er.message||'YouTube'),{code:'yt/'+(r.status===401?'expired':why||r.status)})}
  return j;
}
function ytImpMsg(e){
  const c=String(e&&e.code||'');
  if(/popup-closed|cancelled-popup|cancel|dismiss|annul/i.test(c+' '+String(e&&e.message||'')))return'Connexion à Google annulée.';
  return({'auth/popup-blocked':'Le navigateur a bloqué la fenêtre Google : touche encore une fois le bouton.',
    'auth/unauthorized-domain':'Cette adresse n\'est pas autorisée par Firebase (domaines autorisés) : '+location.hostname+'.',
    'auth/network-request-failed':'Pas de connexion Internet pour l\'instant.','yt/network':'Pas de connexion à YouTube pour l\'instant.',
    'yt/no-token':'Google n\'a pas donné l\'accès à YouTube. Réessaie et coche l\'accès à YouTube si Google le demande.',
    'yt/expired':'L\'accès à YouTube a expiré : touche encore une fois le bouton.',
    'yt/insufficientPermissions':'Google n\'a pas donné l\'accès à YouTube. Réessaie et coche l\'accès à YouTube si Google le demande.',
    'yt/ACCESS_TOKEN_SCOPE_INSUFFICIENT':'Google n\'a pas donné l\'accès à YouTube. Réessaie et coche l\'accès à YouTube si Google le demande.',
    'yt/youtubeSignupRequired':'Ce compte Google n\'a pas encore de chaîne YouTube, donc pas de playlist.','yt/channelNotFound':'Ce compte Google n\'a pas encore de chaîne YouTube, donc pas de playlist.',
    'yt/quotaExceeded':'YouTube a atteint sa limite du jour pour l\'appli. Réessaie demain.',
    'yt/accessNotConfigured':'L\'accès à YouTube n\'est pas activé dans le projet Google de l\'appli.'})[c]||'YouTube n\'a pas répondu ('+c.replace(/^(yt|auth)\//,'')+'). Réessaie dans un instant.';
}
async function openYtPlaylists(){
  if(ytImpBusy)return;ytImpBusy=true;
  const tv=document.documentElement.classList.contains('tv'),msg=$('#imp-msg'),b=$('#imp-yt');if(b)b.disabled=true;
  const say=t=>{if(msg)msg.textContent=t;if(tv&&ytTvActive()){tvProf.ytMsg=t;renderTvProf()}};
  say('Connexion à Google…');
  try{
    const list=[];
    try{const ch=await ytApi('channels?part=contentDetails&mine=true'),lk=ch.items&&ch.items[0]&&ch.items[0].contentDetails&&ch.items[0].contentDetails.relatedPlaylists&&ch.items[0].contentDetails.relatedPlaylists.likes;
      if(lk)list.push({id:lk,name:'Vidéos que j\'aime',n:null,img:'',likes:true})}catch(e){if(/^yt\/(network|expired|no-token|quotaExceeded|accessNotConfigured|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT)$|^auth\//.test(String(e.code))||/cancel|annul|dismiss/i.test(String(e.code)+String(e.message)))throw e}
    say('Lecture de tes playlists…');let page='';
    for(let i=0;i<4;i++){const j=await ytApi('playlists?part=snippet,contentDetails&mine=true&maxResults=50'+(page?'&pageToken='+encodeURIComponent(page):''));
      for(const p of j.items||[]){const th=p.snippet&&p.snippet.thumbnails||{},u=(th.medium||th.default||{}).url||'';
        list.push({id:String(p.id),name:String(p.snippet&&p.snippet.title||'Playlist'),n:p.contentDetails?+p.contentDetails.itemCount||0:null,img:/^https:\/\/i\.ytimg\.com\//.test(u)?u:''})}
      page=j.nextPageToken;if(!page)break}
    ytPls=list;
    const note=list.length?(tv?'Choisis une playlist et appuie sur OK pour ajouter ses chansons.':'Touche une playlist pour ajouter ses chansons.'):'Aucune playlist trouvée sur ce compte YouTube.';
    if(tv){
      if(ytTvActive()){tvProf.ytFocus=list.length?'pl:0':'login';tvProf.ytMsg=note;renderTvProf()}
    }else{if(msg)msg.textContent='';renderYtSheet(note)}
  }catch(e){
    const er=ytImpMsg(e);
    if(tv){if(ytTvActive()){tvProf.ytFocus='login';tvProf.ytMsg=er;renderTvProf()}}
    else if(msg)msg.textContent=er;
  }
  finally{ytImpBusy=false;if(b)b.disabled=false}
}
function renderYtSheet(note){
  const box=$('#sheet-box');box.dataset.kind='ytpl';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">Playlist YouTube</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<p class="msg" id="ytp-msg" role="status">'+esc(note||'')+'</p><ul class="srows ytpllist">'
   +(ytPls||[]).map((p,i)=>{
     const cover=p.likes?'<span class="pic ytcover" aria-hidden="true">'+ic('thumbs-up')+'</span>':p.img?'<span class="pic ytcover" aria-hidden="true"><img alt="" loading="lazy" src="'+esc(p.img)+'"></span>':'<span class="pic ytcover" aria-hidden="true"><b>'+initial(p.name.replace(/^👍\s*/,''))+'</b></span>';
     const sub=p.done?p.done:(p.n===null?'Playlist':p.n+' vidéo'+(p.n>1?'s':''));
     return '<li><button class="srow ytplrow" type="button" data-ytimp="'+i+'"'+(p.done?' aria-pressed="true"':'')+'>'+cover+'<span class="srow-t"><span class="srow-title">'+esc(p.name)+'</span><span class="srow-sub">'+esc(sub)+'</span></span>'+(p.done?'<span class="pill soft"><svg class="ic" aria-hidden="true"><use href="#i-check"></use></svg>Importée</span>':'<svg class="ic caret" aria-hidden="true"><use href="#i-caret-right"></use></svg>')+'</button></li>';
   }).join('')
   +'</ul><p class="hint">L\'appli lit seulement tes playlists, elle ne change rien sur YouTube. Les vidéos privées ou supprimées sont ignorées.</p>';
  showSheet();
}
// lit une playlist et ajoute ses nouvelles chansons ; renvoie le résumé (« 3 chansons ajoutées · 1 déjà là. »)
async function ytImportList(p,say){
  const rows=[];let page='',seen=0,skip=0;
  for(let k=0;k<10;k++){say('Lecture de « '+p.name+' »… '+seen+' vidéo'+(seen>1?'s':''));
    const j=await ytApi('playlistItems?part=snippet&maxResults=50&playlistId='+encodeURIComponent(p.id)+(page?'&pageToken='+encodeURIComponent(page):''));
    for(const it of j.items||[]){seen++;const sn=it.snippet||{},vid=sn.resourceId&&sn.resourceId.videoId||'',r=/^[A-Za-z0-9_-]{11}$/.test(vid)&&fromYtVideo(sn.title,sn.videoOwnerChannelTitle);
      if(r&&norm(r.title))rows.push({...r,link:'https://www.youtube.com/watch?v='+vid});else skip++}
    page=j.nextPageToken;if(!page)break}
  const {n,dup,linked}=addRows(rows);
  ytSaved=ytSaved.filter(x=>x.id!==p.id);ytSaved.unshift({id:p.id,name:p.name,at:today()});ytSaved=ytSaved.slice(0,30);saveYtSaved();renderYtSaved();
  return{n,text:!rows.length?'aucune chanson lisible.':(n?plural(n)+' ajoutée'+(n>1?'s':''):'aucune nouvelle chanson')+(dup?' · '+dup+' déjà là'+(linked?' (vidéo ajoutée à '+linked+')':''):'')+(skip?' · '+skip+' vidéo'+(skip>1?'s':'')+' ignorée'+(skip>1?'s':''):'')+'.'};
}
async function importYtPlaylist(i){
  const p=ytPls&&ytPls[i];if(!p||ytImpBusy)return;ytImpBusy=true;
  const tv=document.documentElement.classList.contains('tv'),msg=$('#imp-msg');
  const say=t=>{if(tv){if(ytTvActive()){tvProf.ytMsg=t;renderTvProf()}}else{const m=$('#ytp-msg');if(m)m.textContent=t}};
  try{
    const {n,text}=await ytImportList(p,say),t=text[0].toUpperCase()+text.slice(1);
    p.done=t;
    const line='Playlist « '+p.name+' » : '+text+(n?' Les pochettes et les années arrivent petit à petit.':'');
    if(msg)msg.textContent=line;
    if(tv){if(ytTvActive()){tvProf.ytMsg=line;tvProf.ytFocus='pl:'+i;renderTvProf()}}
    else if($('#sheet-box').dataset.kind==='ytpl'&&!$('#sheet').hidden)renderYtSheet('« '+p.name+' » : '+text);
  }catch(e){
    const er=ytImpMsg(e);
    if(tv){if(ytTvActive()){tvProf.ytMsg=er;renderTvProf()}}
    else say(er);
  }
  finally{ytImpBusy=false}
}
/* playlists déjà importées (sur cet appareil) : « Mettre à jour » relit la playlist et n'ajoute que les nouvelles chansons */
let ytSaved=[];
try{const v=JSON.parse(localStorage.getItem('karaoke-ytpl')||'[]');if(Array.isArray(v))ytSaved=v.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string')}catch(e){}
function saveYtSaved(){try{localStorage.setItem('karaoke-ytpl',JSON.stringify(ytSaved))}catch(e){}}
const frDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.slice(8,10)+'/'+d.slice(5,7):'';
function renderYtSaved(){
  const box=$('#yt-saved');if(!box)return;const hide=!!($('#imp-yt')&&$('#imp-yt').hidden);
  box.hidden=!ytSaved.length||hide;
  box.innerHTML=ytSaved.length?'<div class="secblock"><div class="seclab">Playlists importées</div><ul class="srows ytsaved">'
   +ytSaved.map((p,i)=>'<li class="ytitem"><div class="srow ytrow"><span class="pic ytcover" aria-hidden="true"><b>'+initial(p.name)+'</b></span><div class="srow-t"><div class="srow-title">'+esc(p.name)+'</div><div class="srow-sub">'+(p.at?'mise à jour le '+frDate(p.at):'playlist importée')+'</div></div><button class="iconbtn plain" type="button" data-ytforget="'+i+'" aria-label="Oublier cette playlist">'+IC.x+'</button></div><button class="btn-link ytup" type="button" data-ytup="'+i+'">'+ic('arrow-clockwise')+'Mettre à jour</button></li>').join('')+'</ul>'
   +(ytSaved.length>1?'<button class="btn ytall" type="button" data-ytup="all">'+ic('arrow-clockwise')+'Tout mettre à jour</button>':'')+'</div>':'';
}
async function forgetYtSaved(i){
  if(ytImpBusy)return;
  const p=ytSaved[i];if(!p)return;
  const ok=await askYesNo('',{title:'Oublier « '+p.name+' » ?',sub:'Elle ne sera plus listée dans Importer (tu pourras la réimporter en te connectant à Google).',yes:'Oublier',no:'Garder',danger:true});
  if(!ok)return;
  const idx=ytSaved.findIndex(x=>x.id===p.id);if(idx<0)return;
  ytSaved.splice(idx,1);saveYtSaved();renderYtSaved();
  const next=[...document.querySelectorAll('#yt-saved [data-ytforget]')][idx]||$('#imp-yt');
  if(next)try{next.focus({preventScroll:true})}catch(e){}
}
async function ytUpdate(which){
  if(ytImpBusy)return;const list=which==='all'?ytSaved.slice():[ytSaved[+which]].filter(Boolean);if(!list.length)return;
  ytImpBusy=true;const tv=document.documentElement.classList.contains('tv'),msg=$('#imp-msg');
  const say=t=>{if(msg)msg.textContent=t;if(tv&&ytTvActive()){tvProf.ytMsg=t;renderTvProf()}};
  const btns=[...document.querySelectorAll('#yt-saved button,#imp-yt')];btns.forEach(b=>b.disabled=true);
  const out=[];let total=0;
  try{
    say('Connexion à Google…');await ytAuth();
    for(const p of list){try{const r=await ytImportList(p,say);total+=r.n;out.push('« '+p.name+' » : '+r.text)}
      catch(e){if(/^yt\/(\d+|playlistNotFound)$/.test(String(e.code))){out.push('« '+p.name+' » : introuvable sur YouTube (supprimée ou privée ?).')}else throw e}}
    say(out.join(' ')+(total?' Les pochettes et les années arrivent petit à petit.':''));
  }catch(e){say((out.length?out.join(' ')+' ':'')+ytImpMsg(e))}
  finally{ytImpBusy=false;document.querySelectorAll('#yt-saved button,#imp-yt').forEach(b=>b.disabled=false)}
}
$('#yt-saved').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.ytup)ytUpdate(t.dataset.ytup);
  else if(t.dataset.ytforget&&!ytImpBusy)forgetYtSaved(+t.dataset.ytforget)});
$('#imp-yt').addEventListener('click',openYtPlaylists);
$('#sheet').addEventListener('click',e=>{const t=e.target.closest('[data-ytimp]');if(t&&$('#sheet-box').dataset.kind==='ytpl')importYtPlaylist(+t.dataset.ytimp)});
if(!(TEST&&typeof TEST.ytToken==='string')&&(/KararouletteApp/.test(navigator.userAgent)?!nativeGoogle():!canSync)){$('#imp-yt').hidden=true;$('#imp-yt-hint').hidden=true}
renderYtSaved();

// --- Appli Android (téléphone / Android TV) : le site est affiché dans l'enveloppe « KararouletteApp » ---
{const app=/KararouletteApp/.test(navigator.userAgent)||document.documentElement.classList.contains('tv');var tvBack=null,tvAux=null,tvFocus=null,tvSaisie=null,tvSearch=null,tvOpenSaisie=null;
if(app){
  // Android TV : pas d'écran tactile -> grand halo de sélection autour de ce que la télécommande vise
  if(navigator.maxTouchPoints===0&&Math.min(screen.width,screen.height)>=500)document.documentElement.classList.add('tv');
  if(document.documentElement.classList.contains('tv')){
    // sélection : au lancement (et si le focus se perd sur le fond de la page), aller sur l'action principale de l'écran :
    // #spot, sinon le premier bouton principal visible, sinon l'onglet actif. Jamais pendant une saisie ni une fenêtre ouverte.
    const tvVis=e=>{if(!e||e.disabled||e.hidden)return false;if(e.closest('[hidden],[inert]'))return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
    const tvView=()=>['tirage','catalogue','reglages'].find(x=>{const e=$('#v-'+x);return e&&!e.hidden})||'tirage';
    const tvMain=allowTab=>{
      if(!$('#sheet').hidden||!$('#player').hidden||askNo||!$('#novideo').hidden||tvCat.open||tvProf.open)return null;        // fenêtre ouverte : on ne touche pas au focus
      if(document.querySelector('.gov,#gpodium,.gpts,#screen .anno-stage'))return null;      // écran du jeu (#33) : il pose son propre focus
      const V=$('#v-tirage');if(V.classList.contains('setopen')||tvSet.open)return null;      // réglages du tirage ouverts sur la télé
      const a=document.activeElement;
      if(a&&a!==document.body&&a!==document.documentElement)return null;      // déjà sur un champ, un bouton, un onglet : on ne vole pas le focus
      const view=tvView(),v=$('#v-'+view);
      let b=null;
      if(view==='tirage')b=[...v.querySelectorAll('#screen #spot:not([disabled]), #screen [data-ytdraw]:not([disabled])')].find(tvVis);
      if(view==='catalogue'){
        const sv=typeof tvSearchActive==='function'&&tvSearchActive()?$('#tv-search-view'):null;
        b=sv?[...sv.querySelectorAll('[data-tvsr-left], [data-tvsr-right], [data-tvsr-retry]')].find(tvVis):null;
        if(!b)b=[...v.querySelectorAll('#list .card, #empty-state .btn.main')].find(tvVis);
      }
      if(!b)b=[...v.querySelectorAll('.btn.main')].find(tvVis);
      if(!b&&allowTab)b=[...document.querySelectorAll('nav.tabs button[aria-selected=true]')].find(tvVis);
      return b||null;
    };
    tvFocus=allowTab=>{const b=tvMain(allowTab!==false);if(b)b.focus({preventScroll:true})};
    // accueil : flèche bas depuis la roulette -> « Réglages du tirage » (et flèche haut pour revenir)
    // puis flèche droite : « Réglages du tirage » -> Musique -> Sons, flèche gauche pour revenir
    document.addEventListener('keydown',e=>{
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp'&&e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      if(!$('#player').hidden||!$('#sheet').hidden||tvSet.open||askNo||!$('#novideo').hidden)return;
      const a=document.activeElement,spot=$('#screen #spot'),set=$('#set-open'),snd=$('#sndbar');
      const canSpot=!!spot&&tvVis(spot),canSet=!!set&&tvVis(set),canSnd=!!snd&&!snd.hidden&&tvVis(snd);
      if(e.key==='ArrowDown'&&canSpot&&canSet&&a===spot){e.preventDefault();set.focus({preventScroll:true});return}
      if(e.key==='ArrowUp'&&canSpot&&canSet&&a===set){e.preventDefault();spot.focus({preventScroll:true});return}
      if(!canSnd)return;
      const mus=$('#snd-mus'),fx=$('#snd-fx');
      if(e.key==='ArrowRight'&&canSet&&a===set&&mus){e.preventDefault();mus.focus({preventScroll:true})}
      else if(e.key==='ArrowRight'&&a===mus&&fx){e.preventDefault();fx.focus({preventScroll:true})}
      else if(e.key==='ArrowLeft'&&a===fx&&mus){e.preventDefault();mus.focus({preventScroll:true})}
      else if(e.key==='ArrowLeft'&&a===mus&&canSet){e.preventDefault();set.focus({preventScroll:true})}
    },true);
    // au lancement, quelques essais (la page et le tirage peuvent arriver après) : d'abord l'action principale,
    // puis l'onglet actif en dernier recours ; on s'arrête dès qu'un élément a le focus
    const tvTries=[[0,false],[150,false],[400,false],[800,false],[1600,true],[2600,true],[3600,true]].map(([t,allow])=>setTimeout(()=>{
      const a=document.activeElement;
      if(a&&a!==document.body&&a!==document.documentElement){tvTries.forEach(clearTimeout);return}
      tvFocus(allow);
      const b=document.activeElement;
      if(b&&b!==document.body&&b!==document.documentElement)tvTries.forEach(clearTimeout);
    },t));
    let tvFo=null;
    new MutationObserver(()=>{if(tvFo)return;tvFo=requestAnimationFrame(()=>{tvFo=null;tvFocus(false)})}).observe(document.body,{childList:true,subtree:true});
    // réglages du tirage sur la télé : écran dédié (liste à gauche, choix à droite), voir openTvSet / tvSetBack
    tvAux=()=>{if(!$('#sheet').hidden)return false;if(tvCat.open)return tvCatBack();if(typeof tvPl!=='undefined'&&tvPl.open)return tvPlBack();if(tvProf.open)return tvProfBack();if(tvSet.open)return tvSetBack();return false};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#sheet').hidden&&$('#player').hidden&&!askNo){if(tvCat.open){e.preventDefault();tvCatBack()}else if(typeof tvPl!=='undefined'&&tvPl.open){e.preventDefault();tvPlBack()}else if(tvProf.open){e.preventDefault();tvProfBack()}else if(tvSet.open){e.preventDefault();tvSetBack()}else if(typeof tvSearchActive==='function'&&tvSearchActive()){e.preventDefault();tvSearchClear(true)}}});
    // catalogue : ◀ ▶ sautent à la lettre précédente / suivante (tri par titre ou artiste)
    const letterOf=c=>{const t=c.querySelector($('#c-sort').value==='artist'?'.a':'.t');const ch=((t&&t.textContent)||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').charAt(0).toUpperCase();return /[A-Z]/.test(ch)?ch:'#'};
    let lt=null;
    const badge=l=>{let d=$('#tv-letter');if(!d){d=document.createElement('div');d.id='tv-letter';document.body.appendChild(d)}d.textContent=l;clearTimeout(lt);lt=setTimeout(()=>{const x=$('#tv-letter');if(x)x.remove()},900)};
    document.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      if(tvSearchActive())return;
      const a=document.activeElement;if(!a||!a.classList||!a.classList.contains('card')||!a.closest('#list'))return;
      if(!['title','artist'].includes($('#c-sort').value))return;
      const cards=[...document.querySelectorAll('#list .card')],i=cards.indexOf(a);if(i<0)return;
      const cur=letterOf(a);let j=i;
      if(e.key==='ArrowRight'){while(j<cards.length&&letterOf(cards[j])===cur)j++;if(j>=cards.length)return}
      else if(i>0&&letterOf(cards[i-1])===cur){while(j>0&&letterOf(cards[j-1])===cur)j--}
      else{if(i===0)return;const pl=letterOf(cards[i-1]);j=i-1;while(j>0&&letterOf(cards[j-1])===pl)j--}
      e.preventDefault();cards[j].focus();cards[j].scrollIntoView({block:'center'});badge(letterOf(cards[j]));
    },true);
    // champs de saisie : fermés tant qu'on n'appuie pas sur OK, pour que le clavier ne surgisse pas en passant dessus avec les flèches.
    // OK sur un champ ouvre l'écran « saisie » : dictée d'abord, clavier AZERTY en secours.
    const TXT='input:not([type]),input[type=text],input[type=search],input[type=url],input[type=email],input[type=password],input[type=number],textarea';
    const lock=()=>{
      document.querySelectorAll(TXT).forEach(e=>{if(!e.dataset.tvl){e.dataset.tvl='1';e.readOnly=true}});
      document.querySelectorAll('.favb:not([inert])').forEach(b=>{b.inert=true}); // le ♥ ne prend pas le focus : une seule étape par chanson
    };
    // ===== Saisie télé (dictée + clavier de secours) =====
    const S=$('#saisie'),SR=window.SpeechRecognition||window.webkitSpeechRecognition||null,SRP=(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.SpeechRecognition)||null;
    let saisie=null,sr=null,dictOn=false,kbLayer='abc',kbShift=false,srHandles=[];
    const KB_LETTERS=[['a','z','e','r','t','y','u','i','o','p'],['q','s','d','f','g','h','j','k','l','m'],['w','x','c','v','b','n',"'"]];
    const KB_ACC=['é','è','ê','à','â','ç','ù','ô','î','ï'];
    const KB_SYMS=[['0','1','2','3','4','5','6','7','8','9'],['@','.','-','_','/',':','+','~'],['!',',','?','=','&','%','#','(',')','*']];
    const saisieInfo=t=>{
      const id=t&&t.id||'';
      if(id==='q')return {title:'Chercher une chanson',ico:'#i-magnifying-glass',ph:'Titre ou artiste'};
      if(id==='dz-q')return {title:'Chercher une playlist',ico:'#i-magnifying-glass',ph:'Nom de la playlist'};
      if(id==='p-pseudo')return {title:'Pseudo',ico:'#i-user-circle',ph:'Ton pseudo'};
      if(id==='p-guest')return {title:'Nom de l\'invité',ico:'#i-user-circle',ph:'Prénom de l\'invité'};
      if(id==='acc-email')return {title:'E-mail',ico:'#i-envelope',ph:'Ton e-mail'};
      if(id==='acc-pass')return {title:'Mot de passe',ico:'#i-lock',ph:'Ton mot de passe'};
      if(id==='tvam-q')return {title:'Chercher un ami',ico:'#i-magnifying-glass',ph:'Pseudo de ton ami'};
      const lab=t&&t.getAttribute&&(t.getAttribute('aria-label')||'').trim();
      return {title:lab||'Écrire',ico:'#i-pencil-simple',ph:''};
    };
    // clavier télé : lettres (AZERTY), accents, symboles 123 ; touches data-kb (caractère, espace, del, clear, use) ou data-kbact (shift, layer, acc)
    function kbRender(){
      const box=document.getElementById('kb-rows');if(!box)return;
      const key=k=>'<button class="kbkey" type="button" data-kb="'+esc(k)+'">'+esc(k)+'</button>';
      const row=html=>'<div class="kb-row">'+html+'</div>';
      const layerRow=accPressed=>'<div class="kb-row kb-row4">'
        +'<button class="kbkey kb-wide" type="button" data-kbact="layer" data-layer="123">123</button>'
        +'<button class="kbkey kb-wide" type="button" data-kbact="acc" aria-pressed="'+accPressed+'">é è à</button>'
        +'<button class="kbkey kb-space" type="button" data-kb=" ">Espace</button>'
        +key('-')+key('&')+'</div>';
      let h='';
      if(kbLayer==='abc'){
        const letter=c=>{const ch=kbShift&&/[a-z]/i.test(c)?c.toUpperCase():c;return key(ch)};
        h+=row(KB_LETTERS[0].map(letter).join(''));
        h+=row(KB_LETTERS[1].map(letter).join(''));
        h+='<div class="kb-row">'
          +'<button class="kbkey kb-wide" type="button" data-kbact="shift" aria-pressed="'+kbShift+'">⇧ Maj</button>'
          +KB_LETTERS[2].map(letter).join('')
          +'<button class="kbkey kb-wide" type="button" data-kb="del" aria-label="Effacer une lettre">⌫</button></div>';
        h+=layerRow(false);
      }else if(kbLayer==='acc'){
        h+=row(KB_ACC.map(c=>key(kbShift?c.toUpperCase():c)).join(''));
        h+=layerRow(true);
      }else{
        KB_SYMS.forEach(r=>{h+=row(r.map(key).join(''))});
        h+='<div class="kb-row kb-row4">'
          +'<button class="kbkey kb-wide" type="button" data-kbact="layer" data-layer="abc">abc</button>'
          +'<button class="kbkey kb-space" type="button" data-kb=" ">Espace</button>'
          +'<button class="kbkey kb-wide" type="button" data-kb="del" aria-label="Effacer une lettre">⌫</button></div>';
      }
      box.innerHTML=h;
    }
    function kbFocus(sel){const b=selector=>document.querySelector(selector);const el=sel?b(sel):b('#kb-rows .kbkey');if(el)try{el.focus({preventScroll:true})}catch(e){}}
    function dictSync(){const d=document.getElementById('dict-text');if(d)d.textContent=(saisie&&saisie.text)||'';S.classList.toggle('listening',!!dictOn);const u=document.getElementById('dict-use');if(u)u.disabled=!(saisie&&saisie.text&&saisie.text.trim())}
    function kbDisp(){if(!saisie)return '';return saisie.secret?'•'.repeat((saisie.text||'').length):(saisie.text||'')}
    function kbSync(){const f=document.getElementById('kb-text');if(f)f.textContent=kbDisp();const u=document.querySelector('#kb-use');if(u)u.disabled=!(saisie&&saisie.text&&saisie.text.trim())}
    function dictSet(txt){if(!saisie)return;saisie.text=String(txt||'');dictSync()}
    function dictStop(){dictOn=false;try{if(sr&&sr.stop)sr.stop()}catch(e){}try{if(SRP&&SRP.stop)SRP.stop()}catch(e){}S.classList.remove('listening')}
    function saisieShow(view){
      if(!saisie)return;saisie.view=view;S.hidden=false;S.dataset.view=view;
      S.setAttribute('aria-labelledby',view==='dict'?'saisie-h':'kb-title');
      document.getElementById('dict-view').hidden=view!=='dict';document.getElementById('kb-view').hidden=view!=='kb';
      if(view==='dict'){dictSync();try{document.getElementById('dict-mic').focus({preventScroll:true})}catch(e){}}
      else{
        const dk=document.getElementById('kb-dict');if(dk)dk.hidden=!(SR||SRP)||!!saisie.secret;
        kbLayer='abc';kbShift=false;kbRender();kbSync();kbFocus('#kb-rows .kbkey');
      }
    }
    function saisieKb(){dictStop();if(saisie)saisieShow('kb')}
    function dictStart(){
      if(!saisie||saisie.view!=='dict')return;
      const kind=SR?'web':SRP?'cap':'';
      if(!kind){saisieKb();return}
      dictOn=true;S.classList.add('listening');
      if(kind==='web'){
        try{
          sr=new SR();sr.lang='fr-FR';sr.interimResults=true;sr.continuous=true;
          sr.onresult=ev=>{let s='';for(let i=0;i<ev.results.length;i++)s+=ev.results[i][0].transcript;dictSet(s)};
          sr.onerror=ev=>{dictOn=false;S.classList.remove('listening');const why=ev&&ev.error;if(why&&why!=='no-speech'&&why!=='aborted'){sr=null;saisieKb()}};
          sr.onend=()=>{dictOn=false;S.classList.remove('listening')};
          sr.start();
        }catch(e){dictOn=false;S.classList.remove('listening');saisieKb()}
      }else{
        try{
          const p=SRP.requestPermissions?SRP.requestPermissions():Promise.resolve({speechRecognition:'granted'});
          Promise.resolve(p).then(()=>{
            if(!saisie||saisie.view!=='dict')return;
            if(SRP.addListener&&!srHandles.length){const h=SRP.addListener('partialResults',d=>{if(d&&d.matches&&d.matches.length)dictSet(d.matches[0])});if(h&&h.then)h.then(x=>srHandles.push(x));else srHandles.push(h)}
            return SRP.start({language:'fr-FR',partialResults:true,popup:false,maxResults:1});
          }).catch(()=>{dictOn=false;S.classList.remove('listening');if(saisie&&saisie.view==='dict')saisieKb()});
        }catch(e){dictOn=false;S.classList.remove('listening');saisieKb()}
      }
    }
    function openSaisie(t){
      if(!t)return;
      const kind=(t.type==='password')?'':(SR?'web':SRP?'cap':'');
      const ret=t.offsetParent===null&&document.activeElement&&document.activeElement!==document.body?document.activeElement:t;
      const info=saisieInfo(t),kt=document.getElementById('kb-title'),ki=document.getElementById('kb-hico'),kv=document.getElementById('kb-text');
      if(kt)kt.textContent=info.title;if(ki)ki.setAttribute('href',info.ico);if(kv)kv.dataset.ph=info.ph||'';
      saisie={t,ret,text:t.value||'',view:kind?'dict':'kb',secret:t.type==='password'};
      saisieShow(saisie.view);
      if(saisie.view==='dict')dictStart();
    }
    function closeSaisie(){
      if(!saisie)return false;
      const t=saisie.ret||saisie.t;dictStop();try{if(sr&&sr.abort)sr.abort()}catch(e){}sr=null;saisie=null;S.hidden=true;S.classList.remove('listening');
      try{t.focus({preventScroll:true})}catch(e){}
      return true;
    }
    function saisieApply(){
      if(!saisie)return;const t=saisie.t,ret=saisie.ret||t,tex=saisie.text||'';
      dictStop();try{if(sr&&sr.abort)sr.abort()}catch(e){}sr=null;saisie=null;S.hidden=true;S.classList.remove('listening');
      t.value=tex;t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));
      if(!(t.id==='q'&&tvUi()&&typeof tvSearchActive==='function'&&tvSearchActive())){try{ret.focus({preventScroll:true})}catch(e){}}
    }
    tvSaisie=closeSaisie;
    tvSearch=()=>{const q=$('#q');if(q)openSaisie(q)};
    tvOpenSaisie=t=>{if(t)openSaisie(t)};
    // connexion par e-mail sur la télé : la saisie de l'e-mail ouvre ensuite celle du mot de passe, puis valide
    $('#acc-email').addEventListener('change',()=>{if(tvUi()&&tvProf.open&&tvProf.kind==='login'&&$('#acc-email').value.trim())setTimeout(()=>{if(tvOpenSaisie&&$('#acc-pass'))tvOpenSaisie($('#acc-pass'))},0)});
    $('#acc-pass').addEventListener('change',()=>{if(tvUi()&&tvProf.open&&tvProf.kind==='login'&&$('#acc-pass').value)setTimeout(()=>{const b=$('#acc-submit');if(b)b.click()},0)});
    S.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||!saisie)return;
      if(b.id==='dict-mic'){if(dictOn)dictStop();else dictStart();return}
      if(b.id==='dict-kb'){saisieKb();return}
      if(b.id==='dict-use'){saisieApply();return}
      if(b.id==='kb-dict'){saisieShow('dict');dictStart();return}
      if(b.id==='kb-cancel'){closeSaisie();return}
      if(b.id==='kb-clear'){saisie.text='';kbSync();return}
      const act=b.dataset.kbact;
      if(act==='layer'){kbLayer=b.dataset.layer||'abc';kbShift=false;kbRender();kbSync();kbFocus('#kb-rows [data-kbact="layer"]');return}
      if(act==='acc'){kbLayer=kbLayer==='acc'?'abc':'acc';kbRender();kbSync();kbFocus('#kb-rows [data-kbact="acc"]');return}
      if(act==='shift'){kbShift=!kbShift;kbRender();kbFocus('#kb-rows [data-kbact="shift"]');return}
      const k=b.dataset.kb;if(k===undefined)return;
      if(k==='use'){saisieApply();return}
      if(k==='del'){saisie.text=(saisie.text||'').slice(0,-1);kbSync();return}
      saisie.text=(saisie.text||'')+k;
      // Maj ne vaut que pour une lettre : on revient aux minuscules et on garde la sélection sur la même touche
      if(kbShift&&k.length===1&&/[a-zéèêàâçùôîï]/i.test(k)){const low=k.toLowerCase();kbShift=false;kbRender();const back=[...document.querySelectorAll('#kb-rows .kbkey')].find(x=>x.dataset.kb===low);if(back)try{back.focus({preventScroll:true})}catch(err){}}
      kbSync();
    });
    S.addEventListener('keydown',e=>{
      if(!saisie)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSaisie();return}
      const view=saisie.view==='dict'?document.getElementById('dict-view'):document.getElementById('kb-view');
      const bs=[...view.querySelectorAll('button')].filter(x=>!x.disabled&&x.offsetParent!==null),a=document.activeElement;
      const dir={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'U',ArrowDown:'D'}[e.key];
      if(dir){
        e.preventDefault();e.stopPropagation();
        if(!bs.includes(a)){if(bs[0])bs[0].focus({preventScroll:true});return}
        const r=a.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let best=null,bd=1e9;
        for(const b of bs){if(b===a)continue;const q=b.getBoundingClientRect(),dx=q.left+q.width/2-cx,dy=q.top+q.height/2-cy;
          if(dir==='L'&&dx>-2)continue;if(dir==='R'&&dx<2)continue;if(dir==='U'&&dy>-2)continue;if(dir==='D'&&dy<2)continue;
          const d=(dir==='L'||dir==='R'?Math.abs(dx)+Math.abs(dy)*3:Math.abs(dy)+Math.abs(dx)*3);if(d<bd){bd=d;best=b}}
        if(best)best.focus({preventScroll:true});
        return;
      }
      if(e.keyCode===23&&e.key!=='Enter'){e.preventDefault();e.stopPropagation();if(a&&a.click)a.click()}
    });
    const openIn=e=>{const t=e.target.closest&&e.target.closest(TXT);if(!t||!t.readOnly)return false;if(e.preventDefault)e.preventDefault();openSaisie(t);return true};
    document.addEventListener('click',openIn,true);
    document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.keyCode===23)&&!saisie&&openIn(e))e.preventDefault()},true);
    document.addEventListener('focusout',e=>{const t=e.target;if(t&&t.matches&&t.matches(TXT)&&t.dataset.tvl)t.readOnly=true},true);
    new MutationObserver(lock).observe(document.body,{childList:true,subtree:true});lock();
    // lecteur : la vidéo prend tout l'écran ; la barre (titre, −10 s / lecture-pause / +10 s, Autre vidéo) est un menu que la télécommande fait apparaître
    const P=$('#player');P.tabIndex=-1;let mvid=null;
    const menuOn=()=>P.classList.contains('menu');
    const tvBtns=()=>{const root=P.querySelector('#pl-bar');if(!root)return[];return [...root.querySelectorAll('button,a,input')].filter(x=>!x.hidden&&x.offsetParent!==null&&!x.disabled)};
    const menu=(on,focus)=>{
      if(on){
        if(yt&&yt.vid)plShow();               // barre + défi réaffichés, minuteur de 4 s relancé
        if(focus){const bs=tvBtns();const b=bs.find(x=>x.matches('.pl-play'))||bs[0];if(b)try{b.focus({preventScroll:true})}catch(e){}}
      }else{
        plHide();
        const a=document.activeElement;if(a&&P.contains(a)&&a!==P)a.blur();try{P.focus({preventScroll:true})}catch(e){}
      }
    };
    new MutationObserver(()=>{
      if(P.hidden){mvid=null;clearTimeout(plMenuT);P.classList.remove('menu');return}
      if(!yt)return;
      if(mvid!==ytShown){mvid=ytShown;menu(false)}           // vidéo : plein écran, le menu s'ouvre à la première touche ou au début de lecture
    }).observe(P,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    document.addEventListener('keydown',e=>{
      if(!S.hidden)return;                                   // saisie télé ouverte : elle a la main
      if(P.hidden||!yt||!yt.vid)return;
      if(e.key==='Escape')return;
      // en disposition télé, la barre s'affiche à CHAQUE touche (sans voler le focus tant qu'on ne navigue pas avec ▲▼)
      const mk={MediaPlayPause:'play',MediaPlay:'play',MediaPause:'play',MediaFastForward:'fwd',MediaTrackNext:'fwd',MediaRewind:'back',MediaTrackPrevious:'back'}[e.key];
      if(mk){e.preventDefault();ytControl(mk);menu(true,false);return}
      const ok=e.key==='Enter'||e.keyCode===13||e.keyCode===23;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();ytControl(e.key==='ArrowLeft'?'back':'fwd');menu(true,false);return}
      if(!menuOn()){
        if(ok){e.preventDefault();e.stopPropagation();ytControl('play');menu(true,false);return}
        e.preventDefault();e.stopPropagation();menu(true,true);return          // menu caché : n'importe quelle autre touche l'ouvre
      }
      if(menuOn()&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
        const bs=tvBtns();if(bs.length>1){e.preventDefault();e.stopPropagation();const a=document.activeElement,i=bs.indexOf(a),j=i<0?0:(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length;try{bs[j].focus({preventScroll:true})}catch(x){}return}
      }
      if(e.key==='Enter'||e.keyCode===13){
        const a=document.activeElement, onBtn=a&&a.closest&&a.closest('#pl-bar button,#pl-bar a');
        if(onBtn)return;                                     // bouton du menu sélectionné : OK l'active (comportement par défaut)
        e.preventDefault();e.stopPropagation();ytControl('play');menu(true,false);return; // menu ouvert sans bouton sélectionné : OK = lecture/pause
      }
      if(e.keyCode===23){e.preventDefault();e.stopPropagation();const a=document.activeElement;if(a&&a.click)a.click();return}
      menu(true,false);                                                        // menu ouvert : on repousse la fermeture automatique
    },true);
    // télé dans un navigateur : un mouvement de souris (au-delà d'un petit seuil) ou un clic dans le lecteur montre la barre
    let tvMx=null,tvMy=null;
    P.addEventListener('mousemove',e=>{
      if(P.hidden||!yt||!yt.vid)return;
      if(plGuardBlocks(e.clientX,e.clientY))return;
      if(tvMx===null){tvMx=e.clientX;tvMy=e.clientY;return}
      if(Math.hypot(e.clientX-tvMx,e.clientY-tvMy)<6)return;
      tvMx=e.clientX;tvMy=e.clientY;menu(true,false);
    });
    P.addEventListener('pointerdown',e=>{
      if(e.target&&e.target.closest&&e.target.closest('.pvbar,.pvdefi'))return; // clic dans la barre/le défi : ne rouvre pas
      if(!P.hidden&&yt&&yt.vid)menu(true,false);
    });
    // bouton « retour » : d'abord le menu, puis le lecteur
    tvBack=()=>{
      if(!yt)return false;
      if(yt.vid&&menuOn()){menu(false);return true}
      closePlayer();return true;
    };
  }
  // Google refuse la connexion dans une appli intégrée : on garde e-mail + mot de passe
  // si la connexion Google native n'est pas disponible, on garde seulement e-mail + mot de passe
  const g=$('#acc-google');if(g&&/KararouletteApp/.test(navigator.userAgent)&&!nativeGoogle()){g.hidden=true;const n=document.createElement('p');n.className='hint';n.textContent='Dans l\'appli, connecte-toi avec ton e-mail et ton mot de passe.';g.after(n)}
  // Bouton « retour » du téléphone / de la télécommande : ferme ce qui est ouvert, puis revient au tirage, puis quitte
  const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(A&&A.addListener)A.addListener('appStateChange',st=>{if(st&&st.isActive===false){stopAudio(false,STOP_SLOW);partyReset()}if(window.KARA_SON)KARA_SON.update()});
  if(A)A.addListener('backButton',()=>{
    if(tvSaisie&&tvSaisie()){}
    else if(askNo)askNo();
    else if(!$('#novideo').hidden){closeNoVideo();closePlayer()}
    else if(!$('#player').hidden){if(fsEl()===$('#player'))exitFull();else if(tvBack)tvBack();else closePlayer()}
    else if(!$('#sheet').hidden)closeSheet();
    else if(tvAux&&tvAux()){}
    else if(typeof tvSearchActive==='function'&&tvSearchActive())tvSearchClear(true);
    else if(profSectionOpen())profBack();
    else if($('#v-tirage').hidden)setView('tirage');
    else{partyReset();A.exitApp()}
  });
}}

// --- Aperçu : une adresse Netlify autre que la vraie (karandomizer.netlify.app) est une version d'essai, jamais publiée ---
{const PROD='karandomizer.netlify.app',h=location.hostname,essai=/\.netlify\.app$/.test(h)&&h!==PROD;
const bar=$('#preview-bar');
if(bar&&essai){bar.hidden=false;bar.querySelector('a').href='https://'+PROD+(document.documentElement.classList.contains('tv')?'/?tv=1':'/')}
// dans Réglages : ouvrir l'aperçu d'une demande de fusion (numéro) ; sur la télé, le retour se fait par le bandeau
const pv=$('#pv-open'),pn=$('#pv-num'),pvm=$('#pv-msg');
if(pv&&pn){
  let n='';try{n=localStorage.getItem('karaoke-preview')||''}catch(e){}
  pn.value=n||'';
  const say=t=>{if(pvm)pvm.textContent=t||''};
  pn.addEventListener('input',()=>say(''));
  pv.addEventListener('click',()=>{
    const raw=(pn.value||'').trim(),v=raw.replace(/\D/g,'');
    if(!v||raw!==v||+v<=0){say('Entre le numéro de la demande.');try{pn.focus()}catch(e){}return}
    say('');try{localStorage.setItem('karaoke-preview',v)}catch(e){}
    location.href='https://deploy-preview-'+v+'--karandomizer.netlify.app/'+(document.documentElement.classList.contains('tv')?'?tv=1':'');
  });
}}
}
