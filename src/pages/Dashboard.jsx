import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

function Dashboard() {
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    completed: 0,
    pending: 0
  });
  const [recentAppraisals, setRecentAppraisals] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const response = await fetch('/api/appraisals');
      const appraisals = await response.json();
      
      setStats({
        total: appraisals.length,
        active: appraisals.filter(a => !['completed', 'cancelled'].includes(a.status)).length,
        completed: appraisals.filter(a => a.status === 'completed').length,
        pending: appraisals.filter(a => a.status === 'draft').length
      });
      
      setRecentAppraisals(appraisals.slice(0, 5));
      setLoading(false);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      draft: 'badge-pending',
      demand_sent: 'badge-in-progress',
      demand_signed: 'badge-in-progress',
      submitted_to_carrier: 'badge-in-progress',
      carrier_appraiser_selected: 'badge-in-progress',
      inspection_scheduled: 'badge-in-progress',
      inspection_completed: 'badge-in-progress',
      estimate_generated: 'badge-in-progress',
      completed: 'badge-completed',
      cancelled: 'badge-cancelled'
    };
    
    return statusMap[status] || 'badge-pending';
  };

  const formatStatus = (status) => {
    if (!status) return 'Unknown';
    return status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  if (loading) {
    return (
      <div className="container">
        <div className="loading">
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-description">Overview of your appraisal workflow</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Total Appraisals</span>
          <span className="stat-value">{stats.total}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Active Cases</span>
          <span className="stat-value">{stats.active}</span>
          <span className="stat-trend">In progress</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Completed</span>
          <span className="stat-value">{stats.completed}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Pending Action</span>
          <span className="stat-value">{stats.pending}</span>
          <span className="stat-trend">Needs attention</span>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: 600 }}>Recent Appraisals</h2>
          {recentAppraisals.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              <p>No appraisals yet</p>
              <Link to="/appraisals" className="btn btn-primary" style={{ marginTop: '16px' }}>
                Create First Appraisal
              </Link>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Property</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentAppraisals.map(appraisal => (
                  <tr key={appraisal.id}>
                    <td>{appraisal.first_name} {appraisal.last_name}</td>
                    <td>{appraisal.property_address}</td>
                    <td>
                      <span className={`badge ${getStatusBadge(appraisal.status)}`}>
                        {formatStatus(appraisal.status)}
                      </span>
                    </td>
                    <td>
                      <Link to={`/appraisals/${appraisal.id}`} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '13px' }}>
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: 600 }}>Quick Actions</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Link to="/appraisals" className="btn btn-primary">
              Create New Appraisal
            </Link>
            <Link to="/clients" className="btn btn-secondary">
              Add New Client
            </Link>
            <Link to="/inspections" className="btn btn-secondary">
              Schedule Inspection
            </Link>
          </div>
          
          <div style={{ marginTop: '32px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>Workflow Steps</h3>
            <ol style={{ paddingLeft: '20px', lineHeight: '2', color: 'var(--text-secondary)', fontSize: '14px' }}>
              <li>Create appraisal for client</li>
              <li>Generate demand letter</li>
              <li>Send to insured for signature</li>
              <li>Submit to insurance carrier</li>
              <li>Receive carrier appraiser info</li>
              <li>Schedule field inspection</li>
              <li>Complete inspection form</li>
              <li>Generate estimate</li>
              <li>Finalize appraisal</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
