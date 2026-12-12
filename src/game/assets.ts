// The portable HTML build supplies data URLs. A normal web build streams the same files.
declare global {
  interface Window { ghostAssets?: Record<string, string> }
}

export function asset(path: string) {
  return window.ghostAssets?.[path] ?? './' + path
}
