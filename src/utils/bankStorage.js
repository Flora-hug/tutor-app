// 数据源配置存储层（localStorage）：题库接入的来源 CRUD
// 注意：文件型数据源不要持久化 File 对象，只存配置

const SRC_KEY = 'bank_sources_v1'

export function loadSources() {
  try {
    const raw = localStorage.getItem(SRC_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveSources(sources) {
  try {
    localStorage.setItem(SRC_KEY, JSON.stringify(sources))
    return true
  } catch {
    return false
  }
}

export function addSource(sources, source) {
  const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  const next = [...sources, { ...source, id, lastSync: source.lastSync || '', count: source.count || 0 }]
  saveSources(next)
  return next
}

export function updateSource(sources, id, patch) {
  const next = sources.map((s) => (s.id === id ? { ...s, ...patch } : s))
  saveSources(next)
  return next
}

export function deleteSource(sources, id) {
  const next = sources.filter((s) => s.id !== id)
  saveSources(next)
  return next
}
