const { withDb } = require("../db");

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

async function handler(req, res) {
  try {
    const data = await withDb(async (db) => {
      // Active vs inactive members
      const membersFacet = await db
        .collection("members")
        .aggregate([
          {
            $facet: {
              active: [{ $match: { status: "active" } }, { $count: "count" }],
              inactive: [
                { $match: { status: { $ne: "active" } } },
                { $count: "count" },
              ],
            },
          },
          {
            $project: {
              active: { $ifNull: [{ $arrayElemAt: ["$active.count", 0] }, 0] },
              inactive: {
                $ifNull: [{ $arrayElemAt: ["$inactive.count", 0] }, 0],
              },
            },
          },
        ])
        .next();

      const members = membersFacet || { active: 0, inactive: 0 };

      // Total revenue from successful transactions
      const revenueDoc = await db
        .collection("transactions")
        .aggregate([
          { $match: { status: "success" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
          { $project: { _id: 0, total: { $ifNull: ["$total", 0] } } },
        ])
        .next();

      const totalRevenue = revenueDoc?.total || 0;

      // Revenue per venue
      const revenuePerVenue = await db
        .collection("transactions")
        .aggregate([
          { $match: { status: "success" } },
          {
            $lookup: {
              from: "bookings",
              localField: "booking_id",
              foreignField: "_id",
              as: "booking",
            },
          },
          { $unwind: "$booking" },
          {
            $group: { _id: "$booking.venue_id", revenue: { $sum: "$amount" } },
          },
          {
            $lookup: {
              from: "venues",
              localField: "_id",
              foreignField: "_id",
              as: "venue",
            },
          },
          { $unwind: { path: "$venue", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              venue_id: "$_id",
              venue_name: "$venue.name",
              revenue: 1,
            },
          },
          { $sort: { revenue: -1 } },
        ])
        .toArray();

      // Cancelled / refunded bookings count
      const cancelAgg = await db
        .collection("bookings")
        .aggregate([
          { $match: { status: { $in: ["cancelled", "refunded"] } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray();

      const cancelled =
        cancelAgg.find((d) => d._id === "cancelled")?.count || 0;
      const refunded = cancelAgg.find((d) => d._id === "refunded")?.count || 0;

      return {
        members,
        revenue: { total: totalRevenue, perVenue: revenuePerVenue },
        bookings: {
          cancelled,
          refunded,
          totalCancelledRefunded: cancelled + refunded,
        },
      };
    });

    send(res, 200, data);
  } catch (err) {
    send(res, 500, { error: "Failed to load dashboard", details: err.message });
  }
}

module.exports = handler;
