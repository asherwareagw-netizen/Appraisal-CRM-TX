import { useState, useEffect } from 'react';

function SmartScopeBuilder({ inspectionData, scopeItems, onChange }) {
  const [priceListByCategory, setPriceListByCategory] = useState({});
  const [loading, setLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState({});

  useEffect(() => {
    fetchPriceList();
  }, []);

  const fetchPriceList = async () => {
    try {
      const response = await fetch('/api/price-list');
      const data = await response.json();
      
      // Group by category
      const grouped = data.reduce((acc, item) => {
        const cat = item.cat || 'OTHER';
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
      }, {});
      
      setPriceListByCategory(grouped);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching price list:', error);
      setLoading(false);
    }
  };

  // Determine which categories to show based on inspection damage
  const getRelevantCategories = () => {
    const categories = [];

    // Roofing - if roof damage was marked
    if (inspectionData.roofDamage) {
      categories.push({
        key: 'RFG',
        title: 'Roofing',
        description: 'Shingles, underlayment, and roof components'
      });
    }

    // Check elevations for damage
    const elevations = inspectionData.elevations || {};
    const hasElevationDamage = Object.values(elevations).some(elev => elev.hasDamage);
    
    if (hasElevationDamage) {
      // Check what types of damage
      const allDamageCategories = Object.values(elevations)
        .filter(elev => elev.hasDamage)
        .flatMap(elev => elev.damageCategories || []);
      
      if (allDamageCategories.includes('siding')) {
        categories.push({
          key: 'SFG',
          title: 'Siding & Gutters',
          description: 'Siding, soffit, fascia, gutters, and downspouts'
        });
      }
      
      if (allDamageCategories.includes('windows') || allDamageCategories.includes('screens')) {
        categories.push({
          key: 'WDR',
          title: 'Windows & Doors',
          description: 'Windows, screens, doors, and related components'
        });
      }
    }

    // Fencing
    if (inspectionData.fencePresent && inspectionData.fencing?.damage) {
      categories.push({
        key: 'SFG',
        title: 'Fencing',
        description: 'Fence panels, posts, gates, and hardware'
      });
    }

    // Painting - if any damage was marked
    if (hasElevationDamage || inspectionData.roofDamage) {
      categories.push({
        key: 'PNT',
        title: 'Painting',
        description: 'Paint and finishing work'
      });
    }

    return categories;
  };

  const toggleSection = (categoryKey) => {
    setExpandedSections(prev => ({
      ...prev,
      [categoryKey]: !prev[categoryKey]
    }));
  };

  const addOrUpdateItem = (priceListItem, quantity = 1) => {
    const existingIndex = scopeItems.findIndex(
      item => item.price_list_item_id === priceListItem.id
    );

    if (existingIndex >= 0) {
      // Update existing item
      const updated = scopeItems.map((item, idx) =>
        idx === existingIndex
          ? { ...item, quantity: parseFloat(quantity) || 0 }
          : item
      );
      onChange(updated);
    } else {
      // Add new item
      const newItem = {
        price_list_item_id: priceListItem.id,
        cat: priceListItem.cat,
        sel: priceListItem.sel,
        description: priceListItem.description,
        unit: priceListItem.unit,
        unit_cost: parseFloat(priceListItem.unit_cost),
        quantity: parseFloat(quantity) || 1,
        notes: ''
      };
      onChange([...scopeItems, newItem]);
    }
  };

  const removeItem = (priceListItemId) => {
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

  const isItemSelected = (priceListItemId) => {
    return scopeItems.some(item => item.price_list_item_id === priceListItemId);
  };

  const getSelectedItem = (priceListItemId) => {
    return scopeItems.find(item => item.price_list_item_id === priceListItemId);
  };

  const getTotalCost = () => {
    return scopeItems.reduce((sum, item) => 
      sum + (parseFloat(item.unit_cost) * parseFloat(item.quantity)), 0
    );
  };

  const relevantCategories = getRelevantCategories();

  if (loading) {
    return <div>Loading price list...</div>;
  }

  if (relevantCategories.length === 0) {
    return (
      <div style={{ 
        background: 'var(--background)', 
        borderRadius: '8px', 
        padding: '24px',
        textAlign: 'center' 
      }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '8px' }}>
          No damage was marked in this inspection.
        </p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          If you need to add scope items, go back and mark damage areas, or skip this step if no repairs are needed.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h2>Build Repair Scope</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Based on the damage you marked, select repair items and quantities. Only relevant categories are shown.
      </p>

      {/* Summary of Selected Items */}
      {scopeItems.length > 0 && (
        <div style={{ 
          background: 'var(--success-bg)', 
          border: '1px solid var(--success)',
          borderRadius: '8px', 
          padding: '16px',
          marginBottom: '24px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>{scopeItems.length}</strong> items selected
            </div>
            <div style={{ fontSize: '18px', fontWeight: 'bold' }}>
              Estimated Total: ${getTotalCost().toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Category Sections */}
      {relevantCategories.map(category => {
        const items = priceListByCategory[category.key] || [];
        const isExpanded = expandedSections[category.key];

        return (
          <div key={category.key} style={{ marginBottom: '16px' }}>
            <div
              onClick={() => toggleSection(category.key)}
              style={{
                background: 'var(--background)',
                borderRadius: '8px',
                padding: '16px',
                cursor: 'pointer',
                border: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '16px' }}>{category.title}</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
                  {category.description}
                </p>
              </div>
              <div style={{ fontSize: '20px', color: 'var(--text-secondary)' }}>
                {isExpanded ? '−' : '+'}
              </div>
            </div>

            {isExpanded && (
              <div style={{ 
                background: 'var(--surface)', 
                borderRadius: '0 0 8px 8px',
                padding: '16px',
                borderLeft: '1px solid var(--border)',
                borderRight: '1px solid var(--border)',
                borderBottom: '1px solid var(--border)'
              }}>
                {items.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)' }}>No items available in this category.</p>
                ) : (
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {items.map(item => {
                      const selected = isItemSelected(item.id);
                      const selectedItem = getSelectedItem(item.id);

                      return (
                        <div
                          key={item.id}
                          style={{
                            background: selected ? 'var(--primary-bg)' : 'white',
                            border: selected ? '2px solid var(--primary)' : '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '12px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, minWidth: '200px' }}>
                              <div style={{ fontWeight: 500, marginBottom: '4px' }}>
                                {item.cat}-{item.sel}: {item.description}
                              </div>
                              <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                                ${parseFloat(item.unit_cost).toFixed(2)} per {item.unit}
                              </div>
                            </div>

                            {selected ? (
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <input
                                  type="number"
                                  value={selectedItem.quantity}
                                  onChange={(e) => updateQuantity(item.id, e.target.value)}
                                  min="0"
                                  step="0.01"
                                  style={{
                                    width: '80px',
                                    padding: '6px 8px',
                                    border: '1px solid var(--border)',
                                    borderRadius: '4px'
                                  }}
                                />
                                <span style={{ fontSize: '14px', color: 'var(--text-secondary)', minWidth: '30px' }}>
                                  {item.unit}
                                </span>
                                <button
                                  onClick={() => removeItem(item.id)}
                                  style={{
                                    padding: '6px 12px',
                                    background: 'var(--danger)',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '14px'
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => addOrUpdateItem(item, 1)}
                                style={{
                                  padding: '6px 16px',
                                  background: 'var(--primary)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '14px',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                + Add
                              </button>
                            )}
                          </div>

                          {selected && (
                            <div style={{ marginTop: '8px' }}>
                              <input
                                type="text"
                                placeholder="Add notes (optional)"
                                value={selectedItem.notes || ''}
                                onChange={(e) => updateNotes(item.id, e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '6px 8px',
                                  border: '1px solid var(--border)',
                                  borderRadius: '4px',
                                  fontSize: '14px'
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {scopeItems.length === 0 && (
        <div style={{ 
          background: 'var(--warning-bg)', 
          border: '1px solid var(--warning)',
          borderRadius: '8px', 
          padding: '16px',
          marginTop: '24px'
        }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            💡 Click the + button next to categories to expand them and add repair items.
          </p>
        </div>
      )}
    </div>
  );
}

export default SmartScopeBuilder;
