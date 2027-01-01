<script setup>
import { ref } from 'vue'
import PlanNav from './PlanNav.vue'
import { Sun, Moon, ArrowLeft, ArrowRight, BookOpen, Languages } from 'lucide-vue-next'
const dark = ref(document.documentElement.dataset.theme==='dark')
function toggle() {
  dark.value=!dark.value
  document.documentElement.dataset.theme=localStorage.theme=dark.value?'dark':'light'
}
const terms = [
  ['True North','Долгосрочное направление развития','Помогает выбрать цель'],
  ['Hoshin Objective','Какого изменения вы хотите достичь','Цель'],
  ['Hoshin Target','По какому показателю и значению вы узнаете об успехе','Показатель и цель в цифрах'],
  ['Hoshin Activities','Что вы делаете для достижения цели','Действия'],
  ['PDCA','Планирование, выполнение, проверка и корректировка','Недельный разбор']
]
</script>
<template>
  <header>
    <div class="shell top">
      <a class="brand" href="/#day"><img src="/mark.svg" alt="">Амигдала</a>
      <PlanNav/>
      <div class="tools">
        <button class="icon" :title="dark?'Светлая тема':'Тёмная тема'" @click="toggle"><component :is="dark?Sun:Moon"/></button>
        <a class="signin" href="/#day"><ArrowLeft :size="16"/>К плану</a>
      </div>
    </div>
  </header>
  <main class="shell">
    <section class="hero compact"><span>Хосин Канри</span><h1>О методике</h1></section>
    <article>
      <h2>Как связать цель с каждым днём</h2>
      <p>Хосин Канри помогает выбрать важное направление, поставить измеримую цель и проверять, приближают ли к ней ваши действия. В Амигдале мы адаптировали этот подход для личных планов.</p>
      <p>Начните с одной цели. Укажите исходное значение, желаемый результат и срок. Выберите действие, которое сможете повторять даже в загруженные дни.</p>
      <p>В первом плане есть два примера. Попробуйте их в <a href="/#day">«Моём дне»</a> или откройте <a href="/#goals">«Мои цели»</a> и нажмите на карандаш, чтобы изменить или удалить пример. Удалённые цели сами не вернутся.</p>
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
      <p>У простого действия, например «Позвонить другу», поставьте галочку. У действия с количеством нажмите на число и введите итог за день. Даже если вы сделали только часть, она сохранится. Когда достигнете дневного плана, действие само перейдёт в «Сделано».</p>
      <p>Синяя точка под числом отмечает сегодняшний день, а оранжевый фон выделяет выбранную дату. Стрелками календаря можно листать недели, сохраняя выбранную дату. Нажмите на число, чтобы открыть действия за этот день.</p>
      <p>Зелёное кольцо показывает, сколько выполнено за день. У каждого действия равная доля кольца. Если вы прочитали 6 из 10 страниц, заполнится 60% доли чтения. Кольцо замкнётся, когда выполните все действия.</p>
      <h2>Как подвести итоги недели</h2>
      <p>Откройте <a href="/#results">«Итоги»</a> и выберите «Разобрать неделю». Если практика часто срывалась, попробуйте другое время или меньший объём. Если практиковались регулярно, а замер несколько раз подряд остаётся прежним, проверьте другой способ. Например, замените пересказ разговором с собеседником.</p>
      <p>Измените что-то одно и запишите, какого эффекта ждёте. Следующая неделя напомнит о решении. Если срок замера ещё не наступил, достаточно оценить, удаётся ли придерживаться расписания.</p>

      <h2>Термины Хосин Канри</h2>
      <table>
        <thead><tr><th>Термин</th><th>Значение</th><th>В Амигдале</th></tr></thead>
        <tbody><tr v-for="row in terms" :key="row[0]"><td v-for="item in row" :key="item">{{item}}</td></tr></tbody>
      </table>
      <p class="sources">Подробнее о методике · <a href="https://kbjanderson.com/how-to-use-hoshin-kanri-for-personal-organizational-strategic-planning/">Личный Хосин Канри</a> · <a href="https://www.lean.org/lexicon-terms/pdca/">Цикл PDCA</a></p>
      <a href="/#start" class="primary">Создать цель <ArrowRight/></a>
    </article>
  </main>
</template>
<style scoped>
a{color:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:8px;font-weight:650}
a.brand{font-weight:800}
p a{color:var(--accent)}
a.primary{color:white}
.hero span{font-size:15px;font-weight:700}
h1{margin-bottom:0}
article{max-width:850px;margin:36px auto 70px;font-size:16px;line-height:1.75}
h2{font-size:26px;margin:34px 0 12px}
p{margin:0 0 14px}
.modes{display:grid;grid-template-columns:repeat(2,1fr);gap:18px;margin:18px 0}
.panel{font-size:15px;line-height:1.6}
.panel svg{color:var(--accent)}
.panel h3{margin:6px 0 12px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:13px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
th{background:var(--soft)}
td:first-child{font-weight:700}
.sources{font-size:14px;color:var(--muted);margin:18px 0 25px}
@media(max-width:735px){
  .modes{grid-template-columns:1fr}
  h1{font-size:34px}
  h2{font-size:22px}
  article{font-size:15px;margin-top:24px}
  table{font-size:13px;line-height:1.5;table-layout:fixed}
  td,th{padding:10px 5px}
  td:nth-child(2),th:nth-child(2){width:41%}
}
</style>
