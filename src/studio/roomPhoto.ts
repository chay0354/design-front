// The renderer reads JPEG, PNG and WebP up to 15 MiB. Keep supported originals,
// and convert larger or browser-readable alternative formats before upload.
const MAX_BYTES = 15 * 1024 * 1024
const MAX_SIDE = 2400
const supported = /^image\/(jpeg|png|webp)$/

export async function prepareStudioRoomPhoto(file: File): Promise<File> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('לא ניתן לקרוא את תמונת החדר. בחרו צילום JPEG, PNG או WebP.'))
      image.src = url
    })
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('תמונת החדר אינה תקינה.')
    if (supported.test(file.type) && file.size <= MAX_BYTES) return file
    const ratio = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('לא ניתן להכין את צילום החדר להדמיה.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    if (!blob || blob.type !== 'image/jpeg' || blob.size > MAX_BYTES)
      throw new Error('לא ניתן להכין צילום בגודל מתאים להדמיה. בחרו תמונה קטנה יותר.')
    return new File([blob], 'studio-room.jpg', { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
