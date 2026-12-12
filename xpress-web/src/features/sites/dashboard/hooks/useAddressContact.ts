import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchAddressContact,
  updateAddressContact,
} from '@/features/sites/api/address-contact.api'
import type { AddressContact } from '@/features/sites/api/address-contact.schemas'

export const useAddressContact = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.addressContact.all(siteId ?? ''),
    queryFn: () => fetchAddressContact(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateAddressContact = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (addressContact: AddressContact) =>
      updateAddressContact(siteId, addressContact),
    onSuccess: (addressContact) => {
      queryClient.setQueryData(queryKeys.addressContact.all(siteId), addressContact)
    },
  })
}
