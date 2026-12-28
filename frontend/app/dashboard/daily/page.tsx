import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'Daily ledger | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="daily"/>
}
