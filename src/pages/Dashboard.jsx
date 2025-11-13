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
  const [recentNotes, setRecentNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
    fetchNotifications();
    fetchRecentNotes();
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

  const fetchNotifications = async () => {
    try {
      const response = await fetch('/api/notifications?status=unread&limit=10', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setNotifications(data);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const fetchRecentNotes = async () => {
    try {
      const response = await fetch('/api/dashboard/recent-notes?limit=10', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setRecentNotes(data);
      }
    } catch (error) {
      console.error('Error fetching recent notes:', error);
    }
  };

  const markNotificationRead = async (notificationId) => {
    try {
      await fetch(`/api/notifications/${notificationId}/read`, {
        method: 'PATCH',
        credentials: 'include'
      });
      fetchNotifications();
      window.dispatchEvent(new CustomEvent('notificationRead'));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllRead = async () => {
    try {
      await fetch('/api/notifications/read-all', {
        method: 'PATCH',
        credentials: 'include'
      });
      fetchNotifications();
      window.dispatchEvent(new CustomEvent('notificationRead'));
    } catch (error) {
      console.error('Error marking all as read:', error);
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

      <div className="grid-2" style={{ marginTop: '24px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>Notifications</h2>
            {notifications.length > 0 && (
              <button 
                onClick={markAllRead}
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '13px' }}
              >
                Mark All Read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              No new notifications
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {notifications.map(notification => (
                <div
                  key={notification.id}
                  style={{
                    padding: '12px',
                    background: 'var(--background)',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '14px', marginBottom: '4px' }}>
                      {notification.message}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {new Date(notification.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <Link
                      to={`/appraisals/${notification.appraisal_id}`}
                      className="btn btn-primary"
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                      onClick={() => markNotificationRead(notification.id)}
                    >
                      View
                    </Link>
                    <button
                      onClick={() => markNotificationRead(notification.id)}
                      className="btn btn-secondary"
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: 600 }}>Recent Notes</h2>
          {recentNotes.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              No recent notes
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {recentNotes.map(note => (
                <div
                  key={note.id}
                  style={{
                    padding: '12px',
                    background: 'var(--background)',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)'
                  }}
                >
                  <div style={{ marginBottom: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <strong>{note.author?.first_name} {note.author?.last_name}</strong>
                    {' on '}
                    <Link to={`/appraisals/${note.appraisal_id}`} style={{ color: 'var(--primary-color)' }}>
                      {note.property_address}
                    </Link>
                  </div>
                  <div style={{ fontSize: '14px', lineHeight: '1.5', marginBottom: '8px' }}>
                    {note.body}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                    {new Date(note.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
