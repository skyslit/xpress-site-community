import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { cn } from '@/lib/utils'

/** Page numbers and ellipsis markers for shadcn Pagination. */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const items: Array<number | 'ellipsis'> = [1]
  if (currentPage > 3) items.push('ellipsis')

  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)
  for (let p = start; p <= end; p++) items.push(p)

  if (currentPage < totalPages - 2) items.push('ellipsis')
  items.push(totalPages)
  return items
}

type ListPaginationProps = {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  disabled?: boolean
  className?: string
  /** Prefer hasPrev/hasNext when the API provides them; otherwise derived from page bounds. */
  hasPrevPage?: boolean
  hasNextPage?: boolean
}

export const ListPagination = ({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
  className,
  hasPrevPage = currentPage > 1,
  hasNextPage = currentPage < totalPages,
}: ListPaginationProps) => {
  if (totalPages <= 1) return null

  const items = getPaginationItems(currentPage, totalPages)

  return (
    <Pagination className={cn('justify-center', className)}>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            disabled={!hasPrevPage || disabled}
            onClick={() => onPageChange(currentPage - 1)}
          />
        </PaginationItem>
        {items.map((item, index) =>
          item === 'ellipsis' ? (
            <PaginationItem key={`ellipsis-${index}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={item}>
              <PaginationLink
                isActive={item === currentPage}
                disabled={disabled}
                onClick={() => onPageChange(item)}
              >
                {item}
              </PaginationLink>
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          <PaginationNext
            disabled={!hasNextPage || disabled}
            onClick={() => onPageChange(currentPage + 1)}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}
