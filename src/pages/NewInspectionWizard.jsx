import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AddDamageModal from '../components/AddDamageModal';

function NewInspectionWizard() {
  const { inspectionId } = useParams();
  const navigate = useNavigate();
  
  const [activeTab, setActiveTab] = useState('Roof');
  const [inspection, setInspection] = useState(null);
  const [damages, setDamages] = useState([]);
  const [components, setComponents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDamage, setEditingDamage] = useState(null);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');

  const tabs = ['Roof', 'Siding', 'Windows', 'Trim', 'Gutters', 'Fence', 'Paint', 'Other'];

  useEffect(() => {
    fetchData();
  }, [inspectionId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      
      // Fetch inspection
      const inspectionRes = await fetch(`/api/inspections/${inspectionId}`);
      const inspectionData = await inspectionRes.json();
      setInspection(inspectionData);
      
      // Check if locked
      if (inspectionData.is_locked) {
        setShowUnlockModal(true);
      }
      
      // Fetch damage components library
      const componentsRes = await fetch('/api/inspection-damages/components');
      const componentsData = await componentsRes.json();
      setComponents(componentsData);
      
      // Fetch existing damages
      const damagesRes = await fetch(`/api/inspection-damages/inspection/${inspectionId}`);
      const damagesData = await damagesRes.json();
      setDamages(damagesData);
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
      setLoading(false);
    }
  };

  const handleUnlock = async () => {
    if (unlockPassword !== '1111') {
      setUnlockError('Incorrect password');
      return;
    }
    
    try {
      await fetch(`/api/inspections/${inspectionId}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: unlockPassword })
      });
      
      setInspection(prev => ({ ...prev, is_locked: false }));
      setShowUnlockModal(false);
      setUnlockPassword('');
      setUnlockError('');
    } catch (error) {
      setUnlockError('Failed to unlock inspection');
    }
  };

  const handleAddDamage = () => {
    setEditingDamage(null);
    setShowAddModal(true);
  };

  const handleEditDamage = (damage) => {
    setEditingDamage(damage);
    setShowAddModal(true);
  };

  const handleSaveDamage = async (damageData) => {
    try {
      if (editingDamage) {
        // Update existing
        const res = await fetch(`/api/inspection-damages/${editingDamage.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(damageData)
        });
        const updated = await res.json();
        setDamages(prev => prev.map(d => d.id === updated.id ? updated : d));
      } else {
        // Add new
        const res = await fetch(`/api/inspection-damages/inspection/${inspectionId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(damageData)
        });
        const newDamage = await res.json();
        setDamages(prev => [...prev, newDamage]);
      }
      
      setShowAddModal(false);
      setEditingDamage(null);
    } catch (error) {
      console.error('Error saving damage:', error);
      alert('Failed to save damage');
    }
  };

  const handleDeleteDamage = async (damageId) => {
    if (!confirm('Delete this damaged item?')) return;
    
    try {
      await fetch(`/api/inspection-damages/${damageId}`, {
        method: 'DELETE'
      });
      setDamages(prev => prev.filter(d => d.id !== damageId));
    } catch (error) {
      console.error('Error deleting damage:', error);
      alert('Failed to delete damage');
    }
  };

  const handleFinalize = async () => {
    if (!confirm('Complete and lock this inspection? This will generate the estimate and cannot be undone.')) return;
    
    try {
      await fetch(`/api/inspections/${inspectionId}/finalize`, {
        method: 'POST'
      });
      alert('Inspection completed successfully!');
      navigate(`/appraisal/${inspection.appraisal_id}`);
    } catch (error) {
      console.error('Error finalizing:', error);
      alert('Failed to finalize inspection');
    }
  };

  const filteredDamages = damages.filter(d => d.category === activeTab);
  const filteredComponents = components.filter(c => c.category === activeTab);

  if (loading) {
    return <div className="container" style={{ padding: '40px 20px' }}>Loading inspection...</div>;
  }

  return (
    <div className="container" style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>Field Inspection</h1>
      
      {inspection && (
        <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--card-bg)', borderRadius: '8px' }}>
          <p><strong>Property:</strong> {inspection.property_address || 'N/A'}</p>
          <p><strong>Status:</strong> {inspection.status} {inspection.is_locked && '🔒 Locked'}</p>
        </div>
      )}

      {/* Tabs */}
      <div style={{ borderBottom: '2px solid var(--border)', marginBottom: '24px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {tabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: '12px 20px',
                background: activeTab === tab ? 'var(--primary)' : 'transparent',
                color: activeTab === tab ? 'white' : 'var(--text)',
                border: 'none',
                borderBottom: activeTab === tab ? '3px solid var(--primary)' : '3px solid transparent',
                cursor: 'pointer',
                fontWeight: activeTab === tab ? 'bold' : 'normal',
                transition: 'all 0.2s'
              }}
            >
              {tab}
              {damages.filter(d => d.category === tab).length > 0 && (
                <span style={{
                  marginLeft: '8px',
                  padding: '2px 6px',
                  background: activeTab === tab ? 'rgba(255,255,255,0.3)' : 'var(--primary)',
                  color: 'white',
                  borderRadius: '10px',
                  fontSize: '12px'
                }}>
                  {damages.filter(d => d.category === tab).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Damage List */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ margin: 0 }}>{activeTab} Damages</h2>
          {!inspection?.is_locked && (
            <button className="btn btn-primary" onClick={handleAddDamage}>
              + Add {activeTab} Damage
            </button>
          )}
        </div>

        {filteredDamages.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>
            No {activeTab.toLowerCase()} damage documented yet. Click "Add {activeTab} Damage" to begin.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredDamages.map(damage => (
              <div
                key={damage.id}
                style={{
                  padding: '16px',
                  background: 'var(--bg)',
                  borderRadius: '6px',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'start'
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>{damage.component_name}</div>
                  <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                    <strong>Quantity:</strong> {damage.quantity} {damage.quantity_unit}
                  </div>
                  {damage.notes && (
                    <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      <strong>Notes:</strong> {damage.notes}
                    </div>
                  )}
                  {damage.attributes && Object.keys(JSON.parse(damage.attributes || '{}')).length > 0 && (
                    <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      <strong>Details:</strong> {JSON.stringify(JSON.parse(damage.attributes))}
                    </div>
                  )}
                </div>
                {!inspection?.is_locked && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      className="btn btn-secondary"
                      onClick={() => handleEditDamage(damage)}
                      style={{ padding: '6px 12px', fontSize: '14px' }}
                    >
                      Edit
                    </button>
                    <button 
                      className="btn btn-secondary"
                      onClick={() => handleDeleteDamage(damage.id)}
                      style={{ padding: '6px 12px', fontSize: '14px', background: '#dc3545', color: 'white' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
        <button 
          className="btn btn-secondary" 
          onClick={() => navigate(`/appraisal/${inspection.appraisal_id}`)}
        >
          Save & Exit
        </button>
        
        {!inspection?.is_locked && damages.length > 0 && (
          <button className="btn btn-primary" onClick={handleFinalize}>
            Complete & Lock Inspection
          </button>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <AddDamageModal
          category={activeTab}
          components={filteredComponents}
          damage={editingDamage}
          onSave={handleSaveDamage}
          onCancel={() => {
            setShowAddModal(false);
            setEditingDamage(null);
          }}
        />
      )}

      {/* Unlock Modal */}
      {showUnlockModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div className="card" style={{ maxWidth: '400px', width: '90%' }}>
            <h2>Inspection Locked</h2>
            <p>This inspection is locked. Enter password to unlock and edit:</p>
            <input
              type="password"
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder="Enter password"
              style={{ width: '100%', marginBottom: '12px' }}
            />
            {unlockError && (
              <p style={{ color: '#dc3545', fontSize: '14px' }}>{unlockError}</p>
            )}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => navigate(`/appraisal/${inspection.appraisal_id}`)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleUnlock}>
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default NewInspectionWizard;
