const dateOnly=v=>!v?null:v instanceof Date?v.toISOString().slice(0,10):String(v).slice(0,10);
const milli=v=>{const s=String(v);if(!/^\d+(?:\.\d{1,3})?$/.test(s))return null;const [w,f='']=s.split('.');return BigInt(w)*1000n+BigInt((f+'000').slice(0,3));};
const validDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v;};
export async function handleGoodsReceiptRoutes(ctx){
 const {req,res,cid,path,method,auth,db,url,bodyJson,transaction,audit,send,fail,requireRole,uuid}=ctx;
 if(method==='GET'&&path==='/api/v1/admin/inventory/lots'){
  requireRole(auth,'admin');const status=url.searchParams.get('status');const allowed=['AVAILABLE','QUARANTINED','DEPLETED','RECALLED'];if(status&&!allowed.includes(status))fail(422,'INVENTORY_FILTER_INVALID','Choose a valid inventory status.');
  const q=await db.query(`SELECT il.*,p.name AS product_name,p.sku FROM inventory_lots il JOIN products p ON p.id=il.product_id AND p.tenant_id=il.tenant_id WHERE il.tenant_id=$1 AND ($2::text IS NULL OR il.status=$2) ORDER BY il.received_at DESC LIMIT 200`,[auth.tenantId,status||null]);
  return send(res,q.rows.map(x=>({id:x.id,productId:x.product_id,productName:x.product_name,sku:x.sku,lotCode:x.lot_code,quantityReceived:String(x.quantity_received),quantityAvailable:String(x.quantity_available),expiresOn:x.expires_on?dateOnly(x.expires_on):null,bestBefore:x.best_before?dateOnly(x.best_before):null,parentLotId:x.parent_inventory_lot_id,status:x.status,receivedAt:x.received_at})),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/inventory/summary'){
  requireRole(auth,'admin');const q=await db.query(`SELECT p.id AS product_id,p.name AS product_name,p.base_unit,COALESCE(sum(il.quantity_available) FILTER(WHERE il.status='AVAILABLE' AND (il.expires_on IS NULL OR il.expires_on>=CURRENT_DATE)),0)::text AS available_quantity,count(il.id)::int AS lot_count,count(il.id) FILTER(WHERE il.status='QUARANTINED')::int AS quarantined_lots FROM products p LEFT JOIN inventory_lots il ON il.product_id=p.id AND il.tenant_id=p.tenant_id WHERE p.tenant_id=$1 GROUP BY p.id ORDER BY p.name LIMIT 200`,[auth.tenantId]);
  return send(res,q.rows.map(x=>({productId:x.product_id,productName:x.product_name,unitCode:x.base_unit,availableQuantity:x.available_quantity,lotCount:x.lot_count,quarantinedLots:x.quarantined_lots})),cid),true;
 }
 if(method==='GET'&&path==='/api/v1/admin/procurement/reconciliation'){
  requireRole(auth,'admin');
  const q=await db.query(`WITH line_totals AS (
   SELECT po.id AS po_id,COUNT(i.id)::int AS line_count,
    COALESCE(sum(i.quantity_ordered),0)::text AS quantity_ordered,
    COALESCE(sum(i.quantity_accepted),0)::text AS quantity_accepted,
    COALESCE(sum(i.quantity_received),0)::text AS quantity_received,
    COALESCE(sum(i.quantity_quality_accepted),0)::text AS quantity_quality_accepted,
    COALESCE(sum(i.quantity_rejected),0)::text AS quantity_rejected
   FROM procurement_orders po LEFT JOIN procurement_order_items i ON i.procurement_order_id=po.id AND i.tenant_id=po.tenant_id
   WHERE po.tenant_id=$1 GROUP BY po.id
  ), payable_totals AS (
   SELECT procurement_order_id,COUNT(*)::int AS payable_count,
    COALESCE(sum(gross_minor),0)::text AS gross_minor,
    COALESCE(sum(deduction_minor),0)::text AS deduction_minor,
    COALESCE(sum(net_minor),0)::text AS net_minor,
    COALESCE(sum(net_minor) FILTER(WHERE status='OPEN'),0)::text AS open_minor,
    COALESCE(sum(net_minor) FILTER(WHERE status='IN_SETTLEMENT'),0)::text AS in_settlement_minor,
    COALESCE(sum(net_minor) FILTER(WHERE status='SETTLED'),0)::text AS settled_minor,
    COALESCE(sum(net_minor) FILTER(WHERE status='ON_HOLD'),0)::text AS on_hold_minor
   FROM farmer_payables WHERE tenant_id=$1 GROUP BY procurement_order_id
  )
  SELECT po.id,po.po_number,po.status,po.created_at,u.id AS farmer_id,u.display_name AS farmer_name,
   lt.line_count,lt.quantity_ordered,lt.quantity_accepted,lt.quantity_received,lt.quantity_quality_accepted,lt.quantity_rejected,
   COALESCE(pt.payable_count,0)::int AS payable_count,COALESCE(pt.gross_minor,'0') AS gross_minor,
   COALESCE(pt.deduction_minor,'0') AS deduction_minor,COALESCE(pt.net_minor,'0') AS net_minor,
   COALESCE(pt.open_minor,'0') AS open_minor,COALESCE(pt.in_settlement_minor,'0') AS in_settlement_minor,
   COALESCE(pt.settled_minor,'0') AS settled_minor,COALESCE(pt.on_hold_minor,'0') AS on_hold_minor
  FROM procurement_orders po JOIN users u ON u.id=po.farmer_id
  JOIN line_totals lt ON lt.po_id=po.id LEFT JOIN payable_totals pt ON pt.procurement_order_id=po.id
  WHERE po.tenant_id=$1 ORDER BY po.created_at DESC LIMIT 200`,[auth.tenantId]);
  return send(res,q.rows.map(x=>({purchaseOrderId:x.id,poNumber:x.po_number,status:x.status,createdAt:x.created_at,farmer:{id:x.farmer_id,name:x.farmer_name},lineCount:x.line_count,quantities:{ordered:String(x.quantity_ordered),farmerAccepted:String(x.quantity_accepted),received:String(x.quantity_received),qualityAccepted:String(x.quantity_quality_accepted),rejected:String(x.quantity_rejected)},payables:{count:x.payable_count,grossMinor:String(x.gross_minor),deductionMinor:String(x.deduction_minor),netMinor:String(x.net_minor),openMinor:String(x.open_minor),inSettlementMinor:String(x.in_settlement_minor),settledMinor:String(x.settled_minor),onHoldMinor:String(x.on_hold_minor)}})),cid),true;
 }
 const match=path.match(/^\/api\/v1\/admin\/procurement\/orders\/([0-9a-f-]+)\/receipts$/i);
 if(!match)return false;
 requireRole(auth,'admin');if(!uuid.test(match[1]))fail(404,'PROCUREMENT_ORDER_NOT_FOUND','Purchase order was not found.');
 if(method==='GET'){
  const q=await db.query(`SELECT gr.*,COALESCE(json_agg(json_build_object('id',gri.id,'productId',gri.product_id,'quantityReceived',gri.quantity_received::text,'quantityQualityAccepted',gri.quantity_quality_accepted::text,'quantityRejected',gri.quantity_rejected::text,'rejectionReason',gri.rejection_reason,'lotCode',gri.lot_code)) FILTER(WHERE gri.id IS NOT NULL),'[]') AS items FROM goods_receipts gr LEFT JOIN goods_receipt_items gri ON gri.goods_receipt_id=gr.id AND gri.tenant_id=gr.tenant_id WHERE gr.tenant_id=$1 AND gr.procurement_order_id=$2 GROUP BY gr.id ORDER BY gr.received_at DESC`,[auth.tenantId,match[1]]);
  return send(res,q.rows.map(x=>({id:x.id,receiptNumber:x.receipt_number,receivedAt:x.received_at,notes:x.notes,items:x.items})),cid),true;
 }
 if(method!=='POST')return false;
 const b=await bodyJson(req);if(typeof b.receiptNumber!=='string'||b.receiptNumber.trim().length<3||b.receiptNumber.trim().length>60||!Array.isArray(b.items)||b.items.length<1||b.items.length>100)fail(422,'GOODS_RECEIPT_VALIDATION','Provide a receipt number and at least one receipt line.');
 const seen=new Set();for(const item of b.items){const received=milli(item.quantityReceived),accepted=milli(item.quantityQualityAccepted),rejected=milli(item.quantityRejected);if((item.expiresOn!==undefined&&item.expiresOn!==null&&!validDate(item.expiresOn))||(item.bestBefore!==undefined&&item.bestBefore!==null&&!validDate(item.bestBefore))||(item.expiresOn&&item.bestBefore&&item.bestBefore>item.expiresOn))fail(422,'GOODS_RECEIPT_EXPIRY_INVALID','Provide valid best-before and expiry dates; best-before cannot follow expiry.');if(!uuid.test(item.procurementOrderItemId)||seen.has(item.procurementOrderItemId)||received===null||accepted===null||rejected===null||received<=0n||accepted<0n||rejected<0n||accepted+rejected!==received||(rejected>0n&&(typeof item.rejectionReason!=='string'||item.rejectionReason.trim().length<3))||(accepted>0n&&(typeof item.lotCode!=='string'||item.lotCode.trim().length<2)))fail(422,'GOODS_RECEIPT_LINE_INVALID','Each line needs a valid PO item, received quantity, accepted/rejected split, rejection reason when needed and lot code for accepted stock.');seen.add(item.procurementOrderItemId);}
 const result=await transaction(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[auth.tenantId+':grn:'+b.receiptNumber.trim()]);
  const prior=await c.query('SELECT * FROM goods_receipts WHERE tenant_id=$1 AND receipt_number=$2',[auth.tenantId,b.receiptNumber.trim()]);
  if(prior.rowCount){if(prior.rows[0].procurement_order_id!==match[1])fail(409,'RECEIPT_NUMBER_CONFLICT','This receipt number is already used for another purchase order.');const saved=await c.query('SELECT procurement_order_item_id,quantity_received::text,quantity_quality_accepted::text,quantity_rejected::text,rejection_reason,lot_code,expires_on::text,best_before::text FROM goods_receipt_items WHERE tenant_id=$1 AND goods_receipt_id=$2 ORDER BY procurement_order_item_id',[auth.tenantId,prior.rows[0].id]);const requested=b.items.map(x=>({id:x.procurementOrderItemId,received:milli(x.quantityReceived).toString(),accepted:milli(x.quantityQualityAccepted).toString(),rejected:milli(x.quantityRejected).toString(),reason:x.rejectionReason?.trim()||null,lot:x.lotCode?.trim()||null,expires:x.expiresOn||null,best:x.bestBefore||null})).sort((x,y)=>x.id.localeCompare(y.id));const existing=saved.rows.map(x=>({id:x.procurement_order_item_id,received:milli(x.quantity_received).toString(),accepted:milli(x.quantity_quality_accepted).toString(),rejected:milli(x.quantity_rejected).toString(),reason:x.rejection_reason,lot:x.lot_code,expires:x.expires_on,best:x.best_before}));if(prior.rows[0].notes!==(b.notes?.trim()||null)||JSON.stringify(existing)!==JSON.stringify(requested))fail(409,'RECEIPT_REPLAY_MISMATCH','This receipt number was already used with different receipt details.');const current=await c.query('SELECT status FROM procurement_orders WHERE id=$1 AND tenant_id=$2',[match[1],auth.tenantId]);return {id:prior.rows[0].id,receiptNumber:prior.rows[0].receipt_number,procurementOrderId:match[1],purchaseOrderStatus:current.rows[0]?.status??null,replayed:true};}
  const po=await c.query("SELECT * FROM procurement_orders WHERE id=$1 AND tenant_id=$2 AND status IN ('ACCEPTED','PARTIALLY_RECEIVED') FOR UPDATE",[match[1],auth.tenantId]);if(!po.rowCount)fail(409,'PURCHASE_ORDER_NOT_RECEIVABLE','Only accepted or partially received purchase orders can receive goods.');
  const ids=b.items.map(x=>x.procurementOrderItemId);const lines=await c.query('SELECT * FROM procurement_order_items WHERE tenant_id=$1 AND procurement_order_id=$2 AND id=ANY($3::uuid[]) FOR UPDATE',[auth.tenantId,match[1],ids]);if(lines.rowCount!==ids.length)fail(422,'PO_ITEM_INVALID','One or more receipt lines do not belong to this purchase order.');
  const gr=await c.query('INSERT INTO goods_receipts(tenant_id,receipt_number,procurement_order_id,received_by,notes) VALUES($1,$2,$3,$4,$5) RETURNING *',[auth.tenantId,b.receiptNumber.trim(),match[1],auth.userId,b.notes?.trim()||null]);
  for(const item of b.items){
   const line=lines.rows.find(x=>x.id===item.procurementOrderItemId);const received=milli(item.quantityReceived),accepted=milli(item.quantityQualityAccepted),rejected=milli(item.quantityRejected),remaining=milli(line.quantity_accepted)-milli(line.quantity_quality_accepted);
   if(accepted>remaining)fail(409,'RECEIPT_QUANTITY_EXCEEDED','Quality-accepted quantity exceeds the remaining accepted quantity for this PO line.');
   const receiptItem=await c.query('INSERT INTO goods_receipt_items(tenant_id,goods_receipt_id,procurement_order_item_id,product_id,quantity_received,quantity_quality_accepted,quantity_rejected,rejection_reason,lot_code,expires_on,best_before) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',[auth.tenantId,gr.rows[0].id,line.id,line.product_id,Number(received)/1000,Number(accepted)/1000,Number(rejected)/1000,item.rejectionReason?.trim()||null,item.lotCode?.trim()||null,item.expiresOn||null,item.bestBefore||null]);
   await c.query('UPDATE procurement_order_items SET quantity_received=quantity_received+$1,quantity_quality_accepted=quantity_quality_accepted+$2,quantity_rejected=quantity_rejected+$3 WHERE id=$4 AND tenant_id=$5',[Number(received)/1000,Number(accepted)/1000,Number(rejected)/1000,line.id,auth.tenantId]);
   await c.query('UPDATE farmer_listings SET allocated_quantity=GREATEST(0,allocated_quantity-$1) WHERE id=$2 AND tenant_id=$3',[Number(received)/1000,line.listing_id,auth.tenantId]);
   if(accepted>0n){const farmer=await c.query('SELECT farmer_id FROM procurement_orders WHERE id=$1 AND tenant_id=$2',[match[1],auth.tenantId]);const gross=(BigInt(line.unit_price_minor)*accepted+500n)/1000n;await c.query("INSERT INTO farmer_payables(tenant_id,farmer_id,procurement_order_id,goods_receipt_item_id,quantity_accepted,gross_minor,net_minor) VALUES($1,$2,$3,$4,$5,$6,$6) ON CONFLICT(goods_receipt_item_id) DO NOTHING",[auth.tenantId,farmer.rows[0].farmer_id,match[1],receiptItem.rows[0].id,Number(accepted)/1000,String(gross)]);}
   if(accepted>0n){const lot=await c.query("INSERT INTO inventory_lots(tenant_id,product_id,goods_receipt_item_id,lot_code,quantity_received,quantity_available,quantity_on_hand,location_id,expires_on,best_before,status) VALUES($1,$2,$3,$4,$5,$5,$5,(SELECT id FROM inventory_locations WHERE tenant_id=$1 AND code='MAIN'),$6,$7,'AVAILABLE') RETURNING *",[auth.tenantId,line.product_id,receiptItem.rows[0].id,item.lotCode.trim(),Number(accepted)/1000,receiptItem.rows[0].expires_on,receiptItem.rows[0].best_before]);await c.query("INSERT INTO inventory_ledger(tenant_id,lot_id,product_id,location_id,event_type,quantity_on_hand_delta,quantity_available_delta,reference_type,reference_id,reason,actor_id,correlation_id) VALUES($1,$2,$3,$4,'RECEIPT',$5,$5,'GOODS_RECEIPT',$6,'Accepted goods receipt', $7,$8)",[auth.tenantId,lot.rows[0].id,line.product_id,lot.rows[0].location_id,Number(accepted)/1000,gr.rows[0].id,auth.userId,cid]);}
  }
  const totals=await c.query('SELECT bool_and(quantity_quality_accepted>=quantity_accepted) AS complete FROM procurement_order_items WHERE tenant_id=$1 AND procurement_order_id=$2',[auth.tenantId,match[1]]);
  const status=totals.rows[0].complete?'RECEIVED':'PARTIALLY_RECEIVED';
  await c.query('UPDATE procurement_orders SET status=$1,updated_at=now() WHERE id=$2 AND tenant_id=$3',[status,match[1],auth.tenantId]);
  await audit(c,auth,cid,'goods_receipt.posted','goods_receipt',gr.rows[0].id,{receiptNumber:b.receiptNumber.trim(),lineCount:b.items.length,procurementOrderId:match[1],purchaseOrderStatus:status});
  return {id:gr.rows[0].id,receiptNumber:gr.rows[0].receipt_number,procurementOrderId:match[1],purchaseOrderStatus:status,replayed:false};
 });
 return send(res,result,cid),true;
}
