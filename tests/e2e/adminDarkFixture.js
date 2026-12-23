// Populated admin fixtures so tables, status badges and flags render in the
// dark-appearance audit instead of empty states.
import { cctvCatalog, quoteCustomerFixture, quoteSettingsFixture, quoteSelectionFixture } from '../fixtures/cctvQuote.js';
import { calculateCctvQuote } from '../../shared/cctvQuote.js';
import { calculateManualQuotation } from '../../shared/adminQuotation.js';
const id = n => `507f1f77bcf86cd7994390${String(n).padStart(2,'0')}`;
const now = new Date().toISOString();
const user = (n, role='customer', extra={}) => ({_id:id(n),fullName:`Person ${n}`,name:`Person ${n}`,email:`p${n}@example.test`,phone:`98765000${String(n).padStart(2,'0')}`,role,accountStatus:['active','blocked','pending'][n%3],status:['active','blocked','pending'][n%3],isActive:n%2===0,createdAt:now,lastLoginAt:now,...extra});
const statuses=['new','in-progress','completed','closed','spam','cancelled'];
const types=['order','order','out-of-stock','on-demand','order','order'];
const enquiry = n => ({_id:id(n),enquiryNumber:`ORD-${100+n}`,status:statuses[n%6],enquiryType:types[n%6],source:n%2?'whatsapp':'storefront',userType:n%2?'dealer':'customer',contactName:`Buyer ${n}`,contactEmail:`b${n}@example.test`,contactPhone:'9876543210',userId:user(n),createdAt:now,updatedAt:now,items:[{productId:id(50),productName:'Dome camera 2MP',quantity:2,priceShown:1500,isReward:n%3===0}],orderDocuments:n%2?[{_id:id(70),kind:'invoice',name:'invoice.pdf',productIds:[]}]:[],dispatch:{invoiceNumber:n%2?'INV-1':'',courier:'',docketNumber:'',boxes:0},notes:[],customerReplies:[],unreadCount:n%3,totalAmount:3000});
const dealer = n => ({_id:id(20+n),status:['pending','approved','rejected','resubmitted'][n%4],kycReviewAction:n%4===2?'revoked':'',businessName:`Dealer Co ${n}`,gstNumber:'27ABCDE1234F1Z5',userId:user(20+n,'dealer'),user:user(20+n,'dealer'),dealerDiscountPercent:5,createdAt:now,documents:[]});
const product = n => ({_id:id(40+n),name:`Camera model ${n}`,sku:`SKU-${n}`,modelNumber:`M-${n}`,standardPrice:1500,dealerPrice:1300,stockQuantity:[0,3,40,12][n%4],lowStock:n%4===1,stockStatus:['out-of-stock','low-stock','in-stock','in-stock'][n%4],isActive:n%3!==0,isFeatured:n%2===0,onDemand:n%5===0,images:[],brandId:{_id:id(90),name:'Acme'},categoryId:{_id:id(91),name:'Cameras'},createdAt:now});
const quoteBase = {__v:0,seller:quoteSettingsFixture.seller,terms:quoteSettingsFixture.terms,messages:[],revisions:[],createdAt:now,expiresAt:now};
const cctvQuote = {...quoteBase,_id:id(95),quoteNumber:'VNQ-2026-DARK',selection:quoteSelectionFixture,customer:quoteCustomerFixture,pricing:calculateCctvQuote(cctvCatalog,quoteSelectionFixture,quoteSettingsFixture),status:'new',emailStatus:'sent'};
const customerQuote = n => ({...quoteBase,_id:id(96+n),title:`Warehouse option ${n}`,quoteNumber:`VNQ-ADM-00${n}`,source:'admin',status:['open','sent','accepted'][n%3],sentAt:n%3?now:null,selection:{state:'Rajasthan'},customer:{name:`Person ${n}`,email:`p${n}@example.test`,phone:'9876543210',address:'Kota'},pricing:calculateManualQuotation([{name:'Security camera',quantity:2,unitPrice:100}],18,'Rajasthan','Rajasthan')});
const pagination = {page:1,limit:20,total:6,pages:1,totalPages:1};
const ok = data => ({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
export async function mockPopulatedAdmin(page){
  await page.route(/\/api\/admin\/(orders|enquiries)(\?.*)?$/, r => r.fulfill(ok({enquiries:Array.from({length:6},(_,i)=>enquiry(i+1)),pagination,counts:{new:2,'in-progress':1}})));
  await page.route(/\/api\/admin\/(orders|enquiries)\/[a-f0-9]{24}$/, r => r.fulfill(ok({enquiry:enquiry(1)})));
  await page.route(/\/api\/admin\/dealers(\?.*)?$/, r => r.fulfill(ok({dealers:Array.from({length:4},(_,i)=>dealer(i)),pagination})));
  await page.route(/\/api\/admin\/(customers|installers)(\?.*)?$/, r => r.fulfill(ok({customers:Array.from({length:4},(_,i)=>user(30+i)),installers:Array.from({length:3},(_,i)=>user(35+i,'installer')),pagination})));
  await page.route(/\/api\/admin\/products(\?.*)?$/, r => r.fulfill(ok({products:Array.from({length:6},(_,i)=>product(i)),pagination})));
  await page.route(/\/api\/admin\/sessions(\?.*)?$/, r => r.fulfill(ok({sessions:Array.from({length:3},(_,i)=>({_id:id(60+i),userId:user(i),userType:['admin','customer','dealer'][i],isActive:i!==1,revokedAt:i===1?now:null,createdAt:now,expiresAt:now,ipAddress:'127.0.0.1',userAgent:'Chrome'})),pagination})));
  await page.route(/\/api\/admin\/dashboard(\?.*)?$/, r => r.fulfill(ok({stats:{totalProducts:42,totalCustomers:12,totalDealers:5,pendingDealers:2,totalEnquiries:9,lowStockProducts:3},orders:{total:8,new:2,whatsapp:5,pos:3},recentEnquiries:Array.from({length:4},(_,i)=>enquiry(i+1)),pendingDealers:[dealer(0)],lowStock:[product(1)],outOfStock:[product(0)]})));
  await page.route(/\/api\/admin\/super-admins(\?.*)?$/, r => r.fulfill(ok({admins:Array.from({length:3},(_,i)=>user(80+i,'admin',{isSuperAdmin:true})),total:3,pages:1})));
  await page.route(/\/api\/admin\/access\/roles(\?.*)?$/, r => r.fulfill(ok({roles:[{_id:id(84),name:'Order desk',description:'Orders only',permissions:{orders:{read:true,write:true}},employeeCount:2}]})));
  await page.route(/\/api\/admin\/access\/employees(\?.*)?$/, r => r.fulfill(ok({employees:Array.from({length:2},(_,i)=>user(85+i,'admin',{isEmployee:true,accessRoleId:{_id:id(84),name:'Order desk'}})),total:2,pages:1})));
  await page.route(/\/api\/admin\/access\/logs(\?.*)?$/, r => r.fulfill(ok({logs:Array.from({length:3},(_,i)=>({_id:id(87+i),action:['update','create','delete'][i],section:'orders',status:['success','success','failed'][i],actorId:user(1,'admin'),actorRole:'admin',summary:'Updated order status',records:[{id:id(1),label:'ORD-101'}],createdAt:now})),total:3,pages:1})));
  await page.route(/\/api\/admin\/customer-quotations(\?.*)?$/, r => r.fulfill(ok({quotes:[0,1,2].map(customerQuote),pagination:{total:3,totalPages:1,page:1}})));
  await page.route(/\/api\/admin\/quotations\/[a-f0-9]{24}$/, r => r.fulfill(ok({quote:cctvQuote})));
}
