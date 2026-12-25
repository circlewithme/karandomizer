/* Bande son (#91) : musique d'accueil, musique du podium et bruitages.
   - Réglages sur l'appareil seulement : localStorage['karaoke-musique'] et localStorage['karaoke-son'] ('0' = coupé).
   - Musique : un seul élément Audio en boucle, volume 0,75, fondus d'entrée (1,2 s) et de sortie (0,5 s) ; le volume
     ne baisse pas pendant un bruitage. Sur http/https, lecture et fondus passent par Web Audio (iOS ignore
     audio.volume) ; en file:// ou si Web Audio échoue, audio.volume suffit.
   - Bruitages : Web Audio (tampons décodés après le premier affichage ou au premier geste, joués après le premier geste) ou repli Audio
     prédécoupé (cloneNode pour les lectures simultanées). Toute erreur est avalée : aucun bruit ne doit jamais gêner
     l'appli.
   - Musique du podium : groove (étouffé d'emblée par le filtre passe-bas 450 Hz), feutre (50 %, 450 Hz) puis fête ;
     contrôlée par karaoke-musique seulement, jamais par le bouton Sons. Les applaudissements et l'ovation sont des
     bruitages (bouton Sons) que stopFoule() coupe en fondu de 0,3 s.
   - Journal de test (localhost seulement avec KARA_TEST) : window.KARA_SON_LOG. */
(function(){
  'use strict';
  const EFFETS=['clac','tic-1','tic-2','ding','bip-1','bip-2','bip-3','bip-4','tada','points','joker','rebond','defi-reussi','defi-rate','defi-carte','dernier-tour','choix','podium-3e','podium-2e','applaudissements-1','applaudissements-2','ovation'];
  const FOULE=['applaudissements-1','applaudissements-2','ovation'];
  const KEY_MUSIQUE='karaoke-musique',KEY_SONS='karaoke-son';
  const VOL_MUSIQUE=0.75,VOL_EFFET=0.8,FONDU_ENTREE=1.2,FONDU_SORTIE=0.5,ATTENTE_TAMPON=150;
  const PODIUM_VOL=0.8,PODIUM_G='podium-groove',PODIUM_F='podium-fete',PODIUM_NOMS=[PODIUM_G,PODIUM_F];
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
  try{musique=new Audio('sons/musique.mp3');musique.loop=true;musique.preload='none';musique.volume=0;musique.addEventListener('error',()=>{})}catch(e){musique=null}

  let actx=null,webAudio=false,webMusique=false,gainMusique=null,audioInit=false;
  const tampons={},chargement={},echecWeb={},repli={},decalages={};
  let debloque=false,joue=false,niveau=0,rampT=null;
  /* applaudissements et ovation en cours (#91) */
  let fouleGen=0;
  const fouleNoeuds=new Set(),fouleAudio=new Set();
  /* musiques du podium (#91) */
  let podiumEtat=null,podiumVu=null,podiumDemande=false,podiumResetMenu=false;
  const podiumTampons={},podiumChargement={},podiumEchec={},podiumAudio={};
  const podiumNoeuds={},podiumMinuteurs={};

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
    // #118 : la musique n'est téléchargée qu'ici (après l'affichage ou au premier geste), pas au chargement de la page
    try{if(musique&&musique.preload!=='auto'){musique.preload='auto';musique.load()}}catch(e){}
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
    else{EFFETS.forEach(preparerRepli);PODIUM_NOMS.forEach(preparerPodiumAudio)}
    // une demande de musique du podium arrivée avant l'initialisation (rechargement sur le podium) s'applique maintenant
    if(podiumEtat!==null)appliquerPodium();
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
      if(FOULE.includes(nom)){
        fouleAudio.add(a);
        a.addEventListener('ended',()=>{fouleAudio.delete(a)});
      }
      const p=a.play();
      if(p&&p.catch)p.catch(()=>{});
    }catch(e){return 0.3}
    const d=modele.duration;
    return (isFinite(d)&&d>0)?d:0.3;
  }
  function jouerTampon(nom,vol){
    if(!webAudio||!actx||!tampons[nom])return;
    try{
      const src=actx.createBufferSource();
      src.buffer=tampons[nom];
      const g=actx.createGain();
      g.gain.value=vol;
      src.connect(g);g.connect(actx.destination);
      if(FOULE.includes(nom)){
        const noeud={src,gain:g};
        fouleNoeuds.add(noeud);
        src.onended=()=>{fouleNoeuds.delete(noeud)};
      }
      if(document.visibilityState==='visible')reprendreContexte();
      const decalage=decalages[nom]||0;
      src.start(0,decalage);
    }catch(e){}
  }
  function play(nom,options){
    try{
      if(!sonsOn())return;
      if(typeof bloque==='function'&&bloque())return;
      log(nom);
      const vol=options&&typeof options.vol==='number'&&isFinite(options.vol)?Math.max(0,Math.min(1,options.vol)):VOL_EFFET;
      if(webAudio&&actx){
        if(tampons[nom]&&!echecWeb[nom]){jouerTampon(nom,vol);return}
        if(!echecWeb[nom]){
          const p=chargement[nom]||chargerTampon(nom);
          const gen=fouleGen;
          let abandonne=false;
          const minuteur=setTimeout(()=>{abandonne=true},ATTENTE_TAMPON);
          Promise.resolve(p).then(buf=>{
            clearTimeout(minuteur);
            if(abandonne||!buf||!tampons[nom])return;
            if(FOULE.includes(nom)&&gen!==fouleGen)return;
            jouerTampon(nom,vol);
          }).catch(()=>{});
          return;
        }
        if(echecWeb[nom])jouerRepli(nom,vol);
        return;
      }
      jouerRepli(nom,vol);
    }catch(e){}
  }
  function demarrerMusique(){
    if(joue||!musique)return;
    joue=true;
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
    joue=false;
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
        if(webAudio&&actx){try{const p=actx.suspend();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
        pausePodiumRepli();
        return;
      }
      if(debloque){reprendreContexte();if(determinerModePodium()==='repli')reprendrePodiumRepli()}
      if(doitJouer())demarrerMusique();
      else if(joue)arreterMusique();
      else if(!rampT&&musique&&!musique.paused){try{musique.pause()}catch(e){};setNiveau(0)}
    }catch(e){}
  }
  function debloquer(){
    initAudio();
    debloque=true;
    reprendreContexte();
    update();
  }
  // #118 : AudioContext, bruitages et musique après le premier affichage (ou au premier geste), pour ne pas retarder le disque d'accueil
  if(document.readyState==='complete')setTimeout(initAudio,0);
  else addEventListener('load',()=>setTimeout(initAudio,0));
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
  function setMusique(on){ecrire(KEY_MUSIQUE,on?'1':'0');majBoutons();appliquerPodium();update()}
  function setSons(on){ecrire(KEY_SONS,on?'1':'0');majBoutons();update()}
  function brancherBoutons(){
    const mus=document.getElementById('snd-mus'),fx=document.getElementById('snd-fx');
    if(mus)mus.addEventListener('click',()=>setMusique(!musiqueOn()));
    if(fx)fx.addEventListener('click',()=>{const on=!sonsOn();setSons(on);if(on)play('ding')});
    majBoutons();
  }
  brancherBoutons();

  /* ---------- musiques du podium (#91) : groove fa → feutre → fête ---------- */
  function chargerPodium(nom){
    if(podiumTampons[nom])return Promise.resolve(podiumTampons[nom]);
    if(podiumChargement[nom])return podiumChargement[nom];
    if(!webAudio||!actx)return Promise.resolve(null);
    podiumChargement[nom]=fetch('sons/'+nom+'.flac').then(r=>{if(!r.ok)throw new Error('http');return r.arrayBuffer()}).then(ab=>new Promise((res,rej)=>{
      let fini=false;
      const ok=b=>{if(fini)return;fini=true;res(b)};
      const ko=e=>{if(fini)return;fini=true;rej(e)};
      try{
        const p=actx.decodeAudioData(ab,ok,ko);
        if(p&&p.then)p.then(ok,ko);
      }catch(e){ko(e)}
    })).then(b=>{podiumTampons[nom]=b;return b}).catch(()=>{podiumEchec[nom]=true;preparerPodiumAudio(nom);return null});
    return podiumChargement[nom];
  }
  function preparerPodiumAudio(nom){
    if(podiumAudio[nom])return podiumAudio[nom];
    try{
      const a=new Audio('sons/'+nom+'.flac');
      a.loop=true;a.preload='auto';a.volume=0;a.addEventListener('error',()=>{});
      podiumAudio[nom]=a;
    }catch(e){}
    return podiumAudio[nom];
  }
  function annulerArretPodium(nom){
    if(podiumMinuteurs[nom]){clearTimeout(podiumMinuteurs[nom]);podiumMinuteurs[nom]=null}
  }
  function arreterNoeudPodium(nom,delai){
    if(!podiumNoeuds[nom])return;
    annulerArretPodium(nom);
    podiumMinuteurs[nom]=setTimeout(()=>{
      podiumMinuteurs[nom]=null;
      const x=podiumNoeuds[nom];if(!x)return;
      delete podiumNoeuds[nom];
      try{x.src.stop()}catch(e){}
      try{x.src.disconnect();x.gain.disconnect();if(x.filter)x.filter.disconnect()}catch(e){}
    },Math.max(0,delai*1000));
  }
  function demarrerNoeudPodium(nom){
    if(podiumNoeuds[nom]){annulerArretPodium(nom);return podiumNoeuds[nom]}
    if(!webAudio||!actx||!podiumTampons[nom])return null;
    try{
      const src=actx.createBufferSource();
      src.buffer=podiumTampons[nom];src.loop=true;
      const gain=actx.createGain();gain.gain.value=0;
      let filter=null;
      if(nom===PODIUM_G){
        filter=actx.createBiquadFilter();
        filter.type='lowpass';filter.frequency.value=450;filter.Q.value=0.7;
        src.connect(filter);filter.connect(gain);
      }else src.connect(gain);
      gain.connect(actx.destination);
      src.start(0);
      podiumNoeuds[nom]={src,gain,filter};
      return podiumNoeuds[nom];
    }catch(e){return null}
  }
  function rampePodiumLineaire(param,vers,duree){
    try{
      const now=actx.currentTime;
      if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now);
      else{param.cancelScheduledValues(now);param.setValueAtTime(param.value,now)}
      param.linearRampToValueAtTime(vers,now+Math.max(0.01,duree));
    }catch(e){}
  }
  function rampePodiumConstante(param,vers,tau){
    try{
      const now=actx.currentTime;
      if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now);
      else{param.cancelScheduledValues(now);param.setValueAtTime(param.value,now)}
      param.setTargetAtTime(vers,now,Math.max(0.01,tau));
    }catch(e){}
  }
  function appliquerPodiumWeb(etat){
    if(webAudio&&debloque&&document.visibilityState==='visible')reprendreContexte();
    if(etat==='groove'||etat==='feutre'){
      annulerArretPodium(PODIUM_G);
      const existe=!!podiumNoeuds[PODIUM_G];
      const g=demarrerNoeudPodium(PODIUM_G);
      if(!g)return false;
      const f=podiumNoeuds[PODIUM_F];
      if(f){
        rampePodiumLineaire(f.gain.gain,0,0.25);
        arreterNoeudPodium(PODIUM_F,0.3);
      }
      if(etat==='groove'){
        if(g.filter)rampePodiumConstante(g.filter.frequency,450,0.05);
        if(existe)rampePodiumConstante(g.gain.gain,PODIUM_VOL,0.15);
        else rampePodiumLineaire(g.gain.gain,PODIUM_VOL,0.3);
      }else{
        if(g.filter)rampePodiumConstante(g.filter.frequency,450,0.15);
        rampePodiumConstante(g.gain.gain,PODIUM_VOL*0.5,0.12);
      }
      return true;
    }
    if(etat==='fete'){
      if(!webAudio||!actx||!podiumTampons[PODIUM_F])return false;
      annulerArretPodium(PODIUM_F);
      const f=demarrerNoeudPodium(PODIUM_F);
      if(!f)return false;
      rampePodiumLineaire(f.gain.gain,PODIUM_VOL,0.25);
      const g=podiumNoeuds[PODIUM_G];
      if(g){
        rampePodiumConstante(g.gain.gain,0,0.25);
        arreterNoeudPodium(PODIUM_G,1.3);
      }
      return true;
    }
    for(const nom of PODIUM_NOMS){
      const n=podiumNoeuds[nom];
      if(n){
        rampePodiumLineaire(n.gain.gain,0,0.5);
        arreterNoeudPodium(nom,0.55);
      }
    }
    return true;
  }
  function arreterPodiumAudio(nom,reset){
    const a=podiumAudio[nom];if(!a)return;
    try{a.pause();if(reset)a.currentTime=0}catch(e){}
  }
  function appliquerPodiumRepli(etat){
    const visible=document.visibilityState==='visible';
    if(etat==='groove'||etat==='feutre'){
      arreterPodiumAudio(PODIUM_F,true);
      const g=preparerPodiumAudio(PODIUM_G);
      if(g){
        g.loop=true;g.volume=etat==='feutre'?PODIUM_VOL*0.5:PODIUM_VOL;
        if(visible){const p=g.play();if(p&&p.catch)p.catch(()=>{})}
      }
    }else if(etat==='fete'){
      arreterPodiumAudio(PODIUM_G,true);
      const f=preparerPodiumAudio(PODIUM_F);
      if(f){
        f.loop=true;f.volume=PODIUM_VOL;
        if(visible){const p=f.play();if(p&&p.catch)p.catch(()=>{})}
      }
    }else{
      arreterPodiumAudio(PODIUM_G,true);
      arreterPodiumAudio(PODIUM_F,true);
    }
  }
  function pausePodiumRepli(){
    for(const nom of PODIUM_NOMS){const a=podiumAudio[nom];if(a&&!a.paused){try{a.pause()}catch(e){}}}
  }
  function reprendrePodiumRepli(){
    if(!musiqueOn()||document.visibilityState!=='visible'||determinerModePodium()!=='repli')return;
    if(podiumVu==='groove'||podiumVu==='feutre'){
      const g=preparerPodiumAudio(PODIUM_G);if(!g)return;
      g.loop=true;g.volume=podiumVu==='feutre'?PODIUM_VOL*0.5:PODIUM_VOL;
      if(g.paused){const p=g.play();if(p&&p.catch)p.catch(()=>{})}
    }else if(podiumVu==='fete'){
      const f=preparerPodiumAudio(PODIUM_F);if(!f)return;
      f.loop=true;f.volume=PODIUM_VOL;
      if(f.paused){const p=f.play();if(p&&p.catch)p.catch(()=>{})}
    }
  }
  function determinerModePodium(){
    if(!webAudio||!actx)return 'repli';
    if(podiumEchec[PODIUM_G]||podiumEchec[PODIUM_F])return 'repli';
    return 'web';
  }
  function remettreMusiqueMenu(){
    try{if(musique)musique.currentTime=0}catch(e){}
    podiumResetMenu=false;
  }
  function appliquerPodium(){
    const etat=podiumEtat;
    if(etat===null){
      const aEuPodium=podiumDemande||podiumVu!==null;
      if(!aEuPodium&&!podiumResetMenu)return;
      // la musique de menu reprend du début après tout podium (#113)
      if(musiqueOn())remettreMusiqueMenu();else podiumResetMenu=true;
      appliquerPodiumWeb(null);
      appliquerPodiumRepli(null);
      podiumVu=null;
      podiumDemande=false;
      return;
    }
    if(!musiqueOn()){
      if(podiumVu!==null||podiumNoeuds[PODIUM_G]||podiumNoeuds[PODIUM_F]){appliquerPodiumWeb(null);appliquerPodiumRepli(null)}
      podiumVu=null;
      return;
    }
    if(podiumVu===etat)return;
    if(determinerModePodium()==='repli'){
      appliquerPodiumWeb(null);
      appliquerPodiumRepli(etat);
      podiumVu=etat;
      return;
    }
    const besoin=etat==='fete'?[PODIUM_F]:[PODIUM_G];
    let attend=false;
    for(const nom of besoin){
      if(podiumTampons[nom])continue;
      chargerPodium(nom).then(()=>appliquerPodium());
      attend=true;
    }
    if(attend)return;
    if(determinerModePodium()==='repli'){
      appliquerPodiumWeb(null);
      appliquerPodiumRepli(etat);
      podiumVu=etat;
      return;
    }
    if(appliquerPodiumWeb(etat))podiumVu=etat;
  }
  function podium(etat){
    if(etat!==null&&etat!=='groove'&&etat!=='feutre'&&etat!=='fete')return;
    if(etat===podiumEtat)return;
    podiumEtat=etat;
    if(etat!==null)podiumDemande=true;
    if(!musiqueOn()){if(audioInit)appliquerPodium();return}
    log(etat===null?'podium:off':'podium:'+etat);
    if(audioInit)appliquerPodium(); // #118 : sinon la demande sera appliquée à la fin de initAudio()
  }
  /* coupe les applaudissements et l'ovation en cours avec un fondu de 0,3 s */
  function stopFoule(){
    fouleGen++;
    for(const {src,gain} of fouleNoeuds){
      try{
        rampePodiumLineaire(gain.gain,0,0.3);
        setTimeout(()=>{try{src.stop()}catch(e){};try{src.disconnect();gain.disconnect()}catch(e){}},350);
      }catch(e){try{src.stop()}catch(err){}}
    }
    fouleNoeuds.clear();
    for(const a of fouleAudio){
      try{
        const v0=a.volume,t0=performance.now();
        const min=setInterval(()=>{
          const k=Math.min(1,(performance.now()-t0)/300);
          try{a.volume=Math.max(0,v0*(1-k))}catch(e){}
          if(k>=1){clearInterval(min);try{a.pause()}catch(e){}}
        },30);
      }catch(e){}
    }
    fouleAudio.clear();
  }

  window.KARA_SON={
    musiqueOn:musiqueOn,
    sonsOn:sonsOn,
    setMusique:setMusique,
    setSons:setSons,
    play:play,
    podium:podium,
    stopFoule:stopFoule,
    update:update,
    setContexte:function(fn){contexte=fn},
    setBloque:function(fn){bloque=fn}
  };
  // accès de test (localhost uniquement) : position et durée de la musique de menu (#113)
  if(TEST)window.KARA_SON_TEST={
    musiquePos:function(){try{return musique?musique.currentTime:0}catch(e){return 0}},
    musiqueDur:function(){try{return musique?musique.duration:0}catch(e){return 0}},
    setMusiquePos:function(t){try{if(musique)musique.currentTime=Math.max(0,Math.min(Number(t)||0,(musique.duration||t)-0.1))}catch(e){}}
  };
})();
