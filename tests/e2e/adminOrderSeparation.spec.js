import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id='507f1f77bcf86cd799439011';
const record={_id:id,enquiryNumber:'ORD-100',source:'storefront',enquiryType:'order',userType:'installer',status:'new',contactName:'Installer Buyer',contactEmail:'installer@example.test',createdAt:'2026-12-17T10:00:00Z',items:[]};
test('separate orders and enquiry sections use separate queues and visible sidebar hover',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');
 await page.route('**/api/admin/orders?*',route=>route.fulfill({json:{success:true,data:{enquiries:[record],pagination:{total:1,totalPages:1}}}}));
 await page.route('**/api/admin/enquiries?*',route=>route.fulfill({json:{success:true,data:{enquiries:[{...record,_id:'507f1f77bcf86cd799439012',enquiryNumber:'ENQ-100',enquiryType:'out-of-stock'}],pagination:{total:1,totalPages:1}}}}));
 await page.goto('/admin/orders');await expect(page.getByRole('heading',{name:'Orders',exact:true})).toBeVisible();await expect(page.getByText('ORD-100',{exact:true})).toBeVisible();await expect(page.getByText('ENQ-100',{exact:true})).toHaveCount(0);
 const nav=page.getByRole('navigation',{name:'Admin sections'});await expect(nav.getByRole('link',{name:'B2B Enquiries',exact:true})).toHaveCount(0);await expect(nav.getByRole('link',{name:'B2C Enquiries',exact:true})).toHaveCount(0);
 const enquiries=nav.getByRole('link',{name:'Enquiry',exact:true});const before=await enquiries.evaluate(el=>getComputedStyle(el).backgroundColor);await enquiries.hover();await expect.poll(()=>enquiries.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(before);await enquiries.click();
 await expect(page).toHaveURL('/admin/enquiries');await expect(page.getByRole('heading',{name:'Enquiry',exact:true})).toBeVisible();await expect(page.getByText('ENQ-100',{exact:true})).toBeVisible();await expect(page.getByText('ORD-100',{exact:true})).toHaveCount(0);
 await expect(nav.getByRole('link',{name:'Order on WhatsApp',exact:true})).toHaveAttribute('href','/admin/whatsapp-orders');
});
test('notifications stack, retain customer metadata through reload, and dismiss independently',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');await page.goto('/admin/products');await page.getByRole('button',{name:/Enable alert sound|Test alert sound/}).click();
 await page.route(`**/api/admin/enquiries/${id}`,route=>route.fulfill({json:{success:true,data:{enquiry:record}}}));
 const arrivals=['customer','dealer','installer'].map((type,index)=>({title:'New order received',data:{type:'admin-arrival',arrivalId:`order-${index}`,link:`/admin/orders/${id}`,customerName:`Buyer ${index}`,customerType:type,orderNumber:`ORDER-${index}`}}));
 await page.evaluate(arrivals=>arrivals.forEach(detail=>window.dispatchEvent(new CustomEvent('vinexus-push',{detail}))),arrivals);
 const cards=page.getByRole('status',{name:'New order or enquiry'});await expect(cards).toHaveCount(3);
 const stack=page.getByRole('complementary',{name:'Incoming notifications'});await expect(stack).toContainText('B2B');await expect(stack).toContainText('B2C');await expect(stack).toContainText('Installer');
 await page.waitForTimeout(6500);await expect(cards).toHaveCount(3);await page.reload();await expect(cards).toHaveCount(3);
 await page.getByRole('button',{name:'Dismiss order notification ORDER-1',exact:true}).click();await expect(cards).toHaveCount(2);await expect(stack).not.toContainText('ORDER-1');
 await cards.filter({hasText:'ORDER-2'}).getByRole('link').click();await expect(page).toHaveURL(`/admin/orders/${id}`);await expect(cards).toHaveCount(1);await expect(stack).toContainText('ORDER-0');
 await page.screenshot({path:'/tmp/vinexus-persistent-order-notifications.png'});
});
