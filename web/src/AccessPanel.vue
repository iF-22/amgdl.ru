<script setup>
import ConfirmDialog from './ui/ConfirmDialog.vue'
import PlanForm from './ui/PlanForm.vue'
import FormNotice from './ui/FormNotice.vue'
import TextField from './ui/TextField.vue'
import { DialogTitle, CheckboxRoot, CheckboxIndicator } from 'reka-ui'
import { watch, ref, onMounted, onUnmounted } from 'vue'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { QrcodeSvg } from 'qrcode.vue'
import { Bell, Check, Copy, Download, Fingerprint, KeyRound, LogOut, MonitorSmartphone, QrCode, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { api } from './api'

const props = defineProps({initial:String, ticket:String, unsent:Boolean})
const emit = defineEmits(['signedIn','dismiss','notifications','lock'])
const view = ref(props.initial)
const panel = ref(null)
watch(view, ()=>{
  const box = panel.value?.closest('.modal')
  if (box) {
    box.scrollTop = 0
    box.focus({preventScroll:true})
  }
}, {flush:'post'})
const busy = ref(false)
const error = ref('')
const details = ref(null)
const savedCode = ref('')
const input = ref('')
const copied = ref(false)
const pairing = ref(null)
const matches = ref(false)
const enroll = ref(false)
const target = ref(null)
const confirmation = ref('')
const confirming = ref(false)

function ask(event, action, key) {
  event.currentTarget.focus({preventScroll:true})
  error.value=''
  target.value=key
  confirmation.value=action
  confirming.value=true
}
function cancel() {
  error.value=''
  confirming.value=false
}
const site = location.origin
let timer, disposed=false, registered=false
const date = value=>new Date(value*1000).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'})
const messages = {
  renew:['Обновить код восстановления?', 'Прежний код перестанет действовать. Сохраните новый код после подтверждения.', 'Создать новый код'],
  remove:['Удалить ключ доступа?', 'Вход с этим ключом станет невозможен на всех устройствах, где он сохранён. Другие ключи и открытые сеансы останутся.', 'Удалить ключ'],
  delete:['Удалить аккаунт?', 'Все цели, действия, итоги, ключи и сеансы будут удалены без возможности восстановления.', 'Удалить навсегда']
}
function open(name) {
  clearTimeout(timer)
  view.value=name
  error.value=''
}
async function run(fn) {
  if (busy.value) return
  busy.value=true
  emit('lock',true)
  error.value=''
  try { await fn() }
  catch(e) {
    if (e.status || e.constructor===Error) error.value=e.message
    else if (e.name==='InvalidStateError') error.value='Этот ключ уже добавлен. Выберите другой менеджер ключей.'
    else if (e.name==='NotAllowedError' || e.name==='AbortError') error.value='Подтверждение отменено или ключ недоступен.'
    else error.value='Не удалось выполнить действие. Проверьте соединение и повторите.'
  } finally {
    busy.value=false
    emit('lock',view.value==='code' || view.value==='linked')
  }
}
async function passkey(action,extra={}) {
  if (!window.isSecureContext || !window.PublicKeyCredential)
    throw new Error('Для ключей доступа откройте сайт через HTTPS в современном браузере.')
  const optionsJSON=await api('auth/begin',{action,...extra})
  const response=optionsJSON.user
    ? await startRegistration({optionsJSON})
    : await startAuthentication({optionsJSON})
  return api('auth/finish',response)
}
function showCode(code) {
  savedCode.value=code
  copied.value=false
  open('code')
}
function enter(action) {
  run(async()=>{
    const result=await passkey(action,action==='recover'?{code:input.value}:{})
    input.value=''
    registered=action==='register'
    if (result?.code) showCode(result.code)
    else emit('signedIn')
  })
}
function continueAfterCode() {
  savedCode.value=''
  emit('lock',false)
  if (props.initial==='account') open('account')
  else emit('signedIn',registered)
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText(savedCode.value)
    copied.value=true
  } catch { error.value='Выделите код и скопируйте вручную.' }
}
async function loadAccount() {
  details.value=await api('account')
  open('account')
}
function addKey() {
  run(async()=>{
    if (!details.value.canEnroll) {
      await passkey('authorize')
      details.value.canEnroll=true
      open('add')
      return
    }
    try { await passkey('add') }
    catch (e) {
      if (e.status===403) details.value.canEnroll=false
      throw e
    }
    await loadAccount()
  })
}
function manage() {
  run(async()=>{
    const action = confirmation.value
    const result=await passkey(action,{keyId:target.value?.id})
    confirming.value=false
    if (action==='renew') showCode(result.code)
    else if (action==='delete') returnHome()
    else await loadAccount()
  })
}
function revoke(id) {
  run(async()=>{
    await api('revoke',{id})
    await loadAccount()
  })
}
function returnHome() {
  history.replaceState(null,'','/#day')
  location.reload()
}
function logout() {
  run(async()=>{
    await api('logout',{})
    returnHome()
  })
}

function addLinkedKey() {
  run(async()=>{
    await passkey('add')
    emit('signedIn')
  })
}
function qr() {
  run(async()=>{
    pairing.value=await api('auth/qr',{})
    open('qr')
    timer=setTimeout(poll,1200)
  })
}
async function poll() {
  const ticketId=pairing.value.ticket
  try {
    const result=await api('poll',{ticketId})
    if (disposed || view.value!=='qr') return
    if (result) {
      if (result.enroll) {
        open('linked')
        emit('lock',true)
      } else emit('signedIn')
      return
    }
    error.value=''
  } catch (e) {
    if (disposed || view.value!=='qr') return
    if (e.status===410) return open('expired')
    error.value='Нет связи. Повторяем проверку…'
  }
  timer=setTimeout(poll,1500)
}
function cancelQr() {
  if (view.value==='qr') api('auth/deny',{ticketId:pairing.value.ticket}).catch(()=>{})
  open('login')
}
function approve() {
  run(async()=>{
    await passkey('pair',{ticket:props.ticket,enroll:enroll.value})
    open('approved')
  })
}
function deny() {
  run(async()=>{
    await api('auth/deny',{ticketId:props.ticket})
    emit('lock',false)
    emit('dismiss')
  })
}
onMounted(()=>{
  if (view.value==='account') run(loadAccount)
  if (view.value==='approve') run(async()=>{
    pairing.value=await api('auth/inspect',{ticketId:props.ticket})
  })
})
onUnmounted(()=>{
  disposed=true
  clearTimeout(timer)
  if (view.value==='qr') cancelQr()
})
</script>

<template>
  <div ref="panel" class="access" :aria-busy="busy">
    <template v-if="view==='register'">
      <Fingerprint class="badge"/>
      <DialogTitle>Создайте ключ доступа</DialogTitle>
      <p>Подтверждайте вход лицом, отпечатком пальца или PIN-кодом устройства. Ваши цели будут доступны на всех устройствах.</p>
      <button class="primary" :disabled="busy" @click="enter('register')"><KeyRound/>Создать ключ доступа</button>
      <button class="quiet" :disabled="busy" @click="open('login')">Уже есть аккаунт? Войти</button>
    </template>
    <template v-else-if="view==='login'">
      <DialogTitle>Войти в Амигдалу</DialogTitle>
      <button class="primary" :disabled="busy" @click="enter('login')"><Fingerprint/>Войти с ключом доступа</button>
      <button class="subtle" :disabled="busy" @click="qr"><QrCode/>Войти по QR-коду</button>
      <button class="quiet" :disabled="busy" @click="open('recover')">Восстановить доступ</button>
      <button class="text-action" :disabled="busy" @click="open('register')">Создать аккаунт</button>
    </template>
    <template v-else-if="view==='recover'">
      <DialogTitle>Восстановить доступ</DialogTitle>
      <p>Введите код и создайте новый ключ. Прежние ключи и код перестанут действовать, остальные сеансы завершатся. Цели сохранятся.</p>
      <PlanForm @submit="enter('recover')" @input="error=''">
        <TextField label="Код восстановления" v-model="input" required autocomplete="off" spellcheck="false" autocapitalize="characters" maxlength="60" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"/>
        <button class="primary" :disabled="busy || !input">Создать новый ключ</button>
      </PlanForm>
      <button class="quiet" :disabled="busy" @click="input='';open('login')">Назад</button>
    </template>
    <template v-else-if="view==='code'">
      <ShieldCheck class="badge"/>
      <DialogTitle>Сохраните код восстановления</DialogTitle>
      <p>Он понадобится, если вы потеряете все ключи. Без ключей и кода восстановить доступ не получится.</p>
      <code class="secret">{{savedCode}}</code>
      <div class="tools">
        <button class="subtle" @click="copyCode"><Copy/>{{copied?'Скопировано':'Скопировать'}}</button>
        <a class="subtle" download="amgdl-recovery.txt" :href="'data:text/plain;charset=utf-8,'+encodeURIComponent('amgdl.ru\n'+savedCode+'\n')"><Download/>Скачать</a>
      </div>
      <p>Код показывается один раз. Храните его отдельно от устройства и никому не передавайте.</p>
      <button class="primary" @click="continueAfterCode">Продолжить</button>
    </template>
    <template v-else-if="view==='qr'">
      <DialogTitle>Вход по QR-коду</DialogTitle>
      <p>Наведите камеру телефона с ключом доступа на QR-код. Он действует одну минуту.</p>
      <QrcodeSvg class="qr" :value="site+'/#pair='+pairing.ticket" :size="220" :margin="4" level="M" role="img" aria-label="QR-код для входа"/>
      <span class="digits">{{pairing.code}}</span>
      <p>Сверьте цифры на обоих экранах и подтвердите вход на телефоне. Не пересылайте QR-код.</p>
      <button class="quiet" @click="cancelQr">Отмена</button>
    </template>
    <template v-else-if="view==='expired'">
      <DialogTitle>QR-код недействителен</DialogTitle>
      <p>Время вышло или запрос отклонён.</p>
      <button class="primary" :disabled="busy" @click="qr">Показать новый QR-код</button>
      <button class="quiet" :disabled="busy" @click="open('login')">Назад</button>
    </template>
    <template v-else-if="view==='approve'">
      <DialogTitle>Разрешить вход?</DialogTitle>
      <template v-if="pairing">
        <h3><MonitorSmartphone/> {{pairing.device}}</h3>
        <span class="digits">{{pairing.code}}</span>
        <p>На этом компьютере откроется ваш личный план. Подтверждайте только вход, который начали сами. Не подтверждайте QR-коды, присланные в сообщениях.</p>
        <CheckboxRoot class="check-line" v-model="matches">
          <span><CheckboxIndicator as-child><Check/></CheckboxIndicator></span>Я вижу эти цифры на своём компьютере
        </CheckboxRoot>
        <CheckboxRoot class="check-line" v-model="enroll">
          <span><CheckboxIndicator as-child><Check/></CheckboxIndicator></span>Разрешить добавить ключ на этом компьютере в течение 5 минут
        </CheckboxRoot>
        <button class="primary" :disabled="busy||!matches" @click="approve"><Fingerprint/>Разрешить вход</button>
        <button class="quiet" :disabled="busy" @click="deny">Отклонить</button>
      </template>
    </template>
    <template v-else-if="view==='approved'">
      <ShieldCheck class="badge"/><DialogTitle>Вход разрешён</DialogTitle>
      <p>Вернитесь к компьютеру. Эту вкладку можно закрыть.</p>
      <button class="primary" @click="$emit('dismiss')">Готово</button>
    </template>
    <template v-else-if="view==='linked'">
      <DialogTitle>Добавить ключ на этом устройстве?</DialogTitle>
      <p>В следующий раз вы сможете войти без телефона. Добавляйте ключ только на личном устройстве.</p>
      <button class="primary" :disabled="busy" @click="addLinkedKey">Добавить ключ доступа</button>
      <button class="quiet" :disabled="busy" @click="$emit('signedIn')">Позже</button>
    </template>
    <template v-else-if="view==='account'">
      <DialogTitle>Мой аккаунт</DialogTitle>
      <template v-if="details">
        <section>
          <h3>Мои ключи доступа</h3>
          <div v-for="key in details.passkeys" :key="key.id" class="entry">
            <KeyRound/><div>{{key.device}}<small>Добавлен {{date(key.created)}}</small></div>
            <button v-if="details.passkeys.length>1" :disabled="busy" class="icon danger" title="Удалить ключ" aria-haspopup="dialog"
              :aria-label="'Удалить ключ — '+key.device+', '+date(key.created)" @click="ask($event,'remove',key)"><Trash2/></button>
          </div>
          <button :disabled="busy" class="subtle" @click="addKey">Добавить ключ доступа</button>
        </section>
        <section>
          <h3>Активные устройства</h3>
          <div v-for="session in details.sessions" :key="session.id" class="entry">
            <MonitorSmartphone/><div>{{session.device}}<small>{{session.current?'Это устройство · ':''}}{{date(session.created)}}</small></div>
            <button v-if="!session.current" class="text-action" :disabled="busy" @click="revoke(session.id)">Завершить</button>
          </div>
        </section>
        <button class="quiet" :disabled="busy" aria-haspopup="dialog" @click="ask($event,'renew')">Создать новый код восстановления</button>
        <button class="subtle" :disabled="busy" @click="$emit('notifications')"><Bell/>Уведомления</button>
        <button class="quiet" :disabled="busy||unsent" @click="logout"><LogOut/>Выйти на этом устройстве</button>
        <button class="quiet danger" :disabled="busy||unsent" aria-haspopup="dialog" @click="ask($event,'delete')">Удалить аккаунт</button>
        <p v-if="unsent">Перед выходом дождитесь сохранения изменений.</p>
      </template>
      <button v-else-if="!busy" class="subtle" @click="run(loadAccount)">Повторить</button>
    </template>
    <template v-else-if="view==='add'">
      <DialogTitle>Добавить ключ доступа</DialogTitle>
      <p>Выберите устройство или менеджер, в котором будет храниться новый ключ.</p>
      <button class="primary" :disabled="busy" @click="addKey">Создать ключ</button>
    </template>
    <ConfirmDialog v-if="confirmation" :open="confirming" :busy="busy" v-model:error="error"
      :title="messages[confirmation][0]" :action="messages[confirmation][2]" @update:open="cancel" @confirm="manage">
      <strong v-if="target">{{target.device}} · {{date(target.created)}}</strong>
      <p>{{messages[confirmation][1]}}</p>
    </ConfirmDialog>
    <div v-if="busy" class="toast toast-local" role="status">Подождите…</div>
    <FormNotice v-if="!confirming" v-model="error"/>
  </div>
</template>

<style scoped>
.access{display:grid;gap:var(--gap-md);grid-template-columns:minmax(0,1fr)}
.badge{width:44px;height:44px;padding:8px;color:var(--accent);border-radius:14px;background:var(--soft)}
small{color:var(--muted)}
small{font-size:var(--caption)}
.entry,h3,.tools{display:flex;gap:10px;align-items:center}
.entry{padding:12px 0;font-size:var(--label);border-top:1px solid var(--line)}
.entry div{flex:1}
.entry small{display:block}
.entry svg,button svg{width:18px;height:18px}
h3{margin-bottom:7px}
section .subtle,.tools>*{flex:1;width:100%}
.tools{flex-wrap:wrap}
.secret,.digits{text-align:center;background:var(--soft);border-radius:var(--radius);padding:13px 6px;font:700 clamp(14px,4vw,18px)/1.5 monospace;user-select:all;overflow-wrap:anywhere}
.secret{text-wrap:balance}
@media(max-width:390px){
  .tools{gap:7px}
  .tools>*{padding:9px 5px;font-size:var(--caption);gap:var(--gap-xs);white-space:nowrap}
  .tools>button{flex:1.28}
}
.digits{font-size:26px;letter-spacing:.2em;padding:6px}
.qr{max-width:100%;height:auto;justify-self:center;border-radius:var(--radius);stroke:none}
.access .check-line{display:flex;align-items:flex-start;justify-content:start;text-align:left;gap:10px;font-size:var(--label)}
.check-line span{display:grid;place-items:center;flex:none;width:21px;height:21px;border-radius:6px;border:1px solid var(--muted)}
.check-line[aria-checked=true] span{background:var(--tint);border-color:var(--accent);color:var(--accent)}

</style>
