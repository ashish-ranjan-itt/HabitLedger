import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'Calendar | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="calendar"/>
}
