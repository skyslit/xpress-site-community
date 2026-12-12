import { useNavigate } from 'react-router-dom'
import { siteProductsPath, siteUnpublishedProductsPath } from '@/app/router/paths'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

const tabTriggerClass =
  'flex-none rounded-none border-0 px-1 pb-3 pt-1 after:bottom-0! data-active:bg-transparent data-active:shadow-none'

type ProductsListTabsProps = {
  slug: string
  unpublished: boolean
}

export const ProductsListTabs = ({ slug, unpublished }: ProductsListTabsProps) => {
  const navigate = useNavigate()

  return (
    <Tabs
      value={unpublished ? 'unpublished' : 'all'}
      onValueChange={(value) => {
        navigate({
          pathname:
            value === 'unpublished'
              ? siteUnpublishedProductsPath(slug)
              : siteProductsPath(slug),
          search: '',
        })
      }}
      className="w-full gap-0"
    >
      <TabsList
        variant="line"
        aria-label="Product lists"
        className="h-auto w-full justify-start gap-4 rounded-none border-b border-border bg-transparent p-0"
      >
        <TabsTrigger value="all" className={tabTriggerClass}>
          All Products
        </TabsTrigger>
        <TabsTrigger value="unpublished" className={tabTriggerClass}>
          Unpublished
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
