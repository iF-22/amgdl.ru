<script setup>
import { CheckboxRoot, CheckboxIndicator } from 'reka-ui'
import { Check, Clock3, Pencil, ChevronRight, CircleCheckBig } from 'lucide-vue-next'
import { computed } from 'vue'
import DayAmount from './DayAmount.vue'
import { icons, effortOn } from './plan'
const props = defineProps({ list:Array, goals:Map, day:String, finished:Boolean, disabled:Boolean })
const rows = computed(()=>props.list.map(t=>({t,effort:effortOn(t,props.day)})))
defineEmits(['toggle','edit','goal','log'])
</script>

<template>
  <section class="panel intentions" :class="{finished}">
    <div class="panel-title">
      <h2>{{finished?'Сделано':'Осталось'}} <span class="count">{{list.length}}</span></h2>
      <slot/>
    </div>
    <div v-if="!list.length" class="empty">
      <CircleCheckBig v-if="!finished" :size="30"/>
      <p v-if="finished">Здесь появятся выполненные действия.</p>
      <p v-else-if="!goals.size">Создайте цель и выберите первый шаг на каждый день.</p>
      <p v-else>Свободное время. На этот день больше ничего не запланировано.</p>
    </div>
    <div v-for="{t,effort} in rows" :key="t.id" class="task" :data-task-id="t.id" :class="{done:finished,quantified:effort}" :data-reminder="t.remind!==false ? t.time : undefined">
      <CheckboxRoot v-if="!effort" class="check" :model-value="finished" :aria-label="(finished?'Отменить выполнение — ':'Выполнить — ')+t.title" :disabled="disabled" @update:model-value="$emit('toggle',t)">
        <CheckboxIndicator as-child><Check :size="16" stroke-width="3"/></CheckboxIndicator>
      </CheckboxRoot>
      <div class="task-body">
        <button class="task-name" title="Изменить действие" aria-haspopup="dialog" @click="$emit('edit',t)">
          <span>{{t.title}}</span><Pencil :size="16" aria-hidden="true"/>
        </button>
        <div class="task-meta">
          <button class="tag" :class="'color'+goals.get(t.goal).icon" aria-haspopup="dialog"
            title="Открыть цель" @click="$emit('goal',goals.get(t.goal))">
            <component :is="icons[goals.get(t.goal).icon]" :size="15" aria-hidden="true"/>
            <span>{{goals.get(t.goal).title}}</span><ChevronRight :size="15" aria-hidden="true"/>
          </button>
          <span class="time" v-if="t.time"><Clock3 :size="15"/>{{t.time}}</span>
        </div>
        <DayAmount v-if="effort" :title="t.title" :effort="effort" :disabled="disabled" @click="$emit('log',t)"/>
      </div>
    </div>
  </section>
</template>
