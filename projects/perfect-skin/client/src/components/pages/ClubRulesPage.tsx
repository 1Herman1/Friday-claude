import { Link } from 'react-router-dom'
import { ClubRulesLayout } from '@/components/loading/ClubRulesLayout'

export function ClubRulesPage() {
  return (
    <ClubRulesLayout>
        <Link to="/orders" className="inline-flex items-center min-h-11 text-sm font-semibold text-primary underline underline-offset-2">
          Вернуться в кабинет
        </Link>
    </ClubRulesLayout>
  )
}
