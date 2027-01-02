import { ref, watch } from 'vue'

const motion = matchMedia('(prefers-reduced-motion: no-preference)')
export const motionAllowed = ref(motion.matches)
motion.addEventListener('change', event=>{ motionAllowed.value = event.matches })

export const tiltAvailable = ref(window.isSecureContext && !!window.DeviceOrientationEvent &&
  (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer:coarse)').matches))
export const tiltEnabled = ref(tiltAvailable.value && localStorage.sceneTilt === 'on')
export const tiltIssue = ref('')

function setTilt(on, issue = '') {
  tiltEnabled.value = on
  tiltIssue.value = issue
  if (on) localStorage.sceneTilt = 'on'
  else localStorage.removeItem('sceneTilt')
}

// Only the switch's user gesture may open a permission prompt.
export async function toggleTilt(on) {
  if (!on) return setTilt(false)
  if (!tiltAvailable.value || !motionAllowed.value) return
  if (DeviceOrientationEvent.requestPermission) {
    try {
      if (await DeviceOrientationEvent.requestPermission() === 'granted') return setTilt(true)
    } catch { /* The browser may reject instead of returning 'denied'. */ }
    return setTilt(false, 'Браузер не разрешил доступ к датчикам движения.')
  }
  setTilt(true)
}

const radians = Math.PI / 180

export function useSceneTilt(active) {
  const target = { x:0, y:0 }
  watch([active, tiltEnabled, motionAllowed], ([visible, enabled, allowed], _, cleanup)=>{
    if (!visible || !enabled || !allowed) return
    let origin
    const timeout = setTimeout(()=>setTilt(false, 'Нет данных о наклоне устройства.'), 3000)
    function move({beta, gamma}) {
      if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return
      // Project gravity onto the screen so wrapped sensor angles never cause a jump.
      const x = Math.cos(beta * radians) * Math.sin(gamma * radians)
      const y = Math.sin(beta * radians)
      const z = Math.cos(beta * radians) * Math.cos(gamma * radians)
      const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * radians
      if (!origin || angle !== origin.angle) {
        clearTimeout(timeout)
        origin = {x, y, z, angle}
      }
      // Rotate the initial gravity vector onto the normal of the screen.
      // This keeps small tilts legible even when the phone is held upright.
      const dot = origin.x*x + origin.y*y + origin.z*z
      const projection = (dot + (origin.z<0 ? -z : z)) / (1 + Math.abs(origin.z))
      const dx = x - origin.x*projection, dy = y - origin.y*projection
      // Limit the whole vector so a diagonal tilt keeps its direction and reach.
      const length = Math.hypot(dx,dy)
      const gain = length ? Math.tanh(length/.145)/length : 0
      target.x = gain * (dx * Math.cos(angle) + dy * Math.sin(angle))
      target.y = gain * (dy * Math.cos(angle) - dx * Math.sin(angle))
    }
    window.addEventListener('deviceorientation', move)
    cleanup(()=>{
      window.removeEventListener('deviceorientation', move)
      clearTimeout(timeout)
      target.x = target.y = 0
    })
  }, {immediate:true})
  return target
}
