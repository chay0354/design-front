import { useState, type InputHTMLAttributes } from 'react'
import { Upload } from 'lucide-react'

export function FilePicker({caption, onChange, ...props}: InputHTMLAttributes<HTMLInputElement> & {caption:string}) {
  const [name,setName]=useState('')
  return <span className="db-pick">
    <Upload aria-hidden size={16}/><span dir="auto">{name||caption}</span>
    <input {...props} aria-label={caption} type="file" onChange={e=>{
      setName(e.target.files?.[0]?.name||'')
      onChange?.(e)
    }}/>
  </span>
}
