import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CarrierDocUploader from '../components/CarrierDocUploader';

function Appraisals() {
  const navigate = useNavigate();
  const [appraisals, setAppraisals] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingAppraisal, setEditingAppraisal] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [clientMode, setClientMode] = useState('new');
  const [showDocUploader, setShowDocUploader] = useState(false);

  const emptyClient = {
    first_name: '', last_name: '', email: '', phone: '',
    address: '', city: '', state: 'TX', zip_code: '',
    claim_number: '', policy_number: '', insurance_company: ''
  };

  const emptyAppraisal = {
    client_id: '',
    property_address: '', property_city: '', property_state: 'TX', property_zip: '',
    loss_date: '', loss_type: '', notes: ''
  };

  const [clientForm, setClientForm] = useState(emptyClient);
  const [appraisalForm, setAppraisalForm] = useState(emptyAppraisal);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [appraisalsRes, clientsRes] = await Promise.all([
        fetch('/api/appraisals', { credentials: 'include' }),
        fetch('/api/clients', { credentials: 'include' })
      ]);
      setAppraisals(await appraisalsRes.json());
      setClients(await clientsRes.json());
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (editingAppraisal) {
        const res = await fetch(`/api/appraisals/${editingAppraisal.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(appraisalForm)
        });
        if (!res.ok) {
          const err = await res.json();
          alert('Failed to save: ' + (err.error || 'Unknown error'));
          return;
        }
        handleCloseModal();
        fetchData();
        return;
      }

      let clientId = appraisalForm.client_id;

      if (clientMode === 'new') {
        const clientRes = await fetch('/api/clients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(clientForm)
        });
        if (!clientRes.ok) {
          const err = await clientRes.json();
          alert('Failed to create client: ' + (err.error || 'Unknown error'));
          return;
        }
        const newClient = await clientRes.json();
        clientId = newClient.id;
      }

      const addr = clientMode === 'new'
        ? { property_address: clientForm.address, property_city: clientForm.city, property_state: clientForm.state, property_zip: clientForm.zip_code }
        : {};

      const appraisalPayload = {
        ...appraisalForm,
        client_id: clientId,
        ...(clientMode === 'new' && !appraisalForm.property_address ? addr : {})
      };

      const appraisalRes = await fetch('/api/appraisals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(appraisalPayload)
      });

      if (!appraisalRes.ok) {
        const err = await appraisalRes.json();
        alert('Failed to create appraisal: ' + (err.error || 'Unknown error'));
        return;
      }

      const newAppraisal = await appraisalRes.json();
      handleCloseModal();
      navigate(`/appraisals/${newAppraisal.id}`);
    } catch (error) {
      console.error('Error saving:', error);
      alert('An error occurred. Please try again.');
    }
  };

  const handleDocParsed = (extracted) => {
    setClientForm(prev => ({
      ...prev,
      first_name: extracted.first_name || prev.first_name,
      last_name: extracted.last_name || prev.last_name,
      email: extracted.email || prev.email,
      phone: extracted.phone || prev.phone,
      address: extracted.address || prev.address,
      city: extracted.city || prev.city,
      state: extracted.state || prev.state,
      zip_code: extracted.zip || prev.zip_code,
      claim_number: extracted.claim_number || prev.claim_number,
      policy_number: extracted.policy_number || prev.policy_number,
      insurance_company: extracted.insurance_company || prev.insurance_company,
    }));
    setAppraisalForm(prev => ({
      ...prev,
      loss_date: extracted.loss_date || prev.loss_date,
      property_address: extracted.address || prev.property_address,
      property_city: extracted.city || prev.property_city,
      property_state: extracted.state || prev.property_state,
      property_zip: extracted.zip || prev.property_zip,
    }));
    setShowDocUploader(false);
    setClientMode('new');
  };

  const handleEdit = (appraisal) => {
    setEditingAppraisal(appraisal);
    setAppraisalForm({
      client_id: appraisal.client_id || '',
      property_address: appraisal.property_address || '',
      property_city: appraisal.property_city || '',
      property_state: appraisal.property_state || 'TX',
      property_zip: appraisal.property_zip || '',
      loss_date: appraisal.loss_date ? appraisal.loss_date.split('T')[0] : '',
      loss_type: appraisal.loss_type || '',
      notes: appraisal.notes || ''
    });
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingAppraisal(null);
    setClientForm(emptyClient);
    setAppraisalForm(emptyAppraisal);
    setClientMode('new');
    setShowDocUploader(false);
  };

  const getStatusBadge = (status) => {
    const map = {
      draft: 'badge-pending', demand_sent: 'badge-in-progress', demand_signed: 'badge-in-progress',
      submitted_to_carrier: 'badge-in-progress', carrier_appraiser_selected: 'badge-in-progress',
      inspection_scheduled: 'badge-in-progress', inspection_completed: 'badge-in-progress',
      estimate_generated: 'badge-in-progress', completed: 'badge-completed', cancelled: 'badge-cancelled'
    };
    return map[status] || 'badge-pending';
  };

  const formatStatus = (status) => {
    if (!status) return 'Unknown';
    return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const filteredAppraisals = appraisals.filter(a => {
    const s = searchTerm.toLowerCase();
    return (
      a.property_address?.toLowerCase().includes(s) ||
      a.first_name?.toLowerCase().includes(s) ||
      a.last_name?.toLowerCase().includes(s) ||
      a.status?.toLowerCase().includes(s)
    );
  });

  if (loading) {
    return (
      <div className="container">
        <div className="loading"><div className="spinner"></div></div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Appraisals</h1>
        <p className="page-description">Manage all appraisal cases</p>
      </div>

      <div className="actions-bar">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search appraisals..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + New Appraisal
        </button>
      </div>

      <div className="card">
        {filteredAppraisals.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-secondary)' }}>
            <p style={{ fontSize: '16px', marginBottom: '16px' }}>
              {searchTerm ? 'No appraisals match your search' : 'No appraisals yet'}
            </p>
            {!searchTerm && (
              <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                Create First Appraisal
              </button>
            )}
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Property Address</th>
                <th>Loss Type</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAppraisals.map(appraisal => (
                <tr key={appraisal.id}>
                  <td>{appraisal.first_name} {appraisal.last_name}</td>
                  <td>
                    {appraisal.property_address}
                    <br />
                    <small style={{ color: 'var(--text-secondary)' }}>
                      {appraisal.property_city}, {appraisal.property_state} {appraisal.property_zip}
                    </small>
                  </td>
                  <td>{appraisal.loss_type || 'N/A'}</td>
                  <td>
                    <span className={`badge ${getStatusBadge(appraisal.status)}`}>
                      {formatStatus(appraisal.status)}
                    </span>
                  </td>
                  <td>{new Date(appraisal.created_at).toLocaleDateString()}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleEdit(appraisal)}
                        style={{ padding: '6px 12px', fontSize: '13px' }}
                      >
                        Edit
                      </button>
                      <Link
                        to={`/appraisals/${appraisal.id}`}
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: '13px' }}
                      >
                        View Details
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div className="modal-header">
              <h2 className="modal-title">
                {editingAppraisal ? 'Edit Appraisal' : 'Create New Appraisal'}
              </h2>
              <button
                onClick={handleCloseModal}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            {!editingAppraisal && (
              <>
                <div style={{
                  background: 'var(--background)', borderRadius: '8px',
                  border: '1px solid var(--border-color)', padding: '12px 16px',
                  marginBottom: '20px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showDocUploader ? '14px' : '0' }}>
                    <div>
                      <p style={{ fontWeight: 600, fontSize: '14px', margin: 0 }}>📄 Upload Carrier Document</p>
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>
                        Auto-fill from a carrier PDF — claim #, insured name, address, DOL
                      </p>
                    </div>
                    <button
                      type="button"
                      className={showDocUploader ? 'btn btn-secondary' : 'btn btn-primary'}
                      style={{ fontSize: '13px', padding: '6px 14px', whiteSpace: 'nowrap' }}
                      onClick={() => setShowDocUploader(!showDocUploader)}
                    >
                      {showDocUploader ? 'Hide' : 'Upload Doc'}
                    </button>
                  </div>
                  {showDocUploader && (
                    <CarrierDocUploader
                      compact
                      onApply={(extracted) => handleDocParsed(extracted)}
                    />
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
                  <button
                    type="button"
                    onClick={() => setClientMode('new')}
                    style={{
                      flex: 1, padding: '8px', borderRadius: '6px', cursor: 'pointer',
                      border: clientMode === 'new' ? '2px solid var(--primary-color)' : '1px solid var(--border-color)',
                      background: clientMode === 'new' ? 'rgba(59,130,246,0.06)' : 'white',
                      fontWeight: clientMode === 'new' ? 600 : 400,
                      color: clientMode === 'new' ? 'var(--primary-color)' : 'inherit',
                      fontSize: '13px'
                    }}
                  >
                    + New Client
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientMode('existing')}
                    style={{
                      flex: 1, padding: '8px', borderRadius: '6px', cursor: 'pointer',
                      border: clientMode === 'existing' ? '2px solid var(--primary-color)' : '1px solid var(--border-color)',
                      background: clientMode === 'existing' ? 'rgba(59,130,246,0.06)' : 'white',
                      fontWeight: clientMode === 'existing' ? 600 : 400,
                      color: clientMode === 'existing' ? 'var(--primary-color)' : 'inherit',
                      fontSize: '13px'
                    }}
                  >
                    Select Existing Client
                  </button>
                </div>
              </>
            )}

            <form onSubmit={handleSubmit}>
              {!editingAppraisal && clientMode === 'existing' && (
                <div className="form-group">
                  <label className="form-label">Client *</label>
                  <select
                    className="form-select"
                    value={appraisalForm.client_id}
                    onChange={(e) => setAppraisalForm({ ...appraisalForm, client_id: e.target.value })}
                  >
                    <option value="">Select a client</option>
                    {clients.map(c => (
                      <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                    ))}
                  </select>
                </div>
              )}

              {!editingAppraisal && clientMode === 'new' && (
                <div style={{
                  background: '#f8fafc', borderRadius: '8px',
                  border: '1px solid var(--border-color)', padding: '16px', marginBottom: '20px'
                }}>
                  <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '14px', color: 'var(--text-secondary)' }}>
                    INSURED / CLIENT INFO
                  </p>
                  <div className="grid-2">
                    <div className="form-group">
                      <label className="form-label">First Name *</label>
                      <input className="form-input" value={clientForm.first_name}
                        onChange={(e) => setClientForm({ ...clientForm, first_name: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Last Name *</label>
                      <input className="form-input" value={clientForm.last_name}
                        onChange={(e) => setClientForm({ ...clientForm, last_name: e.target.value })} />
                    </div>
                  </div>
                  <div className="grid-2">
                    <div className="form-group">
                      <label className="form-label">Email</label>
                      <input type="email" className="form-input" value={clientForm.email}
                        onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Phone</label>
                      <input className="form-input" value={clientForm.phone}
                        onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Street Address</label>
                    <input className="form-input" value={clientForm.address}
                      onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '12px' }}>
                    <div className="form-group">
                      <label className="form-label">City</label>
                      <input className="form-input" value={clientForm.city}
                        onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">State</label>
                      <input className="form-input" value={clientForm.state} maxLength="2"
                        onChange={(e) => setClientForm({ ...clientForm, state: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">ZIP</label>
                      <input className="form-input" value={clientForm.zip_code}
                        onChange={(e) => setClientForm({ ...clientForm, zip_code: e.target.value })} />
                    </div>
                  </div>
                  <div className="grid-2">
                    <div className="form-group">
                      <label className="form-label">Claim #</label>
                      <input className="form-input" value={clientForm.claim_number}
                        onChange={(e) => setClientForm({ ...clientForm, claim_number: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Policy #</label>
                      <input className="form-input" value={clientForm.policy_number}
                        onChange={(e) => setClientForm({ ...clientForm, policy_number: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Insurance Company</label>
                    <input className="form-input" value={clientForm.insurance_company}
                      onChange={(e) => setClientForm({ ...clientForm, insurance_company: e.target.value })} />
                  </div>
                </div>
              )}

              <div style={{
                background: '#f8fafc', borderRadius: '8px',
                border: '1px solid var(--border-color)', padding: '16px', marginBottom: '20px'
              }}>
                <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '14px', color: 'var(--text-secondary)' }}>
                  APPRAISAL / LOSS INFO
                </p>

                <div className="form-group">
                  <label className="form-label">Property Address</label>
                  <input className="form-input" value={appraisalForm.property_address}
                    placeholder={clientMode === 'new' ? 'Same as client address if left blank' : ''}
                    onChange={(e) => setAppraisalForm({ ...appraisalForm, property_address: e.target.value })} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">City</label>
                    <input className="form-input" value={appraisalForm.property_city}
                      onChange={(e) => setAppraisalForm({ ...appraisalForm, property_city: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">State</label>
                    <input className="form-input" value={appraisalForm.property_state} maxLength="2"
                      onChange={(e) => setAppraisalForm({ ...appraisalForm, property_state: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">ZIP</label>
                    <input className="form-input" value={appraisalForm.property_zip}
                      onChange={(e) => setAppraisalForm({ ...appraisalForm, property_zip: e.target.value })} />
                  </div>
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Date of Loss (DOL)</label>
                    <input type="date" className="form-input" value={appraisalForm.loss_date}
                      onChange={(e) => setAppraisalForm({ ...appraisalForm, loss_date: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Loss Type</label>
                    <select className="form-select" value={appraisalForm.loss_type}
                      onChange={(e) => setAppraisalForm({ ...appraisalForm, loss_type: e.target.value })}>
                      <option value="">Select type</option>
                      <option value="Fire">Fire</option>
                      <option value="Water">Water</option>
                      <option value="Wind/Hail">Wind/Hail</option>
                      <option value="Hurricane">Hurricane</option>
                      <option value="Flood">Flood</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Notes</label>
                  <textarea className="form-textarea" value={appraisalForm.notes}
                    onChange={(e) => setAppraisalForm({ ...appraisalForm, notes: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingAppraisal ? 'Save Changes' : 'Create Appraisal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Appraisals;
