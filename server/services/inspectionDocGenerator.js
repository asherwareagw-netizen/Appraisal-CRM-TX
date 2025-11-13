import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function generateInspectionDocument(inspectionId, clientConnection = null) {
  const client = clientConnection || pool;
  
  try {
    const result = await client.query(`
      SELECT i.*, 
             a.property_address, 
             c.claim_number,
             CONCAT(c.first_name, ' ', c.last_name) as client_name
      FROM inspections i
      JOIN appraisals a ON i.appraisal_id = a.id
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE i.id = $1
    `, [inspectionId]);
    
    if (result.rows.length === 0) {
      throw new Error('Inspection not found');
    }
    
    const inspection = result.rows[0];
    const data = inspection.inspection_data || {};
    
    // Build document content (plain text format for now)
    const content = buildInspectionContent(inspection, data);
    
    // Save as text file (we'll create a proper Word template later)
    const uploadsDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    
    const filename = `inspection-${inspectionId}-${Date.now()}.docx`;
    const filepath = path.join(uploadsDir, filename);
    
    // For now, create a simple text-based document
    // You can replace this with a proper template later
    const doc = createDocxFromContent(content);
    fs.writeFileSync(filepath, doc);
    
    // Get file size
    const stats = fs.statSync(filepath);
    
    // Store file reference in database
    await client.query(`
      INSERT INTO appraisal_files (appraisal_id, file_name, original_name, file_path, file_size, mime_type, uploaded_by, organization_id)
      SELECT $1, $2, $3, $4, $5, $6, $7, a.organization_id
      FROM appraisals a
      WHERE a.id = $1
    `, [
      inspection.appraisal_id,
      filename,
      `Inspection Report ${inspectionId}.docx`,
      filepath,
      stats.size,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      inspection.inspector_name || 'System'
    ]);
    
    return {
      filename,
      filepath,
      success: true
    };
  } catch (error) {
    console.error('Error generating inspection document:', error);
    throw error;
  }
}

function buildInspectionContent(inspection, data) {
  let content = '';
  
  // Header
  content += 'RESIDENTIAL EXTERIOR INSPECTION REPORT\n';
  content += '='.repeat(60) + '\n\n';
  
  // Claim & Property Info
  content += 'CLAIM & PROPERTY INFORMATION\n';
  content += '-'.repeat(60) + '\n';
  content += `Claim Number: ${data.claimInfo?.claimNumber || 'N/A'}\n`;
  content += `Policyholder Name: ${data.claimInfo?.policyholderName || 'N/A'}\n`;
  content += `Address: ${data.claimInfo?.address || 'N/A'}\n`;
  content += `Inspector Name: ${data.claimInfo?.inspectorName || 'N/A'}\n`;
  content += `Date of Inspection: ${data.claimInfo?.dateOfInspection || 'N/A'}\n`;
  content += `Weather Conditions: ${data.claimInfo?.weatherConditions || 'N/A'}\n`;
  content += `Access Issues / Safety Notes: ${data.claimInfo?.accessIssues || 'None'}\n`;
  content += '\n';
  
  // Roof System
  content += 'ROOF SYSTEM\n';
  content += '-'.repeat(60) + '\n';
  const roof = data.roofSystem || {};
  content += `Roof Type: ${roof.roofType || 'N/A'}\n`;
  content += `Shingle Brand/Profile: ${roof.shingleBrand || 'N/A'}\n`;
  content += `Estimated Age: ${roof.estimatedAge || 'N/A'} years\n`;
  content += `Roof Pitch: ${roof.pitch || 'N/A'}\n`;
  content += `Layers of Shingles: ${roof.layers || 'N/A'}\n`;
  content += `Underlayment Type: ${roof.underlayment || 'N/A'}\n`;
  content += `Decking Thickness: ${roof.deckingThickness || 'N/A'}\n`;
  content += `Decking Condition Notes: ${roof.deckingNotes || 'N/A'}\n`;
  content += `\nRoof Damage Present: ${data.roofDamage ? 'YES' : 'NO'}\n`;
  
  if (data.roofDamage) {
    const damage = data.roofDamageDetails || {};
    content += '\nRoof Damage Details:\n';
    if (damage.hail) content += '  • Hail damage\n';
    if (damage.wind) content += '  • Wind damage\n';
    if (damage.missingShingles) content += '  • Missing shingles\n';
    if (damage.creasedTabs) content += '  • Creased tabs\n';
    if (damage.blisters) content += '  • Blisters\n';
    if (damage.granuleLoss) content += '  • Granule loss\n';
    if (damage.treeImpact) content += '  • Tree impact\n';
    if (damage.stormOpening) content += '  • Storm-created opening\n';
    if (damage.notes) content += `\nOther Damage Notes: ${damage.notes}\n`;
  }
  
  // Ridge/Valley/Edge
  const ridge = data.ridgeValleyEdge || {};
  content += `\nRidge Cap Type: ${ridge.ridgeCapType || 'N/A'}\n`;
  content += `Valley Metal Present: ${ridge.valleyMetal || 'N/A'}\n`;
  content += `Drip Edge Present: ${ridge.dripEdge || 'N/A'}\n`;
  if (ridge.dripEdge === 'yes') {
    content += `Drip Edge Painted: ${ridge.dripEdgePainted || 'N/A'}\n`;
  }
  content += '\n';
  
  // Elevations
  content += 'ELEVATIONS\n';
  content += '-'.repeat(60) + '\n';
  const elevations = data.elevations || {};
  ['front', 'right', 'rear', 'left'].forEach(side => {
    const elev = elevations[side] || {};
    content += `\n${side.toUpperCase()} ELEVATION:\n`;
    content += `Damage Present: ${elev.hasDamage ? 'YES' : 'NO'}\n`;
    
    if (elev.hasDamage && elev.damageCategories && elev.damageCategories.length > 0) {
      content += `Damage Categories: ${elev.damageCategories.join(', ')}\n`;
      
      const details = elev.details || {};
      if (details.sidingType) content += `  Siding Type: ${details.sidingType}\n`;
      if (details.sidingDamageType) content += `  Siding Damage: ${details.sidingDamageType}\n`;
      if (details.sidingNotes) content += `  Siding Notes: ${details.sidingNotes}\n`;
      if (details.regularScreens) content += `  Regular Screens Damaged: ${details.regularScreens}\n`;
      if (details.solarScreens) content += `  Solar Screens Damaged: ${details.solarScreens}\n`;
      if (details.windowDamageType) content += `  Window Damage: ${details.windowDamageType}\n`;
      if (details.windowNotes) content += `  Window Notes: ${details.windowNotes}\n`;
      if (details.gutterDamageType) content += `  Gutter Damage: ${details.gutterDamageType}\n`;
      if (details.gutterNotes) content += `  Gutter Notes: ${details.gutterNotes}\n`;
      if (details.downspoutsCount) content += `  Damaged Downspouts: ${details.downspoutsCount}\n`;
      if (details.downspoutNotes) content += `  Downspout Notes: ${details.downspoutNotes}\n`;
    }
  });
  content += '\n';
  
  // Roof Protrusions
  content += 'ROOF PROTRUSIONS / VENTS\n';
  content += '-'.repeat(60) + '\n';
  const protrusions = data.roofProtrusions || {};
  content += `Turtle Vents: ${protrusions.turtleVents || '0'}\n`;
  content += `Whirlybirds: ${protrusions.whirlybirds || '0'}\n`;
  content += `Ridge Vent Present: ${protrusions.ridgeVent || 'N/A'}\n`;
  content += `Rain Stacks: ${protrusions.rainStacks || '0'}\n`;
  content += `Pipe Jacks: ${protrusions.pipeJacks || '0'}\n`;
  content += `Dryer/Exhaust Vents: ${protrusions.dryerVents || '0'}\n`;
  content += `Furnace Vent: ${protrusions.furnaceVent || '0'}\n`;
  content += `Range Hood Vent: ${protrusions.rangeHoodVent || '0'}\n`;
  if (protrusions.chimney) content += `Chimney: ${protrusions.chimney}\n`;
  if (protrusions.satelliteDish) {
    content += `Satellite Dish: ${JSON.stringify(protrusions.satelliteDish)}\n`;
  }
  content += '\n';
  
  // Siding & Walls
  content += 'SIDING & WALL SYSTEMS\n';
  content += '-'.repeat(60) + '\n';
  const siding = data.sidingWalls || {};
  content += `Material: ${siding.material || 'N/A'}\n`;
  content += `Damage Type: ${siding.damageType || 'N/A'}\n`;
  content += `Trim Condition: ${siding.trimCondition || 'N/A'}\n`;
  content += `Notes: ${siding.notes || 'N/A'}\n`;
  content += '\n';
  
  // Windows & Doors
  content += 'WINDOWS & DOORS\n';
  content += '-'.repeat(60) + '\n';
  const windows = data.windowsDoors || {};
  content += `Window Material: ${windows.windowMaterial || 'N/A'}\n`;
  content += `Pane Type: ${windows.paneType || 'N/A'}\n`;
  content += `Window Issues: ${windows.windowIssues || 'None'}\n`;
  content += `Door Type: ${windows.doorType || 'N/A'}\n`;
  content += `Door Notes: ${windows.doorNotes || 'N/A'}\n`;
  content += '\n';
  
  // Fencing
  content += 'FENCING\n';
  content += '-'.repeat(60) + '\n';
  content += `Fence Present: ${data.fencePresent ? 'YES' : 'NO'}\n`;
  
  if (data.fencePresent) {
    const fence = data.fencing || {};
    content += `Type: ${fence.type || 'N/A'}\n`;
    content += `Height: ${fence.height || 'N/A'} ft\n`;
    content += `Stain/Paint Present: ${fence.stainPaintPresent || 'N/A'}\n`;
    content += `Needs Stain/Paint: ${fence.needsStainPaint || 'N/A'}\n`;
    content += `Sides: ${fence.sides || 'N/A'}\n`;
    
    const sections = data.fenceSections || [];
    if (sections.length > 0) {
      content += '\nFence Sections:\n';
      sections.forEach((section, index) => {
        content += `  Section ${index + 1}: ${section.length} ft\n`;
      });
      const total = sections.reduce((sum, s) => sum + (parseFloat(s.length) || 0), 0);
      content += `Total Length: ${total} ft\n`;
    }
    
    if (fence.damage) {
      content += '\nFence Damage:\n';
      Object.entries(fence.damage).forEach(([key, value]) => {
        if (value) content += `  • ${key}\n`;
      });
    }
    if (fence.notes) content += `\nFence Notes: ${fence.notes}\n`;
  }
  content += '\n';
  
  // Exterior Structures
  content += 'EXTERIOR STRUCTURES\n';
  content += '-'.repeat(60) + '\n';
  const structures = data.exteriorStructures || {};
  if (structures.shed) content += `Shed: ${structures.shed}\n`;
  if (structures.detachedGarage) content += `Detached Garage: ${structures.detachedGarage}\n`;
  if (structures.pergola) content += `Pergola/Patio Cover: ${structures.pergola}\n`;
  if (structures.carport) content += `Carport: ${structures.carport}\n`;
  if (structures.mailbox) content += `Mailbox: ${structures.mailbox}\n`;
  content += `AC Fins Bent: ${structures.acFinsBent || 'N/A'}\n`;
  content += `Generator Present: ${structures.generatorPresent || 'N/A'}\n`;
  if (structures.otherStructures) content += `Other Structures: ${structures.otherStructures}\n`;
  content += '\n';
  
  // Miscellaneous
  content += 'MISCELLANEOUS ITEMS\n';
  content += '-'.repeat(60) + '\n';
  const misc = data.miscellaneous || {};
  if (misc.skylights) content += `Skylights: ${misc.skylights}\n`;
  if (misc.solarPanels) content += `Solar Panels: ${misc.solarPanels}\n`;
  if (misc.exteriorLights) content += `Exterior Lights: ${misc.exteriorLights}\n`;
  if (misc.deckPatio) content += `Deck/Patio: ${misc.deckPatio}\n`;
  if (misc.retainingWalls) content += `Retaining Walls: ${misc.retainingWalls}\n`;
  if (misc.sprinklerHeads) content += `Sprinkler Heads: ${misc.sprinklerHeads}\n`;
  if (misc.playgroundEquipment) content += `Playground Equipment: ${misc.playgroundEquipment}\n`;
  if (misc.trampoline) content += `Trampoline: ${misc.trampoline}\n`;
  if (misc.notes) content += `Notes: ${misc.notes}\n`;
  content += '\n';
  
  // Hazards/Access
  content += 'HAZARDS / ACCESS LIMITATIONS\n';
  content += '-'.repeat(60) + '\n';
  const hazards = data.hazards || {};
  if (hazards.steepRoof) content += '• Steep roof\n';
  if (hazards.secondStoryLimitation) content += '• Second-story limitation\n';
  if (hazards.treeOverhang) content += '• Tree overhang\n';
  if (hazards.electricalHazards) content += '• Electrical hazards\n';
  if (hazards.animalsPresent) content += '• Animals present\n';
  if (hazards.areasNotAccessed) content += `\nAreas Not Accessed: ${hazards.areasNotAccessed}\n`;
  content += '\n';
  
  // Final Notes
  content += 'FINAL NOTES\n';
  content += '-'.repeat(60) + '\n';
  const finalNotes = data.finalNotes || {};
  if (finalNotes.additionalNotes) content += `Additional Notes: ${finalNotes.additionalNotes}\n`;
  if (finalNotes.specialAttention) content += `Special Attention: ${finalNotes.specialAttention}\n`;
  content += `Photos Taken: ${finalNotes.photosTaken || 'N/A'}\n`;
  content += '\n';
  
  content += '='.repeat(60) + '\n';
  content += `Report Generated: ${new Date().toLocaleString()}\n`;
  
  return content;
}

function createDocxFromContent(content) {
  // Create a minimal valid DOCX file
  // This is a simple implementation - for better formatting, use a proper template
  const textBuffer = Buffer.from(content, 'utf-8');
  
  // For now, create a simple text-based document
  // You can enhance this later with proper DOCX formatting using docxtemplater
  const zip = new PizZip();
  
  // Add required DOCX structure
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  
  // Convert plain text to Word XML paragraphs
  const paragraphs = content.split('\n').map(line => {
    const escapedLine = line
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<w:p><w:r><w:t xml:space="preserve">${escapedLine}</w:t></w:r></w:p>`;
  }).join('');
  
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs}
  </w:body>
</w:document>`);
  
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}
