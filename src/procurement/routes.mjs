const qtyMilli=v=>{const s=String(v);if(!/^\d+(?:\.\d{1,3})?$/.test(s))return null;const [w,f='']=s.split('.');return BigInt(w)*1000n+BigInt((f+'000').slice(0,3));};
const validDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v;};
const profileShape=r=>({id:r.id,farmerId:r.farmer_id,farmName:r.farm_name,farmType:r.farm_type,village:r.village,taluk:r.taluk,district:r.district,state:r.state,postalCode:r.postal_code,farmArea:r.farm_area===null?null:String(r.farm_area),farmAreaUnit:r.farm_area_unit,verificationStatus:r.verification_status,verificationNote:r.verification_note,verifiedAt:r.verified_at,createdAt:r.created_at,updatedAt:r.updated_at});
const poShape=r=>({id:r.id,poNumber:r.po_number,farmerId:r.farmer_id,farmerName:r.farmer_name??null,status:r.status,expectedDeliveryDate:r.expected_delivery_date instanceof Date?r.expected_delivery_date.toISOString().slice(0,10):String(r.expected_delivery_date).slice(0,10),responseNote:r.response_note,createdAt:r.created_at,items:r.items??[]});
export async function handleFarmerProcurementRoutes(ctx){
 const {req,res,cid,path,method,auth,db,bodyJson,transaction,audit,send,fail,requireRole,uuid}=ctx;
 if(path==='/api/v1/farmers/me/profile'&&(method==='GET'||method==='PUT')){
  requireRole(auth,'farmer');
  if(method==='GET'){const q=await db.query('SELECT * FROM farmer_profiles WHERE tenant_id=$1 AND farmer_id=$2',[auth.tenantId,auth.userId]);return send(res,q.rowCount?profileShape(q.rows[0]):null,cid),true;}
  const b=await bodyJson(req);if(typeof b.farmName!=='string'||b.farmName.trim().length<2||b.farmName.trim().length>160||!['INDIVIDUAL','FPO','COOPERATIVE','COMPANY'].includes(b.farmType??'INDIVIDUAL')||typeof b.village!=='string'||b.village.trim().length<2||typeof b.district!=='string'||b.district.trim().length<2||typeof b.state!=='string'||b.state.trim().length<2||typeof b.postalCode!=='string'||!/^\d{6}$/.test(b.postalCode)||(b.farmArea!==undefined&&b.farmArea!==null&&(!Number.isFinite(Number(b.farmArea))||Number(b.farmArea)<=0))||!['ACRE','HECTARE'].includes(b.farmAreaUnit??'ACRE'))fail(422,'FARMER_PROFILE_VALIDATION','Provide a farm name, type, village, district, state and valid six-digit PIN code.');
  const r=await transaction(async c=>{const q=await c.query(`INSERT INTO farmer_profiles(tenant_id,farmer_id,farm_name,farm_type,village,taluk,district,state,postal_code,farm_area,farm_area_unit,verification_status)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'PENDING')
   ON CONFLICT(tenant_id,farmer_id) DO UPDATE SET farm_name=EXCLUDED.farm_name,farm_type=EXCLUDED.farm_type,village=EXCLUDED.village,taluk=EXCLUDED.taluk,district=EXCLUDED.district,state=EXCLUDED.state,postal_code=EXCLUDED.postal_code,farm_area=EXCLUDED.farm_area,farm_area_unit=EXCLUDED.farm_area_unit,verification_status='PENDING',verification_note=NULL,verified_by=NULL,verified_at=NULL,updated_at=now() RETURNING *`,[auth.tenantId,auth.userId,b.farmName.trim(),b.farmType??'INDIVIDUAL',b.village.trim(),b.taluk?.trim()||null,b.district.trim(),b.state.trim(),b.postalCode, b.farmArea??null,b.farmAreaUnit??'ACRE']);await audit(c,auth,cid,'farmer_profile.submitted','farmer_profile',q.rows[0].id);return q.rows[0];});return send(res,profileShape(r),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/farmer-profiles'){
  requireRole(auth,'admin');const q=await db.query('SELECT fp.*,u.display_name AS farmer_name,u.phone FROM farmer_profiles fp JOIN users u ON u.id=fp.farmer_id WHERE fp.tenant_id=$1 ORDER BY fp.created_at DESC LIMIT 200',[auth.tenantId]);return send(res,q.rows.map(x=>({...profileShape(x),farmerName:x.farmer_name,phone:x.phone})),cid),true;
 }
 const profileDecision=path.match(/^\/api\/v1\/admin\/farmer-profiles\/([0-9a-f-]+)\/decision$/i);
 if(method==='POST'&&profileDecision){
  requireRole(auth,'admin');if(!uuid.test(profileDecision[1]))fail(404,'FARMER_PROFILE_NOT_FOUND','Farmer profile was not found.');const b=await bodyJson(req);if(!['approve','reject','suspend'].includes(b.decision)||typeof b.reason!=='string'||b.reason.trim().length<3)fail(422,'FARMER_DECISION_INVALID','Choose a valid decision and provide a review reason.');
  const next={approve:'APPROVED',reject:'REJECTED',suspend:'SUSPENDED'}[b.decision];
  const r=await transaction(async c=>{const q=await c.query('SELECT * FROM farmer_profiles WHERE farmer_id=$1 AND tenant_id=$2 FOR UPDATE',[profileDecision[1],auth.tenantId]);if(!q.rowCount)fail(404,'FARMER_PROFILE_NOT_FOUND','Farmer profile was not found.');if(q.rows[0].farmer_id===auth.userId)fail(403,'MAKER_CHECKER_REQUIRED','A farmer cannot review their own profile.');const u=await c.query('UPDATE farmer_profiles SET verification_status=$1,verification_note=$2,verified_by=$3,verified_at=now(),updated_at=now() WHERE id=$4 RETURNING *',[next,b.reason.trim(),auth.userId,q.rows[0].id]);await audit(c,auth,cid,'farmer_profile.'+b.decision,'farmer_profile',q.rows[0].id,{reason:b.reason.trim()});return u.rows[0];});return send(res,profileShape(r),cid),true;
 }

 if(path==='/api/v1/farmers/me/compliance-documents'&&method==='GET'){
  requireRole(auth,'farmer');
  const q=await db.query("SELECT id,document_type,storage_object_id,file_name,content_type,size_bytes,expires_on,status,review_note,submitted_at,reviewed_at,created_at,updated_at,CASE WHEN status='APPROVED' AND expires_on IS NOT NULL AND expires_on<current_date THEN 'EXPIRED' ELSE status END AS effective_status FROM farmer_compliance_documents WHERE tenant_id=$1 AND farmer_id=$2 ORDER BY created_at DESC LIMIT 100",[auth.tenantId,auth.userId]);
  return send(res,q.rows.map(x=>({id:x.id,documentType:x.document_type,storageObjectId:x.storage_object_id,fileName:x.file_name,contentType:x.content_type,sizeBytes:x.size_bytes,expiresOn:x.expires_on?String(x.expires_on).slice(0,10):null,status:x.effective_status,reviewNote:x.review_note,submittedAt:x.submitted_at,reviewedAt:x.reviewed_at,createdAt:x.created_at,updatedAt:x.updated_at})),cid),true;
 }
 if(path==='/api/v1/farmers/me/compliance-documents'&&method==='POST'){
  requireRole(auth,'farmer');const b=await bodyJson(req);
  const types=['LAND_RECORD','FARM_REGISTRATION','FPO_REGISTRATION','BANK_PROOF','TAX_REGISTRATION','OTHER'];
  const mime=['application/pdf','image/jpeg','image/png'];
  if(!types.includes(b.documentType)||!uuid.test(b.storageObjectId)||typeof b.fileName!=='string'||b.fileName.trim().length<1||b.fileName.trim().length>160||!mime.includes(b.contentType)||!Number.isSafeInteger(b.sizeBytes)||b.sizeBytes<1||b.sizeBytes>10485760||(b.expiresOn!==undefined&&b.expiresOn!==null&&!validDate(b.expiresOn))||(b.notes!==undefined&&(typeof b.notes!=='string'||b.notes.length>500)))fail(422,'FARMER_DOCUMENT_VALIDATION','Provide a supported document type, private storage object ID, file name, PDF/JPEG/PNG type and a file size up to 10 MB.');
  if(b.expiresOn&&b.expiresOn<new Date().toISOString().slice(0,10))fail(422,'FARMER_DOCUMENT_EXPIRY_INVALID','Document expiry date cannot be in the past.');
  const r=await transaction(async c=>{
   const profile=await c.query('SELECT id,verification_status FROM farmer_profiles WHERE tenant_id=$1 AND farmer_id=$2 FOR UPDATE',[auth.tenantId,auth.userId]);
   if(!profile.rowCount)fail(409,'FARMER_PROFILE_REQUIRED','Submit your farm profile before adding compliance documents.');
   if(profile.rows[0].verification_status==='SUSPENDED')fail(409,'FARMER_PROFILE_SUSPENDED','A suspended farmer profile cannot submit compliance documents.');
   const stored=await c.query("SELECT id,file_name,content_type,size_bytes,scan_status,consumed_at FROM private_storage_objects WHERE tenant_id=$1 AND owner_id=$2 AND id=$3 FOR UPDATE",[auth.tenantId,auth.userId,b.storageObjectId]);
   if(!stored.rowCount||stored.rows[0].scan_status!=='CLEAN'||stored.rows[0].consumed_at!==null||stored.rows[0].file_name!==b.fileName.trim()||stored.rows[0].content_type!==b.contentType||Number(stored.rows[0].size_bytes)!==b.sizeBytes)fail(409,'FARMER_DOCUMENT_UPLOAD_NOT_VERIFIED','The private upload must exist, match the submitted file metadata and pass malware scanning before submission.');
   const q=await c.query("INSERT INTO farmer_compliance_documents(tenant_id,farmer_id,farmer_profile_id,document_type,storage_object_id,file_name,content_type,size_bytes,expires_on,notes,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'PENDING') RETURNING *",[auth.tenantId,auth.userId,profile.rows[0].id,b.documentType,b.storageObjectId,b.fileName.trim(),b.contentType,b.sizeBytes,b.expiresOn??null,b.notes?.trim()||null]);
   await c.query('UPDATE private_storage_objects SET consumed_at=now() WHERE tenant_id=$1 AND owner_id=$2 AND id=$3 AND consumed_at IS NULL',[auth.tenantId,auth.userId,b.storageObjectId]);
   await c.query("INSERT INTO farmer_compliance_document_events(tenant_id,document_id,actor_id,event_type,reason) VALUES($1,$2,$3,'SUBMITTED',$4)",[auth.tenantId,q.rows[0].id,auth.userId,b.notes?.trim()||'Document submitted for verification']);
   await audit(c,auth,cid,'farmer_compliance_document.submitted','farmer_compliance_document',q.rows[0].id,{documentType:b.documentType});
   return q.rows[0];
  });
  return send(res,{id:r.id,documentType:r.document_type,storageObjectId:r.storage_object_id,fileName:r.file_name,contentType:r.content_type,sizeBytes:r.size_bytes,expiresOn:r.expires_on?String(r.expires_on).slice(0,10):null,status:r.status,submittedAt:r.submitted_at},cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/farmer-compliance-documents'){
  requireRole(auth,'admin');
  const q=await db.query("SELECT d.*,u.display_name AS farmer_name,CASE WHEN d.status='APPROVED' AND d.expires_on IS NOT NULL AND d.expires_on<current_date THEN 'EXPIRED' ELSE d.status END AS effective_status FROM farmer_compliance_documents d JOIN users u ON u.id=d.farmer_id WHERE d.tenant_id=$1 ORDER BY CASE WHEN d.status='PENDING' THEN 0 ELSE 1 END,d.created_at DESC LIMIT 200",[auth.tenantId]);
  return send(res,q.rows.map(x=>({id:x.id,farmerId:x.farmer_id,farmerName:x.farmer_name,documentType:x.document_type,fileName:x.file_name,contentType:x.content_type,sizeBytes:x.size_bytes,expiresOn:x.expires_on?String(x.expires_on).slice(0,10):null,status:x.effective_status,reviewNote:x.review_note,submittedAt:x.submitted_at,reviewedAt:x.reviewed_at,createdAt:x.created_at})),cid),true;
 }
 const documentDecision=path.match(/^\/api\/v1\/admin\/farmer-compliance-documents\/([0-9a-f-]+)\/decision$/i);
 if(method==='POST'&&documentDecision){
  requireRole(auth,'admin');if(!uuid.test(documentDecision[1]))fail(404,'FARMER_DOCUMENT_NOT_FOUND','Farmer compliance document was not found.');
  const b=await bodyJson(req);if(!['approve','reject'].includes(b.decision)||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'FARMER_DOCUMENT_DECISION_INVALID','Choose approve or reject and provide a reason (3–500 characters).');
  const next=b.decision==='approve'?'APPROVED':'REJECTED';
  const r=await transaction(async c=>{
   const q=await c.query('SELECT * FROM farmer_compliance_documents WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[documentDecision[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'FARMER_DOCUMENT_NOT_FOUND','Farmer compliance document was not found.');
   if(q.rows[0].farmer_id===auth.userId)fail(403,'MAKER_CHECKER_REQUIRED','A farmer cannot review their own compliance document.');
   if(q.rows[0].status!=='PENDING')fail(409,'FARMER_DOCUMENT_STATE_CONFLICT','Only pending compliance documents can be reviewed. Submit a new version after rejection or expiry.');
   if(next==='APPROVED'&&q.rows[0].expires_on&&String(q.rows[0].expires_on).slice(0,10)<new Date().toISOString().slice(0,10))fail(409,'FARMER_DOCUMENT_EXPIRED','An expired document cannot be approved.');
   const u=await c.query('UPDATE farmer_compliance_documents SET status=$1,review_note=$2,reviewed_by=$3,reviewed_at=now(),updated_at=now() WHERE id=$4 AND tenant_id=$5 RETURNING *',[next,b.reason.trim(),auth.userId,documentDecision[1],auth.tenantId]);
   await c.query('INSERT INTO farmer_compliance_document_events(tenant_id,document_id,actor_id,event_type,reason) VALUES($1,$2,$3,$4,$5)',[auth.tenantId,documentDecision[1],auth.userId,next,b.reason.trim()]);
   await audit(c,auth,cid,'farmer_compliance_document.'+b.decision,'farmer_compliance_document',documentDecision[1],{farmerId:q.rows[0].farmer_id,reason:b.reason.trim()});
   return u.rows[0];
  });
  return send(res,{id:r.id,status:r.status,reviewNote:r.review_note,reviewedAt:r.reviewed_at},cid),true;
 }

 if(method==='GET'&&path==='/api/v1/admin/procurement/approval-policy'){
  requireRole(auth,'admin');
  const q=await db.query('SELECT enabled,threshold_minor,updated_at FROM procurement_approval_policies WHERE tenant_id=$1',[auth.tenantId]);
  const p=q.rows[0];return send(res,p?{enabled:p.enabled,thresholdMinor:String(p.threshold_minor),updatedAt:p.updated_at}:{enabled:false,thresholdMinor:'100000',updatedAt:null},cid),true;
 }
 if(method==='PUT'&&path==='/api/v1/admin/procurement/approval-policy'){
  requireRole(auth,'admin');const b=await bodyJson(req);
  if(typeof b.enabled!=='boolean'||!Number.isSafeInteger(b.thresholdMinor)||b.thresholdMinor<=0)fail(422,'PROCUREMENT_APPROVAL_POLICY_INVALID','Provide an enabled flag and a positive integer approval threshold in minor currency units.');
  const p=await transaction(async c=>{const q=await c.query('INSERT INTO procurement_approval_policies(tenant_id,enabled,threshold_minor,updated_by,updated_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(tenant_id) DO UPDATE SET enabled=EXCLUDED.enabled,threshold_minor=EXCLUDED.threshold_minor,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING enabled,threshold_minor,updated_at',[auth.tenantId,b.enabled,b.thresholdMinor,auth.userId]);await audit(c,auth,cid,'procurement.approval_policy_updated','procurement_approval_policy',auth.tenantId,{enabled:b.enabled,thresholdMinor:String(b.thresholdMinor)});return q.rows[0];});
  return send(res,{enabled:p.enabled,thresholdMinor:String(p.threshold_minor),updatedAt:p.updated_at},cid),true;
 }
 const poApproval=path.match(/^\/api\/v1\/admin\/procurement\/orders\/([0-9a-f-]+)\/approval$/i);
 if(method==='POST'&&poApproval){
  requireRole(auth,'admin');if(!uuid.test(poApproval[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
  const b=await bodyJson(req);if(!['approve','reject'].includes(b.decision)||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'PROCUREMENT_APPROVAL_INVALID','Choose approve or reject and provide a reason (3–500 characters).');
  const p=await transaction(async c=>{
   const q=await c.query('SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[poApproval[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
   if(q.rows[0].status!=='PENDING_APPROVAL')fail(409,'PROCUREMENT_ORDER_STATE_CONFLICT','Only purchase orders awaiting approval can be reviewed.');
   if(q.rows[0].created_by===auth.userId)fail(403,'MAKER_CHECKER_REQUIRED','The purchase-order creator cannot approve or reject their own order.');
   const next=b.decision==='approve'?'ISSUED':'REJECTED';
   if(b.decision==='reject'){
    const items=await c.query('SELECT listing_id,quantity_ordered FROM procurement_order_items WHERE procurement_order_id=$1 AND tenant_id=$2',[poApproval[1],auth.tenantId]);
    for(const item of items.rows)await c.query('UPDATE farmer_listings SET allocated_quantity=GREATEST(0,allocated_quantity-$1) WHERE id=$2 AND tenant_id=$3',[item.quantity_ordered,item.listing_id,auth.tenantId]);
   }
   const u=await c.query('UPDATE procurement_orders SET status=$1,response_note=$2,responded_at=now(),updated_at=now() WHERE id=$3 AND tenant_id=$4 RETURNING *,expected_delivery_date::text AS expected_delivery_date',[next,b.reason.trim(),poApproval[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_order.'+b.decision,'procurement_order',poApproval[1],{reason:b.reason.trim(),makerId:q.rows[0].created_by});
   return u.rows[0];
  });
  return send(res,poShape(p),cid),true;
 }
 if(method==='POST'&&path==='/api/v1/admin/procurement/orders'){
  requireRole(auth,'admin');const b=await bodyJson(req);const quantity=qtyMilli(b.quantity);if(typeof b.poNumber!=='string'||b.poNumber.trim().length<3||b.poNumber.trim().length>60||!uuid.test(b.farmerId)||!uuid.test(b.listingId)||quantity===null||quantity<=0n||!Number.isSafeInteger(b.unitPriceMinor)||b.unitPriceMinor<0||!validDate(b.expectedDeliveryDate))fail(422,'PROCUREMENT_ORDER_VALIDATION','Provide a PO number, approved farmer listing, positive quantity, unit price and delivery date.');
  const r=await transaction(async c=>{
   const listing=await c.query(`SELECT fl.*,p.name AS product_name,p.base_unit,fp.verification_status FROM farmer_listings fl JOIN products p ON p.id=fl.product_id AND p.tenant_id=fl.tenant_id JOIN farmer_profiles fp ON fp.farmer_id=fl.farmer_id AND fp.tenant_id=fl.tenant_id WHERE fl.id=$1 AND fl.tenant_id=$2 AND fl.farmer_id=$3 AND fl.status='APPROVED' FOR UPDATE OF fl`,[b.listingId,auth.tenantId,b.farmerId]);
   if(!listing.rowCount)fail(404,'APPROVED_LISTING_NOT_FOUND','An approved listing for this farmer was not found.');
   if(listing.rows[0].verification_status!=='APPROVED')fail(409,'FARMER_NOT_VERIFIED','The farmer profile must be approved before procurement.');
   const available=qtyMilli(listing.rows[0].available_quantity)-qtyMilli(listing.rows[0].allocated_quantity??0);if(quantity>available)fail(409,'INSUFFICIENT_LISTING_QUANTITY','The requested quantity exceeds the unallocated farmer availability.');
   const total=(BigInt(b.unitPriceMinor)*quantity+500n)/1000n;
   const policy=await c.query('SELECT enabled,threshold_minor FROM procurement_approval_policies WHERE tenant_id=$1',[auth.tenantId]);
   const approvalRequired=Boolean(policy.rows[0]?.enabled)&&total>=BigInt(policy.rows[0].threshold_minor);
   const initialStatus=approvalRequired?'PENDING_APPROVAL':'ISSUED';
   const po=await c.query("INSERT INTO procurement_orders(tenant_id,po_number,farmer_id,status,expected_delivery_date,created_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(tenant_id,po_number) DO NOTHING RETURNING *",[auth.tenantId,b.poNumber.trim(),b.farmerId,initialStatus,b.expectedDeliveryDate,auth.userId]);
   if(!po.rowCount)fail(409,'PROCUREMENT_PO_NUMBER_CONFLICT','A purchase order with this number already exists for this tenant.');
   const item=await c.query('INSERT INTO procurement_order_items(tenant_id,procurement_order_id,listing_id,product_id,quantity_ordered,unit_code,unit_price_minor,line_total_minor) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[auth.tenantId,po.rows[0].id,b.listingId,listing.rows[0].product_id,Number(quantity)/1000,listing.rows[0].unit_code,b.unitPriceMinor,total.toString()]);
   await c.query('UPDATE farmer_listings SET allocated_quantity=allocated_quantity+$1 WHERE id=$2 AND tenant_id=$3',[Number(quantity)/1000,b.listingId,auth.tenantId]);
   await audit(c,auth,cid,approvalRequired?'procurement_order.submitted_for_approval':'procurement_order.issued','procurement_order',po.rows[0].id,{poNumber:b.poNumber.trim(),listingId:b.listingId,quantity:String(quantity),totalMinor:total.toString(),approvalRequired});
   return {...po.rows[0],items:[{id:item.rows[0].id,productId:item.rows[0].product_id,quantityOrdered:String(item.rows[0].quantity_ordered),unitCode:item.rows[0].unit_code,unitPriceMinor:String(item.rows[0].unit_price_minor),lineTotalMinor:String(item.rows[0].line_total_minor)}]};
  });return send(res,poShape(r),cid),true;
 }
 const poAmend=path.match(/^\/api\/v1\/admin\/procurement\/orders\/([0-9a-f-]+)\/amend$/i);
 if(method==='POST'&&poAmend){
  requireRole(auth,'admin');if(!uuid.test(poAmend[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
  const b=await bodyJson(req);const quantity=qtyMilli(b.quantity);
  if(quantity===null||quantity<=0n||!Number.isSafeInteger(b.unitPriceMinor)||b.unitPriceMinor<0||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'PROCUREMENT_AMENDMENT_INVALID','Provide a positive quantity, valid unit price and amendment reason (3–500 characters).');
  const r=await transaction(async c=>{
   const q=await c.query('SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[poAmend[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
   if(q.rows[0].status!=='ISSUED')fail(409,'PROCUREMENT_ORDER_STATE_CONFLICT','Only an issued purchase order awaiting farmer response can be amended.');
   const receipts=await c.query('SELECT 1 FROM goods_receipts WHERE procurement_order_id=$1 AND tenant_id=$2 LIMIT 1',[poAmend[1],auth.tenantId]);
   if(receipts.rowCount)fail(409,'PROCUREMENT_ORDER_HAS_RECEIPTS','A purchase order cannot be amended after goods receipt has started.');
   const lines=await c.query('SELECT * FROM procurement_order_items WHERE procurement_order_id=$1 AND tenant_id=$2 FOR UPDATE',[poAmend[1],auth.tenantId]);
   if(lines.rowCount!==1)fail(409,'PROCUREMENT_AMENDMENT_LINE_COUNT','Amendment is currently supported only for single-line purchase orders.');
   const line=lines.rows[0],listing=await c.query('SELECT * FROM farmer_listings WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[line.listing_id,auth.tenantId]);
   if(!listing.rowCount)fail(409,'PROCUREMENT_LISTING_UNAVAILABLE','The linked farmer listing is no longer available.');
   const previous=qtyMilli(line.quantity_ordered),allocated=qtyMilli(listing.rows[0].allocated_quantity??0),available=qtyMilli(listing.rows[0].available_quantity);
   const revisedAllocation=allocated-previous+quantity;
   if(revisedAllocation<0n||revisedAllocation>available)fail(409,'INSUFFICIENT_LISTING_QUANTITY','The amended quantity exceeds the farmer listing availability.');
   const total=(BigInt(b.unitPriceMinor)*quantity+500n)/1000n;
   await c.query('UPDATE farmer_listings SET allocated_quantity=$1 WHERE id=$2 AND tenant_id=$3',[Number(revisedAllocation)/1000,line.listing_id,auth.tenantId]);
   const updated=await c.query('UPDATE procurement_order_items SET quantity_ordered=$1,unit_price_minor=$2,line_total_minor=$3 WHERE id=$4 AND tenant_id=$5 RETURNING *',[Number(quantity)/1000,b.unitPriceMinor,total.toString(),line.id,auth.tenantId]);
   const u=await c.query('UPDATE procurement_orders SET updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING *,expected_delivery_date::text AS expected_delivery_date',[poAmend[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_order.amended','procurement_order',poAmend[1],{reason:b.reason.trim(),previousQuantity:String(previous),quantity:String(quantity),previousUnitPriceMinor:String(line.unit_price_minor),unitPriceMinor:String(b.unitPriceMinor),previousTotalMinor:String(line.line_total_minor),totalMinor:total.toString()});
   return {...u.rows[0],items:[{id:updated.rows[0].id,productId:updated.rows[0].product_id,quantityOrdered:String(updated.rows[0].quantity_ordered),unitCode:updated.rows[0].unit_code,unitPriceMinor:String(updated.rows[0].unit_price_minor),lineTotalMinor:String(updated.rows[0].line_total_minor)}]};
  });return send(res,poShape(r),cid),true;
 }
 const poReschedule=path.match(/^\/api\/v1\/admin\/procurement\/orders\/([0-9a-f-]+)\/delivery-date$/i);
 if(method==='POST'&&poReschedule){
  requireRole(auth,'admin');if(!uuid.test(poReschedule[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
  const b=await bodyJson(req);if(!validDate(b.expectedDeliveryDate))fail(422,'PROCUREMENT_DELIVERY_DATE_INVALID','Provide a real delivery date in YYYY-MM-DD format.');
  const r=await transaction(async c=>{
   const q=await c.query('SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[poReschedule[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
   if(!['ISSUED','ACCEPTED'].includes(q.rows[0].status))fail(409,'PROCUREMENT_ORDER_STATE_CONFLICT','Only issued or accepted purchase orders without receipts can be rescheduled.');
   const receipts=await c.query('SELECT 1 FROM goods_receipts WHERE procurement_order_id=$1 AND tenant_id=$2 LIMIT 1',[poReschedule[1],auth.tenantId]);
   if(receipts.rowCount)fail(409,'PROCUREMENT_ORDER_HAS_RECEIPTS','Delivery date cannot be changed after goods receipt has started.');
   const u=await c.query('UPDATE procurement_orders SET expected_delivery_date=$1,updated_at=now() WHERE id=$2 AND tenant_id=$3 RETURNING *,expected_delivery_date::text AS expected_delivery_date',[b.expectedDeliveryDate,poReschedule[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_order.delivery_date_changed','procurement_order',poReschedule[1],{previousDate:q.rows[0].expected_delivery_date,expectedDeliveryDate:b.expectedDeliveryDate});
   return u.rows[0];
  });return send(res,poShape(r),cid),true;
 }
 const poCancel=path.match(/^\/api\/v1\/admin\/procurement\/orders\/([0-9a-f-]+)\/cancel$/i);
 if(method==='POST'&&poCancel){
  requireRole(auth,'admin');if(!uuid.test(poCancel[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
  const b=await bodyJson(req);if(typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'PROCUREMENT_CANCELLATION_REASON_REQUIRED','Provide a cancellation reason between 3 and 500 characters.');
  const r=await transaction(async c=>{
   const q=await c.query('SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[poCancel[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
   if(!['PENDING_APPROVAL','ISSUED','ACCEPTED'].includes(q.rows[0].status))fail(409,'PROCUREMENT_ORDER_STATE_CONFLICT','Only pending-approval, issued or accepted purchase orders with no goods receipts can be cancelled.');
   const items=await c.query('SELECT listing_id,COALESCE(quantity_accepted,quantity_ordered) AS allocation_to_release FROM procurement_order_items WHERE procurement_order_id=$1 AND tenant_id=$2',[poCancel[1],auth.tenantId]);
   for(const item of items.rows)await c.query('UPDATE farmer_listings SET allocated_quantity=GREATEST(0,allocated_quantity-$1) WHERE id=$2 AND tenant_id=$3',[item.allocation_to_release,item.listing_id,auth.tenantId]);
   const u=await c.query("UPDATE procurement_orders SET status='CANCELLED',response_note=$1,updated_at=now() WHERE id=$2 AND tenant_id=$3 RETURNING *,expected_delivery_date::text AS expected_delivery_date",[b.reason.trim(),poCancel[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_order.cancelled','procurement_order',poCancel[1],{reason:b.reason.trim(),releasedListingAllocations:items.rowCount});
   return u.rows[0];
  });return send(res,poShape(r),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/procurement/demand-plan'){
  requireRole(auth,'admin');
  const deliveryDate=new URL(req.url,'http://kirani.local').searchParams.get('deliveryDate')||'';
  const parsedDate=new Date(deliveryDate+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)||Number.isNaN(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==deliveryDate)fail(422,'DEMAND_PLAN_DATE_INVALID','Provide a valid delivery date in YYYY-MM-DD format.');
  const q=await db.query(`WITH demand AS (
   SELECT oi.product_id,sum(oi.quantity)::numeric(12,3) AS demand_quantity
   FROM orders o JOIN order_items oi ON oi.order_id=o.id
   WHERE o.tenant_id=$1 AND o.delivery_date=$2 AND o.fulfilment_status NOT IN ('CANCELLED','DELIVERED')
   GROUP BY oi.product_id
  ),stock AS (
   SELECT product_id,sum(quantity_available)::numeric(12,3) AS available_quantity
   FROM inventory_lots WHERE tenant_id=$1 AND status='AVAILABLE'
    AND (expires_on IS NULL OR expires_on >= $2::date)
    AND (best_before IS NULL OR best_before >= $2::date)
   GROUP BY product_id
  ),supply AS (
   SELECT product_id,sum(GREATEST(available_quantity-allocated_quantity,0))::numeric(12,3) AS supply_quantity
   FROM farmer_listings WHERE tenant_id=$1 AND status='APPROVED'
   GROUP BY product_id
  )
  SELECT p.id AS product_id,p.sku,p.name AS product_name,p.base_unit,
   d.demand_quantity,COALESCE(st.available_quantity,0)::numeric(12,3) AS inventory_available,
   COALESCE(s.supply_quantity,0)::numeric(12,3) AS farmer_supply_available,
   GREATEST(d.demand_quantity-COALESCE(st.available_quantity,0)-COALESCE(s.supply_quantity,0),0)::numeric(12,3) AS net_shortage
  FROM demand d JOIN products p ON p.id=d.product_id AND p.tenant_id=$1
  LEFT JOIN stock st ON st.product_id=d.product_id LEFT JOIN supply s ON s.product_id=d.product_id
  ORDER BY p.name`,[auth.tenantId,deliveryDate]);
  return send(res,{deliveryDate,lines:q.rows.map(x=>({productId:x.product_id,sku:x.sku,productName:x.product_name,unitCode:x.base_unit,demandQuantity:String(x.demand_quantity),inventoryAvailable:String(x.inventory_available),farmerSupplyAvailable:String(x.farmer_supply_available),netShortage:String(x.net_shortage),coverageStatus:Number(x.net_shortage)>0?'SHORT':'COVERED'})),generatedAt:new Date().toISOString()},cid),true;
 }
 if(method==='GET'&&(path==='/api/v1/admin/procurement/orders'||path==='/api/v1/farmers/me/procurement-orders')){
  const admin=path.includes('/admin/');if(admin)requireRole(auth,'admin');else requireRole(auth,'farmer');
  const q=admin?await db.query(`SELECT po.*,po.expected_delivery_date::text AS expected_delivery_date,u.display_name AS farmer_name,COALESCE(json_agg(json_build_object('id',i.id,'productId',i.product_id,'quantityOrdered',i.quantity_ordered::text,'quantityAccepted',i.quantity_accepted::text,'quantityReceived',i.quantity_received::text,'quantityQualityAccepted',i.quantity_quality_accepted::text,'quantityRejected',i.quantity_rejected::text,'unitCode',i.unit_code,'unitPriceMinor',i.unit_price_minor::text,'lineTotalMinor',i.line_total_minor::text)) FILTER(WHERE i.id IS NOT NULL),'[]') AS items FROM procurement_orders po JOIN users u ON u.id=po.farmer_id LEFT JOIN procurement_order_items i ON i.procurement_order_id=po.id AND i.tenant_id=po.tenant_id WHERE po.tenant_id=$1 GROUP BY po.id,u.display_name ORDER BY po.created_at DESC LIMIT 200`,[auth.tenantId]):await db.query(`SELECT po.*,po.expected_delivery_date::text AS expected_delivery_date,COALESCE(json_agg(json_build_object('id',i.id,'productId',i.product_id,'quantityOrdered',i.quantity_ordered::text,'quantityAccepted',i.quantity_accepted::text,'quantityReceived',i.quantity_received::text,'quantityQualityAccepted',i.quantity_quality_accepted::text,'quantityRejected',i.quantity_rejected::text,'unitCode',i.unit_code,'unitPriceMinor',i.unit_price_minor::text,'lineTotalMinor',i.line_total_minor::text)) FILTER(WHERE i.id IS NOT NULL),'[]') AS items FROM procurement_orders po LEFT JOIN procurement_order_items i ON i.procurement_order_id=po.id AND i.tenant_id=po.tenant_id WHERE po.tenant_id=$1 AND po.farmer_id=$2 GROUP BY po.id ORDER BY po.created_at DESC LIMIT 100`,[auth.tenantId,auth.userId]);
  return send(res,q.rows.map(poShape),cid),true;
 }
 const poResponse=path.match(/^\/api\/v1\/farmers\/me\/procurement-orders\/([0-9a-f-]+)\/response$/i);
 if(method==='POST'&&poResponse){
  requireRole(auth,'farmer');if(!uuid.test(poResponse[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');const b=await bodyJson(req);if(!['accept','reject'].includes(b.decision)||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'PROCUREMENT_RESPONSE_INVALID','Choose accept or reject and provide a reason.');
  const r=await transaction(async c=>{const q=await c.query('SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 AND farmer_id=$3 FOR UPDATE',[poResponse[1],auth.tenantId,auth.userId]);if(!q.rowCount)fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');if(q.rows[0].status!=='ISSUED')fail(409,'PROCUREMENT_ORDER_STATE_CONFLICT','This purchase order has already been responded to or closed.');
   if(b.decision==='reject'){const lines=await c.query('SELECT listing_id,quantity_ordered FROM procurement_order_items WHERE procurement_order_id=$1 AND tenant_id=$2',[poResponse[1],auth.tenantId]);for(const line of lines.rows)await c.query('UPDATE farmer_listings SET allocated_quantity=GREATEST(0,allocated_quantity-$1) WHERE id=$2 AND tenant_id=$3',[line.quantity_ordered,line.listing_id,auth.tenantId]);const u=await c.query("UPDATE procurement_orders SET status='REJECTED',response_note=$1,responded_at=now(),updated_at=now() WHERE id=$2 RETURNING *,expected_delivery_date::text AS expected_delivery_date",[b.reason.trim(),poResponse[1]]);await audit(c,auth,cid,'procurement_order.rejected','procurement_order',poResponse[1],{reason:b.reason.trim()});return u.rows[0];}
   const item=await c.query('SELECT * FROM procurement_order_items WHERE procurement_order_id=$1 AND tenant_id=$2',[poResponse[1],auth.tenantId]);if(!item.rowCount)fail(409,'PROCUREMENT_ORDER_EMPTY','This purchase order has no line items.');const accepted=qtyMilli(b.acceptedQuantity??item.rows[0].quantity_ordered);if(accepted===null||accepted<=0n||accepted>qtyMilli(item.rows[0].quantity_ordered))fail(422,'ACCEPTED_QUANTITY_INVALID','Accepted quantity must be positive and cannot exceed the ordered quantity.');
   await c.query('UPDATE procurement_order_items SET quantity_accepted=$1 WHERE id=$2',[Number(accepted)/1000,item.rows[0].id]);const release=Number(qtyMilli(item.rows[0].quantity_ordered)-accepted)/1000;if(release>0)await c.query('UPDATE farmer_listings SET allocated_quantity=GREATEST(0,allocated_quantity-$1) WHERE id=$2 AND tenant_id=$3',[release,item.rows[0].listing_id,auth.tenantId]);const u=await c.query("UPDATE procurement_orders SET status='ACCEPTED',response_note=$1,responded_at=now(),updated_at=now() WHERE id=$2 RETURNING *,expected_delivery_date::text AS expected_delivery_date",[b.reason.trim(),poResponse[1]]);await audit(c,auth,cid,'procurement_order.accepted','procurement_order',poResponse[1],{acceptedQuantity:String(accepted)});return u.rows[0];
  });return send(res,poShape(r),cid),true;
 }

 const rfqShape=r=>({id:r.id,rfqNumber:r.rfq_number,productId:r.product_id,productName:r.product_name??null,requestedQuantity:String(r.requested_quantity),unitCode:r.unit_code,expectedDeliveryDate:String(r.expected_delivery_date).slice(0,10),quoteDeadline:r.quote_deadline,status:r.status,notes:r.notes??null,createdAt:r.created_at,quotes:r.quotes??[]});
 if(method==='POST'&&path==='/api/v1/admin/procurement/rfqs'){
  requireRole(auth,'admin');const b=await bodyJson(req);
  const deadline=typeof b.quoteDeadline==='string'?new Date(b.quoteDeadline):null;
  const quantity=qtyMilli(b.requestedQuantity);
  if(typeof b.rfqNumber!=='string'||b.rfqNumber.trim().length<3||b.rfqNumber.trim().length>60||!uuid.test(b.productId)||quantity===null||quantity<=0n||typeof b.unitCode!=='string'||b.unitCode.trim().length<1||b.unitCode.trim().length>20||!validDate(b.expectedDeliveryDate)||!deadline||Number.isNaN(deadline.getTime())||deadline<=new Date()||(b.notes!==undefined&&(typeof b.notes!=='string'||b.notes.length>1000)))fail(422,'PROCUREMENT_RFQ_VALIDATION','Provide an RFQ number, product, positive quantity, unit, delivery date and future quotation deadline.');
  const r=await transaction(async c=>{
   const product=await c.query('SELECT id,base_unit FROM products WHERE id=$1 AND tenant_id=$2 AND active=true',[b.productId,auth.tenantId]);
   if(!product.rowCount)fail(404,'PROCUREMENT_RFQ_PRODUCT_NOT_FOUND','The selected active product was not found.');
   if(product.rows[0].base_unit!==b.unitCode.trim())fail(422,'PROCUREMENT_RFQ_UNIT_MISMATCH','The RFQ unit must match the product base unit.');
   const q=await c.query("INSERT INTO procurement_rfqs(tenant_id,rfq_number,product_id,requested_quantity,unit_code,expected_delivery_date,quote_deadline,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(tenant_id,rfq_number) DO NOTHING RETURNING *",[auth.tenantId,b.rfqNumber.trim(),b.productId,Number(quantity)/1000,b.unitCode.trim(),b.expectedDeliveryDate,deadline.toISOString(),b.notes?.trim()||null,auth.userId]);
   if(!q.rowCount)fail(409,'PROCUREMENT_RFQ_NUMBER_CONFLICT','An RFQ with this number already exists.');
   await audit(c,auth,cid,'procurement_rfq.created','procurement_rfq',q.rows[0].id,{rfqNumber:b.rfqNumber.trim(),productId:b.productId,requestedQuantity:String(quantity)});
   return q.rows[0];
  });return send(res,rfqShape(r),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/procurement/rfqs'){
  requireRole(auth,'admin');
  const q=await db.query(`SELECT r.*,r.expected_delivery_date::text AS expected_delivery_date,p.name AS product_name,
   COALESCE(json_agg(json_build_object('id',v.id,'farmerId',v.farmer_id,'farmerName',u.display_name,'listingId',v.listing_id,'offeredQuantity',v.offered_quantity::text,'unitPriceMinor',v.unit_price_minor::text,'expectedDeliveryDate',v.expected_delivery_date::text,'validUntil',v.valid_until::text,'notes',v.notes,'status',v.status,'createdAt',v.created_at) ORDER BY v.unit_price_minor ASC,v.created_at ASC) FILTER(WHERE v.id IS NOT NULL),'[]') AS quotes
   FROM procurement_rfqs r JOIN products p ON p.id=r.product_id AND p.tenant_id=r.tenant_id
   LEFT JOIN procurement_rfq_quotes v ON v.rfq_id=r.id AND v.tenant_id=r.tenant_id
   LEFT JOIN users u ON u.id=v.farmer_id
   WHERE r.tenant_id=$1 GROUP BY r.id,p.name ORDER BY r.created_at DESC LIMIT 200`,[auth.tenantId]);
  return send(res,q.rows.map(rfqShape),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/farmers/me/procurement/rfqs'){
  requireRole(auth,'farmer');
  const q=await db.query(`SELECT r.*,r.expected_delivery_date::text AS expected_delivery_date,p.name AS product_name,
   v.id AS my_quote_id,v.status AS my_quote_status,v.unit_price_minor::text AS my_unit_price_minor
   FROM procurement_rfqs r JOIN products p ON p.id=r.product_id AND p.tenant_id=r.tenant_id
   JOIN farmer_profiles fp ON fp.tenant_id=r.tenant_id AND fp.farmer_id=$2 AND fp.verification_status='APPROVED'
   JOIN farmer_listings fl ON fl.tenant_id=r.tenant_id AND fl.farmer_id=$2 AND fl.product_id=r.product_id AND fl.status='APPROVED'
   LEFT JOIN procurement_rfq_quotes v ON v.tenant_id=r.tenant_id AND v.rfq_id=r.id AND v.farmer_id=$2
   WHERE r.tenant_id=$1 AND r.status='OPEN' AND r.quote_deadline>now()
   GROUP BY r.id,p.name,v.id,v.status,v.unit_price_minor ORDER BY r.quote_deadline ASC LIMIT 100`,[auth.tenantId,auth.userId]);
  return send(res,q.rows.map(x=>({...rfqShape(x),myQuote:x.my_quote_id?{id:x.my_quote_id,status:x.my_quote_status,unitPriceMinor:x.my_unit_price_minor}:null})),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/farmers/me/procurement/quotes'){
  requireRole(auth,'farmer');
  const q=await db.query(`SELECT v.id,v.rfq_id,r.rfq_number,r.status AS rfq_status,p.name AS product_name,v.offered_quantity::text AS offered_quantity,v.unit_price_minor::text AS unit_price_minor,v.expected_delivery_date::text AS expected_delivery_date,v.valid_until::text AS valid_until,v.status,v.notes,v.created_at,v.updated_at
   FROM procurement_rfq_quotes v JOIN procurement_rfqs r ON r.id=v.rfq_id AND r.tenant_id=v.tenant_id JOIN products p ON p.id=r.product_id AND p.tenant_id=r.tenant_id
   WHERE v.tenant_id=$1 AND v.farmer_id=$2 ORDER BY v.updated_at DESC,v.created_at DESC LIMIT 200`,[auth.tenantId,auth.userId]);
  return send(res,q.rows.map(x=>({id:x.id,rfqId:x.rfq_id,rfqNumber:x.rfq_number,rfqStatus:x.rfq_status,productName:x.product_name,offeredQuantity:x.offered_quantity,unitPriceMinor:x.unit_price_minor,expectedDeliveryDate:x.expected_delivery_date,validUntil:x.valid_until,status:x.status,notes:x.notes,createdAt:x.created_at,updatedAt:x.updated_at})),cid),true;
 }
 const rfqQuote=path.match(/^\/api\/v1\/farmers\/me\/procurement\/rfqs\/([0-9a-f-]+)\/quotes$/i);
 if(method==='POST'&&rfqQuote){
  requireRole(auth,'farmer');if(!uuid.test(rfqQuote[1]))fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
  const b=await bodyJson(req);const quantity=qtyMilli(b.offeredQuantity);
  if(!uuid.test(b.listingId)||quantity===null||quantity<=0n||!Number.isSafeInteger(b.unitPriceMinor)||b.unitPriceMinor<0||!validDate(b.expectedDeliveryDate)||(b.validUntil!==undefined&&b.validUntil!==null&&!validDate(b.validUntil))||(b.notes!==undefined&&(typeof b.notes!=='string'||b.notes.length>1000)))fail(422,'PROCUREMENT_QUOTE_VALIDATION','Provide an approved listing, positive offered quantity, valid price and delivery date.');
  const r=await transaction(async c=>{
   const rfq=await c.query('SELECT *,expected_delivery_date::text AS expected_delivery_date FROM procurement_rfqs WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[rfqQuote[1],auth.tenantId]);
   if(!rfq.rowCount)fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
   if(rfq.rows[0].status!=='OPEN'||new Date(rfq.rows[0].quote_deadline)<=new Date())fail(409,'PROCUREMENT_RFQ_CLOSED','This quotation request is no longer accepting offers.');
   if(b.expectedDeliveryDate>String(rfq.rows[0].expected_delivery_date).slice(0,10))fail(422,'PROCUREMENT_QUOTE_DELIVERY_INVALID','The offered delivery date cannot be later than the RFQ delivery date.');
   const profile=await c.query("SELECT 1 FROM farmer_profiles WHERE tenant_id=$1 AND farmer_id=$2 AND verification_status='APPROVED'",[auth.tenantId,auth.userId]);
   if(!profile.rowCount)fail(403,'FARMER_NOT_VERIFIED','An approved farmer profile is required to submit a quotation.');
   const listing=await c.query("SELECT * FROM farmer_listings WHERE id=$1 AND tenant_id=$2 AND farmer_id=$3 AND product_id=$4 AND status='APPROVED' FOR UPDATE",[b.listingId,auth.tenantId,auth.userId,rfq.rows[0].product_id]);
   if(!listing.rowCount)fail(404,'PROCUREMENT_QUOTE_LISTING_NOT_FOUND','An approved listing for the requested product was not found.');
   const available=qtyMilli(listing.rows[0].available_quantity)-qtyMilli(listing.rows[0].allocated_quantity??0);
   if(quantity>available)fail(409,'INSUFFICIENT_LISTING_QUANTITY','The offered quantity exceeds unallocated listing availability.');
   if(quantity>qtyMilli(rfq.rows[0].requested_quantity))fail(422,'PROCUREMENT_QUOTE_QUANTITY_INVALID','The offered quantity cannot exceed the RFQ quantity.');
   const q=await c.query(`INSERT INTO procurement_rfq_quotes(tenant_id,rfq_id,farmer_id,listing_id,offered_quantity,unit_price_minor,expected_delivery_date,valid_until,notes)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(tenant_id,rfq_id,farmer_id) DO UPDATE SET listing_id=EXCLUDED.listing_id,offered_quantity=EXCLUDED.offered_quantity,unit_price_minor=EXCLUDED.unit_price_minor,expected_delivery_date=EXCLUDED.expected_delivery_date,valid_until=EXCLUDED.valid_until,notes=EXCLUDED.notes,status='SUBMITTED',updated_at=now()
    WHERE procurement_rfq_quotes.status IN ('SUBMITTED','WITHDRAWN') RETURNING *`,[auth.tenantId,rfqQuote[1],auth.userId,b.listingId,Number(quantity)/1000,b.unitPriceMinor,b.expectedDeliveryDate,b.validUntil??null,b.notes?.trim()||null]);
   if(!q.rowCount)fail(409,'PROCUREMENT_QUOTE_ALREADY_DECIDED','This quotation has already been awarded or declined.');
   await audit(c,auth,cid,'procurement_rfq.quote_submitted','procurement_rfq_quote',q.rows[0].id,{rfqId:rfqQuote[1],listingId:b.listingId,offeredQuantity:String(quantity),unitPriceMinor:String(b.unitPriceMinor)});
   return q.rows[0];
  });
  return send(res,{id:r.id,rfqId:r.rfq_id,offeredQuantity:String(r.offered_quantity),unitPriceMinor:String(r.unit_price_minor),expectedDeliveryDate:String(r.expected_delivery_date).slice(0,10),validUntil:r.valid_until?String(r.valid_until).slice(0,10):null,status:r.status},cid),true;
 }

 const rfqCancel=path.match(/^\/api\/v1\/admin\/procurement\/rfqs\/([0-9a-f-]+)\/cancel$/i);
 if(method==='POST'&&rfqCancel){
  requireRole(auth,'admin');if(!uuid.test(rfqCancel[1]))fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
  const b=await bodyJson(req);if(typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>500)fail(422,'PROCUREMENT_RFQ_CANCEL_INVALID','Provide a cancellation reason between 3 and 500 characters.');
  const r=await transaction(async c=>{
   const q=await c.query('SELECT *,expected_delivery_date::text AS expected_delivery_date FROM procurement_rfqs WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[rfqCancel[1],auth.tenantId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
   if(q.rows[0].status!=='OPEN')fail(409,'PROCUREMENT_RFQ_CLOSED','Only an open RFQ can be cancelled.');
   const u=await c.query("UPDATE procurement_rfqs SET status='CANCELLED',notes=concat_ws(E'\\n',notes,$1::text),updated_at=now() WHERE id=$2 AND tenant_id=$3 RETURNING *",[('Cancelled: '+b.reason.trim()),rfqCancel[1],auth.tenantId]);
   await c.query("UPDATE procurement_rfq_quotes SET status='WITHDRAWN',updated_at=now() WHERE rfq_id=$1 AND tenant_id=$2 AND status='SUBMITTED'",[rfqCancel[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_rfq.cancelled','procurement_rfq',rfqCancel[1],{reason:b.reason.trim()});
   return u.rows[0];
  });return send(res,rfqShape(r),cid),true;
 }
 const rfqWithdraw=path.match(/^\/api\/v1\/farmers\/me\/procurement\/rfqs\/([0-9a-f-]+)\/withdraw$/i);
 if(method==='POST'&&rfqWithdraw){
  requireRole(auth,'farmer');if(!uuid.test(rfqWithdraw[1]))fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
  const r=await transaction(async c=>{
   const q=await c.query("SELECT * FROM procurement_rfq_quotes WHERE rfq_id=$1 AND tenant_id=$2 AND farmer_id=$3 FOR UPDATE",[rfqWithdraw[1],auth.tenantId,auth.userId]);
   if(!q.rowCount)fail(404,'PROCUREMENT_QUOTE_NOT_FOUND','Your quotation was not found.');
   if(q.rows[0].status!=='SUBMITTED')fail(409,'PROCUREMENT_QUOTE_ALREADY_DECIDED','Only a submitted quotation can be withdrawn.');
   const u=await c.query("UPDATE procurement_rfq_quotes SET status='WITHDRAWN',updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING *",[q.rows[0].id,auth.tenantId]);
   await audit(c,auth,cid,'procurement_rfq.quote_withdrawn','procurement_rfq_quote',q.rows[0].id,{rfqId:rfqWithdraw[1]});
   return u.rows[0];
  });return send(res,{id:r.id,rfqId:r.rfq_id,status:r.status},cid),true;
 }
 const rfqAward=path.match(/^\/api\/v1\/admin\/procurement\/rfqs\/([0-9a-f-]+)\/award$/i);
 if(method==='POST'&&rfqAward){
  requireRole(auth,'admin');if(!uuid.test(rfqAward[1]))fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
  const b=await bodyJson(req);if(!uuid.test(b.quoteId)||typeof b.poNumber!=='string'||b.poNumber.trim().length<3||b.poNumber.trim().length>60)fail(422,'PROCUREMENT_RFQ_AWARD_INVALID','Choose a quotation and provide a purchase-order number.');
  const r=await transaction(async c=>{
   const rfq=await c.query('SELECT * FROM procurement_rfqs WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[rfqAward[1],auth.tenantId]);
   if(!rfq.rowCount)fail(404,'PROCUREMENT_RFQ_NOT_FOUND','The quotation request was not found.');
   if(rfq.rows[0].status!=='OPEN'||new Date(rfq.rows[0].quote_deadline)<=new Date())fail(409,'PROCUREMENT_RFQ_CLOSED','Only an open RFQ within its quotation deadline can be awarded.');
   const quote=await c.query("SELECT q.*,fl.available_quantity,fl.allocated_quantity,fl.unit_code,fl.status AS listing_status,fp.verification_status FROM procurement_rfq_quotes q JOIN farmer_listings fl ON fl.id=q.listing_id AND fl.tenant_id=q.tenant_id JOIN farmer_profiles fp ON fp.tenant_id=q.tenant_id AND fp.farmer_id=q.farmer_id WHERE q.id=$1 AND q.rfq_id=$2 AND q.tenant_id=$3 AND q.status='SUBMITTED' FOR UPDATE OF q,fl",[b.quoteId,rfqAward[1],auth.tenantId]);
   if(!quote.rowCount)fail(404,'PROCUREMENT_QUOTE_NOT_FOUND','The submitted quotation was not found.');
   const v=quote.rows[0],quantity=qtyMilli(v.offered_quantity),available=qtyMilli(v.available_quantity)-qtyMilli(v.allocated_quantity??0);
   if(v.listing_status!=='APPROVED'||v.verification_status!=='APPROVED')fail(409,'PROCUREMENT_QUOTE_NOT_ELIGIBLE','The farmer and listing must remain approved before award.');
   if(quantity>available)fail(409,'INSUFFICIENT_LISTING_QUANTITY','The farmer listing no longer has enough unallocated quantity.');
   const total=(BigInt(v.unit_price_minor)*quantity+500n)/1000n;
   const policy=await c.query('SELECT enabled,threshold_minor FROM procurement_approval_policies WHERE tenant_id=$1',[auth.tenantId]);
   const approvalRequired=Boolean(policy.rows[0]?.enabled)&&total>=BigInt(policy.rows[0].threshold_minor);
   const initialStatus=approvalRequired?'PENDING_APPROVAL':'ISSUED';
   const po=await c.query("INSERT INTO procurement_orders(tenant_id,po_number,farmer_id,status,expected_delivery_date,created_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(tenant_id,po_number) DO NOTHING RETURNING *",[auth.tenantId,b.poNumber.trim(),v.farmer_id,initialStatus,v.expected_delivery_date,auth.userId]);
   if(!po.rowCount)fail(409,'PROCUREMENT_PO_NUMBER_CONFLICT','A purchase order with this number already exists for this tenant.');
   const item=await c.query('INSERT INTO procurement_order_items(tenant_id,procurement_order_id,listing_id,product_id,quantity_ordered,unit_code,unit_price_minor,line_total_minor) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[auth.tenantId,po.rows[0].id,v.listing_id,rfq.rows[0].product_id,Number(quantity)/1000,v.unit_code,v.unit_price_minor,total.toString()]);
   await c.query('UPDATE farmer_listings SET allocated_quantity=allocated_quantity+$1 WHERE id=$2 AND tenant_id=$3',[Number(quantity)/1000,v.listing_id,auth.tenantId]);
   await c.query("UPDATE procurement_rfq_quotes SET status=CASE WHEN id=$1 THEN 'AWARDED' ELSE 'DECLINED' END,updated_at=now() WHERE rfq_id=$2 AND tenant_id=$3 AND status='SUBMITTED'",[b.quoteId,rfqAward[1],auth.tenantId]);
   await c.query("UPDATE procurement_rfqs SET status='AWARDED',awarded_quote_id=$1,updated_at=now() WHERE id=$2 AND tenant_id=$3",[b.quoteId,rfqAward[1],auth.tenantId]);
   await audit(c,auth,cid,'procurement_rfq.awarded','procurement_rfq',rfqAward[1],{quoteId:b.quoteId,purchaseOrderId:po.rows[0].id,poNumber:b.poNumber.trim(),approvalRequired});
   return {...po.rows[0],items:[{id:item.rows[0].id,productId:item.rows[0].product_id,quantityOrdered:String(item.rows[0].quantity_ordered),unitCode:item.rows[0].unit_code,unitPriceMinor:String(item.rows[0].unit_price_minor),lineTotalMinor:String(item.rows[0].line_total_minor)}]};
  });
  return send(res,poShape(r),cid),true;
 }
 return false;
}
