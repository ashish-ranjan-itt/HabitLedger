import ProtectedPage from '../ProtectedPage'

export const metadata = {title:'My habits | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="habits"/>
}
