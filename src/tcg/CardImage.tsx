import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'

export default function CardImage({ image, photo, name }: { image?: string; photo?: Blob; name: string }) {
  const [local, setLocal] = useState<{ photo: Blob; url: string }>()
  const [failed, setFailed] = useState<string>()
  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setLocal({ photo, url })
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const url = local && local.photo === photo ? local.url : image
  return (
    <span className="tcg-art">
      {url && failed !== url ? <img src={url} alt={name} width="245" height="342" loading="lazy" decoding="async"
        crossOrigin={url.startsWith('https:') ? 'anonymous' : undefined} onError={() => setFailed(url)} /> :
        <span className="tcg-unavailable"><ImageOff size={21} aria-hidden="true" />Görsel yok</span>}
    </span>
  )
}
