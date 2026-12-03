import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import CheckoutSheet from './CheckoutSheet'
import { PAYMENT_GROUPS, PAYMENT_OPTIONS } from '../config/paymentOptions'
import { formatRupees, totalForMethod, codRoundOff } from '../config/cartMoney'

// C-13 payment methods. Picking a row only changes the pending choice — it takes effect when the
// customer confirms ("Use … · ₹total" on mobile, "Confirm … · ₹total" on desktop).
// `bill` is the latest delivery quote (null until an address is chosen); totals per method are
// derived from it (COD rounds to a whole rupee, same as the backend).
const PaymentMethodSheet = ({ selected, onSelect, onClose, bill = null, restaurantName = '', itemCount = 0, itemsTotal = 0 }) => {
  const [pending, setPending] = useState(selected || PAYMENT_OPTIONS[0])
  const pendingTotal = totalForMethod(bill, pending.method)
  const totalSuffix = pendingTotal != null ? ` · ${formatRupees(pendingTotal)}` : ''
  const roundOff = codRoundOff(bill)

  const confirm = () => { onSelect(pending); onClose() }

  const subLineOf = option => {
    if (option.method === 'cod' && bill && roundOff !== 0) return { text: `Round off applied (${roundOff > 0 ? '+' : ''}${formatRupees(roundOff)})`, tone: roundOff < 0 ? 'success' : '' }
    return { text: option.sub, tone: '' }
  }

  return <CheckoutSheet
    label="Select payment method"
    title="Payment method"
    desktopTitle="Select payment method"
    subtitle={pendingTotal != null ? `To pay ${formatRupees(pendingTotal)}` : ''}
    onClose={onClose}
    className="pm-sheet"
    headerRight={pendingTotal != null && <span className="pm-header-total cs-only-desktop">Total: {formatRupees(pendingTotal)}</span>}
    footer={<button type="button" className="cs-cta" onClick={confirm}>Use {pending.label}{totalSuffix}</button>}
  >
    <div className="pm-main">
      <div className="pm-methods">
        {PAYMENT_GROUPS.map(group => <section className="pm-group" key={group.id} aria-label={group.desktopLabel}>
          <h2 className="pm-group__title"><span className="cs-only-mobile">{group.label}</span><span className="cs-only-desktop">{group.desktopLabel}</span></h2>
          <div className="pm-card">
            {PAYMENT_OPTIONS.filter(option => option.group === group.id).map(option => {
              const OptionIcon = option.icon
              const isSelected = pending.id === option.id
              const sub = subLineOf(option)
              return <label className={`pm-row ${isSelected ? 'is-selected' : ''}`} key={option.id}>
                <span className="pm-row__lead">
                  <span className={`pm-row__icon ${option.method === 'cod' ? 'pm-row__icon--cash' : ''}`} aria-hidden="true"><OptionIcon size={20} strokeWidth={1.5} /></span>
                  <span className="pm-row__text">
                    <span className="pm-row__label">{option.label}</span>
                    {sub.text && <span className={`pm-row__sub ${sub.tone === 'success' ? 'is-success' : ''}`}>{sub.text}</span>}
                  </span>
                </span>
                <input type="radio" name="pm-method" className="cs-radio" checked={isSelected} onChange={() => setPending(option)} />
              </label>
            })}
          </div>
        </section>)}
        <p className="pm-note cs-only-mobile"><ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" />Dummy checkout — no real money is charged.</p>
      </div>

      <aside className="pm-summary cs-only-desktop" aria-label="Order summary">
        <h2 className="pm-summary__title">Order summary</h2>
        <div className="pm-summary__row">
          <span>{restaurantName || 'Your order'} ({itemCount} {itemCount === 1 ? 'item' : 'items'})</span>
          <span>{formatRupees(pendingTotal ?? itemsTotal)}</span>
        </div>
        {pendingTotal == null && <p className="pm-summary__note">Item total shown — delivery fee and taxes are added once you pick an address.</p>}
        <p className="pm-summary__note">Dummy checkout, no real money is charged.</p>
        <button type="button" className="cs-cta cs-cta--lg" onClick={confirm}>Confirm {pending.label}{totalSuffix}</button>
      </aside>
    </div>
  </CheckoutSheet>
}

export default PaymentMethodSheet
