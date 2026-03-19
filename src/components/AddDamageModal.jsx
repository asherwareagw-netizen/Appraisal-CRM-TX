import { useState, useEffect } from 'react';

function AddDamageModal({ category, components, damage, onSave, onCancel }) {
  const [selectedComponentId, setSelectedComponentId] = useState(damage?.component_id || '');
  const [quantity, setQuantity] = useState(damage?.quantity || '');
  const [attributes, setAttributes] = useState(() => {
    if (!damage) return {};
    // Handle both string (from API) and object (already parsed by pg)
    if (typeof damage.attributes === 'string') {
      return JSON.parse(damage.attributes || '{}');
    }
    return damage.attributes || {};
  });
  const [notes, setNotes] = useState(damage?.notes || '');
  const [severity, setSeverity] = useState(damage?.severity || 'moderate');

  const selectedComponent = components.find(c => c.id === parseInt(selectedComponentId));
  
  useEffect(() => {
    if (selectedComponent && !damage) {
      // Initialize with default attributes
      const defaults = selectedComponent.default_attributes 
        ? JSON.parse(selectedComponent.default_attributes) 
        : {};
      setAttributes(defaults);
    }
  }, [selectedComponentId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    
    if (!selectedComponentId || !quantity) {
      alert('Please select a component and enter quantity');
      return;
    }
    
    onSave({
      componentId: parseInt(selectedComponentId),
      quantity: parseFloat(quantity),
      attributes,
      notes,
      severity
    });
  };

  const renderDynamicFields = () => {
    if (!selectedComponent) return null;
    
    const requiredFields = selectedComponent.required_fields 
      ? JSON.parse(selectedComponent.required_fields)
      : [];
    
    return (
      <div style={{ marginTop: '16px' }}>
        {requiredFields.includes('shingleGrade') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Shingle Grade
            </label>
            <select
              value={attributes.shingleGrade || ''}
              onChange={(e) => setAttributes({ ...attributes, shingleGrade: e.target.value })}
              style={{ width: '100%', padding: '8px' }}
            >
              <option value="">Select grade...</option>
              <option value="3-tab">3-Tab (25 yr)</option>
              <option value="laminated">Laminated (30 yr)</option>
              <option value="high-grade">High Grade (50 yr)</option>
              <option value="impact-resistant">Impact Resistant</option>
            </select>
          </div>
        )}
        
        {requiredFields.includes('includeUnderlayment') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={attributes.includeUnderlayment !== false}
                onChange={(e) => setAttributes({ ...attributes, includeUnderlayment: e.target.checked })}
              />
              <span>Include Underlayment/Felt</span>
            </label>
          </div>
        )}
        
        {requiredFields.includes('material') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Material
            </label>
            <select
              value={attributes.material || ''}
              onChange={(e) => setAttributes({ ...attributes, material: e.target.value })}
              style={{ width: '100%', padding: '8px' }}
            >
              <option value="">Select material...</option>
              <option value="metal">Metal</option>
              <option value="aluminum">Aluminum</option>
              <option value="vinyl">Vinyl</option>
              <option value="wood">Wood</option>
            </select>
          </div>
        )}
        
        {requiredFields.includes('painted') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={attributes.painted || false}
                onChange={(e) => setAttributes({ ...attributes, painted: e.target.checked })}
              />
              <span>Painted</span>
            </label>
          </div>
        )}
        
        {requiredFields.includes('width') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Width (inches or feet)
            </label>
            <input
              type="text"
              value={attributes.width || ''}
              onChange={(e) => setAttributes({ ...attributes, width: e.target.value })}
              placeholder="e.g., 36 or 1x6"
              style={{ width: '100%', padding: '8px' }}
            />
          </div>
        )}
        
        {requiredFields.includes('height') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Height (inches)
            </label>
            <input
              type="number"
              value={attributes.height || ''}
              onChange={(e) => setAttributes({ ...attributes, height: e.target.value })}
              placeholder="e.g., 60"
              style={{ width: '100%', padding: '8px' }}
            />
          </div>
        )}
        
        {requiredFields.includes('elevation') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Elevation
            </label>
            <select
              value={attributes.elevation || ''}
              onChange={(e) => setAttributes({ ...attributes, elevation: e.target.value })}
              style={{ width: '100%', padding: '8px' }}
            >
              <option value="">Select elevation...</option>
              <option value="front">Front</option>
              <option value="right">Right</option>
              <option value="rear">Rear</option>
              <option value="left">Left</option>
            </select>
          </div>
        )}
        
        {requiredFields.includes('coats') && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Number of Coats
            </label>
            <input
              type="number"
              value={attributes.coats || 2}
              onChange={(e) => setAttributes({ ...attributes, coats: parseInt(e.target.value) })}
              min="1"
              max="3"
              style={{ width: '100%', padding: '8px' }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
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
      zIndex: 1000,
      padding: '20px'
    }}>
      <div className="card" style={{ maxWidth: '600px', width: '100%', maxHeight: '90vh', overflow: 'auto' }}>
        <h2>{damage ? 'Edit' : 'Add'} {category} Damage</h2>
        
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              Component Type *
            </label>
            <select
              value={selectedComponentId}
              onChange={(e) => setSelectedComponentId(e.target.value)}
              style={{ width: '100%', padding: '8px' }}
              required
              disabled={!!damage}
            >
              <option value="">Select damaged component...</option>
              {components.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {selectedComponent && (
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {selectedComponent.description}
              </p>
            )}
          </div>

          {selectedComponent && (
            <>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
                  {selectedComponent.quantity_label || 'Quantity'} * ({selectedComponent.quantity_unit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={`Enter ${selectedComponent.quantity_label?.toLowerCase() || 'quantity'}`}
                  style={{ width: '100%', padding: '8px' }}
                  required
                />
              </div>

              {renderDynamicFields()}

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
                  Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  style={{ width: '100%', padding: '8px' }}
                >
                  <option value="minor">Minor</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
                  Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Additional details, location, or observations..."
                  style={{ width: '100%', padding: '8px', minHeight: '80px' }}
                />
              </div>
            </>
          )}

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!selectedComponentId || !quantity}>
              {damage ? 'Update' : 'Add'} Damage
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddDamageModal;
