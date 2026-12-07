import { createElement, type ElementType, type ReactNode } from 'react'
import { setPendingText, useSiteTexts } from '../data/siteTexts'

/**
 * A text on a general site page that the admin can change.
 * Customers see the saved text (or the built-in one); in edit mode the admin types over it.
 * A line break in the text shows as a new line.
 */
export function EditableText({ k, children, as = 'span', className }: { k: string; children: string; as?: ElementType; className?: string }) {
  const { text, editing, pending } = useSiteTexts()
  const value = text(k, children)
  if (!editing) return createElement(as, { className, 'data-site-text': k }, withBreaks(value))
  const changed = k in pending
  return createElement(
    as,
    {
      className: `${className ?? ''} whitespace-pre-line cursor-text rounded-sm outline-dashed outline-1 outline-offset-2 ${changed ? 'outline-[#C08A2B] bg-[#FFF6E0]' : 'outline-[#B49A84]/70 hover:bg-[#FFF9EE]'}`,
      contentEditable: true,
      suppressContentEditableWarning: true,
      'data-site-text': k,
      title: 'לחצו כדי לערוך. מחיקת כל הטקסט מחזירה את הטקסט המקורי.',
      onBlur: (e: React.FocusEvent<HTMLElement>) => {
        const typed = e.currentTarget.innerText
        if (typed.trim() !== value.trim()) setPendingText(k, typed, children)
      },
      onClick: (e: React.MouseEvent) => e.preventDefault(),
    },
    value,
  )
}

function withBreaks(value: string): ReactNode {
  if (!value.includes('\n')) return value
  const lines = value.split('\n')
  return lines.flatMap((line, i) => (i ? [<br key={i} />, line] : [line]))
}
