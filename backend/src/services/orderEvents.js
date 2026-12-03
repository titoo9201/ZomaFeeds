const foodModel = require('../models/food.model');
const { getIO } = require('../socket');

const idOf = value => (value?._id ? String(value._id) : value ? String(value) : '');

async function partnerIdOf(order) {
    const food = order.items?.[0]?.food;
    const populated = idOf(food?.foodPartner);
    if (populated) return populated;
    if (!food) return '';
    const doc = await foodModel.findById(idOf(food)).select('foodPartner').lean().catch(() => null);
    return idOf(doc?.foodPartner);
}

// One place that tells every screen an order changed, so no one has to refresh:
//   order_<id>      full order  → 'order:updated' (customer tracking page)
//   user_<id>       summary     → 'order:changed' (customer: nav Track tab, profile, notifications)
//   partner_<id>    summary     → 'order:changed' (restaurant dashboard)
//   rider_<id>      summary     → 'order:changed' (assigned rider)
//   riders_lobby    summary     → 'order:changed' while no rider has it (available list)
async function publishOrder(order) {
    const io = getIO();
    if (!io || !order?._id) return;
    try {
        const orderId = String(order._id);
        const summary = { orderId, status: order.status, riderStatus: order.riderStatus, paymentStatus: order.paymentStatus, paymentMethod: order.paymentMethod };
        io.to(`order_${orderId}`).emit('order:updated', order);
        const userId = idOf(order.user);
        if (userId) io.to(`user_${userId}`).emit('order:changed', summary);
        const partnerId = await partnerIdOf(order);
        if (partnerId) io.to(`partner_${partnerId}`).emit('order:changed', summary);
        const riderId = idOf(order.rider);
        if (riderId) io.to(`rider_${riderId}`).emit('order:changed', summary);
        else io.to('riders_lobby').emit('order:changed', summary);
    } catch (error) {
        console.error('[orderEvents] publish failed:', error.message);
    }
}

module.exports = { publishOrder, partnerIdOf };
