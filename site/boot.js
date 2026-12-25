/* Posé tout de suite, avant l'affichage.
   - Sur la télé (appli Android, pas d'écran tactile, grand écran) : mode télé + écran de démarrage.
     Un téléphone n'est jamais pris pour une télé, même si le navigateur intégré se trompe sur l'écran tactile.
   - Pour tester le mode télé dans n'importe quel navigateur (par exemple celui de l'appli « Downloader » sur la télé) :
     ajouter ?tv=1 à l'adresse ; le choix est gardé pour l'onglet.
   - Les polices Google sont demandées sans bloquer l'affichage (une page blanche pouvait rester en attendant leur réponse). */
(function(){
  var d=document.documentElement,forced=false;
  try{if(/[?&]tv=1/.test(location.search))sessionStorage.setItem('kara-tv','1');forced=sessionStorage.getItem('kara-tv')==='1'}catch(e){forced=/[?&]tv=1/.test(location.search)}
  var tv=forced||(/KararouletteApp/.test(navigator.userAgent)&&navigator.maxTouchPoints===0&&Math.min(screen.width,screen.height)>=500);
  if(tv){
    d.classList.add('tv','app');
    // #111 lot 2 : toute la version télé est calculée vers 960×540 puis agrandie pour remplir l'écran
    var fit=function(){
      var w=window.innerWidth||screen.width,h=window.innerHeight||screen.height,s=Math.max(1,Math.min(w/960,h/540));
      d.style.setProperty('--tv-scale',String(s));
      d.style.setProperty('--tv-vw',(w/s)+'px');
      d.style.setProperty('--tv-vh',(h/s)+'px');
    };
    fit();
    window.addEventListener('resize',fit);
    // logo du splash (#118) : préchargé tout de suite à la télé seulement ; sur téléphone/PC l'icône n'est pas demandée
    var pre=document.createElement('link');pre.rel='preload';pre.as='image';pre.href='icon-512.png';document.head.appendChild(pre);
  }
  var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Bungee&family=Manrope:wght@400;600&display=swap';
  document.head.appendChild(l);
})();
