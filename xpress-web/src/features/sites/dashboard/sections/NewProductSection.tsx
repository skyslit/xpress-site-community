import { useNavigate, useParams } from 'react-router-dom'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { siteProductsPath } from '@/app/router/paths'
import { NewProductForm } from '../components/products/product-form/NewProductForm'

export const NewProductSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()

  return (
    <NewProductForm
      siteId={site.siteId}
      slug={slug}
      siteName={site.name}
      onCancel={() => navigate(siteProductsPath(slug))}
    />
  )
}

export default NewProductSection
