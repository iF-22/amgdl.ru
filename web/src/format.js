import { addDays, formatDay, parseDay } from './plan.js'

// Inputs and readouts share a locale. Stored numbers and user-defined units stay intact.
export const numberOptions = {useGrouping:false,maximumFractionDigits:20}
const numbers = new Intl.NumberFormat('ru-RU', numberOptions)
const plural = new Intl.PluralRules('ru-RU', {maximumFractionDigits:20})
const units = new Map([
  ['минут', ['минута', 'минуты', 'минут']],
  ['страниц', ['страница', 'страницы', 'страниц']],
  ['раз', ['раз', 'раза', 'раз']]
])

export const numberText = value => Number.isFinite(value) ? numbers.format(value) : '—'

export function unitText(value, unit, afterOf = false) {
  const forms = units.get(unit)
  if (!forms || !Number.isFinite(value)) return unit
  const category = plural.select(value)
  if (afterOf) return category==='one' || category==='other' ? forms[1] : forms[2]
  return category==='one' ? forms[0] : category==='many' ? forms[2] : forms[1]
}

export const quantity = (value,unit) => numberText(value)+' '+unitText(value,unit)
export const progressText = ({actual,target,unit}) =>
  numberText(actual)+' из '+numberText(target)+' '+unitText(target,unit,true)
export const goalText = ({value,target,unit}) => numberText(value)+' → '+quantity(target,unit)

export function weekRange(monday,today,compact=false) {
  const sunday = addDays(monday,6)
  const label = key => formatDay(key,{day:'numeric',month:compact?'short':'long'}).replace('.', '')
  if (monday.slice(0,7)===sunday.slice(0,7)) {
    const year = sunday.slice(0,4)
    return parseDay(monday).getDate()+'–'+label(sunday)+(year===today.slice(0,4)?'':' '+year)
  }
  return label(monday)+' — '+label(sunday)
}
