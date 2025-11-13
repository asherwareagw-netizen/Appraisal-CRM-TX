import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import SmartScopeBuilder from '../components/SmartScopeBuilder';

function InspectionWizard() {
  const { inspectionId } = useParams();
  const navigate = useNavigate();
  
  const [currentStep, setCurrentStep] = useState(0);
  const [inspection, setInspection] = useState(null);
  const [appraisal, setAppraisal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  
  // All form data in one state object
  const [formData, setFormData] = useState({
    // Claim & Property Info (auto-populated)
    claimInfo: {},
    // Roof System
    roofSystem: {},
    roofDamage: false,
    roofDamageDetails: {},
    ridgeValleyEdge: {},
    // Elevations
    elevations: {
      front: { hasDamage: false, damageCategories: [], details: {} },
      right: { hasDamage: false, damageCategories: [], details: {} },
      rear: { hasDamage: false, damageCategories: [], details: {} },
      left: { hasDamage: false, damageCategories: [], details: {} }
    },
    // Roof Protrusions/Vents
    roofProtrusions: {},
    // Siding & Wall Systems
    sidingWalls: {},
    // Windows & Doors
    windowsDoors: {},
    // Fencing
    fencePresent: false,
    fencing: {},
    fenceSections: [],
    // Exterior Structures
    exteriorStructures: {},
    // Miscellaneous
    miscellaneous: {},
    // Hazards/Access
    hazards: {},
    // Final Notes
    finalNotes: {},
    // Scope Items
    scopeItems: []
  });

  const steps = [
    { name: 'Claim Info', key: 'claimInfo' },
    { name: 'Roof System', key: 'roofSystem' },
    { name: 'Front Elevation', key: 'elevationFront' },
    { name: 'Right Elevation', key: 'elevationRight' },
    { name: 'Rear Elevation', key: 'elevationRear' },
    { name: 'Left Elevation', key: 'elevationLeft' },
    { name: 'Roof Protrusions', key: 'roofProtrusions' },
    { name: 'Siding & Walls', key: 'sidingWalls' },
    { name: 'Windows & Doors', key: 'windowsDoors' },
    { name: 'Fencing', key: 'fencing' },
    { name: 'Exterior Structures', key: 'exteriorStructures' },
    { name: 'Miscellaneous', key: 'miscellaneous' },
    { name: 'Hazards/Access', key: 'hazards' },
    { name: 'Final Notes', key: 'finalNotes' },
    { name: 'Scope Items', key: 'scopeItems' },
    { name: 'Review', key: 'review' }
  ];

  useEffect(() => {
    fetchInspectionData();
  }, [inspectionId]);

  const fetchInspectionData = async () => {
    try {
      const inspectionRes = await fetch(`/api/inspections/${inspectionId}`);
      const inspectionData = await inspectionRes.json();
      setInspection(inspectionData);
      
      // Check if inspection is locked
      if (inspectionData.is_locked) {
        setShowUnlockModal(true);
        setLoading(false);
        return;
      }
      
      const appraisalRes = await fetch(`/api/appraisals/${inspectionData.appraisal_id}`);
      const appraisalData = await appraisalRes.json();
      setAppraisal(appraisalData);
      
      // Load existing questionnaire data if any
      if (inspectionData.inspection_data) {
        setFormData(prev => ({ ...prev, ...inspectionData.inspection_data }));
      } else {
        // Auto-populate claim info from appraisal
        setFormData(prev => ({
          ...prev,
          claimInfo: {
            claimNumber: appraisalData.claim_number || '',
            policyholderName: appraisalData.client_name || '',
            address: appraisalData.property_address || '',
            inspectorName: inspectionData.inspector_name || '',
            dateOfInspection: new Date().toISOString().split('T')[0],
            weatherConditions: '',
            accessIssues: ''
          }
        }));
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching inspection:', error);
      setLoading(false);
    }
  };

  const saveProgress = async () => {
    setSaving(true);
    try {
      const response = await fetch(`/api/inspections/${inspectionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspection_data: formData })
      });
      
      if (!response.ok) {
        throw new Error('Failed to save inspection data');
      }
      
      setSaving(false);
      return true;
    } catch (error) {
      console.error('Error saving progress:', error);
      setSaving(false);
      return false;
    }
  };

  const handleNext = async () => {
    await saveProgress();
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
      window.scrollTo(0, 0);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
      window.scrollTo(0, 0);
    }
  };

  const handleFinalize = async () => {
    await saveProgress();
    try {
      // Submit scope items if any were selected
      if (formData.scopeItems && formData.scopeItems.length > 0) {
        const scopeResponse = await fetch('/api/scope-items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inspection_id: inspectionId,
            items: formData.scopeItems
          })
        });
        
        if (!scopeResponse.ok) {
          throw new Error('Failed to save scope items');
        }
      }
      
      // Finalize the inspection
      const finalizeResponse = await fetch(`/api/inspections/${inspectionId}/finalize`, {
        method: 'POST'
      });
      
      if (!finalizeResponse.ok) {
        throw new Error('Failed to finalize inspection');
      }
      
      navigate(`/inspections/${inspectionId}/summary`);
    } catch (error) {
      console.error('Error finalizing inspection:', error);
      alert(`Failed to finalize inspection: ${error.message}`);
    }
  };

  const handleSaveAndExit = async () => {
    const saved = await saveProgress();
    if (saved) {
      navigate(`/appraisals/${appraisal?.id}`);
    } else {
      alert('Failed to save inspection data. Please try again.');
    }
  };

  const handleUnlock = async () => {
    try {
      const response = await fetch(`/api/inspections/${inspectionId}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: unlockPassword })
      });

      if (response.ok) {
        setShowUnlockModal(false);
        setUnlockPassword('');
        setUnlockError('');
        // Reload inspection data
        fetchInspectionData();
      } else {
        const data = await response.json();
        setUnlockError(data.error || 'Incorrect password');
      }
    } catch (error) {
      console.error('Error unlocking inspection:', error);
      setUnlockError('Failed to unlock inspection');
    }
  };

  const updateFormData = (section, key, value) => {
    setFormData(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value
      }
    }));
  };

  const updateElevationData = (side, key, value) => {
    setFormData(prev => ({
      ...prev,
      elevations: {
        ...prev.elevations,
        [side]: {
          ...prev.elevations[side],
          [key]: value
        }
      }
    }));
  };

  if (loading) {
    return <div className="container"><div className="loading"><div className="spinner"></div></div></div>;
  }

  // Show unlock modal if inspection is locked
  if (showUnlockModal) {
    return (
      <div className="container">
        <div className="card" style={{ maxWidth: '500px', margin: '100px auto', textAlign: 'center' }}>
          <h2>🔒 Inspection Locked</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            This inspection has been completed and locked. Enter the password to unlock and edit.
          </p>
          
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              className="form-control"
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleUnlock()}
              placeholder="Enter unlock password"
              autoFocus
            />
            {unlockError && (
              <p style={{ color: '#dc2626', fontSize: '14px', marginTop: '8px' }}>
                {unlockError}
              </p>
            )}
          </div>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '24px' }}>
            <button
              className="btn btn-secondary"
              onClick={() => navigate(`/appraisals/${inspection?.appraisal_id}`)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleUnlock}
            >
              Unlock
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="header">
        <h1>Field Scope Inspection</h1>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {saving && <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Saving...</span>}
          <button className="btn btn-secondary" onClick={() => navigate(`/appraisals/${appraisal?.id}`)}>
            Exit
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          marginBottom: '8px',
          fontSize: '14px'
        }}>
          <span>Step {currentStep + 1} of {steps.length}: {steps[currentStep].name}</span>
          <span>{Math.round(((currentStep + 1) / steps.length) * 100)}%</span>
        </div>
        <div style={{
          width: '100%',
          height: '8px',
          background: 'var(--border)',
          borderRadius: '4px',
          overflow: 'hidden'
        }}>
          <div style={{
            width: `${((currentStep + 1) / steps.length) * 100}%`,
            height: '100%',
            background: 'var(--primary)',
            transition: 'width 0.3s ease'
          }}></div>
        </div>
      </div>

      <div className="card">
        {/* Step Content */}
        {currentStep === 0 && <ClaimInfoStep data={formData.claimInfo} updateData={(key, value) => updateFormData('claimInfo', key, value)} />}
        {currentStep === 1 && <RoofSystemStep data={formData} setFormData={setFormData} />}
        {currentStep === 2 && <ElevationStep side="front" data={formData.elevations.front} updateData={(key, value) => updateElevationData('front', key, value)} />}
        {currentStep === 3 && <ElevationStep side="right" data={formData.elevations.right} updateData={(key, value) => updateElevationData('right', key, value)} />}
        {currentStep === 4 && <ElevationStep side="rear" data={formData.elevations.rear} updateData={(key, value) => updateElevationData('rear', key, value)} />}
        {currentStep === 5 && <ElevationStep side="left" data={formData.elevations.left} updateData={(key, value) => updateElevationData('left', key, value)} />}
        {currentStep === 6 && <RoofProtrusionsStep data={formData.roofProtrusions} updateData={(key, value) => updateFormData('roofProtrusions', key, value)} />}
        {currentStep === 7 && <SidingWallsStep data={formData.sidingWalls} updateData={(key, value) => updateFormData('sidingWalls', key, value)} />}
        {currentStep === 8 && <WindowsDoorsStep data={formData.windowsDoors} updateData={(key, value) => updateFormData('windowsDoors', key, value)} />}
        {currentStep === 9 && <FencingStep formData={formData} setFormData={setFormData} />}
        {currentStep === 10 && <ExteriorStructuresStep data={formData.exteriorStructures} updateData={(key, value) => updateFormData('exteriorStructures', key, value)} />}
        {currentStep === 11 && <MiscellaneousStep data={formData.miscellaneous} updateData={(key, value) => updateFormData('miscellaneous', key, value)} />}
        {currentStep === 12 && <HazardsStep data={formData.hazards} updateData={(key, value) => updateFormData('hazards', key, value)} />}
        {currentStep === 13 && <FinalNotesStep data={formData.finalNotes} updateData={(key, value) => updateFormData('finalNotes', key, value)} />}
        {currentStep === 14 && <SmartScopeBuilder inspectionData={formData} scopeItems={formData.scopeItems} onChange={(items) => setFormData(prev => ({ ...prev, scopeItems: items }))} />}
        {currentStep === 15 && <ReviewStep formData={formData} setCurrentStep={setCurrentStep} steps={steps} />}

        {/* Navigation Buttons */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          marginTop: '32px',
          paddingTop: '24px',
          borderTop: '1px solid var(--border)'
        }}>
          <button 
            className="btn btn-secondary" 
            onClick={handlePrevious}
            disabled={currentStep === 0}
          >
            Previous
          </button>
          
          <div style={{ display: 'flex', gap: '12px' }}>
            <button 
              className="btn btn-secondary" 
              onClick={handleSaveAndExit}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save & Finish Later'}
            </button>
            
            {currentStep === steps.length - 1 ? (
              <button className="btn btn-primary" onClick={handleFinalize}>
                Complete & Lock Inspection
              </button>
            ) : (
              <button className="btn btn-primary" onClick={handleNext}>
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Step Components
function ClaimInfoStep({ data, updateData }) {
  return (
    <div>
      <h2>Claim & Property Information</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        This information has been auto-populated from the appraisal. You can update it if needed.
      </p>
      
      <div className="form-group">
        <label>Claim Number</label>
        <input 
          type="text" 
          value={data.claimNumber || ''} 
          onChange={(e) => updateData('claimNumber', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Policyholder Name</label>
        <input 
          type="text" 
          value={data.policyholderName || ''} 
          onChange={(e) => updateData('policyholderName', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Address</label>
        <input 
          type="text" 
          value={data.address || ''} 
          onChange={(e) => updateData('address', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Inspector Name</label>
        <input 
          type="text" 
          value={data.inspectorName || ''} 
          onChange={(e) => updateData('inspectorName', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Date of Inspection</label>
        <input 
          type="date" 
          value={data.dateOfInspection || ''} 
          onChange={(e) => updateData('dateOfInspection', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Weather Conditions</label>
        <input 
          type="text" 
          value={data.weatherConditions || ''} 
          onChange={(e) => updateData('weatherConditions', e.target.value)}
          className="form-control"
          placeholder="e.g., Sunny, 75°F"
        />
      </div>
      
      <div className="form-group">
        <label>Access Issues / Safety Notes</label>
        <textarea 
          value={data.accessIssues || ''} 
          onChange={(e) => updateData('accessIssues', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function RoofSystemStep({ data, setFormData }) {
  const roofData = data.roofSystem || {};
  const hasDamage = data.roofDamage || false;
  const damageDetails = data.roofDamageDetails || {};
  const ridgeValley = data.ridgeValleyEdge || {};
  
  const updateRoof = (key, value) => {
    setFormData(prev => ({
      ...prev,
      roofSystem: { ...prev.roofSystem, [key]: value }
    }));
  };
  
  const updateDamageDetails = (key, value) => {
    setFormData(prev => ({
      ...prev,
      roofDamageDetails: { ...prev.roofDamageDetails, [key]: value }
    }));
  };
  
  const updateRidgeValley = (key, value) => {
    setFormData(prev => ({
      ...prev,
      ridgeValleyEdge: { ...prev.ridgeValleyEdge, [key]: value }
    }));
  };
  
  return (
    <div>
      <h2>Roof System</h2>
      
      <div className="form-group">
        <label>Roof Type</label>
        <select 
          value={roofData.roofType || ''} 
          onChange={(e) => updateRoof('roofType', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="3-tab">3-Tab</option>
          <option value="architectural">Architectural</option>
          <option value="designer">Designer</option>
          <option value="metal">Metal</option>
          <option value="tile">Tile</option>
          <option value="flat">Flat</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Shingle Brand/Profile</label>
        <input 
          type="text" 
          value={roofData.shingleBrand || ''} 
          onChange={(e) => updateRoof('shingleBrand', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Estimated Age (years)</label>
        <input 
          type="number" 
          value={roofData.estimatedAge || ''} 
          onChange={(e) => updateRoof('estimatedAge', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Roof Pitch</label>
        <input 
          type="text" 
          value={roofData.pitch || ''} 
          onChange={(e) => updateRoof('pitch', e.target.value)}
          className="form-control"
          placeholder="e.g., 6/12"
        />
      </div>
      
      <div className="form-group">
        <label>Layers of Shingles</label>
        <input 
          type="number" 
          value={roofData.layers || ''} 
          onChange={(e) => updateRoof('layers', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Underlayment Type</label>
        <select 
          value={roofData.underlayment || ''} 
          onChange={(e) => updateRoof('underlayment', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="felt">Felt</option>
          <option value="synthetic">Synthetic</option>
          <option value="peel-stick">Peel & Stick</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Decking Thickness</label>
        <input 
          type="text" 
          value={roofData.deckingThickness || ''} 
          onChange={(e) => updateRoof('deckingThickness', e.target.value)}
          className="form-control"
          placeholder="e.g., 1/2 inch"
        />
      </div>
      
      <div className="form-group">
        <label>Decking Condition Notes</label>
        <textarea 
          value={roofData.deckingNotes || ''} 
          onChange={(e) => updateRoof('deckingNotes', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div style={{ 
        marginTop: '32px', 
        padding: '16px', 
        background: 'var(--background)', 
        borderRadius: '8px',
        border: '2px solid var(--border)'
      }}>
        <h3 style={{ marginBottom: '16px' }}>Is there roof damage?</h3>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={hasDamage === false} 
              onChange={() => setFormData(prev => ({ ...prev, roofDamage: false }))}
            />
            No
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={hasDamage === true} 
              onChange={() => setFormData(prev => ({ ...prev, roofDamage: true }))}
            />
            Yes
          </label>
        </div>
      </div>
      
      {hasDamage && (
        <div style={{ marginTop: '24px' }}>
          <h3>Roof Damage Details</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.hail || false}
                onChange={(e) => updateDamageDetails('hail', e.target.checked)}
              />
              Hail
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.wind || false}
                onChange={(e) => updateDamageDetails('wind', e.target.checked)}
              />
              Wind
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.missingShingles || false}
                onChange={(e) => updateDamageDetails('missingShingles', e.target.checked)}
              />
              Missing shingles
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.creasedTabs || false}
                onChange={(e) => updateDamageDetails('creasedTabs', e.target.checked)}
              />
              Creased tabs
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.blisters || false}
                onChange={(e) => updateDamageDetails('blisters', e.target.checked)}
              />
              Blisters
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.granuleLoss || false}
                onChange={(e) => updateDamageDetails('granuleLoss', e.target.checked)}
              />
              Granule loss
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.treeImpact || false}
                onChange={(e) => updateDamageDetails('treeImpact', e.target.checked)}
              />
              Tree impact
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={damageDetails.stormOpening || false}
                onChange={(e) => updateDamageDetails('stormOpening', e.target.checked)}
              />
              Storm-created opening
            </label>
          </div>
          
          <div className="form-group" style={{ marginTop: '16px' }}>
            <label>Other Roof Damage Notes</label>
            <textarea 
              value={damageDetails.notes || ''} 
              onChange={(e) => updateDamageDetails('notes', e.target.value)}
              className="form-control"
              rows="3"
            />
          </div>

          {/* Estimating Fields */}
          <div style={{ 
            marginTop: '24px', 
            padding: '20px', 
            background: 'var(--primary-bg)', 
            borderRadius: '8px',
            border: '2px solid var(--primary)'
          }}>
            <h3 style={{ marginBottom: '16px', color: 'var(--primary)' }}>📊 Repair Estimate Information</h3>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              These details will automatically generate the repair estimate.
            </p>

            <div className="form-group">
              <label>Total Roof Size (Squares) *</label>
              <input 
                type="number" 
                value={damageDetails.roofSquares || ''} 
                onChange={(e) => updateDamageDetails('roofSquares', e.target.value)}
                className="form-control"
                placeholder="e.g., 25"
                step="0.1"
                min="0"
              />
              <small style={{ color: 'var(--text-secondary)', display: 'block', marginTop: '4px' }}>
                1 square = 100 sq ft of roof
              </small>
            </div>

            <div className="form-group">
              <label>Shingle Grade to Replace *</label>
              <select 
                value={damageDetails.shingleGrade || ''} 
                onChange={(e) => updateDamageDetails('shingleGrade', e.target.value)}
                className="form-control"
              >
                <option value="">Select shingle grade...</option>
                <option value="3-tab">3-Tab (Standard)</option>
                <option value="laminated">Laminated / Architectural</option>
                <option value="high-grade">High-Grade Laminated</option>
                <option value="impact-resistant">Impact-Resistant</option>
              </select>
            </div>

            <div className="form-group">
              <label>Include Underlayment Replacement?</label>
              <div style={{ display: 'flex', gap: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="radio" 
                    checked={damageDetails.includeUnderlayment === true} 
                    onChange={() => updateDamageDetails('includeUnderlayment', true)}
                  />
                  Yes
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="radio" 
                    checked={damageDetails.includeUnderlayment === false} 
                    onChange={() => updateDamageDetails('includeUnderlayment', false)}
                  />
                  No
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <div style={{ marginTop: '32px' }}>
        <h3>Ridge / Valley / Edge Details</h3>
        
        <div className="form-group">
          <label>Ridge Cap Type</label>
          <select 
            value={ridgeValley.ridgeCapType || ''} 
            onChange={(e) => updateRidgeValley('ridgeCapType', e.target.value)}
            className="form-control"
          >
            <option value="">Select...</option>
            <option value="regular">Regular</option>
            <option value="high-profile">High Profile</option>
          </select>
        </div>
        
        <div className="form-group">
          <label>Valley Metal Present?</label>
          <div style={{ display: 'flex', gap: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="radio" 
                checked={ridgeValley.valleyMetal === 'yes'} 
                onChange={() => updateRidgeValley('valleyMetal', 'yes')}
              />
              Yes
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="radio" 
                checked={ridgeValley.valleyMetal === 'no'} 
                onChange={() => updateRidgeValley('valleyMetal', 'no')}
              />
              No
            </label>
          </div>
        </div>
        
        <div className="form-group">
          <label>Drip Edge Present?</label>
          <div style={{ display: 'flex', gap: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="radio" 
                checked={ridgeValley.dripEdge === 'yes'} 
                onChange={() => updateRidgeValley('dripEdge', 'yes')}
              />
              Yes
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="radio" 
                checked={ridgeValley.dripEdge === 'no'} 
                onChange={() => updateRidgeValley('dripEdge', 'no')}
              />
              No
            </label>
          </div>
        </div>
        
        {ridgeValley.dripEdge === 'yes' && (
          <div className="form-group">
            <label>Drip Edge Painted?</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={ridgeValley.dripEdgePainted === 'yes'} 
                  onChange={() => updateRidgeValley('dripEdgePainted', 'yes')}
                />
                Yes
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={ridgeValley.dripEdgePainted === 'no'} 
                  onChange={() => updateRidgeValley('dripEdgePainted', 'no')}
                />
                No
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ElevationStep({ side, data, updateData }) {
  const hasDamage = data.hasDamage || false;
  const categories = data.damageCategories || [];
  const details = data.details || {};
  
  const toggleCategory = (category) => {
    const newCategories = categories.includes(category)
      ? categories.filter(c => c !== category)
      : [...categories, category];
    updateData('damageCategories', newCategories);
  };
  
  const updateDetails = (key, value) => {
    updateData('details', { ...details, [key]: value });
  };
  
  return (
    <div>
      <h2>{side.charAt(0).toUpperCase() + side.slice(1)} Elevation</h2>
      
      <div style={{ 
        marginTop: '24px', 
        padding: '16px', 
        background: 'var(--background)', 
        borderRadius: '8px',
        border: '2px solid var(--border)'
      }}>
        <h3 style={{ marginBottom: '16px' }}>Is there damage on this elevation?</h3>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={hasDamage === false} 
              onChange={() => updateData('hasDamage', false)}
            />
            No
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={hasDamage === true} 
              onChange={() => updateData('hasDamage', true)}
            />
            Yes
          </label>
        </div>
      </div>
      
      {hasDamage && (
        <div style={{ marginTop: '24px' }}>
          <h3>Damage Categories (select all that apply)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('siding')}
                onChange={() => toggleCategory('siding')}
              />
              Siding damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('window')}
                onChange={() => toggleCategory('window')}
              />
              Window damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('windowScreen')}
                onChange={() => toggleCategory('windowScreen')}
              />
              Window screen damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('gutter')}
                onChange={() => toggleCategory('gutter')}
              />
              Gutter damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('downspout')}
                onChange={() => toggleCategory('downspout')}
              />
              Downspout damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('fasciaSoffit')}
                onChange={() => toggleCategory('fasciaSoffit')}
              />
              Fascia/Soffit damage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('metals')}
                onChange={() => toggleCategory('metals')}
              />
              Metals damage (trim)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={categories.includes('other')}
                onChange={() => toggleCategory('other')}
              />
              Other components
            </label>
          </div>
          
          {categories.includes('siding') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Siding Damage Details</h4>
              <div className="form-group">
                <label>Siding Type</label>
                <select 
                  value={details.sidingType || ''} 
                  onChange={(e) => updateDetails('sidingType', e.target.value)}
                  className="form-control"
                >
                  <option value="">Select...</option>
                  <option value="vinyl">Vinyl</option>
                  <option value="wood">Wood</option>
                  <option value="hardie">Hardie</option>
                  <option value="stucco">Stucco</option>
                  <option value="brick">Brick</option>
                </select>
              </div>
              <div className="form-group">
                <label>Damage Type</label>
                <input 
                  type="text" 
                  value={details.sidingDamageType || ''} 
                  onChange={(e) => updateDetails('sidingDamageType', e.target.value)}
                  className="form-control"
                  placeholder="e.g., hail, cracks, holes, paint loss"
                />
              </div>
              <div className="form-group">
                <label>Siding Notes</label>
                <textarea 
                  value={details.sidingNotes || ''} 
                  onChange={(e) => updateDetails('sidingNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
          
          {categories.includes('windowScreen') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Window Screen Damage Details</h4>
              <div className="form-group">
                <label>Regular Screens Damaged (#)</label>
                <input 
                  type="number" 
                  value={details.regularScreens || ''} 
                  onChange={(e) => updateDetails('regularScreens', e.target.value)}
                  className="form-control"
                />
              </div>
              <div className="form-group">
                <label>Solar Screens Damaged (#)</label>
                <input 
                  type="number" 
                  value={details.solarScreens || ''} 
                  onChange={(e) => updateDetails('solarScreens', e.target.value)}
                  className="form-control"
                />
              </div>
            </div>
          )}
          
          {categories.includes('window') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Window Damage Details</h4>
              <div className="form-group">
                <label>Pane Type</label>
                <select 
                  value={details.paneType || ''} 
                  onChange={(e) => updateDetails('paneType', e.target.value)}
                  className="form-control"
                >
                  <option value="">Select...</option>
                  <option value="single">Single</option>
                  <option value="double">Double</option>
                </select>
              </div>
              <div className="form-group">
                <label>Frame Type</label>
                <select 
                  value={details.frameType || ''} 
                  onChange={(e) => updateDetails('frameType', e.target.value)}
                  className="form-control"
                >
                  <option value="">Select...</option>
                  <option value="aluminum">Aluminum</option>
                  <option value="vinyl">Vinyl</option>
                  <option value="wood">Wood</option>
                </select>
              </div>
              <div className="form-group">
                <label>Damage Type</label>
                <input 
                  type="text" 
                  value={details.windowDamageType || ''} 
                  onChange={(e) => updateDetails('windowDamageType', e.target.value)}
                  className="form-control"
                  placeholder="e.g., cracked glass, dents, seal failure"
                />
              </div>
              <div className="form-group">
                <label>Window Notes</label>
                <textarea 
                  value={details.windowNotes || ''} 
                  onChange={(e) => updateDetails('windowNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
          
          {categories.includes('gutter') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Gutter Damage Details</h4>
              <div className="form-group">
                <label>Gutter Present?</label>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input 
                      type="radio" 
                      checked={details.gutterPresent === 'yes'} 
                      onChange={() => updateDetails('gutterPresent', 'yes')}
                    />
                    Yes
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input 
                      type="radio" 
                      checked={details.gutterPresent === 'no'} 
                      onChange={() => updateDetails('gutterPresent', 'no')}
                    />
                    No
                  </label>
                </div>
              </div>
              {details.gutterPresent === 'yes' && (
                <>
                  <div className="form-group">
                    <label>Damage Type</label>
                    <input 
                      type="text" 
                      value={details.gutterDamageType || ''} 
                      onChange={(e) => updateDetails('gutterDamageType', e.target.value)}
                      className="form-control"
                      placeholder="e.g., hail dents, bent, sagging"
                    />
                  </div>
                  <div className="form-group">
                    <label>Mounting</label>
                    <select 
                      value={details.gutterMounting || ''} 
                      onChange={(e) => updateDetails('gutterMounting', e.target.value)}
                      className="form-control"
                    >
                      <option value="">Select...</option>
                      <option value="through">Through drip edge</option>
                      <option value="behind">Behind drip edge</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Gutter Notes</label>
                    <textarea 
                      value={details.gutterNotes || ''} 
                      onChange={(e) => updateDetails('gutterNotes', e.target.value)}
                      className="form-control"
                      rows="2"
                    />
                  </div>
                </>
              )}
            </div>
          )}
          
          {categories.includes('downspout') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Downspout Damage Details</h4>
              <div className="form-group">
                <label>Damaged Downspouts (#)</label>
                <input 
                  type="number" 
                  value={details.downspoutsCount || ''} 
                  onChange={(e) => updateDetails('downspoutsCount', e.target.value)}
                  className="form-control"
                />
              </div>
              <div className="form-group">
                <label>Damage Type</label>
                <input 
                  type="text" 
                  value={details.downspoutDamageType || ''} 
                  onChange={(e) => updateDetails('downspoutDamageType', e.target.value)}
                  className="form-control"
                  placeholder="e.g., dented, creased, pulled from wall"
                />
              </div>
              <div className="form-group">
                <label>Downspout Notes</label>
                <textarea 
                  value={details.downspoutNotes || ''} 
                  onChange={(e) => updateDetails('downspoutNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
          
          {categories.includes('fasciaSoffit') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Fascia/Soffit Damage Details</h4>
              <div className="form-group">
                <label>Fascia or Soffit?</label>
                <select 
                  value={details.fasciaSoffitType || ''} 
                  onChange={(e) => updateDetails('fasciaSoffitType', e.target.value)}
                  className="form-control"
                >
                  <option value="">Select...</option>
                  <option value="fascia">Fascia</option>
                  <option value="soffit">Soffit</option>
                  <option value="both">Both</option>
                </select>
              </div>
              <div className="form-group">
                <label>Damage Type</label>
                <input 
                  type="text" 
                  value={details.fasciaSoffitDamageType || ''} 
                  onChange={(e) => updateDetails('fasciaSoffitDamageType', e.target.value)}
                  className="form-control"
                  placeholder="e.g., dented, cracked, rot, paint loss"
                />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea 
                  value={details.fasciaSoffitNotes || ''} 
                  onChange={(e) => updateDetails('fasciaSoffitNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
          
          {categories.includes('metals') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Metals Damage Details</h4>
              <div className="form-group">
                <label>Item Damaged</label>
                <select 
                  value={details.metalsItem || ''} 
                  onChange={(e) => updateDetails('metalsItem', e.target.value)}
                  className="form-control"
                >
                  <option value="">Select...</option>
                  <option value="garage-trim">Garage trim</option>
                  <option value="window-trim">Window trim</option>
                  <option value="door-trim">Door trim</option>
                  <option value="j-channel">J-channel</option>
                  <option value="drip-cap">Drip cap</option>
                </select>
              </div>
              <div className="form-group">
                <label>Damage Type</label>
                <input 
                  type="text" 
                  value={details.metalsDamageType || ''} 
                  onChange={(e) => updateDetails('metalsDamageType', e.target.value)}
                  className="form-control"
                />
              </div>
              <div className="form-group">
                <label>Metals Notes</label>
                <textarea 
                  value={details.metalsNotes || ''} 
                  onChange={(e) => updateDetails('metalsNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
          
          {categories.includes('other') && (
            <div style={{ marginTop: '24px', padding: '16px', background: 'var(--background)', borderRadius: '8px' }}>
              <h4>Other Damage Details</h4>
              <div className="form-group">
                <label>Item</label>
                <input 
                  type="text" 
                  value={details.otherItem || ''} 
                  onChange={(e) => updateDetails('otherItem', e.target.value)}
                  className="form-control"
                />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea 
                  value={details.otherNotes || ''} 
                  onChange={(e) => updateDetails('otherNotes', e.target.value)}
                  className="form-control"
                  rows="2"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RoofProtrusionsStep({ data, updateData }) {
  return (
    <div>
      <h2>Roof Protrusions / Vents</h2>
      
      <div className="form-group">
        <label>Turtle Vents (#)</label>
        <input 
          type="number" 
          value={data.turtleVents || ''} 
          onChange={(e) => updateData('turtleVents', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Whirlybirds (#)</label>
        <input 
          type="number" 
          value={data.whirlybirds || ''} 
          onChange={(e) => updateData('whirlybirds', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Ridge Vent Present?</label>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.ridgeVent === 'yes'} 
              onChange={() => updateData('ridgeVent', 'yes')}
            />
            Yes
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.ridgeVent === 'no'} 
              onChange={() => updateData('ridgeVent', 'no')}
            />
            No
          </label>
        </div>
      </div>
      
      <div className="form-group">
        <label>Rain Stacks (#)</label>
        <input 
          type="number" 
          value={data.rainStacks || ''} 
          onChange={(e) => updateData('rainStacks', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Pipe Jacks (#)</label>
        <input 
          type="number" 
          value={data.pipeJacks || ''} 
          onChange={(e) => updateData('pipeJacks', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Dryer/Exhaust Vents (#)</label>
        <input 
          type="number" 
          value={data.dryerVents || ''} 
          onChange={(e) => updateData('dryerVents', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Furnace Vent (#)</label>
        <input 
          type="number" 
          value={data.furnaceVent || ''} 
          onChange={(e) => updateData('furnaceVent', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Range Hood Vent (#)</label>
        <input 
          type="number" 
          value={data.rangeHoodVent || ''} 
          onChange={(e) => updateData('rangeHoodVent', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Chimney Type & Condition</label>
        <textarea 
          value={data.chimney || ''} 
          onChange={(e) => updateData('chimney', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Satellite Dish</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="checkbox" 
              checked={data.satelliteDish?.detachReset || false}
              onChange={(e) => updateData('satelliteDish', { ...data.satelliteDish, detachReset: e.target.checked })}
            />
            Detach & reset
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="checkbox" 
              checked={data.satelliteDish?.remove || false}
              onChange={(e) => updateData('satelliteDish', { ...data.satelliteDish, remove: e.target.checked })}
            />
            Remove
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="checkbox" 
              checked={data.satelliteDish?.loose || false}
              onChange={(e) => updateData('satelliteDish', { ...data.satelliteDish, loose: e.target.checked })}
            />
            Loose/unsecured
          </label>
        </div>
        <input 
          type="text" 
          value={data.satelliteDish?.notes || ''} 
          onChange={(e) => updateData('satelliteDish', { ...data.satelliteDish, notes: e.target.value })}
          className="form-control"
          placeholder="Notes"
          style={{ marginTop: '8px' }}
        />
      </div>
    </div>
  );
}

function SidingWallsStep({ data, updateData }) {
  return (
    <div>
      <h2>Siding & Wall Systems</h2>
      
      <div className="form-group">
        <label>Siding Material</label>
        <select 
          value={data.material || ''} 
          onChange={(e) => updateData('material', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="vinyl">Vinyl</option>
          <option value="wood">Wood</option>
          <option value="hardie">Hardie</option>
          <option value="stucco">Stucco</option>
          <option value="brick">Brick</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Damage Type</label>
        <input 
          type="text" 
          value={data.damageType || ''} 
          onChange={(e) => updateData('damageType', e.target.value)}
          className="form-control"
          placeholder="e.g., hail, cracks, holes, paint loss, moisture"
        />
      </div>
      
      <div className="form-group">
        <label>Trim Condition (fascia, soffit, window trim, door trim)</label>
        <textarea 
          value={data.trimCondition || ''} 
          onChange={(e) => updateData('trimCondition', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
      
      <div className="form-group">
        <label>Siding Notes</label>
        <textarea 
          value={data.notes || ''} 
          onChange={(e) => updateData('notes', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function WindowsDoorsStep({ data, updateData }) {
  return (
    <div>
      <h2>Windows & Doors</h2>
      
      <h3 style={{ fontSize: '16px', marginTop: '24px' }}>Windows</h3>
      
      <div className="form-group">
        <label>Window Material</label>
        <select 
          value={data.windowMaterial || ''} 
          onChange={(e) => updateData('windowMaterial', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="aluminum">Aluminum</option>
          <option value="vinyl">Vinyl</option>
          <option value="wood">Wood</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Pane Type</label>
        <select 
          value={data.paneType || ''} 
          onChange={(e) => updateData('paneType', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="single">Single</option>
          <option value="double">Double</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Window Issues</label>
        <input 
          type="text" 
          value={data.windowIssues || ''} 
          onChange={(e) => updateData('windowIssues', e.target.value)}
          className="form-control"
          placeholder="e.g., fogged, cracked, seal failure"
        />
      </div>
      
      <h3 style={{ fontSize: '16px', marginTop: '32px' }}>Doors</h3>
      
      <div className="form-group">
        <label>Exterior Doors Type</label>
        <select 
          value={data.doorType || ''} 
          onChange={(e) => updateData('doorType', e.target.value)}
          className="form-control"
        >
          <option value="">Select...</option>
          <option value="metal">Metal</option>
          <option value="wood">Wood</option>
          <option value="fiberglass">Fiberglass</option>
        </select>
      </div>
      
      <div className="form-group">
        <label>Door Damage Notes</label>
        <textarea 
          value={data.doorNotes || ''} 
          onChange={(e) => updateData('doorNotes', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function FencingStep({ formData, setFormData }) {
  const fencePresent = formData.fencePresent || false;
  const fencing = formData.fencing || {};
  const sections = formData.fenceSections || [];
  
  const updateFencing = (key, value) => {
    setFormData(prev => ({
      ...prev,
      fencing: { ...prev.fencing, [key]: value }
    }));
  };
  
  const addSection = () => {
    setFormData(prev => ({
      ...prev,
      fenceSections: [...prev.fenceSections, { length: '' }]
    }));
  };
  
  const updateSection = (index, value) => {
    const newSections = [...sections];
    newSections[index] = { length: value };
    setFormData(prev => ({ ...prev, fenceSections: newSections }));
  };
  
  const removeSection = (index) => {
    setFormData(prev => ({
      ...prev,
      fenceSections: prev.fenceSections.filter((_, i) => i !== index)
    }));
  };
  
  const totalLength = sections.reduce((sum, s) => sum + (parseFloat(s.length) || 0), 0);
  
  return (
    <div>
      <h2>Fencing</h2>
      
      <div className="form-group">
        <label>Fence Present?</label>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={fencePresent === false} 
              onChange={() => setFormData(prev => ({ ...prev, fencePresent: false }))}
            />
            No
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input 
              type="radio" 
              checked={fencePresent === true} 
              onChange={() => setFormData(prev => ({ ...prev, fencePresent: true }))}
            />
            Yes
          </label>
        </div>
      </div>
      
      {fencePresent && (
        <>
          <div className="form-group">
            <label>Fence Type</label>
            <select 
              value={fencing.type || ''} 
              onChange={(e) => updateFencing('type', e.target.value)}
              className="form-control"
            >
              <option value="">Select...</option>
              <option value="wood">Wood</option>
              <option value="metal">Metal</option>
              <option value="vinyl">Vinyl</option>
            </select>
          </div>
          
          <div className="form-group">
            <label>Height (ft)</label>
            <input 
              type="number" 
              value={fencing.height || ''} 
              onChange={(e) => updateFencing('height', e.target.value)}
              className="form-control"
            />
          </div>
          
          <div className="form-group">
            <label>Stain/Paint Present?</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={fencing.stainPaintPresent === 'yes'} 
                  onChange={() => updateFencing('stainPaintPresent', 'yes')}
                />
                Yes
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={fencing.stainPaintPresent === 'no'} 
                  onChange={() => updateFencing('stainPaintPresent', 'no')}
                />
                No
              </label>
            </div>
          </div>
          
          <div className="form-group">
            <label>Needs Stain/Paint?</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={fencing.needsStainPaint === 'yes'} 
                  onChange={() => updateFencing('needsStainPaint', 'yes')}
                />
                Yes
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="radio" 
                  checked={fencing.needsStainPaint === 'no'} 
                  onChange={() => updateFencing('needsStainPaint', 'no')}
                />
                No
              </label>
            </div>
          </div>
          
          <div className="form-group">
            <label>One Side or Both Sides?</label>
            <select 
              value={fencing.sides || ''} 
              onChange={(e) => updateFencing('sides', e.target.value)}
              className="form-control"
            >
              <option value="">Select...</option>
              <option value="one">One Side</option>
              <option value="both">Both Sides</option>
            </select>
          </div>
          
          <div style={{ marginTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '16px' }}>Fence Sections</h3>
              <button className="btn btn-secondary" onClick={addSection}>
                + Add Section
              </button>
            </div>
            
            {sections.map((section, index) => (
              <div key={index} style={{ display: 'flex', gap: '12px', marginBottom: '12px', alignItems: 'center' }}>
                <label style={{ minWidth: '100px' }}>Section {index + 1} Length (ft):</label>
                <input 
                  type="number" 
                  value={section.length || ''} 
                  onChange={(e) => updateSection(index, e.target.value)}
                  className="form-control"
                  style={{ flex: 1 }}
                />
                <button 
                  className="btn btn-danger" 
                  onClick={() => removeSection(index)}
                  style={{ minWidth: '80px' }}
                >
                  Remove
                </button>
              </div>
            ))}
            
            {sections.length > 0 && (
              <p style={{ marginTop: '16px', fontWeight: 600 }}>
                Total Length: {totalLength} ft
              </p>
            )}
          </div>
          
          <div style={{ marginTop: '24px' }}>
            <h3 style={{ fontSize: '16px', marginBottom: '12px' }}>Fence Damage</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.hail || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, hail: e.target.checked })}
                />
                Hail impacts
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.rot || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, rot: e.target.checked })}
                />
                Rot
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.missingBoards || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, missingBoards: e.target.checked })}
                />
                Missing boards
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.leaning || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, leaning: e.target.checked })}
                />
                Leaning
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.railDamage || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, railDamage: e.target.checked })}
                />
                Rail damage
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={fencing.damage?.gateIssues || false}
                  onChange={(e) => updateFencing('damage', { ...fencing.damage, gateIssues: e.target.checked })}
                />
                Gate issues
              </label>
            </div>
            
            <div className="form-group" style={{ marginTop: '16px' }}>
              <label>Fence Notes</label>
              <textarea 
                value={fencing.notes || ''} 
                onChange={(e) => updateFencing('notes', e.target.value)}
                className="form-control"
                rows="3"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ExteriorStructuresStep({ data, updateData }) {
  return (
    <div>
      <h2>Exterior Structures</h2>
      
      <div className="form-group">
        <label>Shed Condition</label>
        <textarea 
          value={data.shed || ''} 
          onChange={(e) => updateData('shed', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Detached Garage Condition</label>
        <textarea 
          value={data.detachedGarage || ''} 
          onChange={(e) => updateData('detachedGarage', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Pergola / Patio Cover Condition</label>
        <textarea 
          value={data.pergola || ''} 
          onChange={(e) => updateData('pergola', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Carport Condition</label>
        <textarea 
          value={data.carport || ''} 
          onChange={(e) => updateData('carport', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Mailbox (brick/metal) Condition</label>
        <textarea 
          value={data.mailbox || ''} 
          onChange={(e) => updateData('mailbox', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>AC Condenser Fins Bent?</label>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.acFinsBent === 'yes'} 
              onChange={() => updateData('acFinsBent', 'yes')}
            />
            Yes
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.acFinsBent === 'no'} 
              onChange={() => updateData('acFinsBent', 'no')}
            />
            No
          </label>
        </div>
      </div>
      
      <div className="form-group">
        <label>Generator Present?</label>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.generatorPresent === 'yes'} 
              onChange={() => updateData('generatorPresent', 'yes')}
            />
            Yes
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.generatorPresent === 'no'} 
              onChange={() => updateData('generatorPresent', 'no')}
            />
            No
          </label>
        </div>
      </div>
      
      <div className="form-group">
        <label>Other Structures</label>
        <textarea 
          value={data.otherStructures || ''} 
          onChange={(e) => updateData('otherStructures', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function MiscellaneousStep({ data, updateData }) {
  return (
    <div>
      <h2>Miscellaneous Items</h2>
      
      <div className="form-group">
        <label>Skylights (# + condition)</label>
        <textarea 
          value={data.skylights || ''} 
          onChange={(e) => updateData('skylights', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Solar Panels (# + condition)</label>
        <textarea 
          value={data.solarPanels || ''} 
          onChange={(e) => updateData('solarPanels', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Exterior Lights (#)</label>
        <input 
          type="number" 
          value={data.exteriorLights || ''} 
          onChange={(e) => updateData('exteriorLights', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Deck/Patio Condition</label>
        <textarea 
          value={data.deckPatio || ''} 
          onChange={(e) => updateData('deckPatio', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Retaining Walls</label>
        <textarea 
          value={data.retainingWalls || ''} 
          onChange={(e) => updateData('retainingWalls', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Sprinkler Heads at House</label>
        <input 
          type="text" 
          value={data.sprinklerHeads || ''} 
          onChange={(e) => updateData('sprinklerHeads', e.target.value)}
          className="form-control"
        />
      </div>
      
      <div className="form-group">
        <label>Playground Equipment</label>
        <textarea 
          value={data.playgroundEquipment || ''} 
          onChange={(e) => updateData('playgroundEquipment', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Trampoline</label>
        <textarea 
          value={data.trampoline || ''} 
          onChange={(e) => updateData('trampoline', e.target.value)}
          className="form-control"
          rows="2"
        />
      </div>
      
      <div className="form-group">
        <label>Misc Notes</label>
        <textarea 
          value={data.notes || ''} 
          onChange={(e) => updateData('notes', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function HazardsStep({ data, updateData }) {
  return (
    <div>
      <h2>Hazards / Access Limitations</h2>
      
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="checkbox" 
            checked={data.steepRoof || false}
            onChange={(e) => updateData('steepRoof', e.target.checked)}
          />
          Steep roof?
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="checkbox" 
            checked={data.secondStoryLimitation || false}
            onChange={(e) => updateData('secondStoryLimitation', e.target.checked)}
          />
          Second-story limitation?
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="checkbox" 
            checked={data.treeOverhang || false}
            onChange={(e) => updateData('treeOverhang', e.target.checked)}
          />
          Tree overhang?
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="checkbox" 
            checked={data.electricalHazards || false}
            onChange={(e) => updateData('electricalHazards', e.target.checked)}
          />
          Electrical hazards?
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="checkbox" 
            checked={data.animalsPresent || false}
            onChange={(e) => updateData('animalsPresent', e.target.checked)}
          />
          Animals present?
        </label>
      </div>
      
      <div className="form-group">
        <label>Areas Not Accessed</label>
        <textarea 
          value={data.areasNotAccessed || ''} 
          onChange={(e) => updateData('areasNotAccessed', e.target.value)}
          className="form-control"
          rows="3"
        />
      </div>
    </div>
  );
}

function FinalNotesStep({ data, updateData }) {
  return (
    <div>
      <h2>Final Notes</h2>
      
      <div className="form-group">
        <label>Additional Inspector Notes</label>
        <textarea 
          value={data.additionalNotes || ''} 
          onChange={(e) => updateData('additionalNotes', e.target.value)}
          className="form-control"
          rows="4"
        />
      </div>
      
      <div className="form-group">
        <label>Items Needing Special Attention</label>
        <textarea 
          value={data.specialAttention || ''} 
          onChange={(e) => updateData('specialAttention', e.target.value)}
          className="form-control"
          rows="4"
        />
      </div>
      
      <div className="form-group">
        <label>Photos Taken of All Items?</label>
        <div style={{ display: 'flex', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.photosTaken === 'yes'} 
              onChange={() => updateData('photosTaken', 'yes')}
            />
            Yes
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="radio" 
              checked={data.photosTaken === 'no'} 
              onChange={() => updateData('photosTaken', 'no')}
            />
            No
          </label>
        </div>
      </div>
    </div>
  );
}

function ReviewStep({ formData, setCurrentStep, steps }) {
  const unansweredFields = [];
  
  // Check each section for empty fields (you can customize this logic)
  if (!formData.claimInfo?.claimNumber) unansweredFields.push({ step: 0, field: 'Claim Number', section: 'Claim Info' });
  if (!formData.roofSystem?.roofType) unansweredFields.push({ step: 1, field: 'Roof Type', section: 'Roof System' });
  
  return (
    <div>
      <h2>Review & Finalize</h2>
      
      {unansweredFields.length > 0 ? (
        <div>
          <div style={{ 
            padding: '16px', 
            background: '#fef3c7', 
            border: '1px solid #f59e0b',
            borderRadius: '8px',
            marginBottom: '24px'
          }}>
            <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#92400e' }}>
              ⚠️ Unanswered Questions
            </h3>
            <p style={{ color: '#78350f', marginBottom: '12px' }}>
              The following questions were skipped. You can finalize now or go back to complete them.
            </p>
          </div>
          
          <div style={{ marginBottom: '24px' }}>
            {unansweredFields.map((item, index) => (
              <div 
                key={index} 
                style={{ 
                  padding: '12px', 
                  background: 'var(--background)', 
                  borderRadius: '6px',
                  marginBottom: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <strong>{item.section}:</strong> {item.field}
                </div>
                <button 
                  className="btn btn-secondary"
                  onClick={() => setCurrentStep(item.step)}
                >
                  Go to Step
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ 
          padding: '16px', 
          background: '#d1fae5', 
          border: '1px solid #10b981',
          borderRadius: '8px',
          marginBottom: '24px'
        }}>
          <h3 style={{ fontSize: '16px', color: '#065f46' }}>
            ✓ All questions answered
          </h3>
          <p style={{ color: '#047857', marginBottom: 0 }}>
            Your inspection is complete and ready to finalize.
          </p>
        </div>
      )}
      
      <div style={{ marginTop: '32px' }}>
        <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>Summary</h3>
        <div style={{ 
          padding: '16px', 
          background: 'var(--background)', 
          borderRadius: '8px',
          fontSize: '14px'
        }}>
          <p><strong>Claim:</strong> {formData.claimInfo?.claimNumber || 'Not provided'}</p>
          <p><strong>Property:</strong> {formData.claimInfo?.address || 'Not provided'}</p>
          <p><strong>Inspector:</strong> {formData.claimInfo?.inspectorName || 'Not provided'}</p>
          <p><strong>Date:</strong> {formData.claimInfo?.dateOfInspection || 'Not provided'}</p>
          <p><strong>Roof Damage:</strong> {formData.roofDamage ? 'Yes' : 'No'}</p>
          <p><strong>Fence Present:</strong> {formData.fencePresent ? 'Yes' : 'No'}</p>
        </div>
      </div>
    </div>
  );
}

export default InspectionWizard;
