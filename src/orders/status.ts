import type { components } from '../api/schema'
import type { Tone } from '../components/ui'

type Schemas = components['schemas']

/** The badge color of each order status: done is green, stopped is red, waiting is amber. */
export const orderStatusTone: Record<Schemas['OrderStatus'], Tone> = {
  draft: 'grey',
  placed: 'amber',
  confirmed: 'blue',
  preparing: 'blue',
  shipped: 'blue',
  delivered: 'green',
  cancelled: 'grey',
  rejected: 'red',
}

/** The badge color of each payment status. */
export const paymentStatusTone: Record<Schemas['PaymentStatus'], Tone> = {
  unpaid: 'amber',
  partially_paid: 'blue',
  paid: 'green',
  overdue: 'red',
  refunded: 'grey',
}
