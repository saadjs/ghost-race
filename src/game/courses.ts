export const courses = [
  {
    name: 'Neon City',
    distance: 100,
    sky: 'moonrise',
    haze: '#4033be',
    rail: '#7876f4',
    track: '#303177',
    glow: '#ff59ac',
  },
  {
    name: 'Sunset Bay',
    distance: 200,
    sky: 'sunset',
    haze: '#ac4264',
    rail: '#ef8998',
    track: '#592c60',
    glow: '#ff914c',
  },
  {
    name: 'Aurora Peak',
    distance: 400,
    sky: 'aurora',
    haze: '#1b7873',
    rail: '#57c6bd',
    track: '#214963',
    glow: '#64ffc5',
  },
] as const

export type Course = (typeof courses)[number]
export const courseAt = (i: number): Course => courses[(i + courses.length) % courses.length]
