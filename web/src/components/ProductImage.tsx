import { useState } from 'react'
import type { Product } from '../lib/types'
import { productUrl } from '../lib/urls'

export function ProductImage({ product, className }: { product: Product; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!product.image_path || failed) {
    return <div className={`grid place-items-center bg-ground text-center text-[11px] leading-tight font-semibold text-muted ${className}`}>بلا<br />صورة</div>
  }
  return <img src={productUrl(product.image_path)} alt={product.name} loading="lazy" onError={() => setFailed(true)} className={`bg-white object-contain ${className}`} />
}
