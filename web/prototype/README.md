# Редактирование цели

Запустите `npm ci` и `npm run dev` в `web/prototype`. Команда `npm run build` создаёт автономный `dist/index.html`. Для тестов нужны Chromium из Playwright (`npx playwright install chromium --only-shell`) и `npm test`.

У двух форм общий черновик. Сохранение и удаление меняют только пример в памяти вкладки. Перезагрузка или кнопка сброса возвращает исходную цель. Прототип не вызывает API и исключён из Docker-сборки.

- Вариант Reka UI использует стили и иллюстрации планировщика, а также шрифт Manrope.
- Вариант shadcn-vue использует Inter, Tailwind и компоненты Button, Input, Select и RadioGroup из [реестра New York v4](https://www.shadcn-vue.com/r/styles/new-york-v4/button.json). В исходниках заменены импорты cn и Lucide. Условия лицензии находятся в [ui/LICENSE](ui/LICENSE).
- Календарь и всплывающие панели в обоих вариантах собраны на Reka UI. Правила дат и периодичности взяты из `../src/measurement.js`.
