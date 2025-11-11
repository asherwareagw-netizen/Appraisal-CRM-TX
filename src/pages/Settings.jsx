import { useState, useEffect } from 'react';

function Settings() {
  const [settings, setSettings] = useState({
    full_name: '',
    email: '',
    company_name: '',
    phone: '',
    address: '',
    city: '',
    state: 'TX',
    zip_code: ''
  });
  const [integrationStatus, setIntegrationStatus] = useState({
    gmail: false,
    googleCalendar: false
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadSettings();
    checkIntegrationStatus();
  }, []);

  const loadSettings = async () => {
    try {
      const response = await fetch('/api/settings');
      const data = await response.json();
      setSettings(data);
    } catch (error) {
      console.error('Error loading settings:', error);
      setMessage('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const checkIntegrationStatus = async () => {
    try {
      const response = await fetch('/api/settings/integration-status');
      const data = await response.json();
      setIntegrationStatus(data);
    } catch (error) {
      console.error('Error checking integration status:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');

    try {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });

      if (response.ok) {
        setMessage('Settings saved successfully!');
        setTimeout(() => setMessage(''), 3000);
      } else {
        setMessage('Failed to save settings');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      setMessage('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSettings(prev => ({ ...prev, [name]: value }));
  };

  if (loading) {
    return <div className="container">Loading...</div>;
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
        <p className="page-description">Manage your profile and integrations</p>
      </div>

      <div style={{ display: 'grid', gap: '24px', marginTop: '24px' }}>
        <div className="card">
          <h2 style={{ fontSize: '20px', marginBottom: '16px' }}>Google Integrations</h2>
          
          <div style={{ display: 'grid', gap: '16px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px',
              background: integrationStatus.gmail ? '#d1fae5' : '#fee2e2',
              border: `1px solid ${integrationStatus.gmail ? '#10b981' : '#ef4444'}`,
              borderRadius: '8px'
            }}>
              <div>
                <h3 style={{ fontSize: '16px', margin: '0 0 4px 0' }}>Gmail</h3>
                <p style={{ fontSize: '14px', margin: 0, color: '#666' }}>
                  Send and receive emails through your Gmail account
                </p>
              </div>
              <div style={{
                padding: '8px 16px',
                background: integrationStatus.gmail ? '#10b981' : '#ef4444',
                color: 'white',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500'
              }}>
                {integrationStatus.gmail ? '✓ Connected' : '✗ Not Connected'}
              </div>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px',
              background: integrationStatus.googleCalendar ? '#d1fae5' : '#fee2e2',
              border: `1px solid ${integrationStatus.googleCalendar ? '#10b981' : '#ef4444'}`,
              borderRadius: '8px'
            }}>
              <div>
                <h3 style={{ fontSize: '16px', margin: '0 0 4px 0' }}>Google Calendar</h3>
                <p style={{ fontSize: '14px', margin: 0, color: '#666' }}>
                  Automatically sync inspections to your Google Calendar
                </p>
              </div>
              <div style={{
                padding: '8px 16px',
                background: integrationStatus.googleCalendar ? '#10b981' : '#ef4444',
                color: 'white',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500'
              }}>
                {integrationStatus.googleCalendar ? '✓ Connected' : '✗ Not Connected'}
              </div>
            </div>

            {(!integrationStatus.gmail || !integrationStatus.googleCalendar) && (
              <div style={{
                background: '#dbeafe',
                border: '1px solid #3b82f6',
                padding: '16px',
                borderRadius: '8px'
              }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '500' }}>
                  📌 How to Connect:
                </p>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.6' }}>
                  Look for the integration setup buttons that appeared above this page. 
                  Click each one to connect your Google account and authorize access to Gmail and Calendar.
                </p>
              </div>
            )}

            <button
              className="btn btn-secondary"
              onClick={checkIntegrationStatus}
              style={{ width: 'fit-content' }}
            >
              🔄 Refresh Connection Status
            </button>
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: '20px', marginBottom: '16px' }}>Profile Information</h2>
          
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gap: '16px' }}>
              <div>
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  name="full_name"
                  className="form-input"
                  value={settings.full_name || ''}
                  onChange={handleChange}
                  placeholder="Your name"
                />
              </div>

              <div>
                <label className="form-label">Email</label>
                <input
                  type="email"
                  name="email"
                  className="form-input"
                  value={settings.email || ''}
                  onChange={handleChange}
                  placeholder="your.email@example.com"
                />
              </div>

              <div>
                <label className="form-label">Company Name</label>
                <input
                  type="text"
                  name="company_name"
                  className="form-input"
                  value={settings.company_name || ''}
                  onChange={handleChange}
                  placeholder="Your company name"
                />
              </div>

              <div>
                <label className="form-label">Phone</label>
                <input
                  type="tel"
                  name="phone"
                  className="form-input"
                  value={settings.phone || ''}
                  onChange={handleChange}
                  placeholder="(555) 123-4567"
                />
              </div>

              <div>
                <label className="form-label">Address</label>
                <input
                  type="text"
                  name="address"
                  className="form-input"
                  value={settings.address || ''}
                  onChange={handleChange}
                  placeholder="Street address"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                <div>
                  <label className="form-label">City</label>
                  <input
                    type="text"
                    name="city"
                    className="form-input"
                    value={settings.city || ''}
                    onChange={handleChange}
                    placeholder="City"
                  />
                </div>

                <div>
                  <label className="form-label">State</label>
                  <input
                    type="text"
                    name="state"
                    className="form-input"
                    value={settings.state || 'TX'}
                    onChange={handleChange}
                    placeholder="TX"
                    maxLength="2"
                  />
                </div>

                <div>
                  <label className="form-label">ZIP Code</label>
                  <input
                    type="text"
                    name="zip_code"
                    className="form-input"
                    value={settings.zip_code || ''}
                    onChange={handleChange}
                    placeholder="12345"
                  />
                </div>
              </div>

              {message && (
                <div style={{
                  padding: '12px',
                  background: message.includes('success') ? '#d1fae5' : '#fee2e2',
                  border: `1px solid ${message.includes('success') ? '#10b981' : '#ef4444'}`,
                  borderRadius: '6px',
                  fontSize: '14px',
                  color: message.includes('success') ? '#065f46' : '#991b1b'
                }}>
                  {message}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
                style={{ width: 'fit-content' }}
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Settings;
