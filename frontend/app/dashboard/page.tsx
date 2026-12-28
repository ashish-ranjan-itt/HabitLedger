import ProtectedPage from './ProtectedPage'

export const metadata = {title:'Dashboard | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="top"/>
}
