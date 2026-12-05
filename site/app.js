{
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.closest('.pic'))t.remove();else if(t&&t.tagName==='IMG'&&t.closest('.pl-list'))t.style.visibility='hidden'},true);
const STYLES=['Pop','Rock','Variété française','Rap','R&B / Soul','Disco / Funk','Électro','Metal','Reggae','Jazz','Comédie musicale / Film','Country','Autre'];
const DIFF={1:'Facile',2:'Moyen',3:'Difficile'};
const ERAS=[['','Toutes'],['old','Avant 1970'],['1970','Années 70'],['1980','Années 80'],['1990','Années 90'],['2000','Années 2000'],['2010','Années 2010'],['2020','Années 2020']];
const DEMO=[['Bohemian Rhapsody','Queen',1975,'Rock',3],['Les Lacs du Connemara','Michel Sardou',1981,'Variété française',2],['I Will Survive','Gloria Gaynor',1978,'Disco / Funk',2],['Wonderwall','Oasis',1995,'Rock',1],['Alexandrie Alexandra','Claude François',1978,'Variété française',1],['Dancing Queen','ABBA',1976,'Disco / Funk',2],['Toxic','Britney Spears',2003,'Pop',2],['Shallow','Lady Gaga & Bradley Cooper',2018,'Pop',3]];
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let drawBusy=false,drawMode='party',wheelRot=0,wheelBusy=false,wheelMood=null,filterFor='T',filterOpen='',remaining=null,songs={},current=null,sungNow=null,justDrawn=false,lastView='tirage',viewMode='rows',last=null,editing=null,confirmDel=false,pendingArt='',found=[],audio=null,playing='';
const GENRES=[[/variét|chanson fran|french pop/i,'Variété française'],[/hip.?hop|rap/i,'Rap'],[/r&b|soul/i,'R&B / Soul'],[/disco|funk/i,'Disco / Funk'],[/dance|electro|électro|house|techno/i,'Électro'],[/metal/i,'Metal'],[/reggae/i,'Reggae'],[/jazz|blues/i,'Jazz'],[/soundtrack|bande originale|musical|comédie|cinéma|film/i,'Comédie musicale / Film'],[/country/i,'Country'],[/rock|alternati|punk|grunge|indie/i,'Rock'],[/pop|k-pop/i,'Pop']];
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
function fromItunes(r){return{title:String(r.trackName||''),artist:String(r.artistName||''),album:String(r.collectionName||''),year:parseInt(String(r.releaseDate||'').slice(0,4),10)||null,style:mapGenre(r.primaryGenreName),art:bigArt(r.artworkUrl100),preview:typeof r.previewUrl==='string'&&/^https:\/\//.test(r.previewUrl)?r.previewUrl:''}}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fT={mood:'roue',style:'',diff:'',era:'',lang:'',fav:false},fC={mood:'',style:'',diff:'',era:'',lang:'',q:'',check:false,sort:'title'};
try{const so=localStorage.getItem('karaoke-sort');if(so==='artist'||so==='sung'||so==='recent')fC.sort=so}catch(e){}
const MOODL={festif:'Ça danse',energie:'Ça envoie',doux:'Émotion'};
const cmp=(x,y)=>x.localeCompare(y,'fr',{sensitivity:'base',numeric:true});
const LANG={fr:'Français',en:'Anglais',es:'Espagnol',it:'Italien',de:'Allemand',pt:'Portugais',other:'Autre'};
const STOP={
 fr:"le la les de des du et je tu il elle on nous vous un une est pas qui que dans pour mon ma mes ton ta tes sur au aux ce cette sans avec quand plus tout tous toi moi mais où amour coeur cœur vie nuit jour encore jamais toujours rien fait faire comme belle bonne bon petit ciel",
 en:"the you i me my a an of in on and is it be your love we to for with all what when this that don't i'm it's can't won't baby night girl boy heart time away like just never let get got go up down out over still look face eyes rain dream young",
 es:"el los las mi y amor corazón corazon te por con vida noche quiero eres tus sin como",
 it:"il che di non mi ti sei amore per ci con della vita sono gli una",
 de:"der die das und ich du nicht ein eine mein dich mich liebe ist wir",
 pt:"o os eu você voce não nao meu minha coração saudade"};
const STOPSET=Object.fromEntries(Object.entries(STOP).map(([k,v])=>[k,new Set(v.split(' '))]));
function guessTitleLang(t){
  t=String(t||'').toLowerCase();
  if(/[şğı]/.test(t))return'other';
  const sc={fr:0,en:0,es:0,it:0,de:0,pt:0};
  if(/(^|[\s(])(l|d|j|qu|c|m|t|s|n)['’]\p{L}/u.test(t))sc.fr+=2;
  if(/[éèêàçùœ]/.test(t))sc.fr+=1;if(/[ñ¿¡]/.test(t))sc.es+=2;if(/[ãõ]/.test(t))sc.pt+=2;if(/[äöüß]/.test(t))sc.de+=2;if(/[ìò]/.test(t))sc.it+=1;
  if(/\b\w+'(s|t|re|ll|ve|m|d)\b/.test(t))sc.en+=2;
  for(const w of t.split(/[^\p{L}'’]+/u).filter(Boolean))for(const k in STOPSET)if(STOPSET[k].has(w.replace('’',"'")))sc[k]++;
  const r=Object.entries(sc).sort((a,b)=>b[1]-a[1]);
  return r[0][1]>=1&&r[0][1]>r[1][1]?r[0][0]:'';
}
function artistLang(artist,exceptId){
  const a=norm(artist);if(!a)return'';const c={};
  for(const [id,s] of Object.entries(songs))if(id!==exceptId&&s.lang&&norm(s.artist)===a)c[s.lang]=(c[s.lang]||0)+(s.langAuto?1:3);
  const r=Object.entries(c).sort((x,y)=>y[1]-x[1]);return r.length?r[0][0]:'';
}
function withLang(id,s){if(s.lang===undefined||s.lang===''&&s.langAuto){const g=guessTitleLang(s.title)||artistLang(s.artist,id);return{...s,lang:g,langAuto:true}}return s}

function era(y){if(!y)return'';if(y<1970)return'old';return String(Math.floor(y/10)*10)}
function eraLabel(y){const e=era(y);const x=ERAS.find(r=>r[0]===e);return e&&x?x[1]:''}
function ytUrl(s){return s.link&&/^https:\/\//.test(s.link)?s.link:'https://www.youtube.com/results?search_query='+encodeURIComponent(s.title+' '+(s.artist||'')+' karaoke')}
function idTime(id){const m=/^s([0-9a-z]{6,10})[0-9a-z]{4}$/.exec(id||'');return m?parseInt(m[1],36)||0:0}
function newId(){return 's'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
// état de la synchronisation : affiché dans Réglages → À propos ; une pastille orange sur l'avatar en haut quand il y a un souci
const APP_VERSION='2026.12.05';
function setStatus(t,st){$('#status-t').textContent=t;$('#status').dataset.state=st||'local';$('#t-reglages').classList.toggle('alert',st==='warn')}
function loadLocal(){try{songs=JSON.parse(localStorage.getItem('karaoke-songs')||'{}')||{}}catch(e){songs={}}}
/* si la mémoire du navigateur est pleine (ou bloquée), on prévient au lieu de perdre les changements sans rien dire */
var saveErr=false;
function saveLocal(quiet){let ok=true;try{localStorage.setItem('karaoke-songs',JSON.stringify(songs))}catch(e){ok=false}if(ok!==!saveErr){saveErr=!ok;try{showSync()}catch(e){}const m=$('#bk-msg');if(m)m.textContent=saveErr?'Attention : la mémoire de ce navigateur est pleine, vos derniers changements ne sont pas enregistrés sur cet appareil. Téléchargez la sauvegarde complète.':''}if(!quiet)scheduleSync()}
function put(id,s){s=withMood(withLang(id,s));songs[id]=s;saveLocal();render()}
function remove(id){delete songs[id];saveLocal();render()}
function all(){return Object.entries(songs).map(([id,s])=>({id,...s}))}
function filtered(useQ){const F=useQ?fC:fT,q=useQ?fC.q.trim().toLowerCase():'';return all().filter(s=>(!F.style||s.style===F.style)&&(!F.diff||String(s.diff)===F.diff)&&(!F.era||era(s.year)===F.era)&&(!F.mood||(F.mood==='none'?!s.mood:s.mood===F.mood))&&(!F.lang||(F.lang==='none'?!s.lang:s.lang===F.lang))&&(!F.fav||s.fav)&&(!F.check||s.meta==='check'||s.meta==='miss')&&(!q||[s.title,s.artist,s.style,DIFF[s.diff],LANG[s.lang],MOODL[s.mood]].join(' ').toLowerCase().includes(q))).sort(useQ&&fC.sort==='recent'?(a,b)=>cmp(b.added||'',a.added||'')||(idTime(b.id)-idTime(a.id))||cmp(a.title,b.title):useQ&&fC.sort==='sung'?(a,b)=>((b.sung||0)-(a.sung||0))||cmp(b.lastSung||'',a.lastSung||'')||cmp(a.title,b.title):useQ&&fC.sort==='artist'?(a,b)=>(!a.artist-!b.artist)||cmp(a.artist||'',b.artist||'')||cmp(a.title,b.title):(a,b)=>cmp(a.title,b.title))}
function plural(n){return n+(n>1?' chansons':' chanson')}
const META={pending:'Infos en attente',check:'À vérifier',miss:'Non trouvée'};
function initial(t){return esc((String(t||'').match(/[\p{L}\p{N}]/u)||['♪'])[0].toUpperCase())}
function pic(s,cls){const u=safeImg(s.art);return '<span class="pic'+(cls?' '+cls:'')+'" aria-hidden="true"><b>'+initial(s.title)+'</b>'+(u?'<img alt="" loading="lazy" src="'+esc(u)+'">':'')+'</span>'}
function moodTag(m){return MOODL[m]?'<span class="tag m-'+m+'"><i></i>'+MOODL[m]+'</span>':''}
function dots(d){d=+d;return DIFF[d]?'<span class="dots" role="img" aria-label="Difficulté : '+DIFF[d]+'" title="'+DIFF[d]+'">'+'★'.repeat(d)+'<b>'+'★'.repeat(3-d)+'</b></span>':''}
function tags(s){return moodTag(s.mood)+[s.style,eraLabel(s.year),LANG[s.lang]].filter(Boolean).map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+(DIFF[s.diff]?'<span class="tag">'+dots(s.diff)+' '+DIFF[s.diff]+'</span>':'')+(META[s.meta]?'<span class="tag warn">'+META[s.meta]+'</span>':'')}
function metaLine(s){
  // le micro signale une chanson prête pour le karaoké maison (musique sur cet appareil)
  const km=typeof kKeys!=='undefined'&&kKeys.has(songKey(s))?'<span class="km" title="Musique sur cet appareil : karaoké maison disponible" aria-label="Prête en karaoké maison">🎤</span>':'';
  return '<span class="meta">'+km+(MOODL[s.mood]?'<span class="mm m-'+s.mood+'"><i></i>'+MOODL[s.mood]+'</span>':'')+(s.year?'<span>'+esc(s.year)+'</span>':'')+dots(s.diff)+(s.fav?'<span class="fav" aria-label="Favori">♥</span>':'')+(s.sung?'<span>Chantée '+esc(s.sung)+'×</span>':'')+(META[s.meta]?'<span class="warn">'+META[s.meta]+'</span>':'')+'</span>'}
const IC={
 plus:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
 x:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
 play:'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
 stop:'<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
 grid:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
 rows:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="5" height="5" rx="1"/><rect x="3" y="15" width="5" height="5" rx="1"/><path d="M11 6.5h10M11 17.5h10"/></svg>',
 yt:'<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
 check:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 again:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>'};

const MOODE={festif:'🕺',energie:'🎸',doux:'💔'};
function moodChip(k){return '<span class="em" aria-hidden="true">'+MOODE[k]+'</span>'+MOODL[k]}
function chipGroups(F,withMood,noDiff){
  const A=all(),cnt=f=>{const m={};for(const s of A){const k=f(s);m[k]=(m[k]||0)+1}return m},g=[];
  if(withMood){const c=cnt(s=>s.mood||'none');g.push(['mood','Ambiance',[['','<span class="em" aria-hidden="true">🎲</span>Toutes']].concat(Object.keys(MOODL).filter(k=>c[k]).map(k=>[k,moodChip(k),c[k]])).concat(c.none?[['none','Sans ambiance',c.none]]:[])])}
  {const c=cnt(s=>era(s.year));g.push(['era','Époque',[['','Toutes']].concat(ERAS.slice(1).filter(e=>c[e[0]]).map(e=>[e[0],e[1],c[e[0]]]))])}
  if(!noDiff){const c=cnt(s=>String(s.diff||''));g.push(['diff','Difficulté',[['','Toutes']].concat(['1','2','3'].filter(k=>c[k]).map(k=>[k,dots(k)+' '+DIFF[k],c[k]]))])}
  {const c=cnt(s=>s.lang||'none');g.push(['lang','Langue',[['','Toutes']].concat(Object.keys(LANG).filter(k=>c[k]).map(k=>[k,k==='other'?'Autres langues':LANG[k],c[k]])).concat(c.none?[['none','Non précisée',c.none]]:[])])}
  {const c=cnt(s=>s.style||'');const st=Object.keys(c).filter(Boolean).sort((a,b)=>c[b]-c[a]||cmp(a,b));g.push(['style','Style',[['','Tous les styles']].concat(st.map(k=>[k,esc(k),c[k]]))])}
  return g.map(([k,lab,opts])=>'<div class="fgroup"><p class="flabel">'+lab+'</p><div class="chips" role="group" aria-label="'+lab+'">'+opts.map(([v,t,n])=>'<button class="chip sm'+(k==='mood'&&MOODL[v]?' m-'+v:'')+'" type="button" data-fk="'+k+'" data-fv="'+esc(v)+'" aria-pressed="'+(F[k]===v)+'">'+t+(n?'<small>'+n+'</small>':'')+'</button>').join('')+'</div></div>').join('');
}
function openFilters(target){filterFor=target;filterOpen='';renderFilters();$('#sheet').hidden=false;$('#sheet-box').querySelector('[data-close]').focus({preventScroll:true})}
function renderFilters(){
  const F=filterFor==='T'?fT:fC,withMood=filterFor==='C',box=$('#sheet-box');box.dataset.kind='filters';
  const html=chipGroups(F,withMood,filterFor==='T');const tmp=document.createElement('div');tmp.innerHTML=html;
  const n=filtered(filterFor==='C').length;
  let rows='';
  tmp.querySelectorAll('.fgroup').forEach(g=>{
    const k=g.querySelector('[data-fk]').dataset.fk,lab=g.querySelector('.flabel').textContent,on=g.querySelector('[aria-pressed=true]');
    const val=!F[k]?(k==='style'?'Tous':'Toutes'):k==='mood'?(F.mood==='none'?'Sans ambiance':MOODE[F.mood]+' '+MOODL[F.mood]):k==='era'?eraLabel(F.era==='old'?1960:+F.era):k==='diff'?DIFF[F.diff]:k==='lang'?(F.lang==='none'?'Non précisée':F.lang==='other'?'Autres langues':LANG[F.lang]):F.style;
    rows+='<div class="frow"><button class="frow-h" type="button" data-fopen="'+k+'" aria-expanded="'+(filterOpen===k)+'"><span>'+lab+'</span><span class="val'+(F[k]?' on':'')+'">'+esc(val)+'</span><span class="chev" aria-hidden="true">›</span></button>'+(filterOpen===k?g.querySelector('.chips').outerHTML:'')+'</div>';
  });
  const tog=filterFor==='T'?['fav','♥ Favoris seulement',fT.fav]:['check','⚠ Infos à vérifier seulement',fC.check];
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">Filtres'+(filterFor==='C'?' du catalogue':' du tirage')+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
    +'<div class="frows">'+rows+'<button class="fswitch" type="button" data-ftog="'+tog[0]+'" aria-pressed="'+!!tog[2]+'"><span>'+tog[1]+'</span><span class="sw" aria-hidden="true"></span></button></div>'
    +'<div class="ffoot"><button class="btn" type="button" data-freset>Tout effacer</button><button class="btn main" type="button" data-close'+(n?'':' disabled')+'>'+(n?'Voir '+plural(n):'Aucune chanson')+'</button></div>';
}
function fillSelects(){
  const used=[...new Set(all().map(s=>s.style).filter(Boolean))];
  const st=[...STYLES,...used.filter(x=>!STYLES.includes(x))];
  syncSel();if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='filters')renderFilters();
}
function fSummary(F,withMood){return [withMood?(F.mood==='none'?'Sans ambiance':MOODL[F.mood]):'',eraLabel(F.era==='old'?1960:+F.era||0),withMood?DIFF[F.diff]:'',F.lang==='none'?'Langue non précisée':F.lang==='other'?'Autres langues':LANG[F.lang],F.style,F.fav?'♥ Favoris':'',F.check?'À vérifier':''].filter(Boolean).join(' · ')}
function syncSel(){$('#c-sort').value=fC.sort;
  $('#f-sum').textContent=fSummary(fT,false)||'Aucun';$('#f-sum').classList.toggle('on',!!fSummary(fT,false));
  document.querySelectorAll('[data-fdiff]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fdiff===fT.diff)));document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===drawMode)));$('#pick-tools').hidden=drawMode==='wheel';if(typeof renderParty==='function')renderParty();document.querySelectorAll('[data-fmood]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fmood===fT.mood)))}

function render(){
  fillSelects();
  const pool=filtered(false),total=all().length;
  const list=filtered(true);
  $('#count2').textContent=total?plural(list.length):'';
  $('#list').className='list '+viewMode;
  $('#c-view').innerHTML=viewMode==='rows'?IC.grid:IC.rows;$('#c-view').setAttribute('aria-label',viewMode==='rows'?'Afficher en grandes cartes':'Afficher en liste');
  $('#list').innerHTML=list.length?list.map(s=>'<li><button class="card" type="button" data-id="'+esc(s.id)+'">'+pic(s)+'<span class="body"><span class="t">'+esc(s.title)+'</span><span class="a">'+esc(s.artist||'Artiste inconnu')+'</span>'+metaLine(s)+'</span></button><button class="favb" type="button" data-lfav="'+esc(s.id)+'" aria-pressed="'+!!s.fav+'" aria-label="'+(s.fav?'Retirer des favoris':'Ajouter aux favoris')+'">'+(s.fav?'♥':'♡')+'</button></li>').join(''):'<li class="hint">'+(total?'Aucune chanson ne correspond à ces filtres.':'Votre catalogue est vide. Ajoutez des chansons dans l\'onglet Ajouter.')+'</li>';
  if(typeof renderSugg==='function'&&!$('#v-ajouter').hidden)try{renderSugg()}catch(e){}
  {const k=['mood','style','diff','era','lang'].filter(x=>fC[x]).length+(fC.check?1:0);$('#c-active').textContent=k?String(k):'';const f=['style','era','lang'].filter(x=>fT[x]).length+(fT.fav?1:0);$('#f-active').textContent=f?String(f):'';}
  {const n=all().filter(s=>!s.mood).length;$('#cls-row').hidden=!n&&!clsNote;$('#cls-text').textContent=clsNote||plural(n)+' sans ambiance';$('#cls-auto').hidden=!n;}
  if(current&&!songs[current])current=null;
  showScreen();
}

const WCOL={festif:['var(--festif)','#1d0f1a'],energie:['var(--energie)','#1d0f1a'],doux:['var(--doux)','#fff'],triste:['var(--triste)','#fff']};
/* roue générique (participants ou ambiances) : secteurs colorés, ampoules, dé au centre ; tourne puis s'arrête sur un secteur */
const WHEEL_FILL=['#ffd23f','#ff5ea8','#3ad6c5','#ff9f43','#8b5cf6','#5bb8ff','#4ade80','#ff3d86'];
const WHEEL_HUB='<span class="whub" aria-hidden="true"><svg viewBox="146 94 220 220"><rect x="146" y="94" width="220" height="220" rx="52" fill="url(#lg-gold)"/><g fill="#23081d"><circle cx="203" cy="151" r="21"/><circle cx="309" cy="151" r="21"/><circle cx="256" cy="204" r="21"/><circle cx="203" cy="257" r="21"/><circle cx="309" cy="257" r="21"/></g></svg></span>';
function wheelSVG(sec){
  const N=sec.length,STEP=360/N,R=178,pt=(a,r)=>{const t=(a-90)*Math.PI/180;return [r*Math.cos(t),r*Math.sin(t)]},P=(a,r)=>pt(a,r).map(v=>v.toFixed(2)).join(' ');
  let h='<circle r="196" fill="#3a1030"/><circle r="196" fill="none" stroke="#ffd23f" stroke-width="3"/>';
  sec.forEach((x,i)=>{const a0=i*STEP,mid=a0+STEP/2;
    h+=N===1?'<circle r="'+R+'" fill="'+x.fill+'" stroke="#23081d" stroke-width="3"/>':'<path d="M0 0L'+P(a0,R)+'A'+R+' '+R+' 0 0 1 '+P(a0+STEP,R)+'Z" fill="'+x.fill+'" stroke="#23081d" stroke-width="3"/>';
    h+='<g transform="rotate('+mid+')"><text y="-150" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="800" font-size="'+(N>6?12:14)+'" fill="'+x.ink+'">'+esc(x.label)+'</text>'+x.icon+'</g>'});
  for(let i=0;i<24;i++){const [x,y]=pt(i*15,188);h+='<circle class="bulb'+(i%2?' b':'')+'" cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="4.5"/>'}
  return h;
}
// icône d'un participant dans un secteur : son avatar (personnage, photo ou initiale), en rond
let wIc=0;
function wheelPersonIcon(p){
  const q=personOf(p),id='wpc'+(++wIc),box='x="-26" y="-126" width="52" height="52"';
  if(goodPhoto(q.photo))return '<clipPath id="'+id+'"><circle cx="0" cy="-100" r="26"/></clipPath><image href="'+esc(q.photo)+'" '+box+' clip-path="url(#'+id+')" preserveAspectRatio="xMidYMid slice"/>';
  if(AV[q.avatar])return AVS.svg(q.avatar,q.fond,'w'+wIc).replace('<svg ','<svg '+box+' ');
  return '<circle cx="0" cy="-100" r="26" fill="#23081d"/><text y="-91" text-anchor="middle" font-family="Bungee,Impact,sans-serif" font-size="26" fill="#ffd23f">'+esc((String(q.pseudo||'?').match(/[\p{L}\p{N}]/u)||['?'])[0].toUpperCase())+'</text>';
}
function wheelPeople(list){return list.map((p,i)=>({label:p.name.length>11?p.name.slice(0,10)+'…':p.name,fill:WHEEL_FILL[i%WHEEL_FILL.length],ink:'#23081d',icon:wheelPersonIcon(p),win:avatarHTML(personOf(p),'av-party')+'<b>'+esc(p.name)+'</b>'+(p.kind==='me'?'<small>c\'est à vous&#8239;!</small>':'')}))}
function wheelMoods(list){return list.map(m=>m==='none'?{label:'Surprise',fill:'#d9d4ea',ink:'#23081d',icon:'<text y="-98" text-anchor="middle" font-size="34">🎲</text>',win:'<span class="wemo">🎲</span><b>Surprise</b>'}:({label:MOODL[m],fill:WCOL[m][0],ink:WCOL[m][1],icon:'<text y="-98" text-anchor="middle" font-size="34">'+MOODE[m]+'</text>',win:'<span class="wemo">'+MOODE[m]+'</span><b>'+MOODL[m]+'</b>'}))}
// affiche la roue sur l'écran et la fait tourner jusqu'au secteur i (environ 3 s)
function spinOn(sc,sec,i,title){
  return new Promise(res=>{
    const N=sec.length,STEP=360/N;
    sc.className='screen idle';
    sc.innerHTML='<p class="slogan">'+title+'</p><div class="wheelbox spinning"><svg class="wpointer" viewBox="0 0 44 54" aria-hidden="true"><path d="M22 52 3 8a20 20 0 0 1 38 0z" fill="#ffd23f" stroke="#23081d" stroke-width="3"/><circle cx="22" cy="16" r="6" fill="#23081d"/></svg><svg class="wheel" viewBox="-200 -200 400 400" role="img" aria-label="'+esc(title)+'">'+wheelSVG(sec)+'</svg>'+WHEEL_HUB+'</div>';
    const w=sc.querySelector('.wheel'),target=360*6+(360-(i*STEP+STEP/2))+(Math.random()-.5)*STEP*.6;
    let done=false;const end=()=>{if(done)return;done=true;try{navigator.vibrate&&navigator.vibrate([20,40,20])}catch(e){}
      const box=sc.querySelector('.wheelbox');if(box&&sec[i].win){box.classList.add('won');box.insertAdjacentHTML('beforeend','<div class="wwin">'+sec[i].win+'</div>')}
      setTimeout(res,1700)};
    // Web Animations : la roue tourne vraiment 4,5 s (la télé, lente, n'annonce plus le résultat avant la fin) ; filet de sécurité à 9 s
    setTimeout(end,9000);
    requestAnimationFrame(()=>{
      if(!w.animate){w.style.transition='transform 4.5s cubic-bezier(.12,.62,.1,1)';w.style.transform='rotate('+target+'deg)';w.addEventListener('transitionend',end,{once:true});return}
      const a=w.animate([{transform:'rotate(0deg)'},{transform:'rotate('+target+'deg)'}],{duration:4500,easing:'cubic-bezier(.12,.62,.1,1)',fill:'forwards'});
      a.finished.then(end,end);
    });
  });
}
function showScreen(){const sc=$('#screen');if(!partyBusy)partyScreen(sc)}
function sung(id){const s=songs[id];if(!s)return;put(id,{...s,sung:(s.sung||0)+1,lastSung:new Date().toISOString().slice(0,10)})}

function openSheet(id,keepFold){
  const s=songs[id];if(!s)return;confirmDel=false;
  const box=$('#sheet-box');box.dataset.kind='song';const wasOpen=!$('#sheet').hidden;
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead">'+pic(s)+'<div><h2 id="s-title">'+esc(s.title)+'</h2><p class="art">'+esc(s.artist||'Artiste inconnu')+(s.year?' · '+esc(s.year):'')+'</p></div><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<div class="tags soft">'+tags(s)+'</div>'
   +'<p class="hint">'+(s.sung?'Chantée '+esc(s.sung)+' fois · dernière fois le '+esc(new Date(s.lastSung).toLocaleDateString('fr-FR')):'Jamais chantée pour l\'instant')+'</p>'
   +'<button class="btn main big" type="button" data-yt="'+esc(id)+'">'+IC.yt+'Lancer la vidéo karaoké</button>'
   +'<div class="row3"><button class="btn" type="button" data-sungs="'+esc(id)+'">'+IC.check+'Chantée</button><button class="btn" type="button" data-fav="'+esc(id)+'" aria-pressed="'+!!s.fav+'">'+(s.fav?'♥ Favori':'♡ Favori')+'</button><button class="btn" type="button" data-edit="'+esc(id)+'">✏️ Modifier</button></div>'
   +'<div><p class="lab2">Ambiance'+(s.moodAuto&&s.mood?' (proposée)':'')+'</p><div class="chips">'+Object.entries(MOODL).map(([k,v])=>'<button class="chip m-'+k+'" type="button" data-setmood="'+k+'" data-id="'+esc(id)+'" aria-pressed="'+(s.mood===k)+'">'+moodChip(k)+'</button>').join('')+'</div></div>'
   +'<p class="msg" id="s-msg" role="status"></p>'
   +(s.meta==='check'?'<div class="fold-note"><p class="hint">Infos iTunes à vérifier'+(s.itunes?' (trouvé : '+esc(s.itunes)+')':'')+'.</p><div class="actions"><button class="btn" type="button" data-okmeta="'+esc(id)+'">'+IC.check+'Les infos sont bonnes</button></div></div>':s.meta==='miss'?'<p class="hint">Pas trouvée automatiquement sur iTunes.</p>':s.meta==='pending'?'<p class="hint">Infos iTunes en attente.</p>':'')
   +'<p class="hint">'+(s.link?'Vidéo karaoké retenue pour cette chanson.':'Pas encore de vidéo retenue : vous la choisirez en lançant la vidéo.')+'</p>'
   +karaSection(id);
  box.dataset.id=id;karaInfo(id);
  $('#sheet').hidden=false;if(!wasOpen)box.querySelector('[data-close]').focus({preventScroll:true});
}
/* fiche d'édition : tous les champs dans la même fenêtre (ajout et modification) */
let edit=null;
function editFields(s){return {title:s.title||'',artist:s.artist||'',year:s.year?String(s.year):'',style:s.style||'',mood:MOODL[s.mood]?s.mood:'',diff:String(s.diff||2),lang:s.langAuto?'':(s.lang||''),link:s.link||'',fav:!!s.fav}}
function openEdit(id,o){
  o=o||{};confirmDel=false;const s=id&&songs[id]?songs[id]:{title:o.title||'',diff:2};
  edit={id:id||null,init:editFields(s),cur:editFields(s),art:'',found:null,busy:false,note:o.note||'',back:!!o.back,fromAdd:!!o.fromAdd,friend:o.friend||null,moodWait:!!(id&&autoIds.has(id)&&!s.mood),moodProposed:false};
  renderEdit();$('#sheet').hidden=false;
  if(!id)setTimeout(()=>{const t=$('#e-title');if(t)t.focus()},50);
  if(o.itunes)editItunes();
}
function renderEdit(){
  const e=edit,c=e.cur,box=$('#sheet-box'),s=e.id&&songs[e.id];box.dataset.kind='edit';
  const used=[...new Set(all().map(x=>x.style).filter(Boolean))],st=[...STYLES,...used.filter(x=>!STYLES.includes(x))];if(c.style&&!st.includes(c.style))st.push(c.style);
  const art=e.art||(s&&s.art)||'';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead">'+pic({title:c.title||'?',art})+'<div><h2 id="s-title">'+(e.id?'Modifier la fiche':'Nouvelle chanson')+'</h2><p class="art">'+esc([c.title,c.artist].filter(Boolean).join(' · ')||'Remplissez au moins le titre')+'</p></div><button class="iconbtn" type="button" data-ecancel aria-label="Fermer">'+IC.x+'</button></div>'
   +(e.note?'<p class="msg">'+esc(e.note)+'</p>':'')
   +'<form class="eform" id="e-form" novalidate>'
   +'<label>Titre<input type="text" id="e-title" autocomplete="off" value="'+esc(c.title)+'"></label>'
   +'<label>Artiste<input type="text" id="e-artist" autocomplete="off" value="'+esc(c.artist)+'"></label>'
   +'<div class="grid2"><label>Année<input type="number" id="e-year" inputmode="numeric" min="1900" max="2100" value="'+esc(c.year)+'"></label><label>Style<select id="e-style"><option value="">À définir</option>'+st.map(x=>'<option'+(x===c.style?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label></div>'
   +'<div><p class="lab2">Ambiance'+(e.moodWait&&!c.mood?' <span class="hint">· recherche en cours…</span>':c.mood&&c.mood===e.init.mood&&(e.moodProposed||(s&&s.moodAuto))?' <span class="hint">· proposée, touchez pour changer</span>':'')+'</p><div class="chips">'+Object.keys(MOODL).map(k=>'<button class="chip m-'+k+'" type="button" data-emood="'+k+'" aria-pressed="'+(c.mood===k)+'">'+moodChip(k)+'</button>').join('')+'</div></div>'
   +'<div><p class="lab2">Difficulté pour moi</p><div class="seg4 seg3x" role="group" aria-label="Difficulté">'+[1,2,3].map(d=>'<button type="button" data-ediff="'+d+'" aria-pressed="'+(c.diff===String(d))+'"><span class="dots" aria-hidden="true">'+'★'.repeat(d)+'<b>'+'★'.repeat(3-d)+'</b></span>'+DIFF[d]+'</button>').join('')+'</div></div>'
   +'<label>Langue<select id="e-lang"><option value="">Deviner</option>'+Object.entries(LANG).map(([k,v])=>'<option value="'+k+'"'+(c.lang===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label>'
   +'<label>Lien de la version karaoké (facultatif)<input type="url" id="e-link" placeholder="https://www.youtube.com/watch?v=…" value="'+esc(c.link)+'"></label>'
   +'<button class="fswitch" type="button" data-efav aria-pressed="'+c.fav+'"><span>♥ Favori</span><span class="sw" aria-hidden="true"></span></button>'
   +'<div class="eit"><button class="btn" type="button" data-eitunes'+(e.busy?' disabled':'')+'>'+(e.busy?'Recherche sur iTunes…':'🔎 Remplir avec iTunes (pochette, année, style)')+'</button>'
   +(e.found?(e.found.length?'<ul class="results">'+e.found.map((r,i)=>'<li>'+pic(r)+'<div><div class="t">'+esc(r.title)+'</div><div class="a">'+esc(r.artist)+(r.year?' · '+esc(r.year):'')+(r.style?' · '+esc(r.style):'')+'</div></div><div class="acts"><button class="btn main small" type="button" data-efound="'+i+'">Choisir</button></div></li>').join('')+'</ul>':'<p class="hint">Rien trouvé sur iTunes pour ce titre et cet artiste.</p>'):'')+'</div>'
   +'</form>'
   +'<p class="msg" id="e-msg" role="status"></p>'
   +(e.id?'<button class="btn danger" type="button" data-del="'+esc(e.id)+'">Supprimer cette chanson</button>':'')
   +'<div class="ffoot"><button class="btn" type="button" data-ecancel>Annuler</button><button class="btn main" type="button" data-esave>Enregistrer</button></div>';
}
function readEdit(){
  if(!edit)return;const c=edit.cur,v=id=>{const el=$(id);return el?el.value:''};
  if($('#e-title')){c.title=v('#e-title').trim();c.artist=v('#e-artist').trim();c.year=v('#e-year').trim();c.style=v('#e-style');c.lang=v('#e-lang');c.link=v('#e-link').trim()}
}
async function editItunes(){
  readEdit();const e=edit,q=(e.cur.title+' '+e.cur.artist).trim();
  if(!q){$('#e-msg').textContent='Tapez d\'abord un titre.';return}
  e.busy=true;renderEdit();
  try{e.found=(await itunes(q,6,'',0)).filter(r=>r.trackName).map(fromItunes)}catch(x){e.found=null;e.note='iTunes ne répond pas pour l\'instant. Réessayez dans une minute.'}
  e.busy=false;if(edit===e)renderEdit();
}
function saveEdit(){
  readEdit();const e=edit,c=e.cur,i=e.init,msg=$('#e-msg');
  if(!c.title){msg.textContent='Indiquez au moins le titre.';$('#e-title').focus();return}
  if(c.link&&!/^https:\/\//.test(c.link)){msg.textContent='Le lien doit commencer par https://';$('#e-link').focus();return}
  const y=parseInt(c.year,10),year=y>1800&&y<2200?y:null,ch=k=>c[k]!==i[k];
  let id=e.id,s;
  if(!id){
    id=newId();
    s={title:c.title,artist:c.artist,year,style:c.style,diff:+c.diff,link:c.link,fav:c.fav,sung:0,added:today()};
    if(c.lang){s.lang=c.lang;s.langAuto=false}
    if(c.mood){s.mood=c.mood;s.moodAuto=false;s.moodMine=true}
    if(e.art)s.art=e.art;s.meta='pending';s.seq=seqN++;   // année, style et pochette arrivent seuls (iTunes)
    put(id,s);if(!s.mood)autoMood(id,true);if(s.meta==='pending'){enqueue(1);runQueue()}
  }else{
    if(!songs[id]){closeSheet();return}
    s={...songs[id]};
    if(ch('title'))s.title=c.title;if(ch('artist'))s.artist=c.artist;if(ch('year'))s.year=year;if(ch('style'))s.style=c.style;
    if(ch('diff'))s.diff=+c.diff;if(ch('link'))s.link=c.link;if(ch('fav'))s.fav=c.fav;
    if(ch('lang')){if(c.lang){s.lang=c.lang;s.langAuto=false}else{delete s.lang;s.langAuto=true}}
    if(ch('mood')){s.mood=c.mood;s.moodAuto=false;s.moodMine=true}
    if(e.art){s.art=e.art;s.meta='ok';delete s.seq}
    put(id,s);
    if(ch('lang')&&c.lang){const a=norm(s.artist);if(a)for(const [oid,o] of Object.entries(songs))if(oid!==id&&norm(o.artist)===a&&o.langAuto&&o.lang!==c.lang)put(oid,{...o,lang:c.lang,langAuto:true})}
  }
  const back=e.back;edit=null;
  if(e.friend){openFriend(e.friend,true,'Enregistrée dans votre catalogue : '+c.title+'.');return}
  if(back)openSheet(id);else{closeSheet();if(e.fromAdd)resetAddSearch();const st=$('#s-status');if(st&&!$('#v-ajouter').hidden)st.textContent='Enregistrée : '+c.title+'.';renderResults()}
}
function resetAddSearch(){
  const q=$('#s-q');if(!q)return;q.value='';localFound=[];found=[];stopAudio();renderResults();
  if(!$('#v-ajouter').hidden)$('#search').scrollIntoView({block:'start'});
}
function closeSheet(){const e=edit;$('#sheet').hidden=true;$('#sheet-box').dataset.kind='';edit=null;if(e&&e.fromAdd&&e.id)resetAddSearch()}

function setView(v){
  if(v==='ajouter')setTimeout(()=>{suggFlash='';renderSugg()},0);
  if(v==='reglages')karaDlCounts();
  if(v!=='reglages'&&v!=='amis')lastView=v;
  if(v==='amis')renderAmis();
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.v===v)));
  ['tirage','catalogue','ajouter','reglages','amis'].forEach(x=>$('#v-'+x).hidden=x!==v);
  scrollTo(0,0);
}


function parseDiff(v){v=String(v||'').trim().toLowerCase();if(/^[123]$/.test(v))return+v;if(v.startsWith('fac'))return 1;if(v.startsWith('dif'))return 3;if(v.startsWith('moy'))return 2;return 2}
function parseYear(v){const m=String(v||'').match(/\b(19|20)\d{2}\b/);return m?+m[0]:null}
function parseLang(v){v=String(v||'').trim().toLowerCase();if(!v)return'';const m={fr:/^(fr|fra|fre|fran)/,en:/^(en|eng|ang)/,es:/^(es|spa|esp)/,it:/^(it)/,de:/^(de|deu|ger|all)/,pt:/^(pt|por)/};for(const k in m)if(m[k].test(v))return k;return'other'}
function matchStyle(v){v=String(v||'').trim();if(!v)return'';const x=STYLES.find(s=>s.toLowerCase()===v.toLowerCase());return x||v}

/* events */
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)setView(b.dataset.v)});
$('#f-open').addEventListener('click',()=>openFilters('T'));
$('#f-diffs').addEventListener('click',e=>{const b=e.target.closest('[data-fdiff]');if(!b)return;fT.diff=fT.diff===b.dataset.fdiff?'':b.dataset.fdiff;render()});
$('#f-moods').addEventListener('click',e=>{const b=e.target.closest('[data-fmood]');if(!b)return;fT.mood=fT.mood===b.dataset.fmood?'roue':b.dataset.fmood;render()});
$('#t-reglages').addEventListener('click',()=>setView('reglages'));
$('#c-toggle').addEventListener('click',()=>openFilters('C'));
$('#app-version').textContent=APP_VERSION;
$('#back').addEventListener('click',()=>setView(lastView));
try{if(localStorage.getItem('karaoke-view')==='grid')viewMode='grid'}catch(e){}
$('#c-view').addEventListener('click',()=>{viewMode=viewMode==='rows'?'grid':'rows';try{localStorage.setItem('karaoke-view',viewMode)}catch(e){}render()});
$('#manual-open').addEventListener('click',()=>openEdit(null,{title:$('#s-q').value.trim(),fromAdd:true}));
$('#c-sort').addEventListener('change',e=>{fC.sort=['artist','sung','recent'].includes(e.target.value)?e.target.value:'title';try{localStorage.setItem('karaoke-sort',fC.sort)}catch(x){}render()});
$('#q').addEventListener('input',e=>{fC.q=e.target.value;render()});
$('#list').addEventListener('click',e=>{const f=e.target.closest('button[data-lfav]');if(f){const o=songs[f.dataset.lfav];if(o)put(f.dataset.lfav,{...o,fav:!o.fav});return}const b=e.target.closest('button[data-id]');if(b)openSheet(b.dataset.id)});
$('#screen').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.hasAttribute('data-xprev')){playExtract(t);return}
  if(t.hasAttribute('data-classify')){clsSkip=new Set();openClassify()}
  else if(t.dataset.open)openSheet(t.dataset.open);
  else if(t.dataset.go)setView(t.dataset.go);
});
$('#sheet').addEventListener('click',e=>{
  if(e.target.id==='sheet'){if(edit){readEdit();if(JSON.stringify(edit.cur)!==JSON.stringify(edit.init)||edit.art){$('#e-msg').textContent='Touchez « Enregistrer » ou « Annuler ».';return}}closeSheet();return}
  const t=e.target.closest('button');if(!t)return;
  const msg=$('#s-msg');
  if(t.hasAttribute('data-close'))closeSheet();
  else if(t.hasAttribute('data-ecancel')){const e=edit;edit=null;if(e&&e.friend)openFriend(e.friend,true,'Ajoutée à votre catalogue : '+(songs[e.id]?songs[e.id].title:'')+'.');else if(e&&e.back&&e.id&&songs[e.id])openSheet(e.id);else{closeSheet();if(e&&e.fromAdd&&e.id){resetAddSearch();$('#s-status').textContent='Ajoutée : '+(songs[e.id]?songs[e.id].title:'')+'.'}}}
  else if(t.hasAttribute('data-esave'))saveEdit();
  else if(t.dataset.emood){readEdit();edit.cur.mood=edit.cur.mood===t.dataset.emood?'':t.dataset.emood;renderEdit()}
  else if(t.dataset.ediff){readEdit();edit.cur.diff=t.dataset.ediff;renderEdit()}
  else if(t.hasAttribute('data-efav')){readEdit();edit.cur.fav=!edit.cur.fav;renderEdit()}
  else if(t.hasAttribute('data-eitunes'))editItunes();
  else if(t.dataset.efound!==undefined){readEdit();const r=edit.found&&edit.found[+t.dataset.efound];if(!r)return;const c=edit.cur;c.title=r.title;c.artist=r.artist;if(r.year)c.year=String(r.year);if(STYLES.includes(r.style))c.style=r.style;edit.art=r.art||'';edit.found=null;edit.note='Infos reprises d\'iTunes : vérifiez, puis enregistrez.';renderEdit()}
  else if(t.dataset.fopen){filterOpen=filterOpen===t.dataset.fopen?'':t.dataset.fopen;renderFilters()}
  else if(t.dataset.fk){(filterFor==='T'?fT:fC)[t.dataset.fk]=t.dataset.fv;render();renderFilters()}
  else if(t.dataset.ftog){const F=filterFor==='T'?fT:fC;F[t.dataset.ftog]=!F[t.dataset.ftog];render();renderFilters()}
  else if(t.hasAttribute('data-freset')){if(filterFor==='T')Object.assign(fT,{style:'',era:'',lang:'',fav:false});else Object.assign(fC,{mood:'',style:'',diff:'',era:'',lang:'',check:false});render();renderFilters()}
  else if(t.dataset.fav){const s=songs[t.dataset.fav];put(t.dataset.fav,{...s,fav:!s.fav});openSheet(t.dataset.fav);$('#s-msg').textContent=s.fav?'Retirée des favoris.':'Ajoutée aux favoris.'}
  else if(t.dataset.sungs){const id=t.dataset.sungs;sung(id);if(current===id)sungNow=id;openSheet(id);$('#s-msg').textContent='Noté ! Bravo 🎤';render()}
  else if(t.dataset.yt){if(songs[t.dataset.yt])openPlayer({...songs[t.dataset.yt],id:t.dataset.yt})}
  else if(t.dataset.edit)openEdit(t.dataset.edit,{back:true});
  else if(t.dataset.setmood){const id=t.dataset.id,o=songs[id];put(id,{...o,mood:o.mood===t.dataset.setmood&&!o.moodAuto?'':t.dataset.setmood,moodAuto:false,moodMine:true});openSheet(id)}
  else if(t.dataset.cls){const id=t.dataset.id;put(id,{...songs[id],mood:t.dataset.cls,moodAuto:false,moodMine:true});openClassify()}
  else if(t.dataset.clsskip){clsSkip.add(t.dataset.clsskip);openClassify()}
  else if(t.dataset.okmeta){const id=t.dataset.okmeta;put(id,{...songs[id],meta:'ok'});openSheet(id,true)}
  else if(t.dataset.research)openEdit(t.dataset.research,{back:true,itunes:true});
  else if(t.dataset.del){if(!confirmDel){confirmDel=true;t.textContent='Confirmer la suppression';return}edit=null;remove(t.dataset.del);closeSheet()}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheet').hidden)closeSheet()});
$('#sheet').addEventListener('submit',e=>{e.preventDefault();if(edit)saveEdit()});

/* recherche iTunes */
// fondu : le son monte en 1,5 s au début, descend sur les 2,5 dernières secondes, et s'éteint en douceur quand on l'arrête
function fadeTo(a,v,ms,done){const from=a.volume,t0=performance.now();const step=now=>{const k=Math.min(1,(now-t0)/Math.max(1,ms));try{a.volume=Math.max(0,Math.min(1,from+(v-from)*k))}catch(e){}if(k<1)requestAnimationFrame(step);else if(done)done()};requestAnimationFrame(step)}
function stopAudio(){if(audio){const a=audio;audio=null;a.ontimeupdate=null;fadeTo(a,0,350,()=>a.pause())}playing='';document.querySelectorAll('[data-play],[data-splay],[data-xprev]').forEach(b=>{b.innerHTML=IC.play;b.setAttribute('aria-label','Écouter un extrait')})}
function playPreview(t,url){if(playing===url){stopAudio();return}stopAudio();const a=audio=new Audio(url);playing=url;a.volume=0;a.ontimeupdate=()=>{const r=a.duration-a.currentTime;if(r>0&&r<2.5&&!a.fading){a.fading=true;fadeTo(a,0,r*1000)}};audio.play().then(()=>{fadeTo(a,1,1500);t.innerHTML=IC.stop;t.setAttribute('aria-label','Arrêter l\'extrait')}).catch(()=>{t.title='Lecture impossible'});audio.onended=stopAudio}
/* bouton ▶ sur la pochette de la chanson tirée : extrait de 30 s trouvé sur Deezer (les liens d'extrait expirent : on le cherche à la demande, gardé 10 min) */
const pvCache={};
function coverHTML(s){return '<div class="cover">'+pic(s)+'<button class="pvbtn" type="button" data-xprev data-xt="'+esc(s.title)+'" data-xa="'+esc(s.artist||'')+'" aria-label="Écouter un extrait">'+IC.play+'</button></div>'}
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
  t.disabled=true;t.classList.add('busy');
  try{const url=await previewFor(t.dataset.xt,t.dataset.xa);if(url)playPreview(t,url);else{t.title='Pas d\'extrait trouvé pour cette chanson';t.classList.add('none')}}
  catch(e){t.title='Extrait indisponible pour l\'instant (connexion ?)'}
  finally{t.disabled=false;t.classList.remove('busy')}
}
let localFound=[];
function resultRow(r,key,addAttr){
  const inCat=inCatalogue(r.title,r.artist);
  return '<li>'+pic(r)+'<div><div class="t">'+esc(r.title)+'</div><div class="a">'+esc(r.artist||'')+(r.year?' · '+esc(r.year):'')+(r.mood?' · '+MOODL[r.mood]:r.style?' · '+esc(r.style):'')+'</div></div><div class="acts">'+(r.preview?'<button class="btn icon" type="button" '+(addAttr==='data-sadd'?'data-splay':'data-play')+'="'+key+'" aria-label="Écouter un extrait">'+IC.play+'</button>':'')
   +(editing&&addAttr==='data-add'?'<button class="btn main small" type="button" data-pick="'+key+'">Choisir</button>':inCat?'<span class="done">✓ Déjà là</span>':'<button class="btn main icon" type="button" '+addAttr+'="'+key+'" aria-label="Ajouter '+esc(r.title)+'">'+IC.plus+'</button>')
   +(addAttr==='data-sadd'?'<button class="btn icon" type="button" data-sno="'+key+'" aria-label="Ne plus proposer '+esc(r.title)+'">'+IC.x+'</button>':'')+'</div></li>';
}
function renderResults(){
  catKeys=null;
  const ul=$('#results');let h='';
  if(localFound.length)h+='<li class="head">Dans les classiques</li>'+localFound.map((r,i)=>resultRow(r,'l'+i,'data-add')).join('');
  if(found.length)h+='<li class="head">Sur iTunes</li>'+found.map((r,i)=>resultRow(r,'i'+i,'data-add')).join('');
  ul.innerHTML=h;
}
function itemFor(key){return key[0]==='l'?localFound[+key.slice(1)]:found[+key.slice(1)]}
$('#s-q').addEventListener('input',()=>{
  const q=norm($('#s-q').value);found=[];stopAudio();
  localFound=q.length<2?[]:CLASSICS.filter(c=>norm(c[0]+' '+c[1]).includes(q)).slice(0,5).map(c=>({title:c[0],artist:c[1],year:c[2],style:c[3],lang:c[4],mood:c[5]}));
  $('#s-status').textContent='';renderResults();
});
$('#search').addEventListener('submit',async e=>{
  e.preventDefault();
  const q=$('#s-q').value.trim(),st=$('#s-status'),b=$('#s-go');
  if(!q){st.textContent='Tapez un titre ou un artiste.';return}
  b.disabled=true;st.textContent='Recherche sur iTunes…';stopAudio();$('#s-q').blur();
  try{
    found=(await itunes(q,10,'',0)).filter(r=>r.trackName).map(fromItunes);
    renderResults();
    st.textContent=found.length?'':'Rien trouvé sur iTunes : essayez avec le nom de l\'artiste, ou ajoutez-la à la main.';
  }catch(err){st.textContent='iTunes ne répond pas (connexion ou trop de recherches). Réessayez dans une minute.'}
  finally{b.disabled=false}
});
$('#results').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.play!==undefined){const r=itemFor(t.dataset.play);if(r&&r.preview)playPreview(t,r.preview)}
  else if(t.dataset.add!==undefined){const r=itemFor(t.dataset.add);if(!r)return;stopAudio();openEdit(addSuggestion(r),{note:'Ajoutée ! Année, style et pochette arrivent seules. Vous pouvez déjà choisir la difficulté.',fromAdd:true});$('#s-status').textContent='Ajoutée : '+r.title+(r.artist?' – '+r.artist:'')+'. Elle est dans le catalogue.';renderResults()}

});

/* import + file d'attente iTunes */
let qRun=false,qPause=false,qNote='',qTotal=0,seqN=Date.now();
function loadQ(){try{qTotal=+(localStorage.getItem('karaoke-q-total')||0)}catch(e){qTotal=0}if(!pendingList().length)qTotal=0}
function saveQ(){try{localStorage.setItem('karaoke-q-total',String(qTotal))}catch(e){}}
function pendingList(){return all().filter(s=>s.meta==='pending').sort((a,b)=>(a.seq||0)-(b.seq||0))}
function enqueue(n){if(pendingList().length===n)qTotal=0;qTotal+=n;saveQ()}
function norm(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\(.*?\)|\[.*?\]/g,' ').replace(/\b(feat|ft)\b.*$/,' ').replace(/[^a-z0-9]+/g,' ').trim()}
// Une « version » qui n'est pas l'originale : live, reprise, remaster, karaoké… On la met derrière,
// pour que l'original du morceau gagne toujours (demande du propriétaire : « juste l'original »).
const BADVER=/\b(live|concert|en concert|reprise|cover|tribute|karaok\w*|instrumental|remix|mix|edit|version|remaster\w*|anniversary|deluxe|expanded|edition|acoustic|session|demo|mono|stereo|slowed|sped\s?up|nightcore|clip|paroles|lyrics)\b/i;
function score(s,r){
  const t1=norm(s.title),t2=norm(r.title),a1=norm(s.artist),a2=norm(r.artist);let x=0;
  if(t1&&t1===t2)x+=3;else if(t1&&t2&&(t2.includes(t1)||t1.includes(t2)))x+=2;
  if(a1){if(a1===a2)x+=3;else if(a2&&(a2.includes(a1)||a1.includes(a2)))x+=2;else x-=2}
  // une version live / remaster / reprise ne doit pas passer devant l'originale
  if(BADVER.test(r.title||'')||BADVER.test(r.album||''))x-=4;
  // une année proche de celle qu'on connaît déjà confirme le bon enregistrement
  if(s.year&&r.year&&Math.abs(s.year-r.year)<=1)x+=1;
  return x;
}
async function lookup(id){
  const s=songs[id];if(!s)return;
  const res=(await itunes((s.title+' '+(s.artist||'')).trim(),5)).filter(r=>r.trackName).map(fromItunes);
  if(!songs[id])return;
  let best=null,bs=-99,swap=false;for(const r of res){
    const sc=score(s,r);
    // à égalité, l'année la plus ancienne : c'est l'enregistrement d'origine, pas une compilation
    if(sc>bs||(sc===bs&&best&&r.year&&best.year&&r.year<best.year)){bs=sc;best=r;swap=false}
    // titre et artiste inversés (fréquent dans les titres de vidéos YouTube) : seulement quand l'inversion colle parfaitement
    if(s.artist&&sc<4){const sw=score({title:s.artist,artist:s.title},r);if(sw>=6&&sw>bs){bs=sw;best=r;swap=true}}}
  const u={...songs[id]};if(swap){u.title=s.artist;u.artist=s.title}
  if(best&&bs>=2){
    if(!u.artist)u.artist=best.artist;if(!u.year)u.year=best.year;if(!u.style)u.style=best.style;
    if(best.art&&!u.art)u.art=best.art;   // une pochette déjà là (Deezer, ami…) n'est pas remplacée
    u.meta=norm(s.artist)&&bs>=4?'ok':'check';u.itunes=best.title+' — '+best.artist;
  }else u.meta='miss';
  delete u.seq;put(id,u);if(!u.mood)autoMood(id);
}
function showQueue(){
  const pend=pendingList().length,box=$('#queue'),done=Math.max(0,qTotal-pend);
  const toCheck=all().filter(s=>s.meta==='check'||s.meta==='miss').length;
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
    $('#q-text').textContent='Terminé : '+tot+' chanson'+(tot>1?'s':'')+' traitée'+(tot>1?'s':'')+(toCheck?', '+toCheck+' à vérifier.':'.');
    $('#q-acts').innerHTML=(toCheck?'<button class="btn main" type="button" data-q="check">Voir les chansons à vérifier</button>':'')+'<button class="btn" type="button" data-q="hide">Masquer</button>';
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
      if(fails>=3){qPause=true;qNote='iTunes ne répond plus. Réessayez plus tard avec « Reprendre ».';break}
      qNote='iTunes ne répond pas, nouvel essai dans une minute…';showQueue();await wait(60000);qNote='';continue;
    }
    showQueue();
  }
  qRun=false;if(!pendingList().length){qNote=''}showQueue();
}
$('#q-acts').addEventListener('click',e=>{
  const t=e.target.closest('button[data-q]');if(!t)return;const a=t.dataset.q;
  if(a==='pause'){qPause=true;showQueue()}
  else if(a==='run'){qNote='';runQueue()}
  else if(a==='check'){fC.check=true;setView('catalogue');render()}
  else if(a==='hide'){qTotal=0;saveQ();showQueue()}
});
/* lecture des fichiers d'import (CSV, TXT, exports Excel abîmés) */
const VERSION_RE=/\b(live|remaster(ed)?|version|mix|edit|mono|stereo|deluxe|expanded|acoustic|karaok\w*|instrumental|lyrics?|official|officiel(le)?|clip|paroles|video|vid[ée]o|audio|soundtrack|feat\.?|ft\.?|avec|with|bonus|demo|hd|key)\b|^\s*\d{4}\s*$/i;
function stripVersions(t){
  let prev;
  do{prev=t;t=t.replace(/\s*[\(\[]([^\(\)\[\]]*)[\)\]]/g,(m,inner)=>VERSION_RE.test(inner)?'':m)}while(t!==prev);
  t=t.replace(/\s*[\(\[][^\)\]]*$/,m=>VERSION_RE.test(m)?'':m);
  t=t.replace(/\s+-\s+([^-]*)$/,(m,inner)=>VERSION_RE.test(inner)?'':m);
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
  if(typeof o.fav==='boolean')r.fav=o.fav;if(Number.isInteger(o.sung)&&o.sung>=0)r.sung=o.sung;
  if(/^\d{4}-\d{2}-\d{2}$/.test(str(o.added)))r.added=str(o.added);
  if(o.mood==='triste')o={...o,mood:'doux'};
  if(MOODL[o.mood]||o.mood===''){r.mood=o.mood;r.moodAuto=o.moodAuto===true;if(o.moodMine===true)r.moodMine=true}
  if(/^\d{4}-\d{2}-\d{2}$/.test(str(o.lastSung)))r.lastSung=str(o.lastSung);
  if(LANG[o.lang]){r.lang=o.lang;r.langAuto=o.langAuto===true}else if(o.lang===''){r.lang='';r.langAuto=o.langAuto!==false}
  if(safeImg(o.art))r.art=o.art;
  if(METAS.has(o.meta))r.meta=o.meta;if(r.meta==='pending')r.seq=seqN++;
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
function importText(text){
  const tt=String(text||'').replace(/^\uFEFF/,'').trim();
  if(tt[0]==='{'||tt[0]==='['){let data=null;try{data=JSON.parse(tt)}catch(e){}if(data!==null){const n=restoreJSON(data);if(n<0)$('#imp-msg').textContent='Ce fichier n\'est pas une sauvegarde de Kararoulette.';return Math.max(n,0)}}
  const msg=$('#imp-msg'),{n,dup}=addRows(parseImport(text));
  if(!n){msg.textContent=dup?'Toutes ces chansons sont déjà dans le catalogue.':'Aucune chanson reconnue dans ce texte.';return 0}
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
$('#imp-file').addEventListener('change',e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  const rd=new FileReader();
  rd.onload=()=>{importText(String(rd.result||''));e.target.value=''};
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
  $('#bk-msg').textContent='Sauvegarde complète téléchargée ('+plural(list.length)+').';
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
const MOOD=MOODL;
for(const c of CLASSICS)if(c[5]==='triste')c[5]='doux';
const CLASSIC_MOOD={};for(const c of CLASSICS)CLASSIC_MOOD[norm(c[0])+'|'+norm(c[1])]=c[5];
function withMood(s){if(s.mood===undefined){const m=CLASSIC_MOOD[norm(s.title)+'|'+norm(s.artist)];return m?{...s,mood:m,moodAuto:true}:{...s,mood:''}}return s}
function unclassified(){return all().filter(s=>!s.mood).sort((a,b)=>cmp(a.title,b.title))}
let clsSkip=new Set();
function openClassify(){
  const todo=unclassified().filter(s=>!clsSkip.has(s.id));
  const box=$('#sheet-box');
  if(!todo.length){box.innerHTML='<button class="btn small" type="button" data-close style="justify-self:end">Fermer</button><h2 id="s-title">C\'est fini !</h2><p>'+(unclassified().length?'Il reste '+plural(unclassified().length)+' passée'+(unclassified().length>1?'s':'')+' sans ambiance.':'Toutes vos chansons ont une ambiance.')+'</p>';$('#sheet').hidden=false;return}
  const s=todo[0],done=all().length-unclassified().length;
  box.innerHTML='<button class="btn small" type="button" data-close style="justify-self:end">Terminer</button><p class="hint">Classement rapide · '+done+' sur '+all().length+' classée'+(done>1?'s':'')+'</p><div class="shead">'+pic(s)+'<div><h2 id="s-title">'+esc(s.title)+'</h2><p class="art">'+esc(s.artist||'Artiste inconnu')+'</p></div></div><p class="hint">Quelle ambiance pour cette chanson ?</p><div class="moodgrid">'+Object.entries(MOOD).map(([k,v])=>'<button class="chip m-'+k+'" type="button" data-cls="'+k+'" data-id="'+esc(s.id)+'">'+moodChip(k)+'</button>').join('')+'</div><div class="actions"><a class="btn" href="'+esc(ytUrl(s))+'" target="_blank" rel="noopener">Écouter sur YouTube</a><button class="btn" type="button" data-clsskip="'+esc(s.id)+'">Je ne sais pas</button></div>';
  $('#sheet').hidden=false;
}

/* suggestions */
let dismissed=new Set();try{dismissed=new Set(JSON.parse(localStorage.getItem('karaoke-dismissed')||'[]'))}catch(e){}
function saveDismissed(){try{localStorage.setItem('karaoke-dismissed',JSON.stringify([...dismissed]))}catch(e){}}
let suggMode='hits',suggShown=6,artistIdeas=[],ideasBusy=false,suggOrder=null;
let catKeys=null;
function inCatalogue(t,a){
  if(!catKeys){catKeys={};for(const s of all()){const k=norm(stripVersions(s.title));(catKeys[k]=catKeys[k]||[]).push(norm(s.artist))}}
  const list=catKeys[norm(stripVersions(t))];if(!list)return false;
  const na=norm(a),parts=x=>x.split(/ (?:and|et|with|x|vs) /).map(y=>y.trim()).filter(Boolean);
  return list.some(x=>!x||!na||x===na||x.includes(na)||na.includes(x)||parts(x).some(p=>parts(na).includes(p)));
}
let suggFlash='';
function renderSugg(){
  catKeys=null;
  document.querySelectorAll('[data-smode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.smode===suggMode)));
  $('#sg-filters').hidden=suggMode==='artists';$('#sg-mood').closest('label').hidden=suggMode==='artists';$('#sg-ideas').hidden=suggMode!=='artists';
  const ul=$('#sg-list');let items=[];
  if(suggMode==='hits'){
    if(!hits&&!hitsBusy&&!$('#v-ajouter').hidden)loadHits();
    const lg=$('#sg-lang').value,md=$('#sg-mood').value;
    const cand=(hits||[]).filter(r=>(!lg||(lg==='other'?r.lang&&!['fr','en'].includes(r.lang):r.lang===lg))&&!dismissed.has(norm(r.title)+'|'+norm(r.artist))&&!inCatalogue(r.title,r.artist))
      .map(r=>({title:r.title,artist:r.artist,mood:knownMood(r)}));
    items=md?cand.filter(r=>r.mood===md):cand;
    if(md&&items.length<suggShown&&ambAvailable()){const todo=cand.filter(r=>!r.mood&&!(mkey(r) in moodCache));if(todo.length)moodScan(todo)}
    $('#sg-status').textContent=suggFlash+(hitsBusy?hitsNote:hitsErr&&!hits?'Les tubes du karaoké ne se chargent pas pour l\'instant (connexion ou iTunes indisponible). Essayez les « Classiques ».':md&&!ambAvailable()?ambWhyText():(moodBusy&&md?'Recherche de tubes « '+MOODL[md]+' »… '+moodScanned+' analysés. ':'')+items.length+' tube'+(items.length>1?'s':'')+(md?' « '+MOODL[md]+' »':'')+' pas encore dans votre catalogue, les plus chantés en premier.');
  }else if(suggMode==='classics'){
    if(!suggOrder){suggOrder=CLASSICS.map((c,i)=>i);for(let i=suggOrder.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[suggOrder[i],suggOrder[j]]=[suggOrder[j],suggOrder[i]]}}
    const lg=$('#sg-lang').value,md=$('#sg-mood').value;
    items=suggOrder.map(i=>CLASSICS[i]).filter(c=>(!lg||(lg==='other'?!['fr','en'].includes(c[4]):c[4]===lg))&&(!md||c[5]===md)&&!dismissed.has(norm(c[0])+'|'+norm(c[1]))&&!inCatalogue(c[0],c[1]))
      .map(c=>({title:c[0],artist:c[1],year:c[2],style:c[3],lang:c[4],mood:c[5]}));
    $('#sg-status').textContent=suggFlash+(items.length?items.length+' classique'+(items.length>1?'s':'')+' pas encore dans votre catalogue.':'Vous avez déjà tous les classiques de cette sélection !');
  }else{
    items=artistIdeas.filter(r=>!dismissed.has(norm(r.title)+'|'+norm(r.artist))&&!inCatalogue(r.title,r.artist));
    if(!ideasBusy)$('#sg-status').textContent=suggFlash+(artistIdeas.length?items.length+' idée'+(items.length>1?'s':'')+' tirée'+(items.length>1?'s':'')+' d\'iTunes, à partir de vos artistes.':'Appuyez sur « Chercher des idées » : le site regarde les autres chansons de vos artistes préférés sur iTunes.');
  }
  window._sugg=items.slice(0,suggShown);
  ul.innerHTML=window._sugg.map((r,i)=>resultRow(r,i,'data-sadd')).join('');
  if(suggMode==='hits'&&ambAvailable()&&!moodBusy){const miss=window._sugg.filter(r=>!r.mood&&!(mkey(r) in moodCache));if(miss.length)moodScan(miss,true)}
  $('#sg-more').hidden=items.length<=suggShown;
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
    hitsNote='Chargement des tubes du karaoké ('+(i+1)+' sur '+KLABELS.length+')…';if(suggMode==='hits'&&!$('#v-ajouter').hidden)renderSugg();if(drawMode==='party'&&typeof renderParty==='function')renderParty();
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
  if(suggMode==='hits')renderSugg();
  if(drawMode==='party'&&typeof renderParty==='function')renderParty();
}
async function findArtistIdeas(){
  if(ideasBusy)return;
  const score={};
  for(const s of all()){const a=s.artist&&s.artist.trim();if(!a||/karaok|backing|instrumental/i.test(a))continue;score[a]=(score[a]||0)+1+(s.fav?2:0)+Math.min(s.sung||0,5)}
  const artists=Object.entries(score).sort((x,y)=>y[1]-x[1]).slice(0,8).map(x=>x[0]);
  if(!artists.length){$('#sg-status').textContent='Ajoutez d\'abord quelques chansons avec leur artiste.';return}
  ideasBusy=true;$('#sg-find').disabled=true;artistIdeas=[];
  for(let i=0;i<artists.length;i++){
    const a=artists[i];$('#sg-status').textContent='Recherche des chansons de '+a+' ('+(i+1)+' sur '+artists.length+')…';
    try{
      const res=(await itunes(a,25,'artistTerm')).filter(r=>r.trackName&&norm(r.artistName).includes(norm(a))).map(fromItunes);
      const seen=new Set(),picked=[];
      for(const r of res){const t=stripVersions(r.title),k=norm(t);if(!k||seen.has(k)||/karaok|instrumental|remix|live/i.test(r.title)||inCatalogue(t,r.artist))continue;seen.add(k);picked.push({...r,title:t});if(picked.length>=4)break}
      artistIdeas.push(...picked);renderSugg();
    }catch(e){}
  }
  ideasBusy=false;$('#sg-find').disabled=false;renderSugg();
}
/* ambiance proposée : ReccoBeats (énergie, dansabilité, gratuit, sans clé) + Wikipédia (catégories « ballads »),
   interrogés directement depuis l'appli. Règle : ballade (et pas très énergique) ou calme → Émotion ; sinon dansant → Ça danse, sinon → Ça envoie. */
const mkey=r=>norm(r.title)+'|'+norm(r.artist);
let clsNote='',ambWait=false,moodCache={},ambState='',ambOffUntil=0,moodBusy=false,moodScanned=0,autoIds=new Set(),autoTimer=null;
try{moodCache=JSON.parse(localStorage.getItem('karaoke-moods2')||'{}')||{}}catch(e){moodCache={}}
try{localStorage.removeItem('karaoke-moods')}catch(e){}
function saveMoodCache(){try{localStorage.setItem('karaoke-moods2',JSON.stringify(moodCache))}catch(e){}}
// ambiance connue : analysée sur cet appareil, sinon liste des classiques, sinon calculée à l'avance pour les playlists Deezer proposées (ambiances-deezer.js)
const DZ_MOODS=window.KARA_DZ_MOODS||{};
function knownMood(r){const k=mkey(r);return MOODL[moodCache[k]]?moodCache[k]:(CLASSIC_MOOD[k]||(MOODL[DZ_MOODS[k]]?DZ_MOODS[k]:''))}
function ambAvailable(){return /^https?:$/.test(location.protocol)&&navigator.onLine!==false&&Date.now()>ambOffUntil}
function ambWhyText(){return !/^https?:$/.test(location.protocol)?'Les ambiances automatiques fonctionnent sur le site en ligne.':'Les ambiances automatiques ne répondent pas pour l\'instant (connexion ?). Réessayez dans une minute.'}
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
async function askMoods(list){
  const todo=list.filter(r=>r.artist&&!(mkey(r) in moodCache)).slice(0,10);
  list.filter(r=>!r.artist).forEach(r=>moodCache[mkey(r)]='');
  if(!todo.length||!ambAvailable())return 0;
  let n=0;
  for(const x of todo){
    try{moodCache[mkey(x)]=await moodOf(x.title,x.artist);n++}catch(e){console.warn('ambiance',x.title,e);ambOffUntil=Date.now()+60000;break}
    await pauseMs(300);
  }
  saveMoodCache();return n;
}
async function moodScan(cands,once){
  if(moodBusy)return;moodBusy=true;moodScanned=0;
  try{
    for(let i=0;i<cands.length;i+=10){
      const n=await askMoods(cands.slice(i,i+10));moodScanned+=n;if(!n&&!ambAvailable())break;
      if(suggMode==='hits'&&!$('#v-ajouter').hidden)renderSuggQuiet();
      if(once)break;
      const md=$('#sg-mood').value;if(!md||$('#v-ajouter').hidden)break;
      if(cands.filter(r=>knownMood(r)===md).length>=suggShown||moodScanned>=40)break;
    }
  }finally{moodBusy=false;if(suggMode==='hits'&&!$('#v-ajouter').hidden)renderSuggQuiet()}
}
function renderSuggQuiet(){const y=scrollY;renderSugg();scrollTo(0,y)}
function autoMood(id,now){if(!ambAvailable())return;const s=songs[id];if(now&&s&&moodCache[mkey(s)]==='')delete moodCache[mkey(s)];autoIds.add(id);clearTimeout(autoTimer);autoTimer=setTimeout(flushAutoMood,now?50:2500);if(now&&edit&&edit.id===id){edit.moodWait=true;readEdit();renderEdit()}}
async function flushAutoMood(){
  const ids=[...autoIds].filter(id=>songs[id]&&!songs[id].mood&&songs[id].artist).slice(0,10);ids.forEach(id=>autoIds.delete(id));
  if(!ids.length)return;
  await askMoods(ids.map(id=>songs[id]));
  for(const id of ids){const s=songs[id];const m=s&&moodCache[mkey(s)];if(s&&!s.mood&&!s.moodMine&&MOODL[m])put(id,{...s,mood:m,moodAuto:true});
    if(edit&&edit.id===id){readEdit();edit.moodWait=false;const now=songs[id];if(now&&edit.cur.mood===edit.init.mood&&MOODL[now.mood]){edit.cur.mood=edit.init.mood=now.mood;edit.moodProposed=true}renderEdit()}}
  if(autoIds.size)autoTimer=setTimeout(flushAutoMood,1500);
}
async function proposeAllMoods(){
  const btn=$('#cls-auto');
  if(!ambAvailable()){clsNote=ambWhyText();render();setTimeout(()=>{clsNote='';render()},9000);return}
  const list=all().filter(s=>!s.mood&&s.artist);if(!list.length){clsNote='Rien à proposer : il manque l\'artiste des chansons sans ambiance.';render();setTimeout(()=>{clsNote='';render()},9000);return}
  btn.disabled=true;let done=0,found=0;
  for(let i=0;i<list.length;i+=10){
    const part=list.slice(i,i+10);await askMoods(part);
    for(const x of part){const s=songs[x.id];if(!s||s.mood)continue;const m=moodCache[mkey(s)];if(MOODL[m]){put(x.id,{...s,mood:m,moodAuto:true});found++}}
    done+=part.length;clsNote='Ambiances proposées : '+found+' sur '+done+' analysées…';render();
    if(!ambAvailable())break;
  }
  btn.disabled=false;
  const left=all().filter(s=>!s.mood).length;
  clsNote=(ambAvailable()?found+' ambiance'+(found>1?'s':'')+' proposée'+(found>1?'s':'')+'. ':ambWhyText()+' ')+(left?plural(left)+' encore sans ambiance.':'');render();setTimeout(()=>{clsNote='';render()},9000);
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
  if(r.lang){s.lang=r.lang;s.langAuto=false}
  if(r.mood){s.mood=r.mood;s.moodAuto=true}
  if(r.art)s.art=r.art;
  // une pochette ne suffit pas : si l'année ou le style manquent, on demande la fiche complète à iTunes
  // (la pochette déjà là n'est pas remplacée). C'est ce qui fait les ajouts de playlist.
  if(!s.art||!s.year||!s.style){s.meta='pending';s.seq=seqN++}else s.meta='ok';
  const nid=newId();put(nid,s);if(!s.mood)autoMood(nid,true);
  if(s.meta==='pending'){enqueue(1);runQueue()}
  return nid;
}
document.querySelectorAll('[data-smode]').forEach(b=>b.addEventListener('click',()=>{suggFlash='';suggMode=b.dataset.smode;suggShown=6;renderSugg()}));
$('#sg-lang').addEventListener('change',()=>{suggShown=6;renderSugg()});
$('#sg-mood').addEventListener('change',()=>{suggShown=6;renderSugg()});
$('#sg-more').addEventListener('click',()=>{suggShown+=6;renderSugg()});
$('#sg-find').addEventListener('click',findArtistIdeas);
$('#sg-list').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;const items=window._sugg||[];
  if(t.dataset.sadd!==undefined){const r=items[+t.dataset.sadd];if(!r)return;stopAudio();suggFlash='Ajoutée : '+r.title+'. ';const nid=addSuggestion(r);renderSugg();openEdit(nid,{note:'Ajoutée ! Année, style et pochette arrivent seules. Vous pouvez déjà choisir la difficulté.',fromAdd:true})}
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
const FBCONF=TEST?TEST.config:FIREBASE;
const canSync=/^https?:$/.test(location.protocol)&&!!FBCONF.apiKey;
let fb=null,fbLoading=null,fbUser=null,fbUnsub=null,fbRef=null,accBusy=false,outArmed=false,liveOk=false,pulling=null,creating=false;
let syncBase=null,syncTimer=null,syncBusy=false,syncAgain=false,syncAt='',syncNote='',syncErr=false;
let accUid='';
try{accUid=localStorage.getItem('karaoke-account')||'';syncBase=JSON.parse(localStorage.getItem('karaoke-fb-base')||'null');localStorage.removeItem('karaoke-sync-code');localStorage.removeItem('karaoke-sync-base')}catch(e){}
if(!syncBase||typeof syncBase!=='object'||Array.isArray(syncBase))syncBase=null;
function saveSync(){try{if(accUid)localStorage.setItem('karaoke-account',accUid);else localStorage.removeItem('karaoke-account');if(syncBase)localStorage.setItem('karaoke-fb-base',JSON.stringify(syncBase));else localStorage.removeItem('karaoke-fb-base')}catch(e){}}
const sameSong=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function diffOps(from,to){const ops=[];for(const id of Object.keys(to))if(!from[id]||!sameSong(from[id],to[id]))ops.push({id,song:to[id]});for(const id of Object.keys(from))if(!Object.prototype.hasOwnProperty.call(to,id))ops.push({id,song:null});return ops}
function applyOps(base,ops){const r={...base};for(const o of ops){if(o.song===null)delete r[o.id];else r[o.id]=o.song}return r}
function cleanServer(d){const r={};if(d&&d.songs&&typeof d.songs==='object'&&!Array.isArray(d.songs))for(const [id,s] of Object.entries(d.songs))if(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(id)&&s&&typeof s==='object'&&typeof s.title==='string')r[id]=s.mood==='triste'?{...s,mood:'doux'}:s;return r}
function scheduleSync(ms){if(!fbUser||!syncBase)return;clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,ms===undefined?1500:ms)}
const hhmm=()=>new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
function showSync(text){
  const on=!!fbUser;
  $('#acc-off').hidden=on||!canSync;$('#acc-on').hidden=!on;
  if(!canSync)$('#acc-intro').textContent=location.protocol==='file:'?'Les comptes fonctionnent sur le site publié, pas quand le fichier est ouvert directement sur l\'ordinateur. Les chansons restent sur cet appareil.':'Les comptes ne sont pas encore activés sur ce site. Les chansons restent sur cet appareil.';
  if(on){$('#acc-who').textContent=fbUser.email||fbUser.displayName||'compte';$('#acc-verify').hidden=fbUser.emailVerified||!(fbUser.providerData||[]).some(p=>p.providerId==='password')}
  if(text!==undefined)$('#acc-msg').textContent=text;
  if(saveErr){setStatus('Mémoire pleine · faites une sauvegarde','warn');return}
  if(qRun&&pendingList().length)return;
  if(!on){setStatus(accUid&&canSync?'Connexion…':'Sur cet appareil',accUid&&canSync?'busy':'local');return}
  setStatus(syncErr?'Hors ligne · envoi plus tard':syncAt?'En ligne · à jour à '+syncAt:'Connexion…',syncErr?'warn':syncAt?'ok':'busy');
}
const errCode=e=>e&&e.code?' ('+String(e.code).replace(/^[a-z]+\//,'')+')':'';
const offMsg=e=>'Pas de connexion au catalogue en ligne pour l\'instant'+errCode(e)+' : vos changements sont gardés sur cet appareil et seront envoyés plus tard.';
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
  fbLoading.catch(()=>{fbLoading=null;syncErr=true;showSync('Impossible de joindre le service des comptes pour l\'instant. Vos chansons restent sur cet appareil.')});
  return fbLoading;
}
function authMsg(e){
  const c=(e&&e.code)||'';
  return ({'auth/invalid-credential':'E-mail ou mot de passe incorrect.','auth/wrong-password':'E-mail ou mot de passe incorrect.','auth/user-not-found':'Aucun compte avec cet e-mail.',
    'auth/email-already-in-use':'Un compte existe déjà avec cet e-mail : utilisez « Se connecter » (ou « Continuer avec Google » si vous l\'avez créé ainsi).',
    'auth/invalid-email':'Cette adresse e-mail n\'est pas valide.','auth/weak-password':'Mot de passe trop court : 8 caractères minimum.','auth/missing-password':'Tapez votre mot de passe.',
    'auth/too-many-requests':'Trop d\'essais : patientez quelques minutes.','auth/network-request-failed':'Pas de connexion Internet pour l\'instant.',
    'auth/popup-closed-by-user':'','auth/cancelled-popup-request':'','auth/user-disabled':'Ce compte a été désactivé.',
    'auth/unauthorized-domain':(window.top!==window?'La connexion ne marche pas quand l\'appli est affichée à l\'intérieur d\'une autre page : ouvrez l\'adresse directement dans un onglet du navigateur. ':'')+'Adresse vue par Firebase : '+location.hostname+' (à ajouter dans Authentication → Paramètres → Domaines autorisés si elle n\'y est pas).',
    'auth/operation-not-allowed':'Ce mode de connexion n\'est pas activé dans Firebase.'})[c]??'La connexion a échoué. Réessayez dans un instant.';
}
async function onUser(user){
  if(fbUnsub){fbUnsub();fbUnsub=null}
  fbUser=user||null;
  if(!user){if(accUid){accUid='';syncBase=null;syncAt='';saveSync()}stopSocial();profile=null;saveProfileCache();renderSocial();showSync();return}
  if(accUid&&accUid!==user.uid){songs={};syncBase=null;saveLocal(true);render()} // chansons d'un autre compte : on ne les mélange pas
  accUid=user.uid;saveSync();showSync();
  fbRef=fb.doc(fb.db,'catalogues',user.uid);liveOk=false;
  // mise à jour en direct si possible ; on lit aussi le catalogue une fois, pour ne pas dépendre du direct
  if(!(TEST&&TEST.noLive))fbUnsub=fb.onSnapshot(fbRef,snap=>{if(!snap.metadata.fromCache)liveOk=true;onRemote(snap,user)},e=>{liveOk=false;syncErr=true;showSync(e&&e.code==='permission-denied'?'Accès au catalogue en ligne refusé (règles Firebase).':offMsg(e))});
  pullNow();
  startSocial(user);renderSocial();
}
/* lecture directe du catalogue en ligne (au démarrage, sur « Synchroniser maintenant », et quand le direct ne marche pas) */
function pullNow(){
  if(!fbUser||!fbRef)return Promise.resolve();
  if(pulling)return pulling;
  const user=fbUser;
  pulling=(async()=>{try{await onRemote(await withTimeout(fb.getDoc(fbRef),20000),user)}catch(e){syncErr=true;showSync(e&&e.code==='permission-denied'?'Accès au catalogue en ligne refusé (règles Firebase).':offMsg(e))}finally{pulling=null}})();
  return pulling;
}
async function onRemote(snap,user){
  if(snap.metadata.hasPendingWrites||user!==fbUser)return;
  if(!snap.exists()){if(creating)return;creating=true;try{await withTimeout(fb.setDoc(fbRef,{songs:{},updated:fb.serverTimestamp()}),20000);if(!liveOk)setTimeout(pullNow,300)}catch(e){syncErr=true;showSync(offMsg(e))}finally{creating=false}return}
  const remote=cleanServer(snap.data());let extra,msg;
  if(!syncBase){ // première connexion de ce compte sur cet appareil : on garde la version en ligne, on ajoute les chansons absentes
    const keys=new Set(Object.values(remote).map(s=>norm(s.title)+'|'+norm(s.artist)));
    extra=Object.entries(songs).filter(([id,s])=>!remote[id]&&!keys.has(norm(s.title)+'|'+norm(s.artist))).map(([id,song])=>({id,song}));
    const n=Object.keys(remote).length;
    msg=(n?plural(n)+' dans votre compte':'Votre compte était vide')+(extra.length?', '+plural(extra.length)+' ajoutée'+(extra.length>1?'s':'')+' depuis cet appareil.':'.');
    syncNote=msg;
  }else extra=diffOps(syncBase,songs);
  syncBase=remote;songs=applyOps(remote,extra);saveSync();saveLocal(true);render();
  syncAt=hhmm();syncErr=false;showSync(syncNote||'Tout est à jour.');
  if(extra.length)scheduleSync(300);else syncNote='';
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
    showSync(e&&e.code==='permission-denied'?'Le catalogue en ligne a refusé ce changement (catalogue trop grand ?). Vos chansons restent sur cet appareil.':offMsg(e));
    if(e&&e.code==='timeout')syncAgain=true;
  }finally{syncBusy=false;if(syncAgain&&fbUser){syncAgain=false;scheduleSync(syncErr?30000:300)}}
}
async function accRun(fn){
  if(accBusy)return;accBusy=true;document.querySelectorAll('#account button').forEach(b=>b.disabled=true);
  try{await fn()}catch(e){showSync(authMsg(e))}
  finally{accBusy=false;document.querySelectorAll('#account button').forEach(b=>b.disabled=false)}
}
const accCreds=()=>{const email=$('#acc-email').value.trim(),pass=$('#acc-pass').value;return{email,pass}};
// Appli Android : fenêtre Google native (plugin Capacitor), car Google refuse la connexion dans une page intégrée
const nativeGoogle=()=>/KararouletteApp/.test(navigator.userAgent)&&window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.FirebaseAuthentication||null;
$('#acc-google').addEventListener('click',()=>accRun(async()=>{
  const NG=nativeGoogle();
  if(NG){
    showSync('Connexion avec Google…');let r;
    try{r=await NG.signInWithGoogle({skipNativeAuth:true})}
    catch(e){if(/cancel|annul|dismiss/i.test(String(e&&(e.code||e.message))))showSync('Connexion annulée.');else showSync('Google n\'a pas pu ouvrir la connexion ('+String(e&&(e.code||e.message)||'erreur').slice(0,80)+'). Utilisez votre e-mail et votre mot de passe.');return}
    const t=r&&r.credential&&r.credential.idToken;if(!t){showSync('Google n\'a pas renvoyé de jeton de connexion. Utilisez votre e-mail et votre mot de passe.');return}
    const f=await loadFb();await f.signInWithCredential(f.auth,f.GoogleAuthProvider.credential(t));return;
  }
  showSync('Connexion avec Google…');const f=await loadFb();const p=new f.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
  try{await f.signInWithPopup(f.auth,p)}
  catch(e){if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].includes(e.code))await f.signInWithRedirect(f.auth,p);else throw e}
}));
$('#acc-login').addEventListener('click',()=>accRun(async()=>{
  const {email,pass}=accCreds();if(!email||!pass){showSync('Tapez votre e-mail et votre mot de passe.');return}
  showSync('Connexion…');const f=await loadFb();await f.signInWithEmailAndPassword(f.auth,email,pass);$('#acc-pass').value='';
}));
$('#acc-create').addEventListener('click',()=>accRun(async()=>{
  const {email,pass}=accCreds();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){showSync('Tapez une adresse e-mail valide.');return}
  if(pass.length<8){showSync('Choisissez un mot de passe d\'au moins 8 caractères.');return}
  showSync('Création du compte…');const f=await loadFb();const r=await f.createUserWithEmailAndPassword(f.auth,email,pass);$('#acc-pass').value='';
  try{await f.sendEmailVerification(r.user)}catch(e){}
  syncNote='Compte créé ! Un e-mail de confirmation vous a été envoyé.';showSync(syncNote);
}));
$('#acc-pass').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#acc-login').click()}});
$('#acc-reset').addEventListener('click',()=>accRun(async()=>{
  const {email}=accCreds();if(!email){showSync('Tapez d\'abord votre e-mail ci-dessus, puis touchez « Mot de passe oublié ? ».');return}
  const f=await loadFb();
  try{await f.sendPasswordResetEmail(f.auth,email)}catch(e){if(e.code!=='auth/user-not-found')throw e}
  showSync('Si un compte existe pour '+email+', un e-mail pour choisir un nouveau mot de passe vient de partir.');
}));
$('#acc-resend').addEventListener('click',()=>accRun(async()=>{await fb.sendEmailVerification(fbUser);showSync('E-mail de confirmation renvoyé.')}));
$('#acc-sync').addEventListener('click',async()=>{showSync('Synchronisation…');await pullNow();await syncNow()});
$('#acc-out').addEventListener('click',()=>accRun(async()=>{
  const pending=syncBase?diffOps(syncBase,songs).length:0;
  if(pending){await syncNow();}
  if(syncBase&&diffOps(syncBase,songs).length&&!outArmed){outArmed=true;$('#acc-out').textContent='Se déconnecter quand même';showSync('Des changements n\'ont pas encore pu être envoyés (pas de connexion). Si vous vous déconnectez maintenant, ils seront perdus.');return}
  outArmed=false;$('#acc-out').textContent='Se déconnecter';
  clearTimeout(syncTimer);await fb.signOut(fb.auth);
  songs={};syncBase=null;accUid='';syncAt='';syncErr=false;current=null;saveSync();saveLocal(true);stopSocial();profile=null;profAsked=false;saveProfileCache();renderSocial();
  try{localStorage.removeItem('karaoke-bag')}catch(e){}
  render();showSync('Vous êtes déconnecté. Vos chansons restent dans votre compte ; cet appareil a été vidé.');
}));
document.addEventListener('visibilitychange',async()=>{if(!fbUser)return;if(!liveOk&&document.visibilityState==='visible')await pullNow();syncNow()});
addEventListener('online',async()=>{if(fbUser){syncErr=false;if(!liveOk)await pullNow();syncNow()}});

/* ===== Profil (pseudo unique + avatar) et amis =====
   profils/{uid} = {pseudo, cle (pseudo en minuscules), avatar}, pseudos/{cle} = {uid} (réservation),
   profils/{uid}/amis/{ami} = {depuis}, demandes/{de}_{pour} = {de, pour, le}. Règles : firestore.rules. */
const SEARCH_IC='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const AVS=window.KARA_AVATARS||{list:{},colors:{},svg:()=>''},AV=AVS.list;
const PSEUDO_RE=/^[A-Za-z0-9_.-]{3,20}$/,PHOTO_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/,PHOTO_MAX=40000;
let avN=0,profile=null,profAsked=false,socialUnsubs=[],reqIn=[],reqOut=[],friendIds=[],people={},friendView=null,unfriendArmed=false,pseudoTimer=null,amSearch=[];
try{profile=JSON.parse(localStorage.getItem('karaoke-profile')||'null')}catch(e){}
const goodPhoto=v=>typeof v==='string'&&v.length<=PHOTO_MAX&&PHOTO_RE.test(v);
// p = {avatar, fond, photo, pseudo} : photo importée, sinon personnage dessiné sur sa couleur de fond, sinon l'initiale
function avatarHTML(p,cls){
  p=p||{};avN++;
  if(goodPhoto(p.photo))return '<span class="av'+(cls?' '+cls:'')+'" aria-hidden="true"><img alt="" src="'+esc(p.photo)+'"></span>';
  if(!AV[p.avatar])return '<span class="av av-none'+(cls?' '+cls:'')+'" aria-hidden="true">'+initial(p.pseudo||'♪')+'</span>';
  return '<span class="av'+(cls?' '+cls:'')+'" aria-hidden="true">'+AVS.svg(p.avatar,AVS.colors[p.fond]?p.fond:'',avN)+'</span>';
}
const cleanProfile=d=>d&&typeof d.pseudo==='string'&&PSEUDO_RE.test(d.pseudo)?{pseudo:d.pseudo,cle:d.pseudo.toLowerCase(),avatar:AV[d.avatar]?d.avatar:'',fond:AVS.colors[d.fond]?d.fond:'',photo:goodPhoto(d.photo)?d.photo:''}:null;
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
const GEAR=$('#t-reglages').innerHTML;
function renderSocial(){
  const on=!!fbUser;
  $('#t-reglages').innerHTML=on&&profile?avatarHTML(profile,'av-top'):GEAR;
  $('#t-reglages').classList.toggle('has-av',on&&!!profile);
  $('#t-reglages').classList.toggle('dot',on&&reqIn.length>0);
  $('#t-reglages').setAttribute('aria-label',on&&reqIn.length?'Réglages (demande d\'ami en attente)':'Réglages');
  if(on){
    $('#acc-av').innerHTML=avatarHTML(profile,'av-me');
    $('#acc-name').textContent=profile?profile.pseudo:'Choisissez votre pseudo';
    $('#acc-prof').textContent=profile?'Modifier':'Choisir';
    $('#acc-req').textContent=reqIn.length?String(reqIn.length):'';
    $('#acc-fcount').textContent=friendIds.length?'('+friendIds.length+')':'';
  }
  if(!$('#v-amis').hidden)renderAmis();
  if(drawMode==='party'&&party){renderParty();if(on)partyFetch()}
}
/* --- fiche « Votre profil » --- */
let profEdit=null;
function openProfile(first){
  if(!fbUser)return;
  const sugg=(fbUser.displayName||(fbUser.email||'').split('@')[0]||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9_.-]+/g,'').slice(0,20);
  profEdit={first,pseudo:profile?profile.pseudo:(sugg.length>=3?sugg:''),avatar:profile&&profile.avatar||'',fond:profile&&profile.fond||'',photo:profile&&profile.photo||''};
  renderProfile();$('#sheet').hidden=false;
  if(profEdit.pseudo)checkPseudo();
}
function renderProfile(){
  const box=$('#sheet-box'),e=profEdit,keep=$('#p-pseudo')&&box.dataset.kind==='profile';
  if(keep)e.pseudo=$('#p-pseudo').value;
  const chk=keep?$('#p-check').outerHTML:'<p class="hint" id="p-check">3 à 20 caractères : lettres sans accent, chiffres, point, tiret ou tiret bas.</p>',msg=keep?$('#p-msg').textContent:'';
  const top=box.scrollTop;box.dataset.kind='profile';
  const fond=e.fond||(AV[e.avatar]&&AV[e.avatar].color)||'magenta';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">'+(e.first?'Bienvenue ! 🎤':'Votre profil')+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +(e.first?'<p class="hint">Choisissez un pseudo et un avatar : vos amis vous trouveront ainsi, et ils s\'afficheront en soirée.</p>':'')
   +'<div class="me">'+avatarHTML({...e,pseudo:e.pseudo||'?'},'av-me')+'<div class="me-t"><label>Pseudo<input type="text" id="p-pseudo" maxlength="20" autocomplete="nickname" autocapitalize="off" spellcheck="false" value="'+esc(e.pseudo)+'"></label></div></div>'
   +chk
   +(e.crop?'<p class="flabel">Cadrez votre photo</p><div class="crop" id="p-crop"><img id="p-cimg" alt="" draggable="false"><span class="crop-ring" aria-hidden="true"></span></div>'
     +'<label class="zoom">Zoom<input type="range" id="p-zoom" min="1" max="4" step="0.01" value="'+e.crop.z+'"></label>'
     +'<p class="hint">Faites glisser la photo, et zoomez avec le curseur (ou en pinçant avec deux doigts).</p>'
     +'<p class="msg" id="p-msg" role="status">'+esc(msg)+'</p>'
     +'<div class="ffoot"><button class="btn" type="button" data-pcrop-no>Annuler</button><button class="btn main" type="button" data-pcrop-ok>Valider le cadrage</button></div>':'')
   +(e.crop?'':'<div class="actions"><label class="btn" for="p-file">📷 Importer une photo</label>'+(e.photo?'<button class="btn" type="button" data-pnophoto>Retirer la photo</button>':'')+'</div>'
   +'<input type="file" id="p-file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" hidden>'
   +'<p class="flabel">'+(e.photo?'Ou un personnage':'Avatar')+'</p><div class="avgrid" role="group" aria-label="Avatar">'+Object.entries(AV).map(([id,a])=>'<button type="button" data-av="'+id+'" aria-pressed="'+(!e.photo&&e.avatar===id)+'" aria-label="'+esc(a.name)+'" title="'+esc(a.name)+'">'+avatarHTML({avatar:id,fond:e.fond||a.color})+'</button>').join('')+'</div>'
   +'<p class="flabel">Couleur du fond</p><div class="swatches" role="group" aria-label="Couleur du fond">'+Object.entries(AVS.colors).map(([k,c])=>'<button type="button" data-fond="'+k+'" aria-pressed="'+(!e.photo&&fond===k)+'" aria-label="'+esc(c.name)+'" title="'+esc(c.name)+'" style="background:radial-gradient(circle at 50% 38%,'+c.c1+','+c.c2+')"></button>').join('')+'</div>'
   +'<p class="msg" id="p-msg" role="status">'+esc(msg)+'</p>'
   +'<div class="ffoot"><button class="btn" type="button" data-close>'+(e.first?'Plus tard':'Annuler')+'</button><button class="btn main" type="button" data-psave>Enregistrer</button></div>');
  box.scrollTop=top;
  if(e.crop){const im=$('#p-cimg');im.src=e.crop.url;requestAnimationFrame(()=>placeCrop(true))}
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
  $('#p-msg').textContent=ok?'Photo prête : touchez « Enregistrer ».':'';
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
  $('#p-msg').textContent='Ouverture de la photo…';
  img.onload=()=>{if(!img.naturalWidth){img.onerror();return}$('#p-msg').textContent='';profEdit.crop={img,url,z:1,ox:null,oy:null};renderProfile()};
  img.onerror=()=>{URL.revokeObjectURL(url);$('#p-msg').textContent='Cette image ne peut pas être ouverte. Essayez une photo JPEG ou PNG.'};
  img.src=url;
});
async function checkPseudo(){
  const v=$('#p-pseudo').value.trim(),out=$('#p-check');if(!out)return false;
  if(!PSEUDO_RE.test(v)){out.textContent='3 à 20 caractères : lettres sans accent, chiffres, point, tiret ou tiret bas.';out.className='hint';return false}
  if(profile&&profile.cle===v.toLowerCase()){out.textContent='C\'est votre pseudo actuel.';out.className='hint ok';return true}
  try{const s=await fb.getDoc(fb.doc(fb.db,'pseudos',v.toLowerCase()));if($('#p-pseudo').value.trim()!==v)return false;
    const free=!s.exists()||s.data().uid===fbUser.uid;out.textContent=free?'✓ Disponible':'✗ Déjà pris, essayez une variante.';out.className='hint '+(free?'ok':'bad');return free}
  catch(e){out.textContent='';return true}
}
async function saveProfile(){
  const pseudo=$('#p-pseudo').value.trim(),{avatar,fond,photo}=profEdit,msg=$('#p-msg');
  if(!PSEUDO_RE.test(pseudo)){msg.textContent='Pseudo : 3 à 20 caractères, lettres sans accent, chiffres, point, tiret ou tiret bas.';$('#p-pseudo').focus();return}
  if(!avatar&&!photo){msg.textContent='Choisissez un avatar ou importez une photo.';return}
  const cle=pseudo.toLowerCase(),uid=fbUser.uid,b=fb.writeBatch(fb.db);
  const data={pseudo,cle,avatar:avatar||'',fond:fond||'',updated:fb.serverTimestamp()};if(photo)data.photo=photo;
  b.set(fb.doc(fb.db,'profils',uid),data);
  if(!profile||profile.cle!==cle){b.set(fb.doc(fb.db,'pseudos',cle),{uid});if(profile&&profile.cle)b.delete(fb.doc(fb.db,'pseudos',profile.cle))}
  msg.textContent='Enregistrement…';
  try{await withTimeout(b.commit(),20000)}
  catch(e){msg.textContent=e&&e.code==='permission-denied'?'Ce pseudo est déjà pris : essayez une variante.':'Enregistrement impossible pour l\'instant'+errCode(e)+'.';return}
  profile={pseudo,cle,avatar:avatar||'',fond:fond||'',photo:photo||''};saveProfileCache();closeSheet();renderSocial();showSync('Profil enregistré : '+pseudo+'.');
}
$('#sheet').addEventListener('input',e=>{if(e.target.id==='p-pseudo'){clearTimeout(pseudoTimer);const c=$('#p-check');c.textContent='Vérification…';c.className='hint';pseudoTimer=setTimeout(checkPseudo,400)}else if(e.target.id==='fr-q')renderFriendSongs()});
$('#sheet').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!profEdit&&!friendView)return;
  const kind=$('#sheet-box').dataset.kind;
  if(kind==='profile'&&t.dataset.av){profEdit.avatar=t.dataset.av;profEdit.photo='';renderProfile()}
  else if(kind==='profile'&&t.dataset.fond){profEdit.fond=t.dataset.fond;profEdit.photo='';if(!profEdit.avatar)profEdit.avatar=Object.keys(AV)[0];renderProfile()}
  else if(kind==='profile'&&t.hasAttribute('data-pnophoto')){profEdit.photo='';renderProfile()}
  else if(kind==='profile'&&t.hasAttribute('data-pcrop-ok'))cropDone(true);
  else if(kind==='profile'&&t.hasAttribute('data-pcrop-no'))cropDone(false);
  else if(kind==='profile'&&t.hasAttribute('data-psave'))accRun(saveProfile);
  else if(kind==='friend'&&t.dataset.borrow!==undefined){const s=friendView.list[+t.dataset.borrow];if(!s||inCatalogue(s.title,s.artist))return;
    const nid=addSuggestion({title:s.title,artist:s.artist||'',year:s.year,style:s.style,lang:s.lang,mood:s.mood,art:safeImg(s.art)});
    if(/^https:\/\//.test(s.link||''))put(nid,{...songs[nid],link:s.link});
    catKeys=null;openEdit(nid,{note:'Ajoutée ! Année, style et pochette arrivent seules. Choisissez la difficulté et le favori.',friend:friendView.uid})}
  else if(kind==='friend'&&t.hasAttribute('data-unfriend'))unfriend(friendView.uid,t);
});
/* --- vue « Mes amis » --- */
function amRow(uid,acts){const p=people[uid]||{};return '<li>'+avatarHTML(p,'av-row')+'<div><div class="t">'+esc(p.pseudo||'Profil sans pseudo')+'</div></div><div class="acts">'+acts+'</div></li>'}
function renderAmis(){
  const box=$('#am-body');if(!fbUser){box.innerHTML='<p class="hint">Connectez-vous à votre compte (Réglages → Mon compte) pour ajouter des amis.</p>';return}
  let h='';
  if(!profile)h+='<div class="panel"><p>Pour que vos amis vous trouvent, choisissez d\'abord votre pseudo.</p><button class="btn main" type="button" data-amprof style="justify-self:start">Choisir mon pseudo</button></div>';
  if(reqIn.length)h+='<div class="panel"><h3>Demandes reçues</h3><ul class="results">'+reqIn.map(u=>amRow(u,'<button class="btn small main" type="button" data-amacc="'+esc(u)+'">Accepter</button><button class="btn small" type="button" data-amref="'+esc(u)+'">Refuser</button>')).join('')+'</ul></div>';
  h+='<div class="panel"><h3>Mes amis'+(friendIds.length?' ('+friendIds.length+')':'')+'</h3>'+(friendIds.length?'<ul class="results">'+[...friendIds].sort((a,b)=>(people[a]?.pseudo||'').localeCompare(people[b]?.pseudo||'','fr')).map(u=>'<li class="tap">'+avatarHTML(people[u],'av-row')+'<div><div class="t">'+esc(people[u]?.pseudo||'Profil sans pseudo')+'</div><div class="a">Voir son catalogue</div></div><div class="acts"><button class="btn small" type="button" data-amopen="'+esc(u)+'">Catalogue</button></div></li>').join('')+'</ul>':'<p class="hint">Pas encore d\'amis. Cherchez leur pseudo ci-dessus !</p>')+'</div>';
  if(reqOut.length)h+='<div class="panel"><h3>Demandes envoyées</h3><ul class="results">'+reqOut.map(u=>amRow(u,'<button class="btn small" type="button" data-amcancel="'+esc(u)+'">Annuler</button>')).join('')+'</ul></div>';
  box.innerHTML=h;renderAmSearch();
}
function amState(uid){return uid===fbUser.uid?'<span class="done">C\'est vous</span>':friendIds.includes(uid)?'<span class="done">✓ Ami</span>':reqOut.includes(uid)?'<span class="done">Demande envoyée</span>':reqIn.includes(uid)?'<button class="btn small main" type="button" data-amacc="'+esc(uid)+'">Accepter</button>':'<button class="btn small main" type="button" data-amadd="'+esc(uid)+'">Ajouter</button>'}
function renderAmSearch(){const ul=$('#am-res');ul.innerHTML=amSearch.map(u=>amRow(u,amState(u))).join('')}
let amTimer=null;
$('#am-q').addEventListener('input',()=>{clearTimeout(amTimer);amTimer=setTimeout(searchFriends,350)});
async function searchFriends(){
  const q=$('#am-q').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,''),msg=$('#am-msg');
  if(q.length<2){amSearch=[];renderAmSearch();msg.textContent=q?'Tapez au moins 2 caractères.':'';return}
  if(!fbUser){msg.textContent='Connectez-vous d\'abord.';return}
  try{
    const s=await withTimeout(fb.getDocs(fb.query(fb.collection(fb.db,'profils'),fb.where('cle','>=',q),fb.where('cle','<=',q+''),fb.orderBy('cle'),fb.limit(10))),20000);
    if($('#am-q').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,'')!==q)return;
    amSearch=s.docs.map(d=>{const p=cleanProfile(d.data());if(p)people[d.id]=p;return p?d.id:null}).filter(Boolean);
    msg.textContent=amSearch.length?'':'Personne avec ce pseudo.';renderAmSearch();
  }catch(e){msg.textContent='Recherche impossible pour l\'instant'+errCode(e)+'.'}
}
async function addFriend(uid){
  if(reqIn.includes(uid))return acceptFriend(uid);
  await withTimeout(fb.setDoc(fb.doc(fb.db,'demandes',fbUser.uid+'_'+uid),{de:fbUser.uid,pour:uid,le:fb.serverTimestamp()}),20000);
  if(!reqOut.includes(uid))reqOut=[...reqOut,uid];renderSocial();$('#am-msg').textContent='Demande envoyée à '+(people[uid]?.pseudo||'cette personne')+'.';
}
async function acceptFriend(uid){
  const me=fbUser.uid,b=fb.writeBatch(fb.db);
  b.set(fb.doc(fb.db,'profils',me,'amis',uid),{depuis:fb.serverTimestamp()});
  b.set(fb.doc(fb.db,'profils',uid,'amis',me),{depuis:fb.serverTimestamp()});
  b.delete(fb.doc(fb.db,'demandes',uid+'_'+me));
  if(reqOut.includes(uid))b.delete(fb.doc(fb.db,'demandes',me+'_'+uid));
  await withTimeout(b.commit(),20000);
  reqIn=reqIn.filter(x=>x!==uid);reqOut=reqOut.filter(x=>x!==uid);if(!friendIds.includes(uid))friendIds=[...friendIds,uid];
  renderSocial();$('#am-msg').textContent='Vous êtes maintenant amis avec '+(people[uid]?.pseudo||'cette personne')+' 🎉';
}
async function dropRequest(de,pour){
  await withTimeout(fb.deleteDoc(fb.doc(fb.db,'demandes',de+'_'+pour)),20000);
  reqIn=reqIn.filter(x=>x!==de);reqOut=reqOut.filter(x=>x!==pour);renderSocial();
}
async function unfriend(uid,btn){
  if(!unfriendArmed){unfriendArmed=true;btn.textContent='Confirmer : retirer des amis';return}
  unfriendArmed=false;const me=fbUser.uid,b=fb.writeBatch(fb.db);
  b.delete(fb.doc(fb.db,'profils',me,'amis',uid));b.delete(fb.doc(fb.db,'profils',uid,'amis',me));
  try{await withTimeout(b.commit(),20000)}catch(e){$('#fr-msg').textContent='Impossible pour l\'instant'+errCode(e)+'.';return}
  friendIds=friendIds.filter(x=>x!==uid);closeSheet();renderSocial();
}
$('#v-amis').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;const d=t.dataset,msg=$('#am-msg');
  const run=fn=>accRun(async()=>{try{await fn()}catch(err){msg.textContent='Impossible pour l\'instant'+errCode(err)+'.'}});
  if(d.amadd)run(()=>addFriend(d.amadd));
  else if(d.amacc)run(()=>acceptFriend(d.amacc));
  else if(d.amref)run(()=>dropRequest(d.amref,fbUser.uid));
  else if(d.amcancel)run(()=>dropRequest(fbUser.uid,d.amcancel));
  else if(d.amopen)openFriend(d.amopen);
  else if(t.hasAttribute('data-amprof'))openProfile(false);
});
/* --- catalogue d'un ami (lecture seule, on peut lui « emprunter » des chansons) --- */
async function openFriend(uid,keep,note){
  const p=people[uid]||{};unfriendArmed=false;
  const cached=keep&&friendView&&friendView.uid===uid&&friendView.list;
  if(!cached)friendView={uid,list:null};
  const box=$('#sheet-box');box.dataset.kind='friend';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><span class="fr-who">'+avatarHTML(p,'av-row')+'<h2 id="s-title">'+esc(p.pseudo||'Ami')+'</h2></span><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<label class="search"><span class="sr">Chercher dans son catalogue</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" id="fr-q" placeholder="Titre ou artiste" autocomplete="off"></label>'
   +'<p class="msg" id="fr-msg" role="status">Chargement de son catalogue…</p><ul class="results" id="fr-list"></ul>'
   +'<button class="btn" type="button" data-unfriend style="justify-self:start">Retirer des amis</button>';
  $('#sheet').hidden=false;
  if(cached){catKeys=null;$('#fr-msg').textContent=note||'';renderFriendSongs();return}
  try{
    const s=await withTimeout(fb.getDoc(fb.doc(fb.db,'catalogues',uid)),20000);
    if(!friendView||friendView.uid!==uid)return;
    friendView.list=Object.values(cleanServer(s.data()||{})).sort((a,b)=>a.title.localeCompare(b.title,'fr'));
    $('#fr-msg').textContent=friendView.list.length?plural(friendView.list.length)+'. Touchez + pour l\'ajouter à votre catalogue.':'Son catalogue est vide pour l\'instant.';
    renderFriendSongs();
  }catch(e){if($('#fr-msg'))$('#fr-msg').textContent='Catalogue inaccessible pour l\'instant'+errCode(e)+'.'}
}
function renderFriendSongs(){
  if(!friendView||!friendView.list||!$('#fr-list'))return;
  const q=norm($('#fr-q').value);
  $('#fr-list').innerHTML=friendView.list.map((s,i)=>[s,i]).filter(([s])=>!q||norm(s.title+' '+s.artist).includes(q)).slice(0,200).map(([s,i])=>
    '<li>'+pic({title:s.title,art:safeImg(s.art)})+'<div><div class="t">'+esc(s.title)+'</div><div class="a">'+esc(s.artist||'')+'</div></div><div class="acts">'
    +(inCatalogue(s.title,s.artist)?'<span class="done">✓ Déjà là</span>':'<button class="btn main icon" type="button" data-borrow="'+i+'" aria-label="Ajouter '+esc(s.title)+' à mon catalogue">'+IC.plus+'</button>')+'</div></li>').join('');
}
$('#acc-prof').addEventListener('click',()=>{if(fbUser)openProfile(false)});
$('#acc-friends').addEventListener('click',()=>setView('amis'));
$('#am-back').addEventListener('click',()=>setView('reglages'));

/* ===== Mode soirée (un seul téléphone, celui qui pilote YouTube sur la télé) =====
   Participants : moi (mon catalogue), mes amis (leur catalogue, lu dans Firebase), des invités (un prénom ;
   ils chantent dans l'ensemble des catalogues présents). « À qui le tour ? » choisit qui chante (chacun passe
   une fois par tour), puis une chanson de son catalogue, jamais une déjà chantée ce soir. Gardé dans karaoke-party. */
var party=null,partyCats={},partyBusy=false,partyEndArmed=false;
try{party=JSON.parse(localStorage.getItem('karaoke-party')||'null')}catch(e){}
if(!party||!Array.isArray(party.people))party=null;
function partySave(){try{if(party)localStorage.setItem('karaoke-party',JSON.stringify(party));else localStorage.removeItem('karaoke-party')}catch(e){}}
// remet le tirage et les personnes à zéro (invités retirés, tours, chansons déjà tirées)
function partyReset(){if(partyBusy)return;stopAudio();party=null;partySave();closePlayer();closeSheet();renderParty();showScreen()}
// petite fenêtre « Oui / Non » (à la place de l'ancien double appui « Confirmer »)
let askNo=null;
function askYesNo(text){return new Promise(res=>{
  const d=document.createElement('div');d.className='ask';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');
  d.innerHTML='<div class="ask-box"><p>'+esc(text)+'</p><div class="ask-row"><button class="btn" type="button" data-ask="0">Non</button><button class="btn main" type="button" data-ask="1">Oui</button></div></div>';
  const prev=document.activeElement;
  const end=v=>{d.remove();document.removeEventListener('keydown',key,true);askNo=null;try{prev&&prev.focus&&prev.focus()}catch(e){}res(v)};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false)}};
  askNo=()=>end(false);
  d.addEventListener('click',e=>{const b=e.target.closest('button');if(b)end(b.dataset.ask==='1')});
  document.addEventListener('keydown',key,true);
  document.body.appendChild(d);d.querySelector('[data-ask="0"]').focus();
})}
function partyEnsure(){
  if(!party)party={people:[],round:[],done:[],cur:null,started:new Date().toISOString()};
  if(/^dz:\d/.test(party.source||'')){party.pls=[party.source.slice(3)];party.source='pl'}
  if(!Array.isArray(party.pls))party.pls=[];
  const me=party.people.find(p=>p.kind==='me');
  const myName=profile?profile.pseudo:'Vous';
  if(!me)party.people.unshift({id:'me',kind:'me',name:myName});else me.name=myName;
  partySave();
}
const songKey=s=>norm(stripVersions(s.title))+'|'+norm(s.artist);
const partyMatch=s=>(!fT.style||s.style===fT.style)&&(!fT.diff||String(s.diff)===fT.diff)&&(!fT.era||era(s.year)===fT.era)&&(!fT.fav||s.fav)&&(!fT.mood||fT.mood==='roue'||(fT.mood==='none'?!s.mood:s.mood===fT.mood))&&(!fT.lang||(fT.lang==='none'?!s.lang:s.lang===fT.lang));
function personOf(p){
  if(p.kind==='me')return profile?{...profile,pseudo:p.name}:{pseudo:p.name};
  if(p.kind==='friend')return {...(people[p.uid]||{}),pseudo:p.name};
  return {avatar:p.avatar,fond:p.fond,pseudo:p.name};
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
  dzMetaBusy=true;
  try{for(const id of todo){try{const d=await deezer('playlist/'+id,{});dzMeta[id]={at:Date.now(),pic:safeImg(d.picture_medium),n:+d.nb_tracks||0};try{localStorage.setItem('karaoke-dzmeta',JSON.stringify(dzMeta))}catch(e){}
    if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='party-songs')renderPartySheet('songs')}catch(e){break}await pauseMs(250)}}
  finally{dzMetaBusy=false}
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
  try{const d=await deezer('search/playlist',{q,limit:50});
    const ed=p=>/deezer/i.test(p.user&&p.user.name||'')?1:0;
    dzFound=(Array.isArray(d.data)?d.data:[]).filter(p=>p&&p.id&&p.nb_tracks>=10).sort((a,b)=>ed(b)-ed(a)||b.nb_tracks-a.nb_tracks).slice(0,8)
      .map(p=>({id:String(p.id),name:String(p.title||'Playlist'),n:+p.nb_tracks||0,by:String(p.user&&p.user.name||''),pic:safeImg(p.picture_medium)}));
  }catch(e){dzFound=null;dzSearchErr=true}
  dzSearching=false;renderParty();const i=$('#dz-q');if(i)i.value=q;
}
/* Deezer ne donne ni l'ambiance ni la difficulté :
   - ambiance : analysée en arrière-plan (ReccoBeats + Wikipédia, comme pour vos chansons), voir partyMoodScan ;
   - difficulté : celle de mon catalogue ou du catalogue d'un ami présent, sinon celle notée après avoir chanté (karaoke-dzdiff). */
let dzDiff={},partyMoodBusy=false,partyMoodDone=0,partyMoodPause=0;
try{dzDiff=JSON.parse(localStorage.getItem('karaoke-dzdiff')||'{}')||{}}catch(e){dzDiff={}}
function diffMap(){const m={};for(const q of (party?party.people:[]))if(q.kind==='friend')for(const x of partyCats[q.uid]||[])if(DIFF[x.diff])m[songKey(x)]=x.diff;for(const x of all())if(DIFF[x.diff])m[songKey(x)]=x.diff;return m}
function plSongs(key){
  if(!/^dz:/.test(key))return [];const dm=diffMap(),seen=new Set(),out=[];
  for(const id of key.slice(3).split(',')){const c=dzCache[id];if(!c)continue;
    for(const x of c.items){const k=songKey(x);if(seen.has(k))continue;seen.add(k);out.push({...x,dz:true,plId:id,lang:guessTitleLang(x.title)||'',mood:knownMood(x),diff:dm[k]||dzDiff[k]||0})}}
  return out;
}
const plMatch=s=>(!fT.style||s.dz||s.style===fT.style)&&(!fT.era||s.dz||era(s.year)===fT.era)&&(!fT.mood||fT.mood==='roue'||(fT.mood==='none'?!s.mood:s.mood===fT.mood))&&(!fT.lang||(fT.lang==='none'?!s.lang:s.lang===fT.lang));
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
  if(pl)return plSongs(pl).filter(s=>plMatch(s)&&!done.has(songKey(s)));
  return catalogueOf(p).filter(s=>partyMatch(s)&&!done.has(songKey(s)));
}
async function partyFetch(){
  if(!party)return;const fr=party.people.filter(p=>p.kind==='friend'&&!partyCats[p.uid]);
  if(!fr.length||!fbUser||!fb)return;
  await Promise.all(fr.map(async p=>{try{const s=await withTimeout(fb.getDoc(fb.doc(fb.db,'catalogues',p.uid)),20000);partyCats[p.uid]=Object.entries(cleanServer(s.data()||{})).map(([id,x])=>({...x,id:'f'+id}))}catch(e){}}));
  renderParty();
}
function nextSinger(){
  let cand=party.people.filter(p=>!party.round.includes(p.id));
  if(!cand.length){party.round=[];cand=party.people.slice()}
  const lastP=party.done.length?party.done[party.done.length-1].p:null;
  if(cand.length>1)cand=cand.filter(p=>p.id!==lastP);
  return cand[Math.floor(Math.random()*cand.length)];
}
// « 🎤 Test1, c'est à vous ! » / « 🎤 Au tour de Léa »
function singerLine(p){return p.kind==='me'?(p.name&&p.name!=='Vous'?'🎤 <b>'+esc(p.name)+'</b>, c\'est à vous&#8239;!':'🎤 C\'est à <b>vous</b>&#8239;!'):'🎤 Au tour de <b>'+esc(p.name)+'</b>'}
let autoPv=false;
async function partyDraw(pid,sameSinger){
  if(partyBusy)return;partyEnsure();stopAudio();
  const sc=$('#screen'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,many=party.people.length>1;
  const p=pid?party.people.find(x=>x.id===pid):sameSinger&&party.cur?party.people.find(x=>x.id===party.cur.p):many?nextSinger():party.people[0];if(!p)return;
  partyBusy=true;sc.setAttribute('aria-busy','true');
  try{
    // 1. la roue choisit qui chante (à plusieurs)
    if(many&&!pid&&!sameSinger&&!reduce)await spinOn(sc,wheelPeople(party.people),party.people.indexOf(p),'Qui va chanter&#8239;?');
    let pool=poolFor(p),wheelMood='';
    // 2. « 🎡 Au hasard » : la roue choisit l'ambiance parmi celles présentes
    if(fT.mood==='roue'){
      // la roue ne propose que les ambiances qui ont encore des chansons pas encore tirées (sinon, nouveau tour)
      const seen0=new Set(party.seen||[]);let base=pool.filter(s=>!seen0.has(songKey(s)));if(!base.length){const ks=new Set(pool.map(songKey));party.seen=(party.seen||[]).filter(k=>!ks.has(k));base=pool}
      const have=['festif','energie','doux'].filter(m=>base.some(s=>s.mood===m));if(base.some(s=>!MOODL[s.mood]))have.push('none');
      if(sameSinger&&party.cur&&(MOODL[party.cur.wheel]||party.cur.wheel==='none'))wheelMood=party.cur.wheel;
      else if(have.length){wheelMood=have[Math.floor(Math.random()*have.length)];if(!reduce){const sec=[];while(sec.length<6||sec.length%have.length)sec.push(...have);const idx=sec.map((m,i)=>m===wheelMood?i:-1).filter(i=>i>=0);await spinOn(sc,wheelMoods(sec),idx[Math.floor(Math.random()*idx.length)],'La roue choisit l\'ambiance')}}
      if(wheelMood)pool=pool.filter(s=>wheelMood==='none'?!MOODL[s.mood]:s.mood===wheelMood);
    }
    if(sameSinger&&party.cur&&pool.length>1)pool=pool.filter(s=>songKey(s)!==party.cur.key);
    if(!party.round.includes(p.id))party.round.push(p.id);
    if(!pool.length){party.cur={p:p.id,none:true};partySave();return}
    // sans répétition : chaque chanson sort une fois avant de pouvoir revenir (party.seen)
    const seen=new Set(party.seen||[]);let fresh=pool.filter(s=>!seen.has(songKey(s)));
    if(!fresh.length){const ks=new Set(pool.map(songKey));party.seen=(party.seen||[]).filter(k=>!ks.has(k));fresh=pool}
    const s=fresh[Math.floor(Math.random()*fresh.length)];
    const mine=all().find(x=>songKey(x)===songKey(s)),pl=plSource();
    const pick={p:p.id,key:songKey(s),id:p.kind==='me'&&mine?mine.id:null,pl:pl?'Deezer · '+dzName(s.plId):'',wheel:wheelMood,title:s.title,artist:s.artist||'',year:s.year||null,style:s.style||'',mood:s.mood||'',diff:s.diff,lang:s.lang||'',art:safeImg(s.art),link:/^https:\/\//.test(s.link||'')?s.link:'',from:p.kind==='guest'?'':p.name};
    party.seen=[...(party.seen||[]),pick.key].slice(-3000);
    if(pl&&!pick.mood&&pick.artist&&ambAvailable()&&!(mkey(pick) in moodCache)&&!(mkey(pick) in DZ_MOODS))askMoods([pick]).then(()=>{const m=knownMood(pick);if(m&&party&&party.cur&&party.cur.key===pick.key){party.cur.mood=m;partySave();showScreen()}});
    // 3. les titres défilent, ralentissent, puis « Et ce sera… » (comme avant dans « Je choisis »)
    try{navigator.vibrate&&navigator.vibrate(15)}catch(e){}
    if(!reduce&&fresh.length>=3){
      const who=many?'<div class="singer">'+avatarHTML(personOf(p),'av-row')+'<p>'+singerLine(p)+'</p></div>':'';
      sc.className='screen shuffle';
      await new Promise(res=>{const STEPS=22;let step=0,prev=null;
        const frame=()=>{const last=step===STEPS;let r=s;
          if(!last){do{r=fresh[Math.floor(Math.random()*fresh.length)]}while(fresh.length>2&&(r===prev||r===s))}
          prev=r;
          sc.innerHTML='<div class="drum'+(last?' winner':'')+'">'+who+'<p class="lab">'+(last?'Et ce sera…':step>STEPS-6?'Ça ralentit…':'Tirage…')+'</p><h2>'+esc(r.title)+'</h2><p class="art">'+esc(r.artist||'')+'</p></div>';
          if(last){sc.className='screen shuffle win';try{navigator.vibrate&&navigator.vibrate([30,60,30])}catch(e){}setTimeout(res,1300);return}
          const t=step/STEPS;step++;setTimeout(frame,45+Math.round(Math.pow(t,2.4)*380))};
        frame()});
    }
    party.cur=pick;partySave();justDrawn=!reduce;autoPv=true;
  }finally{
    partyBusy=false;sc.removeAttribute('aria-busy');showScreen();renderParty();
    if(autoPv){autoPv=false;const b=sc.querySelector('[data-xprev]');if(b)playExtract(b)}
    const r=sc.getBoundingClientRect(),navh=innerWidth<761?76:0;if(r.top<70||r.bottom>innerHeight-navh)sc.scrollIntoView({block:'start',behavior:reduce?'auto':'smooth'});
  }
}
function partyScreen(sc){
  partyEnsure();
  const c=party.cur,p=c&&party.people.find(x=>x.id===c.p),many=party.people.length>1,pl=plSource();
  if(!c||!p){
    const n=poolFor(many?party.people[1]:party.people[0]).length;
    sc.className='screen idle';
    if(party.source==='pl'&&!plIds().length){sc.innerHTML='<p class="lab">Playlist</p><h2>Choisissez vos playlists</h2><p class="empty">Une ou plusieurs playlists Deezer : leurs chansons sont mises en commun.</p><div class="actions" style="justify-content:center"><button class="btn main" type="button" data-psheet="songs">Choisir des playlists</button></div>';return}
    if(!many&&!pl&&!all().length){sc.innerHTML='<p class="lab">Prochaine chanson</p><h2>Rien à chanter… pour l\'instant</h2><p class="empty">Ajoutez quelques titres, importez votre sauvegarde, ou tirez dans une playlist Deezer.</p><div class="actions" style="justify-content:center"><button class="btn" type="button" data-go="ajouter">Ajouter des chansons</button><button class="btn" type="button" data-pplay>Une playlist Deezer</button></div>';return}
    sc.innerHTML='<p class="slogan">'+(many?'🎉 Soirée karaoké':'Le karaoké au hasard&#8239;!')+'</p><button class="spot" id="spot" type="button" data-pnext'+(n||many?'':' disabled')+'><span>'+(many?'À qui le tour&#8239;?':'Tirer au sort')+'</span><small>'+(many?party.people.length+' participants':n?plural(n):'aucune chanson')+'</small></button><p class="empty">'+(many?'Chacun chante une fois avant que le tour recommence.'+(party.done.length?' '+party.done.length+' chanson'+(party.done.length>1?'s':'')+' ce soir.':''):n?(fT.mood==='roue'?'La roue choisira l\'ambiance.':'Chaque chanson sort une fois avant de revenir.'):'Aucune chanson ne correspond : élargissez les filtres.')+'</p>';
    return;
  }
  if(c.none){sc.className='screen idle';sc.innerHTML=(many?'<div class="res">'+avatarHTML(personOf(p),'av-party')+'<div><p class="lab">Au tour de</p><h2>'+esc(p.name)+'</h2></div></div>':'<h2>Plus rien à tirer</h2>')+'<p class="empty">'+(partyMoodBusy&&fT.mood?'Analyse des ambiances de la playlist en cours : réessayez dans un instant, ou choisissez « Toutes ».':'Plus aucune chanson'+(many?' pour '+esc(p.name):'')+' avec ces filtres : élargissez l\'ambiance ou la difficulté'+(many?', ou passez son tour.':'.'))+'</p><div class="row3"><button class="btn" type="button" data-pskip>'+(many?'Passer son tour':'Retour')+'</button>'+(many?'<button class="btn" type="button" data-pnext>Quelqu\'un d\'autre</button>':'')+'</div>';return}
  sc.className='screen'+(justDrawn?' lights':'');
  const where=c.wheel==='none'?'La roue a choisi 🎲 Surprise':c.wheel&&MOODL[c.wheel]?'La roue a choisi '+MOODE[c.wheel]+' '+MOODL[c.wheel]:c.pl?'Playlist '+esc(c.pl):!many?'Prochaine chanson':p.kind==='guest'?'Dans les catalogues de la soirée':p.kind==='me'?'Dans votre catalogue':'Dans son catalogue';
  sc.innerHTML='<div class="'+(justDrawn?'reveal':'')+'" style="display:grid;gap:14px">'+(many?'<div class="singer">'+avatarHTML(personOf(p),'av-row')+'<p>'+singerLine(p)+'</p></div>':'')
   +'<div class="res">'+coverHTML(c)+'<div><p class="lab">'+where+'</p><h2>'+esc(c.title)+'</h2><p class="art">'+esc(c.artist||'Artiste inconnu')+'</p></div></div>'
   +'<div class="tags">'+tags(c)+'</div>'+(kKeys.has(songKey(c))?'<button class="btn kara big" type="button" data-kdraw>🎤 Karaoké maison</button>':'')+'<button class="btn yt big" type="button" data-ytdraw>'+IC.yt+'Lancer la vidéo karaoké</button>'
   +'<button class="btn next" type="button" data-pdone>'+IC.check+(many?'Chanté ! Au suivant':'J\'ai chanté')+'</button>'
   +'<div class="row2"><button class="btn ghost" type="button" data-pagain>'+IC.again+(many?'Autre chanson pour '+esc(p.kind==='me'?'moi':p.name):'Une autre chanson')+'</button>'
   +(many?'<button class="btn ghost" type="button" data-pskip>⏭ Passer son tour</button>':'')+'</div>'
   +((c.id&&songs[c.id])||(catKeys=null,inCatalogue(c.title,c.artist))?'':'<button class="btn addcat" type="button" data-padd>'+IC.plus+'Ajouter à mon catalogue</button>')+'</div>';
  justDrawn=false;
}
/* panneau de la soirée : trois lignes compactes ; chacune ouvre une fenêtre (comme « Plus de filtres ») */
function renderParty(){
  const box=$('#party-tools');if(!box)return;box.hidden=false;
  partyEnsure();
  const pl=plSource(),ids=plIds(),busy=ids.some(id=>dzBusy[id]);
  if(ids.some(id=>!dzBusy[id]&&!dzErr[id]&&!(dzCache[id]&&Date.now()-dzCache[id].at<7*864e5)))setTimeout(loadDzAll,0);
  else if(pl&&!busy&&!partyMoodBusy)setTimeout(partyMoodScan,0);
  const many=party.people.length>1,n=poolFor(many?party.people[1]:party.people[0]).length,tot=pl?plSongs(pl).length:0,isPl=party.source==='pl';
  // étape 1 : qui chante (grands avatars + bouton « + »)
  let h='<h3 class="step"><span class="num">1</span>Qui chante&#8239;?</h3><button class="stepcard people" type="button" data-psheet="people"><span class="faces">'
    +party.people.slice(0,5).map(p=>'<span class="face">'+avatarHTML(personOf(p),'av-row')+'<small>'+esc(p.kind==='me'&&!profile?'Vous':p.name)+'</small></span>').join('')
    +(party.people.length>5?'<span class="face more">+'+(party.people.length-5)+'</span>':'')
    +'<span class="face add"><span class="plus" aria-hidden="true">+</span><small>'+(many?'Gérer':'Ajouter')+'</small></span></span></button>';
  // étape 2 : deux boutons ; « Playlist » montre en dessous les playlists choisies
  h+='<h3 class="step"><span class="num">2</span>Les chansons</h3><div class="srcbtns" role="group" aria-label="Les chansons"><button class="srcbtn" type="button" data-pcat aria-pressed="'+!isPl+'"><span class="em" aria-hidden="true">📚</span>Catalogue</button><button class="srcbtn" type="button" data-pplay aria-pressed="'+isPl+'"><span class="em" aria-hidden="true">🎵</span>Playlist</button></div>';
  if(isPl){const m=ids.length?(dzMeta[ids[0]]||{}):{},name=!ids.length?'Choisir des playlists':ids.length===1?dzName(ids[0]):ids.length+' playlists';
    h+='<button class="stepcard src" type="button" data-psheet="songs">'+(ids.length?pic({title:name.replace(/^\S+\s/,''),art:m.pic}):'<span class="srcic" aria-hidden="true">🎵</span>')
      +'<span class="srct"><b>'+esc(name)+'</b><small>'+(!ids.length?'Touchez pour choisir':(busy?'chargement…':plural(n))+(partyMoodBusy&&tot?' · ambiances '+partyMoodDone+'/'+tot:''))+'</small></span><span class="chev" aria-hidden="true">›</span></button>'}
  box.innerHTML=h;
  $('#diff-step').hidden=isPl;
  const kind=$('#sheet-box').dataset.kind;if(!$('#sheet').hidden&&/^party-/.test(kind||''))renderPartySheet(kind.slice(6));
}
function renderPartySheet(which){
  const box=$('#sheet-box'),same=box.dataset.kind==='party-'+which,keep={};
  if(same)for(const id of ['p-guest','dz-q']){const i=$('#'+id);if(i)keep[id]={v:i.value,f:document.activeElement===i}}
  const top=same?box.scrollTop:0;box.dataset.kind='party-'+which;
  const pl=plSource(),n=poolFor(party.people[0]).length;
  const title={songs:'Playlists',people:'Qui chante ?',hist:'Ce soir'}[which];
  let h='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">'+title+'</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>';
  if(which==='songs'){
    const ids=plIds();loadDzMeta();
    const rows=ids.filter(id=>!DZ_PLAYLISTS.some(p=>p[0]===id)).map(id=>[id,dzName(id)]).concat(DZ_PLAYLISTS);
    h+='<p class="hint">Touchez une ou plusieurs playlists : leurs chansons sont mises en commun.</p><div class="dzlist">'+rows.map(([id,name])=>{const m=dzMeta[id]||{},on=ids.includes(id),k=dzCache[id]?dzCache[id].items.length:m.n;const nm=name.replace(/^\S+\s/,'');
      return '<button class="dzrow" type="button" data-pdz="'+esc(id)+'" aria-pressed="'+on+'">'+pic({title:nm,art:m.pic})+'<span><span class="t">'+esc(name)+'</span><span class="a">'+(dzBusy[id]?'chargement…':k?k+' titres':'Playlist Deezer')+'</span></span><span class="ok" aria-hidden="true">'+(on?IC.check:'')+'</span></button>'}).join('')+'</div>'
      +'<div class="ctrow"><label class="search" style="flex:1"><span class="sr">Chercher une playlist Deezer</span>'+SEARCH_IC+'<input type="search" id="dz-q" placeholder="Autre thème (rock, Noël…)" autocomplete="off" enterkeyhint="search"></label><button class="btn" type="button" data-pdzq>Chercher</button></div>'
      +(dzSearching?'<p class="hint">Recherche sur Deezer…</p>':dzSearchErr?'<p class="hint">Deezer ne répond pas pour l\'instant (connexion ?). Réessayez dans un moment.</p>':dzFound?(dzFound.length?'<ul class="results">'+dzFound.map((x,i)=>'<li>'+pic({title:x.name,art:x.pic})+'<div><div class="t">'+esc(x.name)+'</div><div class="a">'+x.n+' titres · '+esc(x.by)+'</div></div><div class="acts"><button class="btn small main" type="button" data-pdzf="'+i+'">'+(ids.includes(x.id)?'✓ Choisie':'Ajouter')+'</button></div></li>').join('')+'</ul>':'<p class="hint">Aucune playlist trouvée.</p>'):'')
      +'<p class="hint">Les ambiances des chansons sont connues ou estimées par l\'appli ; la difficulté vient de vos catalogues. Playlists et pochettes fournies par <a href="https://www.deezer.com/" target="_blank" rel="noopener">Deezer</a>.</p>';
    const busy=ids.some(id=>dzBusy[id]);
    h+='<div class="ffoot"><button class="btn main" type="button" data-close>'+(!ids.length?'Choisissez au moins une playlist':busy?'Chargement des playlists…':n?'Voir '+plural(n)+' à chanter':'Aucune chanson avec ces filtres')+'</button></div>';
  }else if(which==='people'){
    const inRound=new Set(party.round),many0=party.people.length>1;
    h+='<ul class="results">'+party.people.map(p=>'<li>'+avatarHTML(personOf(p),'av-row')+'<div><div class="t">'+esc(p.name)+(inRound.has(p.id)?' <span class="done">✓ a chanté ce tour</span>':'')+'</div><div class="a">'+(pl?(p.kind==='me'?'Vous':p.kind==='friend'?(partyCats[p.uid]?'Ami':'Ami · catalogue en chargement…'):'Invité'):(p.kind==='me'?'Votre catalogue':p.kind==='friend'?(partyCats[p.uid]?'Son catalogue':'Catalogue en chargement…'):'Invité')+' · '+plural(poolFor(p).length))+'</div></div><div class="acts">'+(p.kind==='me'?'':'<button class="btn icon" type="button" data-prm="'+esc(p.id)+'" aria-label="Retirer '+esc(p.name)+'">'+IC.x+'</button>')+'</div></li>').join('')+'</ul>';
    h+='<div class="ctrow"><label style="flex:1"><span class="sr">Prénom de l\'invité</span><input type="text" id="p-guest" maxlength="20" placeholder="Prénom d\'un invité" autocomplete="off" enterkeyhint="done"></label><button class="btn main" type="button" data-pguest>Ajouter</button></div>';
    const fr=fbUser?friendIds.filter(u=>!party.people.some(p=>p.uid===u)):[];
    if(fr.length)h+='<p class="flabel">Vos amis</p><div class="chips">'+fr.map(u=>'<button class="chip" type="button" data-pfriend="'+esc(u)+'">+ '+esc(people[u]?.pseudo||'Ami')+'</button>').join('')+'</div><p class="hint">Vos amis ajoutés chantent dans leur propre catalogue.</p>';
    if(party.done.length||many0)h+='<div class="actions"><button class="btn" type="button" data-pend>'+'Terminer la soirée'+'</button></div><p class="hint">Terminer la soirée retire les invités et remet les tours à zéro.</p>';
    h+='<div class="ffoot"><button class="btn main" type="button" data-close>OK</button></div>';
  }else{
    if(party.done.length)h+='<ol class="pdone">'+party.done.slice().reverse().map(d=>'<li><b>'+esc(d.name)+'</b> · '+esc(d.t)+(d.a?' <span>— '+esc(d.a)+'</span>':'')+'</li>').join('')+'</ol>'
      +'<div class="actions"><button class="btn" type="button" data-pend>'+'Terminer la soirée'+'</button></div>';
  }
  box.innerHTML=h;box.scrollTop=top;$('#sheet').hidden=false;
  for(const [id,k] of Object.entries(keep)){const i=$('#'+id);if(i){i.value=k.v;if(k.f)i.focus()}}
}
function addGuest(){
  const inp=$('#p-guest'),name=(inp.value||'').trim().replace(/\s+/g,' ').slice(0,20);if(!name){inp.focus();return}
  partyEnsure();const ids=Object.keys(AV),cols=Object.keys(AVS.colors);
  party.people.push({id:'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),kind:'guest',name,avatar:ids[Math.floor(Math.random()*ids.length)],fond:cols[Math.floor(Math.random()*cols.length)]});
  inp.value='';partySave();renderParty();showScreen();const n=$('#p-guest');if(n)n.focus();
}
function partyClick(t){
  const d=t.dataset;
  if(d.psheet){partyEnsure();renderPartySheet(d.psheet)}
  else if(d.pfor){party.cur=null;closeSheet();partyDraw(d.pfor)}
  else if(d.prm){if(party.cur&&party.cur.p===d.prm)stopAudio();party.people=party.people.filter(p=>p.id!==d.prm);party.round=party.round.filter(x=>x!==d.prm);if(party.cur&&party.cur.p===d.prm)party.cur=null;partySave();renderParty();showScreen()}
  else if(t.hasAttribute('data-pguest'))addGuest();
  else if(t.hasAttribute('data-pcat')){partyEnsure();party.source='cats';partySave();renderParty();showScreen()}
  else if(t.hasAttribute('data-pplay')){partyEnsure();party.source='pl';partySave();renderParty();showScreen();renderPartySheet('songs')}
  else if(d.pdz){partyEnsure();const id=d.pdz;party.source='pl';party.pls=party.pls.includes(id)?party.pls.filter(x=>x!==id):[...party.pls,id];partySave();renderParty();showScreen()}
  else if(t.hasAttribute('data-pdzq'))searchDz();
  else if(d.pdzf!==undefined){const x=dzFound&&dzFound[+d.pdzf];if(!x)return;partyEnsure();dzErr[x.id]=false;if(!dzCache[x.id])loadDz(x.id,x.name);party.source='pl';if(!party.pls.includes(x.id))party.pls=[...party.pls,x.id];partySave();renderParty();showScreen()}
  else if(d.pfriend){partyEnsure();const u=d.pfriend;party.people.push({id:'f:'+u,kind:'friend',uid:u,name:people[u]?.pseudo||'Ami'});partySave();renderParty();partyFetch()}
  else if(t.hasAttribute('data-pend')){
    askYesNo(party&&party.people.length>1?'Terminer la soirée ? Les invités sont retirés et les tours remis à zéro.':'Tout remettre à zéro ?').then(ok=>{if(ok)partyReset()});
  }
}
$('#party-tools').addEventListener('click',e=>{const t=e.target.closest('button');if(t)partyClick(t)});
$('#sheet').addEventListener('click',e=>{const t=e.target.closest('button');if(t&&/^party-/.test($('#sheet-box').dataset.kind||'')&&!t.hasAttribute('data-close'))partyClick(t)});
$('#sheet').addEventListener('keydown',e=>{if(!/^party-/.test($('#sheet-box').dataset.kind||''))return;if(e.target.id==='p-guest'&&e.key==='Enter'){e.preventDefault();addGuest()}else if(e.target.id==='dz-q'&&e.key==='Enter'){e.preventDefault();searchDz()}});
$('#screen').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.psheet||t.hasAttribute("data-pplay")){partyClick(t);return}
  if(t.hasAttribute('data-ytdraw')){if(party.cur&&!party.cur.none)openPlayer(party.cur,true);return}
  if(t.hasAttribute('data-kdraw')){const c=party.cur;if(c&&!c.none){const mid=c.id&&songs[c.id]?c.id:ytMine(c);openKara(mid&&songs[mid]&&songKey(songs[mid])===songKey(c)?mid:null,{song:c,fromDraw:true})}return}
  if(t.hasAttribute('data-pnext')){party.cur=null;partyDraw()}
  else if(t.hasAttribute('data-pagain')&&party.cur)partyDraw(party.cur.p,true);
  else if(t.hasAttribute('data-pskip')){stopAudio();party.cur=null;partySave();showScreen();renderParty()}
  else if(t.hasAttribute('data-padd')&&party.cur){const c=party.cur;const nid=addSuggestion({title:c.title,artist:c.artist,year:c.year,style:c.style,lang:c.lang,mood:c.mood,art:c.art});if(DIFF[c.diff]&&songs[nid])put(nid,{...songs[nid],diff:c.diff});catKeys=null;showScreen();renderParty();openEdit(nid,{note:'Ajoutée à votre catalogue ! Choisissez la difficulté, puis « Enregistrer ».'})}
  else if(t.dataset.prate&&party.cur){const d=+t.dataset.prate;party.cur.diff=d;dzDiff[party.cur.key]=d;try{localStorage.setItem('karaoke-dzdiff',JSON.stringify(dzDiff))}catch(e){}partySave();showScreen();renderParty()}
  else if(t.hasAttribute('data-pdone')&&party.cur&&!party.cur.none){
    stopAudio();
    const c=party.cur,p=party.people.find(x=>x.id===c.p);
    party.done.push({p:c.p,name:p?p.name:'',t:c.title,a:c.artist,key:c.key,at:new Date().toISOString()});
    if(c.id&&songs[c.id])sung(c.id);
    party.cur=null;partySave();showScreen();renderParty();
    if(document.documentElement.classList.contains('tv'))setTimeout(()=>{if(!partyBusy&&party&&!party.cur&&$('#player').hidden&&$('#kara').hidden)partyDraw()},400);   // télé : la roue repart pour la chanson suivante
  }
});

/* ===== Vidéos karaoké YouTube, lues dans l'appli =====
   Lecteur intégré (youtube-nocookie, sans clé). La vidéo d'une chanson : le lien retenu (song.link),
   sinon celle trouvée par la recherche YouTube (seulement si YOUTUBE_KEY est remplie : clé gratuite,
   environ 100 recherches par jour), mémorisée sur cet appareil dans karaoke-yt pour ne pas rechercher deux fois.
   Sans clé : bouton « Chercher sur YouTube » + coller le lien. Choisir une vidéo la retient pour la chanson du catalogue. */
const YOUTUBE_KEY='AIzaSyD4guLFgb45GiQD7PrR4m2QFlfSFu7Tygs'; // clé « YouTube Data API v3 » (publique, limitée au site dans la console Google) ; vide = pas de recherche automatique
const ytKey=()=>TEST&&typeof TEST.ytKey==='string'?TEST.ytKey:YOUTUBE_KEY;
const YT_ID=/^[A-Za-z0-9_-]{11}$/;
function ytId(u){if(typeof u!=='string')return'';const m=u.trim().match(/^(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i);return m?m[1]:''}
const ytWatch=id=>'https://www.youtube.com/watch?v='+id;
const ytThumb=id=>'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';
const ytDec=s=>String(s||'').replace(/&(amp|quot|#39|lt|gt);/g,(m,k)=>({amp:'&',quot:'"','#39':"'",lt:'<',gt:'>'}[k]));
let ytCache={};try{const o=JSON.parse(localStorage.getItem('karaoke-yt')||'{}');if(o&&typeof o==='object'&&!Array.isArray(o))ytCache=o}catch(e){}
function ytSave(){try{const ks=Object.keys(ytCache);if(ks.length>400)ks.sort((a,b)=>(ytCache[a].at||0)-(ytCache[b].at||0)).slice(0,ks.length-400).forEach(k=>delete ytCache[k]);localStorage.setItem('karaoke-yt',JSON.stringify(ytCache))}catch(e){}}
// chaînes karaoké connues : leurs vidéos passent devant
const YT_GOOD=/sing king|karafun|karaoké playback|karaoke playback|univers karaok|zoom karaoke|party tyme|karaoke version|stingray|lugn|sing2piano|karaoké studio|ameritz/i;
async function ytSearch(s){
  const key=ytKey();if(!key)return null;
  const u='https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&regionCode=FR&q='+encodeURIComponent(s.title+' '+(s.artist||'')+' karaoke')+'&key='+encodeURIComponent(key);
  let r;try{r=await fetch(u)}catch(e){throw new Error('net')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){const why=(((d||{}).error||{}).errors||[{}])[0].reason||'';throw new Error(/quota|limit/i.test(why)?'quota':'err')}
  const list=(Array.isArray(d.items)?d.items:[]).map(it=>({id:String(((it||{}).id||{}).videoId||''),t:ytDec(((it||{}).snippet||{}).title).slice(0,160),c:ytDec(((it||{}).snippet||{}).channelTitle).slice(0,80)})).filter(v=>YT_ID.test(v.id));
  const rank=v=>(/karaok/i.test(v.t)?0:2)+(YT_GOOD.test(v.c)?0:1)+(/\blive\b|reaction|cover|tuto/i.test(v.t)?3:0);
  return list.map((v,i)=>[v,i]).sort((a,b)=>rank(a[0])-rank(b[0])||a[1]-b[1]).map(x=>x[0]);
}
let yt=null,ytShown=null;
function ytMine(s){if(s.id&&songs[s.id])return s.id;const k=songKey(s),m=all().find(x=>songKey(x)===k);return m?m.id:''}
// l'écran (la télé) ne se met pas en veille pendant une chanson
let wakeLock=null;
async function keepAwake(on){try{if(on){if(!wakeLock&&navigator.wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}}else if(wakeLock){const w=wakeLock;wakeLock=null;await w.release()}}catch(e){wakeLock=null}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!$('#player').hidden)keepAwake(true)});
function openPlayer(s,fromDraw){
  if(!s||!s.title)return;stopAudio();
  const key=songKey(s),mid=ytMine(s),own=ytId(mid?songs[mid].link:s.link)||ytId(s.link),c=ytCache[key]||{};
  yt={s:{title:s.title,artist:s.artist||'',art:s.art||''},key,mid,vid:own||(YT_ID.test(c.pick||'')?c.pick:''),list:Array.isArray(c.list)&&Date.now()-(c.at||0)<30*864e5?c.list:null,own:!!own,fromDraw:!!fromDraw,busy:false,msg:'',more:false};
  ytShown=null;$('#player').hidden=false;keepAwake(true);renderPlayer();
  $('#player').querySelector('[data-ytclose]').focus({preventScroll:true});
  if(!yt.list&&ytKey())ytFind();
}
async function ytFind(){
  const y=yt;if(!y||y.busy)return;y.busy=true;y.msg='';renderPlayer();
  try{const list=await ytSearch(y.s)||[];if(yt!==y)return;y.list=list;if(!y.vid&&list.length)y.vid=list[0].id;ytCache[y.key]={at:Date.now(),pick:y.vid,list};ytSave();if(!list.length)y.msg='Aucune vidéo karaoké trouvée pour cette chanson. Cherchez-la sur YouTube et collez son lien.'}
  catch(e){if(yt!==y)return;y.msg=e.message==='quota'?'La recherche automatique est épuisée pour aujourd\'hui (limite gratuite de YouTube). Collez un lien, ou réessayez demain.':'La recherche YouTube ne répond pas. Collez un lien, ou ouvrez YouTube.'}
  y.busy=false;renderPlayer();
}
function ytChoose(id,note){
  const y=yt;if(!y||!YT_ID.test(id))return;y.vid=id;y.more=false;
  const c=ytCache[y.key]||{at:Date.now(),list:y.list||[]};c.pick=id;ytCache[y.key]=c;ytSave();
  if(y.mid&&songs[y.mid]){put(y.mid,{...songs[y.mid],link:ytWatch(id)});y.own=true;y.msg=note||'Vidéo retenue pour cette chanson : elle reviendra la prochaine fois.'}
  else y.msg=note||'Vidéo retenue sur cet appareil.';
  renderPlayer();
}
/* nos propres commandes : la barre de YouTube est masquée (controls=0) et l'appli pilote le lecteur officiel
   par messages (le même échange que le kit officiel de YouTube, sans charger de script en plus).
   YouTube garde son logo et le titre de la vidéo (au début et en pause) : ses règles interdisent de les cacher. */
const YT_HOST='https://www.youtube-nocookie.com';
let ytP={win:null,ready:false,state:-1,real:-1,cur:0,dur:0,muted:false,seeking:false,hello:null,noCover:false,check:null,since:0,played:false,first:false,coverT:null};
function ytBarReset(){clearInterval(ytP.hello);clearTimeout(ytP.check);clearTimeout(ytP.coverT);ytP={win:null,ready:false,state:-1,real:-1,cur:0,dur:0,muted:false,seeking:false,hello:null,noCover:false,check:null,since:0,played:false,first:false,coverT:null};const b=$('#player .pl-bar');if(b)b.hidden=true}
function ytPost(o){try{if(ytP.win)ytP.win.postMessage(JSON.stringify({...o,id:1,channel:'widget'}),YT_HOST)}catch(e){}}
function ytCmd(func,args){ytPost({event:'command',func,args:args||[]})}
// on « frappe à la porte » du lecteur jusqu'à ce qu'il réponde (comme le kit officiel)
function ytHello(){
  const f=$('#player .pl-video iframe');if(!f)return;ytP.win=f.contentWindow;let n=0;
  clearInterval(ytP.hello);ytP.hello=setInterval(()=>{if(ytP.ready||++n>60){clearInterval(ytP.hello);return}ytPost({event:'listening'});ytCmd('addEventListener',['onStateChange']);ytCmd('addEventListener',['onError'])},250);
}
const ytTime=t=>{t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
function ytBar(){
  const b=$('#player .pl-bar');if(!b||!yt||!yt.vid)return;b.hidden=!ytP.ready;
  const playing=ytP.state===1||ytP.state===3;
  const pb=b.querySelector('[data-yc="play"]');pb.innerHTML=playing?'❚❚':'▶';pb.setAttribute('aria-label',playing?'Pause':'Lecture');
  const mb=b.querySelector('[data-yc="mute"]');mb.textContent=ytP.muted?'🔇':'🔊';mb.setAttribute('aria-label',ytP.muted?'Remettre le son':'Couper le son');
  const r=b.querySelector('.pl-seek');if(!ytP.seeking){r.max=String(Math.max(1,Math.floor(ytP.dur)));r.value=String(Math.floor(ytP.cur))}
  r.style.setProperty('--p',(ytP.dur?Math.min(100,(ytP.seeking?+r.value:ytP.cur)/ytP.dur*100):0)+'%');
  b.querySelector('.pl-time').textContent=ytTime(ytP.seeking?+r.value:ytP.cur)+' / '+ytTime(ytP.dur);
  ytCover();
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
  // télé : à la fin de la chanson, « Bravo ! » quelques secondes, puis la chanson est comptée chantée et la roue repart (le bouton « Rejouer » n'était pas atteignable à la télécommande)
  if(mode==='end'&&document.documentElement.classList.contains('tv')&&yt&&yt.fromDraw){
    const k=ytShown;clearTimeout(ytP.endT);
    ytP.endT=setTimeout(()=>{if(yt&&ytShown===k&&ytP.state===0){closePlayer();const b=$('#screen [data-pdone]');if(b)b.click()}},3500);
  }
  c.setAttribute('aria-label',mode==='play'||mode==='go'?'Mettre en pause':'Lancer la vidéo');
  const yt1='<span class="pl-c-yt">Vidéo YouTube</span>';
  c.innerHTML=mode==='play'?''
    :'<div class="pl-curtain"><p class="pl-c-big">'+(mode==='go'?'🎤 C\'est parti&#8239;!':mode==='end'?'🎉 Bravo&#8239;!':mode==='pause'?'En pause':'🎤 Prêt&#8239;?')+'</p><p class="pl-c-title">'+esc(yt.s.title)+'</p>'+(mode==='go'?'':'<span class="pl-c-btn">'+(mode==='end'?'↺ Rejouer':'▶ '+(mode==='pause'?'Reprendre':'C\'est parti'))+'</span>')+yt1+'</div>';
}
function ytWatchPlay(){clearTimeout(ytP.check);ytP.check=setTimeout(()=>{if(!(ytP.real===1||ytP.real===3)&&yt){ytP.noCover=true;yt.msg='Touchez la vidéo pour la lancer.';ytCover();renderPlayer()}},2500)}
window.addEventListener('message',e=>{
  if(e.origin!==YT_HOST||!ytP.win||e.source!==ytP.win)return;
  let d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data}catch(x){return}if(!d||typeof d!=='object')return;
  if(!ytP.ready){ytP.ready=true;clearInterval(ytP.hello)}
  const i=d.info;
  const prev=ytP.real;
  if(d.event==='onStateChange'&&typeof i==='number')ytP.state=ytP.real=i;
  else if(d.event==='onError'&&yt){yt.msg='Cette vidéo ne peut pas être lue dans l\'appli (choix de la chaîne). Choisissez-en une autre.';yt.more=true;renderPlayer()}
  else if(i&&typeof i==='object'){if(typeof i.playerState==='number')ytP.state=ytP.real=i.playerState;if(typeof i.currentTime==='number')ytP.cur=i.currentTime;if(typeof i.duration==='number'&&i.duration>0)ytP.dur=i.duration;if(typeof i.muted==='boolean')ytP.muted=i.muted}
  const on=x=>x===1||x===3;if(on(ytP.real)&&!on(prev)){ytP.since=Date.now();ytP.first=!ytP.played&&ytP.cur<8;ytP.played=true}
  ytBar();
});
function ytControl(c){
  if(c==='play'){if(ytP.state===1||ytP.state===3){ytCmd('pauseVideo');ytP.state=2}else if(ytP.state===0){ytCmd('seekTo',[0,true]);ytCmd('playVideo');ytP.state=1;ytWatchPlay()}else{ytCmd('playVideo');ytP.state=1;ytWatchPlay()}}
  else if(c==='restart'){ytCmd('seekTo',[0,true]);ytCmd('playVideo');ytP.cur=0;ytP.state=1;ytWatchPlay()}
  else if(c==='back'){ytP.cur=Math.max(0,ytP.cur-10);ytCmd('seekTo',[ytP.cur,true])}
  else if(c==='fwd'){ytP.cur=Math.min(Math.max(0,ytP.dur-1),ytP.cur+10);ytCmd('seekTo',[ytP.cur,true])}
  else if(c==='mute'){ytCmd(ytP.muted?'unMute':'mute');ytP.muted=!ytP.muted}
  ytBar();
}
{const r=$('#player .pl-seek');
 r.addEventListener('input',()=>{ytP.seeking=true;ytBar()});
 r.addEventListener('change',()=>{ytP.cur=+r.value;ytCmd('seekTo',[ytP.cur,true]);ytP.seeking=false;ytBar()});}
function renderPlayer(){
  const y=yt,box=$('#player');if(!y||box.hidden)return;
  const vbox=box.querySelector('.pl-video');
  const vk=y.vid||('-'+y.busy+(y.list?y.list.length:''));
  if(ytShown!==vk){
    ytShown=vk;
    ytBarReset();
    vbox.innerHTML=y.vid?'<iframe src="'+YT_HOST+'/embed/'+y.vid+'?autoplay=1&playsinline=1&rel=0&controls=0&fs=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'" title="Vidéo karaoké : '+esc(y.s.title)+'" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button class="pl-cover" type="button" data-yc="play" hidden></button>'
      :'<div class="pl-empty">'+(y.busy?'<p class="pl-big">Recherche de la vidéo karaoké…</p>':'<p class="pl-big">Pas encore de vidéo pour cette chanson</p><p>'+(ytKey()?'':'Cherchez-la sur YouTube, copiez son lien (« Partager » puis « Copier le lien ») et collez-le ci-dessous.')+'</p>')+'</div>';
  }
  vbox.classList.toggle('on',!!y.vid);box.querySelector('.pl-frame').classList.toggle('on',!!y.vid);
  if(y.vid&&ytShown===vk&&!ytP.win)ytHello();
  const list=y.list||[],others=list.filter(v=>v.id!==y.vid),open=!y.vid||y.more;
  const clip=navigator.clipboard&&navigator.clipboard.readText;
  // qui chante : avec plusieurs personnes, son avatar et « Au tour de Léa » ; seul, « À vous de chanter »
  const c=y.fromDraw&&party&&party.cur,p=c&&party.people.find(x=>x.id===c.p),many=party&&party.people.length>1;
  const who=p&&many?'<p class="pl-who">'+avatarHTML(personOf(p),'av-mini')+'<span>'+singerLine(p)+'</span></p>':'<p class="pl-who"><span>🎤 '+(y.fromDraw?'À vous de chanter&#8239;!':'Karaoké')+'</span></p>';
  box.querySelector('.pl-title').innerHTML=who+'<h2 id="pl-h">'+esc(y.s.title)+'</h2><p class="pl-art">'+esc(y.s.artist||'Artiste inconnu')+'</p>';
  box.querySelector('.pl-body').innerHTML=
    (y.vid?'<div class="pl-actions">'+(y.fromDraw?'<button class="btn pl-done" type="button" data-ytdone>'+IC.check+(many?'Chanté ! Au suivant':'J\'ai chanté')+'</button>':'')+'<button class="btn pl-full'+(y.fromDraw?'':' wide')+'" type="button" data-ytfull aria-label="Plein écran">⛶'+(y.fromDraw?'':' Plein écran')+'</button></div>':'')
    +'<p class="msg" role="status">'+esc(y.msg)+(y.busy&&y.vid?' Recherche…':'')+'</p>'
    +(y.vid?'<button class="btn pl-toggle" type="button" data-ytmore aria-expanded="'+y.more+'">🎬 Changer de vidéo'+(others.length&&!y.more?' · '+others.length+' autre'+(others.length>1?'s':''):'')+(y.more?' ▴':' ▾')+'</button>':'')
    +(open?'<div class="pl-more">'
      +(others.length?'<p class="pl-lab">Autres vidéos karaoké</p><ul class="pl-list">'+others.map(v=>'<li><button type="button" data-ytpick="'+esc(v.id)+'"><img src="'+ytThumb(v.id)+'" alt="" loading="lazy" width="120" height="68"><span><b>'+esc(v.t)+'</b><small>'+esc(v.c)+'</small></span></button></li>').join('')+'</ul>':'')
      +(!y.vid?'<a class="btn" href="'+esc(ytUrl(y.s))+'" target="_blank" rel="noopener">🔎 Chercher sur YouTube</a>':'')
      +'<div class="pl-paste"><label class="pl-lab" for="pl-url">'+(y.vid?'Ou collez le lien d\'une vidéo':'Lien de la vidéo YouTube')+'</label><div class="pl-row"><input type="url" id="pl-url" inputmode="url" placeholder="https://youtu.be/…" autocomplete="off"><button class="btn" type="button" data-ytlink>Lire</button></div>'+(clip?'<button class="btn ghost" type="button" data-ytclip>📋 Coller le lien copié</button>':'')+'</div>'
      +(y.vid?'<div class="row2"><a class="btn" href="'+esc(ytUrl(y.s))+'" target="_blank" rel="noopener">🔎 Chercher sur YouTube</a><a class="btn" href="'+ytWatch(y.vid)+'" target="_blank" rel="noopener">Ouvrir dans YouTube</a></div>':ytKey()&&!y.busy?'<button class="btn" type="button" data-ytfind>Rechercher à nouveau</button>':'')
      +'</div>':'');
}
// plein écran : la vidéo seule, téléphone basculé à l'horizontale (Android, ordinateur) ; sur iPhone, on explique de tourner le téléphone
async function ytFull(){
  const v=$('#player .pl-frame'),req=v.requestFullscreen||v.webkitRequestFullscreen;
  if(req){try{await req.call(v);try{await screen.orientation.lock('landscape')}catch(e){}return}catch(e){}}
  if(yt){yt.msg='Tournez le téléphone à l\'horizontale : la vidéo prend tout l\'écran. ';renderPlayer()}
}
function closePlayer(){const b=$('#player');if(b.hidden)return;try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}b.hidden=true;keepAwake(false);b.querySelector('.pl-video').innerHTML='';ytBarReset();ytShown=null;const y=yt;yt=null;if(y&&y.mid&&$('#sheet-box').dataset.kind==='song'&&!$('#sheet').hidden)openSheet(y.mid)}
$('#player').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t||!yt)return;
  if(t.hasAttribute('data-ytclose'))closePlayer();
  else if(t.hasAttribute('data-ytfull'))ytFull();
  else if(t.dataset.yc)ytControl(t.dataset.yc);
  else if(t.hasAttribute('data-ytmore')){yt.more=!yt.more;renderPlayer()}
  else if(t.dataset.ytpick)ytChoose(t.dataset.ytpick);
  else if(t.hasAttribute('data-ytfind')){yt.list=null;ytFind()}
  else if(t.hasAttribute('data-ytlink')){const v=$('#pl-url').value,id=ytId(v);if(id)ytChoose(id);else{yt.msg=v.trim()?'Ce lien n\'est pas une vidéo YouTube.':'Collez d\'abord le lien de la vidéo.';renderPlayer()}}
  else if(t.hasAttribute('data-ytclip')){let v='';try{v=await navigator.clipboard.readText()}catch(x){}const id=ytId(v);if(id)ytChoose(id);else{yt.msg=v?'Le lien copié n\'est pas une vidéo YouTube.':'Rien à coller : copiez d\'abord le lien de la vidéo dans YouTube.';renderPlayer()}}
  else if(t.hasAttribute('data-ytdone')){closePlayer();const b=$('#screen [data-pdone]');if(b)b.click()}
});
$('#player').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='pl-url'){e.preventDefault();$('#player [data-ytlink]').click()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#player').hidden){e.stopImmediatePropagation();closePlayer()}},true);

/* --- Karaoké maison : votre musique (gardée sur cet appareil), voix retirée, tonalité, vitesse, paroles qui défilent (moteur : karaoke.js) --- */
const KE=window.KaraEngine;let kKeys=new Set(),kara=null,kDel='',kPlayer=null,kAuto='',kSep='';
const kOk=()=>!!(KE&&window.indexedDB&&(window.AudioContext||window.webkitAudioContext));
// la séparation par l'IA a-t-elle une carte graphique pour travailler ? (sur téléphone ou télé : non)
let kGpu=null;
const kGpuOk=async()=>{if(kGpu===null)kGpu=await KE.sepGpu();return kGpu};
function kLoadKeys(){if(!kOk())return;KE.store.keys().then(k=>{kKeys=new Set(k||[]);setTimeout(karaPrepResume,1500);karaDlCounts();render();if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='song'&&$('#sheet-box').dataset.id)openSheet($('#sheet-box').dataset.id,true);showScreen()}).catch(()=>{})}
const kTime=t=>{t=Math.max(0,t||0);const m=Math.floor(t/60),s=Math.floor(t%60);return m+':'+String(s).padStart(2,'0')};
// bloc « Karaoké maison » de la fiche d'une chanson
function karaSection(id){
  if(!kOk())return '';
  const s=songs[id],k=songKey(s),has=kKeys.has(k);
  return '<div class="kbox"><p class="lab2">🎤 Karaoké maison</p>'
   +(has?'<button class="btn kara big" type="button" data-kopen="'+esc(id)+'">🎤 Lancer le karaoké maison</button><p class="hint" id="k-info">Musique enregistrée sur cet appareil.</p><div id="k-sep"></div><div class="row2"><button class="btn" type="button" data-klyr="'+esc(id)+'">📝 Paroles</button><button class="btn" type="button" data-kdel="'+esc(id)+'">'+(kDel===id?'Confirmer : retirer':'🗑 Retirer la musique')+'</button></div>'
    :'<p class="hint">Avec votre propre fichier de la chanson (MP3…), l\'appli peut retirer la voix, changer la tonalité et la vitesse, et faire défiler les paroles. Le fichier reste sur cet appareil.</p><label class="btn" for="k-file">🎵 Ajouter la musique de la chanson</label>')
   +'<input type="file" id="k-file" data-id="'+esc(id)+'" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" hidden></div>';
}
async function karaInfo(id){
  const s=songs[id];if(!s||!kKeys.has(songKey(s)))return;
  let r=null;try{r=await KE.store.get(songKey(s))}catch(e){}
  const el=$('#k-info');if(!el||!r)return;
  const pl=r.lrc?KE.parseLRC(r.lrc).filter(l=>l.x):[],n=pl.length,txt=!n&&r.text?KE.plainLines(r.text).length:0,wd=pl.some(l=>l.w);
  el.textContent=(kPrepQ.includes(id)?'⏳ '+(kPrepQ[0]===id?'Préparation automatique en cours':'En attente de préparation automatique')+' · ':'')+'Musique : '+(r.name||'fichier')+' · '+(n?'paroles calées '+(wd?'mot par mot':'ligne par ligne')+' ('+n+' lignes'+(r.src==='lrclib'?', LRCLIB':'')+')':txt?'paroles pas encore calées':'pas encore de paroles');
  const sp=$('#k-sep');if(!sp)return;
  // Sans carte graphique (téléphone, télé), on ne propose pas la séparation : elle prendrait des heures.
  const gpu=await kGpuOk();
  // Sur localhost (le paquet d'essai) seulement : un bouton pour changer de réglage sans recharger la page,
  // afin de comparer deux réglages sur la même chanson. Jamais sur la version en ligne.
  const lab=KE.sepDev&&gpu?'<button class="btn ghost" type="button" data-ksepcyc="1"'+(kSep?' disabled':'')+'>🧪 Réglage d\'essai : '+(KE.sepLab?'« '+esc(KE.sepLab)+' »':'normal')+'</button>':'';
  sp.innerHTML=r.voix?(r.ext?'<p class="hint">🎼 Musique et voix séparées sur l\'ordinateur (fichiers importés) : « Sans » la voix donne la musique seule.</p>'
      :'<p class="hint">🤖 Voix séparée par l\'IA : « Sans » la voix donne la musique seule, bien propre.</p>')
    +(kTv()||r.ext?'':'<button class="btn ghost" type="button" data-kredo="'+esc(id)+'"'+(kSep?' disabled':'')+'>🔄 Refaire la séparation</button>'+lab)
    :!gpu?'<p class="hint">🤖 La séparation par l\'IA a besoin d\'une <b>carte graphique d\'ordinateur</b> : sur un téléphone ou une télé, elle prendrait des heures et pourrait bloquer l\'appareil. Elle se fait donc sur l\'ordinateur. Ici, la voix peut quand même être atténuée tout de suite, avec la méthode rapide (« Voix : Sans » dans le karaoké).</p>'
    :kSep===id?'<div class="bar"><i id="k-sbar" style="width:0%"></i></div><button class="btn" type="button" disabled>L\'IA travaille…</button>'
    :'<button class="btn" type="button" data-ksep="'+esc(id)+'"'+(kSep?' disabled':'')+'>🤖 Séparer la voix avec l\'IA</button><p class="hint">Meilleure qualité que la méthode rapide, et paroles mieux calées. Une seule fois par chanson : téléchargement de l\'IA la première fois (environ '+KE.sepMb+' Mo), puis de quelques secondes à une minute. À faire plutôt sur ordinateur.</p>'+lab;
}
// séparation de la voix par l'IA (separeur.js), une fois par chanson ; le résultat est gardé avec la musique
async function karaSep(id,auto){
  const s=songs[id];if(!s||kSep)return;const k=songKey(s);
  let r=null;try{r=await KE.store.get(k)}catch(x){}if(!r)return;
  // sans carte graphique, on refuse : ce serait des heures de calcul, et un risque de blocage
  if(!(await kGpuOk())){const m=$('#s-msg');if(m)m.textContent='🤖 La séparation par l\'IA a besoin d\'une carte graphique d\'ordinateur : sur cet appareil, elle prendrait des heures. La voix peut quand même être atténuée tout de suite, avec la méthode rapide.';return}
  kSep=id;await karaInfo(id);
  const here=()=>!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='song'&&$('#sheet-box').dataset.id===id;
  const show=(m,p)=>{prepLine(id,m,p);if(!here())return;const e=$('#s-msg'),b=$('#k-sbar');if(e)e.textContent=m;if(b)b.style.width=Math.round(p*100)+'%'};
  let note;
  try{
    const st=await KE.separate(r.audio,show);
    const r2=await KE.store.get(k);if(!r2)throw new Error('musique retirée entre-temps');
    r2.instru=st.instru;r2.voix=st.voix;await KE.store.put(r2);
    const how=st.dev==='gpu'?'carte graphique':st.dev==='nn'?'carte graphique, via WebNN':st.dev==='cpu'?'processeur':'';
    const dur=x=>x<1?'moins d\'une seconde':x>=60?Math.floor(x/60)+' min '+String(Math.round(x%60)).padStart(2,'0'):Math.round(x)+' s';
    // Le détail du temps : préparer l'IA (une seule fois par réglage) est très variable et n'a rien à voir
    // avec le calcul ; et dans le calcul, la carte graphique et le découpage du son ne pèsent pas pareil.
    // C'est ce détail qui dit où il reste du temps à gagner.
    const tm=st.tim||{},gpu=tm.onnxRun||0,cpu=(tm.stftForward||0)+(tm.istft||0)+(tm.overlapAdd||0)+(tm.chunkPrep||0);
    const parts=[];
    if(st.prep>0.5)parts.push(dur(st.prep)+' à préparer l\'IA');
    if(gpu)parts.push(dur(gpu/1000)+' de calcul sur la carte graphique');
    if(cpu)parts.push(dur(cpu/1000)+' à découper le son');
    const det=parts.length&&st.secs!=null?' Sur ces '+dur(st.secs)+' : '+parts.join(', ')+'.':'';
    // WebNN demandé mais refusé : la raison exacte dit s'il manque une option du navigateur (rien à faire
    // ici) ou si le modèle utilise des calculs qu'elle ne sait pas faire (définitif pour ce modèle).
    const nnWhy=!st.nnErr?'':/not supported in current environment|navigator\.ml|webnn is not/i.test(st.nnErr)?' WebNN n\'est pas disponible dans ce navigateur.':' WebNN ne sait pas exécuter ce modèle sur cet appareil.';
    const nnFail=st.ep==='webnn'&&st.dev!=='nn'?(nnWhy||' WebNN a été refusé par cet appareil.')+' Le calcul est passé par la voie normale.':'';
    note='🤖 Voix séparée en '+dur(st.secs)+(how?' ('+how+')':'')+'.'+det+nnFail+' Dans le karaoké, « Sans » donne la musique seule.'+(KE.sepLab?' Réglage essayé : « '+KE.sepLab+' » (« 🔄 Refaire la séparation » pour comparer).':'')+(r2.text||r2.lrc?'':' Ajoutez maintenant les paroles avec « 📝 Paroles ».');
  }catch(e){note=e&&e.code==='stop'?'⏹ Préparation arrêtée. Rien n\'est perdu : « ▶ Reprendre » dans Réglages continue plus tard.':/en ligne/.test(e.message)?e.message:/fetch|network|réseau|téléchargement/i.test(e.message)?'Impossible de télécharger l\'IA : vérifiez la connexion Internet et réessayez.':/memory|mémoire|allocation/i.test(e.message)?'Pas assez de mémoire sur cet appareil : essayez sur un ordinateur.':'La séparation n\'a pas marché ('+e.message+'). Essayez sur un ordinateur avec Chrome ou Edge.'}
  kSep='';
  if(here()){openSheet(id,true);const m=$('#s-msg');if(m)m.textContent=note}
  return note;
}
// refaire la séparation d'une chanson déjà séparée (utile pour comparer deux réglages, ou si le résultat ne plaît pas) :
// on efface la voix et la musique séparées, puis on relance. Les paroles restent.
async function karaRedo(id){
  if(!kOk()||kSep||kAuto)return;
  const s=songs[id];if(!s)return;const k=songKey(s);
  let r=null;try{r=await KE.store.get(k)}catch(e){}if(!r||!r.voix)return;
  delete r.voix;delete r.instru;
  try{await KE.store.put(r)}catch(e){}
  await karaSep(id);
}
// réglage d'essai suivant (localhost seulement) : normal → lot2 → lot4 → fin → kara → normal.
// Le but est de comparer deux réglages sur la même chanson sans recharger la page : le premier essai
// paie la préparation de l'IA, le second donne le vrai temps.
function karaSepCycle(){
  const order=['','lot2','lot4','fin','nn','kara'];
  const next=order[(order.indexOf(KE.sepLab||'')+1)%order.length];
  KE.sepSet(next);
  const b=$('#sheet-box'),id=b&&b.dataset.id;
  if(id)karaInfo(id);
  const m=$('#s-msg');
  const tip=next==='nn'?' WebNN est une nouvelle voie du navigateur vers la carte graphique : selon la machine, elle est plus rapide, aussi rapide, ou refusée (dans ce cas le message dira « processeur », et il faut revenir au réglage normal).'
    :next==='kara'?' Le modèle de karaoké peut demander un téléchargement la première fois.'
    :next==='fin'?' Moins de recouvrement entre tranches : un peu plus rapide, minuscule risque de couture audible.':'';
  if(m)m.textContent='Réglage d\'essai : « '+(next||'normal')+' ». Lancez la séparation, puis « 🔄 Refaire la séparation » sur la même chanson : le premier essai paie la préparation de l\'IA, c\'est le second temps qui compte.'+tip;
}
async function karaAddFile(id,file){
  const s=songs[id],m=$('#s-msg');if(!s||!file)return;
  if(file.size>80e6){if(m)m.textContent='Fichier trop gros (80 Mo au plus).';return}
  if(m)m.textContent='Lecture du fichier…';
  try{
    // on vérifie que le navigateur sait le lire avant de le garder
    const AC=window.AudioContext||window.webkitAudioContext,c=new AC(),data=await file.arrayBuffer();
    await new Promise((ok,ko)=>{const p=c.decodeAudioData(data,ok,ko);if(p&&p.then)p.then(ok,ko)});c.close&&c.close();
    const k=songKey(s);let old=null;try{old=await KE.store.get(k)}catch(e){}
    await KE.store.put({key:k,title:s.title,artist:s.artist||'',name:file.name||'musique',type:file.type||'',size:file.size,audio:file,lrc:old&&old.lrc||'',text:old&&old.text||'',off:old&&old.off||0,added:new Date().toISOString()});
    kKeys.add(k);render();openSheet(id,true);const m2=$('#s-msg');if(m2)m2.textContent='Musique ajoutée ! Ajoutez les paroles avec « 📝 Paroles ».';
    // tout se prépare tout seul : séparation de la voix, puis paroles (LRCLIB, puis l'IA si LRCLIB n'a que le texte)
    karaPrepAdd(id);
  }catch(e){const m2=$('#s-msg');if(m2)m2.textContent='Ce fichier n\'a pas pu être lu ou enregistré ('+(e&&e.name||'erreur')+'). Essayez un MP3.'}
}
// fenêtre « Paroles » : coller le texte, importer un .lrc, puis caler en écoutant
async function openLyrics(id,note){
  const s=songs[id];if(!s)return;let r=null;try{r=await KE.store.get(songKey(s))}catch(e){}if(!r)return;
  const box=$('#sheet-box');box.dataset.kind='kly';box.dataset.id=id;
  const n=r.lrc?KE.parseLRC(r.lrc).filter(l=>l.x).length:0;
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead"><div><h2 id="s-title">Paroles</h2><p class="art">'+esc(s.title)+' · '+esc(s.artist||'Artiste inconnu')+'</p></div><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<button class="btn main big" type="button" data-klrclib="'+esc(id)+'"'+(kAuto?' disabled':'')+'>🌐 Chercher les paroles calées</button>'
   +'<p class="hint">Sur LRCLIB, une base gratuite de paroles déjà calées (mot par mot quand elles existent). Rien à coller. Si la chanson n\'y est pas, collez les paroles ci-dessous et utilisez l\'IA.</p>'
   +'<p class="lab2">Ou avec vos propres paroles</p>'
   +'<p class="hint">Collez les paroles (une ligne par phrase), ou importez un fichier .lrc. Elles restent sur cet appareil et ne sont jamais publiées.</p>'
   +'<label><span class="sr">Paroles</span><textarea id="k-text" rows="9" placeholder="Collez les paroles ici">'+esc(r.lrc||r.text||'')+'</textarea></label>'
   +'<label class="btn ghost" for="k-lrc">📄 Importer un fichier .lrc</label><input type="file" id="k-lrc" accept=".lrc,.txt,text/plain" hidden>'
   +'<p class="msg" id="k-msg" role="status">'+esc(note||(n?n+' lignes calées.':r.text?'Paroles pas encore calées : touchez « Caler en écoutant ».':''))+'</p>'
   +(kAuto===id?'<div class="bar"><i id="k-bar" style="width:0%"></i></div>':'')
   +'<button class="btn big" type="button" data-kauto="'+esc(id)+'"'+(kAuto?' disabled':'')+'>'+(kAuto===id?'Calage en cours…':'✨ Caler les paroles collées avec l\'IA')+'</button>'
   +'<p class="hint">L\'IA écoute la chanson et place chaque ligne au bon moment. Rien n\'est envoyé : tout se passe dans l\'appareil. Si la voix n\'est pas encore séparée, l\'appli le fait d\'abord (bien plus précis). Comptez quelques minutes ; plus rapide sur ordinateur.</p>'
   +'<div class="row2"><button class="btn" type="button" data-ksavel="'+esc(id)+'">Enregistrer</button><button class="btn ghost" type="button" data-ksync="'+esc(id)+'">⏱ Caler à la main</button></div>'
   +(r.report?'<button class="btn ghost" type="button" data-kreport="'+esc(id)+'">📋 Copier le rapport du calage (pour Claude)</button>':'')
   +'<button class="btn ghost" type="button" data-kback="'+esc(id)+'">Retour à la fiche</button>';
  $('#sheet').hidden=false;
}
async function karaSaveText(id,txt){
  const s=songs[id];if(!s)return null;const k=songKey(s);const r=await KE.store.get(k);if(!r)return null;
  txt=String(txt||'').slice(0,40000);
  if(KE.hasTimes(txt)){r.lrc=txt;r.text=''}else{r.text=txt;if(KE.plainLines(txt).join('\n')!==KE.parseLRC(r.lrc).map(l=>l.x).join('\n'))r.lrc=''}
  await KE.store.put(r);return r;
}
// calage automatique : l'IA (caleur.js) écoute la chanson et place chaque ligne
async function karaAuto(id,text,quiet){
  const s=songs[id],txt=text!=null?text:$('#k-text')?$('#k-text').value:'';if(!s)return;
  if(!KE.plainLines(txt).length){if(!quiet)$('#k-msg').textContent='Collez d\'abord les paroles.';return}
  let r=null;try{r=await karaSaveText(id,txt)}catch(x){}
  if(!r){if(!quiet)$('#k-msg').textContent='Enregistrement impossible sur cet appareil.';return}
  kAuto=id;if(!quiet)await openLyrics(id,'Préparation…');
  const here=()=>$('#sheet-box').dataset.kind==='kly'&&$('#sheet-box').dataset.id===id&&!$('#sheet').hidden;
  const show=(m,p)=>{if(quiet){kShow(id,m,p);return}if(!here())return;const e=$('#k-msg'),b=$('#k-bar');if(e)e.textContent=m;if(b)b.style.width=Math.round(p*100)+'%'};
  let note;
  try{
    // la voix seule donne un bien meilleur calage : si elle n'est pas encore séparée, on le fait d'abord
    if(!r.voix){
      const st=await KE.separate(r.audio,(m,p)=>show('Étape 1 sur 2 · '+m,p*0.6));
      const r1=await KE.store.get(songKey(s));if(!r1)throw new Error('musique retirée entre-temps');
      r1.instru=st.instru;r1.voix=st.voix;await KE.store.put(r1);r=r1;
    }
    const res=await KE.autoSync(r.voix,r.text||KE.parseLRC(r.lrc).filter(l=>l.x).map(l=>l.x).join('\n'),s.lang||'',(m,p)=>show('Étape 2 sur 2 · '+m,0.6+p*0.4),true);
    {const r3=await KE.store.get(songKey(s));if(r3){r3.report=res.report;await KE.store.put(r3)}}
    if(!res.lines.length){note='L\'IA n\'a reconnu aucune ligne. Vérifiez que les paroles correspondent à la chanson, ou calez à la main.'}
    else{
      const r2=await KE.store.get(songKey(s));r2.lrc=KE.toLRC(res.lines);r2.text='';r2.off=0;r2.report=res.report;await KE.store.put(r2);
      const est=res.total-res.found;
      note='✨ Paroles calées : '+res.found+' ligne'+(res.found>1?'s':'')+' entendue'+(res.found>1?'s':'')+(est?', '+est+' placée'+(est>1?'s':'')+' à peu près':'')+'. Lancez le karaoké pour vérifier ; un petit décalage se corrige avec « Paroles − / + ».';
    }
  }catch(e){note=e&&e.code==='stop'?'⏹ Préparation arrêtée. Rien n\'est perdu : « ▶ Reprendre » dans Réglages continue plus tard.':/en ligne/.test(e.message)?e.message:/fetch|network|réseau/i.test(e.message)?'Impossible de télécharger l\'IA : vérifiez la connexion Internet et réessayez.':'Le calage automatique n\'a pas marché ('+e.message+'). Réessayez sur ordinateur, ou calez à la main.'}
  kAuto='';
  if(quiet)kShow(id,note,1,true);
  else if(here())openLyrics(id,note);else if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='song'&&$('#sheet-box').dataset.id===id){openSheet(id,true);const m=$('#s-msg');if(m)m.textContent=note}
}
// paroles toutes prêtes sur LRCLIB (gratuit) ; recalées sur votre fichier grâce à la voix séparée quand elle existe
async function karaLrclib(id,quiet){
  const s=songs[id];if(!s)return;const k=songKey(s);
  let r=null;try{r=await KE.store.get(k)}catch(x){}if(!r)return;
  kAuto=id;if(quiet)kShow(id,'Recherche des paroles sur LRCLIB…',0);else await openLyrics(id,'Recherche sur LRCLIB…');
  const here=()=>$('#sheet-box').dataset.kind==='kly'&&$('#sheet-box').dataset.id===id&&!$('#sheet').hidden;
  let note,txt=null;
  try{
    // une version de la même durée que votre fichier (à 1 s près) passe avant ; au pire jusqu'à 3 s d'écart
    const res=await KE.lrclib(s.title,s.artist||'',await KE.duration(r.audio).catch(()=>0),3,1);
    if(res&&res.far!=null)note='LRCLIB n\'a pas de version de la même durée que votre fichier (la plus proche a '+res.far+' s d\'écart) : ses paroles seraient décalées. Collez les paroles ci-dessous, puis « ✨ Caler les paroles collées avec l\'IA ».';
    else if(!res)note='Pas trouvée sur LRCLIB. Collez les paroles ci-dessous, puis « ✨ Caler les paroles collées avec l\'IA ».';
    else if(res.instrumental)note='LRCLIB indique un morceau instrumental (sans paroles).';
    else if(!res.lines.length){txt=res.plain;note=res.plain?'LRCLIB a les paroles mais pas calées : elles sont ci-dessous, touchez « ✨ Caler les paroles collées avec l\'IA ».':'Pas de paroles utilisables sur LRCLIB.'}
    else{
      let lines=res.lines,shift=0;
      if(r.voix){const segs=KE.vad(await KE.voice16k(r.voix));shift=KE.fitShift(lines,segs);if(shift)lines=KE.shiftLines(lines,shift)}
      const r2=await KE.store.get(k);r2.lrc=KE.toLRC(lines);r2.text='';r2.off=0;r2.src='lrclib';await KE.store.put(r2);
      const n=lines.filter(l=>l.x).length;
      note='🌐 Paroles trouvées sur LRCLIB : '+n+' lignes, '+(res.word?'calées mot par mot':'calées ligne par ligne')+(shift?' · décalées de '+(shift>0?'+':'')+String(shift).replace('.',',')+' s pour coller à votre fichier':'')+(res.gap>1?' · attention, version à '+String(res.gap).replace('.',',')+' s d\'écart de votre fichier':'')+(res.id?' (version n° '+res.id+')':'')+'.'+(r.voix?'':' Astuce : séparez la voix avec l\'IA, l\'appli pourra alors recaler ces paroles sur votre fichier.');
    }
  }catch(e){note='LRCLIB ne répond pas ('+e.message+'). Vérifiez la connexion, ou collez les paroles et utilisez l\'IA.'}
  kAuto='';
  if(!quiet&&here()){await openLyrics(id,note);if(txt!=null){const a=$('#k-text');if(a)a.value=txt}}
  else if(quiet)kShow(id,note,1,true);
  return {note,txt};
}
// progression d'une préparation, là où on la regarde : fenêtre Paroles ou fiche de la chanson, et Réglages
function kShow(id,m,p,done){
  prepLine(id,m,p,done);
  const box=$('#sheet-box');if($('#sheet').hidden||box.dataset.id!==id)return;
  if(box.dataset.kind==='kly'){const e=$('#k-msg'),b=$('#k-bar');if(e)e.textContent=m;if(b)b.style.width=Math.round((p||0)*100)+'%';if(done)openLyrics(id,m)}
  else if(box.dataset.kind==='song'){if(done){openSheet(id,true)}const e=$('#s-msg');if(e)e.textContent=m}
}
// préparation automatique, une chanson après l'autre : 1) voix séparée par l'IA 2) paroles LRCLIB 3) l'IA cale le texte si LRCLIB n'a que lui
// (la liste est gardée avec chaque chanson, champ « pend », et reprend au prochain lancement si l'appli a été fermée)
let kPrepQ=[],kPrepOn=false,kPrepCur='',kPrepMsg='',kPrepPaused=false,kWipe=false,kWipeT=0;
try{kPrepPaused=localStorage.getItem('karaoke-prep-paused')==='1'}catch(e){}
const kTv=()=>document.documentElement.classList.contains('tv');
async function karaPrepAdd(id){
  if(!kOk()||kTv()||!songs[id]||(TEST&&TEST.noPrep))return;
  if(!kPrepQ.includes(id))kPrepQ.push(id);
  try{const r=await KE.store.get(songKey(songs[id]));if(r&&!r.pend){r.pend=true;await KE.store.put(r)}}catch(e){}
  prepLine();karaPrepRun();
}
// arrêt demandé par le propriétaire : on coupe l'IA tout de suite, on garde l'avancement,
// et rien ne repart au prochain lancement tant qu'on n'a pas touché « Reprendre »
function karaPrepStop(){
  kPrepPaused=true;try{localStorage.setItem('karaoke-prep-paused','1')}catch(e){}
  try{KE.cancel()}catch(e){}
  kSep='';kAuto='';
  kPrepMsg='⏹ Préparation arrêtée.';
  prepLine();
}
async function karaPrepGo(){
  kPrepPaused=false;try{localStorage.setItem('karaoke-prep-paused','0')}catch(e){}
  kPrepMsg='▶ Préparation reprise.';
  await karaPrepResume(true);
  prepLine();
}
// tout supprimer : les musiques du karaoké maison, avec leur voix séparée et leurs paroles.
// Le catalogue, les comptes et les fichiers du dossier Musique ne sont pas touchés.
async function karaWipe(){
  const b=$('#k-wipe'),m=$('#k-wipemsg'),n=kKeys.size;
  if(!kWipe){
    kWipe=true;
    if(b)b.textContent='Confirmer : tout supprimer';
    if(m)m.textContent='Touchez encore pour confirmer : les '+n+' musique'+(n>1?'s':'')+' de cet appareil seront supprimées, avec leur voix séparée et leurs paroles. Votre catalogue, vos comptes et les fichiers du dossier Musique restent intacts.';
    clearTimeout(kWipeT);
    kWipeT=setTimeout(()=>{if(!kWipe)return;kWipe=false;const b2=$('#k-wipe'),m2=$('#k-wipemsg');if(b2)b2.textContent='🗑 Supprimer toutes les musiques';if(m2)m2.textContent=''},12000);
    return;
  }
  kWipe=false;clearTimeout(kWipeT);
  if(b){b.disabled=true;b.textContent='Suppression…'}
  if(m)m.textContent='Suppression en cours…';
  // on arrête d'abord la préparation (elle écrirait des chansons juste après)
  kPrepPaused=true;try{localStorage.setItem('karaoke-prep-paused','1')}catch(e){}
  try{KE.cancel()}catch(e){}
  kPrepQ=[];kPrepMsg='';kSep='';kAuto='';
  await new Promise(ok=>setTimeout(ok,400));
  try{
    await KE.store.clear();
    try{const left=await KE.store.keys();if(left&&left.length)await KE.store.clear()}catch(e){}
    try{localStorage.removeItem('karaoke-prep-paused')}catch(e){}
    kPrepPaused=false;kKeys=new Set();
    if(m)m.textContent='🗑 Tout est supprimé ('+n+' musique'+(n>1?'s':'')+'). Vous pouvez recommencer : « 📋 Mon catalogue », puis « 📁 Choisir mon dossier de musique ».';
  }catch(e){
    if(m)m.textContent='La suppression n\'a pas marché ('+(e&&e.message||'erreur')+').';
  }
  if(b){b.disabled=false;b.textContent='🗑 Supprimer toutes les musiques'}
  prepLine();karaDlCounts();
  if(!$('#sheet').hidden&&$('#sheet-box').dataset.kind==='song'&&$('#sheet-box').dataset.id)openSheet($('#sheet-box').dataset.id,true);
  showScreen();
}
async function karaPrepRun(){
  if(kPrepOn||kPrepPaused)return;kPrepOn=true;
  while(kPrepQ.length&&!kPrepPaused){
    const id=kPrepQ[0];kPrepCur=id;
    try{await karaPrep(id)}catch(e){}
    if(kPrepPaused)break;                 // arrêt pendant cette chanson : elle garde son avancement
    kPrepQ.shift();
    try{const r=songs[id]&&await KE.store.get(songKey(songs[id]));if(r&&r.pend){r.pend=false;await KE.store.put(r)}}catch(e){}
  }
  kPrepOn=false;kPrepCur='';prepLine();
}
const kIdle=()=>new Promise(ok=>{const w=()=>(kSep||kAuto)?setTimeout(w,500):ok();w()});
async function karaPrep(id){
  const s=songs[id];if(!s)return;const k=songKey(s);
  let r=await KE.store.get(k);if(!r)return;
  if(!r.voix){await kIdle();if(kPrepPaused)return;await karaSep(id);r=await KE.store.get(k);if(!r||kPrepPaused)return}
  if(!r.lrc&&!(r.text&&KE.plainLines(r.text).length)){
    await kIdle();if(kPrepPaused)return;const L=await karaLrclib(id,true);
    if(L&&L.txt&&KE.plainLines(L.txt).length){await kIdle();if(kPrepPaused)return;await karaAuto(id,L.txt,true)}
  }else if(!r.lrc&&r.text){await kIdle();if(kPrepPaused)return;await karaAuto(id,r.text,true)}
}
// ligne d'état dans Réglages → Karaoké maison (+ bouton Arrêter / Reprendre)
function prepLine(id,m,p,done){
  if(id&&m!=null)kPrepMsg=(songs[id]?songs[id].title+' : ':'')+m;
  const e=$('#k-prep');if(!e)return;
  const n=kPrepQ.length;
  const busy=!!(kPrepOn||kSep||kAuto);
  e.textContent=kPrepPaused
    ?('⏸ Préparation en pause'+(n?' · '+n+' chanson'+(n>1?'s':'')+' en attente':'')+'. '+(kPrepMsg||'Touchez « Reprendre » pour continuer.'))
    :n?'Préparation automatique : '+n+' chanson'+(n>1?'s':'')+' en cours ou en attente. '+kPrepMsg
    :kPrepMsg?'Préparation terminée. Dernier message : '+kPrepMsg:'';
  const b=$('#k-stop');
  if(b){
    const show=busy||kPrepPaused||!!n;
    b.hidden=!show;
    b.textContent=kPrepPaused?'▶ Reprendre la préparation':'⏹ Arrêter la préparation';
    b.setAttribute('aria-pressed',String(kPrepPaused));
  }
}
// au démarrage : on reprend les chansons dont la préparation n'était pas finie
async function karaPrepResume(force){
  if(!kOk()||kTv())return;
  if(kPrepPaused&&!force){prepLine();return}
  for(const k of kKeys){
    try{const r=await KE.store.get(k);if(!r||!r.pend)continue;const id=Object.keys(songs).find(i=>songKey(songs[i])===k);if(id)karaPrepAdd(id)}catch(e){}
  }
}
// dossier de musique : on retrouve le fichier de chaque chanson (nom du fichier, étiquettes titre/artiste).
// Les chansons des playlists Deezer choisies sont acceptées aussi : si leur fichier est là et
// qu'elles ne sont pas encore au catalogue, elles y entrent avec leur musique.
const AUDIO_EXT=/\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|webm)$/i;
async function karaFolder(files,replace){
  const msg=$('#k-dirmsg');const list=[...files].filter(f=>AUDIO_EXT.test(f.name)&&f.size>0&&f.size<=80e6);
  if(!list.length){msg.textContent='Aucun fichier de musique dans ce dossier (MP3, M4A, FLAC, WAV, OGG).';return}
  msg.textContent='Lecture de '+list.length+' fichier'+(list.length>1?'s':'')+'…';
  const keyT=t=>norm(stripVersions(t||'')).replace(/ /g,'');
  // Un dossier peut contenir une paire préparée par le programme de l'ordinateur :
  //   « Artiste - Titre (Instrumental).mp3 » + « Artiste - Titre (Voix).mp3 »
  // On les associe : musique et voix de la même chanson, sans rien calculer.
  const MARQ=/^(.*?)\s*\((instrumental|vocals?|voix|musique)\)$/i;
  const paires=new Map(),seuls=[];
  for(const f of list){
    const m=f.name.replace(/\.[a-z0-9]+$/i,'').match(MARQ);
    if(!m){seuls.push(f);continue}
    const g=paires.get(m[1])||{};
    if(/inst|musique/i.test(m[2]))g.inst=f;else g.voc=f;
    paires.set(m[1],g);
  }
  const items=seuls.map(f=>({f,base:f.name,voc:null,ext:false}));
  for(const [b,g] of paires)if(g.inst)items.push({f:g.inst,base:b,voc:g.voc||null,ext:!!g.voc});
  const known=new Set(Object.keys(songs).map(id=>songKey(songs[id])));
  const want=Object.keys(songs).filter(id=>replace||!kKeys.has(songKey(songs[id])))
    .map(id=>({id,key:songKey(songs[id]),title:songs[id].title,artist:songs[id].artist||'',pl:null}));
  const extra=plSongs(plSource()).filter(s=>!known.has(songKey(s)))
    .map(s=>({id:'',key:songKey(s),title:s.title,artist:s.artist||'',pl:s}));
  const cands=want.concat(extra);
  const byTitle={};for(const c of cands){const t=keyT(c.title);(byTitle[t]=byTitle[t]||[]).push(c)}
  const found={};let i=0;
  for(const it of items){
    if(++i%10===0)msg.textContent='Lecture des fichiers… '+i+' / '+items.length;
    const tg=await KE.readTags(it.f),nm=KE.nameTags(it.base,it.f.webkitRelativePath||'');
    for(const c of [tg.title?tg:null,nm]){
      if(!c||!c.title)continue;
      const arr=byTitle[keyT(c.title)]||[];
      const hit=arr.find(x=>!c.artist||!x.artist||sameArtist(c.artist,[x.artist])||keyT(c.artist)===keyT(x.artist));
      if(hit){
        const old=found[hit.key];
        // la version séparée (musique + voix) passe avant un fichier d'origine ; sinon le FLAC, puis le plus gros
        const better=!old||(it.ext&&!old.ext)||(it.ext===old.ext&&((/\.flac$/i.test(it.f.name)&&!/\.flac$/i.test(old.f.name))||(!/\.flac$/i.test(old.f.name)&&it.f.size>old.f.size)));
        if(better)found[hit.key]=it;
        break;
      }
    }
  }
  let saved=0,added=0,same=0,duo=0;
  for(const k of Object.keys(found)){
    const it=found[k],f=it.f,c=cands.find(x=>x.key===k);if(!c)continue;
    let id=c.id;
    if(!id){
      id=addSuggestion(c.pl);added++;
      const pl=c.pl;
      if(DIFF[pl.diff]||pl.mood)put(id,{...songs[id],...(DIFF[pl.diff]?{diff:pl.diff}:{}),...(pl.mood?{mood:pl.mood,moodAuto:true}:{})});
    }
    const s=songs[id];if(!s)continue;
    // remplacer une musique déjà ajoutée : seulement si le fichier a vraiment changé
    if(replace&&c.id&&kKeys.has(k)){
      try{const old=await KE.store.get(k);if(old&&old.name===f.name&&old.size===f.size&&!(!old.voix&&it.voc)){same++;continue}}catch(e){}
    }
    try{
      const rec={key:k,title:s.title,artist:s.artist||'',name:f.name,type:f.type||'',size:f.size,audio:f,lrc:'',text:'',off:0,added:new Date().toISOString(),pend:true};
      if(it.voc){rec.voix=it.voc;rec.ext=true;duo++}
      await KE.store.put(rec);kKeys.add(k);saved++;karaPrepAdd(id);
    }catch(e){}
  }
  const left=want.length-(saved-added);
  const plur=list.length>1?'s':'';
  let txt;
  if(saved){
    txt='🎵 '+saved+' musique'+(saved>1?'s':'')+(replace?' remplacée':' retrouvée')+(saved>1?'s':'')+(replace?'':' et ajoutée')+(saved>1&&!replace?'s':'')+' sur '+list.length+' fichier'+plur+'.';
    if(added)txt+=' '+added+' chanson'+(added>1?'s':'')+' de playlist entrée'+(added>1?'s':'')+' au catalogue.';
    txt+=' La voix et les paroles se préparent toutes seules, une chanson après l\'autre.';
    if(duo)txt+=' '+duo+' chanson'+(duo>1?'s':'')+' avec la voix déjà séparée sur l\'ordinateur.';
    if(!replace&&left)txt+=' '+left+' chanson'+(left>1?'s':'')+' du catalogue sans musique trouvée.';
  }else if(same){
    txt='Ces '+same+' fichier'+(same>1?'s':'')+' sont déjà dans l\'appli, rien à changer.';
  }else{
    txt='Aucun fichier ne correspond aux chansons sans musique ('+want.length+'). Les noms de fichiers doivent ressembler à « Artiste - Titre ».';
  }
  msg.textContent=txt;
  karaDlCounts();
  showScreen();
  render();
}
/* Liste à télécharger : l'appli écrit un fichier JSON que le programme de l'ordinateur
   (outils/telechargement/) lit pour récupérer les musiques. Les fichiers arrivent ensuite
   dans le dossier de musique, où karaFolder les range et lance la préparation. */
let kDlLink=false,kDlRep=false;
try{kDlLink=localStorage.getItem('karaoke-dl-links')==='1'}catch(e){}
try{kDlRep=localStorage.getItem('karaoke-dl-replace')==='1'}catch(e){}
function karaDlSongs(which){
  const seen=new Set(),out=[],add=s=>{if(!s||!s.title)return;const k=songKey(s);if(seen.has(k))return;seen.add(k);out.push(s)};
  if(which==='pl'){for(const s of plSongs(plSource())){if(!kDlRep&&kKeys.has(songKey(s)))continue;add(s)}}
  else for(const id of Object.keys(songs)){if(!kDlRep&&kKeys.has(songKey(songs[id])))continue;add(songs[id])}
  return out;
}
function karaDlCounts(){
  const c=$('#k-dl-cat'),p=$('#k-dl-pl'),l=$('#k-dl-link'),r=$('#k-dl-rep');if(!c||!p)return;
  c.textContent='📋 Mon catalogue ('+karaDlSongs('cat').length+')';
  p.textContent='📋 Mes playlists ('+karaDlSongs('pl').length+')';
  if(l)l.setAttribute('aria-pressed',String(kDlLink));
  if(r)r.setAttribute('aria-pressed',String(kDlRep));
}
function karaDl(which){
  const list=karaDlSongs(which),msg=$('#k-dlmsg');if(!msg)return;
  if(!list.length){
    msg.textContent=which==='pl'
      ?'Aucune playlist choisie. Dans Tirage → 2 Les chansons → 🎵 Playlist, cochez une playlist Deezer.'
      :'Toutes les chansons du catalogue ont déjà leur musique sur cet appareil.';
    return;
  }
  const out={app:'ce-soir-je-chante',type:'a-telecharger',version:1,exported:new Date().toISOString(),dossier:'Musique',
    songs:list.map(s=>({title:String(s.title||''),artist:String(s.artist||''),url:kDlLink&&ytId(s.link)?String(s.link).trim():''}))};
  download('a-telecharger.json',JSON.stringify(out,null,1),'application/json');
  msg.textContent='Liste prête : '+list.length+' chanson'+(list.length>1?'s':'')+'. Le fichier a-telecharger.json est dans vos téléchargements : lancez « Telecharger mes musiques »'+(kDlRep?' avec l\'option -Refaire':'')+', puis choisissez le dossier Musique ci-dessous.';
}
// lecteur plein écran
async function openKara(id,o){
  o=o||{};const s=id&&songs[id]||o.song;if(!s)return;
  const k=songKey(s);let r=null;try{r=await KE.store.get(k)}catch(e){}
  if(!r){if(o.song)openPlayer(o.song,o.fromDraw);return}
  stopAudio();
  const box=$('#kara');box.hidden=false;keepAwake(true);
  kara={id,key:k,s:{title:s.title,artist:s.artist||''},rec:r,fromDraw:!!o.fromDraw,yt:o.song||{...s,id},sync:o.sync?{lines:KE.plainLines(r.text||KE.parseLRC(r.lrc).map(l=>l.x).join('\n')),taps:[]}:null,
    lines:KE.parseLRC(r.lrc),text:r.text?KE.plainLines(r.text):[],off:+r.off||0,pitch:0,speed:100,voice:1,busy:'',msg:'Chargement de la musique…',ready:false,idx:-2,seeking:false,pl:kPlayer||(kPlayer=new KE.Player())};
  renderKara();box.querySelector('[data-kclose]').focus({preventScroll:true});
  const me=kara;
  try{await me.pl.load(r.instru||r.audio,r.voix||null)}catch(e){if(kara===me){me.msg='Impossible de lire cette musique sur cet appareil.';renderKara()}return}
  if(kara!==me)return;
  me.ready=true;me.msg=me.sync?'Touchez « Ligne suivante » au moment où chaque ligne commence.':'';
  me.pl.onend=()=>{if(kara===me){if(me.sync&&me.sync.taps.length)karaSyncSave();renderKara()}};
  if(me.sync)me.pl.seek(0);
  me.pl.play();renderKara();karaLoop();
}
function closeKara(){const b=$('#kara');if(b.hidden)return;b.hidden=true;keepAwake(false);const k=kara;kara=null;clearTimeout(kTune);if(k&&k.pl)k.pl.close();if(k&&k.id&&!$('#sheet').hidden&&/^(song|kly)$/.test($('#sheet-box').dataset.kind))openSheet(k.id,true)}
let kTune=0;
function karaTune(){
  const k=kara;if(!k||!k.ready)return;clearTimeout(kTune);
  kTune=setTimeout(async()=>{
    if(kara!==k)return;
    k.busy='Préparation…';renderKara();
    const ok=await k.pl.setTune(k.pitch,k.speed/100,p=>{if(kara===k){k.busy='Préparation… '+Math.round(p*100)+' %';const e=$('#kara .k-busy');if(e)e.textContent=k.busy}});
    if(kara!==k||!ok)return;k.busy='';renderKara();
  },500);
}
function karaSyncSave(){
  const k=kara;if(!k||!k.sync)return;const sy=k.sync;
  const lines=sy.taps.map((t,i)=>({t,x:sy.lines[i]}));
  KE.store.get(k.key).then(r=>{if(!r)return;r.lrc=KE.toLRC(lines);r.text=sy.taps.length<sy.lines.length?sy.lines.join('\n'):'';r.off=0;return KE.store.put(r)}).catch(()=>{});
  k.lines=lines;k.off=0;k.text=[];k.sync=null;k.idx=-2;
  k.msg=lines.length+' ligne'+(lines.length>1?'s':'')+' calée'+(lines.length>1?'s':'')+(lines.length<sy.lines.length?' sur '+sy.lines.length:'')+'. Les paroles défilent maintenant toutes seules.';
}
// fin estimée d'une ligne (≈ 0,42 s par mot) ; après, pendant un passage instrumental, l'écran affiche ♪ et le compte à rebours
const kEnd=(cur,nx)=>{const lw=cur.w&&cur.w[cur.w.length-1];return Math.min(nx?nx.t:Infinity,lw?lw.t+Math.max(0.5,lw.x.length*0.1):cur.t+Math.max(1.2,cur.x.split(/\s+/).filter(Boolean).length*0.42+0.4))};
const kGap=(i,cur,nx,t)=>i<0||(cur&&!cur.x)||(cur&&nx&&t-kEnd(cur,nx)>2.5&&nx.t-t>1.5);
function karaLyricsHTML(k,t){
  if(k.sync){
    const sy=k.sync,i=sy.taps.length;
    return '<p class="k-prev">'+esc(sy.lines[i-1]||'')+'</p><p class="k-cur k-wait">'+(i<sy.lines.length?esc(sy.lines[i]):'C\'est fini !')+'</p><p class="k-next">'+esc(sy.lines[i+1]||'')+'</p>';
  }
  const L=k.lines;
  if(!L.length)return k.text.length?'<div class="k-static">'+k.text.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div>':'<p class="k-cur k-none">♪ Pas encore de paroles ♪</p><p class="k-next">Ajoutez-les avec « 📝 Paroles » dans la fiche.</p>';
  const i=KE.lineAt(L,t),cur=L[i],nx=L[i+1];
  // longue pause musicale : on montre ♪ puis le compte à rebours avant la ligne suivante
  const gap=kGap(i,cur,nx,t);
  return '<p class="k-prev">'+(i>0&&!gap?esc(L[i-1].x):'')+'</p>'
   +(gap?'<p class="k-cur k-gap">♪ <span class="k-dots"></span> ♪</p><p class="k-next">'+esc((nx||{}).x||'')+'</p>'
    :'<p class="k-cur">'+(cur.w?cur.w.map(w=>w.x):cur.x.split(/\s+/).filter(Boolean)).map(w=>'<span class="kw">'+esc(w)+'</span>').join(' ')+'</p><p class="k-next">'+esc((nx||{}).x||'')+'</p><p class="k-next2">'+esc((L[i+2]||{}).x||'')+'</p>');
}
function karaLoop(){
  const k=kara;if(!k)return;
  const t=k.pl.time(),lt=t+k.off,box=$('#kara');
  const L=k.lines,i=k.sync?-3-k.sync.taps.length:KE.lineAt(L,lt),cur=L[i],nx=L[i+1];
  const gap=!k.sync&&L.length&&kGap(i,cur,nx,lt);
  const key=i+(gap?'g':'');
  if(key!==k.idx){k.idx=key;box.querySelector('.k-lyrics').innerHTML=karaLyricsHTML(k,lt)}
  if(!k.sync&&L.length){
    const c=box.querySelector('.k-cur:not(.k-gap)');
    if(c&&cur&&cur.x){
      // le jaune avance mot par mot, dans l'ordre de lecture (rangée après rangée quand la ligne en prend plusieurs)
      const ws=c.querySelectorAll('.kw'),set=(w,v)=>{v=Math.max(0,Math.min(1,v)).toFixed(3);if(w.dataset.v!==v){w.dataset.v=v;w.style.setProperty('--w',v)}};
      if(cur.w&&cur.w.length===ws.length){
        // heure de chaque mot connue (LRCLIB mot par mot, ou mots entendus par l'IA) : le jaune suit la voix
        const e0=kEnd(cur,nx);
        ws.forEach((w,k)=>{const a=cur.w[k].t,b=k+1<cur.w.length?cur.w[k+1].t:e0,d=Math.min(Math.max(.12,b-a),2);set(w,(lt-a)/d)});
      }else{
        const p=Math.max(0,Math.min(1,(lt-cur.t)/Math.max(.5,kEnd(cur,nx)-cur.t)));
        let tot=0;ws.forEach(w=>{tot+=w.textContent.length+1});let left=p*tot;
        ws.forEach(w=>{const n=w.textContent.length+1;set(w,left/n);left-=n});
      }
    }
    const d=box.querySelector('.k-dots');if(d&&nx){const w=nx.t-lt;d.textContent=w<=3.2?'●'.repeat(Math.max(1,Math.ceil(w))):'…'}
  }
  const sk=box.querySelector('.k-seek'),dur=k.pl.duration();
  if(sk&&!k.seeking){sk.max=Math.max(1,Math.round(dur));sk.value=Math.round(t);sk.style.setProperty('--p',dur?(t/dur*100).toFixed(1)+'%':'0%')}
  const tm=box.querySelector('.k-time');if(tm)tm.textContent=kTime(t)+' / '+kTime(dur);
  const pb=box.querySelector('[data-kc="play"]');if(pb){const on=k.pl.playing;if(pb.dataset.on!==String(on)){pb.dataset.on=on;pb.textContent=on?'❚❚':'▶';pb.setAttribute('aria-label',on?'Pause':'Lecture')}}
  requestAnimationFrame(karaLoop);
}
function renderKara(){
  const k=kara,box=$('#kara');if(!k||box.hidden)return;
  const c=k.fromDraw&&party&&party.cur,p=c&&party.people.find(x=>x.id===c.p),many=party&&party.people.length>1;
  const who=p&&many?'<p class="pl-who">'+avatarHTML(personOf(p),'av-mini')+'<span>'+singerLine(p)+'</span></p>':'<p class="pl-who"><span>🎤 '+(k.sync?'Calage des paroles':k.fromDraw?'À vous de chanter&#8239;!':'Karaoké maison')+'</span></p>';
  box.querySelector('.pl-title').innerHTML=who+'<h2 id="k-h">'+esc(k.s.title)+'</h2><p class="pl-art">'+esc(k.s.artist||'Artiste inconnu')+'</p>';
  k.idx=-2;box.querySelector('.k-lyrics').innerHTML=k.ready?karaLyricsHTML(k,k.pl.time()+k.off):'<p class="k-cur k-none">♪</p>';
  box.querySelector('.k-bar').hidden=!k.ready;
  const seg=(v,lab)=>'<button type="button" data-kvoice="'+v+'" aria-pressed="'+(k.voice===v)+'">'+lab+'</button>';
  box.querySelector('.k-body').innerHTML=
    '<p class="msg" role="status">'+esc(k.msg)+'</p>'
    +(!k.ready?'':k.sync?'<button class="btn pl-done" type="button" data-ktap'+(k.sync.taps.length>=k.sync.lines.length?' disabled':'')+'>⏎ Ligne suivante</button><div class="row2"><button class="btn" type="button" data-kundo'+(k.sync.taps.length?'':' disabled')+'>↶ Annuler la dernière</button><button class="btn" type="button" data-kfin>Terminer et enregistrer</button></div><p class="k-hint">Ligne '+Math.min(k.sync.taps.length+1,k.sync.lines.length)+' sur '+k.sync.lines.length+'. Touchez juste au moment où la ligne commence (ou la touche Entrée).</p>'
    :(k.fromDraw?'<button class="btn pl-done" type="button" data-kdone>'+IC.check+(many?'Chanté ! Au suivant':'J\'ai chanté')+'</button>':'')
     +'<div class="k-opts">'
     +'<div class="k-opt"><span class="k-lab">Voix</span><div class="k-seg">'+seg(1,'Avec')+seg(0.35,'Guide')+seg(0,'Sans')+'</div></div>'
     +'<div class="k-opt"><span class="k-lab">Tonalité</span><div class="k-step"><button type="button" data-kpitch="-1" aria-label="Plus grave"'+(k.pitch<=-6?' disabled':'')+'>−</button><b>'+(k.pitch>0?'+':'')+k.pitch+'</b><button type="button" data-kpitch="1" aria-label="Plus aigu"'+(k.pitch>=6?' disabled':'')+'>+</button></div></div>'
     +'<div class="k-opt"><span class="k-lab">Vitesse</span><div class="k-step"><button type="button" data-kspeed="-5" aria-label="Plus lent"'+(k.speed<=70?' disabled':'')+'>−</button><b>'+k.speed+' %</b><button type="button" data-kspeed="5" aria-label="Plus rapide"'+(k.speed>=130?' disabled':'')+'>+</button></div></div>'
     +(k.lines.length?'<div class="k-opt"><span class="k-lab">Paroles</span><div class="k-step"><button type="button" data-koff="-0.25" aria-label="Paroles plus tard">−</button><b>'+(k.off>0?'+':'')+k.off.toFixed(2).replace('.',',')+' s</b><button type="button" data-koff="0.25" aria-label="Paroles plus tôt">+</button></div></div>':'')
     +'</div>'
     +'<p class="k-busy" role="status">'+esc(k.busy)+'</p>'
     +(k.pl.stems&&k.voice<1?'<p class="k-hint">🤖 Voix séparée par l\'IA.</p>':k.pl.mono&&k.voice<1?'<p class="k-hint">Ce fichier est en mono : la voix ne peut pas être retirée. Utilisez « Séparer la voix avec l\'IA » dans la fiche.</p>':k.voice<1?'<p class="k-hint">Méthode rapide : la voix au centre est retirée, avec parfois un peu d\'instruments.</p>':'')
     +'<div class="row2">'+(k.id?'<button class="btn ghost" type="button" data-kresync>⏱ Recaler les paroles</button>':'')+'<button class="btn ghost" type="button" data-kyt>'+IC.yt+'Vidéo YouTube</button></div>');
}
$('#kara').addEventListener('click',e=>{
  const t=e.target.closest('button');const k=kara;if(!t||!k)return;
  if(t.hasAttribute('data-kclose'))closeKara();
  else if(!k.ready)return;
  else if(t.dataset.kc){const c=t.dataset.kc;if(c==='play')k.pl.toggle();else if(c==='back')k.pl.seek(k.pl.time()-10);else if(c==='fwd')k.pl.seek(k.pl.time()+10);else if(c==='restart')k.pl.seek(0)}
  else if(t.dataset.kvoice){k.voice=+t.dataset.kvoice;k.pl.setVoice(k.voice);renderKara()}
  else if(t.dataset.kpitch){k.pitch=Math.max(-6,Math.min(6,k.pitch+ +t.dataset.kpitch));renderKara();karaTune()}
  else if(t.dataset.kspeed){k.speed=Math.max(70,Math.min(130,k.speed+ +t.dataset.kspeed));renderKara();karaTune()}
  else if(t.dataset.koff){k.off=Math.round((k.off+ +t.dataset.koff)*100)/100;const o=k.off;KE.store.get(k.key).then(r=>{if(r){r.off=o;return KE.store.put(r)}}).catch(()=>{});renderKara()}
  else if(t.hasAttribute('data-ktap')&&k.sync){const sy=k.sync;if(sy.taps.length<sy.lines.length){sy.taps.push(Math.max(0,k.pl.time()-0.2));if(!k.pl.playing)k.pl.play();if(sy.taps.length===sy.lines.length){karaSyncSave()}renderKara()}}
  else if(t.hasAttribute('data-kundo')&&k.sync){const v=k.sync.taps.pop();k.pl.seek(Math.max(0,(v||0)-3));renderKara()}
  else if(t.hasAttribute('data-kfin')&&k.sync){if(k.sync.taps.length)karaSyncSave();else{k.sync=null;k.msg=''}renderKara()}
  else if(t.hasAttribute('data-kresync')){const id=k.id;closeKara();openKara(id,{sync:true})}
  else if(t.hasAttribute('data-kyt')){const s=k.yt,fd=k.fromDraw;closeKara();openPlayer(s,fd)}
  else if(t.hasAttribute('data-kdone')){closeKara();const b=$('#screen [data-pdone]');if(b)b.click()}
});
{const sk=$('#kara .k-seek');
sk.addEventListener('input',()=>{if(kara){kara.seeking=true;sk.style.setProperty('--p',(sk.value/Math.max(1,sk.max)*100).toFixed(1)+'%')}});
sk.addEventListener('change',()=>{if(kara){kara.seeking=false;kara.pl.seek(+sk.value)}});}
document.addEventListener('keydown',e=>{
  if($('#kara').hidden||!kara)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeKara();return}
  const tag=(e.target.tagName||'');if(/INPUT|TEXTAREA/.test(tag)&&e.target.type!=='range')return;
  if(kara.sync&&(e.key==='Enter'||e.key===' ')&&!(e.target.closest&&e.target.closest('button:not([data-ktap])'))){e.preventDefault();const b=$('#kara [data-ktap]');if(b&&!b.disabled)b.click()}
  else if(!kara.sync&&e.key===' '&&!(e.target.closest&&e.target.closest('button'))&&kara.ready){e.preventDefault();kara.pl.toggle()}
},true);
$('#sheet').addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='k-file'&&t.files&&t.files[0])karaAddFile(t.dataset.id,t.files[0]);
  else if(t.id==='k-lrc'&&t.files&&t.files[0]){const f=t.files[0];if(f.size>200000){$('#k-msg').textContent='Fichier trop gros pour des paroles.';return}f.text().then(x=>{$('#k-text').value=x;$('#k-msg').textContent=KE.hasTimes(x)?KE.parseLRC(x).length+' lignes calées trouvées. Touchez « Enregistrer ».':'Pas d\'horodatage dans ce fichier : enregistrez puis « Caler en écoutant ».'})}
});
$('#sheet').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t||!kOk())return;
  const kind=$('#sheet-box').dataset.kind;
  if(t.dataset.kopen)openKara(t.dataset.kopen);
  else if(t.dataset.ksep)karaSep(t.dataset.ksep);
  else if(t.dataset.kredo)karaRedo(t.dataset.kredo);
  else if(t.dataset.ksepcyc)karaSepCycle();
  else if(t.dataset.klyr){kDel='';openLyrics(t.dataset.klyr)}
  else if(t.dataset.kdel){const id=t.dataset.kdel;if(kDel!==id){kDel=id;openSheet(id,true);return}kDel='';const k=songKey(songs[id]);try{await KE.store.del(k)}catch(x){}kKeys.delete(k);render();openSheet(id,true);const m=$('#s-msg');if(m)m.textContent='Musique retirée de cet appareil.'}
  else if(kind==='kly'&&t.dataset.kback)openSheet(t.dataset.kback,true);
  else if(kind==='kly'&&t.dataset.kauto&&!kAuto)karaAuto(t.dataset.kauto);
  else if(kind==='kly'&&t.dataset.klrclib&&!kAuto)karaLrclib(t.dataset.klrclib);
  else if(kind==='kly'&&t.dataset.kreport){let r=null;try{r=await KE.store.get(songKey(songs[t.dataset.kreport]))}catch(x){}const txt=r&&r.report||'';let ok=false;try{await navigator.clipboard.writeText(txt);ok=true}catch(x){}
    if(!ok){const a=$('#k-text');if(a){a.value=txt;a.select()}}$('#k-msg').textContent=ok?'Rapport copié : collez-le dans la conversation avec Claude.':'Copie impossible : le rapport est dans la zone de texte, copiez-le à la main (puis ne l\'enregistrez pas).'}
  else if(kind==='kly'&&(t.dataset.ksavel||t.dataset.ksync)){
    const id=t.dataset.ksavel||t.dataset.ksync,txt=$('#k-text').value;let r=null;
    try{r=await karaSaveText(id,txt)}catch(x){}
    if(!r){$('#k-msg').textContent='Enregistrement impossible sur cet appareil.';return}
    if(t.dataset.ksync){if(!KE.plainLines(txt).length){$('#k-msg').textContent='Collez d\'abord les paroles.';return}openKara(id,{sync:true})}
    else{const n=r.lrc?KE.parseLRC(r.lrc).filter(l=>l.x).length:0;openLyrics(id,n?'Enregistré : '+n+' lignes calées.':'Enregistré. Touchez « Caler en écoutant » pour les faire défiler en rythme.')}
  }
});
kLoadKeys();
{const d=$('#k-dir');if(d){if(!kOk()||kTv())$('#kara-panel').hidden=true;d.addEventListener('change',()=>{if(d.files&&d.files.length)karaFolder(d.files,kDlRep);d.value=''})}}
{const b=$('#k-stop');if(b)b.addEventListener('click',()=>{if(kPrepPaused)karaPrepGo();else karaPrepStop()})}
{const w=$('#k-wipe');if(w)w.addEventListener('click',karaWipe)}
{const c=$('#k-dl-cat'),p=$('#k-dl-pl'),l=$('#k-dl-link'),r=$('#k-dl-rep');
  if(c)c.addEventListener('click',()=>karaDl('cat'));
  if(p)p.addEventListener('click',()=>karaDl('pl'));
  if(l)l.addEventListener('click',()=>{kDlLink=!kDlLink;l.setAttribute('aria-pressed',String(kDlLink));try{localStorage.setItem('karaoke-dl-links',kDlLink?'1':'0')}catch(e){}});
  if(r)r.addEventListener('click',()=>{kDlRep=!kDlRep;r.setAttribute('aria-pressed',String(kDlRep));try{localStorage.setItem('karaoke-dl-replace',kDlRep?'1':'0')}catch(e){}karaDlCounts()});
  karaDlCounts();}

/* démarrage */
loadLocal();
for(let pass=0;pass<2;pass++)for(const id of Object.keys(songs))songs[id]=withLang(id,pass?{...songs[id],...(songs[id].langAuto&&!songs[id].lang?{lang:''}:{})}:songs[id]);
saveLocal();render();
showSync();
for(const id of Object.keys(songs)){if(songs[id].mood==='triste')songs[id]={...songs[id],mood:'doux'};songs[id]=withMood(songs[id])}saveLocal();render();renderSugg();
$('#cls-go').addEventListener('click',()=>{clsSkip=new Set();openClassify()});
$('#cls-auto').addEventListener('click',proposeAllMoods);
$('#reclass').addEventListener('click',reclassifyAll);
loadQ();showQueue();if(pendingList().length)runQueue();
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
  const t=stripVersions(title.split('|')[0]).replace(/["“”«»]/g,'').replace(/\s+/g,' ').trim(),parts=t.split(/\s+[-–—]\s+/),ch=norm(ytChannelArtist(channel));
  if(parts.length>=2){const a=parts[0].trim(),b=parts.slice(1).join(' - ').trim(),na=norm(a),nb=norm(b);
    if(ch&&nb&&(ch.includes(nb)||nb.includes(ch))&&!(na&&(ch.includes(na)||na.includes(ch))))return{title:a,artist:b};
    return{title:b,artist:a}}
  return{title:t,artist:ytChannelArtist(channel)};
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
  return({'auth/popup-blocked':'Le navigateur a bloqué la fenêtre Google : touchez encore une fois le bouton.',
    'auth/unauthorized-domain':'Cette adresse n\'est pas autorisée par Firebase (domaines autorisés) : '+location.hostname+'.',
    'auth/network-request-failed':'Pas de connexion Internet pour l\'instant.','yt/network':'Pas de connexion à YouTube pour l\'instant.',
    'yt/no-token':'Google n\'a pas donné l\'accès à YouTube. Réessayez et cochez l\'accès à YouTube si Google le demande.',
    'yt/expired':'L\'accès à YouTube a expiré : touchez encore une fois le bouton.',
    'yt/insufficientPermissions':'Google n\'a pas donné l\'accès à YouTube. Réessayez et cochez l\'accès à YouTube si Google le demande.',
    'yt/ACCESS_TOKEN_SCOPE_INSUFFICIENT':'Google n\'a pas donné l\'accès à YouTube. Réessayez et cochez l\'accès à YouTube si Google le demande.',
    'yt/youtubeSignupRequired':'Ce compte Google n\'a pas encore de chaîne YouTube, donc pas de playlist.','yt/channelNotFound':'Ce compte Google n\'a pas encore de chaîne YouTube, donc pas de playlist.',
    'yt/quotaExceeded':'YouTube a atteint sa limite du jour pour l\'appli. Réessayez demain.',
    'yt/accessNotConfigured':'L\'accès à YouTube n\'est pas activé dans le projet Google de l\'appli.'})[c]||'YouTube n\'a pas répondu ('+c.replace(/^(yt|auth)\//,'')+'). Réessayez dans un instant.';
}
async function openYtPlaylists(){
  if(ytImpBusy)return;ytImpBusy=true;const msg=$('#imp-msg'),b=$('#imp-yt');b.disabled=true;msg.textContent='Connexion à Google…';
  try{
    const list=[];
    try{const ch=await ytApi('channels?part=contentDetails&mine=true'),lk=ch.items&&ch.items[0]&&ch.items[0].contentDetails&&ch.items[0].contentDetails.relatedPlaylists&&ch.items[0].contentDetails.relatedPlaylists.likes;
      if(lk)list.push({id:lk,name:'👍 Vidéos que j\'aime',n:null,img:''})}catch(e){if(/^yt\/(network|expired|no-token|quotaExceeded|accessNotConfigured|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT)$|^auth\//.test(String(e.code))||/cancel|annul|dismiss/i.test(String(e.code)+String(e.message)))throw e}
    msg.textContent='Lecture de vos playlists…';let page='';
    for(let i=0;i<4;i++){const j=await ytApi('playlists?part=snippet,contentDetails&mine=true&maxResults=50'+(page?'&pageToken='+encodeURIComponent(page):''));
      for(const p of j.items||[]){const th=p.snippet&&p.snippet.thumbnails||{},u=(th.medium||th.default||{}).url||'';
        list.push({id:String(p.id),name:String(p.snippet&&p.snippet.title||'Playlist'),n:p.contentDetails?+p.contentDetails.itemCount||0:null,img:/^https:\/\/i\.ytimg\.com\//.test(u)?u:''})}
      page=j.nextPageToken;if(!page)break}
    ytPls=list;msg.textContent='';renderYtSheet(list.length?'Touchez une playlist pour ajouter ses chansons à votre catalogue.':'Aucune playlist trouvée sur ce compte YouTube.');
  }catch(e){msg.textContent=ytImpMsg(e)}
  finally{ytImpBusy=false;b.disabled=false}
}
function renderYtSheet(note){
  const box=$('#sheet-box');box.dataset.kind='ytpl';
  box.innerHTML='<div class="grab" aria-hidden="true"></div><div class="shead2"><h2 id="s-title">Mes playlists YouTube</h2><button class="iconbtn" type="button" data-close aria-label="Fermer">'+IC.x+'</button></div>'
   +'<p class="msg" id="ytp-msg" role="status">'+esc(note||'')+'</p><div class="dzlist">'
   +(ytPls||[]).map((p,i)=>'<button class="dzrow" type="button" data-ytimp="'+i+'"'+(p.done?' aria-pressed="true"':'')+'><span class="pic" aria-hidden="true"><b>'+initial(p.name.replace(/^👍\s*/,''))+'</b>'+(p.img?'<img alt="" loading="lazy" src="'+esc(p.img)+'">':'')+'</span><span><span class="t">'+esc(p.name)+'</span><span class="a">'+(p.done?esc(p.done):p.n===null?'Playlist':p.n+' vidéo'+(p.n>1?'s':''))+'</span></span><span class="ok" aria-hidden="true">'+(p.done?'✓':'')+'</span></button>').join('')
   +'</div><p class="hint">L\'appli lit seulement vos playlists, elle ne change rien sur YouTube. Les vidéos privées ou supprimées sont ignorées.</p>';
  $('#sheet').hidden=false;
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
  const p=ytPls&&ytPls[i];if(!p||ytImpBusy)return;ytImpBusy=true;const m=()=>$('#ytp-msg');
  const say=t=>{if(m())m().textContent=t};
  try{
    const {n,text}=await ytImportList(p,say),t=text[0].toUpperCase()+text.slice(1);
    p.done=t;$('#imp-msg').textContent='Playlist « '+p.name+' » : '+text+(n?' Les pochettes et les années arrivent petit à petit.':'');
    if($('#sheet-box').dataset.kind==='ytpl'&&!$('#sheet').hidden)renderYtSheet('« '+p.name+' » : '+text);
  }catch(e){say(ytImpMsg(e))}
  finally{ytImpBusy=false}
}
/* playlists déjà importées (sur cet appareil) : « 🔄 Mettre à jour » relit la playlist et n'ajoute que les nouvelles chansons */
let ytSaved=[];
try{const v=JSON.parse(localStorage.getItem('karaoke-ytpl')||'[]');if(Array.isArray(v))ytSaved=v.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string')}catch(e){}
function saveYtSaved(){try{localStorage.setItem('karaoke-ytpl',JSON.stringify(ytSaved))}catch(e){}}
const frDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.slice(8,10)+'/'+d.slice(5,7):'';
function renderYtSaved(){
  const box=$('#yt-saved');if(!box)return;box.hidden=!ytSaved.length||$('#imp-yt').hidden;
  box.innerHTML=ytSaved.length?'<p class="hint">Playlists importées : touchez 🔄 pour ajouter les nouvelles chansons.</p><ul class="ytsaved">'
   +ytSaved.map((p,i)=>'<li><span><b>'+esc(p.name)+'</b><small>'+(p.at?'mise à jour le '+frDate(p.at):'')+'</small></span><button class="btn" type="button" data-ytup="'+i+'" aria-label="Mettre à jour '+esc(p.name)+'">🔄 Mettre à jour</button><button class="iconbtn" type="button" data-ytforget="'+i+'" aria-label="Oublier '+esc(p.name)+'">'+IC.x+'</button></li>').join('')+'</ul>'
   +(ytSaved.length>1?'<button class="btn main" type="button" data-ytup="all" style="justify-self:start">🔄 Tout mettre à jour</button>':''):'';
}
async function ytUpdate(which){
  if(ytImpBusy)return;const list=which==='all'?ytSaved.slice():[ytSaved[+which]].filter(Boolean);if(!list.length)return;
  ytImpBusy=true;const msg=$('#imp-msg'),say=t=>{msg.textContent=t};const btns=[...document.querySelectorAll('#yt-saved button,#imp-yt')];btns.forEach(b=>b.disabled=true);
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
  else if(t.dataset.ytforget&&!ytImpBusy){ytSaved.splice(+t.dataset.ytforget,1);saveYtSaved();renderYtSaved()}});
$('#imp-yt').addEventListener('click',openYtPlaylists);
$('#sheet').addEventListener('click',e=>{const t=e.target.closest('[data-ytimp]');if(t&&$('#sheet-box').dataset.kind==='ytpl')importYtPlaylist(+t.dataset.ytimp)});
if(!(TEST&&typeof TEST.ytToken==='string')&&(/KararouletteApp/.test(navigator.userAgent)?!nativeGoogle():!canSync)){$('#imp-yt').hidden=true;$('#imp-yt-hint').hidden=true}
renderYtSaved();

// --- Appli Android (téléphone / Android TV) : le site est affiché dans l'enveloppe « KararouletteApp » ---
{const app=/KararouletteApp/.test(navigator.userAgent)||document.documentElement.classList.contains('tv');let tvBack=null,tvAux=null;
if(app){
  // Android TV : pas d'écran tactile -> grand halo de sélection autour de ce que la télécommande vise
  if(navigator.maxTouchPoints===0&&Math.min(screen.width,screen.height)>=500)document.documentElement.classList.add('tv');
  // à la télé, le focus de la télécommande doit tomber tout de suite sur le bouton principal (Tirer au sort, puis Lancer la vidéo)
  if(document.documentElement.classList.contains('tv')){
    const fo=()=>{
      const a=document.activeElement;if(a&&a!==document.body)return;
      if(!$('#player').hidden||!$('#kara').hidden||!$('#sheet').hidden||$('#v-tirage').hidden)return;
      const b=$('#screen #spot:not([disabled])')||$('#screen [data-kdraw]')||$('#screen [data-ytdraw]');if(b)b.focus();
    };
    new MutationObserver(fo).observe($('#screen'),{childList:true});setTimeout(fo,600);
    // réglages du tirage : rangés dans un panneau (bouton « ⚙ Réglages du tirage »), l'écran de tirage reste simple
    const V=$('#v-tirage'),optsOpen=()=>V.classList.contains('opts');
    const opts=on=>{
      V.classList.toggle('opts',on);
      ['#screen','#tv-opts','header.top'].forEach(q=>{const e=document.querySelector(q);if(e)e.inert=on});   // derrière le panneau, rien ne prend le focus
      if(on){const b=[...V.querySelectorAll('.draw>.filters button')].find(x=>x.id!=='tv-close'&&x.offsetParent!==null);if(b)b.focus({preventScroll:true})}
      else{const b=$('#screen #spot:not([disabled])')||$('#screen [data-kdraw]')||$('#screen [data-ytdraw]')||$('#tv-opts');if(b)b.focus({preventScroll:true})}
    };
    $('#tv-opts').addEventListener('click',()=>opts(true));$('#tv-close').addEventListener('click',()=>opts(false));
    tvAux=()=>{if(!$('#sheet').hidden)return false;if(optsOpen()){opts(false);return true}return false};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&optsOpen()&&$('#sheet').hidden&&$('#player').hidden&&!askNo){e.preventDefault();opts(false)}});
    // catalogue : ◀ ▶ sautent à la lettre précédente / suivante (tri par titre ou artiste)
    const letterOf=c=>{const t=c.querySelector($('#c-sort').value==='artist'?'.a':'.t');const ch=((t&&t.textContent)||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').charAt(0).toUpperCase();return /[A-Z]/.test(ch)?ch:'#'};
    let lt=null;
    const badge=l=>{let d=$('#tv-letter');if(!d){d=document.createElement('div');d.id='tv-letter';document.body.appendChild(d)}d.textContent=l;clearTimeout(lt);lt=setTimeout(()=>{const x=$('#tv-letter');if(x)x.remove()},900)};
    document.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      const a=document.activeElement;if(!a||!a.classList||!a.classList.contains('card')||!a.closest('#list'))return;
      if(!['title','artist'].includes($('#c-sort').value))return;
      const cards=[...document.querySelectorAll('#list .card')],i=cards.indexOf(a);if(i<0)return;
      const cur=letterOf(a);let j=i;
      if(e.key==='ArrowRight'){while(j<cards.length&&letterOf(cards[j])===cur)j++;if(j>=cards.length)return}
      else if(i>0&&letterOf(cards[i-1])===cur){while(j>0&&letterOf(cards[j-1])===cur)j--}
      else{if(i===0)return;const pl=letterOf(cards[i-1]);j=i-1;while(j>0&&letterOf(cards[j-1])===pl)j--}
      e.preventDefault();cards[j].focus();cards[j].scrollIntoView({block:'center'});badge(letterOf(cards[j]));
    },true);
    // champs de saisie : fermés tant qu'on n'appuie pas sur OK, pour que le clavier ne surgisse pas en passant dessus avec les flèches
    const TXT='input:not([type]),input[type=text],input[type=search],input[type=url],input[type=email],input[type=password],input[type=number],textarea';
    const lock=()=>{
      document.querySelectorAll(TXT).forEach(e=>{if(!e.dataset.tvl){e.dataset.tvl='1';e.readOnly=true}});
      document.querySelectorAll('.favb:not([inert])').forEach(b=>{b.inert=true}); // le ♥ ne prend pas le focus : une seule étape par chanson
    };
    const openIn=e=>{const t=e.target.closest&&e.target.closest(TXT);if(!t||!t.readOnly)return false;t.readOnly=false;t._tvo=true;t.blur();t.focus();t._tvo=false;return true};
    document.addEventListener('click',openIn,true);
    document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.keyCode===23)&&openIn(e))e.preventDefault()},true);
    document.addEventListener('focusout',e=>{const t=e.target;if(t&&t.matches&&t.matches(TXT)&&t.dataset.tvl&&!t._tvo)t.readOnly=true},true);
    new MutationObserver(lock).observe(document.body,{childList:true,subtree:true});lock();
    // lecteur : la vidéo prend tout l'écran ; titre, commandes et boutons sont dans un menu que la télécommande fait apparaître
    const P=$('#player');P.tabIndex=-1;let mt=null,mvid=null;
    const menuOn=()=>P.classList.contains('menu');
    const menu=(on,focus)=>{
      P.classList.toggle('menu',on);clearTimeout(mt);
      if(on){
        if(focus){const b=[...P.querySelectorAll('.pl-play,.pl-done,.pl-toggle,.pl-body button,.pl-body input')].find(x=>x.offsetParent!==null);if(b)b.focus({preventScroll:true})}
        mt=setTimeout(()=>{if(yt&&yt.vid&&!yt.more)menu(false)},12000);
      }else{const a=document.activeElement;if(a&&P.contains(a)&&a!==P)a.blur();try{P.focus({preventScroll:true})}catch(e){}}
    };
    // sur la télé, la barre d'avancement ne prend pas le focus (les flèches servent à naviguer entre les boutons)
    new MutationObserver(()=>{
      if(P.hidden){mvid=null;P.classList.remove('menu');clearTimeout(mt);return}
      P.querySelectorAll('.pl-seek').forEach(e=>{e.tabIndex=-1});
      if(!yt)return;
      if(!yt.vid){if(!menuOn())menu(true,true);return}      // pas de vidéo : le menu reste ouvert (coller un lien, choisir une vidéo)
      if(mvid!==ytShown){mvid=ytShown;menu(true,false)}      // nouvelle vidéo : titre et boutons visibles quelques secondes
    }).observe(P,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    document.addEventListener('keydown',e=>{
      if(P.hidden||!yt||!yt.vid)return;
      if(e.key==='Escape')return;
      // touches multimédia de la télécommande (si elle en a) : lecture/pause et ±10 s sans ouvrir le menu
      const mk={MediaPlayPause:'play',MediaPlay:'play',MediaPause:'play',MediaFastForward:'fwd',MediaTrackNext:'fwd',MediaRewind:'back',MediaTrackPrevious:'back'}[e.key];
      if(mk){e.preventDefault();ytControl(mk);return}
      if(!menuOn()){e.preventDefault();e.stopPropagation();menu(true,true)}   // menu caché : n'importe quelle touche l'ouvre
      else if(!yt.more){menu(true,false)}                                      // menu ouvert : on repousse la fermeture automatique
    },true);
    // bouton « retour » : d'abord la liste des vidéos, puis le menu, puis le lecteur
    tvBack=()=>{
      if(!yt)return false;
      if(yt.more){yt.more=false;renderPlayer();return true}
      if(yt.vid&&menuOn()){menu(false);return true}
      closePlayer();return true;
    };
  }
  // Google refuse la connexion dans une appli intégrée : on garde e-mail + mot de passe
  // si la connexion Google native n'est pas disponible, on garde seulement e-mail + mot de passe
  const g=$('#acc-google');if(g&&!nativeGoogle()){g.hidden=true;const n=document.createElement('p');n.className='hint';n.textContent='Dans l\'appli, connectez-vous avec votre e-mail et votre mot de passe.';g.after(n)}
  // Bouton « retour » du téléphone / de la télécommande : ferme ce qui est ouvert, puis revient au tirage, puis quitte
  const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(A&&A.addListener)A.addListener('appStateChange',st=>{if(st&&st.isActive===false)partyReset()});
  if(A)A.addListener('backButton',()=>{
    if(askNo)askNo();
    else if(!$('#kara').hidden)closeKara();
    else if(!$('#player').hidden){if(tvBack)tvBack();else closePlayer()}
    else if(!$('#sheet').hidden)closeSheet();
    else if(tvAux&&tvAux()){}
    else if($('#v-tirage').hidden)setView('tirage');
    else{partyReset();A.exitApp()}
  });
}}

// --- Aperçu : une adresse Netlify autre que la vraie (karandomizer.netlify.app) est une version d'essai, jamais publiée ---
{const PROD='karandomizer.netlify.app',h=location.hostname,essai=/\.netlify\.app$/.test(h)&&h!==PROD;
const bar=$('#preview-bar');
if(bar&&essai){bar.hidden=false;bar.querySelector('a').href='https://'+PROD+(document.documentElement.classList.contains('tv')?'/?tv=1':'/')}
// dans Réglages : ouvrir l'aperçu d'une demande de fusion (numéro) ; sur la télé, le retour se fait par le bandeau
const pv=$('#pv-open'),pn=$('#pv-num');
if(pv&&pn){
  let n='';try{n=localStorage.getItem('karaoke-preview')||''}catch(e){}
  pn.value=n||'8';
  pv.addEventListener('click',()=>{const v=(pn.value||'').replace(/\D/g,'');if(!v)return;try{localStorage.setItem('karaoke-preview',v)}catch(e){}
    location.href='https://deploy-preview-'+v+'--karandomizer.netlify.app/'+(document.documentElement.classList.contains('tv')?'?tv=1':'')});
}}
}