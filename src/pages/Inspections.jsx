import { useState, useEffect } from 'react';

function Inspections() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(false);
  }, []);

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
        <h1 className="page-title">Inspections</h1>
        <p className="page-description">View and manage property inspections</p>
      </div>

      <div className="card">
        <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '16px', marginBottom: '8px' }}>
            Inspections are managed within each appraisal
          </p>
          <p style={{ fontSize: '14px' }}>
            Go to an appraisal's detail page to schedule and complete inspections
          </p>
        </div>
      </div>
    </div>
  );
}

export default Inspections;
