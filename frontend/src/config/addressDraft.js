// Shared helpers for the saved-address editor (checkout address picker C-12 + profile list).
// A "draft" is the editable shape of one saved address: label chip, optional custom label,
// house/flat no., landmark, free-text address and the confirmed pin.
export const EMPTY_DRAFT = { label: 'Home', customLabel: '', houseNo: '', landmark: '', address: '', lat: null, lng: null }

export const draftFrom = item => ({
  label: item.label || 'Home',
  customLabel: item.customLabel || '',
  houseNo: item.houseNo || '',
  landmark: item.landmark || '',
  address: item.address || '',
  lat: item.lat ?? null,
  lng: item.lng ?? null
})

export const sameDraft = (a, b) => Boolean(a && b) && Object.keys(EMPTY_DRAFT).every(key => (a[key] ?? '') === (b[key] ?? ''))

export const hasPin = draft => Number.isFinite(draft?.lat) && Number.isFinite(draft?.lng)

export const addressLabelOf = item => item.label === 'Other' ? (item.customLabel || 'Other') : item.label

// "House no., address" — what a saved address reads as on cards and in the checkout footer.
// Skips the house no. when the address text already contains it (older/auto-filled entries).
export const addressLineOf = item => {
  const houseNo = (item.houseNo || '').trim()
  const address = (item.address || '').trim()
  if (houseNo && address.toLowerCase().includes(houseNo.toLowerCase())) return address
  return [houseNo, address].filter(Boolean).join(', ')
}

// The single address string sent with an order: house no. + address + landmark, so the rider
// and restaurant see everything the customer typed (orders only store one address text).
export const orderAddressOf = item => {
  const line = addressLineOf(item)
  const landmark = (item.landmark || '').trim()
  return [line, landmark && `Landmark: ${landmark}`].filter(Boolean).join(' · ')
}

export const draftPayload = draft => ({
  label: draft.label,
  customLabel: draft.label === 'Other' ? draft.customLabel.trim() : '',
  houseNo: draft.houseNo.trim(),
  landmark: draft.landmark.trim(),
  address: draft.address.trim(),
  lat: draft.lat,
  lng: draft.lng
})
