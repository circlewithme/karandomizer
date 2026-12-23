/* Bande son (#91) : musique d'accueil et bruitages.
   - Réglages sur l'appareil seulement : localStorage['karaoke-musique'] et localStorage['karaoke-son'] ('0' = coupé).
   - Musique : un seul élément Audio en boucle, fondus d'entrée (1,2 s) et de sortie (0,5 s), baissée à 30 % pendant
     un bruitage puis remontée en 0,6 s. Sur http/https, le son passe par Web Audio (iOS ignore audio.volume) ;
     en file:// ou si Web Audio échoue, audio.volume suffit.
   - Bruitages : Web Audio (tampons préchargés au premier geste) ou repli Audio prédécoupé (cloneNode pour les lectures
     simultanées). Toute erreur est avalée : aucun bruit ne doit jamais gêner l'appli.
   - Journal de test (localhost seulement avec KARA_TEST) : window.KARA_SON_LOG. */
(function(){
  'use strict';
  const EFFETS=['clac','tic-1','tic-2','ding','bip-1','bip-2','bip-3','bip-4','tada','points','joker','rebond','defi-reussi','defi-rate'];
  const SANS_BAISSE=new Set(['tic-1','tic-2','bip-1','bip-2','bip-3','bip-4']);
  const KEY_MUSIQUE='karaoke-musique',KEY_SONS='karaoke-son';
  const VOL_MUSIQUE=0.75,VOL_EFFET=0.8,BAISSE=0.3,FONDU_ENTREE=1.2,FONDU_SORTIE=0.5,RETOUR_BAISSE=0.6,ATTENTE_TAMPON=150;
  const TEST=!!(window.KARA_TEST&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  if(TEST)window.KARA_SON_LOG=[];
  function log(nom){if(TEST&&window.KARA_SON_LOG)window.KARA_SON_LOG.push(nom)}
  function lire(cle){try{return localStorage.getItem(cle)}catch(e){return null}}
  function ecrire(cle,v){try{localStorage.setItem(cle,v)}catch(e){}}
  function musiqueOn(){return lire(KEY_MUSIQUE)!=='0'}
  function sonsOn(){return lire(KEY_SONS)!=='0'}

  let contexte=null,bloque=null;

  /* ---------- musique ---------- */
  let musique=null;
  try{musique=new Audio('sons/musique.mp3');musique.loop=true;musique.preload='auto';musique.volume=0;musique.addEventListener('error',()=>{})}catch(e){musique=null}

  let actx=null,webAudio=false,webMusique=false,gainMusique=null,audioInit=false;
  const tampons={},chargement={},echecWeb={},repli={},decalages={};
  let debloque=false,joue=false,niveau=0,rampT=null;
  let baisseJusqu=0,baisseActive=false,baisseT=null;

  function setNiveau(v){
    niveau=v;
    try{
      if(webMusique&&gainMusique)gainMusique.gain.value=v;
      else if(musique)musique.volume=Math.max(0,Math.min(1,v));
    }catch(e){}
  }
  function rampe(vers,duree){
    if(rampT){clearInterval(rampT);rampT=null}
    const depuis=niveau,t0=performance.now(),ms=Math.max(1,duree*1000);
    const pas=()=>{
      try{
        const k=Math.min(1,(performance.now()-t0)/ms);
        setNiveau(depuis+(vers-depuis)*k);
        if(k>=1){clearInterval(rampT);rampT=null;if(vers<=0&&!joue&&musique){try{musique.pause()}catch(e){}}}
      }catch(e){if(rampT){clearInterval(rampT);rampT=null}}
    };
    rampT=setInterval(pas,30);
  }
  function reprendreContexte(){
    try{ if(actx&&actx.state!=='running'){const p=actx.resume();if(p&&p.catch)p.catch(()=>{})} }catch(e){}
  }
  function decalageTampon(buf){
    try{
      const lim=Math.min(buf.length,Math.floor(buf.sampleRate*0.12));
      for(let i=0;i<lim;i++){
        for(let c=0;c<buf.numberOfChannels;c++){
          if(Math.abs(buf.getChannelData(c)[i])>0.003)return i/buf.sampleRate;
        }
      }
    }catch(e){}
    return 0;
  }
  function initAudio(){
    if(audioInit)return;
    audioInit=true;
    const AC=window.AudioContext||window.webkitAudioContext;
    const http=/^https?:$/.test(location.protocol);
    if(http&&AC&&musique){
      try{
        try{actx=new AC({latencyHint:'interactive'})}catch(e){actx=new AC()}
        webAudio=true;
        try{
          const src=actx.createMediaElementSource(musique);
          gainMusique=actx.createGain();
          gainMusique.gain.value=0;
          src.connect(gainMusique);gainMusique.connect(actx.destination);
          webMusique=true;musique.volume=1;
        }catch(e){webMusique=false}
      }catch(e){webAudio=false;actx=null}
    }
    if(webAudio)EFFETS.forEach(chargerTampon);
    else EFFETS.forEach(preparerRepli);
  }
  function chargerTampon(nom){
    if(tampons[nom])return Promise.resolve(tampons[nom]);
    if(chargement[nom])return chargement[nom];
    chargement[nom]=fetch('sons/'+nom+'.mp3').then(r=>{if(!r.ok)throw new Error('http');return r.arrayBuffer()}).then(ab=>new Promise((res,rej)=>{
      let fini=false;
      const ok=b=>{if(fini)return;fini=true;res(b)};
      const ko=e=>{if(fini)return;fini=true;rej(e)};
      try{
        const p=actx.decodeAudioData(ab,ok,ko);
        if(p&&p.then)p.then(ok,ko);
      }catch(e){ko(e)}
    })).then(b=>{tampons[nom]=b;decalages[nom]=decalageTampon(b);return b}).catch(()=>{echecWeb[nom]=true;preparerRepli(nom);return null});
    return chargement[nom];
  }
  function preparerRepli(nom){
    if(repli[nom])return repli[nom];
    try{
      const a=new Audio('sons/'+nom+'.mp3');
      a.preload='auto';
      a.addEventListener('error',()=>{});
      repli[nom]=a;
    }catch(e){}
    return repli[nom];
  }
  function jouerRepli(nom,vol){
    const modele=preparerRepli(nom);
    if(!modele)return 0.3;
    try{
      const a=modele.cloneNode(false);
      a.volume=Math.max(0,Math.min(1,vol));
      a.addEventListener('error',()=>{});
      const p=a.play();
      if(p&&p.catch)p.catch(()=>{});
    }catch(e){return 0.3}
    const d=modele.duration;
    return (isFinite(d)&&d>0)?d:0.3;
  }
  function programmeBaisse(){
    if(baisseT){clearTimeout(baisseT);baisseT=null}
    const attente=Math.max(10,baisseJusqu-performance.now());
    baisseT=setTimeout(()=>{
      baisseT=null;
      if(!joue){baisseActive=false;return}
      if(baisseJusqu>performance.now()){programmeBaisse();return}
      baisseActive=false;
      rampe(VOL_MUSIQUE,RETOUR_BAISSE);
    },attente);
  }
  function baisser(duree){
    if(!joue)return;
    const ms=Math.max(60,Math.min(60000,(isFinite(duree)&&duree>0?duree:0.3)*1000));
    const fin=performance.now()+ms;
    if(fin>baisseJusqu)baisseJusqu=fin;
    if(!baisseActive){baisseActive=true;rampe(VOL_MUSIQUE*BAISSE,0.08)}
    programmeBaisse();
  }
  function jouerTampon(nom,vol,duck){
    if(!webAudio||!actx||!tampons[nom])return;
    try{
      const src=actx.createBufferSource();
      src.buffer=tampons[nom];
      const g=actx.createGain();
      g.gain.value=vol;
      src.connect(g);g.connect(actx.destination);
      reprendreContexte();
      const decalage=decalages[nom]||0;
      src.start(0,decalage);
      const duree=Math.max(0.05,(tampons[nom].duration||0.3)-decalage);
      if(duck)baisser(duree);
    }catch(e){}
  }
  function play(nom,options){
    try{
      if(!sonsOn())return;
      if(typeof bloque==='function'&&bloque())return;
      log(nom);
      const vol=options&&typeof options.vol==='number'&&isFinite(options.vol)?Math.max(0,Math.min(1,options.vol)):VOL_EFFET;
      const duck=!(options&&options.duck===false)&&!SANS_BAISSE.has(nom);
      if(webAudio&&actx){
        if(tampons[nom]&&!echecWeb[nom]){jouerTampon(nom,vol,duck);return}
        if(!echecWeb[nom]){
          const p=chargement[nom]||chargerTampon(nom);
          let abandonne=false;
          const minuteur=setTimeout(()=>{abandonne=true},ATTENTE_TAMPON);
          Promise.resolve(p).then(buf=>{
            clearTimeout(minuteur);
            if(abandonne||!buf||!tampons[nom])return;
            jouerTampon(nom,vol,duck);
          }).catch(()=>{});
          return;
        }
        if(echecWeb[nom]){
          const duree=jouerRepli(nom,vol);
          if(duck)baisser(duree);
        }
        return;
      }
      const duree=jouerRepli(nom,vol);
      if(duck)baisser(duree);
    }catch(e){}
  }
  function demarrerMusique(){
    if(joue||!musique)return;
    joue=true;baisseActive=false;if(baisseT){clearTimeout(baisseT);baisseT=null}
    log('musique:on');
    try{
      reprendreContexte();
      const p=musique.play();
      if(p&&p.catch)p.catch(()=>{});
    }catch(e){}
    rampe(VOL_MUSIQUE,FONDU_ENTREE);
  }
  function arreterMusique(immediat){
    if(!joue)return;
    joue=false;baisseActive=false;if(baisseT){clearTimeout(baisseT);baisseT=null}
    log('musique:off');
    if(immediat){
      if(rampT){clearInterval(rampT);rampT=null}
      setNiveau(0);
      if(musique){try{musique.pause()}catch(e){}}
    }else rampe(0,FONDU_SORTIE);
  }
  function doitJouer(){
    if(!musiqueOn()||!debloque)return false;
    if(document.visibilityState!=='visible')return false;
    try{if(typeof contexte==='function'&&!contexte())return false}catch(e){return false}
    return true;
  }
  function update(){
    try{
      if(document.visibilityState!=='visible'){
        if(joue)arreterMusique(true);
        else{
          if(rampT){clearInterval(rampT);rampT=null}
          if(musique&&!musique.paused){try{musique.pause()}catch(e){};setNiveau(0)}
        }
        return;
      }
      if(doitJouer())demarrerMusique();
      else if(joue)arreterMusique();
      else if(!rampT&&musique&&!musique.paused){try{musique.pause()}catch(e){};setNiveau(0)}
    }catch(e){}
  }
  function debloquer(){
    debloque=true;
    reprendreContexte();
    update();
  }
  initAudio();
  document.addEventListener('pointerdown',debloquer,true);
  document.addEventListener('keydown',debloquer,true);
  document.addEventListener('visibilitychange',update);
  // Télé (appli Android TV) : l'écran d'ouverture (#splash) laisse ~3,2 s ; on tente la musique sans geste,
  // et si le navigateur refuse on attend le premier geste comme partout.
  if(document.documentElement.classList.contains('tv')||document.documentElement.classList.contains('app')){
    setTimeout(()=>{
      if(debloque)return;
      if(!(musiqueOn()&&document.visibilityState==='visible'))return;
      try{if(typeof contexte==='function'&&!contexte())return}catch(e){return}
      initAudio();
      if(!musique)return;
      try{
        const p=musique.play();
        if(p&&p.then)p.then(()=>{
          if(debloque)return;
          debloque=true;initAudio();update();
          if(!joue&&musique&&!musique.paused){try{musique.pause()}catch(e){};setNiveau(0)}
        }).catch(()=>{});
        else{debloque=true;update();if(!joue&&musique&&!musique.paused){try{musique.pause()}catch(e){};setNiveau(0)}}
      }catch(e){}
    },3200);
  }
  setInterval(update,500);

  /* ---------- boutons de l'accueil du Tirage ---------- */
  function majBoutons(){
    const mus=document.getElementById('snd-mus'),fx=document.getElementById('snd-fx');
    if(mus){const on=musiqueOn();mus.setAttribute('aria-pressed',String(on));mus.classList.toggle('off',!on)}
    if(fx){
      const on=sonsOn();fx.setAttribute('aria-pressed',String(on));fx.classList.toggle('off',!on);
      const use=fx.querySelector('use');if(use)use.setAttribute('href',on?'#i-speaker-high':'#i-speaker-slash');
    }
  }
  function setMusique(on){ecrire(KEY_MUSIQUE,on?'1':'0');majBoutons();update()}
  function setSons(on){ecrire(KEY_SONS,on?'1':'0');majBoutons();update()}
  function brancherBoutons(){
    const mus=document.getElementById('snd-mus'),fx=document.getElementById('snd-fx');
    if(mus)mus.addEventListener('click',()=>setMusique(!musiqueOn()));
    if(fx)fx.addEventListener('click',()=>{const on=!sonsOn();setSons(on);if(on)play('ding')});
    majBoutons();
  }
  brancherBoutons();

  window.KARA_SON={
    musiqueOn:musiqueOn,
    sonsOn:sonsOn,
    setMusique:setMusique,
    setSons:setSons,
    play:play,
    update:update,
    setContexte:function(fn){contexte=fn},
    setBloque:function(fn){bloque=fn}
  };
})();
