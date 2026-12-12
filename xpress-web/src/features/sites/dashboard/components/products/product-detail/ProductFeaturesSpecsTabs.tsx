import { ListIcon, TableIcon } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SettingsCard } from '../../settings/SettingsCard'
import type { ProductDetail } from '../../../lib/product-detail'

type ProductFeaturesSpecsTabsProps = {
  product: ProductDetail
}

export const ProductFeaturesSpecsTabs = ({ product }: ProductFeaturesSpecsTabsProps) => {
  const features = product.features ?? []
  const specifications = product.specifications ?? {}
  const specEntries = Object.entries(specifications)

  return (
    <SettingsCard divided={false}>
      <Tabs defaultValue="features" className="w-full">
        <div className="border-b border-border px-4 pt-2">
          <TabsList variant="line" className="h-auto w-full justify-start gap-6 rounded-none bg-transparent p-0">
            <TabsTrigger value="features" className="flex-none gap-1.5">
              <ListIcon className="size-3.5" aria-hidden="true" />
              Features
            </TabsTrigger>
            <TabsTrigger value="specifications" className="flex-none gap-1.5">
              <TableIcon className="size-3.5" aria-hidden="true" />
              Specifications
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="features" className="px-4 py-4">
          {features.length > 0 ? (
            <ul className="space-y-2">
              {features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-foreground">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-foreground/60" />
                  {feature}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">No features added yet.</p>
          )}
        </TabsContent>

        <TabsContent value="specifications" className="px-4 py-4">
          {specEntries.length > 0 ? (
            <dl className="space-y-3">
              {specEntries.map(([key, value]) => (
                <div key={key} className="flex justify-between gap-4 text-sm">
                  <dt className="text-muted-foreground">{key}</dt>
                  <dd className="font-medium text-foreground text-right">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No specifications added yet.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </SettingsCard>
  )
}
