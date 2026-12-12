import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { ErrorState } from '@/components/common/ErrorState'
import { siteDashboardPath } from '@/app/router/paths'

export const SiteSectionNotFoundPage = () => {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()

  usePageTitle('Section not found')

  return (
    <ErrorState
      title="Page not found"
      description="This section doesn't exist for this site."
      onRetry={() => navigate(siteDashboardPath(slug!))}
      retryLabel="Back to store"
    />
  )
}

export default SiteSectionNotFoundPage
