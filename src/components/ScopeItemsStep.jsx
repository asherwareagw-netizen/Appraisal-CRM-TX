import { useState, useEffect } from 'react';

function ScopeItemsStep({ inspectionId, scopeItems, onChange }) {
  const [priceListItems, setPriceListItems] = useState([]);
  const [filteredItems, setFilteredItems] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPriceListItems();
    fetchCategories();
  }, []);

  useEffect(() => {
    filterItems();
  }, [searchTerm, selectedCategory, priceListItems]);

  const fetchPriceListItems = async () => {
    try {
      const response = await fetch('/api/price-list');
      const data = await response.json();
      setPriceListItems(data);
      setFilteredItems(data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching price list:', error);
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch('/api/price-list/categories');
      const data = await response.json();
      const uniqueCategories = [...new Set(data.map(item => item.cat))];
      setCategories(uniqueCategories);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const filterItems = () => {
    let filtered = priceListItems;

    if (selectedCategory) {
      filtered = filtered.filter(item => item.cat === selectedCategory);
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(item => 
        item.description?.toLowerCase().includes(term) ||
        item.cat?.toLowerCase().includes(term) ||
        item.sel?.toLowerCase().includes(term)
      );
    }

    setFilteredItems(filtered);
  };

  const addScopeItem = (priceListItem) => {
    const exists = scopeItems.find(item => item.price_list_item_id === priceListItem.id);
    if (exists) {
      return;
    }

    const newItem = {
      price_list_item_id: priceListItem.id,
      cat: priceListItem.cat,
      sel: priceListItem.sel,
      description: priceListItem.description,
      unit: priceListItem.unit,
      unit_cost: parseFloat(priceListItem.unit_cost),
      quantity: 1,
      notes: ''
    };

    onChange([...scopeItems, newItem]);
  };

  const removeScopeItem = (priceListItemId) => {
    onChange(scopeItems.filter(item => item.price_list_item_id !== priceListItemId));
  };

  const updateQuantity = (priceListItemId, quantity) => {
    onChange(scopeItems.map(item =>
      item.price_list_item_id === priceListItemId
        ? { ...item, quantity: parseFloat(quantity) || 0 }
        : item
    ));
  };

  const updateNotes = (priceListItemId, notes) => {
    onChange(scopeItems.map(item =>
      item.price_list_item_id === priceListItemId
        ? { ...item, notes }
        : item
    ));
  };

  const getTotalCost = () => {
    return scopeItems.reduce((sum, item) => sum + (parseFloat(item.unit_cost) * parseFloat(item.quantity)), 0);
  };

  return (
    <div>
      <h2>Scope Items</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Select items from the price list to build the repair estimate for this inspection.
      </p>

      {/* Selected Items */}
      {scopeItems.length > 0 && (
        <div style={{ marginBottom: '32px' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>Selected Items ({scopeItems.length})</h3>
          
          <div style={{ 
            background: 'var(--background)', 
            borderRadius: '8px', 
            padding: '16px',
            marginBottom: '16px'
          }}>
            {scopeItems.map(item => (
              <div 
                key={item.price_list_item_id}
                style={{
                  padding: '12px',
                  background: 'white',
                  borderRadius: '6px',
                  marginBottom: '12px',
                  border: '1px solid var(--border)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500, marginBottom: '4px' }}>
                      {item.cat} - {item.sel}
                    </div>
                    <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                      {item.description}
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary"
                    onClick={() => removeScopeItem(item.price_list_item_id)}
                    style={{ padding: '4px 12px', fontSize: '12px' }}
                  >
                    Remove
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginTop: '12px' }}>
                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Quantity</label>
                    <input
                      type="number"
                      className="form-control"
                      value={item.quantity}
                      onChange={(e) => updateQuantity(item.price_list_item_id, e.target.value)}
                      min="0"
                      step="0.01"
                      style={{ marginTop: '4px' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Unit</label>
                    <input
                      type="text"
                      className="form-control"
                      value={item.unit}
                      disabled
                      style={{ marginTop: '4px', background: 'var(--background)' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Line Total</label>
                    <input
                      type="text"
                      className="form-control"
                      value={`$${(parseFloat(item.unit_cost) * parseFloat(item.quantity)).toFixed(2)}`}
                      disabled
                      style={{ marginTop: '4px', background: 'var(--background)' }}
                    />
                  </div>
                </div>

                <div style={{ marginTop: '12px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Notes</label>
                  <textarea
                    className="form-control"
                    value={item.notes}
                    onChange={(e) => updateNotes(item.price_list_item_id, e.target.value)}
                    rows="2"
                    placeholder="Optional notes for this item..."
                    style={{ marginTop: '4px' }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{
            padding: '16px',
            background: 'var(--primary-light)',
            borderRadius: '8px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontWeight: 600
          }}>
            <span>Total Estimate:</span>
            <span style={{ fontSize: '20px' }}>${getTotalCost().toFixed(2)}</span>
          </div>
        </div>
      )}

      {/* Price List Search */}
      <div style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>Add Items from Price List</h3>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
          <div>
            <label className="form-label">Search</label>
            <input
              type="text"
              className="form-control"
              placeholder="Search by description, category, or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">Category</label>
            <select
              className="form-control"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading price list...
          </div>
        ) : (
          <div style={{
            maxHeight: '400px',
            overflowY: 'auto',
            border: '1px solid var(--border)',
            borderRadius: '8px'
          }}>
            {filteredItems.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                No items found
              </div>
            ) : (
              filteredItems.map(item => {
                const isAdded = scopeItems.some(si => si.price_list_item_id === item.id);
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: isAdded ? 'var(--background)' : 'white'
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 500, marginBottom: '4px' }}>
                        {item.cat} - {item.sel}
                      </div>
                      <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        {item.description}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        ${parseFloat(item.unit_cost).toFixed(2)} per {item.unit}
                      </div>
                    </div>
                    <button
                      className="btn btn-primary"
                      onClick={() => addScopeItem(item)}
                      disabled={isAdded}
                      style={{ padding: '6px 16px', fontSize: '14px' }}
                    >
                      {isAdded ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {scopeItems.length === 0 && (
        <div style={{
          padding: '24px',
          background: 'var(--background)',
          borderRadius: '8px',
          textAlign: 'center',
          color: 'var(--text-secondary)'
        }}>
          No scope items selected yet. Add items from the price list above to build the estimate.
        </div>
      )}
    </div>
  );
}

export default ScopeItemsStep;
