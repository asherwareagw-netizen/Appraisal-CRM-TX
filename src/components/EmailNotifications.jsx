import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';

function EmailNotifications() {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const fetchNotifications = async () => {
    if (!isAuthenticated) return;
    
    try {
      const response = await fetch('/api/gmail/notifications', {
        credentials: 'include'
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          return;
        }
        throw new Error('Failed to fetch notifications');
      }
      
      const data = await response.json();
      
      if (data.length > 0 && data.length > notifications.length) {
        setNotifications(data);
        if (data.length > 0 && !showModal) {
          setSelectedNotification(data[0]);
          setShowModal(true);
        }
      } else {
        setNotifications(data);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleAddToFile = async (notificationId) => {
    try {
      const response = await fetch(`/api/gmail/notifications/${notificationId}/add-to-file`, {
        method: 'POST'
      });

      if (response.ok) {
        alert('Email added to appraisal file successfully!');
        closeModal();
        fetchNotifications();
      }
    } catch (error) {
      console.error('Error adding to file:', error);
      alert('Failed to add email to file');
    }
  };

  const handleDismiss = async (notificationId) => {
    try {
      await fetch(`/api/gmail/notifications/${notificationId}/dismiss`, {
        method: 'POST'
      });

      closeModal();
      fetchNotifications();
    } catch (error) {
      console.error('Error dismissing notification:', error);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedNotification(null);
  };

  const showNotification = (notification) => {
    setSelectedNotification(notification);
    setShowModal(true);
  };

  return (
    <>
      {notifications.length > 0 && (
        <div style={{
          position: 'fixed',
          top: '80px',
          right: '20px',
          zIndex: 9998,
          background: 'var(--card-background)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          padding: '12px 16px',
          maxWidth: '300px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#10b981',
                animation: 'pulse 2s infinite'
              }} />
              <strong style={{ fontSize: '14px' }}>{notifications.length} New Email{notifications.length > 1 ? 's' : ''}</strong>
            </div>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            Matched to claims in your CRM
          </div>
          <button 
            className="btn btn-primary" 
            style={{ width: '100%', padding: '6px 12px', fontSize: '13px' }}
            onClick={() => showNotification(notifications[0])}
          >
            View Emails
          </button>
        </div>
      )}

      {showModal && selectedNotification && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px' }}>
            <div className="modal-header">
              <h2 className="modal-title">📧 Incoming Email Matched</h2>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>

            <div style={{ marginBottom: '24px' }}>
              <div style={{
                background: 'var(--background)',
                padding: '16px',
                borderRadius: '8px',
                marginBottom: '16px'
              }}>
                <div style={{ marginBottom: '12px' }}>
                  <span className="badge badge-completed">
                    {selectedNotification.matched_claim_number 
                      ? `Matched: Claim #${selectedNotification.matched_claim_number}` 
                      : `Matched: ${selectedNotification.matched_insured_name}`}
                  </span>
                </div>
                <p><strong>Appraisal:</strong> {selectedNotification.property_address}</p>
                <p><strong>Insured:</strong> {selectedNotification.first_name} {selectedNotification.last_name}</p>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>From</label>
                <div style={{
                  background: 'var(--background)',
                  padding: '12px',
                  borderRadius: '6px',
                  fontSize: '14px'
                }}>
                  {selectedNotification.from_email}
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>Subject</label>
                <div style={{
                  background: 'var(--background)',
                  padding: '12px',
                  borderRadius: '6px',
                  fontSize: '14px'
                }}>
                  {selectedNotification.subject}
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>Received</label>
                <div style={{
                  background: 'var(--background)',
                  padding: '12px',
                  borderRadius: '6px',
                  fontSize: '14px'
                }}>
                  {selectedNotification.received_date ? new Date(selectedNotification.received_date).toLocaleString() : 'Unknown'}
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>Full Message</label>
                <div style={{
                  background: 'var(--background)',
                  padding: '12px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  maxHeight: '400px',
                  overflowY: 'auto',
                  lineHeight: '1.6',
                  whiteSpace: 'pre-wrap'
                }}>
                  {selectedNotification.body || 'No message body'}
                </div>
              </div>

              <div style={{
                background: '#fef3c7',
                border: '1px solid #fbbf24',
                padding: '12px',
                borderRadius: '6px',
                fontSize: '14px',
                marginBottom: '16px'
              }}>
                💡 <strong>Add this email to the appraisal file?</strong> This will attach it to the case for your records.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button 
                className="btn btn-secondary" 
                onClick={() => handleDismiss(selectedNotification.id)}
              >
                Dismiss
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => handleAddToFile(selectedNotification.id)}
              >
                ✓ Add to File
              </button>
            </div>

            {notifications.length > 1 && (
              <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  {notifications.length - 1} more email{notifications.length - 1 > 1 ? 's' : ''} pending
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {notifications.slice(1, 4).map(notif => (
                    <button
                      key={notif.id}
                      className="btn btn-secondary"
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      onClick={() => setSelectedNotification(notif)}
                    >
                      {notif.matched_claim_number || notif.matched_insured_name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </>
  );
}

export default EmailNotifications;
