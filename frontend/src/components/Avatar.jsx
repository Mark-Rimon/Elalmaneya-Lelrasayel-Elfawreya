// Round badge with initials. The colour comes from the name, so the same person always looks the same.
const COLORS = ['#2F6FDE', '#1F8A5B', '#B5532A', '#7A4FC4', '#C2397F', '#0F8B9D', '#8A6D00']

export function displayName(u) {
  return u?.nickname || u?.username || 'Unknown'
}

export default function Avatar({ name = '?', size = 40 }) {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const initials = name.trim().split(/[\s-]+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  return (
    <span className="avatar" style={{ width: size, height: size, background: COLORS[hash % COLORS.length], fontSize: size * 0.38 }} aria-hidden="true">
      {initials}
    </span>
  )
}
