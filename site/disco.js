/* Illustrations Disco (#56) : éléments SVG partagés par le bouton et les roues. */
window.KARA_DISCO=(()=>{
  const paint=(id)=>`url(#disco-${id})`;
  const use=(id,attrs='')=>`<use href="#disco-${id}" ${attrs}/>`;
  const sprite=`<svg aria-hidden="true" width="0" height="0" style="position:absolute;overflow:hidden"><defs>
    <radialGradient id="disco-back"><stop offset=".7" stop-color="#d33e82" stop-opacity=".2"/><stop offset="1" stop-color="#d33e82" stop-opacity="0"/></radialGradient>
    <radialGradient id="disco-disc" cx=".43" cy=".35"><stop stop-color="#482037"/><stop offset=".55" stop-color="#201020"/><stop offset="1" stop-color="#0e080f"/></radialGradient>
    <linearGradient id="disco-shine" x1=".85" y1=".1" x2=".1" y2=".85"><stop stop-color="#ff7bad" stop-opacity=".75"/><stop offset=".52" stop-color="#b83d7c" stop-opacity="0"/><stop offset="1" stop-color="#ff83b7" stop-opacity=".64"/></linearGradient>
    <linearGradient id="disco-metal" x2="0" y2="1"><stop stop-color="#fff1d2"/><stop offset=".35" stop-color="#e9b5b4"/><stop offset=".62" stop-color="#7c4c6a"/><stop offset="1" stop-color="#ba7d93"/></linearGradient>
    <linearGradient id="disco-label" x2=".7" y2="1"><stop stop-color="#d32776"/><stop offset="1" stop-color="#5a164c"/></linearGradient>
    <radialGradient id="disco-gold" cx=".42" cy=".12"><stop stop-color="#fff0a0"/><stop offset=".65" stop-color="#ffd23f"/><stop offset="1" stop-color="#f8be24"/></radialGradient>
    <linearGradient id="disco-mic-grille" x2="1" y2=".6"><stop stop-color="#f8d7ba"/><stop offset=".32" stop-color="#9b5b78"/><stop offset=".69" stop-color="#582541"/><stop offset="1" stop-color="#2e1027"/></linearGradient>
    <linearGradient id="disco-mic-body" x2="1" y2="0"><stop stop-color="#fa80aa"/><stop offset=".38" stop-color="#df3878"/><stop offset="1" stop-color="#9c164e"/></linearGradient>
    <pattern id="disco-mic-mesh" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M-1 1 1-1M0 4 4 0M3 5 5 3M0 0l4 4" fill="none" stroke="#35142c" stroke-opacity=".85" stroke-width=".7"/></pattern>
    <symbol id="disco-mic" viewBox="4 5 56 56">
      <g transform="translate(31 35) rotate(44)" stroke="#341229" stroke-width="2.4" stroke-linejoin="round">
        <path d="M-7-10H7L5 24Q4.7 28 1 28h-2q-3.7 0-4-4Z" fill="${paint('mic-body')}"/>
        <path d="m-4 0 1.4 20" fill="none" stroke="#ffa4c3" stroke-width="1.25" stroke-linecap="round"/>
        <path d="M-12-16a12 12 0 0 1 24 0v3q0 6-5 8H-7q-5-2-5-8Z" fill="${paint('mic-grille')}"/>
        <path d="M-10.7-16a10.7 10.7 0 0 1 21.4 0v3q0 5-4 7H-6.7q-4-2-4-7Z" fill="${paint('mic-mesh')}" stroke="none"/>
        <path d="M-8.3-19q1.5-5.3 7.2-6.8m-8 9v1" fill="none" stroke="#fff1d2" stroke-width="1.65" stroke-linecap="round"/>
        <rect x="-9" y="-10" width="18" height="6.5" rx="2.6" fill="${paint('mic-body')}"/>
        <path d="M-5-7.9h7" fill="none" stroke="#ff9ebe" stroke-width="1.1" stroke-linecap="round"/>
      </g>
    </symbol>
    <path id="disco-spark" d="M0-15Q3-3 15 0 3 3 0 15-3 3-15 0-3-3 0-15Z"/>
    <radialGradient id="disco-ball" cx=".28" cy=".2" r=".8"><stop stop-color="#fff5ec"/><stop offset=".45" stop-color="#d7bdff"/><stop offset="1" stop-color="#6c3e99"/></radialGradient>
    <symbol id="disco-danse" viewBox="0 0 80 80">
      <path d="M40 1v12" fill="none" stroke="#fddc96" stroke-width="2.5"/>
      <circle cx="40" cy="41" r="27" fill="${paint('ball')}" stroke="#ffcaed" stroke-width="2"/>
      <path d="M18 26h44M13 36h54M14 47h52M18 57h44M40 14v54m0-54c-22 8-22 45 0 54m0-54c22 8 22 45 0 54" fill="none" stroke="#6b408e" stroke-width="1.25"/>
      <path d="M40 26h12l2 10H40zM19 47h9l3 10H21zM40 57h12l-4 9-8 2z" fill="#ff83c5" opacity=".8"/>
      <path d="M28 26h12v10H25zM40 47h14l-2 10H40z" fill="#fff7eb"/>
      ${use('spark','transform="translate(12 17) scale(.58)" fill="#ffde7d"')}${use('spark','transform="translate(69 58) scale(.6)" fill="#fff0b0"')}
    </symbol>
    <symbol id="disco-rock" viewBox="0 0 80 80">
      <g transform="rotate(37 40 42)" stroke="#35142c" stroke-width="2" stroke-linejoin="round">
        <path d="M33 40 30 30l-8 5 1 15-7 11 26 15 22-18-9-11 2-17-10 3-5 8z" fill="#f65a95"/>
        <path d="m18 59 23 14 20-16-11 4-16-6-4-8z" fill="#ac225d" stroke="none"/>
        <path d="m35 40 13 1-3 10 7 9-12 9-14-9 7-7z" fill="#ffce76"/>
        <path d="M37 17h7v36h-7z" fill="#88502d"/>
        <path d="m36 17-2-12 13-4-2 16z" fill="#f16ead"/>
        <path d="M38.7 14v42m3-46v46" fill="none" stroke="#fff0c1" stroke-width=".8"/>
        <path d="M35 44h11m-12 5h12m-13 9h15" stroke="#fff0d6" stroke-width="2.2" stroke-linecap="round"/>
      </g>
      ${use('spark','transform="translate(16 22) scale(.64)" fill="#ffd974"')}${use('spark','transform="translate(64 62) scale(.55)" fill="#ffaad5"')}
    </symbol>
    <symbol id="disco-emotion" viewBox="0 0 80 80">
      <path d="M36 21C24 7 7 16 7 32c0 14 13 27 30 40l3-24-9-4 8-17z" fill="#fa5b91" stroke="#ffb5ce" stroke-width="2"/>
      <path d="M44 21C55 7 73 15 74 31c1 15-13 29-31 42l6-28-10-4 9-16z" fill="#c94b96" stroke="#ffb5ce" stroke-width="2"/>
      <path d="M14 30q2-9 11-10m27 1q8-6 14 2" fill="none" stroke="#ffead5" stroke-width="3" stroke-linecap="round"/>
      ${use('spark','transform="translate(17 60) scale(.54)" fill="#ffd978"')}${use('spark','transform="translate(67 10) scale(.5)" fill="#ffe2c6"')}
    </symbol>
    <symbol id="disco-hasard" viewBox="0 0 80 80">
      <g transform="rotate(-14 40 42)">
        <rect x="17" y="19" width="46" height="46" rx="11" fill="${paint('gold')}" stroke="#8f5f00" stroke-width="2.5"/>
        <path d="M24 25q6-3 14-2" fill="none" stroke="#fff6c8" stroke-width="3" stroke-linecap="round"/>
        <g fill="#9c164e"><circle cx="29" cy="31" r="4.5"/><circle cx="51" cy="31" r="4.5"/><circle cx="40" cy="42" r="4.5"/><circle cx="29" cy="53" r="4.5"/><circle cx="51" cy="53" r="4.5"/></g>
      </g>
      ${use('spark','transform="translate(13 15) scale(.6)" fill="#ffde7d"')}${use('spark','transform="translate(68 63) scale(.55)" fill="#ffaad5"')}
    </symbol>
    <path id="disco-star" d="M0-24 7-8 24-7 11 4 15 21 0 12-15 21-11 4-24-7-7-8Z"/>
    <symbol id="disco-five" viewBox="0 0 80 80">
      ${use('star','transform="translate(40 43) scale(1.03)" fill="#ffd23f" stroke="#fff0ad" stroke-width="1.5"')}
      ${use('spark','transform="translate(66 23) scale(.63)" fill="#ffafc9"')}${use('spark','transform="translate(16 28) scale(.52)" fill="#ffe1a0"')}
    </symbol>
    <symbol id="disco-ten" viewBox="0 0 80 80">
      ${use('star','transform="translate(29 44) rotate(-13) scale(.85)" fill="#ffc650" stroke="#fff0ad" stroke-width="1.5"')}
      ${use('star','transform="translate(56 29) rotate(15) scale(.68)" fill="#fa94bd" stroke="#ffd1df" stroke-width="1.5"')}
      ${use('spark','transform="translate(59 60) scale(.6)" fill="#ffdf91"')}
    </symbol>
    <symbol id="disco-twenty" viewBox="0 0 80 80">
      ${use('star','transform="translate(40 34) scale(.98)" fill="#ffd23f" stroke="#fff5bb" stroke-width="1.5"')}
      ${use('star','transform="translate(16 52) rotate(-11) scale(.54)" fill="#fc89b8" stroke="#ffd1df" stroke-width="1.5"')}
      ${use('star','transform="translate(64 52) rotate(11) scale(.54)" fill="#fc89b8" stroke="#ffd1df" stroke-width="1.5"')}
      ${use('spark','transform="translate(40 65) scale(.54)" fill="#ffe3a2"')}
    </symbol>
    <symbol id="disco-joker" viewBox="0 0 80 80">
      <rect x="23" y="11" width="35" height="55" rx="6" transform="rotate(-23 40 40)" fill="#6b2b70" stroke="#f8a5da" stroke-width="2"/>
      <g transform="rotate(15 41 41)">
        <rect x="25" y="13" width="36" height="55" rx="6" fill="#ffe8b5" stroke="#ffa8b9" stroke-width="2"/>
        <rect x="29" y="17" width="28" height="47" rx="4" fill="none" stroke="#b8698d" stroke-width="1"/>
        <path d="m32 39 5 9h12l6-9-9 3-3-8-4 8z" fill="#a82865"/>
        <path d="M38 52h11" stroke="#a82865" stroke-width="2" stroke-linecap="round"/>
        <circle cx="33" cy="23" r="2" fill="#a82865"/><circle cx="53" cy="58" r="2" fill="#a82865"/>
      </g>
      ${use('spark','transform="translate(66 13) scale(.62)" fill="#fff0ab"')}
    </symbol>
    <symbol id="disco-perdu" viewBox="0 0 80 80">
      <circle cx="40" cy="40" r="25" fill="#591d40" stroke="#f394b6" stroke-width="2"/>
      <circle cx="40" cy="40" r="20" fill="none" stroke="#ffbfce" stroke-dasharray="2 4"/>
      <path d="m30 30 20 20m0-20L30 50" fill="none" stroke="#ff9bb5" stroke-width="7" stroke-linecap="round"/>
      <path d="M12 16l5 4m49 40 5 4m-2-44-5 4M16 58l-5 4" stroke="#ffdc93" stroke-width="2.5" stroke-linecap="round"/>
    </symbol>
  </defs></svg>`;
  document.body.insertAdjacentHTML('beforeend',sprite);

  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const rotate=a=>`rotate(${a} 256 256)`;
  const circle=(r,attrs,y=256)=>`<circle cx="256" cy="${y}" r="${r}" ${attrs}/>`;
  function grooves(home){
    return `<g fill="none">${repeat(home?44:53,i=>circle(home?139+i*1.91:66+i*3.1,
      i%4===0?'stroke="#e882ae" opacity=".43"':'stroke="#e5c4d2" opacity=".15"'))}</g>`;
  }
  function equalizer(home){
    const bars=home?[19,28,40,23,35,18,30,43,29,21,33,25]:[10,17,26,13,23,9,21,28,15,11,23,15];
    return `<g class="disco-equalizer">${repeat(72,i=>{
      const h=bars[i%bars.length];
      return `<g transform="${rotate(i*5+(home?0:2.5))}"><rect class="disco-bar" x="254" y="${(home?109:59)-h}" width="4" height="${h}" rx="2" fill="${i%12<6?'#ffd761':'#fb6cad'}" style="--lag:-${(i%9)*(home?.051:.063)}s"/></g>`;
    })}</g>`;
  }
  function vinyl(home){
    return circle(home?231:238,`fill="${paint('disc')}" stroke="#794462" stroke-width="2"`)
      +circle(home?225:232,'fill="none" stroke="#bb6f92" stroke-opacity=".67" stroke-width="2"')
      +`<path d="${home?'M256 256 363 59A224 224 0 0 1 479 235ZM256 256 149 453A224 224 0 0 1 33 277Z':'M256 256 368 54A231 231 0 0 1 486 235ZM256 256 144 458A231 231 0 0 1 26 277Z'}" fill="${paint('shine')}" ${home?'':'opacity=".92"'}/>
        <path d="${home?'M256 256 399 83A224 224 0 0 1 442 131ZM256 256 113 429A224 224 0 0 1 70 381Z':'M256 256 404 79A231 231 0 0 1 447 126ZM256 256 108 433A231 231 0 0 1 65 386Z'}" fill="#ffb5ce" opacity=".16"/>`
      +grooves(home);
  }
  function surround(home){
    return circle(256,`fill="${paint('back')}"`)+circle(home?231:239,'fill="#140b17" stroke="#78415f" stroke-width="2"',261);
  }
  function notes(home){
    const positions=home?[[21,111,-15,48],[441,380,12,42],[90,425,-13,41]]:[[28,88,-16,37],[443,403,13,38],[46,410,-15,34]];
    const sparks=home?[[82,80,.55],[468,88,.7],[50,390,.55],[480,366,.55]]:[[80,72,.55],[444,79,.65],[478,377,.5],[32,389,.42]];
    return `<g fill="#ffafdc">${positions.map(([x,y,a,s],i)=>`<g transform="translate(${x} ${y}) rotate(${a})"${i===2?' fill="#ffe27a"':''}><g class="disco-note" style="--lag:-${i*.16}s"><use href="#i-music-notes" width="${s}" height="${s}"/></g></g>`).join('')}
      ${sparks.map(([x,y,s])=>use('spark',`transform="translate(${x} ${y}) scale(${s})"`)).join('')}</g>`;
  }
  const arm=`<g>
    <circle cx="438" cy="124" r="27" fill="#110913" stroke="#e99db7" stroke-width="3"/>
    <circle cx="438" cy="122" r="19" fill="${paint('metal')}" stroke="#512e47" stroke-width="3"/>
    <g fill="none" stroke-linecap="round">
      <path d="M439 124c16 23 24 70 15 105-5 20-24 32-42 45l-22 16" transform="translate(3 5)" stroke="#0a060b" stroke-width="15"/>
      <path d="M439 124c16 23 24 70 15 105-5 20-24 32-42 45l-22 16" stroke="#c4829d" stroke-width="11"/>
      <path d="M439 124c16 23 24 70 15 105-5 20-24 32-42 45l-22 16" stroke="#f6d5d0" stroke-width="3"/>
    </g>
    <circle cx="439" cy="124" r="9" fill="#421f36" stroke="#ffdecf" stroke-width="2"/>
    <g transform="translate(393 289) rotate(-35)">
      <rect x="-24" y="-10" width="39" height="21" rx="4" fill="${paint('metal')}" stroke="#2c1429" stroke-width="3"/>
      <path d="M-18-5h23m-23 5h23" stroke="#552c4a" stroke-width="2"/>
      <path d="m-23 4-9 1 5 6" fill="none" stroke="#ffe0a4" stroke-width="2"/>
    </g>
  </g>`;
  const hub=circle(49,'fill="#99601a" stroke="#2b0d27" stroke-width="4"',260)
    +circle(47,`fill="${paint('gold')}" stroke="#fff0a6" stroke-width="2"`)
    +circle(42,'fill="none" stroke="#ffe578" stroke-width="1.5"')
    +use('mic','x="226" y="226" width="60" height="60"');
  const pointer=`<g class="disco-pointer">
    <path d="M240 24q-2-8 6-8h20q8 0 6 8l-12 43q-4 8-8 0Z" fill="#42132f" stroke="#23081d" stroke-width="6"/>
    <path d="M240 19q-2-8 6-8h20q8 0 6 8l-12 44q-4 8-8 0Z" fill="${paint('gold')}" stroke="#fff0a6" stroke-width="2"/>
    <path d="m248 19 8 29 8-29z" fill="#9e5429" opacity=".66"/>
  </g>`;
  const svg=(cls,attrs,content)=>`<svg class="${cls}" viewBox="0 0 512 512" ${attrs}>${content}</svg>`;
  const home=svg('disco-plate','aria-hidden="true"',surround(true)+vinyl(true)
    +circle(135,`fill="${paint('label')}" stroke="#e68aae" stroke-width="2"`)
    +circle(128,'fill="none" stroke="#ffdac5" stroke-dasharray="2 5"')+equalizer(true)+arm+notes(true));
  const mic='<svg class="disco-mic" viewBox="0 0 56 56" aria-hidden="true">'+use('mic','width="56" height="56"')+'</svg>';
  const wheelBack=surround(false);
  const record=vinyl(false);
  const wheelFront=equalizer(false)+notes(false)+hub+pointer;
  return {home,mic,svg,use,rotate,wheelBack,record,wheelFront};
})();
