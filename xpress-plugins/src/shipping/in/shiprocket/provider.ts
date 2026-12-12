import { getDb } from '../../../db'
import { shiprocketGet, shiprocketPost } from './client'

const ORDERS = 'shiprocket_orders'

export type CourierRate = {
    courier_company_id: string
    courier_name: string
    rate: number
    freight_charge: number
    cod_charges: number
    rto_charges: number
    etd: string
    is_recommended: boolean
    recommendation_note: string
    rating: number
}

export type PickupResult = {
    courierName: string
    trackingId: string
    pickupScheduledDate: string
    labelUrl: string
    manifestUrl: string
}

function shiprocketErrorMessage(error: unknown, fallback: string): string {
    if (error && typeof error === 'object' && 'response' in error) {
        const data = (error as { response?: { data?: { message?: string; response?: { data?: { awb_assign_error?: string } } } } }).response?.data
        if (typeof data?.response?.data?.awb_assign_error === 'string') return data.response.data.awb_assign_error
        if (typeof data?.message === 'string') return data.message
    }
    return error instanceof Error ? error.message : fallback
}

function formatOrderDate(value: unknown): string {
    const date = new Date(typeof value === 'string' || typeof value === 'number' ? value : '')
    if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10)
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${date.getFullYear()}-${month}-${day}`
}

export class ShiprocketProvider {
    async getAccountStatus(siteId: string, pickupLocationId: number) {
        const pickupAddress = await this.fetchPickupLocationById(siteId, pickupLocationId)
        if (!pickupAddress) throw new Error('Pickup location not found')
        const accountBalance = await shiprocketGet(siteId, 'https://apiv2.shiprocket.in/v1/external/account/details/wallet-balance')
        let balance = Number(accountBalance?.data?.data?.balance_amount)
        if (!Number.isFinite(balance)) balance = 0
        return {
            pickupAddressName: String(pickupAddress.pickup_location || ''),
            pickupAddressVerified: pickupAddress.phone_verified === 1,
            accountBalance: balance,
        }
    }

    async getCourierRates(siteId: string, input: {
        pickup_postcode: string
        delivery_postcode: string
        weight: string
        cod: boolean
        declared_value?: number
    }): Promise<{ items: CourierRate[] }> {
        const response = await shiprocketGet(siteId, 'https://apiv2.shiprocket.in/v1/external/courier/serviceability/', {
            pickup_postcode: input.pickup_postcode,
            delivery_postcode: input.delivery_postcode,
            cod: input.cod ? 1 : 0,
            weight: input.weight,
            ...(input.declared_value !== undefined ? { declared_value: input.declared_value } : {}),
        })
        const data = response.data
        if (data?.status !== 200) throw new Error(data?.message || 'Failed to get courier rates')
        const recommended = data?.data?.recommended_courier_company_id
        const items: CourierRate[] = (data?.data?.available_courier_companies || []).map((item: any) => {
            const isRecommended = item.courier_company_id === recommended
            return {
                courier_company_id: String(item.courier_company_id),
                courier_name: item.courier_name,
                rate: item.rate,
                freight_charge: item.freight_charge,
                cod_charges: item.cod_charges,
                rto_charges: item.rto_charges,
                etd: item.etd,
                is_recommended: isRecommended,
                recommendation_note: isRecommended ? 'Recommended by Shiprocket' : '',
                rating: item.rating,
            }
        })
        return { items }
    }

    async fetchAllPickupLocations(siteId: string) {
        const res = await shiprocketGet(siteId, 'https://apiv2.shiprocket.in/v1/external/settings/company/pickup')
        return res?.data?.data?.shipping_address || []
    }

    async fetchPickupLocationById(siteId: string, pickupLocationId: number) {
        const pickupAddresses = await this.fetchAllPickupLocations(siteId)
        return pickupAddresses.find((address: any) => address.id === pickupLocationId) || null
    }

    async createPickupLocation(siteId: string, payload: Record<string, unknown>) {
        const result = await shiprocketPost(siteId, 'https://apiv2.shiprocket.in/v1/external/settings/company/addpickup', {
            ...payload,
            pickup_location: `xpress-pickup-${Date.now()}`,
            country: 'India',
        })
        return result?.data?.address || result?.data?.data || null
    }

    private async createOrder(state: {
        siteId: string
        orderId: string
        xpressOrder: any
        pickupAddress: any
        overrideInput: { weight: string; length: number; breadth: number; height: number }
        shiprocketOrderDoc: any
    }) {
        const order = state.xpressOrder
        const orderItems = (order.items || [])
            .filter((item: any) => item?.isDigital !== true && item?.normalizedProduct?.isDigital !== true)
            .map((item: any) => ({
                name: item.name,
                sku: item?.normalizedProduct?.productCode || item?.normalizedProduct?.slug || item.productId,
                units: item.quantity,
                selling_price: Number(Number(item.finalPriceAfterTax / item.quantity).toFixed(2)),
                discount: 0,
                tax: item.gstRate,
                hsn: item.hsnSacCode,
            }))
        if (orderItems.length === 0) throw new Error('No physical items to ship')

        const weightKg = state.overrideInput.weight
            ? Number(state.overrideInput.weight)
            : Number(order.deliveryMeta?.totalWeightGrams || 0) / 1000

        const orderPayload = {
            order_id: state.orderId,
            order_date: formatOrderDate(order.createdAt),
            pickup_location: state.pickupAddress.pickup_location,
            billing_customer_name: order.deliveryAddress.name,
            billing_last_name: order.deliveryAddress.name,
            billing_address: order.deliveryAddress.address,
            billing_city: order.deliveryAddress.city,
            billing_pincode: order.deliveryAddress.pinCode,
            billing_state: order.deliveryAddress.state,
            billing_country: 'India',
            billing_email: order.customerInfo.email,
            billing_phone: String(order.deliveryAddress.phone).split(' ').join(''),
            shipping_is_billing: true,
            order_items: orderItems,
            payment_method: order.paymentMethod.type === 'cod' ? 'COD' : 'Prepaid',
            sub_total: order.paymentMethod.type === 'cod' ? order.pricing.payOnDeliveryAmount : order.pricing.totalWithTax,
            length: state.overrideInput.length,
            breadth: state.overrideInput.breadth,
            height: state.overrideInput.height,
            weight: weightKg,
        }

        const db = getDb()
        if (!state.shiprocketOrderDoc?.shiprocketOrderInfo) {
            try {
                const result = await shiprocketPost(state.siteId, siteUrl(state.siteId, 'orders/create/adhoc'), orderPayload)
                state.shiprocketOrderDoc = await db.collection(ORDERS).findOneAndUpdate(
                    { orderId: state.orderId, siteId: state.siteId },
                    {
                        $set: {
                            siteId: state.siteId,
                            orderId: state.orderId,
                            shiprocketOrderInfo: result.data,
                            createdAt: new Date(),
                        },
                    },
                    { upsert: true, returnDocument: 'after' },
                )
            } catch (error) {
                throw new Error(shiprocketErrorMessage(error, 'Failed to create Shiprocket order'))
            }
        } else {
            try {
                await shiprocketPost(state.siteId, siteUrl(state.siteId, 'orders/update/adhoc'), orderPayload)
            } catch (error) {
                throw new Error(shiprocketErrorMessage(error, 'Failed to update Shiprocket order'))
            }
        }
    }

    async schedulePickup(input: {
        siteId: string
        orderId: string
        xpressOrder: any
        pickupLocationId: number
        selectedCourierCompanyId: string
        overrideInput: { weight: string; length: number; breadth: number; height: number; boxName: string }
    }): Promise<PickupResult> {
        const db = getDb()
        const pickupAddress = await this.fetchPickupLocationById(input.siteId, input.pickupLocationId)
        if (!pickupAddress) throw new Error('Pickup address could not be fetched from Shiprocket')

        const state = {
            siteId: input.siteId,
            orderId: input.orderId,
            xpressOrder: input.xpressOrder,
            pickupAddress,
            overrideInput: input.overrideInput,
            selectedCourierCompanyId: input.selectedCourierCompanyId,
            shiprocketOrderDoc: await db.collection(ORDERS).findOne({ orderId: input.orderId, siteId: input.siteId }),
            shiprocketOrder: null as any,
        }

        await this.createOrder(state)

        const shiprocketOrderId = state.shiprocketOrderDoc?.shiprocketOrderInfo?.order_id
        if (shiprocketOrderId) {
            state.shiprocketOrder = await this.getShiprocketOrderById(String(shiprocketOrderId), input.siteId)
        }
        if (!state.shiprocketOrder?.awb_data?.awb) await this.generateAirwaybill(state)
        if (!state.shiprocketOrderDoc?.pickupInfo) await this.requestShipmentPickup(state)
        if (!state.shiprocketOrderDoc?.labelInfo) await this.getLabelUrl(state)
        const manifestUrl = await this.getManifestUrl(state)

        state.shiprocketOrder = await this.getShiprocketOrderById(String(state.shiprocketOrderDoc.shiprocketOrderInfo.order_id), input.siteId)
        state.shiprocketOrderDoc = await db.collection(ORDERS).findOne({ orderId: input.orderId, siteId: input.siteId })

        const courierName = state.shiprocketOrder?.shipments?.courier || ''
        const trackingId = state.shiprocketOrder?.awb_data?.awb || ''
        const pickupScheduledDate = state.shiprocketOrder?.shipments?.pickup_scheduled_date || ''
        const labelUrl = state.shiprocketOrderDoc?.labelInfo?.label_url || ''
        if (!trackingId || !labelUrl || !manifestUrl) {
            throw new Error('Shiprocket pickup completed without required fulfillment documents')
        }
        return { courierName, trackingId, pickupScheduledDate, labelUrl, manifestUrl }
    }

    private async getShiprocketOrderById(orderId: string, siteId: string) {
        const result = await shiprocketGet(siteId, `https://apiv2.shiprocket.in/v1/external/orders/show/${orderId}`)
        return result?.data?.data || null
    }

    private async requestShipmentPickup(state: { siteId: string; orderId: string; shiprocketOrderDoc: any }) {
        const shipmentId = state.shiprocketOrderDoc?.shiprocketOrderInfo?.shipment_id
        if (!shipmentId) throw new Error('Shipment ID not found')
        try {
            const result = await shiprocketPost(state.siteId, siteUrl(state.siteId, 'courier/generate/pickup'), { shipment_id: shipmentId })
            await getDb().collection(ORDERS).updateOne(
                { orderId: state.orderId, siteId: state.siteId },
                { $set: { pickupInfo: result.data } },
            )
        } catch (error) {
            const message = shiprocketErrorMessage(error, 'Failed to schedule shipment pickup')
            if (message.replace(/\.$/, '').trim().toLowerCase() !== 'already in pickup queue') throw new Error(message)
            await getDb().collection(ORDERS).updateOne(
                { orderId: state.orderId, siteId: state.siteId },
                { $set: { pickupInfo: { alreadyQueued: true } } },
            )
        }
    }

    private async generateAirwaybill(state: { siteId: string; orderId: string; shiprocketOrderDoc: any; selectedCourierCompanyId: string }) {
        try {
            const result = await shiprocketPost(state.siteId, siteUrl(state.siteId, 'courier/assign/awb'), {
                shipment_id: state.shiprocketOrderDoc?.shiprocketOrderInfo?.shipment_id,
                courier_id: state.selectedCourierCompanyId,
            })
            if (result?.data?.status_code === 350) {
                throw new Error(result?.data?.response?.data?.awb_assign_error || 'Failed to assign airwaybill')
            }
            await getDb().collection(ORDERS).updateOne(
                { orderId: state.orderId, siteId: state.siteId },
                { $set: { airwaybillInfo: result.data } },
            )
        } catch (error) {
            throw new Error(shiprocketErrorMessage(error, 'Failed to generate airwaybill'))
        }
    }

    private async getLabelUrl(state: { siteId: string; orderId: string; shiprocketOrderDoc: any }) {
        const shipmentId = state.shiprocketOrderDoc?.shiprocketOrderInfo?.shipment_id
        if (!shipmentId) throw new Error('Shipment ID not found')
        const result = await shiprocketPost(state.siteId, siteUrl(state.siteId, 'courier/generate/label'), { shipment_id: [shipmentId] })
        if (result.data?.label_created !== 1) throw new Error('Failed to generate shipping label')
        await getDb().collection(ORDERS).updateOne(
            { orderId: state.orderId, siteId: state.siteId },
            { $set: { labelInfo: result.data } },
        )
    }

    private async getManifestUrl(state: { siteId: string; shiprocketOrderDoc: any }) {
        const shipmentId = state.shiprocketOrderDoc?.shiprocketOrderInfo?.shipment_id
        const orderId = state.shiprocketOrderDoc?.shiprocketOrderInfo?.order_id
        if (!shipmentId || !orderId) throw new Error('Shipment ID not found')
        await shiprocketPost(state.siteId, siteUrl(state.siteId, 'manifests/generate'), { shipment_id: [shipmentId] })
        const result = await shiprocketPost(state.siteId, siteUrl(state.siteId, 'manifests/print'), { order_ids: [orderId] })
        if (!result.data?.manifest_url) throw new Error('Failed to generate manifest URL')
        return String(result.data.manifest_url)
    }
}

function siteUrl(_siteId: string, path: string): string {
    return `https://apiv2.shiprocket.in/v1/external/${path}`
}
