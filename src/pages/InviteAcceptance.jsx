import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function InviteAcceptance() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [inviteData, setInviteData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    password: '',
    confirmPassword: ''
  });

  useEffect(() => {
    verifyInvite();
  }, [token]);

  const verifyInvite = async () => {
    try {
      const response = await fetch(`/api/auth/accept-invite/${token}`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setInviteData(data);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Invalid or expired invitation link');
      }
    } catch (err) {
      console.error('Error verifying invite:', err);
      setError('Failed to verify invitation');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/complete-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          token,
          firstName: formData.firstName,
          lastName: formData.lastName,
          password: formData.password
        })
      });

      if (response.ok) {
        await login(inviteData.email, formData.password);
        navigate('/');
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Failed to complete invitation');
      }
    } catch (err) {
      console.error('Error completing invite:', err);
      setError('Failed to complete invitation');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  if (loading) {
    return (
      <div className="container" style={{ maxWidth: '500px', marginTop: '80px' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="spinner" style={{ margin: '0 auto' }}></div>
          <p style={{ marginTop: '16px', color: '#666' }}>Verifying invitation...</p>
        </div>
      </div>
    );
  }

  if (error && !inviteData) {
    return (
      <div className="container" style={{ maxWidth: '500px', marginTop: '80px' }}>
        <div className="card">
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ fontSize: '24px', color: '#ef4444', marginBottom: '16px' }}>Invitation Error</h1>
            <p style={{ color: '#666', marginBottom: '24px' }}>{error}</p>
            <a href="/login" className="btn btn-primary">Go to Login</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '500px', marginTop: '80px' }}>
      <div className="card">
        <h1 style={{ fontSize: '28px', marginBottom: '8px', textAlign: 'center' }}>Welcome to the Team!</h1>
        <p style={{ color: '#666', marginBottom: '24px', textAlign: 'center' }}>
          You've been invited to join <strong>{inviteData?.organizationName}</strong>
        </p>

        <div style={{
          padding: '16px',
          background: '#dbeafe',
          border: '1px solid #3b82f6',
          borderRadius: '8px',
          marginBottom: '24px'
        }}>
          <div style={{ fontSize: '14px', marginBottom: '8px' }}>
            <strong>Email:</strong> {inviteData?.email}
          </div>
          <div style={{ fontSize: '14px', marginBottom: '8px' }}>
            <strong>Role:</strong> {inviteData?.role === 'admin' ? 'Full Access (Admin)' : 'Limited Access'}
          </div>
          {inviteData?.appraisal_count > 0 && (
            <div style={{ fontSize: '14px' }}>
              <strong>Files Access:</strong> {inviteData.appraisal_count} file{inviteData.appraisal_count !== 1 ? 's' : ''}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gap: '16px' }}>
            <div>
              <label className="form-label">First Name</label>
              <input
                type="text"
                name="firstName"
                className="form-input"
                value={formData.firstName}
                onChange={handleChange}
                required
                placeholder="John"
              />
            </div>

            <div>
              <label className="form-label">Last Name</label>
              <input
                type="text"
                name="lastName"
                className="form-input"
                value={formData.lastName}
                onChange={handleChange}
                required
                placeholder="Doe"
              />
            </div>

            <div>
              <label className="form-label">Password</label>
              <input
                type="password"
                name="password"
                className="form-input"
                value={formData.password}
                onChange={handleChange}
                required
                placeholder="At least 8 characters"
                minLength="8"
              />
            </div>

            <div>
              <label className="form-label">Confirm Password</label>
              <input
                type="password"
                name="confirmPassword"
                className="form-input"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                placeholder="Re-enter your password"
              />
            </div>

            {error && (
              <div style={{
                padding: '12px',
                background: '#fee2e2',
                border: '1px solid #ef4444',
                borderRadius: '6px',
                fontSize: '14px',
                color: '#991b1b'
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ width: '100%', marginTop: '8px' }}
            >
              {submitting ? 'Creating Account...' : 'Complete Setup & Login'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default InviteAcceptance;
