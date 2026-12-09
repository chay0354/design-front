import type { VideoHTMLAttributes } from 'react'
import { createElement } from 'react'

/** A link to a video file (by its ending), as opposed to a picture. */
export const isVideoUrl = (url: string | undefined | null): boolean => Boolean(url && /\.(mp4|m4v|mov|webm|3gp|ogv)(?:[?#].*)?$/i.test(url.trim()))

/** The first picture (not video) in a list of links, for places that need a still image. */
export const firstPicture = (...urls: Array<string | undefined | null>): string => urls.find((u): u is string => Boolean(u) && !isVideoUrl(u)) ?? ''

/** Shows a link as a picture or, if it is a video, as a quiet looping video (muted, inline). */
export function MediaView({ src, alt = '', className, controls = false, ...rest }: { src: string; alt?: string; className?: string; controls?: boolean } & Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src'>) {
  if (isVideoUrl(src)) {
    return createElement('video', { src, className, 'aria-label': alt || undefined, muted: true, autoPlay: true, loop: true, playsInline: true, preload: 'metadata', controls, ...rest })
  }
  return createElement('img', { src, alt, className, referrerPolicy: 'no-referrer' })
}
