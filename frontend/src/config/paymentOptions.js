import { Smartphone, Zap, QrCode, CreditCard, Banknote } from 'lucide-react'

// Dummy checkout methods (Stitch C-13). `icon` is a Lucide icon component (no emoji icons).
// `sub` is a neutral description only — no UPI ids / card numbers are ever shown or stored.
// `group` picks the card the row sits in: 'upi' (UPI apps) or 'more' (cards & cash).
export const PAYMENT_GROUPS = [
  { id: 'upi', label: 'UPI Instant', desktopLabel: 'UPI apps' },
  { id: 'more', label: 'More options', desktopLabel: 'Card & Cash' }
]

export const PAYMENT_OPTIONS = [
  { id: 'gpay', group: 'upi', method: 'upi', label: 'Google Pay', sub: 'UPI', icon: Smartphone },
  { id: 'phonepe', group: 'upi', method: 'upi', label: 'PhonePe', sub: 'Instant UPI', icon: Zap },
  { id: 'paytm', group: 'upi', method: 'upi', label: 'Paytm', sub: 'UPI & Wallet', icon: QrCode },
  { id: 'card', group: 'more', method: 'card', label: 'Card', sub: 'Credit or debit card', icon: CreditCard },
  { id: 'cod', group: 'more', method: 'cod', label: 'Cash on Delivery', sub: 'Pay in cash when it arrives', icon: Banknote }
]
