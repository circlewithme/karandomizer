/* Page d'ESSAI jetable (issue 18) : la vidéo YouTube seule, sans calque, rideau ni cadre de l'appli.
   Sans ?v= : page « vide » (noir + texte d'aide), qui sert de référence de la box : si elle est déjà
   lente, le problème vient de l'appareil, pas des effets de l'appli.
   Aucune dépendance à app.js : le nécessaire est recopié ici. Tout ce fichier se supprime d'un bloc. */
(function(){
  var d=document,pre=d.querySelector('#diag pre'),fpsEl=d.querySelector('#diag .fps'),
    warn=d.querySelector('#diag .dw'),msg=d.getElementById('msg'),zone=d.getElementById('zone');
  var v='';
  try{v=new URLSearchParams(location.search).get('v')||''}catch(e){v=(location.search.match(/[?&]v=([A-Za-z0-9_-]{11})/)||[])[1]||''}
  v=String(v).trim();
  var play=/^[A-Za-z0-9_-]{11}$/.test(v);   /* sans vidéo valide : page vide, on mesure quand même */
  if(play)msg.hidden=true;

  /* compteurs : ils tournent même sans vidéo (c'est justement la référence de la box) */
  var N={},lastT=0,winStart=performance.now(),startAt=winStart;
  function reset(){
    var t=performance.now();
    N={frames:0,frameWin:0,maxGap:0,maxGapWin:0,slow100:0,slow100Win:0,slow250:0,slow250Win:0,
      msg:0,msgWin:0,lastMsg:0,frozenSince:0,freezeVideo:0,freezeVideoMax:0,lastCur:-1,lastCurAt:0,
      keys:0,keyLast:'—',keyCode:0,keyDelay:0,keyDelayMax:0};
    winStart=t;startAt=t;lastT=0;
  }
  reset();
  function frame(t){
    if(lastT>0){
      var g=t-lastT;
      N.frames++;N.frameWin++;
      if(g>N.maxGap)N.maxGap=g;
      if(g>N.maxGapWin)N.maxGapWin=g;
      if(g>100){N.slow100++;N.slow100Win++}
      if(g>250){N.slow250++;N.slow250Win++}
    }
    lastT=t;requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* même échange que le lecteur de l'appli : on frappe à la porte jusqu'à ce que YouTube réponde.
     ATTENTION : fwin = la fenêtre de l'iframe ; nos propres écouteurs sont sur window. */
  var HOST='https://www.youtube-nocookie.com',fwin=null,ready=false,state=-1,cur=0,dur=0;
  if(play){
    var f=d.createElement('iframe');
    f.src='https://www.youtube-nocookie.com/embed/'+v+'?autoplay=1&playsinline=1&rel=0&controls=0&fs=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin='+encodeURIComponent(location.origin);
    f.title='Vidéo karaoké (essai)';
    f.setAttribute('allow','autoplay; encrypted-media; fullscreen; picture-in-picture');
    f.setAttribute('allowfullscreen','');
    f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
    zone.appendChild(f);
    fwin=f.contentWindow;
    if(fwin){
      var n=0;
      var hello=setInterval(function(){
        if(ready||++n>120){clearInterval(hello);return}
        post({event:'listening'});cmd('addEventListener',['onStateChange']);
      },250);
    }
    window.addEventListener('message',function(e){
      if(e.origin!==HOST||!fwin||e.source!==fwin)return;
      var o;try{o=typeof e.data==='string'?JSON.parse(e.data):e.data}catch(x){return}
      if(!o||typeof o!=='object')return;
      ready=true;
      var i=o.info,now=performance.now();
      N.msg++;N.msgWin++;N.lastMsg=now;
      if(o.event==='onStateChange'&&typeof i==='number')state=i;
      else if(i&&typeof i==='object'){
        if(typeof i.playerState==='number')state=i.playerState;
        if(typeof i.currentTime==='number'&&i.currentTime!==N.lastCur){N.lastCur=i.currentTime;N.lastCurAt=now}
        if(typeof i.duration==='number'&&i.duration>0)dur=i.duration;
      }
    });
  }
  function post(o){try{if(fwin)fwin.postMessage(JSON.stringify(Object.assign({},o,{id:1,channel:'widget'})),HOST)}catch(e){}}
  function cmd(fn,args){post({event:'command',func:fn,args:args||[]})}

  function active(){
    var a=d.activeElement;if(!a||a===d.body)return 'body';
    var c=(typeof a.className==='string'&&a.className.trim())?'.'+a.className.trim().split(/\s+/)[0]:'';
    return a.tagName.toLowerCase()+(a.id?'#'+a.id:c);
  }
  window.addEventListener('keydown',function(e){
    var k=e.key||'',c=e.keyCode||e.which||0,now=performance.now();
    N.keys++;N.keyLast=k||('code '+c);N.keyCode=c;
    var dl=now-e.timeStamp;
    if(dl>=0&&dl<60000){N.keyDelay=dl;if(dl>N.keyDelayMax)N.keyDelayMax=dl}
    if(k==='Escape'||k==='Backspace'||k==='GoBack'||c===8||c===461){e.preventDefault();history.back();return}
    if(!play)return;   /* page vide : les autres touches ne font rien */
    if(k==='Enter'||c===13||c===23){
      e.preventDefault();
      if(state===1||state===3){cmd('pauseVideo');state=2}
      else if(state===0){cmd('seekTo',[0,true]);cmd('playVideo')}
      else cmd('playVideo');
    }else if(k==='ArrowLeft'||k==='Left'||c===37){
      e.preventDefault();cur=Math.max(0,cur-10);cmd('seekTo',[cur,true]);
    }else if(k==='ArrowRight'||k==='Right'||c===39){
      e.preventDefault();cur=Math.min(Math.max(0,dur-1),cur+10);cmd('seekTo',[cur,true]);
    }
  },true);
  /* bouton Retour de la télécommandé / du téléphone (appli Android) */
  var A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(A&&A.addListener)A.addListener('backButton',function(){history.back()});

  var ETAT={0:'fin',1:'lecture',2:'pause',3:'tampon',[-1]:'—'};
  function tick(){
    var now=performance.now(),el=Math.max(0.5,(now-startAt)/1000),wl=Math.max(0.5,(now-winStart)/1000);
    if(now-winStart>=10000){N.frameWin=0;N.maxGapWin=0;N.slow100Win=0;N.slow250Win=0;N.msgWin=0;winStart=now}
    if(play&&state===1&&N.lastCurAt&&now-N.lastCurAt>2000){
      if(!N.frozenSince){N.frozenSince=N.lastCurAt;N.freezeVideo++}
      var fd=now-N.frozenSince;if(fd>N.freezeVideoMax)N.freezeVideoMax=fd;
    }else if(N.frozenSince)N.frozenSince=0;
    var fps=Math.round(N.frameWin/wl),tot=Math.round(N.frames/el);
    fpsEl.textContent=fps+' images/s — '+(fps>=25?'bon':fps>=15?'moyen':'très saccadé')+(tot!==fps?'  (moyenne '+tot+'/s)':'');
    var a=d.activeElement,inIf=a&&a.tagName==='IFRAME',has=d.hasFocus();
    warn.textContent=play&&!inIf&&!has?'PAGE SANS FOCUS':'';
    warn.classList.toggle('on',!!warn.textContent);
    var L=play?
      ['PAGE VIDÉO SEULE — essai (aucun calque)']:
      ['PAGE VIDE — aucune vidéo, aucun effet (référence de la box)'];
    L.push('TROU    plus long '+Math.round(N.maxGapWin)+' ms · >100 ms : '+N.slow100Win+' · >250 ms : '+N.slow250Win+'  [10 s]');
    if(play){
      L.push('YOUTUBE '+Math.round(N.msgWin/wl)+' msg/s · dernier il y a '+(N.lastMsg?((now-N.lastMsg)/1000).toFixed(1)+' s':'—')+' · état '+(ETAT[state]||'—')+(ready?'':' · pas de réponse'));
      if(N.freezeVideo)L.push('GEL VIDÉO '+N.freezeVideo+' · plus long '+Math.round(N.freezeVideoMax)+' ms'+(N.frozenSince?' · ⛔ FIGÉE':''));
      else L.push('TÂCHES  vidéo figée : jamais');
    }
    L.push('TOUCHES '+N.keys+' · dernière '+N.keyLast+' ('+N.keyCode+') · reçue +'+Math.round(N.keyDelay)+' ms · max +'+Math.round(N.keyDelayMax)+' ms');
    L.push('APPAREIL Chrome · '+(navigator.hardwareConcurrency||'?')+' cœurs · '+(navigator.deviceMemory||'?')+' Go · ×'+(window.devicePixelRatio||1)+' pixels · fenêtre '+innerWidth+'×'+innerHeight+' · actif '+active());
    pre.textContent=L.join('\n');
  }
  setInterval(tick,500);
})();
