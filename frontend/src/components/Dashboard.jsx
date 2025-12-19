import { useEffect, useState } from "react";
import { fetchJSON } from "../api";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchJSON("/dashboard")
      .then((d) => {
        if (mounted) setData(d);
      })
      .catch((e) => setError(e.message))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) return <p>Loading dashboard...</p>;
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;

  const { members, revenue, bookings } = data;

  return (
    <div>
      <div className="cards">
        <div className="card">
          <div className="card-title">Active Members</div>
          <div className="card-value">{members.active}</div>
        </div>
        <div className="card">
          <div className="card-title">Inactive Members</div>
          <div className="card-value">{members.inactive}</div>
        </div>
        <div className="card">
          <div className="card-title">Total Revenue</div>
          <div className="card-value">
            ₹{Number(revenue.total).toLocaleString()}
          </div>
        </div>
        <div className="card">
          <div className="card-title">Cancelled/Refunded</div>
          <div className="card-value">{bookings.totalCancelledRefunded}</div>
        </div>
      </div>

      <h3>Revenue per Venue</h3>
      <table>
        <thead>
          <tr>
            <th>Venue</th>
            <th>Revenue</th>
          </tr>
        </thead>
        <tbody>
          {(revenue.perVenue || []).map((v) => (
            <tr key={String(v.venue_id)}>
              <td>{v.venue_name || String(v.venue_id)}</td>
              <td>₹{Number(v.revenue).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
