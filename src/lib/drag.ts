/**
 * Dragging a screenshot out of the panel. The drag carries the picture as a file (what a chat's upload box or a page's drop zone
 * reads), and as a download for the desktop and the file manager. It also carries a private mark, so Hoppy's own panel can tell it
 * is its own picture coming back and not add it again.
 */
export const OWN_DRAG = 'application/x-hoppy-shot'

export function fillDrag(data: DataTransfer, file: File, url: string): void {
  data.effectAllowed = 'copy'
  data.items.add(file)
  data.setData('DownloadURL', `${file.type}:${file.name}:${url}`)
  data.setData(OWN_DRAG, file.name)
}

/** A drag that carries pictures from somewhere else (the desktop, a page), not one of ours */
export function isForeignImageDrag(data: DataTransfer | null): boolean {
  return !!data && data.types.includes('Files') && !data.types.includes(OWN_DRAG)
}
