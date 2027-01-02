<script setup>
import { CheckboxRoot, CheckboxIndicator, ProgressRoot } from 'reka-ui'
import { Check, Clock3, Ellipsis, CircleCheckBig } from 'lucide-vue-next'
import { icons, effortOn } from './plan'
defineProps({ list:Array, goals:Map, day:String, finished:Boolean, disabled:Boolean })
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
    <div v-for="t in list" :key="t.id" class="task" :class="{done:finished}" :data-reminder="t.remind!==false ? t.time : undefined">
      <ProgressRoot class="meter" v-if="effortOn(t,day)" :aria-label="t.title"
        :model-value="Math.min(100,effortOn(t,day).actual/effortOn(t,day).target*100)" :style="{'--fill': Math.min(100,effortOn(t,day).actual/effortOn(t,day).target*100)+'%'}">
        <Check v-if="finished" :size="15"/>
      </ProgressRoot>
      <CheckboxRoot v-else class="check" :model-value="finished" :aria-label="(finished?'Отменить выполнение — ':'Выполнить — ')+t.title" :disabled="disabled" @update:model-value="$emit('toggle',t)">
        <CheckboxIndicator as-child><Check :size="16" stroke-width="3"/></CheckboxIndicator>
      </CheckboxRoot>
      <div class="task-body">
        <button class="task-name" aria-haspopup="dialog" @click="$emit('edit',t)">{{t.title}}</button>
        <button v-if="effortOn(t,day)" class="amount" title="Записать количество" :disabled="disabled" aria-haspopup="dialog" @click="$emit('log',t)">
          {{effortOn(t,day).actual}} из {{effortOn(t,day).target}} {{t.effort.unit}}
        </button>
        <button class="tag" :class="'color'+goals.get(t.goal).icon" aria-haspopup="dialog" @click="$emit('goal',goals.get(t.goal))">
          <component :is="icons[goals.get(t.goal).icon]" :size="14"/>{{goals.get(t.goal).title}}
        </button>
      </div>
      <span class="time" v-if="t.time"><Clock3 :size="15"/>{{t.time}}</span>
      <button class="icon more" :title="'Изменить — '+t.title" aria-haspopup="dialog" @click="$emit('edit',t)"><Ellipsis/></button>
    </div>
  </section>
</template>
