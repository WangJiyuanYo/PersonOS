// A fixed seed keeps the shore, pine trees and reflections still across renders.
import {memo} from 'react';
export const Lake=memo(function Lake(){
 let seed=137;const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const coast=(count:number,start:number,end:number,base:number,amp:number,size:number)=>Array.from({length:count},(_,i)=>{
  const t=i/count,x=start+(end-start)*t,y=base+Math.sin(t*4.6)*amp-t*amp*.7+rand()*3,h=size*(.2+rand()*.8);
  return <use key={i} href="#pine" transform={`translate(${x} ${y}) scale(${h/72})`}/>;
 });
 return <svg aria-hidden="true" className="mos-lake" viewBox="0 0 1000 244" preserveAspectRatio="xMaxYMid slice">
 <defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stopColor="var(--sky)"/><stop offset=".62" stopColor="var(--dawn)"/></linearGradient>
  <linearGradient id="lake" x2="0.14" y2="1"><stop stopColor="var(--water)"/><stop offset="1" stopColor="var(--river)"/></linearGradient>
  <linearGradient id="veil"><stop stopColor="var(--veil)"/><stop offset=".28" stopColor="var(--veil)" stopOpacity=".95"/><stop offset=".53" stopColor="var(--veil)" stopOpacity=".1"/><stop offset=".75" stopColor="var(--veil)" stopOpacity="0"/></linearGradient>
  <radialGradient id="glow"><stop stopColor="var(--light)" stopOpacity=".85"/><stop offset="1" stopColor="var(--light)" stopOpacity="0"/></radialGradient>
  <path id="pine" d="M-1 0L-1 -11L-15 -8L-10 -14L-14 -14L-7 -21L-12 -20L-8 -25L-11 -24L-5 -32L-9 -30L-4 -38L-7 -38L-3 -48L-5 -46L-1 -59L-2 -58L0 -72L2 -58L1 -59L5 -47L3 -48L7 -37L4 -38L9 -30L5 -31L10 -23L7 -24L12 -20L8 -20L14 -13L10 -14L15 -8L1 -11L1 0Z"/>
  <path id="bird" d="M-10 -3Q-4 -4 0 1Q3 -5 10 -6Q4 -3 0 4Q-4 0 -10 -3"/>
 </defs>
 <rect width="1000" height="244" fill="url(#sky)"/>
 <ellipse cx="728" cy="96" rx="238" ry="180" fill="url(#glow)"/>
 <circle cx="728" cy="77" r="34" fill="var(--sun)"/>
 <g fill="var(--cloud)" opacity=".55"><path d="M557 68Q601 62 637 66Q669 65 686 69H557M742 88Q790 83 816 87Q856 86 868 89H742M463 40Q514 34 548 40Z"/></g>
 <path fill="var(--range1)" d="M180 116L314 49L381 86L446 72L465 76L507 58L530 67L541 67L586 91L610 96L631 89L640 92L670 84L688 91L704 91L737 106L791 94L829 68L842 72L884 54L1000 85V173H180Z"/>
 <path fill="var(--range2)" d="M206 114Q271 52 347 83L426 98Q452 84 486 83L530 103L556 100L613 120L642 114L690 124L740 114L765 116L803 96L818 93L873 71L910 80L980 27L1000 25V165H206Z"/>
 <path fill="var(--range3)" d="M220 82L362 54L423 77L452 78L482 94L520 104Q541 104 553 117L595 122L610 129L647 132L669 142L340 151H220Z"/>
 <path fill="var(--range3)" d="M678 150Q701 136 743 132L784 120L802 118L841 103L858 102Q888 74 917 67Q965 52 1000 29V158Z"/>
 <rect y="146" width="1000" height="98" fill="url(#lake)"/>
 <ellipse cx="728" cy="149" rx="146" ry="104" fill="url(#glow)" opacity=".72"/>
 <g fill="var(--range4)">{coast(110,773,1004,151,8,22)}<path d="M707 154Q744 145 790 145L864 149L938 136L1000 124V154Z"/>
 <path d="M276 108Q410 89 471 118Q526 139 566 142Q584 148 629 153L643 156H276Z"/></g>
 <g fill="var(--cloud)">{Array.from({length:85},(_,i)=>{const x=440+rand()*520,y=151+rand()*90;return <rect key={i} x={x} y={y} width={6+rand()*53} height={rand()*1.3+.35} rx="1" opacity={.12+rand()*.45}/>})}
 {Array.from({length:38},(_,i)=><rect key={i} x={708+rand()*31-i*.42} y={148+i*2.5} width={rand()*27+4} height={.65+rand()} opacity={rand()*.7+.22}/>)}</g>
 <g fill="var(--trees)"><use href="#bird" transform="translate(626 49) rotate(-5) scale(.8)"/><use href="#bird" transform="translate(601 64) rotate(12) scale(.45)"/><use href="#bird" transform="translate(652 61) rotate(9) scale(.49)"/>
 <path d="M662 192L695 192L689 196H668Z"/><path d="M680 191V155" stroke="currentColor"/><path d="M678 158Q673 173 665 189H678Z" fill="var(--sail)"/><path d="M682 166L692 189H682Z" fill="var(--cloud)"/>
 <path opacity=".35" d="M659 199H693V200H659ZM665 202H684V203H665Z"/></g>
 <g fill="var(--range4)">{coast(75,365,533,167,8,25)}<path d="M312 145Q407 139 484 157Q508 160 532 159L583 173H312Z"/></g>
 <g fill="var(--trees)">{coast(90,796,1008,194,24,54)}<path d="M758 202L801 193L828 195L877 189L946 152L1000 148V244H960Q936 220 825 221L864 214Z"/>
 {[ [868,204,1.1],[897,191,.68],[928,191,1.62],[950,202,1.25],[978,201,2.05],[999,182,1.62] ].map(([x,y,s])=><use key={x} href="#pine" transform={`translate(${x} ${y}) scale(${s})`}/>)} </g>
 <g fill="var(--near)">{coast(70,895,1010,230,16,57)}<path d="M805 244Q851 224 905 222Q939 218 969 194L1000 190V244Z"/><use href="#pine" transform="translate(961 229) scale(1.56)"/><use href="#pine" transform="translate(999 225) scale(2.38)"/></g>
 <rect width="1000" height="244" fill="url(#veil)"/>
 </svg>
});
