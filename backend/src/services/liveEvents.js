const foodModel = require('../models/food.model');
const { getIO } = require('../socket');

// Small live pushes besides orders (see orderEvents.js). Rooms are joined in socket.js:
// user_<id>, partner_<id>, rider_<id>, and "customers" for every logged-in customer.
const emitTo = (room, event, payload = {}) => { getIO()?.to(room).emit(event, payload); };

// Comments, reviews, ratings and likes change what the restaurant dashboard shows.
async function notifyPartnerOfFood(foodId, reason) {
    try {
        const food = await foodModel.findById(foodId).select('foodPartner').lean();
        if (food?.foodPartner) emitTo(`partner_${food.foodPartner}`, 'partner:activity', { reason, foodId: String(foodId) });
    } catch { /* invalid id — nothing to tell */ }
}

module.exports = { emitTo, notifyPartnerOfFood };
