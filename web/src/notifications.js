export const intervalLabel = minutes => minutes===0 ? 'в момент начала'
  : minutes===60 ? 'за 1 час' : minutes===120 ? 'за 2 часа' : 'за '+minutes+' минут'

export const intervals = [0,5,10,15,30,60,120].map(id=>{
  const label = intervalLabel(id)
  return {id,title:label[0].toUpperCase()+label.slice(1)}
})
