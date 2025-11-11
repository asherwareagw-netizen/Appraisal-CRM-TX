import { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

function SignaturePage() {
  const { appraisalId } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [appraisal, setAppraisal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signing, setSigning] = useState(false);
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState(null);
  const [signatureName, setSignatureName] = useState('');
  const [agreementChecked, setAgreementChecked] = useState(false);
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing signature link. Please use the link from your email.');
      setLoading(false);
      return;
    }
    fetchAppraisalDetails();
  }, [appraisalId, token]);

  const fetchAppraisalDetails = async () => {
    try {
      const response = await fetch(`/api/appraisals/${appraisalId}/verify-token?token=${token}`);
      
      if (!response.ok) {
        setError('Invalid or expired signature link. Please contact support.');
        setLoading(false);
        return;
      }
      
      const data = await response.json();
      setAppraisal(data);
      setSignatureName(`${data.first_name} ${data.last_name}`);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching appraisal:', error);
      setError('Failed to load appraisal details. Please try again.');
      setLoading(false);
    }
  };

  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    
    if (e.touches && e.touches[0]) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const coords = getCoordinates(e);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const coords = getCoordinates(e);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  };

  const stopDrawing = (e) => {
    if (e) e.preventDefault();
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!agreementChecked) {
      alert('Please confirm that you agree to the terms');
      return;
    }

    setSigning(true);

    try {
      const canvas = canvasRef.current;
      const signatureData = canvas.toDataURL();

      const response = await fetch(`/api/appraisals/${appraisalId}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token,
          signature_name: signatureName,
          signature_data: signatureData
        })
      });

      if (response.ok) {
        setSigned(true);
      } else {
        const errorData = await response.json();
        alert(errorData.error || 'Failed to submit signature. Please try again.');
      }
    } catch (error) {
      console.error('Error submitting signature:', error);
      alert('An error occurred. Please try again.');
    } finally {
      setSigning(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: '600px', margin: '60px auto', padding: '40px', textAlign: 'center' }}>
        <div style={{ fontSize: '48px', color: '#ef4444', marginBottom: '24px' }}>⚠</div>
        <h1 style={{ color: '#ef4444', marginBottom: '16px' }}>Access Denied</h1>
        <p style={{ fontSize: '16px', color: '#666', marginBottom: '24px' }}>
          {error}
        </p>
      </div>
    );
  }

  if (signed) {
    return (
      <div style={{ maxWidth: '600px', margin: '60px auto', padding: '40px', textAlign: 'center' }}>
        <div style={{ fontSize: '48px', color: '#10b981', marginBottom: '24px' }}>✓</div>
        <h1 style={{ color: '#10b981', marginBottom: '16px' }}>Document Signed Successfully!</h1>
        <p style={{ fontSize: '16px', color: '#666', marginBottom: '24px' }}>
          Thank you for signing the appraisal demand letter. We will now submit it to your insurance carrier.
        </p>
        <p style={{ fontSize: '14px', color: '#999' }}>
          You will receive email updates as your appraisal progresses.
        </p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '40px auto', padding: '20px' }}>
      <div style={{ background: 'white', borderRadius: '8px', padding: '40px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
        <h1 style={{ fontSize: '28px', marginBottom: '8px', color: '#1f2937' }}>Sign Appraisal Demand Letter</h1>
        <p style={{ color: '#6b7280', marginBottom: '32px' }}>
          Please review and sign the demand letter for your property appraisal.
        </p>

        <div style={{ background: '#f9fafb', padding: '20px', borderRadius: '6px', marginBottom: '32px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '12px' }}>Property Information</h3>
          <div style={{ fontSize: '14px', color: '#4b5563' }}>
            <p><strong>Address:</strong> {appraisal.property_address}, {appraisal.property_city}, {appraisal.property_state} {appraisal.property_zip}</p>
            <p><strong>Loss Type:</strong> {appraisal.loss_type || 'N/A'}</p>
            <p><strong>Policy Number:</strong> {appraisal.policy_number || 'N/A'}</p>
            <p><strong>Claim Number:</strong> {appraisal.claim_number || 'N/A'}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Full Name *</label>
            <input
              type="text"
              className="form-input"
              value={signatureName}
              onChange={(e) => setSignatureName(e.target.value)}
              required
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>
              Draw Your Signature *
            </label>
            <canvas
              ref={canvasRef}
              width={700}
              height={200}
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
              onTouchCancel={stopDrawing}
              style={{ 
                border: '2px solid #e5e7eb',
                borderRadius: '6px',
                cursor: 'crosshair',
                display: 'block',
                width: '100%',
                touchAction: 'none'
              }}
            />
            <button
              type="button"
              onClick={clearSignature}
              style={{ 
                marginTop: '8px',
                padding: '6px 12px',
                fontSize: '14px',
                background: '#f3f4f6',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Clear Signature
            </button>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={agreementChecked}
                onChange={(e) => setAgreementChecked(e.target.checked)}
                required
              />
              <span style={{ fontSize: '14px' }}>
                I confirm that I have reviewed the appraisal demand letter and agree to its contents. I authorize the submission of this demand to my insurance carrier.
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={signing}
            style={{ width: '100%', padding: '14px' }}
          >
            {signing ? 'Submitting...' : 'Sign and Submit'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default SignaturePage;
