/* Posé tout de suite, avant l'affichage : dans l'appli Android sur une télé (pas d'écran tactile), la classe « app » montre l'écran de démarrage. */
if(/KararouletteApp/.test(navigator.userAgent)&&navigator.maxTouchPoints===0)document.documentElement.classList.add('app');
