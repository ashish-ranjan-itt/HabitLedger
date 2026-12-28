import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'Analytics | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="analytics"/>
}
