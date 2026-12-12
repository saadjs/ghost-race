const ghost = [
  'M3 0h13v5H6v1H5v7h1v1h5v-3H8V7h8v12H3v-1H1v-2H0V3h1V1h2z',
  'M18 0h5v7h6V0h5v19h-5v-7h-6v7h-5z',
  'M39 0h10v1h2v2h1v13h-1v2h-2v1H39v-1h-2v-2h-1V3h1V1h2zM42 5v1h-1v7h1v1h4v-1h1V6h-1V5z',
  'M57 0h13v5H59v2h8v1h2v2h1v6h-1v2h-2v1H54v-5h11v-2h-8v-1h-2V9h-1V3h1V1h2z',
  'M72 0h16v5h-5.5v14h-5V5H72z',
].join('')

const race = [
  'M0 0h13v1h2v2h1v7h-1v2h-2v2h2v2h1v3h-6v-3H9v-2H8v-1H5v6H0zM5 5v4h5V8h1V6h-1V5z',
  'M21 0h10v1h2v2h1v16h-5v-5h-6v5h-5V3h1V1h2zM24 5v1h-1v4h6V6h-1V5z',
  'M39 0h13v5H42v1h-1v7h1v1h10v5H39v-1h-2v-2h-1V3h1V1h2z',
  'M54 0h16v5H59v2h9v4.5h-9V14h11v5H54z',
].join('')

const mascot = 'M81 0h7v1h3v2h2v3h1v13h-3v-2h-3v2h-5v-2h-3v2h-6v-4h3v-2h-5v-3h5V8h-3V5h4V3h1V1h2zM83 6v6h3V6zM89 6v6h3V6z'

function Line({ id, text, ink }: { id: string; text: string; ink: string }) {
  return (
    <>
      <path fillRule="evenodd" id={id} d={text} fill="#090827" stroke="#090827" strokeWidth="2.8" transform="translate(0 3.8)" />
      <use href={'#' + id} y="-3.8" />
      <path fillRule="evenodd" d={text} fill={ink} transform="translate(0 3.4)" />
      <path fillRule="evenodd" d={text} fill={'url(#' + id + '-bottom)'} transform="translate(0 2.5)" />
      <path fillRule="evenodd" d={text} fill={'url(#' + id + '-face)'} />
    </>
  )
}

export function Wordmark() {
  return (
    <svg role="img" aria-label="Ghost Race" viewBox="-3 -2 110 50" className="wordmark">
      <defs>
        <linearGradient id="ghost-face" x2="0%" y2="100%">
          <stop offset="0" stopColor="white" />
          <stop offset=".51" stopColor="#fff" />
          <stop offset=".52" stopColor="#eaf3ff" />
          <stop offset=".77" stopColor="#d5e4ff" />
          <stop offset=".78" stopColor="#c5d8ff" />
          <stop offset="1" stopColor="#b2c5ff" />
        </linearGradient>
        <linearGradient id="ghost-bottom" x2="0%" y2="100%">
          <stop stopColor="#7b81ee" />
          <stop offset="1" stopColor="#4040b4" />
        </linearGradient>
        <linearGradient id="race-face" x2="0%" y2="100%">
          <stop stopColor="#dcffff" />
          <stop offset=".08" stopColor="#dcffff" />
          <stop offset=".081" stopColor="#72fffb" />
          <stop offset=".51" stopColor="#34faff" />
          <stop offset=".52" stopColor="#12e9fa" />
          <stop offset=".78" stopColor="#14cfff" />
          <stop offset=".79" stopColor="#09bcff" />
          <stop offset="1" stopColor="#0ba8ff" />
        </linearGradient>
        <linearGradient id="race-bottom" x2="0%" y2="100%">
          <stop stopColor="#1977fc" />
          <stop offset="1" stopColor="#0643b3" />
        </linearGradient>
      </defs>
      <g transform="translate(13 0) skewX(-12)">
        <path d="M-7 4h10v2H-7z M-11 8h13v3h-13z M-7 13H3v2H-7z" fill="#b1ccff" stroke="#090827" strokeWidth="1.5" paintOrder="stroke" />
        <Line id="ghost" text={ghost} ink="#262080" />
        <g transform="translate(0 22.3)">
          <Line id="race" text={race + mascot} ink="#0a2799" />
          <path fill="#10216b" d="M83 6h3v6h-3zM89 6h3v6h-3z" />
          <path fill="#fff" d="M83 6h1.5v1.5H83zM89 6h1.5v1.5H89z" />
        </g>
      </g>
    </svg>
  )
}
