export const sections = {
  day: 'Мой день',
  goals: 'Мои цели',
  results: 'Итоги',
  start: 'Новая цель'
}

export function resolveSection(hash, saved) {
  const section = hash.slice(1)
  if (Object.hasOwn(sections, section)) return section
  return Object.hasOwn(sections, saved) ? saved : 'help'
}

export function readSection() {
  const section = resolveSection(location.hash, localStorage.getItem('lastSection'))
  if (section === 'help') location.replace('/help/')
  else if (location.hash !== '#'+section) history.replaceState(null, '', '#'+section)
  return section
}

export function rememberSection(section) {
  localStorage.setItem('lastSection', section)
  document.title = (sections[section] || 'О методике') + ' · Амигдала'
}
