import { useState, useEffect } from 'react';

function CarrierManagement() {
  const [carriers, setCarriers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [formData, setFormData] = useState({
    company_name: '',
    email_address: '',
    phone: '',
    notes: ''
  });

  useEffect(() => {
    fetchCarriers();
  }, []);

  const fetchCarriers = async () => {
    try {
      const response = await fetch('/api/carriers');
      const data = await response.json();
      setCarriers(data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching carriers:', error);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const response = await fetch('/api/carriers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        alert('Carrier added successfully');
        setShowAddModal(false);
        setFormData({ company_name: '', email_address: '', phone: '', notes: '' });
        fetchCarriers();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to add carrier');
      }
    } catch (error) {
      console.error('Error adding carrier:', error);
      alert('Failed to add carrier');
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      alert('Please upload a CSV file');
      return;
    }

    setImporting(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/carriers/import', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (response.ok) {
        alert(`Successfully imported ${result.imported} carriers!`);
        fetchCarriers();
      } else {
        alert(result.error || 'Failed to import carriers');
      }
    } catch (error) {
      console.error('Error importing carriers:', error);
      alert('Failed to import carriers');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const deleteCarrier = async (id) => {
    if (!confirm('Are you sure you want to deactivate this carrier?')) return;

    try {
      const response = await fetch(`/api/carriers/${id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        alert('Carrier deactivated successfully');
        fetchCarriers();
      }
    } catch (error) {
      console.error('Error deleting carrier:', error);
    }
  };

  if (loading) {
    return <div className="container"><div className="loading">Loading...</div></div>;
  }

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ fontSize: '32px', fontWeight: 'bold', color: '#1f2937' }}>Insurance Carriers</h1>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label className="btn btn-secondary" style={{ cursor: 'pointer', marginBottom: 0 }}>
            {importing ? 'Importing...' : 'Import CSV'}
            <input
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              disabled={importing}
              style={{ display: 'none' }}
            />
          </label>
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            Add Carrier
          </button>
        </div>
      </div>

      <div style={{ background: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f9fafb' }}>
            <tr>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#6b7280' }}>Company Name</th>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#6b7280' }}>Email</th>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#6b7280' }}>Phone</th>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#6b7280' }}>Notes</th>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#6b7280' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {carriers.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: '#9ca3af' }}>
                  No carriers found. Add one or import from CSV.
                </td>
              </tr>
            ) : (
              carriers.map((carrier) => (
                <tr key={carrier.id} style={{ borderTop: '1px solid #e5e7eb' }}>
                  <td style={{ padding: '12px 16px', fontSize: '14px', color: '#1f2937' }}>{carrier.company_name}</td>
                  <td style={{ padding: '12px 16px', fontSize: '14px', color: '#1f2937' }}>{carrier.email_address}</td>
                  <td style={{ padding: '12px 16px', fontSize: '14px', color: '#6b7280' }}>{carrier.phone || '-'}</td>
                  <td style={{ padding: '12px 16px', fontSize: '14px', color: '#6b7280' }}>{carrier.notes || '-'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <button
                      onClick={() => deleteCarrier(carrier.id)}
                      className="btn btn-secondary"
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                    >
                      Deactivate
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Add Carrier</h2>
              <button onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Company Name *</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.company_name}
                  onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  className="form-input"
                  value={formData.email_address}
                  onChange={(e) => setFormData({ ...formData, email_address: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  type="tel"
                  className="form-input"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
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
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add Carrier</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CarrierManagement;
