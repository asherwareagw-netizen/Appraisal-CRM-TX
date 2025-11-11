import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

function Appraisals() {
  const [appraisals, setAppraisals] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingAppraisal, setEditingAppraisal] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    client_id: '',
    property_address: '',
    property_city: '',
    property_state: 'TX',
    property_zip: '',
    loss_date: '',
    loss_type: '',
    notes: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [appraisalsRes, clientsRes] = await Promise.all([
        fetch('/api/appraisals'),
        fetch('/api/clients')
      ]);
      
      const appraisalsData = await appraisalsRes.json();
      const clientsData = await clientsRes.json();
      
      setAppraisals(appraisalsData);
      setClients(clientsData);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const url = editingAppraisal ? `/api/appraisals/${editingAppraisal.id}` : '/api/appraisals';
      const method = editingAppraisal ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      if (response.ok) {
        alert(editingAppraisal ? 'Appraisal updated successfully' : 'Appraisal created successfully');
        setShowModal(false);
        setEditingAppraisal(null);
        setFormData({
          client_id: '',
          property_address: '',
          property_city: '',
          property_state: 'TX',
          property_zip: '',
          loss_date: '',
          loss_type: '',
          notes: ''
        });
        fetchData();
      } else {
        const errorData = await response.json();
        alert(`Failed to save appraisal: ${errorData.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error saving appraisal:', error);
      alert('An error occurred while saving the appraisal');
    }
  };

  const handleEdit = (appraisal) => {
    setEditingAppraisal(appraisal);
    setFormData({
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
    setFormData({
      client_id: '',
      property_address: '',
      property_city: '',
      property_state: 'TX',
      property_zip: '',
      loss_date: '',
      loss_type: '',
      notes: ''
    });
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

  const filteredAppraisals = appraisals.filter(appraisal => {
    const searchLower = searchTerm.toLowerCase();
    return (
      appraisal.property_address?.toLowerCase().includes(searchLower) ||
      appraisal.first_name?.toLowerCase().includes(searchLower) ||
      appraisal.last_name?.toLowerCase().includes(searchLower) ||
      appraisal.status?.toLowerCase().includes(searchLower)
    );
  });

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
                      <Link to={`/appraisals/${appraisal.id}`} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '13px' }}>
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
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">{editingAppraisal ? 'Edit Appraisal' : 'Create New Appraisal'}</h2>
              <button onClick={handleCloseModal} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Client *</label>
                <select 
                  className="form-select" 
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                  required
                >
                  <option value="">Select a client</option>
                  {clients.map(client => (
                    <option key={client.id} value={client.id}>
                      {client.first_name} {client.last_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Property Address *</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.property_address}
                  onChange={(e) => setFormData({ ...formData, property_address: e.target.value })}
                  required
                />
              </div>

              <div className="grid-3">
                <div className="form-group">
                  <label className="form-label">City *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.property_city}
                    onChange={(e) => setFormData({ ...formData, property_city: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">State</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.property_state}
                    onChange={(e) => setFormData({ ...formData, property_state: e.target.value })}
                    maxLength="2"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">ZIP Code *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.property_zip}
                    onChange={(e) => setFormData({ ...formData, property_zip: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Loss Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={formData.loss_date}
                    onChange={(e) => setFormData({ ...formData, loss_date: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Loss Type</label>
                  <select
                    className="form-select"
                    value={formData.loss_type}
                    onChange={(e) => setFormData({ ...formData, loss_type: e.target.value })}
                  >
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
                <textarea
                  className="form-textarea"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                ></textarea>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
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
