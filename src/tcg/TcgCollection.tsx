import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Download, Minus, Plus, Search, Upload } from 'lucide-react'
import { requestPersistentStorage } from '../collection'
import { cardMatches, cardVariants, cdnImage, facets, pageSize, searchCards, seriesSets,
  type Brief, type CatalogFilters, type SetInfo } from './api'
import { createTcgBackup, downloadJson, MAX_BACKUP, mergeTcgBackup, normalizePhoto, readTcgBackup } from './backup'
import CardImage from './CardImage'
import { cardLanguage, isVariant, languages, manualKey, manualLanguages, MAX_QUANTITY, setKey, variants, type Card, type CardLanguage,
  type CatalogLanguage, type Entry } from './model'
import { tcgStore } from './store'
import pokedex from '../data/pokemon.json'

const emptyFilters: CatalogFilters = { query: '', series: '', set: '', rarity: '', variant: '' }
const format = new Intl.NumberFormat('tr-TR')
const tabs = ['Tümü', 'Var', 'Eksik'] as const
type Status = typeof tabs[number]
type Facets = Awaited<ReturnType<typeof facets>>
type Backup = ReturnType<typeof readTcgBackup>
type Detail = { cards: Card[]; id: string }

function Select({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode
}) {
  return <label className="tcg-field">{label}
    <select aria-label={label} value={value} onChange={event => onChange(event.currentTarget.value)}>{children}</select>
  </label>
}

function ManualForm({ onBack, onSave }: { onBack: () => void; onSave: (entry: Entry) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [language, setLanguage] = useState<CardLanguage>('en')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (field: string) => String(data.get(field) ?? '').trim()
    const file = data.get('photo')
    if (!text('name') || !text('setName') || !text('number')) {
      setError('Kart adı, set adı ve kart numarası gerekli.')
      return
    }
    setBusy(true)
    setError('')
    requestPersistentStorage()
    try {
      const photo = file instanceof File && file.size ? await normalizePhoto(file) : undefined
      const dex = Number(text('dex')) || undefined
      const card = {
        source: 'manual' as const, name: text('name'), quantity: 1,
        number: text('number'), setName: text('setName'), setCode: text('setCode'),
        language, languageName: language === 'other' ? text('languageName') || undefined : undefined,
        variant: text('variant') || undefined,
        series: text('series') || undefined, rarity: text('rarity') || undefined,
        dex: dex ? [dex] : undefined, pokemonNames: dex ? [pokedex[dex - 1].name] : undefined, photo,
      }
      await onSave({ ...card, id: manualKey(card) })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Kart kaydedilemedi.')
    } finally { setBusy(false) }
  }
  return (
    <section className="tcg-panel">
      <button type="button" className="action" onClick={onBack}><ArrowLeft size={17} />TCG koleksiyonuna dön</button>
      <h1>Manuel kart ekle</h1>
      <form className="tcg-form" onSubmit={submit}>
        <label className="tcg-field">Kart adı<input name="name" required maxLength={100} /></label>
        <label className="tcg-field">Kart numarası<input name="number" required maxLength={30} /></label>
        <label className="tcg-field">Set adı<input name="setName" required maxLength={100} /></label>
        <label className="tcg-field">Set kodu<input name="setCode" maxLength={40} /></label>
        <label className="tcg-field">Dil<select aria-label="Dil" name="language" value={language}
          onChange={event => setLanguage(event.currentTarget.value as CardLanguage)}>{Object.entries(manualLanguages).map(([code, label]) =>
          <option key={code} value={code}>{label}</option>)}</select></label>
        {language === 'other' && <label className="tcg-field">Dil adı<input name="languageName" required maxLength={70} /></label>}
        <label className="tcg-field">Varyant<input name="variant" maxLength={100} /></label>
        <label className="tcg-field">Seri<input name="series" maxLength={100} /></label>
        <label className="tcg-field">Nadirlik<input name="rarity" maxLength={100} /></label>
        <label className="tcg-field">National Pokédex numarası<input name="dex" type="number" min="1" max="1025" /></label>
        <label className="tcg-field">Kart fotoğrafı<input name="photo" type="file" accept="image/*" /></label>
        {error && <p className="tcg-error" role="alert">{error}</p>}
        <button className="action primary" disabled={busy}>Kartı kaydet</button>
      </form>
    </section>
  )
}

export default function TcgCollection({ onArtDexRestored }: { onArtDexRestored: (owned: number[]) => void }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [storageReady, setStorageReady] = useState(false)
  const [catalogLanguage, setCatalogLanguage] = useState<CatalogLanguage>('en')
  const [savedLanguage, setSavedLanguage] = useState('')
  const [showSaved, setShowSaved] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [filters, setFilters] = useState(emptyFilters)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [status, setStatus] = useState<Status>('Tümü')
  const [page, setPage] = useState(1)
  const [facetsData, setFacetsData] = useState<Facets>()
  const [selectedSets, setSelectedSets] = useState<{ id: string; sets: SetInfo[] }>()
  const [lookupFailed, setLookupFailed] = useState(false)
  const [cards, setCards] = useState<Brief[]>([])
  const [pending, setPending] = useState(false)
  const [retry, setRetry] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const [resolved, setResolved] = useState<Record<string, Card[]>>({})
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [detail, setDetail] = useState<Detail>()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [importData, setImportData] = useState<Backup>()
  const [prepared, setPrepared] = useState<{ value: unknown; name: string }>()
  const catalogControls = !showSaved
  const catalog = catalogControls && status !== 'Var'
  const screen = useRef({ showing: false, scroll: 0 })
  const showingDetail = !!detail || adding
  const entriesById = useMemo(() => new Map(entries.map(entry => [entry.id, entry])), [entries])
  const owned = useMemo(() => entries.filter(entry => entry.quantity > 0), [entries])

  useEffect(() => {
    if (showingDetail && !screen.current.showing) {
      screen.current = { showing: true, scroll: window.scrollY }
      window.scrollTo(0, 0)
    } else if (!showingDetail && screen.current.showing) {
      screen.current.showing = false
      window.scrollTo(0, screen.current.scroll)
    }
  }, [showingDetail])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    void tcgStore.list().then(records => {
      setEntries(records)
      setStorageReady(true)
    }).catch(() => setNotice({ text: 'TCG yerel kayıtları okunamadı.', error: true }))
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!catalogControls) return
    const abort = new AbortController()
    setFacetsData(undefined)
    setLookupFailed(false)
    void facets(catalogLanguage, abort.signal).then(value => {
      if (!abort.signal.aborted) setFacetsData(value)
    }).catch(() => { if (!abort.signal.aborted) setLookupFailed(true) })
    return () => abort.abort()
  }, [catalogControls, catalogLanguage, online, retry])

  useEffect(() => {
    if (!catalogControls || !filters.series) return
    const abort = new AbortController()
    void seriesSets(catalogLanguage, filters.series, abort.signal).then(value => {
      if (!abort.signal.aborted) setSelectedSets({ id: catalogLanguage + filters.series, sets: value.sets })
    }).catch(() => { if (!abort.signal.aborted) setLoadError('Serinin setleri yüklenemedi.') })
    return () => abort.abort()
  }, [catalogControls, catalogLanguage, filters.series, online, retry])

  const seriesOptions = selectedSets?.id === catalogLanguage + filters.series ? selectedSets?.sets : undefined
  useEffect(() => {
    if (!catalog) {
      setPending(false)
      return
    }
    if (filters.series && !filters.set && !seriesOptions) {
      setCards([])
      setPending(false)
      return
    }
    const abort = new AbortController()
    setPending(true)
    setLoadError('')
    setCards([])
    const timer = window.setTimeout(() => {
      void searchCards(catalogLanguage, filters, filters.series ? seriesOptions : undefined, page, abort.signal)
        .then(cards => { if (!abort.signal.aborted) setCards(cards) })
        .catch(error => {
          if (!abort.signal.aborted) setLoadError(error instanceof Error ? error.message : 'Katalog yüklenemedi.')
        })
        .finally(() => { if (!abort.signal.aborted) setPending(false) })
    }, filters.query ? 300 : 0)
    return () => { abort.abort(); window.clearTimeout(timer) }
  }, [catalog, catalogLanguage, filters, seriesOptions, page, online, retry])

  function updateFilters(patch: Partial<CatalogFilters>) {
    setFilters(current => ({ ...current, ...patch }))
    setPage(1)
  }

  function switchView(saved: boolean) {
    setShowSaved(saved)
    setStatus('Tümü')
    setFilters(emptyFilters)
    setPage(1)
  }

  function report(error: unknown) {
    setNotice({ text: error instanceof Error && error.message ? error.message : 'İşlem tamamlanamadı.', error: true })
  }

  function resolveKey(brief: Brief) { return catalogLanguage + ':' + brief.id }

  function target(brief: Brief, list = resolved[resolveKey(brief)]) {
    const candidates = list?.filter(card => isVariant(card, filters.variant))
    const saved = owned.filter(entry => entry.language === catalogLanguage && entry.sourceId === brief.id &&
      isVariant(entry, filters.variant))
    const selectedId = picked[resolveKey(brief) + ':' + filters.variant]
    return candidates?.find(card => card.id === selectedId) ??
      (saved.find(card => !candidates?.length || candidates.some(item => item.id === card.id))) ??
      candidates?.[0] ?? list?.[0]
  }

  async function resolveCard(brief: Brief) {
    const key = resolveKey(brief)
    if (resolved[key]) return resolved[key]
    const list = await cardVariants(catalogLanguage, brief)
    setResolved(previous => ({ ...previous, [key]: list }))
    return list
  }

  async function pin(card: Entry) {
    if (!card.quantity || !card.image || card.photo) return
    try {
      const response = await fetch(card.image, { credentials: 'omit' })
      if (!response.ok) return
      const photo = await response.blob()
      if (photo.type !== 'image/webp' || photo.size > 1_500_000) return
      await tcgStore.pinPhoto(card.id, photo)
      setEntries(previous => previous.map(entry => entry.id === card.id && !entry.photo ? { ...entry, photo } : entry))
    } catch { /* The saved card stays available even if its source image is unavailable. */ }
  }

  async function update(card: Card, action: 'toggle' | 1 | -1) {
    const saved = await tcgStore.change(card, action)
    setEntries(previous => {
      const rest = previous.filter(entry => entry.id !== saved.id)
      return saved.quantity || saved.source === 'manual' ? [...rest, saved] : rest
    })
    void pin(saved)
  }

  async function actOnBrief(brief: Brief, open: boolean) {
    setBusy(true)
    if (!open) requestPersistentStorage()
    try {
      const known = !open ? target(brief) : undefined
      const list = known ? undefined : await resolveCard(brief)
      const card = known ?? target(brief, list)
      if (!card) throw new Error('Kart ayrıntıları bulunamadı.')
      if (open) setDetail({ cards: list!, id: card.id })
      else {
        setPicked(previous => ({ ...previous, [resolveKey(brief) + ':' + filters.variant]: card.id }))
        await update(card, 'toggle')
      }
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }

  async function change(card: Card, action: 'toggle' | 1 | -1) {
    setBusy(true)
    requestPersistentStorage()
    try { await update(card, action) } catch (error) { report(error) }
    finally { setBusy(false) }
  }

  async function saveManual(entry: Entry) {
    const saved = await tcgStore.save(entry)
    setEntries(previous => [...previous.filter(card => card.id !== saved.id), saved])
    switchView(true)
    setAdding(false)
    setDetail({ cards: [saved], id: saved.id })
  }

  async function prepare(combined: boolean) {
    setBusy(true)
    setPrepared(undefined)
    try {
      const value = await createTcgBackup(entries, combined)
      setPrepared({ value, name: combined ? 'artdex-birlesik-yedek.json' : 'artdex-tcg-yedek.json' })
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }

  async function inspectBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    try {
      if (file.size > MAX_BACKUP) throw new Error('Yedek 100 MB sınırını aşıyor.')
      setImportData(readTcgBackup(JSON.parse(await file.text())))
    } catch (error) { report(error) }
    finally { input.value = '' }
  }

  async function restore() {
    if (!importData) return
    setBusy(true)
    requestPersistentStorage()
    try {
      const owned = await mergeTcgBackup(importData)
      if (owned) onArtDexRestored(owned)
      setEntries(await tcgStore.list())
      setNotice({ text: 'Yedek mevcut kayıtlarla birleştirildi.' })
      setImportData(undefined)
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }

  const savedSeries = [...new Map(entries.filter(item => item.series).map(item => [item.seriesId ?? item.series!, item.series!])).entries()]
  const savedSets = [...new Map(entries.map(item => [setKey(item), item.setName])).entries()]
  const savedRarities = [...new Set(entries.flatMap(item => item.rarity ? [item.rarity] : []))].sort()
  const savedVariants = [...new Set(entries.flatMap(item =>
    item.variant && (!item.variantType || item.variant !== variants[item.variantType]) ? [item.variant] : [],
  ))].sort()
  const localCards = entries.filter(card =>
    (status === 'Tümü' || (status === 'Var' ? card.quantity > 0 : card.quantity === 0)) &&
    (showSaved ? !savedLanguage || card.language === savedLanguage : card.language === catalogLanguage) &&
    (cardMatches(filters.query, card.name, card.number) ||
      card.pokemonNames?.some(name => cardMatches(filters.query, name, card.number))) &&
    (!filters.set || (showSaved ? setKey(card) : card.setCode) === filters.set) &&
    (!filters.series || (card.seriesId ?? card.series) === filters.series) &&
    (!filters.rarity || card.rarity === filters.rarity) &&
    isVariant(card, filters.variant),
  ).sort((a, b) => a.name.localeCompare(b.name))
  const visible = cards.filter(card => status !== 'Eksik' || !(entriesById.get(target(card)?.id ?? '')?.quantity))
  const total = owned.reduce((count, entry) => count + entry.quantity, 0)
  const progress = new Map<string, { name: string; language: string; ids: Set<string>; total?: number }>()
  for (const card of owned) {
    const key = setKey(card)
    const value = progress.get(key) ?? { name: card.setName, language: cardLanguage(card), ids: new Set<string>() }
    value.ids.add(card.sourceId ?? card.number)
    value.total = card.setTotal ?? value.total
    progress.set(key, value)
  }
  const selected = detail?.cards.find(card => card.id === detail.id)
  const stored = selected && entriesById.get(selected.id)

  function tile(key: string, card: Pick<Card, 'name' | 'number' | 'image'>, quantity: number,
    toggle: () => void, open: () => void, photo?: Blob) {
    return (
      <article className="tcg-card" key={key} data-owned={quantity > 0}>
        <button type="button" className="tcg-toggle" onClick={toggle} disabled={busy || !storageReady}
          aria-label={`${card.name} #${card.number}`} aria-pressed={quantity > 0}>
          <CardImage image={card.image} name="" photo={photo} />
          <span className="tcg-card-label"><strong>{card.name}</strong><span>#{card.number}</span></span>
          {quantity > 0 && <span className="tcg-owned"><Check size={12} />{quantity}</span>}
        </button>
        <button type="button" className="tcg-detail-link" aria-label={`${card.name} #${card.number} ayrıntıları`}
          disabled={busy} onClick={open}>Ayrıntılar</button>
      </article>
    )
  }

  return (
    <main className="shell tcg-shell">
      {notice && <div className={`notice ${notice.error ? 'error' : ''}`}>
        <span role={notice.error ? 'alert' : 'status'}>{notice.text}</span>
        <button type="button" className="clear" aria-label="TCG bildirimini kapat" onClick={() => setNotice(undefined)}>×</button>
      </div>}
      {adding ? <ManualForm onBack={() => setAdding(false)} onSave={saveManual} /> : selected ? (
        <section className="tcg-panel">
          <button type="button" className="action" onClick={() => setDetail(undefined)}><ArrowLeft size={17} />TCG koleksiyonuna dön</button>
          <h1>{selected.name}</h1>
          <div className="tcg-detail">
            <CardImage image={selected.image} photo={stored?.photo} name={selected.name} />
            <div className="tcg-detail-info">
              {detail && detail.cards.length > 1 && <Select label="Kart varyantı" value={selected.id}
                onChange={id => setDetail({ ...detail, id })}>
                {detail.cards.map(card => <option key={card.id} value={card.id}>{card.variant ?? 'Belirtilmemiş'}
                  {detail.cards.filter(other => other.variant === card.variant).length > 1 ? ` · ${card.id.slice(-8, -2)}` : ''}</option>)}
              </Select>}
              <dl>
                <div><dt>Kart numarası</dt><dd>{selected.number}</dd></div>
                <div><dt>Dil</dt><dd>{cardLanguage(selected)}</dd></div>
                {selected.pokemonNames?.length ? <div><dt>Pokémon</dt><dd>{selected.pokemonNames.join(', ')}</dd></div> : null}
                <div><dt>Seri</dt><dd>{selected.series ?? 'Belirtilmemiş'}</dd></div>
                <div><dt>Set</dt><dd>{selected.setName}{selected.setCode && ` · ${selected.setCode}`}</dd></div>
                <div><dt>Nadirlik</dt><dd>{selected.rarity ?? 'Belirtilmemiş'}</dd></div>
                <div><dt>Varyant</dt><dd>{selected.variant ?? 'Belirtilmemiş'}</dd></div>
                {selected.dex?.length ? <div><dt>National Pokédex</dt><dd>{selected.dex.map(id => '#' + String(id).padStart(4, '0')).join(', ')}</dd></div> : null}
                <div><dt>Kaynak</dt><dd>{selected.source === 'tcgdex' ? 'TCGdex' : 'Manuel kayıt'}</dd></div>
              </dl>
              {selected.source === 'tcgdex' && selected.image && <p className="tcg-muted">TCGdex görseli kart numarasına aittir. Varyant görseli farklı olabilir.</p>}
              <div className="tcg-quantity">
                <button type="button" className="action" aria-label="Adedi azalt" disabled={busy || !stored?.quantity} onClick={() => void change(selected, -1)}><Minus size={18} /></button>
                <output aria-label="Kart adedi">{stored?.quantity ?? 0}</output>
                <button type="button" className="action" aria-label="Adedi artır" disabled={busy || !storageReady || (stored?.quantity ?? 0) >= MAX_QUANTITY} onClick={() => void change(selected, 1)}><Plus size={18} /></button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="tcg-heading">
            <h1>TCG Koleksiyonum</h1>
            <button type="button" className="action primary" disabled={!storageReady} onClick={() => setAdding(true)}><Plus size={17} />Manuel kart ekle</button>
          </section>
          <div className="summary tcg-summary">
            <div className="metric"><div><span>Toplam adet</span><strong>{format.format(total)}</strong></div></div>
            <div className="metric"><div><span>Benzersiz kart</span><strong>{format.format(owned.length)}</strong></div></div>
            <div className="metric"><div><span>Koleksiyondaki set</span><strong>{format.format(progress.size)}</strong></div></div>
          </div>
          <details className="generations tcg-disclosure">
            <summary>Set ilerlemesi</summary>
            <div className="tcg-progress">
              {!progress.size && <p>Henüz işaretlenen kart yok.</p>}
              {[...progress.entries()].map(([key, set]) => <div className="generation-stat" key={key}>
                <div><strong>{set.name} · {set.language}</strong>
                  <span>{set.ids.size}{set.total ? ` / ${set.total}` : ' kart'}</span></div>
                {set.total && <progress aria-label={set.name + ' set ilerlemesi'} value={Math.min(set.ids.size, set.total)} max={set.total} />}
              </div>)}
            </div>
          </details>
          <details className="generations tcg-disclosure">
            <summary>TCG ve birleşik yedekler</summary>
            <div className="tcg-backup">
              <button type="button" className="action" disabled={busy || !storageReady} onClick={() => void prepare(false)}><Download size={17} />TCG yedeği hazırla</button>
              <button type="button" className="action" disabled={busy || !storageReady} onClick={() => void prepare(true)}><Download size={17} />Birleşik yedek hazırla</button>
              {prepared && <button type="button" className="action primary" onClick={() => void downloadJson(prepared.value, prepared.name).catch(report)}>Dosyayı kaydet</button>}
              <label className="tcg-field"><span><Upload size={15} /> TCG veya birleşik yedeği geri yükle</span>
                <input type="file" accept=".json,application/json" disabled={busy || !storageReady} onChange={inspectBackup} />
              </label>
              {importData && <div className="tcg-confirm">
                <p>{importData.entries.length} kart kaydı mevcut koleksiyonla birleştirilecek.</p>
                <button type="button" className="action" disabled={busy} onClick={() => setImportData(undefined)}>Vazgeç</button>
                <button type="button" className="action primary" disabled={busy} onClick={() => void restore()}>Yedeği birleştir</button>
              </div>}
            </div>
          </details>
          <div className="segments tcg-source" role="group" aria-label="TCG görünümü">
            <button type="button" aria-pressed={!showSaved} onClick={() => switchView(false)}>Kart kataloğu</button>
            <button type="button" aria-pressed={showSaved} onClick={() => switchView(true)}>Yerel kartlarım</button>
          </div>
          {!online && <p className="tcg-muted" role="status">Çevrimdışısınız. Yerel kartlar ve önbelleğe alınmış sorgular kullanılabilir. Yeni katalog aramaları internet gerektirir.</p>}
          <label className="tcg-field tcg-search">Pokémon adı veya kart numarası
            <span><Search size={17} /><input type="search" value={filters.query} maxLength={100}
              placeholder="Örn. Pikachu veya 025" onChange={event => updateFilters({ query: event.currentTarget.value })} /></span>
          </label>
          <details className="generations tcg-disclosure" open={filtersOpen}
            onToggle={event => setFiltersOpen(event.currentTarget.open)}>
            <summary>Kart filtreleri</summary>
            <div className="tcg-filters">
            <Select label="Kart dili" value={catalogControls ? catalogLanguage : savedLanguage} onChange={value => {
              if (catalogControls) {
                setCatalogLanguage(value as CatalogLanguage)
                updateFilters({ set: '', series: '', rarity: '' })
              } else { setSavedLanguage(value); updateFilters({ set: '', series: '', rarity: '' }) }
            }}>
              {catalogControls ? Object.entries(languages).map(([key, value]) => <option key={key} value={key}>{value}</option>) :
                <><option value="">Tüm diller</option>{Object.entries(manualLanguages).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</>}
            </Select>
            <Select label="Seri" value={filters.series} onChange={value => updateFilters({ series: value, set: '' })}>
              <option value="">Tüm seriler</option>
              {(catalogControls ? facetsData?.series.map(series => [series.id, series.name]) ?? [] : savedSeries)
                .map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
            <Select label="Set" value={filters.set} onChange={value => updateFilters({ set: value })}>
              <option value="">Tüm setler</option>
              {(catalogControls ? (filters.series ? seriesOptions : facetsData?.sets)?.map(set => [set.id, `${set.name} · ${set.id}`]) ?? [] : savedSets)
                .map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
            <Select label="Nadirlik" value={filters.rarity} onChange={value => updateFilters({ rarity: value })}>
              <option value="">Tüm nadirlikler</option>
              {(catalogControls ? facetsData?.rarities ?? [] : savedRarities).map(value => <option key={value}>{value}</option>)}
            </Select>
            <Select label="Varyant" value={filters.variant} onChange={value => updateFilters({ variant: value as CatalogFilters['variant'] })}>
              <option value="">Tüm varyantlar</option>
              {Object.entries(variants).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
              {!catalogControls && savedVariants.map(value => <option key={value}>{value}</option>)}
            </Select>
            </div>
          </details>
          <div className="segments tcg-status" role="group" aria-label="TCG sahiplik durumu">
            {tabs.map(tab => <button type="button" key={tab} aria-pressed={tab === status} onClick={() => {
              setStatus(tab)
              setPage(1)
            }}>{tab}</button>)}
          </div>
          {catalog && (loadError || lookupFailed) && <p className="tcg-muted" role="status">
            {loadError || 'Katalog filtreleri yüklenemedi.'}{' '}
            {online && <button type="button" className="action" onClick={() => setRetry(value => value + 1)}>Yeniden dene</button>}
          </p>}
          {catalog && pending && !loadError && <p className="tcg-muted" role="status">Kartlar yükleniyor…</p>}
          <div className="pokemon-grid tcg-grid">
            {catalog ? visible.map(brief => {
              const card = target(brief)
              const saved = card && entriesById.get(card.id)
              return tile(brief.id, { name: brief.name, number: String(brief.localId), image: card?.image ?? cdnImage(brief.image) },
                saved?.quantity ?? 0, () => void actOnBrief(brief, false), () => void actOnBrief(brief, true), saved?.photo)
            }) : localCards.slice((page - 1) * pageSize, page * pageSize).map(card => tile(card.id, card, card.quantity,
              () => void change(card, 'toggle'), () => setDetail({ cards: [card], id: card.id }), card.photo))}
          </div>
          {catalog ? (!pending && !loadError && !visible.length && <p className="tcg-muted">Bu sayfada eşleşen kart bulunamadı.</p>) :
            (!localCards.length && <p className="tcg-muted">Filtrelere uyan yerel kart yok.</p>)}
          {(page > 1 || (catalog ? cards.length === pageSize : localCards.length > pageSize)) && (
            <div className="tcg-pages" aria-label="Kart sayfaları">
              <button type="button" className="action" aria-label="Önceki kart sayfası" disabled={page === 1 || pending} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18} /></button>
              <span>Sayfa {page}</span>
              <button type="button" className="action" aria-label="Sonraki kart sayfası"
                disabled={catalog ? pending || cards.length < pageSize : page * pageSize >= localCards.length}
                onClick={() => setPage(value => value + 1)}><ChevronRight size={18} /></button>
            </div>
          )}
          <footer>Katalog verileri <a href="https://tcgdex.dev/" target="_blank" rel="noreferrer">TCGdex</a> üzerinden sağlanır.</footer>
        </>
      )}
    </main>
  )
}
