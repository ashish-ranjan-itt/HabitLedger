import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'Recovery | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="recovery"/>
}
