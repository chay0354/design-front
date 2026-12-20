import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { productImagePreviewSrc } from '../utils/productImage'
export function StudioPhoto({src,alt,className='',draggable=false}: {src?:string;alt:string;className?:string;draggable?:boolean}) {
  const [failed,fail]=useState('')
  return !src || failed===src ? <span className={'studio-photo-empty '+className} role="img" aria-label={alt || 'אין תמונה מאושרת'}><ImageOff size={22} strokeWidth={1.3}/><small>תמונה חסרה</small></span> : <img src={productImagePreviewSrc(src)} referrerPolicy="no-referrer" className={className} draggable={draggable} onError={()=>fail(src)} alt={alt} />
}
