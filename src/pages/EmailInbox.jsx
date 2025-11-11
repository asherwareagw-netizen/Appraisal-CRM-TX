import { useState } from 'react';

function EmailInbox() {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);

  const handleScanInbox = async () => {
    setScanning(true);
    setResult(null);

    try {
      const response = await fetch('/api/gmail/scan-inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await response.json();

      if (response.ok) {
        setResult(data);
      } else {
        setResult({ error: data.error || 'Failed to scan inbox' });
      }
    } catch (error) {
      console.error('Error scanning inbox:', error);
      setResult({ error: 'An error occurred while scanning your inbox' });
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Email Inbox Scanner</h1>
          <p className="page-description">Scan your Gmail inbox for emails related to your claims</p>
        </div>
      </div>

      <div className="card" style={{ marginTop: '24px' }}>
        <div style={{
          background: '#dbeafe',
          border: '1px solid #3b82f6',
          padding: '16px',
          borderRadius: '8px',
          marginBottom: '24px'
        }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '16px' }}>📨 How It Works</h3>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '14px', lineHeight: '1.8' }}>
            <li>Click "Scan Inbox" to check your Gmail for new unread messages</li>
            <li>The system automatically matches emails to claims using claim numbers or insured names</li>
            <li>Matching emails appear as notifications in the top-right corner</li>
            <li>You can then review and add them to the appropriate case files</li>
          </ul>
        </div>

        <button 
          className="btn btn-primary" 
          onClick={handleScanInbox}
          disabled={scanning}
          style={{ width: '100%', padding: '12px', fontSize: '16px' }}
        >
          {scanning ? '🔄 Scanning Inbox...' : '📬 Scan Gmail Inbox'}
        </button>

        {result && (
          <div style={{ marginTop: '24px' }}>
            {result.error ? (
              <div style={{
                background: '#fee2e2',
                border: '1px solid #ef4444',
                padding: '16px',
                borderRadius: '8px',
                color: '#991b1b'
              }}>
                <strong>Error:</strong> {result.error}
              </div>
            ) : (
              <div style={{
                background: '#d1fae5',
                border: '1px solid #10b981',
                padding: '16px',
                borderRadius: '8px'
              }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#065f46' }}>
                  ✓ Scan Complete
                </h3>
                <p style={{ margin: 0, color: '#047857', fontSize: '14px' }}>
                  <strong>Scanned:</strong> {result.scanned} email{result.scanned !== 1 ? 's' : ''}<br />
                  <strong>Matched to claims:</strong> {result.matched} email{result.matched !== 1 ? 's' : ''}
                </p>
                {result.matched > 0 && (
                  <p style={{ margin: '12px 0 0 0', fontSize: '13px', color: '#047857' }}>
                    💡 Check the notification in the top-right corner to review and add these emails to your files.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default EmailInbox;
