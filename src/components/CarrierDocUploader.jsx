import { useState, useRef } from 'react';

function CarrierDocUploader({ onApply, compact = false }) {
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState('');
  const [applying, setApplying] = useState(false);
  const fileRef = useRef();

  const handleFile = async (file) => {
    if (!file) return;
    if (!['application/pdf', 'text/plain'].includes(file.type)) {
      setError('Only PDF or text files are supported.');
      return;
    }
    setError('');
    setParsed(null);
    setParsing(true);

    const form = new FormData();
    form.append('document', file);

    try {
      const res = await fetch('/api/parse-carrier-doc', {
        method: 'POST',
        credentials: 'include',
        body: form
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Parse failed');
      setParsed(data.extracted);
    } catch (err) {
      setError(err.message);
    } finally {
      setParsing(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleApply = async () => {
    if (!parsed || !onApply) return;
    setApplying(true);
    await onApply(parsed);
    setApplying(false);
  };

  const updateField = (key, value) => {
    setParsed(prev => ({ ...prev, [key]: value }));
  };

  const fieldLabel = {
    claim_number: 'Claim Number',
    first_name: 'First Name',
    last_name: 'Last Name',
    email: 'Email',
    phone: 'Phone',
    loss_date: 'Date of Loss',
    address: 'Street Address',
    city: 'City',
    state: 'State',
    zip: 'ZIP Code',
    policy_number: 'Policy Number',
    insurance_company: 'Insurance Company',
  };

  const fieldOrder = ['claim_number', 'first_name', 'last_name', 'email', 'phone', 'loss_date', 'address', 'city', 'state', 'zip', 'policy_number', 'insurance_company'];

  return (
    <div>
      {!parsed && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          style={{
            border: `2px dashed ${dragOver ? 'var(--primary-color)' : '#d1d5db'}`,
            borderRadius: '8px',
            padding: compact ? '20px' : '32px',
            textAlign: 'center',
            cursor: 'pointer',
            background: dragOver ? 'rgba(59,130,246,0.04)' : 'var(--background)',
            transition: 'all 0.15s',
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files[0])}
          />
          {parsing ? (
            <div>
              <div className="spinner" style={{ margin: '0 auto 8px' }}></div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Reading document...</p>
            </div>
          ) : (
            <>
              <div style={{ fontSize: compact ? '24px' : '32px', marginBottom: '8px' }}>📄</div>
              <p style={{ fontWeight: 500, marginBottom: '4px', fontSize: compact ? '14px' : '15px' }}>
                Drop carrier document here or click to browse
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                Extracts claim number, insured info, address, DOL automatically
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '12px', marginTop: '4px' }}>
                PDF or TXT • up to 25 MB
              </p>
            </>
          )}
        </div>
      )}

      {error && (
        <div style={{
          background: '#fee2e2', border: '1px solid #dc2626', borderRadius: '6px',
          padding: '10px 14px', color: '#dc2626', fontSize: '13px', marginTop: '8px'
        }}>
          {error}
          <button
            onClick={() => { setError(''); setParsed(null); }}
            style={{ marginLeft: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', fontWeight: 600 }}
          >
            Try Again
          </button>
        </div>
      )}

      {parsed && (
        <div>
          <div style={{
            background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px',
            padding: '12px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px'
          }}>
            <span style={{ fontSize: '16px' }}>✅</span>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 600, fontSize: '14px', color: '#166534', margin: 0 }}>Document parsed successfully</p>
              <p style={{ fontSize: '12px', color: '#166534', margin: 0 }}>Review and edit the fields below, then click Apply.</p>
            </div>
            <button
              onClick={() => { setParsed(null); setError(''); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: '13px' }}
            >
              Upload different file
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
            {fieldOrder.map(key => (
              <div key={key} style={key === 'address' || key === 'insurance_company' ? { gridColumn: '1 / -1' } : {}}>
                <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
                  {fieldLabel[key]}
                </label>
                <input
                  type={key === 'loss_date' ? 'date' : 'text'}
                  className="form-input"
                  style={{ fontSize: '13px', padding: '6px 10px' }}
                  value={parsed[key] || ''}
                  onChange={(e) => updateField(key, e.target.value)}
                  placeholder={`No ${fieldLabel[key].toLowerCase()} found`}
                />
              </div>
            ))}
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={handleApply}
            disabled={applying}
          >
            {applying ? 'Applying...' : '✓ Apply to File'}
          </button>
        </div>
      )}
    </div>
  );
}

export default CarrierDocUploader;
