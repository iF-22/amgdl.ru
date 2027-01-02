<script setup>
import PlanNav from './PlanNav.vue'
import NightScene from './ui/NightScene.vue'
import { ArrowRight, BookOpen, Languages } from 'lucide-vue-next'
const terms = [
  ['True North','Долгосрочное направление развития'],
  ['Hoshin Objective','Цель, которой вы хотите достичь'],
  ['Hoshin Target','Измеримый результат, к которому стремитесь'],
  ['Hoshin Activities','Регулярные действия для достижения цели'],
  ['PDCA','Цикл планирования, выполнения, проверки и корректировки']
]
</script>
<template>
  <PlanNav page="help"/>
  <main class="shell">
    <section class="hero compact"><NightScene/><span>Хосин Канри</span><h1>О методике</h1></section>
    <article>
      <p>Хосин Канри помогает превратить большую цель в повседневные действия и понять, действительно ли они приносят результат.</p>

      <h2>1. Поставьте цель</h2>
      <p>Определите, чего хотите достичь, как измерите результат и к какому сроку.</p>
      <p>Например, сейчас вы можете поддерживать разговор на английском без переводчика 3&nbsp;минуты. Через три месяца хотите говорить 20&nbsp;минут.</p>

      <h2>2. Выберите действие</h2>
      <p>Что вы можете регулярно делать, чтобы приблизиться к цели?</p>
      <p>Например, каждое утро после завтрака пять минут рассказывать по-английски о вчерашнем дне.</p>
      <p>Начните с небольшого объёма и отмечайте выполненное каждый день.</p>

      <h2>3. Измеряйте результат</h2>
      <p>Есть два способа следить за прогрессом.</p>
      <div class="modes">
        <section class="panel">
          <Languages/><h3>Отдельный замер</h3>
          <p>Время занятий само по себе не говорит о том, насколько лучше вы стали говорить. Раз в месяц проверяйте, сколько минут можете поддерживать разговор без переводчика.</p>
        </section>
        <section class="panel">
          <BookOpen/><h3>Сумма действий</h3>
          <p>Если ваша цель — прочитать книгу на 300&nbsp;страниц, достаточно ежедневно записывать количество прочитанных страниц. Результат складывается автоматически.</p>
        </section>
      </div>

      <h2>4. Подводите итоги</h2>
      <p>Раз в неделю задавайте себе два вопроса. Удаётся ли придерживаться плана? Приближают ли действия к цели?</p>
      <ul>
        <li><strong>Часто пропускаете занятия?</strong> Попробуйте уменьшить нагрузку или выбрать другое время.</li>
        <li><strong>Занимаетесь регулярно, а результат не меняется?</strong> Попробуйте другой подход. Например, замените пересказ разговором с собеседником.</li>
        <li><strong>Всё получается?</strong> Продолжайте в том же ритме.</li>
      </ul>
      <p>Меняйте что-то одно за раз, чтобы понять, что действительно работает.</p>

      <h2 id="terms">Термины Хосин Канри</h2>
      <table aria-labelledby="terms">
        <thead>
          <tr><th scope="col">Термин</th><th scope="col">Значение</th></tr>
        </thead>
        <tbody>
          <tr v-for="[term,meaning] in terms" :key="term">
            <th scope="row">{{term}}</th><td>{{meaning}}</td>
          </tr>
        </tbody>
      </table>
      <dl class="glossary" aria-labelledby="terms">
        <div v-for="[term,meaning] in terms" :key="term">
          <dt>{{term}}</dt>
          <dd>{{meaning}}</dd>
        </div>
      </dl>
      <div class="welcome-actions">
        <a href="/#start" class="primary">Создать цель <ArrowRight/></a>
        <a href="/#demo" class="subtle">Попробовать на примере</a>
      </div>
      <p class="sources">
        <span>Подробнее о методике</span>
        <a href="https://kbjanderson.com/how-to-use-hoshin-kanri-for-personal-organizational-strategic-planning/">Личный Хосин Канри</a> ·
        <a href="https://www.lean.org/lexicon-terms/pdca/">Цикл PDCA</a>
      </p>
    </article>
  </main>
</template>
<style scoped>
.hero span{font-size:var(--body);font-weight:700}
h1{margin-bottom:0}
article{max-width:850px;margin:36px auto 0;font-size:var(--input);line-height:1.75}
h2{font-size:26px;margin:34px 0 12px}
article>p,ul{margin:0 0 14px}
ul{padding-inline-start:var(--gap-xl)}
li+li{margin-top:var(--gap-sm)}
.modes{display:grid;grid-template-columns:repeat(2,1fr);gap:18px;margin:18px 0}
.panel{font-size:var(--body);line-height:1.6}
.panel svg{color:var(--accent)}
.panel h3{margin:6px 0 12px}
table,.glossary{border:1px solid var(--line);border-radius:18px;background:var(--paper);font-size:var(--body);line-height:1.5}
table{width:100%;border-spacing:0;overflow:hidden}
th,td{padding:13px 16px;text-align:left;vertical-align:top;text-wrap:pretty}
thead{background:var(--soft)}
tbody :is(th,td){border-top:1px solid var(--line)}
tbody th{white-space:nowrap}
.glossary{display:none;margin:0}
.glossary>div{padding-block:12px}
.glossary>div+div{border-top:1px solid var(--line)}
dt{font-weight:750}
dd{margin:3px 0 0;text-wrap:pretty}
.sources{font-size:var(--label);color:var(--muted);margin-top:18px;text-align:center}
.sources span{display:block}
.sources a{color:var(--accent);font-weight:650;text-decoration:underline;text-underline-offset:3px}
@media(max-width:735px){
  .modes{grid-template-columns:1fr}
  .hero h1{font-size:clamp(28px,8.5vw,34px)}
  h2{font-size:22px;text-wrap:balance}
  article{--inset:4vw;font-size:var(--body);margin-top:24px}
  article>h2,article>p,ul{margin-inline:var(--inset)}
  table{display:none}
  .glossary{display:block}
  .panel,.glossary{padding-inline:calc(var(--inset) - 1px)}
}
@media(max-width:540px){
  article{--inset:18px}
  .welcome-actions a{width:100%}
}
</style>
