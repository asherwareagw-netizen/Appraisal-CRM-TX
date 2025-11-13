// Roof estimation mapping configuration
// Maps inspection questionnaire answers to price list items

export const ROOF_SHINGLE_MAPPING = {
  '3-tab': {
    withFelt: {
      cat: 'RFG',
      sel: '240',
      description: '3 tab - 25 yr. - composition shingle roofing - incl. felt',
      unit: 'SQ'
    },
    withoutFelt: {
      cat: 'RFG',
      sel: '240S',
      description: '3 tab - 25 yr. - comp. shingle roofing - w/out felt',
      unit: 'SQ'
    }
  },
  'laminated': {
    withFelt: {
      cat: 'RFG',
      sel: '300',
      description: 'Laminated - comp. shingle rfg. - w/ felt',
      unit: 'SQ'
    },
    withoutFelt: {
      cat: 'RFG',
      sel: '300S',
      description: 'Laminated - comp. shingle rfg. - w/out felt',
      unit: 'SQ'
    }
  },
  'high-grade': {
    withFelt: {
      cat: 'RFG',
      sel: '400',
      description: 'Laminated - High grade - comp. shingle rfg. - w/ felt',
      unit: 'SQ'
    },
    withoutFelt: {
      cat: 'RFG',
      sel: '400S',
      description: 'Laminated - High grd - comp. shingle rfg. - w/out felt',
      unit: 'SQ'
    }
  },
  'impact-resistant': {
    withFelt: {
      cat: 'RFG',
      sel: '400I',
      description: 'Laminated - High grd - impact resist shingle - w/ felt',
      unit: 'SQ'
    },
    withoutFelt: {
      cat: 'RFG',
      sel: '400IS',
      description: 'Laminated - High grd - impact resist shingle - w/out felt',
      unit: 'SQ'
    }
  }
};

/**
 * Get the appropriate shingle item based on inspection answers
 */
export function getRoofShingleItem(shingleGrade, includeUnderlayment) {
  const gradeMapping = ROOF_SHINGLE_MAPPING[shingleGrade];
  if (!gradeMapping) {
    return null;
  }
  
  return includeUnderlayment ? gradeMapping.withFelt : gradeMapping.withoutFelt;
}

/**
 * Generate roof scope items from inspection data
 * Returns array of scope items to be inserted
 */
export function generateRoofScopeItems(inspectionData) {
  const scopeItems = [];
  
  // Only generate if there's roof damage
  if (!inspectionData.roofDamage) {
    return scopeItems;
  }
  
  const damageDetails = inspectionData.roofDamageDetails || {};
  const { roofSquares, shingleGrade, includeUnderlayment } = damageDetails;
  
  // Validate required fields
  if (!roofSquares || !shingleGrade) {
    return scopeItems;
  }
  
  // Get the shingle item
  const shingleItem = getRoofShingleItem(shingleGrade, includeUnderlayment);
  if (shingleItem) {
    scopeItems.push({
      cat: shingleItem.cat,
      sel: shingleItem.sel,
      description: shingleItem.description,
      unit: shingleItem.unit,
      quantity: parseFloat(roofSquares),
      notes: 'Auto-generated from roof inspection',
      source: 'auto'
    });
  }
  
  return scopeItems;
}
