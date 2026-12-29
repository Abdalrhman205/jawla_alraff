import { Candy, Coffee, Cookie, Gift, Package, Wheat, createLucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '../lib/types'
import { productUrl } from '../lib/urls'

const Chocolate = createLucideIcon('chocolate', [
  ['rect', { x: '5', y: '2.5', width: '14', height: '19', rx: '2.5', key: 'a' }],
  ['path', { d: 'M12 2.5v19M5 8.8h14M5 15.2h14', key: 'b' }],
])

const kinds = [
  { words: /قهوة|كافيه|كابتشينو/, icon: Coffee, tone: 'bg-[#f3e9e2] text-[#7a4e33]' },
  { words: /هدايا/, icon: Gift, tone: 'bg-[#fbe8ee] text-[#a23b62]' },
  { words: /بسكويت|كوكيز|كراكر|ويفر|راوند|قاليت|رقائق/, icon: Cookie, tone: 'bg-[#fdf0dd] text-[#935d14]' },
  { words: /عل[كق]|لبان|حلوى|جيلي/, icon: Candy, tone: 'bg-[#e4f4ef] text-[#1f7261]' },
  { words: /مكرونة/, icon: Wheat, tone: 'bg-[#fdf0dd] text-[#935d14]' },
  { words: /شوك|شيك|مومنت|ماكس|تابلت|اليت/, icon: Chocolate, tone: 'bg-[#efe9f8] text-[#644a9b]' },
]

/** The product's photo, or a drawing of its kind until a photo is added. */
export function ProductImage({ product, className }: { product: Product; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!product.image_path || failed) {
    const { icon: Icon, tone } = kinds.find((k) => k.words.test(product.name)) ?? { icon: Package, tone: 'bg-ground text-brand-deep' }
    return <div role="img" aria-label={`${product.name}، بلا صورة`} className={`grid place-items-center ${tone} ${className}`}><Icon className="size-[45%] max-h-24" strokeWidth={1.6} /></div>
  }
  return <img src={productUrl(product.image_path)} alt={product.name} loading="lazy" onError={() => setFailed(true)} className={`bg-white object-contain ${className}`} />
}
