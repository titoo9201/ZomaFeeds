// Delivery time estimate shown to customers: the restaurant's preparation time plus travel
// time at an average 20 km/h (same speed the rider app uses), expressed as a 5-minute range.
const AVG_SPEED_KMH = 20;
const DEFAULT_PREP_MINUTES = 20;

function estimateEta({ distanceKm, prepTimeMinutes }) {
    if (distanceKm == null || !Number.isFinite(Number(distanceKm))) return null;
    const prep = Number.isFinite(Number(prepTimeMinutes)) && Number(prepTimeMinutes) > 0 ? Number(prepTimeMinutes) : DEFAULT_PREP_MINUTES;
    const travel = (Number(distanceKm) / AVG_SPEED_KMH) * 60;
    const min = Math.max(5, Math.round((prep + travel) / 5) * 5);
    return { etaMinMinutes: min, etaMaxMinutes: min + 5 };
}

// Adds etaMinMinutes / etaMaxMinutes to a partner object that already carries distanceKm.
function withEta(partner) {
    if (!partner) return partner;
    const eta = estimateEta({ distanceKm: partner.distanceKm, prepTimeMinutes: partner.prepTimeMinutes });
    return eta ? { ...partner, ...eta } : partner;
}

module.exports = { estimateEta, withEta, AVG_SPEED_KMH, DEFAULT_PREP_MINUTES };
