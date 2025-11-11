import { useState, useEffect } from 'react';

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function CalendarManagement() {
  const [availabilityBlocks, setAvailabilityBlocks] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    day_of_week: 1,
    start_time: '09:00',
    end_time: '17:00'
  });
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    fetchAvailability();
  }, []);

  const fetchAvailability = async () => {
    try {
      const response = await fetch('/api/calendar/availability');
      const data = await response.json();
      setAvailabilityBlocks(data);
    } catch (error) {
      console.error('Error fetching availability:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingId 
        ? `/api/calendar/availability/${editingId}`
        : '/api/calendar/availability';
      
      const method = editingId ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        setShowModal(false);
        setEditingId(null);
        setFormData({ day_of_week: 1, start_time: '09:00', end_time: '17:00' });
        fetchAvailability();
      }
    } catch (error) {
      console.error('Error saving availability:', error);
    }
  };

  const handleEdit = (block) => {
    setEditingId(block.id);
    setFormData({
      day_of_week: block.day_of_week,
      start_time: block.start_time.substring(0, 5),
      end_time: block.end_time.substring(0, 5)
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this availability block?')) return;

    try {
      await fetch(`/api/calendar/availability/${id}`, { method: 'DELETE' });
      fetchAvailability();
    } catch (error) {
      console.error('Error deleting availability:', error);
    }
  };

  const handleToggleActive = async (block) => {
    try {
      await fetch(`/api/calendar/availability/${block.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !block.is_active })
      });
      fetchAvailability();
    } catch (error) {
      console.error('Error toggling availability:', error);
    }
  };

  const groupedBlocks = DAYS_OF_WEEK.map((day, index) => ({
    day,
    dayIndex: index,
    blocks: availabilityBlocks.filter(b => b.day_of_week === index)
  }));

  const calculateDuration = (startTime, endTime) => {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    const durationMinutes = (endH * 60 + endM) - (startH * 60 + startM);
    const hours = Math.floor(durationMinutes / 60);
    const minutes = durationMinutes % 60;
    return `${hours}h ${minutes}m`;
  };

  const openNewBlockModal = () => {
    setEditingId(null);
    setFormData({ day_of_week: 1, start_time: '09:00', end_time: '17:00' });
    setShowModal(true);
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar Management</h1>
          <p className="page-description">Set weekly inspection availability (2.5 hour windows)</p>
        </div>
        <button className="btn btn-primary" onClick={openNewBlockModal}>
          + Add Availability Block
        </button>
      </div>

      <div className="card" style={{ marginTop: '24px' }}>
        <div style={{
          background: '#dbeafe',
          border: '1px solid #3b82f6',
          padding: '12px',
          borderRadius: '6px',
          marginBottom: '24px',
          fontSize: '14px'
        }}>
          💡 <strong>Tip:</strong> Each inspection requires a 2.5-hour time window. The system will automatically suggest available slots based on these blocks.
        </div>

        {groupedBlocks.map(({ day, dayIndex, blocks }) => (
          <div key={dayIndex} style={{ marginBottom: '24px' }}>
            <h3 style={{ 
              fontSize: '16px', 
              fontWeight: 600, 
              marginBottom: '12px',
              paddingBottom: '8px',
              borderBottom: '2px solid var(--border-color)'
            }}>
              {day}
            </h3>

            {blocks.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', fontStyle: 'italic' }}>
                No availability blocks set for this day
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {blocks.map(block => (
                  <div 
                    key={block.id} 
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: block.is_active ? 'var(--background)' : '#f3f4f6',
                      padding: '12px 16px',
                      borderRadius: '6px',
                      border: `1px solid ${block.is_active ? 'var(--border-color)' : '#d1d5db'}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '14px' }}>
                          {block.start_time.substring(0, 5)} - {block.end_time.substring(0, 5)}
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                          Duration: {calculateDuration(block.start_time, block.end_time)}
                        </div>
                      </div>
                      {!block.is_active && (
                        <span className="badge badge-pending">Inactive</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '13px' }}
                        onClick={() => handleToggleActive(block)}
                      >
                        {block.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '13px' }}
                        onClick={() => handleEdit(block)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '13px', color: '#dc2626' }}
                        onClick={() => handleDelete(block.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">{editingId ? 'Edit' : 'Add'} Availability Block</h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Day of Week</label>
                <select
                  className="form-input"
                  value={formData.day_of_week}
                  onChange={(e) => setFormData({ ...formData, day_of_week: parseInt(e.target.value) })}
                  required
                >
                  {DAYS_OF_WEEK.map((day, index) => (
                    <option key={index} value={index}>{day}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Start Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">End Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  required
                />
              </div>

              <div style={{
                background: '#fef3c7',
                border: '1px solid #fbbf24',
                padding: '12px',
                borderRadius: '6px',
                fontSize: '13px',
                marginBottom: '16px'
              }}>
                ℹ️ Time blocks should be at least 2.5 hours long to accommodate inspections
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingId ? 'Update' : 'Add'} Block
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CalendarManagement;
