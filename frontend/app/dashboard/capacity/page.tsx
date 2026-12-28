import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'Availability | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="capacity"/>
}
