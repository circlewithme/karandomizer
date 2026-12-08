/* Posé tout de suite, avant l'affichage.
   - Sur la télé (appli Android, pas d'écran tactile, grand écran) : mode télé + écran de démarrage.
     Un téléphone n'est jamais pris pour une télé, même si le navigateur intégré se trompe sur l'écran tactile.
   - Pour tester le mode télé dans n'importe quel navigateur (par exemple celui de l'appli « Downloader » sur la télé) :
     ajouter ?tv=1 à l'adresse ; le choix est gardé pour l'onglet.
   - Les polices Google sont demandées sans bloquer l'affichage (une page blanche pouvait rester en attendant leur réponse). */
(function(){
  // Maquette jetable (issue #17) : sur un aperçu Netlify, ouvrir directement la maquette télé.
  // Ajouter ?app=1 à l'adresse pour forcer la vraie application.
  if(location.hostname.indexOf('deploy-preview-')===0&&location.search.indexOf('app=1')<0){location.replace('maquette-tele.html'+location.search);return}
  var d=document.documentElement,forced=false;
  try{if(/[?&]tv=1/.test(location.search))sessionStorage.setItem('kara-tv','1');forced=sessionStorage.getItem('kara-tv')==='1'}catch(e){forced=/[?&]tv=1/.test(location.search)}
  var tv=forced||(/KararouletteApp/.test(navigator.userAgent)&&navigator.maxTouchPoints===0&&Math.min(screen.width,screen.height)>=500);
  if(tv)d.classList.add('tv','app');
  var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Bungee&family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
})();
