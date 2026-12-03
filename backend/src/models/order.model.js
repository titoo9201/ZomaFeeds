const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    // Every item in an order must come from the same restaurant (enforced both client-side by
    // the cart and re-validated server-side in resolveCartItems) — a single order can still
    // carry multiple dishes from that one restaurant.
    items: {
      type: [{
        food: { type: mongoose.Schema.Types.ObjectId, ref: "food", required: true },
        quantity: { type: Number, required: true, min: 1, max: 50 },
      }],
      required: true,
      validate: { validator: value => Array.isArray(value) && value.length > 0, message: "An order needs at least one item" },
    },
    address: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: [
        "pending",
        "preparing",
        "out_for_delivery",
        "delivered",
        "cancelled",
      ],
      default: "pending",
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "refunded"],
      default: "unpaid",
    },
    paymentMethod: { type: String, enum: ["upi", "card", "cod"] },
    cancellationReason: { type: String, trim: true },
    total: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0 },
    distanceKm: { type: Number },
    pickupLocation: {
      lat: { type: Number },
      lng: { type: Number },
    },
    dropLocation: {
      lat: { type: Number },
      lng: { type: Number },
    },
    rider: { type: mongoose.Schema.Types.ObjectId, ref: "rider", default: null },
    riderStatus: {
      type: String,
      enum: ["unassigned", "assigned", "picked_up", "out_for_delivery", "delivered"],
      default: "unassigned",
    },
    billBreakdown: {
      itemsTotal: { type: Number, default: 0 },
      restaurantGST: { type: Number, default: 0 },
      packagingCharge: { type: Number, default: 0 },
      platformFee: { type: Number, default: 0 },
      serviceGST: { type: Number, default: 0 },
      // Set only for COD — the difference between the precise total and the whole-rupee
      // amount actually collected in cash. Zero/absent for UPI/Card, which stay precise.
      roundOff: { type: Number, default: 0 },
    },
    // Basic post-delivery ratings, separate from the per-dish review (food.reviewModel) —
    // these rate the restaurant and the rider for this specific order. Kept simple for now;
    // not yet aggregated into any stats.
    foodPartnerRating: { type: Number, min: 1, max: 5 },
    riderRating: { type: Number, min: 1, max: 5 },
    foodPartnerReviewText: { type: String, trim: true, maxlength: 500 },
    riderReviewText: { type: String, trim: true, maxlength: 500 },
    // Delivery estimate at order time (restaurant prep time + travel), see utils/eta.js.
    etaMinMinutes: { type: Number },
    etaMaxMinutes: { type: Number },
  },
  { timestamps: true },
);

module.exports = mongoose.model("order", orderSchema);
