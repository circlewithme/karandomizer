/* Avatars de Kararoulette : 15 animaux chanteurs dessinés en SVG, sur un fond rond dont on choisit la couleur.
   window.KARA_AVATARS = {
     list:    { id: { name, color } }        → les animaux (color = couleur de fond proposée par défaut)
     colors:  { cle: { name, c1, c2 } }      → les 8 couleurs de fond (dégradé c1 → c2)
     resolve(id)                             → l'identifiant actuel (un ancien id est remplacé par son animal), ou ''
     svg(id, couleur, n)                     → le dessin SVG (n rend les identifiants uniques sur la page)
   } */
(() => {
  const COLORS = {
    magenta: { name: "Magenta", c1: "#ff3d86", c2: "#a80d47" },
    jaune: { name: "Jaune", c1: "#ffe27a", c2: "#f2a516" },
    orange: { name: "Orange", c1: "#ffa94d", c2: "#c2410c" },
    violet: { name: "Violet", c1: "#8b5cf6", c2: "#3b1a7a" },
    bleu: { name: "Bleu", c1: "#5bb8ff", c2: "#1f5fb8" },
    turquoise: { name: "Turquoise", c1: "#3ad6c5", c2: "#0b7f86" },
    vert: { name: "Vert", c1: "#4ade80", c2: "#15803d" },
    nuit: { name: "Nuit", c1: "#3b4cca", c2: "#141c5e" },
  };

  // Les 15 animaux : [nom affiché, couleur de fond proposée]
  const DEF = {
    renard: ["Renard", "violet"],
    panda: ["Panda", "turquoise"],
    flamant: ["Flamant rose", "nuit"],
    chat: ["Chat rockeur", "magenta"],
    lapine: ["Lapine diva", "bleu"],
    grenouille: ["Grenouille crooner", "orange"],
    raton: ["Raton DJ", "jaune"],
    chouette: ["Chouette disco", "vert"],
    lion: ["Lion rockeur", "violet"],
    ours: ["Ours maracas", "turquoise"],
    pingouin: ["Pingouin crooner", "nuit"],
    carlin: ["Carlin", "magenta"],
    licorne: ["Licorne", "bleu"],
    poulpe: ["Poulpe", "orange"],
    koala: ["Koala", "jaune"],
  };
  // Anciens identifiants (personnages supprimés en #73) : remplacés par l'animal correspondant
  const OLD = {
    micro: "renard", disco: "chouette", etoile: "lapine", vinyle: "raton", cassette: "carlin",
    note: "pingouin", guitare: "lion", chat: "chat", couronne: "licorne", coeur: "flamant",
    eclair: "koala", enceinte: "grenouille", casque: "panda", maracas: "ours", projecteur: "poulpe",
  };

  // ---- Dessins des animaux (repris tels quels de la maquette validée) ----
  const ANIM = {};

  const ink = '#23081d';
  const path = (d, fill, width=0, stroke=ink) =>
    `<path d="${d}" fill="${fill}"${width ? ` stroke="${stroke}" stroke-width="${width}"` : ''}/>`;
  const line = (d, color=ink, w=2.4) => path(d,'none',w,color);
  const shape = (d,fill) => path(d,fill,2.55);
  const oval = (x,y,rx,ry,c,w=0) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"${w ? ` stroke="${ink}" stroke-width="${w}"` : ''}/>`;
  const dot = (x,y,r,c='#fff') => oval(x,y,r,r,c);
  const at = (transform,s) => `<g transform="${transform}">${s}</g>`;
  const pair = s => s+at('translate(100 0) scale(-1 1)',s);
  const star = (x,y,r,color='#ffe552') => at(`translate(${x} ${y}) scale(${r/5})`,
    path('M0-6 Q.9-.9 5 0 Q.9.9 0 6 Q-.9.9-5 0 Q-.9-.9 0-6',color)+dot(0,0,.96));
  const badge = (x,y,r,fill) => at(`translate(${x} ${y}) scale(${r/10})`,
    shape('M0-10L3-4 10-3 5 2 6 9 0 6-6 9-5 2-10-3-3-4Z',fill)+
    line('M-5-2L-2-2 0-6','#fffdd1',1.45));
  const song = (x,y,sx=1,sy=sx) => at(`translate(${x} ${y}) scale(${sx} ${sy})`,
    shape('M-10-1Q-1 2 10-1Q9 12 0 13Q-9 12-10-1Z','#570e30')+
    path('M-6 8Q0 3 6 8Q0 15-6 8','#ff5885')+oval(-1.7,8,1.9,.85,'#ffa0aa'));
  const wink = (x,y,c=ink) => at(`translate(${x} ${y})`,
    line('M-7 2Q-1-6 7 1M4-1L7-4',c,3.3));
  const nose = (x,y,fill=ink) => at(`translate(${x} ${y})`,
    shape('M-5-1C-5-4 5-4 5-1Q5 1 0 3Q-5 1-5-1Z',fill)+oval(-1.5,-1.3,1.65,.8,'#ffe4e9'));
  const bow = (y,c,center) => at(`translate(0 ${y})`,
    pair(shape('M50-2Q33-15 33-4Q31 13 40 7L50 2Z',c)+line('M40-1L47 1',ink,1.6)+
      line('M36-3Q36-7 40-5','#ffbdc6',1.45))+oval(50,0,4.7,5,center,2));

  function draw(name,n,paint) {
    let defs = '';
    function gradient(id,colors,radial=false,angle=0) {
      const key = `kara-${name}-${id}-${n}`;
      const type = radial?'radialGradient':'linearGradient';
      const attr = radial?`cx="36%" cy="24%" r="80%"`:
        `x1="0" y1="0" x2="0" y2="1" gradientTransform="rotate(${angle} .5 .5)"`;
      defs += `<${type} id="${key}" ${attr}>`+colors.map((stop,i) => {
        const [c,opacity=1] = Array.isArray(stop)?stop:[stop];
        return `<stop offset="${i/(colors.length-1)}" stop-color="${c}" stop-opacity="${opacity}"/>`;
      }).join('')+`</${type}>`;
      return `url(#${key})`;
    }
    const rad = (id,...colors) => gradient(id,colors,true);
    const lin = (id,...colors) => gradient(id,colors);
    const gold = gradient('or',['#fffec1','#ffe969','#ffba15','#ee7014'],false,-28);
    const pink = rad('rose','#ffafcf','#ff3981','#b50559');
    const black = rad('noir','#554574','#251932','#140f20');
    const milk = rad('creme','#fffef4','#fff3df','#f4acb5');
    const blush = rad('fard','#ff88a5','#ff4c74',['#ff457e',.12]);
    const shadow = lin('ombre',[ink,.72],[ink,.35],[ink,0]);
    const cheek = (x,y) => oval(x,y,6,3.8,blush)+line(`M${x-2} ${y}l1-1m1.5 1l1-1`,'#ffb4bc',1.05);
    const eye = (x,y,iris,scale=1) => part('eye',at(`translate(${x} ${y}) scale(${scale})`,
      oval(0,0,7,8.35,'#fff7ec',2.2)+oval(.4,-.3,5.95,7.65,ink)+
      oval(.7,.5,5.1,6.45,iris)+oval(.65,-1,4.35,5.25,ink)+
      dot(-1.85,-3.45,2.43)+dot(2.85,1.9,1.14)+line('M-2.2 4.8Q-.8 5.9.7 5.65','#fff5bd',.76)))+happyEye(x,y);
    let arms = '';
    const body = paint({rad,lin,gradient,gold,pink,black,milk,shadow,cheek,eye,
      foreground: drawing => { arms = drawing; }});
    const group = content => `<g stroke-linejoin="round" stroke-linecap="round">${content}</g>`;
    const drawing = group(`<defs>${defs}</defs>${body}`);
    return {drawing,arms:group(arms)};
  }

  // #92 : le dessin au repos reste dans le cercle. Les bras animés passent devant.
  const part = (name, drawing) => `<g class="kav-${name}">${drawing}</g>`;
  const below = drawing => `<g class="kav-below" opacity="0">${drawing}</g>`;
  const happyEye = (x,y) => at(`translate(${x} ${y})`,
    `<g class="kav-happy" opacity="0">${line('M-6 2Q0 -7 6 2','#fff7ec',5.5)+line('M-6 2Q0 -7 6 2',ink,3.4)}</g>`);
  // Silhouette dépliée : les deux côtés partagent les mêmes articulations.
  const mirror = drawing => at('translate(100 0) scale(-1 1)',drawing);
  function lowerBody(fur,paw,milk,tail='',feet='',suit='') {
    const foot = feet==='web' ?
      shape('M41 118Q25 114 18 127L26 126 29 132 35 128 43 131Z',paw)+line('M27 126L31 122M35 128L36 123',ink,1.4) :
      feet==='hoof' ? shape('M28 119H44L46 131H25Z',paw)+line('M30 122H40',milk,2) :
      oval(34,125,11,8,paw,2.6)+oval(33,127,5,3,milk)+
      dot(27.5,123,1.7,milk)+dot(32,121.5,1.8,milk)+dot(37,122,1.7,milk);
    const leg = part('leg',
      shape('M33 99Q25 109 29 123L43 123Q48 110 43 99Z',fur)+
      foot);
    const belly = shape('M27 72Q20 78 26 91C17 106 33 111 50 111S83 106 74 91Q80 78 73 72Z',fur)+
      oval(50,91,17,16,milk);
    return below(part('lower',tail+pair(leg)+belly+suit));
  }
  function arm(fur,paw,item='',side='left') {
    // Épaule (32,85), poignet (4,85) dans le repère du bras gauche.
    const drawing = part('arm kav-'+side,
      shape('M33 78Q24 78 19 85L7 78L0 90Q17 111 33 92Q40 85 33 78Z',fur)+
      at('translate(4 85)',part('wrist',part('object',item)+
        oval(0,0,9,8,paw,2.5)+line('M-3 -6L-3 -2M1 -7L1 -3',ink,1.6)+
        line('M-6 2Q-5 5 -2 5','#ffe6ab',1.6))));
    return below(side==='left' ? drawing : mirror(drawing));
  }
  // Pose de chant : épaule, coude arrondi, puis patte et objet dans le même repère.
  const pose = drawing => `<g class="kav-pose" opacity="0">${drawing}</g>`;
  const hand = (x,y,color,item='') => at(`translate(${x} ${y})`,part('hand',part('object',item)+
    oval(0,0,9,8,color,2.5)+line('M-3 -6L-3 -2M1 -7L1 -3',ink,1.6)+
    line('M-6 2Q-5 5 -2 5','#ffe6ab',1.6)));
  function bentArm(fur,paw,item='',side='left') {
    const bent = part('bent kav-'+side,
      shape('M36 81Q32 74 23 82L19 85Q16 79 16 59L3 59Q0 88 12 96Q22 102 34 92Q39 87 36 81Z',fur)+
      line('M19 85L21 89',ink,1.8)+hand(10,58,paw,item));
    return side==='left' ? bent : mirror(bent);
  }
  const singingMouth = (smile,y) => part('mouth', smile+
    `<g class="kav-open" opacity="0">${oval(50,y,5,4,'#540e30',1.5)+oval(50,y+2,3,1.3,'#ff6580')}</g>`);
  const mouth = drawing => part('mouth kav-beat',drawing);
  const gesture = (fur,paw) => part('gesture',
    shape('M35 81Q31 75 21 84L12 72L1 78Q12 107 33 92Q39 87 35 81Z',fur)+
    line('M21 84L18 88',ink,1.8)+hand(5,71,paw));
  const singer = (fur,paw,item) => part('singer',
    shape('M64 82Q59 91 74 99C92 109 98 97 86 83L75 86L78 91Q68 77 64 82Z',fur)+
    hand(80,84,paw,item));
  const dancers = (fur,paw,chant,left='',right='') =>
    arm(fur,paw,left)+arm(fur,paw,right,'right')+pose(chant);
  const dance = (body,lower,head,extra='') =>
    part('rest',body)+lower+part('head',head)+extra;
  const wing = (fur,item='') => part('arm',
    shape('M34 79Q18 89 -4 73Q-4 82 2 85L-2 86Q3 93 9 93L6 96Q26 102 35 90Q39 83 34 79Z',fur)+
    at('translate(4 85)',part('wrist',item)));
  const wings = (fur,chant,item='') => below(wing(fur)+mirror(wing(fur,item)))+pose(chant);
  const raisedWing = fur => part('gesture',
    shape('M35 81Q20 88 5 61Q1 67 5 75L0 72Q0 81 6 86L3 86Q15 105 33 92Q39 89 35 81Z',fur));

  function renard(n) {
    return draw('renard',n,({rad,lin,gold,pink,black,milk,shadow,cheek,eye,foreground})=>{
      const fur = rad('feu','#ffcd57','#ff8122','#ea3d19','#bd1546');
      const iris = lin('iris','#145080','#03b5ac','#75ffcc');
      const mic = lin('grille','#fff596','#ffca21','#e66b0d');
      const coat = shape('M18 105Q20 78 39 70L59 69Q78 75 82 105',fur)+
        path('M28 105L29 90 35 93 33 83 39 75 60 74 68 84 65 93 71 90 69 105',milk)+
        path('M26 82Q47 67 72 80L64 91 47 97 32 92Z',shadow)+
        line('M23 92Q25 84 31 80','#ffcd37',2.8);
      const face = shape(`M23 40Q16 25 22 13Q23 11 26 12Q38 17 42 23
        L46 22 44 17Q51 17 56 22L58 18 62 23Q68 17 76 13Q80 11 80 16Q83 29 77 41
        L81 50 86 53 81 56 87 60Q78 76 52 81Q49 82 46 81Q23 77 13 61
        L19 57 14 54 19 50Z`,fur)+
        pair(path('M24 18Q23 27 27 35L37 27Q33 22 24 18',black)+
          path('M26 22L34 27 30 29 31 30 27 32Z','#ff6580')+
          path('M20 54Q26 43 40 56L50 51 51 79Q27 75 16 61L24 59 20 56 26 56Z',milk))+
        path('M41 56Q50 44 59 56L53 72 46 73Z','#fff2dd')+
        path('M23 14Q18 27 25 38L24 25 24 17 37 22Q29 16 23 14M21 45L17 54 22 51 26 42 31 36Z','#ffe060')+
        path('M78 15Q81 25 74 39L79 48 77 53 84 60Q77 73 58 77Q75 70 79 61L74 57 77 53 71 41 77 29Z','#ff5281')+
        path('M34 30Q44 23 57 26L49 28 46 32 43 29 34 32','#ffda64')+
        pair(line('M30 36Q33 33 37 34',ink,2.2))+
        cheek(26.5,57.4)+cheek(73.5,57.4)+
        eye(35.5,46.6,iris)+eye(64.5,46.6,iris)+
        shape('M45.4 52Q50 50 54.6 52Q56 54 51 57Q50 58 49 57Q44 54 45.4 52Z',black)+
        line('M47.4 52.9L49.4 52.6','#ffd5ca',1.25)+
        mouth(shape('M39 59Q45 61 50 57.4Q55 61 61 59Q60 73 50 75Q41 74 39 59Z','#540e30')+
        path('M43 69Q49 64 57 68Q50 79 43 69',pink)+
        path('M41 60.5L43.4 65 45.3 61M55 61L56.8 64 59 60.6','#fff9da'));
      const microphone = shape('M61 76L74 75 82 105 72 106Z',gold)+
        line('M66 80L69 92','#fff6a2',1.8)+
        line('M64 82L74 79',ink,1.9)+
        oval(67,68,11.3,11.3,mic,2.6)+
        line('M58 66Q64 63 69 59M60 75Q71 72 76 66M61 62Q60 69 68 77M65 59Q65 67 73 74M70 60Q70 64 76 70','#ae4d19',1.2)+
        line('M57 72Q69 69 76 61',ink,3.8)+line('M57 72Q69 69 76 61','#ffe254',1.65)+
        line('M60 64Q62 60 66 60','#fffac2',2);
      const grip = shape('M64 104Q56 92 62 88Q64 86 67 87Q68 83 72 84Q76 81 79 85Q84 92 76 99L75 104',black)+
        line('M67 87L69 91M72 84L74 88',ink,1.6)+line('M77 84Q83 91 76 98','#ff427a',2);
      const tail = shape('M42 110C23 129 -4 112 4 80Q10 93 23 92Q38 92 42 110Z',fur)+
        path('M5 84Q10 92 20 93L13 96 16 101 9 99 5 105Q2 96 5 84Z',milk);
      // Le manche traverse la paume ; micro et doigts pivotent avec le poignet.
      const held = shape('M-4 12V-26H4V12Z',gold)+line('M-2 -10V-22','#fff6a2',1.8)+
        oval(0,-29,10,10,mic,2.5)+line('M-8 -29H8M-5 -35V-23M0 -37V-21M5 -35V-23','#ae4d19',1.25)+
        line('M-9 -26L9 -32',ink,3.5)+line('M-9 -26L9 -32','#ffe254',1.6);
      foreground(dancers(fur,black,gesture(fur,black)+singer(fur,black,at('rotate(-48) scale(.87)',held)),'',held));
      return part('rest',coat)+lowerBody(fur,black,milk,tail)+at('rotate(-6 50 50)',part('head',face))+
        part('rest',at('translate(2 0)',microphone+grip))+
        star(12,39,5)+star(86,39,3.7);
    });
  }

  function panda(n) {
    return draw('panda',n,({rad,lin,gold,pink,black,milk,shadow,cheek,eye,foreground})=>{
      const snow = rad('neige','#ffffff','#fff9fa','#d9c7ea','#bd83b3');
      const iris = lin('iris','#431c89','#ac50ef','#ff9adb');
      const band = line('M14 55C12 -8 88 -8 86 55',ink,10)+
        line('M14 55C12 -8 88 -8 86 55',pink,5)+line('M25 21Q43 1 66 14','#ffc8ea',1.5);
      const body = shape('M15 103Q19 73 44 71L56 71Q82 73 85 103',black)+
        oval(50,97,18,20,snow,2.5)+path('M21 81Q50 68 79 81L69 96H31Z',shadow)+
        pair(shape('M50 88Q31 74 34 89Q31 102 50 92Z',pink)+line('M40 89L47 90','#9e094b',1.6))+
        dot(50,90,5,ink)+dot(50,90,3,gold);
      const face = pair(dot(28,31,13.4,ink)+dot(28,31,10.9,black)+dot(28,31,6.6,'#a24e79'))+
        line('M18 32Q18 22 29 20.5','#ffe969',2.35)+line('M71 20.5Q81 22 82 32','#ff4c8b',2.35)+
        shape('M15 56C17 34 31 23 50 23S83 34 85 56C89 74 70 82 50 82S11 74 15 56Z',snow)+
        path('M20 49Q24 29 47 25Q29 30 26 44L20 60Q18 54 20 49','#ffeb94')+
        path('M65 28Q81 33 84 57Q86 78 55 80Q83 73 79 55Q77 39 65 28','#ff73ab')+
        path('M36 32Q46 25 59 30Q48 29 43 33L41 31Z','#fff')+
        pair(at('rotate(28 34 52)',oval(34,52,11.9,14.4,black))+
          line('M27 37Q30 34 35 35',ink,2.1))+
        eye(35.7,51.3,iris,.92)+eye(64.3,51.3,iris,.92)+
        cheek(29.5,65)+cheek(70.5,65)+
        oval(50,65,11.3,9.8,'#fff8ed')+
        shape('M45.8 57Q50 55.1 54.2 57Q56 59 50 61.5Q44 59 45.8 57',black)+dot(48,57.8,1)+
        mouth(shape('M43 65Q48 66 50 63Q52 66 57 65Q55 74 50 74Q45 74 43 65','#74123a')+
        path('M46.5 70Q50 67 53.5 70Q50 75 46.5 70','#ff729a'))+line('M50 61V63');
      const phones = pair(at('rotate(8 15 54)',
        `<rect x="7" y="39" width="15" height="31" rx="7" fill="${black}" stroke="${ink}" stroke-width="2.5"/>`+
        `<rect x="5" y="41" width="13" height="26" rx="6.5" fill="${pink}" stroke="${ink}" stroke-width="2.5"/>`+
        line('M8 50V47Q8 44 11.5 44','#ffd2d4',2)+
          path('M11 53Q6 48 7 55L11 60 15.5 55Q16 48 11 53',gold)));
      const paws = pair(shape('M20 91Q7 78 12 67Q14 63 17 65Q20 61 22 65Q27 64 26 72L32 83',black)+
          line('M17 65L16 70M22 65L21 70',ink,1.6))+
        line('M14 68Q10 75 20 88','#ffde58',2)+line('M86 68Q90 75 80 88','#ff4192',2);
      foreground(dancers(black,black,pair(bentArm(black,black))));
      return dance(body,lowerBody(black,black,snow,'','',bow(88,pink,gold)),band+face+phones,part('rest',paws))+star(13,25,3.5)+star(87,25,3.5);
    });
  }

  function flamant(n) {
    return draw('flamant',n,({rad,lin,gradient,gold,pink,black,shadow,cheek,eye,foreground})=>{
      const coral = rad('corail','#ffb3af','#ff648b','#ff297b','#bb0d60');
      const shade = gradient('disco',['#200c49','#4a1978','#b52d98','#ff76a0'],false,-15);
      const iris = lin('iris','#4224a3','#48bcdf','#8afdec');
      const neck = shape(`M27 106Q24 90 40 81Q50 76 49 70L44 57 71 53
        Q82 68 64 83Q86 78 94 105`,coral)+
        path('M45 62L69 57Q75 69 62 78L48 85 36 88 47 78Z',shadow)+
        path('M31 102Q28 90 46 80Q56 75 52 61L58 63Q65 77 48 86Q39 91 42 103','#ff9f9e')+
        line('M30 98Q29 90 42 83','#ffde5b',2.8)+
        shape('M57 104Q59 88 72 81Q78 78 83 73Q83 81 77 85Q84 84 87 81L84 91 91 102',pink)+
        path('M61 98Q64 88 78 81L68 92 78 88 71 98','#ff939c');
      const face = shape(`M23 50Q18 29 39 21Q44 19 51 19Q46 12 39 11
        Q52 6 62 15Q65 10 74 11Q68 15 68 20Q84 21 86 32L78 30
        Q91 55 69 66Q62 70 49 68L28 63Z`,coral)+
        path('M25 37Q27 22 55 21L48 12Q58 14 61 20Q38 23 31 38','#ffdf77')+
        path('M65 23Q77 24 82 30L76 28 71 29 76 31 70 33','#ff96af')+
        path('M47 61Q56 70 71 62Q88 53 77 31Q85 54 65 60Z','#fa147f')+
        cheek(65,60.2)+cheek(26,54);
      const glasses = at('rotate(5 50 42)',
        line('M39 42Q46 36 56 42',ink,8)+line('M39 42Q46 36 56 42',gold,3.8)+
        shape('M13 30Q28 28 43 36Q46 48 37 54Q18 61 13 30Z',gold)+
        shape('M50 36Q67 27 88 29Q83 61 59 54Q49 51 50 36Z',gold)+
        path('M17 34Q30 33 40 38Q41 51 31 52Q22 53 17 34Z',shade,1.6)+
        path('M54 38Q66 33 83 33Q77 53 64 52Q54 51 54 38Z',shade,1.6)+
        eye(31,42.7,iris,.76)+eye(64,42.6,iris,.8)+
        line('M22 38L24 39M73 40L77 37',ink,2)+
        `<g opacity=".33">${path('M19 36L25 34.7 35 50 29 51ZM55 38L63 36 72 49 65 51Z','#ffe8ff')}</g>`+
        line('M17 32Q28 31 36 35M58 35Q68 31 83 31','#fff9b2',1.35)+
        star(76,38,5,'#fffef1')+star(23,36,3.1,'#fff')+
        dot(72,45,1.1,'#ffb6f2')+dot(80,35,.9)+dot(36,39,1,'#ffadfb'));
      const bill = mouth(shape('M18 75Q29 71 36 57L54 59Q49 79 18 75Z','#690e38')+
        path('M34 72Q40 67 47 66Q45 70 34 72','#ff7798'))+
        shape('M18 77Q11 54 32 50Q41 45 47 54L55 58Q48 64 37 63Q28 62 18 77Z',gold)+
        shape('M18 77Q12 60 26 53Q33 56 32 64Q24 67 18 77Z',black)+
        line('M19 66Q20 60 25 58','#ac87c4',1.9)+
        line('M31 53Q38 50 42 53','#fffbdc',2.1)+oval(39,55.8,1.8,1.1,ink)+
        line('M53 56L56 59',ink,2.6);
      const rim = line(`M27 106Q24 90 40 81Q50 76 49 70L47 70Q38 77.6 18 75L18 77Q12 60 26 53
        L26 51Q15.5 42 14.15 25.3Q21 25 29 26Q36 20 51 19Q46 12 39 11Q52 6 62 15Q65 10 74 11Q68 15 68 20
        Q84 21 86 31L89 31Q86 43 79 51Q80 57 73 62Q75 72 64 83L72 81Q78 78 83 73Q83 81 77 85L87 81`,
        '#ffefaf',5.35);
      foreground(wings(coral,raisedWing(coral)+mirror(part('gesture',
        shape('M34 79Q12 87 12 45Q3 50 5 66L1 64Q4 101 32 92Z',pink)))));
      const throat = below(shape('M39 87Q53 76 48 53H72Q80 78 58 89Z',coral));
      return dance(rim+neck,lowerBody(coral,gold,pink,'','web')+throat,
        face+at('translate(0 -1.5)',glasses)+bill)+star(24,18,4.6)+star(86,63,5.4);
    });
  }

  function chat(n) {
    return draw('chat',n,({rad,lin,gold,pink,black,shadow,cheek,eye,foreground})=>{
      const fur = rad('fourrure','#635587','#342745','#17122a','#100c1e');
      const iris = lin('iris','#ec530e','#ffad0a','#fff95b');
      const punk = lin('punk','#ff91b2','#ff297b','#c50954');
      const pendant = shape('M41 88Q41 84 50 84T59 88Q58 95 50 99Q42 95 41 88Z',gold)+
        path('M50 86H55L51 89H54L47 96 49 91H46Z',ink);
      const jacket = shape('M14 103Q17 74 45 72L56 72Q83 75 86 103',black)+
        pair(shape('M24 99L22 84 34 76 46 102Z','#48345c'))+
        shape('M31 72L69 72 65 84Q49 91 35 84Z',pink)+
        path('M21 76H79L70 91H30Z',shadow)+pendant;
      const face = shape(`M18 43Q14 27 20 14Q22 11 25 13L41 24Q52 21 61 24
        L76 14Q80 12 81 16Q86 34 81 46L86 50 81 53 85 58
        Q82 78 50 81Q20 79 15 58L19 54 14 51Z`,fur)+
        pair(path('M23 19Q19 27 23 40L35 29Z',pink,2.2)+
          path('M23 40L22 32 26 34 26 30 32 32Z','#ab4b83'))+
        path('M21 15Q16 31 20 43L17 50 22 49 18 59Q23 75 45 79Q27 72 24 58L26 50 22 51 24 44Q18 35 21 15','#ffd34a')+
        path('M78 15Q85 33 79 46L84 50 79 53 83 59Q78 76 55 79Q72 74 77 59L74 54 78 50 75 49Q82 32 78 15','#ff3885')+
        line('M23 15L35 23','#ffdb62',1.6)+
        line('M62 26L77 16','#ff5288',2.3)+
        cheek(26.5,60)+cheek(72,60)+
        eye(35.5,49.5,iris,1.09)+
        line('M28 38Q32 35 37 37M59 38Q64 34 69 36','#b494d6',2.3)+
        part('rest',line('M57 52Q64 41 73 51',ink,5.2)+line('M70 49L74 46',ink,2.7)+
        path('M56 52Q63 39 74 50Q64 45 56 52','#fff1d2'))+below(eye(65,49.5,iris,1.09))+
        shape('M45.8 56Q50 54.5 54.2 56Q54 59 50 61Q46 59 45.8 56Z','#ff6993')+
        mouth(shape('M39 62Q46 65 50 61Q56 65 63 59Q62 74 51 75Q43 75 39 62Z','#680d38')+
        path('M45 71Q51 65 58 69Q52 77 45 71',pink)+
        path('M42 64L47 64 45 68ZM56 63L61 62 59 67Z','#fff9e0'))+
        line('M27 63L11 65M73 63L89 65',ink,3.25)+
        line('M27 63L12 65M73 63L88 65','#ffd1dc',1.2)+
        line('M80 34C89 32 87 44 80 41',ink,5.4)+line('M80 34C89 32 87 44 80 41',gold,2.7);
      const mane = shape(`M33 31Q36 22 43 18L38 15Q47 10 56 13L54 7
        Q69 9 73 21L67 20Q69 26 63 32L62 27Q56 39 40 42L45 33Q38 36 33 31Z`,punk)+
        path('M37 29Q42 21 51 20L45 16 58 16 57 11Q65 13 69 18L61 17 63 21Q46 19 37 29','#ffb37c')+
        line('M43 25L50 22','#ffd5c1',1.8);
      const tail = line('M34 104Q1 114 10 85',ink,12)+line('M34 104Q1 114 10 85','#48345c',7);
      foreground(dancers(fur,fur,gesture(fur,fur)+bentArm(fur,fur,'','right')));
      return dance(jacket,lowerBody(fur,fur,pink,tail,'',pendant),
        at('rotate(5 50 50)',face+mane))+star(12,38,4.7);
    });
  }
  function lapine(n) {
    return draw('lapine',n,({rad,lin,pink,gold,shadow,cheek,eye,foreground})=>{
      const fur = rad('lilas','#fffefc','#fff0ff','#ddc9fb','#ac7acb');
      const velvet = rad('velours','#c55af0','#7620b4','#44085e');
      const iris = lin('iris','#3d158e','#963bfa','#72f3ff');
      const dress = shape('M18 105Q20 78 50 76Q80 78 82 105',velvet)+
        pair(shape('M45 87Q42 97 32 93Q22 94 23 85Q16 80 21 73Q21 65 34 67L50 81Z',pink)+
          path('M25 76Q28 85 35 81Q31 90 40 89Q29 94 25 86L27 84Q20 82 25 76','#ff99c8'))+
        path('M24 72H76L64 94H36Z',shadow)+
        path('M44 85L50 93 56 85','#ffda7c')+star(50,94,4.4);
      const head = shape(`M30 41Q14 13 29 10Q41 9 45 35L55 34
        Q58 4 72 10Q83 15 69 40C78 47 78 52 81 60
        Q87 83 50 84Q14 84 19 61Q21 48 30 41Z`,fur)+
        path('M33 39Q21 16 30 15Q36 14 41 36Z',pink)+
        path('M59 35Q63 11 71 15Q77 18 65 38Z',pink)+
        line('M27 14Q21 19 30 37M24 54Q19 67 24 72','#ffe168',2.55)+
        line('M72 13Q80 17 68 39M74 49Q89 76 61 81','#ff589d',2.5)+
        path('M35 41Q51 31 66 40L55 39 48 43 48 40Z','#fff')+
        pair(line('M31 46Q34 43 38 45','#8d517d',1.9))+
        cheek(28,66)+cheek(72,66)+
        line('M30 54L26 50M32 51L30 47',ink,2.4)+eye(36,56.5,iris)+part('rest',wink(64,57))+below(eye(64,56.5,iris))+
        mouth(song(50,68,.76,.88)+
        path('M47 68H53V72H47Z','#fffdf4'))+
        nose(50,64,'#ff6e95')+badge(70,36,11.1,gold)+star(75,32,3.3,'white');
      foreground(dancers(fur,fur,pair(gesture(fur,fur))));
      return dance(dress,lowerBody(fur,fur,velvet,'','',star(50,95,7)),at('rotate(-4 50 55)',head))+star(13,44,5.3)+star(88,57,3.8);
    });
  }

  function grenouille(n) {
    return draw('grenouille',n,({rad,lin,black,gold,shadow,cheek,eye,foreground})=>{
      const skin = rad('pomme','#efff82','#9ce939','#31c453','#098574');
      const chin = rad('gorge','#fffbaa','#fff491','#ebaf42');
      const iris = lin('iris','#b93e1a','#ff9411','#fff561');
      const ruby = rad('rubis','#ff91a0','#f3204a','#a40043');
      const jacket = shape('M15 103Q19 71 50 71T85 103',black)+
        path('M30 78H70L50 109Z','#ffffea')+
        pair(shape('M26 82L36 76 47 103 29 94 32 90Z','#453661'))+
        path('M24 72H76L65 92H35Z',shadow)+dot(50,97,1.9,ink)+bow(85,ruby,gold);
      const head = shape(`M18 43Q14 16 31 16Q43 15 45 28Q50 27 55 28
        Q58 14 71 16Q87 19 82 43C98 57 80 78 50 78S2 57 18 43Z`,skin)+
        path('M16 53Q25 45 50 49Q75 45 84 53Q85 76 50 76T16 53',chin)+
        line('M21 39Q17 23 29 19M17 47Q11 54 19 62','#fff873',2.9)+
        line('M72 19Q84 22 80 42M84 49Q89 62 68 72','#ff6793',2.4)+
        pair(oval(32.4,34,11.95,13.4,'#ffffe4')+oval(46.3,44,1.3,1.7,'#268043')+
          dot(21,46,2,'#24ab48')+dot(25.4,44,1.15,'#248752'))+
        eye(33.1,34,iris,1.25)+eye(66.9,34,iris,1.25)+cheek(23,53)+cheek(77,53)+
        mouth(shape('M26 55Q48 60 74 54Q66 72 50 73Q35 73 26 55Z','#621333')+
        path('M35 63Q44 55 53 64Q61 61 65 64Q50 79 35 63',ruby)+
        oval(44,63.4,4,1.4,'#ffb1b2'))+line('M24 57L27 54M73 53L76 56',ink,2.1);
      foreground(dancers(skin,skin,bentArm(skin,skin)+mirror(gesture(skin,skin))));
      return dance(jacket,lowerBody(skin,skin,chin,'','web',bow(86,ruby,gold)),at('rotate(4 50 50)',head))+star(11,35,4.3)+star(90,36,4.6);
    });
  }

  function raton(n) {
    return draw('raton',n,({rad,lin,black,milk,gold,pink,shadow,cheek,eye,foreground})=>{
      const silver = rad('acier','#d6e8ff','#8492bb','#48547d','#392c50');
      const cyan = rad('cyan','#b3ffff','#23e6df','#0876c1');
      const iris = lin('iris','#232686','#2777ff','#3ffffa');
      const body = shape('M16 106Q19 66 50 64T84 106',cyan)+path('M25 68H75L67 90H33Z',shadow);
      const head = line('M14 51C12-5 87-9 87 49',ink,9.5)+line('M14 51C12-5 87-9 87 49',cyan,4.7)+
        pair(shape('M20 42Q7 17 24 19Q36 18 41 33Z',silver)+
          path('M22 37Q14 15 36 29Z',black))+
        shape('M16 48Q24 25 44 24L42 20 52 23 57 20 58 25Q79 28 84 48L89 54 84 56 88 60Q76 74 50 79Q24 75 12 60L16 56 11 54Z',silver)+
        path('M16 57L27 44 50 59 74 44 85 58Q76 70 50 78Q25 73 16 57Z',milk)+
        pair(path('M17 46Q28 29 43 42Q48 48 50 48V58Q43 56 38 61Q24 65 17 51Z',black)+
          path('M20 41Q34 25 43 39Q34 36 20 45','#f5efff'))+
        line('M17 27Q14 20 25 21M20 44L17 51M22 65L36 72','#ffe66e',2.35)+
        line('M76 22Q84 20 83 31M81 43L84 52M80 64L66 71','#ff5b99',2.35)+
        cheek(27,61)+cheek(73,61)+eye(35,50,iris,.95)+eye(65,50,iris,.95)+
        nose(50,58,black)+singingMouth(line('M50 61V64Q55 69 62 62M50 64Q46 68 42 65'),68)+
        pair(at('rotate(10 14 49)',
          `<rect x="7" y="35" rx="6" width="14" height="28" fill="${black}" stroke="${ink}" stroke-width="2.55"/>`+
          `<rect x="5" y="39" rx="4" width="10" height="20" fill="${cyan}" stroke="${ink}" stroke-width="2.25"/>`+
          line('M8.5 46V51','#e8fffe',2.3)));
      const record = oval(50,94,32,14,ink,2.5)+oval(50,91,32,13.4,pink,2.55)+
        oval(50,91,29,11,black,1.6)+oval(50,91,21,7,'none',1.35)+
        path('M25 86L39 89 43 87 35 82ZM57 94L64 100 74 96 62 92Z','#7762b2')+
        oval(50,91,11,4.8,gold,1.8)+oval(50,91,2.2,1.25,ink);
      const paw = shape('M20 88Q18 79 27 76Q37 74 40 82Q40 86 36 86Q34 90 30 88Q27 91 24 89Z',silver)+
        line('M36 86L34 82M30 88L28 84',ink,1.6);
      const held = at('rotate(-45) scale(.57 1.05) translate(-50 -104)',record);
      const scratch = part('scratch',
        shape('M35 80Q24 72 14 88C7 102 26 104 39 94L34 85L26 89Z',silver)+
        at('translate(9 9) scale(.81 .88)',record)+hand(33,84,silver));
      foreground(arm(silver,silver,held)+arm(silver,silver,'','right')+
        pose(bentArm(silver,silver,'','right')+scratch));
      return part('rest',body)+lowerBody(silver,black,milk)+at('rotate(-4 50 50)',part('head',head))+
        part('rest',record+paw)+star(87,69,4.7);
    });
  }

  function chouette(n) {
    return draw('chouette',n,({rad,lin,gradient,gold,shadow,cheek,eye,foreground})=>{
      const feather = rad('violet','#da91ff','#8248c5','#47226f','#261944');
      const chest = rad('plume','#ffefdf','#ffbee2','#f675a7');
      const iris = lin('iris','#da4617','#ffa711','#ffff83');
      const mirror = gradient('miroir',['#e8ffff','#77f9ff','#8390ff','#fc7eff','#9f23ac'],false,-30);
      const body = shape('M16 103Q17 59 50 59T84 103',feather)+
        oval(50,91,20,24,chest)+path('M18 63H82L71 88H29Z',shadow);
      const head = shape(`M18 38Q12 27 19 14Q25 24 39 21Q50 17 61 21Q75 24 81 14
        Q88 27 82 38C96 70 62 76 50 77S5 70 18 38Z`,feather)+
        pair(path(`M50 45Q28 19 18 42Q10 63 42 71L50 75Z`,chest)+
          path('M21 25Q25 30 36 29L29 32 32 34Q23 33 21 25','#ea9ff9')+
          oval(33,48,14.7,16.3,'#fff9ec',2.15))+
        line('M20 19Q15 28 19 37M17 49Q14 61 30 68','#ffea71',2.6)+
        line('M80 19Q85 28 81 37M83 49Q86 61 70 68','#ff58a4',2.6)+
        path('M41 25L46 27 50 24 54 27 59 25 50 36Z','#bd7af7')+
        eye(34.5,48.5,iris,1.34)+eye(65.5,48.5,iris,1.34)+
        cheek(28,64)+cheek(72,64)+shape('M43.5 58Q50 50 56.5 58L50 68Z',gold)+
        line('M47 58L50 56.5','#fff9bd',1.45)+
        `<g class="kav-mouth kav-open" opacity="0">${shape('M45 60H55L50 69Z','#74123a')}</g>`;
      const ball = oval(50,87,15.7,15.7,mirror,2.55)+
        path('M42 75L47 72 45 81 40 82ZM45 81L53 80 53 88 45 88ZM59 87L65 86 63 94 58 95Z','#e7ffff')+
        path('M35 87L40 89 42 96 37 94ZM53 80L59 81 60 88 53 88ZM45 95L53 96 52 102 46 101Z','#6557e1')+
        line('M36 81Q50 78 64 81M35 86Q50 90 65 86M37 94Q50 99 63 94M44 73Q36 86 44 101M48 72Q43 86 48 102M52 72Q55 86 52 102M56 73Q64 86 56 101','#583b88',1.1)+
        star(42,80,5,'#fff')+star(59,90,3.5,'white');
      const tips = pair(shape('M19 82Q29 73 38 83Q42 87 37 88Q40 93 35 93Q37 98 32 98Q20 95 19 82Z',feather)+
          line('M27 80Q33 80 35 83','#da89fe',1.9));
      foreground(wings(feather,part('singer',at('translate(0 -3)',ball+tips)),at('translate(-50 -95)',ball)));
      return dance(body,lowerBody(feather,gold,chest),head,part('rest',ball+tips))+star(10,38,4.6)+star(88,65,4.1);
    });
  }
  function lion(n) {
    return draw('lion',n,({rad,lin,black,gold,milk,shadow,cheek,eye,foreground})=>{
      const mane = rad('fauve','#ff9623','#fb4625','#b51332','#69062e');
      const honey = rad('miel','#fff68a','#ffbd27','#ed691c');
      const iris = lin('iris','#23509c','#38b499','#abff4d');
      const body = shape('M16 104Q23 70 50 70T84 104',black)+
        path('M33 87H67L50 107Z',honey)+
        pair(shape('M22 85L33 79 45 102 27 94Z','#4a3158')+dot(32,90,2,gold));
      const head = shape(`M46 16L52 16 61 14 70 11 75 20 85 23 84 34 92 39 89 50
        94 58 86 65 87 75 75 77 70 87 59 85 50 93 41 85 29 88 25 79
        14 75 15 66 7 59 12 50 8 40 17 34 15 25 26 21 30 13 39 16Z`,mane)+
        path('M30 16L26 24 17 27 21 34 11 41 15 50 10 58 18 66 19 74 28 76 31 84 31 72 23 64 24 55 18 57 22 45 17 45 25 38 22 28Z','#ffac29')+
        path('M72 18L74 28 82 26 80 36 90 40 85 50 91 57 82 64 84 72 74 75 68 84 67 77 77 67 76 61 85 55 80 54 84 42 75 37Z','#ff4373')+
        pair(oval(25,34,10.7,10,honey,2.4)+dot(25,34,6,'#9b3931'))+
        shape('M22 50Q26 26 50 27Q75 26 78 50Q83 63 68 70L57 77 50 80 42 77 32 70Q18 64 22 50Z',honey)+
        path('M30 58Q41 52 50 58Q59 52 70 58Q68 73 50 78Q32 73 30 58Z',milk)+
        path('M61 35L54 51 62 51 57 64 74 45 67 45 72 35Z','#ed1646')+
        cheek(28,59)+cheek(72,59)+eye(36,48.5,iris)+part('rest',wink(64,49))+below(eye(64,48.5,iris))+
        line('M29 36Q35 34 40 38M58 39L67 35',ink,2.65)+
        mouth(song(50,62,1.08,1.05)+path('M41 63H46L44 68ZM54 63H59L56 68Z','#fff'))+
        nose(50,58,black)+
        shape('M32 29Q39 23 39 16L44 18 43 9 52 14 59 7 60 16 69 14Q67 27 53 34L54 29 44 35 45 29Z',black)+
        path('M44 21L47 24 47 16 52 21 57 14 57 21 63 19Q58 27 47 30L50 25 41 27Z','#ef1c58')+
        line('M48 22L51 25 56 19','#ff9d79',1.9);
      const tail = line('M35 105Q9 118 9 91',ink,8)+line('M35 105Q9 118 9 91','#ffbd27',4)+oval(9,88,5,8,mane,2);
      foreground(dancers(honey,honey,bentArm(honey,honey)+mirror(gesture(honey,honey))));
      return dance(body,lowerBody(honey,honey,milk,tail),at('rotate(-6 50 50)',head))+star(12.5,26,3.8)+star(91,66,3.6);
    });
  }

  function ours(n) {
    return draw('ours',n,({rad,lin,black,gold,pink,milk,shadow,cheek,eye,foreground})=>{
      const fur = rad('brun','#ffc171','#d77c38','#984024','#642039');
      const iris = lin('iris','#3b1261','#9740be','#ff97ca');
      const jade = rad('jade','#9dffea','#17d7b1','#09798e');
      const body = shape('M18 105Q20 70 50 70T82 105',fur)+oval(50,97,18,19,milk)+
        path('M23 70H77L65 92H35Z',shadow)+shape('M30 78Q50 84 70 78L51 96Z',jade)+
        path('M38 83L50 90 61 83Q52 86 38 83','#adffdf');
      const head = pair(oval(26,28,12.7,12.7,fur,2.65)+oval(26,28,7.3,7.3,'#fd7780',1.8))+
        line('M16 29Q15 19 26 17.8','#ffe77b',2.55)+line('M84 29Q85 19 74 17.8','#ff6096',2.55)+
        shape('M17 51Q19 27 42 22L39 18 48 20 51 15 56 21Q81 24 83 51Q89 79 50 80T17 51Z',fur)+
        path('M24 43Q28 29 45 25L39 30 47 28Q33 32 24 43','#ffd37b')+
        line('M23 41L20 50M78 42Q83 54 79 61','#ffbf56',2.1)+
        line('M67 28Q79 34 81 50','#ff5698',2.7)+
        pair(line('M29 36Q33 33 37 35','#601d26',2.45))+
        eye(35.5,47,iris,.99)+eye(64.5,47,iris,.99)+
        oval(50,63,15.2,13.3,milk)+cheek(27.5,59)+cheek(72.5,59)+
        oval(50,56.5,7.1,4.8,black,1.85)+oval(48,55.1,2.8,1.25,'#ffcfcf')+
        singingMouth(line('M50 61V65Q44 72 40 65M50 65Q56 72 60 65'),69);
      const shake = color => at('rotate(-16 19 68)',
        shape('M16 61H22L23 92Q19 96 15 92Z',gold)+
        shape('M19 43C6 43 5 69 19 70C33 69 32 43 19 43Z',color)+
        path('M10 53Q19 50 28 53L29 60Q19 57 9 60Z',gold,1.55)+
        line('M12 57L15 54 19 57 23 54 26 57','#c43447',1.6)+
        line('M14 50Q15 47 18 46.5','#fffcdc',1.9));
      const held = color => at('scale(.82) translate(-23 -82)',shake(color));
      const raised = color => at('translate(-23 -83)',shake(color));
      foreground(arm(fur,fur,held(pink))+arm(fur,fur,held(jade),'right')+
        pose(bentArm(fur,fur,raised(pink))+bentArm(fur,fur,raised(jade),'right')));
      return part('rest',body)+lowerBody(fur,fur,milk)+part('head',head)+
        part('rest',shake(pink)+mirror(shake(jade))+
        pair(shape('M34 99Q39 89 31 82Q33 77 28 75Q19 72 17 79Q15 84 20 90Z',fur)+
          line('M30 81Q28 79 24 80M28 86Q26 84 21 85','#57182e',1.7))+
        line('M25 76Q17 76 19 83','#ffde64',2.2)+line('M75 76Q83 76 81 83','#ff6796',2.2))+
        star(10,36,4.5)+star(90,36,4.5);
    });
  }

  function pingouin(n) {
    return draw('pingouin',n,({rad,lin,gradient,black,milk,gold,shadow,cheek,eye,foreground})=>{
      const blue = rad('bleu','#5877c9','#233879','#141637','#100f25');
      const iris = lin('iris','#15365c','#009ee4','#74fff5');
      const red = rad('rouge','#ff6c7d','#dc153d','#76022c');
      const metal = gradient('chrome',['#7892ba','#f7feff','#9ba0c6','#535680'],false,-80);
      const body = shape('M14 106Q14 71 50 68Q86 71 86 106',blue)+
        oval(50,97,21,24,milk)+path('M23 69H77L65 92H35Z',shadow)+
        bow(85,red,gold)+dot(50,96,1.85,ink);
      const head = shape('M17 54Q19 19 50 19Q82 19 83 54Q86 79 50 79T17 54Z',blue)+
        path('M50 45C29 20 12 60 28 69Q50 84 72 69C88 60 71 20 50 45Z',milk)+
        line('M22 39Q16 57 23 65','#ffe468',2.4)+line('M78 39Q86 62 74 69','#ff6a92',2.55)+
        eye(36.5,51.2,iris,.95)+eye(63.5,51.2,iris,.95)+cheek(29,62)+cheek(71,62)+
        mouth(shape('M39 61L61 61Q52 82 39 61Z','#86103a')+path('M45 66Q50 62 55 66Q50 73 45 66','#ff7690'))+
        shape('M38 61Q49 51 62 61Q49 66 38 61Z',gold)+line('M45 59L49 58','#fffbc4',1.5)+
        at('rotate(8 50 30)',
          shape('M28 29L31 13Q32 7 41 8Q46 11 52 9Q67 5 68 12L72 29Z',black)+
          path('M30 20Q47 17 70 20L71 28H29Z',red,1.8)+
          shape('M15 27Q48 23 84 27Q77 38 52 34Q31 32 15 27Z',black)+
          line('M34 16Q34 10 40 12L47 14','#968ac0',1.95)+line('M22 28L42 27','#ffe175',1.45)+
          line('M66 31L78 29','#ff5492',1.9));
      const mic = at('rotate(-16 70 77)',
        shape('M67 84H73V105H67Z',metal)+
        line('M59 74V79Q59 89 70 89T81 79V74',ink,4.9)+
        line('M59 74V79Q59 89 70 89T81 79V74',gold,2.2)+
        `<rect x="61.5" y="59" width="17" height="25" rx="8.5" fill="${metal}" stroke="${ink}" stroke-width="2.5"/>`+
        line('M63 66H68M72 66H77M62 71H68M72 71H78M63 76H68M72 76H77',ink,2.1)+
        line('M66 63L69 62','#fff',1.55));
      const held = at('translate(-75 -95)',mic);
      foreground(wings(blue,raisedWing(blue)+singer(blue,blue,at('translate(1 2) rotate(-17) scale(.8)',held)),held));
      return dance(body,lowerBody(blue,gold,milk,'','web',bow(86,red,gold)),
        at('rotate(-3 50 50)',head),part('rest',mic))+star(12,44,5.25)+star(86,45,3.7);
    });
  }

  function carlin(n) {
    return draw('carlin',n,({rad,lin,black,gold,pink,milk,shadow,cheek,eye,foreground})=>{
      const biscuit = rad('sable','#fff5b6','#f3c384','#cf7952');
      const mask = rad('masque','#79434d','#442538','#27172a');
      const iris = lin('iris','#601a71','#da2697','#ff9761');
      const ruby = lin('verre','#662072','#db348e','#ff9e92');
      const collar = shape('M25 77Q50 84 75 77L69 89Q50 94 31 89Z',pink)+
        path('M21 71H79L65 90H30Z',shadow)+oval(50,91,7,7,gold,2.2)+star(50,91,4,'#fffada');
      const body = shape('M16 106Q18 72 50 71T84 106',biscuit)+collar;
      const head = shape('M17 49Q13 17 50 17T83 49Q91 81 50 82T17 49Z',biscuit)+
        pair(shape('M31 22Q20 16 12 35Q8 46 16 51Q23 53 23 40Q23 32 34 27Z',mask)+
          line('M34 33Q41 31 44 35','#ae6145',2.3))+
        line('M15 46Q10 35 23 25M19 59Q20 68 30 74','#ffde5c',2.6)+
        line('M85 46Q90 35 77 25M81 59Q80 68 70 74','#ff5195',2.6)+
        line('M41 27Q50 23 59 27','#b96b52',2.5)+
        path('M29 59Q32 53 44 53H56Q68 53 71 59Q71 77 50 79Q29 77 29 59',mask)+
        cheek(26.5,63)+cheek(73.5,63)+
        mouth(shape('M43 69Q42 83 50 83Q58 83 57 69Z',pink)+line('M50 71V76','#a61553',1.65))+
        pair(oval(42,65,10,7.7,mask,1.9)+dot(38,64,1,ink)+dot(42,67,.85,ink))+
        line('M44 47Q50 42 56 47',ink,7.2)+line('M44 47Q50 42 56 47',gold,3.3)+
        pair(shape('M32 38C21 27 7 41 17 52L32 65 46 52C56 40 42 27 32 38Z','#ff3966')+
          path('M32 43C23 31 13 43 21 51L32 60 43 50C50 42 40 32 32 43Z',ruby,1.35)+
          line('M18 42Q20 36 26 38','#ffd6c4',1.75))+
        eye(32.2,48.5,iris,.86)+eye(67.8,48.5,iris,.86)+
        oval(50,59.7,7.35,4.9,black,1.9)+oval(48.3,58,2.7,1.05,'#ffe9e2');
      foreground(dancers(biscuit,biscuit,bentArm(biscuit,biscuit)+mirror(gesture(biscuit,biscuit))));
      return dance(body,lowerBody(biscuit,mask,milk,'','',collar),at('rotate(5 50 50)',head))+star(13,60,4)+star(84,26,4.2);
    });
  }
  function licorne(n) {
    return draw('licorne',n,({rad,lin,gradient,pink,gold,shadow,cheek,eye,foreground})=>{
      const pearl = rad('perle','#fffaff','#e9fcff','#b8daf9','#aa90e1');
      const muzzle = rad('museau','#ffe0ee','#ffadd6','#ee77b5');
      const iris = lin('iris','#4824af','#1ba3ff','#43ffed');
      const rainbow = gradient('arc',['#ff397b','#ff985b','#ffec60','#32e7cd','#4489ff','#9438c8'],false,-12);
      const mane = shape(`M23 39Q14 52 16 63Q18 76 9 76Q14 89 30 88L32 99H73L84 86
        78 85Q89 81 90 69Q82 71 83 58Q88 36 68 29Z`,rainbow)+
        path('M76 41Q85 49 81 64Q80 72 87 73Q83 82 71 83L66 74Z',pink)+
        path('M20 53Q22 73 14 77L23 80 37 74Z','#ff468f')+
        shape('M30 105Q29 88 38 73H63Q76 89 72 105',pearl)+
        path('M35 72H67L70 96H30Z',shadow)+
        shape('M31 84Q52 92 69 84L70 90Q50 98 30 90Z',pink)+badge(50,93,6,gold);
      const head = shape(`M25 42Q16 29 22 17Q31 18 38 31Q50 26 62 31Q69 18 78 17
        Q84 29 75 42Q86 59 70 71L62 80Q50 87 38 80L30 71Q14 59 25 42Z`,pearl)+
        pair(path('M26 23Q24 35 30 39L35 35Z',pink))+
        line('M23 21Q20 30 27 42M23 51Q21 60 29 66','#ffe272',2.55)+
        line('M77 21Q80 30 73 42M77 51Q79 60 71 66','#ff609c',2.55)+
        pair(line('M29 51L25 47M31 48L29 45',ink,2.4))+
        cheek(29,63)+cheek(71,63)+eye(36,54,iris)+eye(64,54,iris)+
        oval(50,71.5,16.3,11.7,muzzle,2.2)+
        pair(oval(41.8,68,1.55,2,'#762855'))+
        singingMouth(line('M44 74Q50 81 56 74',ink,2.6),76)+
        shape('M26 41Q31 23 54 25Q70 22 76 44Q66 39 61 36Q52 44 38 42L41 38Q32 42 26 41Z',rainbow)+
        line('M33 36Q36 32 41 31M60 28L64 29','#fff9c3',1.8)+
        shape('M41 32L48.5 6Q50 3 51.5 6L59 32Q50 38 41 32Z',gold)+
        line('M44 24Q49 25 55 20M42.5 30Q51 31 57 26M46 17Q50 17 53 13','#aa521b',1.6)+
        line('M49 10L45 28','#fffbc4',1.6)+star(54,22,3.7,'white');
      const tail = shape('M40 104Q12 78 7 110L1 117Q15 124 40 104Z',rainbow);
      foreground(dancers(pearl,gold,pair(gesture(pearl,gold))));
      return dance(mane,lowerBody(pearl,gold,muzzle,tail,'hoof',badge(50,93,6,gold)),
        at('rotate(-5 50 50)',head))+star(11,39,4.7)+star(78,74,4.6,'#fff');
    });
  }

  function poulpe(n) {
    return draw('poulpe',n,({rad,lin,black,gold,pink,shadow,cheek,eye,foreground})=>{
      const jelly = rad('gelee','#ffb3db','#f75caf','#bb2da1','#6b1a92');
      const iris = lin('iris','#204884','#0cb1ba','#a1fff1');
      const mic = at('translate(0 4) rotate(-5 16 60)',
        shape('M11 46H21L19 68H13Z',black)+line('M16 54V66','#fa6eae',2.6)+
        shape('M10 45H22V51H10Z',gold)+oval(16,39,8.35,8.5,gold,2.5)+
        line('M12 33Q10 39 13 45M19 33Q21 39 19 45','#c77613',1.2)+
        line('M8 39H24',ink,2.55)+line('M11.5 36Q13 33 16 33','#fffcce',1.65));
      const arms = pair(shape('M43 69C26 84 26 59 19 58Q7 56 8 67Q9 72 16 69C19 89 35 92 46 86Z',jelly)+
        path('M14 67Q19 64 21 73Q24 84 37 81L37 86Q21 88 16 68Z','#ffb8b2')+
        dot(23,79,1.55,'#ab2979')+dot(28,82,1.55,'#ab2979'))+
        shape('M22 105Q20 83 35 77L37 66H63L65 77Q80 83 78 105',jelly)+
        path('M31 68H69L62 91H38Z',shadow)+
        pair(shape('M50 104Q52 89 42 79Q27 75 23 87Q19 97 31 97Q37 97 36 89Q41 93 39 104',jelly)+
          path('M24 89Q26 95 32 91Q36 87 39 92L38 102H30L29 96Q22 96 24 89','#ffacbc')+
          line('M27 86Q29 83 33 83','#ffbfda',1.65));
      const head = shape('M20 51Q18 16 45 15Q77 11 80 45Q84 76 50 78Q17 77 20 51Z',jelly)+
        path('M25 43Q29 20 49 18Q27 17 22 43L25 59Z','#ffe16f')+
        line('M65 21Q79 30 78 50Q79 67 62 73','#ff759f',2.8)+
        at('rotate(-36 35 26)',oval(35,26,6,2.65,'#ffecdb'))+
        dot(28.5,33.2,1.8,'#ffead9')+
        dot(63,30,3.5,'#c02483')+dot(69.5,35,2.1,'#ae2687')+dot(57,25,1.65,'#e52c7d')+
        pair(line('M29 40Q31 36 36 36','#69104f',2.25))+
        eye(35.5,51.5,iris,1.04)+eye(64.5,51.5,iris,1.04)+
        cheek(30,63.5)+cheek(70,63.5)+
        mouth(oval(50,63.3,8.4,9.3,'#ffad94',2.4)+oval(50,63.3,4.25,5.6,'#600938',1.55)+
        path('M46.8 65Q50 62 53.1 65Q50 71 46.8 65',pink)+line('M45 59L47 57','#ffefc3',1.4));
      const held = at('translate(-16 -63)',mic);
      const tentacles = pair(part('leg',shape('M48 78C18 62 35 110 9 96Q4 116 29 111Q28 130 14 116C18 144 47 127 43 108Z',jelly)+
        line('M34 111Q35 122 25 125M16 104L21 105','#ffacbc',3)+dot(40,100,2)))+
        shape('M30 74Q23 88 38 102Q44 109 40 122Q53 118 50 106Q54 121 63 119Q56 109 65 96Q77 84 70 74Z',jelly);
      const curl = part('gesture',shape('M41 78Q20 93 19 74L8 76Q10 111 42 91Z',jelly)+
        line('M17 90Q22 96 32 92','#ffacbc',3)+hand(13,75,jelly,at('rotate(70)',held)));
      foreground(dancers(jelly,jelly,pair(curl),held,held));
      return dance(arms,below(part('lower',tentacles)),head,part('rest',pair(mic+
        shape('M19 58Q9 56 8 64Q8 71 16 69Q23 68 20 63L16 63',jelly)+
        line('M11 63Q12 60 16 60','#ffbfda',1.45))))+
        star(23,18,4.7)+star(77,18,4.2);
    });
  }

  function koala(n) {
    return draw('koala',n,({rad,lin,black,milk,gold,pink,shadow,cheek,eye,foreground})=>{
      const fur = rad('cendre','#effefc','#a9cece','#6f969f','#525575');
      const iris = lin('iris','#382560','#4569e7','#63ffce');
      const body = shape('M16 104Q19 71 50 71T84 104',fur)+oval(50,97,17,20,milk)+
        path('M23 69H77L67 93H32Z',shadow);
      const head = pair(shape(`M35 28Q23 15 13 26Q7 31 9 39L5 38 10 46 7 47Q11 54 22 55L36 42Z`,fur)+
        path('M30 33C19 16 4 41 20 49L28 46Z',pink)+
        path('M17 51L13 43 18 45 17 39 24 40 27 48Z','#f8fff8'))+
        line('M11 39Q9 25 24 23','#ffe06a',2.7)+line('M89 39Q91 25 76 23','#ff549d',2.7)+
        shape(`M18 54Q19 30 41 26L39 21 48 24 51 18 55 24 61 22 61 27
          Q80 32 82 54Q86 79 50 81T18 54Z`,fur)+
        path('M23 47Q26 30 45 29L39 34 47 33Q28 40 23 47','#d6ffff')+
        line('M20 54Q19 65 29 71','#ffe472',2.85)+line('M80 54Q81 65 71 71','#ff5e92',2.85)+
        oval(50,66,14,12,milk)+eye(33.5,51.2,iris,.97)+part('rest',wink(67,52))+below(eye(67,51.2,iris,.97))+
        pair(line('M29 40Q32 37 36 39','#40505f',2.2))+
        cheek(28,62)+cheek(72,62)+singingMouth(line('M44 68Q50 75 56 68',ink,2.65),70)+
        shape('M42 60Q42 46 50 46Q58 46 58 60Q58 65 50 65T42 60Z',black)+
        oval(47.8,51,2.2,2.75,'#dcd7ff')+
        at('translate(70 31)',Array.from({length:5},(_,i)=>at(`rotate(${72*i})`,oval(0,-5,4,5.7,pink,1.65))).join('')+
          dot(0,0,4.5,ink)+dot(0,0,3,gold));
      const drum = at('translate(63 86) rotate(-18) scale(.86) translate(-61 -86)',
        oval(61,86,20.5,17.1,pink,2.65)+oval(61,86,16.3,13.3,gold,1.95)+
        oval(61,86,13,10.5,'#fff2c5',1.65)+
        path('M50 89Q54 77 67 79Q54 74 50 89','#ecb17e')+
        Array.from({length:8},(_,i)=>{
          const a=i*Math.PI/4;
          return at(`translate(${61+18.6*Math.cos(a)} ${86+15.2*Math.sin(a)}) rotate(${45*i})`,
            oval(0,0,2.95,4.55,gold,1.65)+line('M0-2V2','#fffddd',1.15));
        }).join('')+star(61,86,6,'#ff9420'));
      const held = at('translate(-63 -98)',drum);
      foreground(dancers(fur,fur,gesture(fur,fur)+singer(fur,fur,at('translate(-3 5) scale(.9)',held)),'',held));
      return dance(body,lowerBody(fur,fur,milk),at('translate(0 -3) rotate(-6 50 50)',head),part('rest',drum+
        shape('M22 94Q22 82 38 81Q45 75 49 81Q54 81 53 87Q55 91 48 94Q36 100 30 103',fur)+
        line('M49 81L45 84M53 87L48 89',ink,1.65)+line('M26 87L33 84','#ffe890',2.15)))+
        star(12,63,4.3)+star(88,59,3.9);
    });
  }

  ANIM.renard = renard;
  ANIM.panda = panda;
  ANIM.flamant = flamant;
  ANIM.chat = chat;
  ANIM.lapine = lapine;
  ANIM.grenouille = grenouille;
  ANIM.raton = raton;
  ANIM.chouette = chouette;
  ANIM.lion = lion;
  ANIM.ours = ours;
  ANIM.pingouin = pingouin;
  ANIM.carlin = carlin;
  ANIM.licorne = licorne;
  ANIM.poulpe = poulpe;
  ANIM.koala = koala;

  const list = {};
  for (const [id, [name, color]] of Object.entries(DEF)) list[id] = { name, color };
  function resolve(id) {
    if (typeof id !== "string") return "";
    if (DEF[id]) return id;
    const o = OLD[id];
    return o && DEF[o] ? o : "";
  }
  let seq = 0;
  function svg(id, color, n) {
    id = resolve(id);
    if (!id) return "";
    const c = COLORS[color] || COLORS[DEF[id][1]];
    const k = "av-" + id + "-" + (n === undefined || n === null || n === "" ? "x" + (++seq) : n);
    const animal = ANIM[id](k);
    const opening = `<clipPath id="${k}top"><path d="M-20 -60H120V50H100A50 50 0 0 1 0 50H-20Z"/></clipPath>`;
    const frame = ` class="kav-frame" style="--opening:url(#${k}top)"`;
    const body = part('animal',animal.drawing);
    const arms = part('animal kav-front kav-'+id,animal.arms);
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="${k}" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="${c.c1}"/><stop offset="1" stop-color="${c.c2}"/></radialGradient><clipPath id="${k}c"><circle cx="50" cy="50" r="50"/></clipPath>${opening}</defs><circle cx="50" cy="50" r="50" fill="url(#${k})"/><g clip-path="url(#${k}c)"${frame}>${body}</g>${arms}</svg>`;
  }
  window.KARA_AVATARS = { list, colors: COLORS, svg, resolve };
})();
