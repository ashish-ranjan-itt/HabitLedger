export const titles = {
  top: 'Dashboard',
  welcome: 'Guided setup',
  habits: 'My habits',
  daily: 'Daily ledger',
  recovery: 'Recovery',
  calendar: 'Calendar',
  analytics: 'Analytics',
  capacity: 'Availability',
} as const
export type Section = keyof typeof titles
export const route = (key:Section)=>key==='top'?'/dashboard':'/dashboard/'+key
