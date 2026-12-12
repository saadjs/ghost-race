const shapes = {
  sound: 'M1 8h4V6h3V4h3v16H8v-2H5v-2H1zM14 8h2v2h1v4h-1v2h-2zM17 4h2v2h2v3h1v6h-1v3h-2v2h-2v-3h2v-3h1v-4h-1V7h-2z',
  mute: 'M1 8h4V6h3V4h3v16H8v-2H5v-2H1zM14 8h2v2h2v2h-2v2h-2v2h2v-2h2v-2h2v2h2v2h-2v-2h-2v-2h2v-2h2V8h-2v2h-2v2h-2v-2h-2z',
  expand: 'M2 2h8v3H5v5H2zM14 2h8v8h-3V5h-5zM2 14h3v5h5v3H2zM14 19h5v-5h3v8h-8z',
  shrink: 'M2 7h5V2h3v8H2zM14 2h3v5h5v3h-8zM2 14h8v8H7v-5H2zM14 14h8v3h-5v5h-3z',
  settings: 'M9 1h6v3h3V3h2v2h1v3h-1v1h3v6h-3v1h1v3h-1v2h-3v-1h-2v3H9v-3H7v1H4v-2H3v-3h1v-1H1V9h3V8H3V5h1V3h2v1h3z M10 8v1H8v6h2v1h4v-1h2V9h-2V8z',
  play: 'M5 2h3v2h3v2h3v2h3v2h3v4h-3v2h-3v2h-3v2H8v2H5z',
  pause: 'M4 3h6v18H4zM14 3h6v18h-6z',
  left: 'M14 3h4v3h-3v3h-3v6h3v3h3v3h-4v-2h-3v-3H8v-2H6v-4h2V8h3V5h3z',
  right: 'M10 3H6v3h3v3h3v6H9v3H6v3h4v-2h3v-3h3v-2h2v-4h-2V8h-3V5h-3z',
  trophy: 'M5 2h14v2h4v7h-2v2h-4v2h-3v4h4v3H6v-3h4v-4H7v-2H3v-2H1V4h4zM3 6v4h2v1h1V6zM18 6v5h1v-1h2V6zM8 5v5h2V5z',
  gamepad: 'M5 5h5v1h4V5h5v1h2v3h1v3h1v7h-4v-1h-2v-2H7v2H5v1H1v-7h1V9h1V6h2zM6 9v2H4v2h2v2h2v-2h2v-2H8V9zM14 12v2h2v-2zM17 9v2h2V9z',
  flag: 'M3 2h2v20H3zM7 3h15v12H7zM7 3v4h4V3zM15 3v4h4V3zM11 7v4h4V7zM19 7v4h3V7zM7 11v4h4v-4zM15 11v4h4v-4z',
  close: 'M3 3h4v3h3v3h4V6h3V3h4v4h-3v3h-3v4h3v3h3v4h-4v-3h-3v-3h-4v3H7v3H3v-4h3v-3h3v-4H6V7H3z',
  bolt: 'M12 1h7l-5 8h6L8 23H5l4-10H3z',
  ghost: 'M9 2h6v1h3v2h2v3h1v13h-3v-2h-3v2H9v-2H6v2H3V8h1V5h2V3h3zM9 8v5h3V8zM15 8v5h3V8z',
  repeat: 'M11 2h7v2h3v3h2v8h-2v4h-3v2H7v-2H4v-4h3v2h2v1h8v-2h2V8h-2V6h-6v4L3 5l8-5z',
  back: 'M10 3h2v5h10v8H12v5h-2v-2H7v-3H4v-2H2v-4h2V8h3V5h3z',
  home: 'M10 2h4v2h3v3h3v2h3v4h-3v9h-6v-7h-4v7H4v-9H1V9h3V7h3V4h3z',
  pin: 'M9 1h6v1h3v2h2v9h-2v3h-2v3h-2v2h-1v2h-2v-2h-1v-2H8v-3H6v-3H4V4h2V2h3zM10 6v1H9v4h1v1h4v-1h1V7h-1V6z',
  trash: 'M8 2h8v2h5v3H3V4h5zM5 9h14v11h-2v2H7v-2H5zM8 11v8h2v-8zM14 11v8h2v-8z',
  check: 'M2 10h3v2h2v2h3v-2h2v-2h2V8h2V6h2V4h4v4h-2v2h-2v2h-2v2h-2v2h-2v2h-2v2H7v-2H5v-2H3v-2H2z',
  music: 'M8 3h13v14h-2v2h-5v-2h-1v-3h2v-1h3V8h-7v12H9v2H4v-2H2v-3h2v-2h4z',
}

export type IconName = keyof typeof shapes

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={'icon ' + className}>
      <path d={shapes[name]} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}
