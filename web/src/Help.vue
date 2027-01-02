<script setup>
import PlanNav from './PlanNav.vue'
import NightScene from './ui/NightScene.vue'
import { ArrowRight, BookOpen, Languages } from 'lucide-vue-next'
const terms = [
  ['True North','Долгосрочное направление развития','Ориентир для выбора цели'],
  ['Hoshin Objective','Какого изменения вы хотите достичь','Цель'],
  ['Hoshin Target','По какому показателю и значению вы узнаете об успехе','Показатель и цель в цифрах'],
  ['Hoshin Activities','Что вы делаете для достижения цели','Действия'],
  ['PDCA','Планирование, выполнение, проверка и корректировка','Недельный разбор']
]
</script>
<template>
  <PlanNav page="help"/>
  <main class="shell">
    <section class="hero compact"><NightScene/><span>Хосин Канри</span><h1>О методике</h1></section>
    <article>
      <h2>Как связать цель с каждым днём</h2>
      <p>Хосин Канри помогает выбрать важное направление, поставить измеримую цель и проверять, приближают ли к ней ваши действия. В Амигдале мы адаптировали этот подход для личных планов.</p>
      <p>Начните с одной цели. Укажите исходное значение, желаемый результат и срок. Выберите действие, которое сможете повторять даже в загруженные дни.</p>
      <p>Чтобы <a href="/#start">создать цель</a>, войдите или создайте ключ доступа. Цели, действия и итоги будут доступны на всех ваших устройствах.</p>
      <p><a href="/#demo">Попробовать на примере</a> можно без регистрации. Демонстрационная цель хранится только в этом браузере и не влияет на ваш план.</p>
      <h2>Как измерять результат</h2>
      <div class="modes">
        <section class="panel">
          <BookOpen/><h3>Сумма действий</h3>
          <p>Цель — прочитать книгу на 300 страниц за 30 дней. Действие — читать по 10 страниц после ужина.</p>
          <p>Прочитали 6 страниц — введите 6. Позже прочитали ещё 4 — замените 6 на 10. За день зачтётся 10 страниц, и действие перейдёт в «Сделано».</p>
          <b>Если на старте уже прочли 40 страниц, после этого дня общий итог составит 50 из 300.</b>
        </section>
        <section class="panel">
          <Languages/><h3>Отдельный замер</h3>
          <p>Цель — говорить 20 минут без переводчика. Действие — после завтрака 5 минут пересказывать события на английском.</p>
          <p>Каждый день отмечайте практику галочкой. Раз в месяц проверьте, как долго длится живой разговор без подсказок. Запишите его длительность в «Моих целях».</p>
          <b>Здесь время практики и длительность разговора измеряют разные вещи.</b>
        </section>
      </div>
      <p>Выберите замер раз в неделю, месяц, квартал или по событию. Например, если считаете прочитанные книги, после третьей книги внесите общий результат «3». Повторный ввод в ту же неделю обновляет её результат.</p>
      <p>Способ измерения, периодичность и дату первой проверки можно изменить в «Моих целях» через карандаш. У суммы действий учитываются записи в тех же единицах, что и цель.</p>
      <h2>Что отмечать сегодня</h2>
      <p>У простого действия, например «Позвонить другу», поставьте галочку. У действия с количеством нажмите на «За день» и введите итог за день. Даже если вы сделали только часть, она сохранится. Когда достигнете дневного плана, действие само перейдёт в «Сделано».</p>
      <p>Синяя точка под числом отмечает сегодняшний день, а оранжевая рамка выделяет выбранную дату. Стрелки и свайпы листают недели, сохраняя выбранную дату. Нажмите на число, чтобы открыть действия за этот день. Чтобы выбрать дату в другом месяце или вернуться к сегодняшнему дню, нажмите на диапазон над числами.</p>
      <p>Зелёное кольцо показывает, сколько выполнено за день. У каждого действия равная доля кольца. Если вы прочитали 6 из 10 страниц, заполнится 60% доли чтения. Кольцо замкнётся, когда выполните все действия.</p>
      <h2>Как подвести итоги недели</h2>
      <p>Откройте <a href="/#results">«Итоги»</a> и выберите «Разобрать неделю». Стрелками или свайпом по календарю можно посмотреть итоги другой недели. Если практика часто срывалась, попробуйте другое время или меньший объём. Если практиковались регулярно, а замер несколько раз подряд остаётся прежним, проверьте другой способ. Например, замените пересказ разговором с собеседником.</p>
      <p>Измените что-то одно и запишите, какого эффекта ждёте. Следующая неделя напомнит о решении. Если срок замера ещё не наступил, достаточно оценить, удаётся ли придерживаться расписания.</p>

      <h2 id="terms">Термины Хосин Канри</h2>
      <table aria-labelledby="terms">
        <thead>
          <tr><th scope="col">Термин</th><th scope="col">Значение</th><th scope="col">В Амигдале</th></tr>
        </thead>
        <tbody>
          <tr v-for="[term,meaning,usage] in terms" :key="term">
            <th scope="row">{{term}}</th><td>{{meaning}}</td><td>{{usage}}</td>
          </tr>
        </tbody>
      </table>
      <dl class="glossary" aria-labelledby="terms">
        <div v-for="[term,meaning,usage] in terms" :key="term">
          <dt>{{term}}</dt>
          <dd>{{meaning}}. В&nbsp;Амигдале — {{usage.toLowerCase()}}.</dd>
        </div>
      </dl>
      <p class="sources">Подробнее о методике · <a href="https://kbjanderson.com/how-to-use-hoshin-kanri-for-personal-organizational-strategic-planning/">Личный Хосин Канри</a> · <a href="https://www.lean.org/lexicon-terms/pdca/">Цикл PDCA</a></p>
      <a href="/#start" class="primary">Создать цель <ArrowRight/></a>
    </article>
  </main>
</template>
<style scoped>
a{color:inherit;text-decoration:none;font-weight:650}
p a{color:var(--accent);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
a.primary{color:var(--on-action)}
.hero span{font-size:var(--body);font-weight:700}
h1{margin-bottom:0}
article{max-width:850px;margin:36px auto 0;font-size:var(--input);line-height:1.75}
h2{font-size:26px;margin:34px 0 12px}
p{margin:0 0 14px}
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
td:last-child{width:29%}
.glossary{display:none;margin:0}
.glossary>div{padding-block:12px}
.glossary>div+div{border-top:1px solid var(--line)}
dt{font-weight:750}
dd{margin:3px 0 0;text-wrap:pretty}
.sources{font-size:var(--label);color:var(--muted);margin-block:18px 25px;text-wrap:balance}
@media(max-width:735px){
  .modes{grid-template-columns:1fr}
  h1{font-size:34px}
  h2{font-size:22px;text-wrap:balance}
  article{--inset:4vw;font-size:var(--body);margin-top:24px}
  article>h2,article>p,article>.primary{margin-inline:var(--inset)}
  table{display:none}
  .glossary{display:block}
  .panel,.glossary{padding-inline:calc(var(--inset) - 1px)}
}
@media(max-width:540px){article{--inset:18px}}
</style>
