import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  Archive, BookOpen, Check, ChartNoAxesColumnIncreasing, ChevronDown, CircleCheck, Download,
  ImageOff, Layers3, Moon, Search, Sun, Upload, X,
} from 'lucide-react'
import { collection, parseBackup, requestPersistentStorage, total } from './collection'
import { watchOfflineReady } from './offline'
import pokemon from './data/pokemon.json'
import './tcg/styles.css'

const TcgCollection = lazy(() => import('./tcg/TcgCollection'))

const base = import.meta.env.BASE_URL
const artwork = (id: number) => `${base}artwork/${id}.webp`
const pokedexNumber = (id: number) => `#${String(id).padStart(4, '0')}`
const format = new Intl.NumberFormat('tr-TR')
const percent = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 1 })
const generations = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea']
const statuses = ['Tümü', 'Var', 'Eksik'] as const
type Status = (typeof statuses)[number]
type Theme = 'light' | 'dark'

function initialTheme(): Theme {
  try {
    const value = localStorage.getItem('artdex.theme')
    if (value === 'light' || value === 'dark') return value
  } catch { /* Use the system preference when storage is unavailable. */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function PokemonCard({ entry, owned, disabled, toggle }: {
  entry: (typeof pokemon)[number]
  owned: boolean
  disabled: boolean
  toggle: () => void
}) {
  const [missing, setMissing] = useState(false)
  return (
    <button className="card" type="button" aria-pressed={owned} onClick={toggle} disabled={disabled}>
      <span className="card-top">
        <span className="dex-number">{pokedexNumber(entry.id)}</span>
        <span className="mark" aria-hidden="true">{owned && <Check size={12} strokeWidth={3} />}</span>
      </span>
      <span className="art">
        {missing ? <ImageOff className="missing-art" aria-label="Görsel yüklenemedi" role="img" /> :
          <img src={artwork(entry.id)} alt="" width="256" height="256" loading={entry.id <= 24 ? 'eager' : 'lazy'}
            decoding="async" onError={() => setMissing(true)} />}
      </span>
      <span className="pokemon-name" lang="en">{entry.name}</span>
    </button>
  )
}

export default function App() {
  const [tab, setTab] = useState<'artdex' | 'tcg'>('artdex')
  const scrollPositions = useRef({ artdex: 0, tcg: 0 })
  const [theme, setTheme] = useState(initialTheme)
  const [owned, setOwned] = useState<number[]>([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState('')
  const [generation, setGeneration] = useState(0)
  const [status, setStatus] = useState<Status>('Tümü')
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const [offlineReady, setOfflineReady] = useState(false)
  const [offlineDismissed, setOfflineDismissed] = useState(false)
  const [applyUpdate, setApplyUpdate] = useState<() => void>()
  const [importIds, setImportIds] = useState<number[] | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const ownedSet = useMemo(() => new Set(owned), [owned])

  useEffect(() => watchOfflineReady(setOfflineReady, apply => setApplyUpdate(() => apply)), [])

  useEffect(() => {
    let active = true
    function refresh() {
      void collection.read().then(ids => {
        if (!active) return
        setOwned(ids)
        setReady(true)
      }).catch(() => {
        if (!active) return
        setReady(false)
        setNotice({ text: 'Koleksiyon kaydı okunamadı. Geçerli bir ArtDex yedeğiyle geri yükleyebilirsiniz.', error: true })
      })
    }
    refresh()
    const unsubscribe = collection.subscribe(refresh)
    return () => { active = false; unsubscribe() }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151521' : '#f7f8fc')
  }, [theme])

  function changeTheme() {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    try { localStorage.setItem('artdex.theme', next) } catch { /* Theme still works for this visit. */ }
  }

  useEffect(() => {
    if (importIds) dialog.current?.showModal()
  }, [importIds])

  const stats = useMemo(() => {
    const result = generations.map(region => ({ region, owned: 0, count: 0 }))
    for (const entry of pokemon) {
      const item = result[entry.generation - 1]
      item.count++
      if (ownedSet.has(entry.id)) item.owned++
    }
    return result
  }, [ownedSet])

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('en').replace(/^#\s*/, '')
    const number = /^\d+$/.test(term) ? Number(term) : null
    return pokemon.filter(entry => {
      if (generation && entry.generation !== generation) return false
      if (status !== 'Tümü' && ownedSet.has(entry.id) !== (status === 'Var')) return false
      if (number !== null) return entry.id === number
      return entry.name.toLocaleLowerCase('en').includes(term)
    })
  }, [query, generation, status, ownedSet])

  async function toggle(id: number) {
    requestPersistentStorage()
    try {
      setOwned(await collection.setOwned(id, !ownedSet.has(id)))
    } catch {
      setNotice({ text: 'Değişiklik kaydedilemedi. Tarayıcının site depolama ayarlarını kontrol edin.', error: true })
    }
  }

  async function exportBackup() {
    const backup = new File([JSON.stringify({ version: 1, owned }, null, 2)], 'artdex-yedek.json', {
      type: 'application/json',
    })
    const shareData = { files: [backup] }
    const standalone = matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    if (standalone && navigator.share && navigator.canShare?.(shareData)) {
      try {
        await navigator.share(shareData)
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(backup)
    const link = document.createElement('a')
    link.href = url
    link.download = backup.name
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }

  async function readBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const selected = input.files?.[0]
    if (!selected) return
    try {
      if (selected.size > 100_000) throw new Error('Dosya çok büyük')
      setImportIds(parseBackup(JSON.parse(await selected.text())))
    } catch {
      setNotice({ text: 'Dosya geçerli bir ArtDex JSON yedeği değil.', error: true })
    } finally {
      input.value = ''
    }
  }

  async function restore() {
    if (!importIds) return
    requestPersistentStorage()
    try {
      setOwned(await collection.replace(importIds))
      setReady(true)
      setNotice({ text: 'Koleksiyon yedeği geri yüklendi.' })
    } catch {
      setNotice({ text: 'Yedek kaydedilemedi. Tarayıcının site depolama ayarlarını kontrol edin.', error: true })
    } finally {
      dialog.current?.close()
    }
  }

  function resetFilters() {
    setQuery('')
    setGeneration(0)
    setStatus('Tümü')
  }

  function navigate(next: typeof tab) {
    if (next === tab) return
    scrollPositions.current[tab] = window.scrollY
    setTab(next)
    requestAnimationFrame(() => window.scrollTo(0, next === 'artdex' ? scrollPositions.current.artdex : 0))
  }

  return (
    <>
      <header className="header" hidden={tab !== 'artdex'}>
        <div className="shell header-inner">
          <div className="brand">
            <img src={base + 'icons/artdex.svg'} alt="" width="42" height="42" />
            <div><span className="wordmark">Art<span>Dex</span></span><span className="brand-subtitle">Pokémon TCG</span></div>
          </div>
          <div className="header-actions">
            <button className="action" type="button" onClick={exportBackup} disabled={!ready} aria-label="Yedekle">
              <Download size={17} /><span>Yedekle</span>
            </button>
            <button className="action" type="button" onClick={() => file.current?.click()} aria-label="Geri yükle">
              <Upload size={17} /><span>Geri yükle</span>
            </button>
            <button className="action icon-only" type="button" onClick={changeTheme}
              aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}>
              {theme === 'light' ? <Moon size={17} /> : <Sun size={18} />}
            </button>
            <input ref={file} type="file" accept=".json,application/json" onChange={readBackup} hidden />
          </div>
        </div>
      </header>
      <nav className="app-tabs" aria-label="Uygulama bölümleri">
        <div>
          <button type="button" aria-current={tab === 'artdex' ? 'page' : undefined} onClick={() => navigate('artdex')}>
            <BookOpen size={19} aria-hidden="true" />ArtDex
          </button>
          <button type="button" aria-current={tab === 'tcg' ? 'page' : undefined} onClick={() => navigate('tcg')}>
            <Layers3 size={19} aria-hidden="true" />TCG Koleksiyonum
          </button>
        </div>
      </nav>
      <main className="shell" hidden={tab !== 'artdex'}>
        {notice && <div className={`notice ${notice.error ? 'error' : ''}`}>
          <span role={notice.error ? 'alert' : 'status'}>{notice.text}</span>
          <button className="clear" type="button" aria-label="Bildirimi kapat" onClick={() => setNotice(undefined)}><X size={18} /></button>
        </div>}
        <section className="hero" aria-labelledby="overview">
          <div className="hero-content">
            <h1 id="overview">Koleksiyonum</h1>
            <p>National Pokédex <span aria-hidden="true">·</span> 1.025 Pokémon</p>
            <div className="progress-heading"><span>Koleksiyon ilerlemesi</span><strong>{percent.format(owned.length / total)}</strong></div>
            <progress aria-label="Koleksiyon ilerlemesi" max={total} value={owned.length} />
          </div>
          <div className="hero-art" aria-hidden="true"><img src={artwork(149)} alt="" width="256" height="256" /></div>
        </section>
        <div className="summary" aria-label="Koleksiyon özeti">
          <div className="metric"><span className="metric-icon green"><CircleCheck size={21} /></span><div><span>Toplanan</span><strong>{format.format(owned.length)}</strong></div></div>
          <div className="metric"><span className="metric-icon amber"><Archive size={21} /></span><div><span>Eksik</span><strong>{format.format(total - owned.length)}</strong></div></div>
          <div className="metric"><span className="metric-icon purple"><Layers3 size={21} /></span><div><span>Toplam</span><strong>{format.format(total)}</strong></div></div>
        </div>
        <details className="generations">
          <summary><ChartNoAxesColumnIncreasing size={19} /><span>Nesil istatistikleri</span><ChevronDown size={18} className="chevron" /></summary>
          <div className="generation-grid">
            {stats.map(({ region, owned, count }, index) => (
              <div className="generation-stat" key={region}>
                <div><strong>{index + 1}. Nesil · {region}</strong><span>{owned} / {count}</span></div>
                <progress max={count} value={owned} aria-label={`${index + 1}. nesil koleksiyon ilerlemesi`} />
              </div>
            ))}
          </div>
        </details>
        <section className="catalog" aria-labelledby="catalog-heading">
          <div className="section-heading"><h2 id="catalog-heading">Pokédex</h2><output>{format.format(filtered.length)} Pokémon</output></div>
          <div className="filters">
            <div className="search">
              <Search size={19} aria-hidden="true" />
              <input type="search" aria-label="Pokémon ara" placeholder="İsim veya Pokédex numarası ara" value={query}
                onChange={event => setQuery(event.currentTarget.value)} autoComplete="off" />
              {query && <button aria-label="Aramayı temizle" className="clear" type="button" onClick={() => setQuery('')}><X size={17} /></button>}
            </div>
            <div className="select">
              <select aria-label="Nesil" value={generation} onChange={event => setGeneration(Number(event.currentTarget.value))}>
                <option value={0}>Tüm nesiller</option>
                {generations.map((region, index) => <option key={region} value={index + 1}>{index + 1}. Nesil · {region}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
            <div className="segments" role="group" aria-label="Koleksiyon durumu">
              {statuses.map(item => <button key={item} type="button" aria-pressed={item === status} onClick={() => setStatus(item)}>{item}</button>)}
            </div>
          </div>
          {filtered.length ? <div className="pokemon-grid">
            {filtered.map(entry => <PokemonCard key={entry.id} entry={entry} owned={ownedSet.has(entry.id)}
              disabled={!ready} toggle={() => void toggle(entry.id)} />)}
          </div> : <div className="empty">
            <Search size={30} /><h3>Pokémon bulunamadı</h3>
            <button className="action" type="button" onClick={resetFilters}>Filtreleri temizle</button>
          </div>}
        </section>
        <footer>Pokémon verileri ve görselleri <a href="https://pokeapi.co/" target="_blank" rel="noreferrer">PokéAPI</a> üzerinden sağlanır.</footer>
      </main>
      {tab === 'tcg' && <Suspense fallback={<p className="shell tcg-muted" role="status">TCG koleksiyonu açılıyor…</p>}>
        <TcgCollection onArtDexRestored={setOwned} />
      </Suspense>}
      {applyUpdate ? <div className="notice offline-notice">
        <span role="status">Yeni sürüm hazır</span>
        <button className="action primary" type="button" onClick={applyUpdate}>Güncelle</button>
      </div> : offlineReady && !offlineDismissed && <div className="notice offline-notice">
        <span role="status">Çevrimdışı kullanıma hazır.</span>
        <button className="clear" type="button" aria-label="Çevrimdışı bildirimini kapat"
          onClick={() => setOfflineDismissed(true)}><X size={18} /></button>
      </div>}
      <dialog ref={dialog} onClose={() => setImportIds(null)} aria-labelledby="restore-heading">
        <h2 id="restore-heading">Koleksiyon yedeğini geri yükle</h2>
        <p>Mevcut koleksiyonunuz, {format.format(importIds?.length ?? 0)} Pokémon içeren yedekle değiştirilecek.</p>
        <div className="dialog-actions">
          <button className="action" type="button" autoFocus onClick={() => dialog.current?.close()}>Vazgeç</button>
          <button className="action primary" type="button" onClick={() => void restore()}>Yedeği geri yükle</button>
        </div>
      </dialog>
    </>
  )
}
