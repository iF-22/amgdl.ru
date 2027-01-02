<script setup>
import { ref, computed } from 'vue'
import { CalendarCheck, Check, ChevronDown, Sigma, Trash2, X, Repeat2 } from 'lucide-vue-next'
import { RadioGroupRoot, RadioGroupItem, PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent,
  SelectRoot, SelectTrigger, SelectValue, SelectContent, SelectPortal, SelectViewport,
  SelectItem, SelectItemText, SelectItemIndicator } from 'reka-ui'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { RadioGroup, RadioGroupItem as ShadRadio } from './ui/radio-group'
import * as Shad from './ui/select'
import { defaultCheck, frequencies, automatic } from '../src/measurement'
import { icons } from '../src/plan'
import DateField from './DateField.vue'

const props = defineProps({ reka:Boolean, today:String, error:String })
defineEmits(['save','cancel','remove'])
const goal = defineModel({ required:true })
const picking = ref(false)
const removing = ref(false)
const sum = computed(() => automatic(goal.value))
const methods = [
  { id: 'sum', name: 'Сумма действий', icon: Sigma },
  { id: 'manual', name: 'Отдельный замер', icon: CalendarCheck }
]
const iconNames = ['Горы','Языки','Книга','Росток','Здоровье','Работа','Творчество','Финансы']
function changeFrequency(key) {
  goal.value.frequency = key
  goal.value.firstCheck = defaultCheck(props.today, key, goal.value.due)
}
function changeDue(date) {
  goal.value.due = date
  if (goal.value.firstCheck > date) changeFrequency(goal.value.frequency)
}
</script>

<template>
  <form class="sheet" @submit.prevent="$emit('save')">
    <div class="heading">
      <h2>Изменить цель</h2>
      <button type="button" aria-label="Закрыть" @click="$emit('cancel')"><X :size="19"/></button>
    </div>

    <div class="body">
      <div class="field">
        <label :for="reka?'reka-name':'shad-name'">Название цели</label>
        <div class="title-row">
          <PopoverRoot v-model:open="picking">
            <PopoverTrigger as-child>
              <component :is="reka?'button':Button" type="button" :variant="reka?undefined:'outline'"
                class="icon-choice" :aria-label="'Выбрать значок. Сейчас — '+iconNames[goal.icon]">
                <component :is="icons[goal.icon]" :size="20"/><ChevronDown :size="14"/>
              </component>
            </PopoverTrigger>
            <PopoverPortal>
              <PopoverContent :class="['popup','icon-picker',reka?'reka':'shad']" aria-label="Значок цели" align="start" :side-offset="6">
                <button v-for="(icon,i) in icons" :key="i" type="button" :aria-label="iconNames[i]" :aria-pressed="goal.icon===i"
                  @click="goal.icon=i; picking=false"><component :is="icon" :size="20"/></button>
              </PopoverContent>
            </PopoverPortal>
          </PopoverRoot>
          <input v-if="reka" id="reka-name" class="box" v-model="goal.title" required maxlength="70">
          <Input v-else id="shad-name" class="h-10" v-model="goal.title" required maxlength="70"/>
        </div>
      </div>

      <div class="field">
        <span>Как измерять результат?</span>
        <RadioGroupRoot v-if="reka" v-model="goal.mode" aria-label="Способ измерения" class="segments">
          <RadioGroupItem v-for="m in methods" :key="m.id" :value="m.id">
            <component :is="m.icon" :size="18"/>{{ m.name }}
          </RadioGroupItem>
        </RadioGroupRoot>
        <RadioGroup v-else v-model="goal.mode" aria-label="Способ измерения" class="grid-cols-2 gap-2">
          <label v-for="m in methods" :key="m.id" class="method">
            <ShadRadio :value="m.id" :aria-label="m.name"/>{{ m.name }}
          </label>
        </RadioGroup>
        <p class="hint">{{ sum ? 'Складываем объём выполненных действий.' : 'Вы сами отмечаете результат при каждой проверке.' }}</p>
      </div>

      <div class="amounts">
        <label class="field" v-for="(label,key) in {baseline:sum?'До учёта':'На старте',target:'Цель',unit:'Единица'}" :key="key">
          <span>{{ label }}</span>
          <input v-if="reka" class="box" v-model="goal[key]" required :type="key==='unit'?'text':'number'"
            min="0" max="1000000000" step="any" maxlength="16">
          <Input v-else class="h-10" v-model="goal[key]" required :type="key==='unit'?'text':'number'"
            min="0" max="1000000000" step="any" maxlength="16"/>
        </label>
      </div>

      <DateField label="Срок цели" :reka="reka" :model-value="goal.due" @update:model-value="changeDue"/>
      <div v-if="!sum" :class="['schedule',{paired:goal.frequency!=='event'}]">
        <div class="field">
          <span>Частота проверок</span>
          <SelectRoot v-if="reka" :model-value="goal.frequency" @update:model-value="changeFrequency">
            <SelectTrigger aria-label="Частота проверок" class="box">
              <Repeat2 :size="17"/><SelectValue/><ChevronDown class="ml-auto" :size="16"/>
            </SelectTrigger>
            <SelectPortal>
              <SelectContent class="popup reka frequency" position="popper" :side-offset="6">
                <SelectViewport>
                  <SelectItem v-for="(name,key) in frequencies" :key="key" :value="key">
                    <SelectItemText>{{ name }}</SelectItemText><SelectItemIndicator><Check :size="16"/></SelectItemIndicator>
                  </SelectItem>
                </SelectViewport>
              </SelectContent>
            </SelectPortal>
          </SelectRoot>
          <Shad.Select v-else :model-value="goal.frequency" @update:model-value="changeFrequency">
            <Shad.SelectTrigger aria-label="Частота проверок" class="w-full data-[size=default]:h-10"><Shad.SelectValue/></Shad.SelectTrigger>
            <Shad.SelectContent class="shad">
              <Shad.SelectItem v-for="(name,key) in frequencies" :key="key" :value="key">{{ name }}</Shad.SelectItem>
            </Shad.SelectContent>
          </Shad.Select>
        </div>
        <DateField v-if="goal.frequency!=='event'" v-model="goal.firstCheck" label="Первая проверка" :max="goal.due" :reka="reka"/>
        <p v-else class="hint">Вносите результат, когда он изменится.</p>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>

    <footer>
      <PopoverRoot v-model:open="removing">
        <PopoverTrigger aria-label="Удалить цель" class="trash" type="button"><Trash2 :size="18"/></PopoverTrigger>
        <PopoverPortal>
          <PopoverContent :class="['popup','confirm',reka?'reka':'shad']" aria-label="Удалить цель?" :collision-padding="8" :side-offset="8">
            <p>Удалить цель из примера?</p>
            <button type="button" @click="removing=false">Отмена</button>
            <button type="button" class="error" @click="$emit('remove')">Удалить</button>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
      <template v-if="reka">
        <button type="button" class="dismiss" @click="$emit('cancel')">Отмена</button>
        <button type="submit" class="save"><Check :size="18"/>Сохранить</button>
      </template>
      <template v-else>
        <Button type="button" variant="outline" size="lg" @click="$emit('cancel')">Отмена</Button>
        <Button type="submit" size="lg">Сохранить</Button>
      </template>
    </footer>
  </form>
</template>
