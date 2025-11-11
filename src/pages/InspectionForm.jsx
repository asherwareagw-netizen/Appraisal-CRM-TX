import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

function InspectionForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    roof_damage: false,
    roof_damage_severity: 'moderate',
    structural_damage: false,
    structural_damage_severity: 'moderate',
    water_damage: false,
    water_damage_severity: 'moderate',
    interior_damage: false,
    interior_damage_severity: 'moderate',
    exterior_damage: false,
    exterior_damage_severity: 'moderate',
    hvac_damage: false,
    hvac_damage_severity: 'moderate',
    electrical_damage: false,
    electrical_damage_severity: 'moderate',
    plumbing_damage: false,
    plumbing_damage_severity: 'moderate',
    notes: ''
  });

  useEffect(() => {
    fetchInspection();
  }, [id]);

  const fetchInspection = async () => {
    try {
      const response = await fetch(`/api/inspections/${id}`);
      const data = await response.json();
      setInspection(data);
      
      if (data.inspection_data) {
        setFormData({ ...formData, ...data.inspection_data });
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching inspection:', error);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const response = await fetch(`/api/inspections/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspection_data: formData,
          status: 'completed',
          completed_date: new Date().toISOString()
        })
      });
      
      if (response.ok) {
        const generateEstimateRes = await fetch('/api/estimates/generate-from-inspection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ inspection_id: id })
        });
        
        if (generateEstimateRes.ok) {
          alert('Inspection completed and estimate generated!');
          navigate(`/appraisals/${inspection.appraisal_id}`);
        }
      }
    } catch (error) {
      console.error('Error submitting inspection:', error);
    }
  };

  const damageCategories = [
    { key: 'roof_damage', label: 'Roof Damage' },
    { key: 'structural_damage', label: 'Structural Damage' },
    { key: 'water_damage', label: 'Water Damage' },
    { key: 'interior_damage', label: 'Interior Damage' },
    { key: 'exterior_damage', label: 'Exterior Damage' },
    { key: 'hvac_damage', label: 'HVAC Damage' },
    { key: 'electrical_damage', label: 'Electrical Damage' },
    { key: 'plumbing_damage', label: 'Plumbing Damage' }
  ];

  if (loading || !inspection) {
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
      <button onClick={() => navigate(`/appraisals/${inspection.appraisal_id}`)} className="btn btn-secondary" style={{ marginBottom: '16px' }}>
        ← Back to Appraisal
      </button>
      
      <div className="page-header">
        <h1 className="page-title">Property Inspection Form</h1>
        <p className="page-description">Inspection ID: {inspection.id} | Inspector: {inspection.inspector_name}</p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card">
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '24px' }}>Damage Assessment</h2>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '32px' }}>
            Check all damage categories that apply and select severity level. The system will automatically calculate estimates.
          </p>

          {damageCategories.map(category => (
            <div key={category.key} className="card" style={{ background: 'var(--background)', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
                <input
                  type="checkbox"
                  id={category.key}
                  checked={formData[category.key]}
                  onChange={(e) => setFormData({ ...formData, [category.key]: e.target.checked })}
                  style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                />
                <label htmlFor={category.key} style={{ fontSize: '16px', fontWeight: 500, cursor: 'pointer', margin: 0 }}>
                  {category.label}
                </label>
              </div>
              
              {formData[category.key] && (
                <div style={{ marginLeft: '36px' }}>
                  <label className="form-label">Severity Level</label>
                  <select
                    className="form-select"
                    value={formData[`${category.key}_severity`]}
                    onChange={(e) => setFormData({ ...formData, [`${category.key}_severity`]: e.target.value })}
                    style={{ maxWidth: '300px' }}
                  >
                    <option value="minor">Minor (60% of base cost)</option>
                    <option value="moderate">Moderate (100% of base cost)</option>
                    <option value="severe">Severe (150% of base cost)</option>
                  </select>
                </div>
              )}
            </div>
          ))}

          <div className="form-group" style={{ marginTop: '32px' }}>
            <label className="form-label">Additional Notes</label>
            <textarea
              className="form-textarea"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any additional observations or details about the property damage..."
            ></textarea>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid var(--border-color)' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => navigate(`/appraisals/${inspection.appraisal_id}`)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-success">
              Complete Inspection & Generate Estimate
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default InspectionForm;
