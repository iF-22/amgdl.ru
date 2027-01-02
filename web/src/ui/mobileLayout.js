import { ref, onUnmounted } from 'vue'

// Both orientations on touchscreens use the same presentation. Keyboard
// height, focus and fields appearing on a later step never change it.
const media = matchMedia('(max-width:735px), (any-pointer:coarse)')
export function useMobileLayout() {
  const mobile = ref(media.matches)
  const sync = ()=>{ mobile.value = media.matches }
  media.addEventListener('change',sync)
  onUnmounted(()=>media.removeEventListener('change',sync))
  return mobile
}
