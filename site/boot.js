/* Posé tout de suite, avant l'affichage.
   - Sur la télé (appli Android sans écran tactile) : mode télé + écran de démarrage.
   - Pour tester le mode télé dans n'importe quel navigateur (par exemple celui de l'appli « Downloader » sur la télé) :
     ajouter ?tv=1 à l'adresse ; le choix est gardé pour l'onglet. */
(function(){
  var forced=false;
  try{if(/[?&]tv=1/.test(location.search))sessionStorage.setItem('kara-tv','1');forced=sessionStorage.getItem('kara-tv')==='1'}catch(e){forced=/[?&]tv=1/.test(location.search)}
  if(forced||(/KararouletteApp/.test(navigator.userAgent)&&navigator.maxTouchPoints===0))document.documentElement.classList.add('tv','app');
})();
