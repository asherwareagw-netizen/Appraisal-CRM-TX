import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';

function InspectionSummary() {
  const { inspectionId } = useParams();
  const navigate = useNavigate();
  
  const [inspection, setInspection] = useState(null);
  const [appraisal, setAppraisal] = useState(null);
  const [scopes, setScopes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [files, setFiles] = useState([]);

  useEffect(() => {
    fetchInspectionData();
  }, [inspectionId]);

  const fetchInspectionData = async () => {
    try {
      const [inspectionRes, scopesRes] = await Promise.all([
        fetch(`/api/inspections/${inspectionId}`),
        fetch(`/api/inspection-scopes/${inspectionId}/complete`)
      ]);
      
      const inspectionData = await inspectionRes.json();
      const scopesData = await scopesRes.json();
      
      setInspection(inspectionData);
      setScopes(scopesData);
      
      const appraisalRes = await fetch(`/api/appraisals/${inspectionData.appraisal_id}`);
      const appraisalData = await appraisalRes.json();
      setAppraisal(appraisalData);
      
      const filesRes = await fetch(`/api/files/appraisal/${inspectionData.appraisal_id}`);
      const filesData = await filesRes.json();
      const inspectionFiles = filesData.filter(f => f.original_name?.includes('Inspection Report'));
      setFiles(inspectionFiles);
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching inspection:', error);
      setLoading(false);
    }
  };
  
  const handleGenerateReport = async () => {
    setGenerating(true);
    try {
      const response = await fetch(`/api/inspections/${inspectionId}/generate-report`, {
        method: 'POST'
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate report');
      }
      
      await fetchInspectionData();
      alert('Inspection report generated successfully!');
    } catch (error) {
      console.error('Error generating report:', error);
      alert(error.message || 'Failed to generate inspection report');
    }
    setGenerating(false);
  };

  if (loading) {
    return (
      <div className="container">
        <div className="loading"><div className="spinner"></div></div>
      </div>
    );
  }

  const totalFenceFt = scopes?.fenceSections?.reduce((sum, s) => sum + (parseFloat(s.length_ft) || 0), 0) || 0;

  return (
    <div className="container">
      <div style={{ marginBottom: '24px' }}>
        <button onClick={() => navigate(`/appraisals/${inspection.appraisal_id}`)} className="btn btn-secondary" style={{ marginBottom: '16px' }}>
          ← Back to Appraisal
        </button>
        <div className="page-header">
          <h1 className="page-title">Inspection Summary</h1>
          {appraisal && <p className="page-description">{appraisal.property_address}</p>}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p><strong>Inspector:</strong> {inspection.inspector_name}</p>
            <p><strong>Date:</strong> {inspection.completed_date ? new Date(inspection.completed_date).toLocaleDateString() : 'In Progress'}</p>
            <p><strong>Status:</strong> <span className={`badge badge-${inspection.status === 'completed' ? 'completed' : 'in-progress'}`}>{inspection.status}</span></p>
            {inspection.is_locked && (
              <p><strong>🔒 Locked:</strong> <span style={{ color: 'var(--text-secondary)' }}>Password required to edit</span></p>
            )}
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            {inspection.status !== 'completed' && (
              <Link to={`/inspections/${inspectionId}/wizard`} className="btn btn-primary">
                Continue Inspection
              </Link>
            )}
            {inspection.is_locked && (
              <Link to={`/inspections/${inspectionId}/wizard`} className="btn btn-primary">
                Edit (Requires Password)
              </Link>
            )}
            <button 
              className="btn btn-secondary" 
              onClick={handleGenerateReport}
              disabled={generating}
            >
              {generating ? 'Generating...' : 'Generate Word Doc'}
            </button>
          </div>
        </div>
        
        {files.length > 0 && (
          <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>Generated Reports</h3>
            {files.map(file => (
              <div key={file.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '14px' }}>{file.original_name}</span>
                <a 
                  href={`/api/files/download/${file.id}`} 
                  className="btn btn-primary"
                  style={{ fontSize: '14px', padding: '6px 12px' }}
                  download
                >
                  Download
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {scopes?.roof && (
        <div className="card" style={{ marginBottom: '24px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Roof Details</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <p><strong>Roof Type:</strong> {scopes.roof.roof_type || 'N/A'}</p>
            <p><strong>Shingle Type:</strong> {scopes.roof.shingle_type || 'N/A'}</p>
            <p><strong>Hip/Ridge Profile:</strong> {scopes.roof.hip_ridge_profile || 'N/A'}</p>
            <p><strong>Pitch:</strong> {scopes.roof.pitch || 'N/A'}</p>
            <p><strong>Layers:</strong> {scopes.roof.layers_of_shingles || 'N/A'}</p>
            <p><strong>Underlayment:</strong> {scopes.roof.underlayment_type || 'N/A'}</p>
            <p><strong>Ridge Vent:</strong> {scopes.roof.ridge_vent ? `Yes (${scopes.roof.ridge_vent_linear_ft || 0} ft)` : 'No'}</p>
            <p><strong>Turtle Vents:</strong> {scopes.roof.turtle_vents_count || 0}</p>
            <p><strong>Pipe Jacks:</strong> {scopes.roof.pipe_jacks_count || 0}</p>
            <p><strong>Rain Stacks:</strong> {scopes.roof.rain_stacks_count || 0}</p>
            <p><strong>Satellite Dish:</strong> {scopes.roof.satellite_dish_present ? 'Yes' : 'No'}</p>
            <p><strong>Valley Metal:</strong> {scopes.roof.valley_metal_present ? `Yes (${scopes.roof.valley_metal_linear_ft || 0} ft)` : 'No'}</p>
            <p><strong>Decking Thickness:</strong> {scopes.roof.decking_thickness || 'N/A'}</p>
          </div>
          {scopes.roof.decking_condition_notes && (
            <div style={{ marginTop: '12px' }}>
              <p><strong>Decking Condition:</strong></p>
              <p style={{ color: 'var(--text-secondary)' }}>{scopes.roof.decking_condition_notes}</p>
            </div>
          )}
          {scopes.roof.other_roof_notes && (
            <div style={{ marginTop: '12px' }}>
              <p><strong>Other Notes:</strong></p>
              <p style={{ color: 'var(--text-secondary)' }}>{scopes.roof.other_roof_notes}</p>
            </div>
          )}
        </div>
      )}

      {scopes?.elevations?.length > 0 && (
        <div className="card" style={{ marginBottom: '24px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Elevations</h2>
          <div style={{ display: 'grid', gap: '24px' }}>
            {scopes.elevations.map((elev) => (
              <div key={elev.id} style={{ padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', textTransform: 'capitalize' }}>
                  {elev.side} Elevation
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <p><strong>Window Screens:</strong> {elev.window_screens_count || 0}</p>
                  <p><strong>Solar Screens:</strong> {elev.solar_screens_count || 0}</p>
                  <p><strong>Downspouts:</strong> {elev.downspouts_count || 0} ({elev.downspouts_total_linear_ft || 0} ft)</p>
                  <p><strong>Gutters:</strong> {elev.gutters_present ? `Yes (${elev.gutters_total_linear_ft || 0} ft)` : 'No'}</p>
                  <p><strong>Siding Type:</strong> {elev.siding_type || 'N/A'}</p>
                </div>
                {elev.siding_damage_notes && (
                  <div style={{ marginTop: '8px' }}>
                    <p><strong>Siding Damage:</strong> {elev.siding_damage_notes}</p>
                  </div>
                )}
                {elev.other_observations && (
                  <div style={{ marginTop: '8px' }}>
                    <p><strong>Observations:</strong> {elev.other_observations}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {scopes?.fence && scopes?.fenceSections?.length > 0 && (
        <div className="card" style={{ marginBottom: '24px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Fence</h2>
          <div style={{ marginBottom: '16px' }}>
            <p><strong>Height:</strong> {scopes.fence.height_ft || 0} ft</p>
            <p><strong>Needs Stain/Paint:</strong> {scopes.fence.needs_stain_or_paint ? 'Yes' : 'No'}</p>
            <p><strong>Both Sides:</strong> {scopes.fence.paint_or_stain_both_sides ? 'Yes (double coverage)' : 'No'}</p>
            {scopes.fence.overall_notes && <p><strong>Notes:</strong> {scopes.fence.overall_notes}</p>}
          </div>
          
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>Sections</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Section</th>
                <th>Length (ft)</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {scopes.fenceSections.map((section) => (
                <tr key={section.id}>
                  <td>{section.section_label}</td>
                  <td>{section.length_ft}</td>
                  <td>{section.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ marginTop: '12px', fontWeight: 600 }}>Total Linear Footage: {totalFenceFt.toFixed(1)} ft</p>
        </div>
      )}

      {scopes?.misc?.length > 0 && (
        <div className="card">
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Miscellaneous Items</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Description</th>
                <th>Quantity</th>
                <th>Unit</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {scopes.misc.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.item_name}</strong></td>
                  <td>{item.description || '-'}</td>
                  <td>{item.quantity}</td>
                  <td>{item.unit}</td>
                  <td>{item.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default InspectionSummary;
