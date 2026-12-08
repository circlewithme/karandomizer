// PROTOTYPE JETABLE (issue #17) : ne pas fusionner dans main.
(function(){
'use strict';

var stage=document.getElementById('stage');
var statusEl=document.getElementById('status');

function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

/* ---------- données fausses ---------- */
var MOODS={festif:['🕺','Ça danse'],energie:['🎸','Ça envoie'],doux:['💔','Émotion']};
var SORTS=[
  {k:'title',l:'Titre A→Z'},
  {k:'artist',l:'Artiste A→Z'},
  {k:'recent',l:'Ajoutées récemment'},
  {k:'sung',l:'Les plus chantées'}
];

var SONGS=[
  {id:'s01',t:'Africa',a:'Toto',y:1982,m:'festif',d:2,added:1,sung:7,c:['#1f7a63','#4fbf9a']},
  {id:'s02',t:'Bohemian Rhapsody',a:'Queen',y:1975,m:'festif',d:2,added:2,sung:9,c:['#7b2d8e','#d4145a']},
  {id:'s03',t:'Ces gens-là',a:'Jacques Brel',y:1966,m:'doux',d:3,added:3,sung:2,c:['#5a3a2a','#b07a4a']},
  {id:'s04',t:'Clandestino',a:'Manu Chao',y:1998,m:'festif',d:2,added:4,sung:1,c:['#2c6b8a','#57b0cc']},
  {id:'s05',t:'Désenchantée',a:'Mylène Farmer',y:1991,m:'energie',d:2,added:5,sung:5,c:['#3a3f8f','#7a5ad6']},
  {id:'s06',t:"Don't Stop Me Now",a:'Queen',y:1978,m:'festif',d:3,added:6,sung:4,c:['#8a2c5e','#e0527a']},
  {id:'s07',t:'Formidable',a:'Stromae',y:2013,m:'energie',d:2,added:7,sung:3,c:['#4a4a4a','#9a9a9a']},
  {id:'s08',t:'La Bohème',a:'Charles Aznavour',y:1965,m:'doux',d:2,added:8,sung:6,c:['#6b4a2c','#c99a5a']},
  {id:'s09',t:'Les Lacs du Connemara',a:'Michel Sardou',y:1981,m:'festif',d:2,added:9,sung:8,c:['#2c5a3a','#69b07a']},
  {id:'s10',t:'Mistral gagnant',a:'Renaud',y:1985,m:'doux',d:2,added:10,sung:5,c:['#7a5a2c','#d6b06a']},
  {id:'s11',t:'Ne me quitte pas',a:'Jacques Brel',y:1959,m:'doux',d:3,added:11,sung:2,c:['#4a2c5a','#8a5aa8']},
  {id:'s12',t:'Papaoutai',a:'Stromae',y:2013,m:'energie',d:2,added:12,sung:4,c:['#8a3a2c','#d6725a']},
  {id:'s13',t:'Sarà perché ti amo',a:'Ricchi e Poveri',y:1981,m:'festif',d:1,added:13,sung:3,c:['#2c6b8a','#7ad0e0']},
  {id:'s14',t:'Tous les mêmes',a:'Stromae',y:2013,m:'energie',d:2,added:14,sung:1,c:['#5a2c6b','#a86ac0']},
  {id:'s15',t:'Zorro est arrivé',a:'Henri Salvador',y:1964,m:'festif',d:1,added:15,sung:2,c:['#8a6a2c','#e0c05a']}
];

var RESULTS=[
  {t:'Bohemian Rhapsody',a:'Queen',y:1975,m:'festif',d:2,c:['#7b2d8e','#d4145a']},
  {t:'Africa',a:'Toto',y:1982,m:'festif',d:2,c:['#1f7a63','#4fbf9a']},
  {t:'Désenchantée',a:'Mylène Farmer',y:1991,m:'energie',d:2,c:['#3a3f8f','#7a5ad6']}
];

var ADD_RESULTS=[
  {t:'Bohemian Rhapsody',a:'Queen',y:1975,c:['#7b2d8e','#d4145a']},
  {t:'Bohemian Rhapsody (Karaoké)',a:'Karaoké Playback Français',y:2011,c:['#8a2c5e','#e0527a']},
  {t:'Bohemian Rhapsody',a:'Panic! At The Disco',y:2018,c:['#3a3f8f','#7a5ad6']}
];

var IDEAS=[
  {t:'Dancing Queen',a:'ABBA',y:1976,c:['#2c6b8a','#7ad0e0']},
  {t:"L'Aziza",a:'Daniel Balavoine',y:1985,c:['#8a6a2c','#e0c05a']},
  {t:'Shallow',a:'Lady Gaga & Bradley Cooper',y:2018,c:['#4a2c5a','#8a5aa8']},
  {t:'Torn',a:'Natalie Imbruglia',y:1997,c:['#2c5a3a','#69b07a']}
];

var ME={name:'Vous',tag:'Vous',emoji:'🎤',c:['#d4145a','#8e0e44']};

/* ---------- état (en mémoire seulement) ---------- */
var state={
  screen:'accueil',
  phase:'idle',
  result:null,
  ri:-1,
  note:'',
  tok:0,
  dictTok:0,
  people:[
    ME,
    {name:'Léa',tag:'Ami',emoji:'🦊',c:['#7a3fbf','#c07ae0']},
    {name:'Marc',tag:'Invité',emoji:'🎩',c:['#c47a12','#ffd23f']}
  ],
  panel:false,
  opt:{source:'cat',mood:'roue',diff:'roue'},
  overlay:null,
  overlayReturn:null,
  player:null,
  playing:true,
  sort:0,
  letter:'',
  search:'',
  results:false,
  favs:[],
  focusKey:'tile-draw',
  halo:'C'
};

var toastTimer=null;

/* ---------- outils ---------- */
function moodEmoji(m){return MOODS[m]?MOODS[m][0]:'🎵'}
function moodText(m){return MOODS[m]?MOODS[m][1]:'Sans ambiance'}
function stars(d){return ['★☆☆','★★☆','★★★'][Math.max(1,Math.min(3,d||2))-1]}
function diffTag(d){
  var n=Math.max(1,Math.min(3,d||2));
  return '<span class="tag star">'+['★','★★','★★★'][n-1]+' '+['Facile','Moyen','Difficile'][n-1]+'</span>';
}
function moodTag(m){return '<span class="tag m-'+esc(m)+'">'+moodEmoji(m)+' '+moodText(m)+'</span>'}
function cov(s,cls){
  var initial=(s.t||'?').charAt(0).toUpperCase();
  return '<span class="cov'+(cls?' '+cls:'')+'" style="--c1:'+esc(s.c[0])+';--c2:'+esc(s.c[1])+'" aria-hidden="true">'+esc(initial)+'</span>';
}
function activeKey(){
  var a=document.activeElement;
  return a&&a.dataset?a.dataset.k||null:null;
}
function isFav(id){return state.favs.indexOf(id)>=0}
function flash(msg){
  var t=document.getElementById('toast');
  if(!t)return;
  t.textContent=msg;
  t.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){t.hidden=true},1600);
}

function sortedSongs(){
  var arr=SONGS.slice();
  var k=SORTS[state.sort].k;
  if(k==='title')arr.sort(function(a,b){return a.t.localeCompare(b.t,'fr')});
  else if(k==='artist')arr.sort(function(a,b){return a.a.localeCompare(b.a,'fr')||a.t.localeCompare(b.t,'fr')});
  else if(k==='recent')arr.sort(function(a,b){return b.added-a.added});
  else arr.sort(function(a,b){return b.sung-a.sung});
  return arr;
}
function letterFor(s){
  var k=SORTS[state.sort].k;
  var base=(k==='artist'?s.a:s.t)||'';
  return (base.charAt(0)||'#').toUpperCase();
}

/* ---------- focus / halo / statut ---------- */
function setHalo(v){
  state.halo=v;
  var d=document.documentElement;
  d.classList.remove('halo-A','halo-B','halo-C');
  d.classList.add('halo-'+v);
  var val=document.getElementById('halo-val');
  if(val)val.textContent=v;
  var row=stage.querySelector('[data-k="set-halo"]');
  if(row)row.dataset.label='Aspect de la sélection (essai) : '+v;
  updateStatus();
}
function cycleHalo(){
  setHalo(state.halo==='A'?'B':state.halo==='B'?'C':'A');
}
function updateStatus(){
  var names={accueil:'Accueil',tirage:'Tirage',qui:'Qui chante ?',catalogue:'Catalogue',ajouter:'Trouver des chansons',reglages:'Réglages',bye:'Au revoir'};
  var el=document.activeElement;
  var sel='—';
  if(state.screen==='bye'){sel='OK'}
  else if(el&&el!==document.body&&stage.contains(el)){
    var l=el.dataset&&el.dataset.label?el.dataset.label:(el.textContent||'');
    l=l.replace(/\s+/g,' ').trim();
    if(l.length>44)l=l.slice(0,44)+'…';
    sel=l?'« '+l+' »':'—';
  }
  statusEl.textContent='Écran : '+(names[state.screen]||state.screen)+' · Sélection : '+sel+' · Halo : '+state.halo;
}
function updateLetter(){
  var b=document.getElementById('lbadge');
  if(!b)return;
  var a=document.activeElement;
  if(a&&a.classList&&a.classList.contains('songrow')&&a.dataset.letter){
    state.letter=a.dataset.letter;
  }
  if(state.letter)b.textContent=state.letter;
}
function focusKeyEl(k){
  if(!k)return null;
  try{return stage.querySelector('[data-k="'+CSS.escape(k)+'"]')}catch(e){return null}
}
function defaultFocusKey(screen){
  if(state.player)return 'pl-done';
  if(state.overlay){
    if(state.overlay.type==='fiche')return 'fiche-play';
    if(state.overlay.type==='quit'||state.overlay.type==='end')return 'no';
    if(state.overlay.type==='stub')return 'stub-close';
    return null;
  }
  if(state.panel)return 'opt-source-cat';
  if(screen==='accueil')return 'tile-draw';
  if(screen==='tirage')return state.phase==='result'?'res-video':'draw';
  if(screen==='qui')return 'add-guest';
  if(screen==='catalogue'){var a=sortedSongs()[0];return a?'song-'+a.id:'cat-search'}
  if(screen==='ajouter')return 'add-search';
  if(screen==='reglages')return 'set-account';
  if(screen==='bye')return 'bye-ok';
  return null;
}
function applyFocus(){
  if(state.overlay&&state.overlay.type==='listen'){
    var a=document.activeElement;
    if(a&&a.blur)a.blur();
    return;
  }
  var k=state.focusKey;
  state.focusKey=null;
  var el=focusKeyEl(k)||focusKeyEl(defaultFocusKey(state.screen));
  if(!el)el=stage.querySelector('button');
  if(el){
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest',inline:'nearest'});
  }
}
function overlapRatio(a,b,axis){
  // Part du plus petit élément qui recouvre l'autre sur l'axe perpendiculaire au déplacement.
  var lo,hi,m;
  if(axis==='x'){lo=Math.max(a.left,b.left);hi=Math.min(a.right,b.right);m=Math.min(a.width,b.width)}
  else{lo=Math.max(a.top,b.top);hi=Math.min(a.bottom,b.bottom);m=Math.min(a.height,b.height)}
  return m>0?Math.max(0,hi-lo)/m:0;
}
function moveFocus(dir){
  var root=state.player?document.getElementById('player'):state.overlay?document.getElementById('overlay'):state.panel?document.getElementById('panel'):document.getElementById('screen');
  if(!root)return;
  var els=[].filter.call(root.querySelectorAll('button'),function(b){
    var r=b.getBoundingClientRect();
    return r.width>0&&r.height>0&&getComputedStyle(b).visibility!=='hidden';
  });
  if(!els.length)return;
  var cur=document.activeElement;
  if(els.indexOf(cur)<0){els[0].focus({preventScroll:true});els[0].scrollIntoView({block:'nearest'});return}
  var cr=cur.getBoundingClientRect();
  var best=null,bestScore=Infinity;
  for(var i=0;i<els.length;i++){
    var el=els[i];
    if(el===cur)continue;
    var r=el.getBoundingClientRect();
    var gap,axis;
    if(dir==='left'){gap=cr.left-r.right;axis='y'}
    else if(dir==='right'){gap=r.left-cr.right;axis='y'}
    else if(dir==='up'){gap=cr.top-r.bottom;axis='x'}
    else{gap=r.top-cr.bottom;axis='x'}
    // il faut être dans cette direction (4 px de tolérance quand les bords se touchent)
    if(gap<-4)continue;
    // la distance d'abord, puis le recouvrement sur l'autre axe : une ligne juste
    // en dessous passe avant un élément centré mais plus loin.
    var score=Math.max(0,gap)+(1-overlapRatio(cr,r,axis))*60;
    if(score<bestScore-0.0001){bestScore=score;best=el}
  }
  if(best){
    best.focus({preventScroll:true});
    best.scrollIntoView({block:'nearest',inline:'nearest'});
  }
}
function jumpLetter(dir){
  var rows=[].slice.call(stage.querySelectorAll('.songrow'));
  if(!rows.length)return;
  var groups=[];
  rows.forEach(function(r){
    if(!groups.length||groups[groups.length-1].l!==r.dataset.letter)groups.push({l:r.dataset.letter,first:r});
  });
  var a=document.activeElement;
  var gi=0;
  if(a&&a.classList&&a.classList.contains('songrow')){
    var idx=rows.indexOf(a);
    for(var i=0;i<groups.length;i++){
      if(rows.indexOf(groups[i].first)<=idx)gi=i;
    }
  }
  gi=Math.max(0,Math.min(groups.length-1,gi+dir));
  var target=groups[gi].first;
  state.letter=groups[gi].l;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'nearest'});
  updateStatus();
  updateLetter();
}

/* ---------- rendu ---------- */
function titleFor(){
  if(state.player)return (state.screen==='catalogue'?'CATALOGUE':'TIRAGE')+' › VIDÉO';
  if(state.overlay&&state.overlay.type==='fiche')return 'CATALOGUE › FICHE';
  if(state.panel)return 'TIRAGE › RÉGLAGES';
  var t={accueil:'ACCUEIL',tirage:'TIRAGE',qui:'QUI CHANTE ?',catalogue:'CATALOGUE',ajouter:'TROUVER DES CHANSONS',reglages:'RÉGLAGES'};
  return t[state.screen]||'';
}
function headerHTML(){
  return '<header id="hd">'+
    '<div class="brand"><span class="mic">🎤</span><span>Kararoulette</span></div>'+
    '<div class="hd-title'+(state.screen==='ajouter'?' long':'')+'">'+esc(titleFor())+'</div>'+
    '<div class="hd-right">1 chanteur · Vous</div>'+
  '</header>';
}
function helpHTML(){
  var back='Retour : accueil';
  if(state.player||state.overlay||state.panel)back='Retour : fermer';
  else if(state.screen==='accueil')back='Retour : quitter';
  var hints=[];
  if(state.screen==='catalogue'&&!state.overlay&&!state.panel&&!state.player)hints.push('◀ ▶ lettre précédente / suivante');
  if(state.screen==='accueil')hints.push('▲ ▼ ◀ ▶ : se déplacer');
  hints.push('1 · 2 · 3 : halo');
  return '<footer id="help">'+
    '<span class="hpill">OK</span><span>choisir</span><span class="hsep">·</span>'+
    '<span class="hpill arrow">⬅</span><span>'+esc(back)+'</span>'+
    '<span class="hright">'+hints.map(function(h){return '<span>'+esc(h)+'</span>'}).join('')+'</span>'+
  '</footer>';
}

function accueilHTML(){
  var who=state.people.map(function(p){return p.name}).join(' + ');
  return '<div class="home-grid">'+
    '<button class="tile wide" data-k="tile-draw" data-act="go" data-arg="tirage" data-label="Tirer au sort"><span class="emoji">🎡</span><span class="nm">Tirer au sort</span><span class="cap">Le hasard choisit pour vous</span></button>'+
    '<button class="tile" data-k="tile-qui" data-act="go" data-arg="qui" data-label="Qui chante ?"><span class="emoji">👥</span><span class="nm">Qui chante ?</span><span class="cap">'+esc(who)+'</span></button>'+
    '<button class="tile" data-k="tile-cat" data-act="go" data-arg="catalogue" data-label="Catalogue"><span class="emoji">📚</span><span class="nm">Catalogue</span><span class="cap">42 chansons</span></button>'+
    '<button class="tile" data-k="tile-add" data-act="go" data-arg="ajouter" data-label="Trouver des chansons"><span class="emoji">🔎</span><span class="nm">Trouver des chansons</span></button>'+
    '<button class="tile" data-k="tile-set" data-act="go" data-arg="reglages" data-label="Réglages"><span class="emoji">⚙</span><span class="nm">Réglages</span></button>'+
  '</div>';
}

function tirageHTML(){
  if(state.phase==='result'&&state.result)return resultHTML();
  var drawing=state.phase==='drawing';
  return '<div class="draw-idle">'+
    (state.note?'<p class="note'+(state.note==='Bravo !'?'':' plain')+'">'+esc(state.note)+'</p>':'')+
    '<button class="bigdraw" data-k="draw" data-act="draw" data-label="Tirer au sort"><span class="emoji">🎡</span><span>'+(drawing?'Tirage…':'Tirer au sort')+'</span></button>'+
    '<button class="linkbtn" data-k="draw-opts" data-act="panel" data-label="Réglages du tirage">⚙ Réglages du tirage</button>'+
  '</div>';
}
function resultHTML(){
  var r=state.result;
  return '<div class="result">'+
    '<div class="res-left">'+
      cov(r,'big')+
      '<h2 class="res-title">'+esc(r.t)+'</h2>'+
      '<p class="res-art">'+esc(r.a)+' · '+r.y+'</p>'+
      '<div class="tags">'+moodTag(r.m)+diffTag(r.d)+'</div>'+
    '</div>'+
    '<div class="res-btns">'+
      '<button class="btn primary" data-k="res-video" data-act="res-video" data-label="Lancer la vidéo">▶ Lancer la vidéo</button>'+
      '<button class="btn" data-k="res-done" data-act="res-done" data-label="Chanté, au suivant">✓ Chanté ! Au suivant</button>'+
      '<button class="btn outline" data-k="res-again" data-act="res-again" data-label="Autre chanson">Autre chanson</button>'+
      '<button class="btn outline" data-k="res-skip" data-act="res-skip" data-label="Passer son tour">⏭ Passer son tour</button>'+
    '</div>'+
  '</div>';
}

function peopleHTML(){
  var rows=state.people.map(function(p,i){
    return '<div class="person">'+
      '<span class="pav" style="--c1:'+esc(p.c[0])+';--c2:'+esc(p.c[1])+'">'+p.emoji+'</span>'+
      '<span class="pn">'+esc(p.name)+'</span>'+
      '<span class="pt">'+esc(p.tag)+'</span>'+
      (p.tag==='Vous'
        ? ''
        : '<button class="rmbtn" data-k="rm-'+i+'" data-act="remove" data-arg="'+i+'" data-label="Retirer '+esc(p.name)+'">✕ Retirer</button>')+
    '</div>';
  }).join('');
  return '<div class="people">'+
    '<div class="plist">'+rows+'</div>'+
    '<div class="pactions">'+
      '<button class="btn" data-k="add-guest" data-act="add-guest" data-label="Ajouter un invité">+ Ajouter un invité</button>'+
      '<button class="btn" data-k="add-friend" data-act="add-friend" data-label="Ajouter un ami">+ Ajouter un ami</button>'+
      '<button class="btn outline" data-k="end-party" data-act="end" data-label="Terminer la soirée">Terminer la soirée</button>'+
    '</div>'+
  '</div>';
}

function catalogueHTML(){
  var list=sortedSongs();
  var rows=list.map(function(s){
    var letter=letterFor(s);
    return '<button class="songrow" data-k="song-'+s.id+'" data-act="song" data-arg="'+s.id+'" data-letter="'+esc(letter)+'" data-label="'+esc(s.t)+'">'+
      cov(s)+
      '<span class="srmain"><span class="srt">'+esc(s.t)+'</span><span class="sra">'+esc(s.a)+' · '+s.y+'</span></span>'+
      moodTag(s.m)+
      '<span class="tag star">'+stars(s.d)+'</span>'+
    '</button>';
  }).join('');
  var badge=state.letter||(list.length?letterFor(list[0]):'A');
  return '<div class="cat">'+
    '<div class="cat-top">'+
      '<button class="btn" data-k="cat-search" data-act="search" data-label="Chercher">🔎 Chercher</button>'+
      '<button class="btn" data-k="cat-sort" data-act="sort" data-label="Tri : '+esc(SORTS[state.sort].l)+'">Tri : '+esc(SORTS[state.sort].l)+'</button>'+
    '</div>'+
    '<div class="cat-list">'+rows+'</div>'+
    '<div class="letter-badge" id="lbadge">'+esc(badge)+'</div>'+
  '</div>';
}

function addRow(item,key){
  return '<div class="arow">'+
    cov(item)+
    '<span class="srmain"><span class="srt">'+esc(item.t)+'</span><span class="sra">'+esc(item.a)+(item.y?' · '+item.y:'')+'</span></span>'+
    '<button class="plusbtn" data-k="plus-'+key+'" data-act="plus" data-arg="'+esc(item.t)+'" data-label="Ajouter '+esc(item.t)+'">+</button>'+
  '</div>';
}
function searchFieldHTML(){
  return '<button class="searchfield" data-k="add-search" data-act="search" data-label="'+
    (state.search?'Recherche : '+esc(state.search):'Recherche : titre ou artiste')+'">'+
    (state.search?'<span class="sfval">'+esc(state.search)+'</span>':'<span class="sfph">🔎 Titre ou artiste…</span>')+
  '</button>';
}
function ajouterHTML(){
  var results=state.results
    ? '<div class="sect">Résultats</div>'+ADD_RESULTS.map(function(r,i){return addRow(r,'res'+i)}).join('')
    : '';
  return '<div class="add">'+
    '<div class="add-top">'+
      searchFieldHTML()+
      '<button class="btn dict" data-k="add-dict" data-act="dict" data-label="Dicter">🎤 Dicter</button>'+
    '</div>'+
    results+
    '<div class="sect">Idées du moment</div>'+
    IDEAS.map(function(r,i){return addRow(r,'idea'+i)}).join('')+
  '</div>';
}

function reglagesHTML(){
  return '<div class="settings">'+
    '<button class="setrow" data-k="set-account" data-act="stub" data-arg="Mon compte" data-label="Mon compte"><span class="em">👤</span><span>Mon compte</span></button>'+
    '<button class="setrow" data-k="set-friends" data-act="stub" data-arg="Mes amis" data-label="Mes amis"><span class="em">👥</span><span>Mes amis</span></button>'+
    '<button class="setrow" data-k="set-import" data-act="stub" data-arg="Importer" data-label="Importer"><span class="em">📥</span><span>Importer</span></button>'+
    '<button class="setrow" data-k="set-backup" data-act="stub" data-arg="Sauvegarde" data-label="Sauvegarde"><span class="em">💾</span><span>Sauvegarde</span></button>'+
    '<button class="setrow" data-k="set-about" data-act="stub" data-arg="À propos" data-label="À propos"><span class="em">ℹ️</span><span>À propos</span></button>'+
    '<button class="setrow" data-k="set-halo" data-act="halo-cycle" data-label="Aspect de la sélection (essai) : '+state.halo+'"><span class="em">🎨</span><span>Aspect de la sélection (essai) : <span class="val" id="halo-val">'+state.halo+'</span></span></button>'+
  '</div>';
}

function screenHTML(){
  if(state.screen==='accueil')return accueilHTML();
  if(state.screen==='tirage')return tirageHTML();
  if(state.screen==='qui')return peopleHTML();
  if(state.screen==='catalogue')return catalogueHTML();
  if(state.screen==='ajouter')return ajouterHTML();
  if(state.screen==='reglages')return reglagesHTML();
  return '';
}

function segHTML(group,label,options){
  return '<p class="plabel">'+esc(label)+'</p><div class="pseg">'+options.map(function(o){
    var on=state.opt[group]===o.v;
    return '<button class="opt" data-k="opt-'+group+'-'+o.v+'" data-act="opt" data-arg="'+group+':'+o.v+'" data-label="'+esc(label)+' : '+esc(o.l)+'" aria-pressed="'+on+'">'+esc(o.l)+'</button>';
  }).join('')+'</div>';
}
function panelHTML(){
  return '<div id="panel" role="dialog" aria-label="Réglages du tirage">'+
    '<div class="dim"></div>'+
    '<div class="panelbox">'+
      segHTML('source','Chansons',[{v:'cat',l:'Catalogue'},{v:'pl',l:'Playlist'}])+
      segHTML('mood','Ambiance',[{v:'roue',l:'Au hasard'},{v:'festif',l:'Ça danse'},{v:'energie',l:'Ça envoie'},{v:'doux',l:'Émotion'}])+
      segHTML('diff','Difficulté',[{v:'roue',l:'Au hasard'},{v:'1',l:'Facile'},{v:'2',l:'Moyen'},{v:'3',l:'Difficile'}])+
      '<button class="btn primary panel-ok" data-k="panel-ok" data-act="close-panel" data-label="OK, c\'est réglé">OK, c\'est réglé</button>'+
    '</div>'+
  '</div>';
}

function ficheHTML(){
  var s=null;
  for(var i=0;i<SONGS.length;i++)if(SONGS[i].id===state.overlay.id)s=SONGS[i];
  if(!s)return '';
  var fav=isFav(s.id);
  return '<div id="overlay"><div class="dim"></div><div class="win fiche" role="dialog" aria-modal="true" aria-label="Fiche de '+esc(s.t)+'">'+
    '<div class="fiche-head">'+
      cov(s,'big')+
      '<div><h3 class="fiche-t">'+esc(s.t)+'</h3><p class="fiche-a">'+esc(s.a)+' · '+s.y+'</p>'+
      '<div class="tags">'+moodTag(s.m)+'<span class="tag star">'+stars(s.d)+'</span></div></div>'+
    '</div>'+
    '<div class="fiche-btns">'+
      '<button class="btn primary wide" data-k="fiche-play" data-act="play-song" data-arg="'+s.id+'" data-label="Chanter celle-ci">🎤 Chanter celle-ci</button>'+
      '<div class="row3">'+
        '<button class="btn'+(fav?' on':'')+'" data-k="fiche-fav" data-act="fav" data-arg="'+s.id+'" data-label="'+(fav?'Retirer des favoris':'Ajouter aux favoris')+'" aria-pressed="'+fav+'">'+(fav?'♥ Favori':'♡ Favori')+'</button>'+
        '<button class="btn" data-k="fiche-edit" data-act="flash" data-arg="Modifier (maquette)" data-label="Modifier">✏️ Modifier</button>'+
        '<button class="btn" data-k="fiche-class" data-act="flash" data-arg="Classer (maquette)" data-label="Classer">🏷 Classer</button>'+
      '</div>'+
    '</div>'+
  '</div></div>';
}
function dialogHTML(){
  var end=state.overlay.type==='end';
  return '<div id="overlay"><div class="dim"></div><div class="win small" role="dialog" aria-modal="true">'+
    '<h3>'+(end?'Terminer la soirée ?':'Quitter Kararoulette ?')+'</h3>'+
    '<div class="yn">'+
      '<button class="btn" data-k="yes" data-act="'+(end?'end-yes':'quit-yes')+'" data-label="Oui">Oui</button>'+
      '<button class="btn primary" data-k="no" data-act="close-overlay" data-label="Non">Non</button>'+
    '</div>'+
  '</div></div>';
}
function stubHTML(){
  return '<div id="overlay"><div class="dim"></div><div class="win small" role="dialog" aria-modal="true">'+
    '<h3>'+esc(state.overlay.title)+'</h3><p class="win-sub">(écran à venir)</p>'+
    '<div class="yn"><button class="btn primary" data-k="stub-close" data-act="close-overlay" data-label="Fermer">Fermer</button></div>'+
  '</div></div>';
}
function listenHTML(){
  return '<div id="overlay"><div class="dim"></div><div class="win small listen" role="dialog" aria-modal="true">'+
    '<span class="recdot"></span><p class="win-sub">Je vous écoute…</p>'+
  '</div></div>';
}
function overlayHTML(){
  var o=state.overlay;
  if(!o)return '';
  if(o.type==='fiche')return ficheHTML();
  if(o.type==='quit'||o.type==='end')return dialogHTML();
  if(o.type==='stub')return stubHTML();
  if(o.type==='listen')return listenHTML();
  return '';
}

function playerHTML(){
  var p=state.player;
  return '<div id="player">'+
    '<div class="pl-top"><b>▶ '+esc(p.title)+'</b></div>'+
    '<div class="pl-video"><span>Ici, la vidéo karaoké</span></div>'+
    '<div class="pl-menu">'+
      '<div class="pl-left">'+
        '<button class="plbtn" data-k="pl-back10" data-act="pl-back10" data-label="-10 s">−10 s</button>'+
        '<button class="plbtn play" data-k="pl-play" data-act="pl-play" data-label="'+(state.playing?'Pause':'Lecture')+'">'+(state.playing?'❚❚':'▶')+'</button>'+
        '<button class="plbtn" data-k="pl-fwd10" data-act="pl-fwd10" data-label="+10 s">+10 s</button>'+
      '</div>'+
      '<button class="btn primary pl-done" data-k="pl-done" data-act="pl-done" data-label="J\'ai chanté">✓ J\'ai chanté</button>'+
    '</div>'+
  '</div>';
}

function render(){
  if(state.screen==='bye'){
    stage.innerHTML='<div class="bye"><p class="bye-msg">À bientôt !</p><p class="bye-sub">Appuyez sur OK pour relancer</p>'+
      '<button class="bye-ok" data-k="bye-ok" data-act="relaunch" data-label="Relancer">OK</button></div>';
    var b=focusKeyEl('bye-ok');
    if(b)b.focus({preventScroll:true});
    updateStatus();
    return;
  }
  var html=headerHTML()+'<main id="screen">'+screenHTML()+'</main>'+helpHTML();
  if(state.overlay)html+=overlayHTML();
  if(state.panel)html+=panelHTML();
  if(state.player)html+=playerHTML();
  html+='<div id="toast" class="toast" hidden></div>';
  stage.innerHTML=html;
  applyFocus();
  updateStatus();
  updateLetter();
}

/* ---------- transitions ---------- */
function go(screen,key){
  state.tok++;
  state.dictTok++;
  state.screen=screen;
  state.overlay=null;
  state.overlayReturn=null;
  state.panel=false;
  state.player=null;
  if(screen==='tirage'){state.phase='idle';state.note=''}
  if(screen==='catalogue')state.letter='';
  state.focusKey=key||defaultFocusKey(screen);
  render();
}
function rerender(){
  var k=activeKey();
  if(k)state.focusKey=k;
  render();
}

function startDraw(){
  if(state.phase==='drawing')return;
  state.phase='drawing';
  state.note='';
  state.focusKey='draw';
  var tok=++state.tok;
  render();
  setTimeout(function(){
    if(tok!==state.tok||state.screen!=='tirage'||state.phase!=='drawing')return;
    state.ri=(state.ri+1)%RESULTS.length;
    state.result=RESULTS[state.ri];
    state.phase='result';
    state.focusKey='res-video';
    render();
  },800);
}
function doneDraw(){
  state.tok++;
  state.phase='idle';
  state.note='Bravo !';
  state.focusKey='draw';
  render();
}
function skipDraw(){
  state.tok++;
  state.phase='idle';
  state.note='';
  state.focusKey='draw';
  render();
}

function openPanel(){
  state.panel=true;
  state.focusKey='opt-source-cat';
  render();
}
function closePanel(){
  state.panel=false;
  state.focusKey='draw-opts';
  render();
}
function setOpt(arg){
  var p=String(arg||'').split(':');
  var g=p[0],v=p[1];
  if(!g)return;
  state.opt[g]=v;
  rerender();
}

function openFiche(id){
  state.overlay={type:'fiche',id:id};
  state.overlayReturn=activeKey();
  state.focusKey='fiche-play';
  render();
}
function openStub(title){
  state.overlay={type:'stub',title:title};
  state.overlayReturn=activeKey();
  state.focusKey='stub-close';
  render();
}
function closeOverlay(){
  var o=state.overlay;
  if(o&&o.type==='listen')state.dictTok++;
  state.overlay=null;
  state.focusKey=state.overlayReturn||defaultFocusKey(state.screen);
  state.overlayReturn=null;
  render();
}
function openQuit(){
  state.overlay={type:'quit'};
  state.overlayReturn=activeKey();
  state.focusKey='no';
  render();
}
function openEnd(){
  state.overlay={type:'end'};
  state.overlayReturn=activeKey();
  state.focusKey='no';
  render();
}
function toggleFav(id){
  var i=state.favs.indexOf(id);
  if(i>=0)state.favs.splice(i,1);else state.favs.push(id);
  rerender();
}

function openPlayer(title,fromDraw,returnKey){
  state.overlay=null;
  state.overlayReturn=null;
  state.player={title:title,fromDraw:fromDraw,returnKey:returnKey};
  state.playing=true;
  state.focusKey='pl-done';
  render();
}
function closePlayer(){
  if(!state.player)return;
  state.focusKey=state.player.returnKey;
  state.player=null;
  render();
}
function playerDone(){
  var p=state.player;
  if(p&&p.fromDraw){
    state.player=null;
    state.phase='idle';
    state.note='Bravo !';
    state.focusKey='draw';
    render();
  }else{
    closePlayer();
    flash('Chanté ! (maquette)');
  }
}

function startDict(){
  if(state.overlay)return;
  state.overlay={type:'listen'};
  state.overlayReturn=activeKey()||'add-dict';
  state.focusKey=null;
  var tok=++state.dictTok;
  render();
  setTimeout(function(){
    if(tok!==state.dictTok||!state.overlay||state.overlay.type!=='listen')return;
    state.overlay=null;
    state.search='Bohemian Rhapsody';
    state.results=true;
    state.focusKey='add-dict';
    render();
  },2000);
}

function addPerson(kind){
  if(kind==='friend'){
    var names=['Nina','Sam','Léo','Chloé','Yanis'];
    var used=state.people.map(function(p){return p.name});
    var name=null;
    for(var i=0;i<names.length;i++)if(used.indexOf(names[i])<0){name=names[i];break}
    if(!name)name='Ami '+(state.people.length+1);
    state.people.push({name:name,tag:'Ami',emoji:'🦊',c:['#7a3fbf','#c07ae0']});
  }else{
    var n=state.people.length+1;
    state.people.push({name:'Invité '+n,tag:'Invité',emoji:'🎉',c:['#c47a12','#ffd23f']});
  }
  state.focusKey=kind==='friend'?'add-friend':'add-guest';
  render();
}
function removePerson(i){
  var idx=parseInt(i,10);
  if(!(idx>0&&idx<state.people.length))return;
  state.people.splice(idx,1);
  state.focusKey='add-guest';
  render();
}
function endYes(){
  state.overlay=null;
  state.overlayReturn=null;
  state.people=[ME];
  state.focusKey='add-guest';
  render();
  flash('Soirée terminée');
}

function retour(){
  if(state.screen==='bye'){go('accueil','tile-draw');return}
  if(state.player){closePlayer();return}
  if(state.overlay){
    if(state.overlay.type==='quit'||state.overlay.type==='end'){closeOverlay();return}
    closeOverlay();
    return;
  }
  if(state.panel){closePanel();return}
  if(state.screen!=='accueil'){go('accueil','tile-draw');return}
  openQuit();
}

function act(name,arg){
  if(name==='go'){go(arg);return}
  if(name==='draw'){startDraw();return}
  if(name==='panel'){openPanel();return}
  if(name==='close-panel'){closePanel();return}
  if(name==='opt'){setOpt(arg);return}
  if(name==='res-video'){
    if(state.result)openPlayer(state.result.t,true,'res-video');
    return;
  }
  if(name==='res-done'){doneDraw();return}
  if(name==='res-again'){startDraw();return}
  if(name==='res-skip'){skipDraw();return}
  if(name==='song'){openFiche(arg);return}
  if(name==='fav'){toggleFav(arg);return}
  if(name==='play-song'){
    for(var i=0;i<SONGS.length;i++)if(SONGS[i].id===arg){openPlayer(SONGS[i].t,false,'song-'+arg);return}
    return;
  }
  if(name==='stub'){openStub(arg);return}
  if(name==='close-overlay'){closeOverlay();return}
  if(name==='flash'){flash(arg||'Maquette');return}
  if(name==='quit-yes'){go('bye');return}
  if(name==='end'){openEnd();return}
  if(name==='end-yes'){endYes();return}
  if(name==='add-guest'){addPerson('guest');return}
  if(name==='add-friend'){addPerson('friend');return}
  if(name==='remove'){removePerson(arg);return}
  if(name==='sort'){
    state.sort=(state.sort+1)%SORTS.length;
    rerender();
    return;
  }
  if(name==='search'){flash('Recherche (maquette)');return}
  if(name==='dict'){startDict();return}
  if(name==='plus'){flash('Ajoutée : '+arg);return}
  if(name==='halo-cycle'){cycleHalo();return}
  if(name==='pl-back10'){flash('−10 s (maquette)');return}
  if(name==='pl-fwd10'){flash('+10 s (maquette)');return}
  if(name==='pl-play'){state.playing=!state.playing;rerender();return}
  if(name==='pl-done'){playerDone();return}
  if(name==='relaunch'){go('accueil','tile-draw');return}
}

/* ---------- mise à l'échelle de la scène ---------- */
function fit(){
  var w=window.innerWidth,h=window.innerHeight;
  var s=Math.min(w/960,h/540);
  var x=(w-960*s)/2,y=(h-540*s)/2;
  stage.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';
  if(y>=26){
    statusEl.style.display='block';
    statusEl.style.bottom=Math.max(4,y/2-8)+'px';
  }else{
    statusEl.style.display='none';
  }
}

/* ---------- clavier / télécommande ---------- */
document.addEventListener('keydown',function(e){
  if(e.defaultPrevented)return;
  var k=e.key;
  if(k==='1'||k==='2'||k==='3'){
    if(!e.ctrlKey&&!e.altKey&&!e.metaKey){
      setHalo(k==='1'?'A':k==='2'?'B':'C');
      e.preventDefault();
    }
    return;
  }
  if(k==='Escape'||k==='Backspace'||k==='BrowserBack'){
    e.preventDefault();
    retour();
    return;
  }
  var dirs={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
  var dir=dirs[k];
  if(!dir)return;
  e.preventDefault();
  var a=document.activeElement;
  if(state.screen==='catalogue'&&!state.player&&!state.overlay&&!state.panel&&a&&a.classList&&a.classList.contains('songrow')&&(dir==='left'||dir==='right')){
    jumpLetter(dir==='left'?-1:1);
    return;
  }
  moveFocus(dir);
});

document.addEventListener('focusin',function(){
  updateStatus();
  updateLetter();
});

stage.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('button[data-act]'):null;
  if(!b||!stage.contains(b))return;
  b.focus({preventScroll:true});
  act(b.dataset.act,b.dataset.arg);
});

/* Bouton Retour de la vraie télécommande dans l'appli Android */
try{
  var Cap=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(Cap&&Cap.addListener)Cap.addListener('backButton',function(){retour()});
}catch(err){}

/* ---------- démarrage ---------- */
var initialHalo='C';
try{
  var hv=(new URLSearchParams(location.search).get('halo')||'').toUpperCase();
  if(hv==='A'||hv==='B'||hv==='C')initialHalo=hv;
}catch(err){}
setHalo(initialHalo);
fit();
render();
window.addEventListener('resize',fit);
})();
