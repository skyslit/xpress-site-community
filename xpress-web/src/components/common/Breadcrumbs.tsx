import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftIcon } from 'lucide-react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

export type BreadcrumbItemDef = {
  label: string
  href?: string
}

type AppBreadcrumbsProps = {
  items: BreadcrumbItemDef[]
}

export const AppBreadcrumbs = ({ items }: AppBreadcrumbsProps) => (
  <Breadcrumb className="min-w-0">
    <BreadcrumbList className="flex-nowrap overflow-hidden">
      {items.map((item, index) => {
        const isLast = index === items.length - 1
        const isMiddle = index > 0 && !isLast

        return (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && <BreadcrumbSeparator className="shrink-0" />}
            <BreadcrumbItem className={isMiddle ? 'min-w-0' : 'shrink-0'}>
              {isLast || !item.href ? (
                <BreadcrumbPage className={isLast ? 'shrink-0' : 'truncate'}>
                  {item.label}
                </BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild>
                  <Link
                    to={item.href}
                    title={item.label}
                    className={
                      index === 0
                        ? 'inline-flex shrink-0 items-center gap-1'
                        : 'block min-w-0 truncate'
                    }
                  >
                    {index === 0 && <ArrowLeftIcon className="size-4" aria-hidden="true" />}
                    {item.label}
                  </Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        )
      })}
    </BreadcrumbList>
  </Breadcrumb>
)
