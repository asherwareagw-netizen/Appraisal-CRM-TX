import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CarrierDocUploader from '../components/CarrierDocUploader';

function AppraisalDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [appraisal, setAppraisal] = useState(null);
  const [emails, setEmails] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [estimates, setEstimates] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [showCarrierModal, setShowCarrierModal] = useState(false);
  const [carriers, setCarriers] = useState([]);
  const [selectedCarrier, setSelectedCarrier] = useState('');
  const [carrierEmail, setCarrierEmail] = useState('');
  const [emailForm, setEmailForm] = useState({ from_email: '', subject: '', body: '' });
  const [inspectionForm, setInspectionForm] = useState({ scheduled_date: '', inspector_name: '', notes: '' });
  const [availableSlots, setAvailableSlots] = useState([]);
  const [notes, setNotes] = useState([]);
  const [newNoteBody, setNewNoteBody] = useState('');
  const [isPostingNote, setIsPostingNote] = useState(false);
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionSearch, setMentionSearch] = useState('');
  const [cursorPosition, setCursorPosition] = useState(0);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);
  const [uploadDisplayName, setUploadDisplayName] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [editingFile, setEditingFile] = useState(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [accessList, setAccessList] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [shareMessage, setShareMessage] = useState('');
  const [showDocParseModal, setShowDocParseModal] = useState(false);
  const [docApplyStatus, setDocApplyStatus] = useState('');

  useEffect(() => {
    fetchAppraisalDetails();
    fetchCarriers();
  }, [id]);

  const fetchCarriers = async () => {
    try {
      const response = await fetch('/api/carriers');
      const data = await response.json();
      setCarriers(data);
    } catch (error) {
      console.error('Error fetching carriers:', error);
    }
  };

  const fetchAppraisalDetails = async () => {
    try {
      const [appraisalRes, emailsRes, docsRes, estimatesRes, inspectionsRes, filesRes] = await Promise.all([
        fetch(`/api/appraisals/${id}`),
        fetch(`/api/emails/appraisal/${id}`),
        fetch(`/api/documents/appraisal/${id}`),
        fetch(`/api/estimates/appraisal/${id}`),
        fetch(`/api/inspections/appraisal/${id}`),
        fetch(`/api/files/appraisal/${id}`)
      ]);

      const appraisalData = await appraisalRes.json();
      const emailsData = await emailsRes.json();
      const docsData = await docsRes.json();
      const estimatesData = await estimatesRes.json();
      const inspectionsData = await inspectionsRes.json();
      const filesData = await filesRes.json();

      setAppraisal(appraisalData);
      setEmails(emailsData);
      setDocuments(docsData);
      setEstimates(estimatesData);
      setInspections(inspectionsData);
      setUploadedFiles(filesData);
      
      fetchNotes();
      
      if (appraisalData.canManageAccess) {
        fetchAccessList();
        fetchTeamMembers();
      } else {
        fetchTeamMembers();
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching appraisal details:', error);
      setLoading(false);
    }
  };

  const fetchAccessList = async () => {
    try {
      const response = await fetch(`/api/appraisals/${id}/access`, {
        credentials: 'include'
      });
      const data = await response.json();
      setAccessList(data);
    } catch (error) {
      console.error('Error fetching access list:', error);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await fetch('/api/team/members', {
        credentials: 'include'
      });
      const data = await response.json();
      setTeamMembers(data);
    } catch (error) {
      console.error('Error fetching team members:', error);
    }
  };

  const handleGrantAccess = async (userId, canEdit) => {
    setShareMessage('');
    try {
      const response = await fetch(`/api/appraisals/${id}/access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_id: userId, can_edit: canEdit })
      });

      if (response.ok) {
        setShareMessage('✓ Access granted successfully');
        fetchAccessList();
        setTimeout(() => setShareMessage(''), 3000);
      } else {
        const error = await response.json();
        setShareMessage('Failed to grant access: ' + (error.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error granting access:', error);
      setShareMessage('Failed to grant access');
    }
  };

  const handleToggleEdit = async (userId, currentCanEdit) => {
    setShareMessage('');
    try {
      const response = await fetch(`/api/appraisals/${id}/access/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ can_edit: !currentCanEdit })
      });

      if (response.ok) {
        setShareMessage('✓ Permission updated successfully');
        fetchAccessList();
        setTimeout(() => setShareMessage(''), 3000);
      } else {
        const error = await response.json();
        setShareMessage('Failed to update permission: ' + (error.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error updating permission:', error);
      setShareMessage('Failed to update permission');
    }
  };

  const handleRevokeAccess = async (userId) => {
    if (!confirm('Are you sure you want to revoke access for this user?')) {
      return;
    }

    setShareMessage('');
    try {
      const response = await fetch(`/api/appraisals/${id}/access/${userId}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (response.ok) {
        setShareMessage('✓ Access revoked successfully');
        fetchAccessList();
        setTimeout(() => setShareMessage(''), 3000);
      } else {
        const error = await response.json();
        setShareMessage('Failed to revoke access: ' + (error.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error revoking access:', error);
      setShareMessage('Failed to revoke access');
    }
  };

  const generateDemandLetter = async () => {
    try {
      const response = await fetch('/api/documents/generate-demand-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appraisal_id: id })
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `demand_letter_${id}.pdf`;
        a.click();
        
        await fetch(`/api/appraisals/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ demand_letter_sent_date: new Date().toISOString(), status: 'demand_sent' })
        });
        
        fetchAppraisalDetails();
      }
    } catch (error) {
      console.error('Error generating demand letter:', error);
    }
  };

  const sendEmailToInsured = async () => {
    try {
      const response = await fetch('/api/emails/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appraisal_id: id,
          to_email: appraisal.client_email,
          subject: 'Appraisal Demand Letter - Signature Required',
          body: 'Please review and sign the attached appraisal demand letter.',
          email_type: 'demand_letter'
        })
      });

      const data = await response.json();

      if (response.ok) {
        alert('Email sent successfully to insured for signature');
        fetchAppraisalDetails();
      } else {
        const errorMsg = data.error || data.message || 'Failed to send email';
        alert(`Email sending failed: ${errorMsg}`);
      }
    } catch (error) {
      console.error('Error sending email:', error);
      alert('An error occurred while trying to send the email');
    }
  };

  const submitToCarrier = async () => {
    if (!appraisal.insurance_company) {
      alert('Insurance company information is missing');
      return;
    }
    
    const insuranceCompany = appraisal.insurance_company.trim().toLowerCase();
    const matchedCarrier = carriers.find(c => 
      c.is_active && c.company_name.trim().toLowerCase() === insuranceCompany
    );
    
    if (matchedCarrier) {
      setSelectedCarrier(matchedCarrier.id.toString());
      setCarrierEmail(matchedCarrier.email_address || '');
    } else {
      setSelectedCarrier('');
      setCarrierEmail('');
    }
    
    setShowCarrierModal(true);
  };

  const handleCarrierSelect = (carrierId) => {
    setSelectedCarrier(carrierId);
    
    if (carrierId) {
      const carrier = carriers.find(c => c.id === parseInt(carrierId));
      if (carrier && carrier.email_address) {
        setCarrierEmail(carrier.email_address);
      } else {
        setCarrierEmail('');
      }
    } else {
      setCarrierEmail('');
    }
  };

  const handleCarrierSubmit = async () => {
    if (!carrierEmail || !carrierEmail.trim()) {
      alert('Please enter a carrier email address');
      return;
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(carrierEmail)) {
      alert('Please enter a valid email address');
      return;
    }
    
    try {
      const response = await fetch('/api/emails/send-to-carrier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appraisal_id: id,
          carrier_email: carrierEmail
        })
      });

      const data = await response.json();

      if (response.ok) {
        alert('Signed demand letter submitted to carrier successfully! Insured has been CCed.');
        setShowCarrierModal(false);
        setSelectedCarrier('');
        setCarrierEmail('');
        fetchAppraisalDetails();
      } else {
        const errorMsg = data.error || data.message || 'Failed to submit to carrier';
        alert(`Submission failed: ${errorMsg}`);
      }
    } catch (error) {
      console.error('Error submitting to carrier:', error);
      alert('An error occurred while submitting to carrier');
    }
  };

  const parseCarrierEmail = async (e) => {
    e.preventDefault();
    
    try {
      const response = await fetch('/api/emails/parse-carrier-response', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appraisal_id: id,
          from_email: emailForm.from_email,
          subject: emailForm.subject,
          email_body: emailForm.body
        })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.parsed_data.carrier_appraiser_name) {
          alert(`Carrier appraiser detected: ${result.parsed_data.carrier_appraiser_name}`);
        } else {
          alert('Email processed, but no carrier appraiser information was detected');
        }
        setShowEmailModal(false);
        setEmailForm({ from_email: '', subject: '', body: '' });
        fetchAppraisalDetails();
      }
    } catch (error) {
      console.error('Error parsing carrier email:', error);
    }
  };

  const scheduleInspection = async (e) => {
    e.preventDefault();
    
    try {
      const response = await fetch('/api/inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appraisal_id: id,
          ...inspectionForm
        })
      });

      if (response.ok) {
        setShowInspectionModal(false);
        setInspectionForm({ scheduled_date: '', inspector_name: '', notes: '' });
        fetchAppraisalDetails();
      }
    } catch (error) {
      console.error('Error scheduling inspection:', error);
    }
  };

  const formatStatus = (status) => {
    return status?.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') || 'Unknown';
  };

  const applyCarrierDoc = async (extracted) => {
    setDocApplyStatus('');
    try {
      const clientPayload = {};
      if (extracted.first_name) clientPayload.first_name = extracted.first_name;
      if (extracted.last_name) clientPayload.last_name = extracted.last_name;
      if (extracted.email) clientPayload.email = extracted.email;
      if (extracted.phone) clientPayload.phone = extracted.phone;
      if (extracted.address) clientPayload.address = extracted.address;
      if (extracted.city) clientPayload.city = extracted.city;
      if (extracted.state) clientPayload.state = extracted.state;
      if (extracted.zip) clientPayload.zip_code = extracted.zip;
      if (extracted.claim_number) clientPayload.claim_number = extracted.claim_number;
      if (extracted.policy_number) clientPayload.policy_number = extracted.policy_number;
      if (extracted.insurance_company) clientPayload.insurance_company = extracted.insurance_company;

      const appraisalPayload = {};
      if (extracted.loss_date) appraisalPayload.loss_date = extracted.loss_date;
      if (extracted.address && !appraisal.property_address) appraisalPayload.property_address = extracted.address;
      if (extracted.city && !appraisal.property_city) appraisalPayload.property_city = extracted.city;
      if (extracted.state && !appraisal.property_state) appraisalPayload.property_state = extracted.state;
      if (extracted.zip && !appraisal.property_zip) appraisalPayload.property_zip = extracted.zip;

      const promises = [];

      if (Object.keys(clientPayload).length > 0 && appraisal.client_id) {
        promises.push(
          fetch(`/api/clients/${appraisal.client_id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(clientPayload)
          })
        );
      }

      if (Object.keys(appraisalPayload).length > 0) {
        promises.push(
          fetch(`/api/appraisals/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(appraisalPayload)
          })
        );
      }

      await Promise.all(promises);
      setDocApplyStatus('success');
      setShowDocParseModal(false);
      fetchAppraisalDetails();
    } catch (err) {
      console.error('Error applying carrier doc:', err);
      setDocApplyStatus('error');
    }
  };

  const fetchAvailableSlots = async () => {
    try {
      const today = new Date();
      const twoWeeksLater = new Date(today);
      twoWeeksLater.setDate(today.getDate() + 14);

      const response = await fetch(
        `/api/calendar/available-slots?start_date=${today.toISOString()}&end_date=${twoWeeksLater.toISOString()}`
      );
      
      if (response.ok) {
        const data = await response.json();
        setAvailableSlots(data);
      }
    } catch (error) {
      console.error('Error fetching available slots:', error);
    }
  };

  const handleOpenInspectionModal = () => {
    setShowInspectionModal(true);
    fetchAvailableSlots();
  };

  const fetchNotes = async () => {
    try {
      const response = await fetch(`/api/appraisals/${id}/notes`, {
        credentials: 'include'
      });
      if (response.ok) {
        const notesData = await response.json();
        setNotes(notesData);
      }
    } catch (error) {
      console.error('Error fetching notes:', error);
    }
  };

  const postNote = async () => {
    if (!newNoteBody.trim()) return;
    
    try {
      setIsPostingNote(true);
      const response = await fetch(`/api/appraisals/${id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ body: newNoteBody })
      });

      if (response.ok) {
        setNewNoteBody('');
        fetchNotes();
      } else {
        alert('Failed to post note');
      }
    } catch (error) {
      console.error('Error posting note:', error);
      alert('An error occurred while posting note');
    } finally {
      setIsPostingNote(false);
    }
  };

  const handleNoteChange = (e) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    
    setNewNoteBody(value);
    setCursorPosition(cursorPos);
    
    const textBeforeCursor = value.substring(0, cursorPos);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
    
    if (mentionMatch) {
      setMentionSearch(mentionMatch[1]);
      setShowMentionDropdown(true);
    } else {
      setShowMentionDropdown(false);
    }
  };

  const insertMention = (user) => {
    const textBeforeCursor = newNoteBody.substring(0, cursorPosition);
    const textAfterCursor = newNoteBody.substring(cursorPosition);
    const beforeMatch = textBeforeCursor.replace(/@\w*$/, '');
    const newText = `${beforeMatch}@user-${user.id} `;
    
    setNewNoteBody(newText + textAfterCursor);
    setShowMentionDropdown(false);
    setMentionSearch('');
  };

  const renderNoteBody = (body) => {
    return body.replace(/@user-(\d+)/g, (match, userId) => {
      const user = teamMembers.find(m => m.id === parseInt(userId));
      if (user) {
        return `@${user.first_name} ${user.last_name}`;
      }
      return match;
    });
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPendingFile(file);
    setUploadDisplayName(file.name.replace(/\.[^/.]+$/, ''));
    setUploadDescription('');
    setShowUploadModal(true);
    e.target.value = '';
  };

  const handleUploadSubmit = async () => {
    if (!pendingFile) return;
    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', pendingFile);
      formData.append('display_name', uploadDisplayName.trim());
      formData.append('description', uploadDescription.trim());

      const response = await fetch(`/api/files/upload/${id}`, {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const result = await response.json();
        setUploadedFiles([result.file, ...uploadedFiles]);
        setShowUploadModal(false);
        setPendingFile(null);
        setUploadDisplayName('');
        setUploadDescription('');
      } else {
        alert('Failed to upload file');
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('An error occurred while uploading file');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileDelete = async (fileId) => {
    if (!confirm('Are you sure you want to delete this file?')) {
      return;
    }

    try {
      const response = await fetch(`/api/files/${fileId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setUploadedFiles(uploadedFiles.filter(f => f.id !== fileId));
      } else {
        alert('Failed to delete file');
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('An error occurred while deleting file');
    }
  };

  const handleFileEditOpen = (file) => {
    setEditingFile(file);
    setEditDisplayName(file.display_name || file.original_name || '');
    setEditDescription(file.description || '');
  };

  const handleFileEditSubmit = async () => {
    if (!editingFile) return;
    try {
      const response = await fetch(`/api/files/${editingFile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: editDisplayName.trim(), description: editDescription.trim() })
      });

      if (response.ok) {
        const result = await response.json();
        setUploadedFiles(uploadedFiles.map(f => f.id === editingFile.id ? result.file : f));
        setEditingFile(null);
      } else {
        alert('Failed to update file');
      }
    } catch (error) {
      console.error('Error updating file:', error);
      alert('An error occurred while updating file');
    }
  };

  const handleDocumentDelete = async (documentId) => {
    if (!confirm('Are you sure you want to delete this document?')) {
      return;
    }

    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setDocuments(documents.filter(d => d.id !== documentId));
        alert('Document deleted successfully!');
      } else {
        alert('Failed to delete document');
      }
    } catch (error) {
      console.error('Error deleting document:', error);
      alert('An error occurred while deleting document');
    }
  };

  if (loading || !appraisal) {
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
      <div style={{ marginBottom: '24px' }}>
        <button onClick={() => navigate('/appraisals')} className="btn btn-secondary" style={{ marginBottom: '16px' }}>
          ← Back to Appraisals
        </button>
        <div className="page-header">
          <h1 className="page-title">Appraisal #{appraisal.id}</h1>
          <p className="page-description">{appraisal.property_address}</p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '24px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>Client Information</h3>
            <button
              className="btn btn-secondary"
              style={{ fontSize: '12px', padding: '5px 12px' }}
              onClick={() => { setShowDocParseModal(true); setDocApplyStatus(''); }}
            >
              📄 Upload Carrier Doc
            </button>
          </div>
          {docApplyStatus === 'success' && (
            <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '6px', padding: '8px 12px', marginBottom: '12px', fontSize: '13px', color: '#166534' }}>
              ✅ File updated from carrier document.
            </div>
          )}
          <div style={{ lineHeight: '1.8' }}>
            <p><strong>Name:</strong> {appraisal.first_name} {appraisal.last_name}</p>
            <p><strong>Email:</strong> {appraisal.client_email}</p>
            <p><strong>Phone:</strong> {appraisal.client_phone}</p>
            <p><strong>Insurance:</strong> {appraisal.insurance_company || 'N/A'}</p>
            <p><strong>Policy #:</strong> {appraisal.policy_number || 'N/A'}</p>
            <p><strong>Claim #:</strong> {appraisal.claim_number || 'N/A'}</p>
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>Appraisal Status</h3>
          <div style={{ lineHeight: '1.8' }}>
            <p><strong>Current Status:</strong> <span className="badge badge-in-progress">{formatStatus(appraisal.status)}</span></p>
            <p><strong>Loss Date:</strong> {appraisal.loss_date ? new Date(appraisal.loss_date).toLocaleDateString() : 'N/A'}</p>
            <p><strong>Loss Type:</strong> {appraisal.loss_type || 'N/A'}</p>
            {appraisal.estimate_amount && (
              <p><strong>Estimate Amount:</strong> ${parseFloat(appraisal.estimate_amount).toLocaleString()}</p>
            )}
            {appraisal.carrier_appraiser_name && (
              <p><strong>Carrier Appraiser:</strong> {appraisal.carrier_appraiser_name}</p>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ borderBottom: '1px solid var(--border-color)', marginBottom: '24px' }}>
          <div style={{ display: 'flex', gap: '24px' }}>
            {[
              'overview', 
              'workflow', 
              'emails', 
              'documents', 
              'inspections',
              'estimates',
              ...(appraisal?.canManageAccess ? ['share'] : [])
            ].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: '12px 0',
                  background: 'none',
                  border: 'none',
                  borderBottom: activeTab === tab ? '2px solid var(--primary-color)' : 'none',
                  color: activeTab === tab ? 'var(--primary-color)' : 'var(--text-secondary)',
                  fontWeight: activeTab === tab ? 600 : 400,
                  cursor: 'pointer',
                  textTransform: 'capitalize'
                }}
              >
                {tab === 'share' ? 'Share Access' : tab}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'overview' && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Property Details</h3>
            <p><strong>Address:</strong> {appraisal.property_address}</p>
            <p><strong>City:</strong> {appraisal.property_city}</p>
            <p><strong>State:</strong> {appraisal.property_state}</p>
            <p><strong>ZIP:</strong> {appraisal.property_zip}</p>
            
            <div style={{ marginTop: '24px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Notes</h3>
              
              <div style={{ marginBottom: '24px', position: 'relative' }}>
                <textarea
                  className="form-textarea"
                  value={newNoteBody}
                  onChange={handleNoteChange}
                  placeholder="Add a note... Type @ to mention a team member"
                  rows="3"
                  style={{ width: '100%', marginBottom: '8px' }}
                />
                
                {showMentionDropdown && teamMembers.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    bottom: '60px',
                    left: '0',
                    background: 'white',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                    maxHeight: '200px',
                    overflowY: 'auto',
                    zIndex: 1000,
                    width: '300px'
                  }}>
                    {teamMembers
                      .filter(m => {
                        const name = `${m.first_name} ${m.last_name}`.toLowerCase();
                        return name.includes(mentionSearch.toLowerCase());
                      })
                      .map(member => (
                        <div
                          key={member.id}
                          onClick={() => insertMention(member)}
                          style={{
                            padding: '8px 12px',
                            cursor: 'pointer',
                            borderBottom: '1px solid var(--border-color)',
                            ':hover': { background: 'var(--background)' }
                          }}
                          onMouseEnter={(e) => e.target.style.background = 'var(--background)'}
                          onMouseLeave={(e) => e.target.style.background = 'white'}
                        >
                          <div style={{ fontWeight: 500, fontSize: '14px' }}>
                            {member.first_name} {member.last_name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                            {member.email}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
                
                <button 
                  className="btn btn-primary" 
                  onClick={postNote}
                  disabled={isPostingNote || !newNoteBody.trim()}
                  style={{ fontSize: '14px' }}
                >
                  {isPostingNote ? 'Posting...' : 'Post Note'}
                </button>
              </div>
              
              <div style={{ display: 'grid', gap: '12px' }}>
                {notes.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontStyle: 'italic', textAlign: 'center', padding: '24px' }}>
                    No notes yet. Be the first to add one!
                  </p>
                ) : (
                  notes.map(note => (
                    <div
                      key={note.id}
                      style={{
                        padding: '16px',
                        background: 'var(--background)',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <div>
                          <span style={{ fontWeight: 600, fontSize: '14px' }}>
                            {note.author?.first_name} {note.author?.last_name}
                          </span>
                          <span style={{ color: 'var(--text-secondary)', fontSize: '12px', marginLeft: '8px' }}>
                            {new Date(note.created_at).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.5' }}>
                        {renderNoteBody(note.body)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'workflow' && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '20px' }}>Workflow Actions</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>1. Generate Demand Letter</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Create PDF appraisal demand letter for this case
                </p>
                <button className="btn btn-primary" onClick={generateDemandLetter}>
                  Generate Letter
                </button>
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>2. Send to Insured for Signature</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Email demand letter to {appraisal.first_name} {appraisal.last_name}
                </p>
                <button className="btn btn-primary" onClick={sendEmailToInsured}>
                  Send Email to Insured
                </button>
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>3. Submit to Insurance Carrier</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Submit signed demand letter to {appraisal.insurance_company}
                </p>
                <button className="btn btn-primary" onClick={submitToCarrier}>
                  Submit to Carrier
                </button>
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>4. Process Carrier Response</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Parse carrier email to detect appraiser selection
                </p>
                <button className="btn btn-primary" onClick={() => setShowEmailModal(true)}>
                  Parse Carrier Email
                </button>
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>5. Schedule Inspection</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Set up field inspection date and time
                </p>
                <button className="btn btn-primary" onClick={handleOpenInspectionModal}>
                  Schedule Inspection
                </button>
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ marginBottom: '12px' }}>6. Complete Inspection</h4>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Fill out inspection form after field visit
                </p>
                {inspections.length > 0 && (
                  <button 
                    className="btn btn-primary" 
                    onClick={() => navigate(`/inspections/${inspections[0].id}/form`)}
                  >
                    Go to Inspection Form
                  </button>
                )}
                {inspections.length === 0 && (
                  <p style={{ fontSize: '13px', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                    Schedule an inspection first
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'emails' && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Email History</h3>
            {emails.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>No emails yet</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {emails.map(email => (
                  <div key={email.id} className="card" style={{ background: 'var(--background)' }}>
                    <p><strong>Type:</strong> {email.email_type}</p>
                    <p><strong>From:</strong> {email.from_email}</p>
                    <p><strong>To:</strong> {email.to_email}</p>
                    <p><strong>Subject:</strong> {email.subject}</p>
                    <p><strong>Date:</strong> {email.sent_date ? new Date(email.sent_date).toLocaleString() : 'Pending'}</p>
                    {email.carrier_appraiser_detected && (
                      <span className="badge badge-completed">Carrier Appraiser Detected</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'documents' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>Documents & Files</h3>
              <div>
                <input
                  type="file"
                  id="file-upload"
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                  disabled={isUploading}
                />
                <label htmlFor="file-upload" className="btn btn-primary" style={{ cursor: isUploading ? 'not-allowed' : 'pointer', opacity: isUploading ? 0.6 : 1 }}>
                  📎 Upload File
                </label>
              </div>
            </div>

            <div style={{ marginBottom: '32px' }}>
              <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>Generated Documents</h4>
              {(() => {
                const inspectionReports = uploadedFiles.filter(f => f.original_name?.includes('Inspection Report'));
                const hasGeneratedDocs = documents.length > 0 || inspectionReports.length > 0;
                
                return !hasGeneratedDocs ? (
                  <p style={{ color: 'var(--text-secondary)' }}>No documents yet</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>File Name</th>
                        <th>Signed</th>
                        <th>Created</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documents.map(doc => (
                        <tr key={`doc-${doc.id}`}>
                          <td>Demand Letter</td>
                          <td>{doc.file_name}</td>
                          <td>
                            {doc.is_signed ? (
                              <span className="badge badge-completed">Signed</span>
                            ) : (
                              <span className="badge badge-pending">Unsigned</span>
                            )}
                          </td>
                          <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <a 
                                href={`/api/documents/view/${id}/demand-letter`} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px' }}
                              >
                                View PDF
                              </a>
                              <button
                                onClick={() => handleDocumentDelete(doc.id)}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px', background: '#dc2626', borderColor: '#dc2626' }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {inspectionReports.map(file => (
                        <tr key={`file-${file.id}`}>
                          <td>Inspection Report</td>
                          <td>{file.original_name}</td>
                          <td>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>N/A</span>
                          </td>
                          <td>{new Date(file.created_at).toLocaleDateString()}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <a
                                href={`/api/files/download/${file.id}`}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px' }}
                                download
                              >
                                Download DOCX
                              </a>
                              <button
                                onClick={() => handleFileDelete(file.id)}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px', background: '#dc2626', borderColor: '#dc2626' }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>

            <div>
              <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>Uploaded Files</h4>
              {(() => {
                const regularFiles = uploadedFiles.filter(f => !f.original_name?.includes('Inspection Report'));
                
                return regularFiles.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)' }}>No uploaded files yet. Click "Upload File" to add files.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Description</th>
                        <th>Size</th>
                        <th>Uploaded</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regularFiles.map(file => (
                        <tr key={file.id}>
                          <td>
                            <div style={{ fontWeight: 500 }}>{file.display_name || file.original_name}</div>
                            {file.display_name && (
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{file.original_name}</div>
                            )}
                          </td>
                          <td style={{ maxWidth: '200px', color: file.description ? 'inherit' : 'var(--text-secondary)', fontSize: '14px' }}>
                            {file.description || '—'}
                          </td>
                          <td>{file.file_size ? `${(file.file_size / 1024).toFixed(1)} KB` : 'N/A'}</td>
                          <td>{new Date(file.created_at).toLocaleDateString()}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                onClick={() => handleFileEditOpen(file)}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px' }}
                              >
                                Edit
                              </button>
                              <a
                                href={`/api/files/download/${file.id}`}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px' }}
                              >
                                Download
                              </a>
                              <button
                                onClick={() => handleFileDelete(file.id)}
                                className="btn btn-secondary"
                                style={{ padding: '4px 12px', fontSize: '14px', background: '#dc2626', borderColor: '#dc2626' }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        )}

        {activeTab === 'inspections' && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Inspections</h3>
            {inspections.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>No inspections scheduled</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {inspections.map(inspection => (
                  <div key={inspection.id} className="card" style={{ background: 'var(--background)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                      <div>
                        <p><strong>Inspector:</strong> {inspection.inspector_name}</p>
                        <p><strong>Scheduled:</strong> {new Date(inspection.scheduled_date).toLocaleString()}</p>
                        {inspection.completed_date && (
                          <p><strong>Completed:</strong> {new Date(inspection.completed_date).toLocaleString()}</p>
                        )}
                        <p><strong>Status:</strong> <span className={`badge badge-${inspection.status === 'completed' ? 'completed' : 'in-progress'}`}>{inspection.status}</span></p>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button 
                          className="btn btn-primary" 
                          onClick={() => navigate(`/inspections/${inspection.id}/summary`)}
                        >
                          View Summary
                        </button>
                        {inspection.status !== 'completed' && (
                          <button 
                            className="btn btn-secondary" 
                            onClick={() => navigate(`/inspections/${inspection.id}/wizard`)}
                          >
                            Field Scope
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'estimates' && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Estimates</h3>
            {estimates.length === 0 ? (
              <div style={{ 
                padding: '40px', 
                textAlign: 'center', 
                background: 'var(--background)', 
                borderRadius: '8px',
                color: 'var(--text-secondary)'
              }}>
                <p style={{ marginBottom: '8px' }}>No estimates generated yet</p>
                <p style={{ fontSize: '14px' }}>Estimates are automatically created when inspections with scope items are finalized</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {estimates.map(estimate => {
                  const lineItems = typeof estimate.line_items === 'string' 
                    ? JSON.parse(estimate.line_items) 
                    : estimate.line_items;
                  
                  return (
                    <div key={estimate.id} className="card" style={{ background: 'var(--background)' }}>
                      <div style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                          <div>
                            <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>
                              Estimate #{estimate.id}
                            </h4>
                            <p style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                              Created: {new Date(estimate.created_at).toLocaleDateString()}
                            </p>
                            {estimate.inspection_id && (
                              <p style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                                Generated from Inspection #{estimate.inspection_id}
                              </p>
                            )}
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Total</div>
                            <div style={{ fontSize: '24px', fontWeight: 600, color: 'var(--primary-color)' }}>
                              ${parseFloat(estimate.total).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className={`badge badge-${estimate.status === 'approved' ? 'completed' : 'in-progress'}`}>
                              {estimate.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <h5 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>Line Items</h5>
                        <table style={{ width: '100%', fontSize: '14px' }}>
                          <thead>
                            <tr style={{ borderBottom: '2px solid var(--border-color)' }}>
                              <th style={{ textAlign: 'left', padding: '8px', fontWeight: 600 }}>Description</th>
                              <th style={{ textAlign: 'center', padding: '8px', fontWeight: 600 }}>Qty</th>
                              <th style={{ textAlign: 'center', padding: '8px', fontWeight: 600 }}>Unit</th>
                              <th style={{ textAlign: 'right', padding: '8px', fontWeight: 600 }}>Unit Price</th>
                              <th style={{ textAlign: 'right', padding: '8px', fontWeight: 600 }}>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {lineItems && lineItems.map((item, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '12px 8px' }}>
                                  <div style={{ fontWeight: 500 }}>{item.description}</div>
                                  {item.notes && (
                                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                      {item.notes}
                                    </div>
                                  )}
                                </td>
                                <td style={{ textAlign: 'center', padding: '12px 8px' }}>{item.quantity}</td>
                                <td style={{ textAlign: 'center', padding: '12px 8px' }}>{item.unit}</td>
                                <td style={{ textAlign: 'right', padding: '12px 8px' }}>
                                  ${parseFloat(item.unit_price).toFixed(2)}
                                </td>
                                <td style={{ textAlign: 'right', padding: '12px 8px', fontWeight: 500 }}>
                                  ${parseFloat(item.total).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr style={{ borderTop: '2px solid var(--border-color)', fontWeight: 600 }}>
                              <td colSpan="4" style={{ textAlign: 'right', padding: '12px 8px' }}>Subtotal:</td>
                              <td style={{ textAlign: 'right', padding: '12px 8px' }}>
                                ${parseFloat(estimate.subtotal).toFixed(2)}
                              </td>
                            </tr>
                            {estimate.tax > 0 && (
                              <tr>
                                <td colSpan="4" style={{ textAlign: 'right', padding: '12px 8px' }}>Tax:</td>
                                <td style={{ textAlign: 'right', padding: '12px 8px' }}>
                                  ${parseFloat(estimate.tax).toFixed(2)}
                                </td>
                              </tr>
                            )}
                            <tr style={{ fontSize: '16px', fontWeight: 600 }}>
                              <td colSpan="4" style={{ textAlign: 'right', padding: '12px 8px' }}>Total:</td>
                              <td style={{ textAlign: 'right', padding: '12px 8px', color: 'var(--primary-color)' }}>
                                ${parseFloat(estimate.total).toFixed(2)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'share' && appraisal?.canManageAccess && (
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Share Access</h3>

            {shareMessage && (
              <div style={{
                padding: '12px',
                background: shareMessage.includes('✓') ? '#d1fae5' : '#fee2e2',
                border: `1px solid ${shareMessage.includes('✓') ? '#10b981' : '#ef4444'}`,
                borderRadius: '6px',
                fontSize: '14px',
                color: shareMessage.includes('✓') ? '#065f46' : '#991b1b',
                marginBottom: '16px'
              }}>
                {shareMessage}
              </div>
            )}

            <div style={{ display: 'grid', gap: '24px' }}>
              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>Users with Access</h4>
                {accessList.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                    No limited users have been granted access to this file yet.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {accessList.map(access => (
                      <div
                        key={access.user_id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px',
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          background: '#fff'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 500 }}>
                            {access.first_name} {access.last_name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                            {access.email}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={access.can_edit}
                              onChange={() => handleToggleEdit(access.user_id, access.can_edit)}
                            />
                            <span>Can edit</span>
                          </label>
                          <button
                            className="btn btn-danger"
                            onClick={() => handleRevokeAccess(access.user_id)}
                            style={{ padding: '6px 12px', fontSize: '14px' }}
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ background: 'var(--background)' }}>
                <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>Grant Access</h4>
                {teamMembers.length === 0 ? (
                  <div style={{
                    padding: '16px',
                    background: '#dbeafe',
                    border: '1px solid #3b82f6',
                    borderRadius: '6px',
                    fontSize: '14px',
                    color: '#1e3a8a'
                  }}>
                    <p style={{ margin: '0 0 8px 0', fontWeight: 500 }}>No team members available</p>
                    <p style={{ margin: 0 }}>
                      You need to invite team members before you can share this file.
                      Go to Settings → Team Management to send invitations.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'grid', gap: '16px' }}>
                      <div>
                        <label className="form-label">Select User</label>
                        <select
                          className="form-input"
                          onChange={(e) => {
                            const userId = parseInt(e.target.value);
                            const canEdit = confirm('Should this user be able to edit this file?\n\nClick OK for edit access, or Cancel for read-only access.');
                            if (userId) {
                              handleGrantAccess(userId, canEdit);
                              e.target.value = '';
                            }
                          }}
                          defaultValue=""
                        >
                          <option value="" disabled>Choose a team member...</option>
                          {teamMembers
                            .filter(member => !accessList.find(a => a.user_id === member.id))
                            .sort((a, b) => (a.first_name || '').localeCompare(b.first_name || ''))
                            .map(member => (
                              <option key={member.id} value={member.id}>
                                {member.first_name} {member.last_name} ({member.email})
                              </option>
                            ))}
                        </select>
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>
                        Note: Owners and admins have full access to all files by default and don't need to be added here.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {showEmailModal && (
        <div className="modal-overlay" onClick={() => setShowEmailModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Parse Carrier Email</h2>
              <button onClick={() => setShowEmailModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>
            <form onSubmit={parseCarrierEmail}>
              <div className="form-group">
                <label className="form-label">From Email</label>
                <input
                  type="email"
                  className="form-input"
                  value={emailForm.from_email}
                  onChange={(e) => setEmailForm({ ...emailForm, from_email: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Subject</label>
                <input
                  type="text"
                  className="form-input"
                  value={emailForm.subject}
                  onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Body</label>
                <textarea
                  className="form-textarea"
                  value={emailForm.body}
                  onChange={(e) => setEmailForm({ ...emailForm, body: e.target.value })}
                  placeholder="Paste the carrier's email here. The system will automatically detect appraiser information."
                  required
                ></textarea>
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowEmailModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Parse Email</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInspectionModal && (
        <div className="modal-overlay" onClick={() => setShowInspectionModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Schedule Inspection</h2>
              <button onClick={() => setShowInspectionModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>
            <form onSubmit={scheduleInspection}>
              <div className="form-group">
                <label className="form-label">Select Available Time Slot (2.5 hour window) *</label>
                {availableSlots.length === 0 ? (
                  <div style={{
                    background: '#fef3c7',
                    border: '1px solid #fbbf24',
                    padding: '12px',
                    borderRadius: '6px',
                    fontSize: '14px',
                    marginBottom: '12px'
                  }}>
                    ⚠️ No available slots found. Please configure your calendar availability first.
                  </div>
                ) : (
                  <select
                    className="form-input"
                    value={inspectionForm.scheduled_date}
                    onChange={(e) => setInspectionForm({ ...inspectionForm, scheduled_date: e.target.value })}
                    required
                  >
                    <option value="">-- Select a time slot --</option>
                    {availableSlots.map((slot, index) => {
                      const startDate = new Date(slot.start);
                      const endDate = new Date(slot.end);
                      return (
                        <option key={index} value={slot.start}>
                          {startDate.toLocaleDateString()} at {startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">Inspector Name *</label>
                <input
                  type="text"
                  className="form-input"
                  value={inspectionForm.inspector_name}
                  onChange={(e) => setInspectionForm({ ...inspectionForm, inspector_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea
                  className="form-textarea"
                  value={inspectionForm.notes}
                  onChange={(e) => setInspectionForm({ ...inspectionForm, notes: e.target.value })}
                ></textarea>
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInspectionModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCarrierModal && (
        <div className="modal-overlay" onClick={() => setShowCarrierModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Submit to Insurance Carrier</h2>
              <button onClick={() => setShowCarrierModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>
            <div>
              {selectedCarrier && carrierEmail ? (
                <div style={{ padding: '12px', background: '#d1fae5', borderRadius: '8px', marginBottom: '16px', border: '1px solid #10b981' }}>
                  <p style={{ fontSize: '14px', color: '#065f46', margin: 0, fontWeight: 500 }}>
                    ✓ Carrier matched: {appraisal.insurance_company}
                  </p>
                  <p style={{ fontSize: '13px', color: '#047857', margin: '4px 0 0 0' }}>
                    Email auto-filled from database. You can change it below if needed.
                  </p>
                </div>
              ) : selectedCarrier && !carrierEmail ? (
                <div style={{ padding: '12px', background: '#fef3c7', borderRadius: '8px', marginBottom: '16px', border: '1px solid #f59e0b' }}>
                  <p style={{ fontSize: '14px', color: '#92400e', margin: 0, fontWeight: 500 }}>
                    ✓ Carrier matched: {appraisal.insurance_company}
                  </p>
                  <p style={{ fontSize: '13px', color: '#b45309', margin: '4px 0 0 0' }}>
                    No email on file for this carrier. Please enter the email address below.
                  </p>
                </div>
              ) : (
                <div style={{ padding: '12px', background: '#fef3c7', borderRadius: '8px', marginBottom: '16px', border: '1px solid #f59e0b' }}>
                  <p style={{ fontSize: '14px', color: '#92400e', margin: 0, fontWeight: 500 }}>
                    No carrier found for "{appraisal.insurance_company}"
                  </p>
                  <p style={{ fontSize: '13px', color: '#b45309', margin: '4px 0 0 0' }}>
                    Please select a carrier or enter the email manually below.
                  </p>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Select Insurance Carrier</label>
                <select
                  className="form-input"
                  value={selectedCarrier}
                  onChange={(e) => handleCarrierSelect(e.target.value)}
                >
                  <option value="">-- Select from saved carriers --</option>
                  {carriers.filter(c => c.is_active).map((carrier) => (
                    <option key={carrier.id} value={carrier.id}>
                      {carrier.company_name}{carrier.email_address ? ` (${carrier.email_address})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Carrier Email Address *</label>
                <input
                  type="email"
                  className="form-input"
                  value={carrierEmail}
                  onChange={(e) => setCarrierEmail(e.target.value)}
                  placeholder="Enter carrier email address"
                  required
                />
                <p style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>
                  For claim-specific emails (e.g., USAA), enter the specific email address here
                </p>
              </div>
              <div style={{ padding: '16px', background: '#f3f4f6', borderRadius: '8px', marginTop: '16px' }}>
                <p style={{ fontSize: '14px', color: '#6b7280', margin: 0 }}>
                  The signed demand letter will be sent to the carrier with the insured CCed on the email.
                  The subject line will contain only the claim number.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCarrierModal(false)}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={handleCarrierSubmit}>Submit to Carrier</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDocParseModal && (
        <div className="modal-overlay" onClick={() => setShowDocParseModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Upload Carrier Document</h2>
              <button
                onClick={() => setShowDocParseModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Upload a carrier PDF to automatically extract claim number, insured name, address, phone, email, and date of loss. Review the fields, then click <strong>Apply to File</strong>.
            </p>
            <CarrierDocUploader onApply={applyCarrierDoc} />
          </div>
        </div>
      )}

      {showUploadModal && (
        <div className="modal-overlay" onClick={() => { setShowUploadModal(false); setPendingFile(null); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Upload File</h2>
              <button
                onClick={() => { setShowUploadModal(false); setPendingFile(null); }}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}
              >×</button>
            </div>
            <div style={{ padding: '0 0 20px' }}>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
                File: <strong>{pendingFile?.name}</strong> ({pendingFile ? `${(pendingFile.size / 1024).toFixed(1)} KB` : ''})
              </p>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={uploadDisplayName}
                  onChange={(e) => setUploadDisplayName(e.target.value)}
                  placeholder="Enter a name for this file"
                />
              </div>
              <div className="form-group" style={{ marginBottom: '24px' }}>
                <label className="form-label">Description <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>(optional)</span></label>
                <textarea
                  className="form-control"
                  rows={3}
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="What is this file? (e.g. Adjuster estimate, photos, scope of loss...)"
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => { setShowUploadModal(false); setPendingFile(null); }}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUploadSubmit}
                  className="btn btn-primary"
                  disabled={isUploading || !uploadDisplayName.trim()}
                >
                  {isUploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingFile && (
        <div className="modal-overlay" onClick={() => setEditingFile(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Edit File Info</h2>
              <button
                onClick={() => setEditingFile(null)}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}
              >×</button>
            </div>
            <div style={{ padding: '0 0 20px' }}>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
                Original filename: <strong>{editingFile.original_name}</strong>
              </p>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  placeholder="Display name for this file"
                />
              </div>
              <div className="form-group" style={{ marginBottom: '24px' }}>
                <label className="form-label">Description <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>(optional)</span></label>
                <textarea
                  className="form-control"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="What is this file?"
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => setEditingFile(null)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFileEditSubmit}
                  className="btn btn-primary"
                  disabled={!editDisplayName.trim()}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AppraisalDetail;
