const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    message: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Live: tell the customer's open tabs a notification arrived (bell badge + profile list).
const pushNotification = doc => {
  try {
    const io = require("../socket").getIO();
    if (io && doc?.user) io.to(`user_${doc.user}`).emit("notification:new", { message: doc.message });
  } catch { /* socket not ready (scripts/tests) */ }
};
notificationSchema.post("save", pushNotification);
notificationSchema.post("insertMany", docs => (Array.isArray(docs) ? docs : [docs]).forEach(pushNotification));

module.exports = mongoose.model("notification", notificationSchema);
