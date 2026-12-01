/* Flat illustration set (100x100). Abstract symbols only: no faces or figures. */
window.ICONS = (() => {
const G = '#F2B233', O = '#E8873A', R = '#E5484D', GR = '#2FA56E', LG = '#7CCB8F', T = '#1FA2A0', BR = '#7A4E2D', B = '#3B7DD8', LB = '#8FC1F0', D = '#2C2F3A', GY = '#9AA3B5', C = '#F7EBD0';
const I = {
  star: `<g transform="translate(50 50)"><rect x="-30" y="-30" width="60" height="60" rx="6" fill="${G}"/><rect x="-30" y="-30" width="60" height="60" rx="6" fill="${G}" transform="rotate(45)"/><circle r="18" fill="${C}"/><circle r="10" fill="${O}"/></g>`,
  hourglass: `<rect x="24" y="12" width="52" height="9" rx="4" fill="${BR}"/><rect x="24" y="79" width="52" height="9" rx="4" fill="${BR}"/><path d="M30 21h40c0 18-14 22-14 29s14 11 14 29H30c0-18 14-22 14-29S30 39 30 21z" fill="${LB}"/><path d="M36 30h28c-3 8-10 11-14 15-4-4-11-7-14-15zM34 77c2-9 10-14 16-16 6 2 14 7 16 16z" fill="${G}"/>`,
  light: `<g fill="${G}"><path d="M50 14l6 24 24 6-24 6-6 24-6-24-24-6 24-6z"/><path d="M78 62l3 10 10 3-10 3-3 10-3-10-10-3 10-3z" fill="${O}"/><path d="M24 64l2.5 8 8 2.5-8 2.5L24 85l-2.5-8-8-2.5 8-2.5z" fill="${LB}"/><circle cx="80" cy="22" r="4" fill="${LB}"/></g>`,
  book: `<path d="M14 26c12-4 24-3 36 4v56c-12-7-24-8-36-4z" fill="${T}"/><path d="M86 26c-12-4-24-3-36 4v56c12-7 24-8 36-4z" fill="#178583"/><path d="M20 30c9-2 18-1 26 3v46c-8-4-17-5-26-3z" fill="${C}"/><path d="M80 30c-9-2-18-1-26 3v46c8-4 17-5 26-3z" fill="#EFE0BE"/><path d="M25 42h16M25 50h16M25 58h12M59 42h16M59 50h16M59 58h12" stroke="${GY}" stroke-width="3" stroke-linecap="round"/>`,
  sun: `<g transform="translate(50 50)"><g fill="${G}">${Array.from({ length: 12 }, (_, i) => `<path d="M-4 -40L0 -26L4 -40Z" transform="rotate(${i * 30})"/>`).join('')}</g><circle r="22" fill="${G}"/><circle r="15" fill="${C}"/><circle r="9" fill="${O}"/></g>`,
  coins: `<g><ellipse cx="50" cy="80" rx="24" ry="7" fill="#C98A1E"/><rect x="26" y="66" width="48" height="14" fill="${G}"/><ellipse cx="50" cy="66" rx="24" ry="7" fill="#C98A1E"/><rect x="26" y="52" width="48" height="14" fill="${G}"/><ellipse cx="50" cy="52" rx="24" ry="7" fill="#FFD36B"/></g><path d="M50 44c-10-7-16-12-16-19 0-5 4-9 9-9 3 0 5 2 7 4 2-2 4-4 7-4 5 0 9 4 9 9 0 7-6 12-16 19z" fill="${R}"/>`,
  house: `<path d="M50 14L12 48h10v38h56V48h10z" fill="${GR}"/><path d="M28 50L50 30l22 20v30H28z" fill="${C}"/><path d="M50 72c-9-6-14-10-14-16 0-4 3-7 7-7 3 0 5 2 7 4 2-2 4-4 7-4 4 0 7 3 7 7 0 6-5 10-14 16z" fill="${R}"/>`,
  sprout: `<ellipse cx="50" cy="84" rx="26" ry="7" fill="${BR}"/><path d="M48 84V46h4v38z" fill="${GR}"/><path d="M50 50C46 32 30 24 14 28c2 16 18 26 36 22z" fill="${GR}"/><path d="M50 46c4-18 20-28 38-24-2 18-20 28-38 24z" fill="${LG}"/>`,
  bowl: `<path d="M12 50h76c0 20-17 34-38 34S12 70 12 50z" fill="${GR}"/><path d="M12 50h76" stroke="#23845A" stroke-width="6" stroke-linecap="round"/><ellipse cx="36" cy="44" rx="11" ry="8" fill="${G}"/><ellipse cx="54" cy="41" rx="12" ry="9" fill="#FFD36B"/><ellipse cx="70" cy="45" rx="10" ry="7" fill="${G}"/><path d="M28 58h44" stroke="${C}" stroke-width="4" stroke-linecap="round"/>`,
  road: `<circle cx="72" cy="28" r="10" fill="${G}"/><path d="M10 56l22-26 18 20 12-12 28 30v18H10z" fill="${GR}"/><path d="M40 92l8-44h4l8 44z" fill="${D}"/><path d="M50 56v6M50 70v8M50 84v6" stroke="${C}" stroke-width="3" stroke-linecap="round"/>`,
  ask: `<path d="M14 18h72a8 8 0 018 8v38a8 8 0 01-8 8H44L26 88V72H14a8 8 0 01-8-8V26a8 8 0 018-8z" fill="${GR}"/><circle cx="50" cy="45" r="17" fill="${G}"/><path d="M50 36v18M41 45h18" stroke="${D}" stroke-width="5" stroke-linecap="round"/>`,
  chain: `<g fill="none" stroke="${GY}" stroke-width="8"><rect x="10" y="40" width="30" height="20" rx="10"/><rect x="60" y="40" width="30" height="20" rx="10"/></g><path d="M44 34l4 10M56 34l-4 10M44 66l4-10M56 66l-4-10" stroke="${G}" stroke-width="4" stroke-linecap="round"/><path d="M38 50h4M58 50h4" stroke="${GY}" stroke-width="8"/>`,
  prayer: `<path d="M16 88V58h68v30z" fill="${T}"/><path d="M28 58c0-16 10-24 22-30 12 6 22 14 22 30z" fill="${G}"/><rect x="47" y="14" width="6" height="16" fill="${G}"/><circle cx="50" cy="12" r="4" fill="${G}"/><path d="M42 88V72a8 8 0 0116 0v16z" fill="${C}"/><rect x="8" y="40" width="6" height="48" fill="#178583"/><rect x="86" y="40" width="6" height="48" fill="#178583"/>`,
  zakah: `<path d="M8 64h22l18 8c4 2 4 8 0 9l-14-2" fill="none" stroke="${BR}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 58h22c10 0 18 6 26 10l20-8c6-2 10 4 5 8L60 88H8z" fill="#D9A06B"/><circle cx="58" cy="30" r="16" fill="${G}"/><circle cx="58" cy="30" r="10" fill="none" stroke="#C98A1E" stroke-width="3"/><circle cx="80" cy="44" r="9" fill="#FFD36B"/>`,
  handshake: `<path d="M6 40l18-10 26 18-8 8z" fill="${B}"/><path d="M94 40L76 30 50 44l10 12z" fill="${T}"/><path d="M28 46l20 22c4 4 10 0 7-5l6 5c4 4 10-1 6-6l4 3c4 3 9-2 5-6L60 44 50 40 38 46z" fill="#D9A06B"/><path d="M24 34l14 12" stroke="#2D63AE" stroke-width="2"/>`,
  drop: `<path d="M50 12C40 30 24 46 24 62a26 26 0 0052 0c0-16-16-32-26-50z" fill="${B}"/><path d="M38 64a12 12 0 0012 12" stroke="${LB}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  mountain: `<path d="M6 86l30-50 14 20 12-16 32 46z" fill="${GY}"/><path d="M36 36l8 12-8-2-6 6zM62 40l8 12-7-2-5 4z" fill="${C}"/><circle cx="76" cy="22" r="8" fill="${G}"/>`,
  shield: `<path d="M50 10l34 12v24c0 22-14 36-34 44C30 82 16 68 16 46V22z" fill="${B}"/><path d="M50 18l26 9v19c0 17-11 28-26 35z" fill="#2D63AE"/><path d="M50 32l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="${G}"/>`,
  moon: `<path d="M62 14a36 36 0 1 0 22 58A30 30 0 0 1 62 14z" fill="${G}"/><circle cx="74" cy="30" r="3" fill="${LB}"/><circle cx="82" cy="46" r="2" fill="${LB}"/>`,
  tree: `<rect x="45" y="58" width="10" height="30" fill="${BR}"/><circle cx="50" cy="40" r="26" fill="${GR}"/><circle cx="34" cy="50" r="14" fill="${LG}"/><circle cx="66" cy="50" r="14" fill="${LG}"/><circle cx="58" cy="30" r="4" fill="${R}"/><circle cx="40" cy="36" r="4" fill="${R}"/>`,
  water: `<path d="M8 40c10-8 18 8 28 0s18 8 28 0 18 8 28 0M8 58c10-8 18 8 28 0s18 8 28 0 18 8 28 0M8 76c10-8 18 8 28 0s18 8 28 0 18 8 28 0" stroke="${B}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
  fire: `<path d="M50 90c-18 0-28-12-28-26 0-16 14-22 14-40 10 6 14 14 14 22 4-4 6-10 6-16 12 10 22 22 22 34 0 14-10 26-28 26z" fill="${O}"/><path d="M50 90c-9 0-14-6-14-13 0-8 8-12 10-20 8 6 18 12 18 20 0 7-5 13-14 13z" fill="${G}"/>`,
  scale: `<rect x="47" y="18" width="6" height="62" fill="${BR}"/><rect x="30" y="80" width="40" height="8" rx="3" fill="${BR}"/><rect x="16" y="24" width="68" height="5" rx="2" fill="${BR}"/><path d="M20 28l-10 26h20zM80 28l-10 26h20z" fill="none" stroke="${GY}" stroke-width="2"/><path d="M8 54a12 7 0 0024 0zM68 54a12 7 0 0024 0z" fill="${G}"/>`,
  heart: `<path d="M50 86C26 68 12 56 12 38c0-12 9-22 21-22 8 0 13 4 17 10 4-6 9-10 17-10 12 0 21 10 21 22 0 18-14 30-38 48z" fill="${R}"/><path d="M28 34a8 8 0 018-8" stroke="#FFB3B5" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  eye: `<path d="M6 50c12-20 28-30 44-30s32 10 44 30c-12 20-28 30-44 30S18 70 6 50z" fill="${C}" stroke="${T}" stroke-width="5"/><circle cx="50" cy="50" r="16" fill="${T}"/><circle cx="50" cy="50" r="7" fill="${D}"/><circle cx="55" cy="45" r="3" fill="#fff"/>`,
  ear: `<path d="M34 14c22-6 42 8 40 32-2 14-14 18-16 28-2 12-12 16-20 12" fill="none" stroke="${O}" stroke-width="10" stroke-linecap="round"/><path d="M42 40c4-8 18-6 18 4 0 8-8 8-10 14" fill="none" stroke="${O}" stroke-width="6" stroke-linecap="round"/><path d="M80 30c6 6 6 18 0 24M88 22c10 10 10 30 0 40" stroke="${B}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  key: `<circle cx="30" cy="50" r="18" fill="${G}"/><circle cx="30" cy="50" r="7" fill="${C}"/><path d="M46 46h44v8h-8v12h-8V54h-6v8h-8v-8H46z" fill="${G}"/>`,
  lamp: `<path d="M20 70c0-12 14-18 30-18s30 6 30 18z" fill="${G}"/><path d="M80 66c8 0 12-6 10-12" stroke="${G}" stroke-width="5" fill="none"/><path d="M14 66l-6-6" stroke="${G}" stroke-width="5" stroke-linecap="round"/><rect x="28" y="70" width="44" height="8" rx="4" fill="#C98A1E"/><path d="M50 50c-6-6-6-14 0-22 6 8 6 16 0 22z" fill="${O}"/><circle cx="50" cy="38" r="20" fill="${G}" opacity=".18"/>`,
  people: `<circle cx="30" cy="34" r="10" fill="${T}"/><circle cx="70" cy="34" r="10" fill="${B}"/><circle cx="50" cy="28" r="11" fill="${G}"/><path d="M14 78c0-14 7-24 16-24s16 10 16 24zM54 78c0-14 7-24 16-24s16 10 16 24z" fill="#178583"/><path d="M32 82c0-16 8-28 18-28s18 12 18 28z" fill="${O}"/>`,
  earth: `<circle cx="50" cy="50" r="38" fill="${B}"/><path d="M24 30c10-2 14 6 22 4s8 10 0 14-14 0-18 8-12-6-8-12zM62 56c8-4 18 0 18 8s-8 14-14 10-10-14-4-18zM58 18c6 2 12 8 10 12s-10 0-12-4z" fill="${GR}"/>`,
  sky: `<rect x="8" y="12" width="84" height="76" rx="14" fill="#2D3E8F"/><circle cx="68" cy="36" r="12" fill="${G}"/><circle cx="74" cy="31" r="10" fill="#2D3E8F"/><g fill="#fff"><circle cx="26" cy="28" r="2"/><circle cx="40" cy="50" r="2.5"/><circle cx="24" cy="66" r="1.8"/><circle cx="58" cy="70" r="2"/><circle cx="80" cy="62" r="1.6"/></g>`,
  truth: `<circle cx="50" cy="48" r="32" fill="${GR}"/><path d="M34 48l11 11 22-22" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 76l-6 16 12-6 8 10 4-18zM64 76l6 16-12-6-8 10-4-18z" fill="${G}"/>`,
  medallion: `<circle cx="50" cy="50" r="36" fill="${G}"/><circle cx="50" cy="50" r="27" fill="${C}"/><path d="M50 30l5 13 14 1-11 9 4 14-12-8-12 8 4-14-11-9 14-1z" fill="${O}"/>`
};
const KEYWORDS = {
  star: 'allah god lord creator rabb', hourglass: 'last day hour hereafter time resurrection judgement day', light: 'angels angel light sparkle',
  book: 'book scripture quran revelation recite verses torah gospel', sun: 'prophets prophet messenger messengers sun', coins: 'wealth money spend charity give gives property',
  house: 'relatives kin kinship family near home house parents', sprout: 'orphans orphan children grow plant', bowl: 'needy poor food feed hungry',
  road: 'traveller traveler wayfarer path way journey road', ask: 'ask asking beggars those who ask request', chain: 'captives slaves freeing free necks bondage',
  prayer: 'prayer salah establish pray worship prostrate mosque', zakah: 'zakah zakat alms purify', handshake: 'promise promises covenant oath fulfil fulfill keep',
  drop: 'patience patient poverty steadfast', mountain: 'hardship adversity difficult suffering', shield: 'battle war fight protect protection strife',
  moon: 'night moon month', tree: 'tree garden gardens paradise jannah fruit', water: 'water rain river rivers sea', fire: 'fire hell punishment',
  scale: 'justice scale balance judgment deeds weigh', heart: 'heart hearts love mercy believe belief faith', eye: 'see sight seeing witness',
  ear: 'hear hearing listen', key: 'key open victory success', lamp: 'guidance guide guided lamp', people: 'people mankind believers humanity those',
  earth: 'earth land world', sky: 'heaven heavens sky skies', truth: 'truth true truthful righteous righteousness'
};
function guess(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let best = 'medallion', score = 0;
  for (const [k, v] of Object.entries(KEYWORDS)) {
    const kw = v.split(' '); let s = 0;
    words.forEach(w => { if (kw.includes(w)) s += 2; else if (kw.some(x => w.length > 3 && x.startsWith(w.slice(0, 5)))) s += 1; });
    if (s > score) { score = s; best = k; }
  }
  return best;
}
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
return { names: Object.keys(I), svg: name => svg(I[name] || I.medallion), guess };
})();
