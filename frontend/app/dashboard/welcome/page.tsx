import ProtectedPage from '../ProtectedPage'

export const metadata={title:'Welcome | HabitLedger'}

export default function Page(){
  return <ProtectedPage active="welcome"/>
}
