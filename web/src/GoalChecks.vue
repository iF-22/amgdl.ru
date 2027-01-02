<script setup>
import { numberText, progressText, unitText, quantity } from './format'
import { Separator } from 'reka-ui'
import { ArrowRight, Check, Pencil } from 'lucide-vue-next'
import { icons, formatDay } from './plan'
import { actions, hasValue, feedback } from './review'

defineProps({reports:Array})
defineEmits(['check','review'])
</script>

<template>
  <div class="goal-reports">
    <article v-for="r in reports" :key="r.goal.id" class="panel" :class="'color'+r.goal.icon">
      <div class="report-name">
        <span class="tile"><component :is="icons[r.goal.icon]"/></span>
        <div>
          <h3>{{r.goal.title}}</h3>
          <span v-if="!r.future">{{feedback(r,r.check.actual,r.check.expected)[0]}}</span>
          <span v-else>{{r.sum?'Сумма действий':r.scheduled?'Проверка '+formatDay(r.scheduledDate):'План действий'}}</span>
        </div>
        <button v-if="r.canMeasure && r.canPlan" class="icon" title="Изменить замер" aria-haspopup="dialog" @click="$emit('check',r)"><Pencil/></button>
      </div>
      <p v-if="r.experiment" class="experiment"><b>Проверяем</b> · {{r.experiment}}</p>
      <div v-if="r.sum && !r.future" class="readout"><strong>{{progressText({actual:r.check.actual,target:r.goal.target,unit:r.unit})}}</strong>{{r.ongoing?'Накоплено на сегодня':'Накоплено к концу недели'}}</div>
      <p v-else-if="!r.canMeasure" class="experiment">{{r.scheduledDate?'Следующий замер · '+formatDay(r.scheduledDate):r.sum?'Результат считается по записям действий.':'Проверка не запланирована.'}}</p>
      <dl v-else>
        <div v-for="[label,value] in [[r.prior?'Прошлый замер':'На старте',r.before],['Ориентир',r.check.expected],['Результат',r.check.actual]]" :key="label">
          <dt>{{label}}</dt>
          <dd>{{numberText(value)}} <small v-if="hasValue(value)">{{unitText(value,r.unit)}}</small></dd>
        </div>
      </dl>
      <Separator v-if="r.rows.length" class="divider"/>
      <div v-for="row in r.rows" :key="row.task.id" class="effort-row">
        <div>{{row.task.title}}</div>
        <b v-if="row.effort">{{progressText(row.effort)}}</b>
        <b v-else>{{progressText({actual:row.count,target:row.days,unit:'раз'})}}</b>
      </div>
      <div v-if="r.check.lesson || r.check.adjust || r.check.decision" class="takeaway">
        <p v-if="r.check.lesson">{{r.check.lesson}}</p>
        <p v-if="r.check.adjust">{{r.check.adjust}}</p>
        <template v-if="r.check.decision">
          <strong><Check :size="16"/>С {{formatDay(r.check.decision.start)}} · {{r.check.decision.title || actions[r.check.decision.mode]}}</strong>
          <small v-if="r.check.decision.schedule">{{r.check.decision.schedule}}</small>
          <small v-if="hasValue(r.nextCheck?.expected)">Следующий ориентир · {{quantity(r.nextCheck.expected,r.nextCheck.unit)}}</small>
        </template>
      </div>
      <button v-if="r.canPlan" :class="r.check.decision?'subtle':'primary'" aria-haspopup="dialog" @click="$emit('review',r)">
        {{r.check.decision?'Пересмотреть решение':'Разобрать неделю'}} <ArrowRight/>
      </button>
      <button v-else-if="r.canMeasure && (!r.future || r.scheduled)" class="subtle" aria-haspopup="dialog" @click="$emit('check',r)">{{r.future?'Задать ориентир':'Записать результат'}} <Pencil/></button>
    </article>
    <div v-if="!reports.length" class="panel empty">На этой неделе пока нет целей с запланированными действиями.</div>
  </div>
</template>

<style scoped>
.goal-reports{display:grid;grid-template-columns:minmax(0,1fr);gap:18px}
.report-name,.effort-row,dl,strong{display:flex;align-items:center;gap:14px}
.report-name>div{flex:1}
.report-name>div span,dt,small{font-size:var(--caption);font-weight:550;color:var(--muted)}
.report-name .icon{color:var(--muted);margin-right:-8px}
.report-name .icon svg{width:17px}
.readout{padding:13px 15px;background:var(--soft);border-radius:var(--radius);margin:14px 0 6px;font-size:var(--caption);color:var(--muted)}
.readout strong{font-size:19px;color:var(--ink)}
.experiment{margin:14px 0 0;font-size:var(--label);white-space:pre-line}
dl{background:var(--soft);border-radius:14px;margin:20px 0 7px;padding:14px 18px;gap:0;align-items:flex-start}
dl div{flex:1;min-width:0}
dl div+div{padding-left:16px;border-left:1px solid var(--line)}
dd{margin:4px 0 0;font-weight:750;font-size:20px}
dd small{color:inherit}
.divider{height:1px;background:var(--line);margin-top:12px}
.effort-row{justify-content:space-between;font-size:var(--label);font-weight:650;padding:12px 0}
.effort-row+.effort-row{border-top:1px solid var(--line)}
.effort-row b{max-width:45%;flex-shrink:0;text-align:right}
small{display:block;margin-top:3px}
dd small{display:inline}
article>button{margin-top:12px}
.takeaway{font-size:var(--label);margin:12px 0 4px;padding-left:14px;border-left:3px solid var(--color);white-space:pre-line}
.takeaway p{margin:6px 0}
strong{gap:6px}
@media(max-width:540px){
  dl{padding:10px;margin-top:15px}
  dl div+div{padding-left:8px}
  .report-name{gap:10px}
  h3{font-size:var(--input)}
  dd{font-size:17px}
  article>button{width:100%}
}
</style>
