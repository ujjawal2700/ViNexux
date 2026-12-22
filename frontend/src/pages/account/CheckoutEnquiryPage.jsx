import { accountIdentity } from '../../../../shared/accountIdentity.js';
import CheckoutSteps from '../../components/checkout/CheckoutSteps';
import CartOfferRewards from '../../components/products/CartOfferRewards';
import contentService from '../../services/contentService';
import { SHIPPING_METHODS, PAYMENT_METHODS } from '../../../../shared/checkoutOptions.js';
import { productLineKey } from '../../../../shared/productVariants.js';
import { normalizeEnquiryPhone, validateEnquiryContact } from '../../utils/enquiryValidation';
import { isOutOfStock } from '../../utils/inventory';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import cartService from '../../services/cartService';
import enquiryService from '../../services/enquiryService';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { Image } from '../../components/ui/Image';
import { AddressPicker } from '../../components/address/AddressPicker';
import {
  Truck,
  Landmark,
  Bus,
  QrCode,
  Copy,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';

export const CheckoutEnquiryPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const whatsapp = searchParams.get('channel') === 'whatsapp';
  const requestId = useRef(crypto.randomUUID());
  const [savedWhatsApp, setSavedWhatsApp] = useState(null);
  const { user } = useAuth();
  const toast = useToast();

  const submitting = useRef(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [editingContact, setEditingContact] = useState(false);
  const reportErrors = (errors) => {
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (Object.keys(errors).some(key => ['contactName','contactEmail','contactPhone','whatsappNumber'].includes(key))) setEditingContact(true);
    requestAnimationFrame(() => {
      const element = document.getElementById(`enquiry-${first?.startsWith('deliveryAddress') ? 'addressId' : first}`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' }); element?.focus();
    });
    toast.error(errors[first]);
  };

  const [cart, setCart] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Delivery address is picked from the saved address book (see
  // AddressPicker) - no more ad hoc typing at checkout.
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [contact, setContact] = useState({
    fullName: user?.fullName || user?.name || '',
    email: user?.email || '',
    phone: normalizeEnquiryPhone(user?.phone),
  });
  const [deliveryAddress, setDeliveryAddress] = useState({ line1: '', line2: '', city: '', state: '', pincode: '' });

  // WhatsApp number to reach the submitter on - there's no WhatsApp
  // Business API integration, so admin follows up via a wa.me deep link
  // (see admin enquiry pages) instead of an automated send. Pre-filled
  // from the account phone when it looks like a valid mobile number, but
  // editable since a customer's WhatsApp number can differ.
  const [whatsappNumber, setWhatsappNumber] = useState(() =>
    normalizeEnquiryPhone(user?.phone)
  );
  const [whatsappError, setWhatsappError] = useState(null);

  // The authenticated profile can arrive after the first render on a reload.
  // Fill still-empty fields without replacing edits made in this form.
  useEffect(() => {
    if (!user) return;
    setContact((current) => ({
      fullName: current.fullName || user.fullName || user.name || '',
      email: current.email || user.email || '',
      phone: current.phone || normalizeEnquiryPhone(user.phone),
    }));
    setWhatsappNumber((current) => current || normalizeEnquiryPhone(user.phone));
  }, [user?.fullName, user?.name, user?.email, user?.phone]);

  const contactComplete = Object.keys(validateEnquiryContact(contact)).length === 0 && /^[6-9]\d{9}$/.test(normalizeEnquiryPhone(whatsappNumber));
  const [message, setMessage] = useState('');
  const [shippingMethod, setShippingMethod] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [bankAccounts, setBankAccounts] = useState([]);
  useEffect(() => {
    let active = true;
    contentService.getFooterContent().then(res => { if (active) setBankAccounts((res.data?.footer || res.footer || {}).bankAccounts || []); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const bank = bankAccounts.find(account => account.accountNumber);
  const upi = bankAccounts.find(account => account.upiId);


  const fetchCartAndVerify = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await cartService.getCart();
      const cartData = res.data?.cart || res.cart || res.data;
      let selectedIds = [];
      try {
        const stored = JSON.parse(sessionStorage.getItem('vinexus_enquiry_selected_products') || '[]');
        if (Array.isArray(stored)) selectedIds = stored;
      } catch { /* Ignore invalid stale selection state. */ }
      const allItems = cartData?.items || [];
      const items = selectedIds.length
        ? allItems.filter((item) => selectedIds.includes(productLineKey(item.productId, item.variantId)))
        : allItems;

      if (!items || items.length === 0) {
        toast.info('Your cart is empty. Please add products before checking out.');
        navigate('/cart');
        return;
      }

      if (items.some(item => isOutOfStock(item.productId))) {
        toast.info('An item is out of stock. Send an availability enquiry from its product page.');
        navigate('/cart'); return;
      }
      setCart({ ...cartData, items });
    } catch (err) {
      console.error('Checkout cart verification error:', err);
      setError('Unable to load cart items for checkout.');
    } finally {
      setIsLoading(false);
    }
  }, [navigate, toast]);

  useEffect(() => {
    fetchCartAndVerify();
  }, [fetchCartAndVerify]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const handleSubmitEnquiry = async (e) => {
    e.preventDefault();

    if (submitting.current) return;
    const errors = validateEnquiryContact(contact);
    if (!shippingMethod) errors.shippingMethod = 'Please choose a shipping method.';
    if (!paymentMethod) errors.paymentMethod = 'Please choose a payment method.';
    if (!selectedAddressId) errors.addressId = 'Please select or add a delivery address.';
    if (selectedAddressId && (!deliveryAddress.line1.trim() || !deliveryAddress.city.trim() || !deliveryAddress.state.trim() || !/^\d{6}$/.test(deliveryAddress.pincode))) errors.addressId = 'Please edit the saved delivery address and enter a valid address and 6-digit pincode.';
    const cleanedWhatsapp = normalizeEnquiryPhone(whatsappNumber);
    if (!/^[6-9]\d{9}$/.test(cleanedWhatsapp)) errors.whatsappNumber = 'Please enter a valid 10-digit WhatsApp number.';
    if (message.trim().length > 1000) errors.message = 'Message cannot exceed 1000 characters.';
    setWhatsappError(errors.whatsappNumber || null);
    if (Object.keys(errors).length) { reportErrors(errors); return; }
    setFieldErrors({});
    submitting.current = true;
    // Reserve the tab during the user gesture so browsers can open it after saving.
    const chatWindow = whatsapp ? window.open('about:blank', '_blank') : null;
    if (chatWindow) chatWindow.opener = null;

    try {
      setIsSubmitting(true);
      const payload = {
        shippingMethod, paymentMethod, paymentReference: paymentReference.trim() || undefined,
        addressId: selectedAddressId,
        contactName: contact.fullName.trim(),
        contactEmail: contact.email.trim().toLowerCase(),
        contactPhone: normalizeEnquiryPhone(contact.phone),
        deliveryAddress,
        selectedProductIds: items.map((item) => productLineKey(item.productId, item.variantId)),
        whatsappNumber: cleanedWhatsapp,
        message: message.trim() || undefined,
      };

      const res = whatsapp
        ? await enquiryService.createWhatsAppOrder({ ...payload, requestId: requestId.current })
        : await enquiryService.createEnquiry(payload);
      const createdEnquiry = res.data?.enquiry || res.enquiry || res.data;

      if (whatsapp) {
        const whatsappUrl = res.data?.whatsappUrl;
        setSavedWhatsApp({ enquiry: createdEnquiry, whatsappUrl });
        sessionStorage.removeItem('vinexus_enquiry_selected_products');
        if (whatsappUrl && chatWindow) chatWindow.location.replace(whatsappUrl);
        else chatWindow?.close();
        return;
      }

      toast.success(`Order #${createdEnquiry.enquiryNumber || 'VNX'} received successfully!`);
      sessionStorage.removeItem('vinexus_enquiry_selected_products');

      const enquiryId = createdEnquiry._id || createdEnquiry.id;
      if (enquiryId) {
        navigate(`/account/orders/${enquiryId}`);
      } else {
        navigate('/account/orders');
      }
    } catch (err) {
      chatWindow?.close();
      console.error('Enquiry submission error:', err);
      const data = err.response?.data;
      const details = data?.details || data?.error?.details || [];
      if (details.length) {
        reportErrors(Object.fromEntries(details.map(detail => [detail.path, detail.message])));
      } else {
        toast.error(data?.message || 'Failed to submit enquiry. Please try again.');
      }
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const items = cart?.items || [];
  const subtotal = items.reduce((sum, item) => {
    const price = item.priceSnapshot !== undefined ? item.priceSnapshot : 0;
    return sum + price * (item.quantity || 1);
  }, 0);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-6 bg-background">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <Skeleton className="h-64 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <ErrorState title="Checkout Error" description={error} onRetry={fetchCartAndVerify} />
      </div>
    );
  }

  if (savedWhatsApp) return <div className="mx-auto max-w-xl space-y-5 px-4 py-12">
    <h1 className="text-2xl font-bold">WhatsApp order details saved</h1>
    <p>Reference: {savedWhatsApp.enquiry.enquiryNumber}. Our team has your details and can follow up even if you do not send the WhatsApp message.</p>
    {savedWhatsApp.whatsappUrl && <a className="inline-block rounded-lg bg-emerald-700 px-5 py-3 font-bold text-white" href={savedWhatsApp.whatsappUrl} target="_blank" rel="noopener noreferrer">Continue to WhatsApp</a>}
    <Link className="block font-semibold text-primary" to={`/account/orders/${savedWhatsApp.enquiry._id}`}>View saved order details</Link>
  </div>;

  return <div className="checkout-studio">
    <CheckoutSteps step={2} />
    <div className="checkout-page-title"><div><p className="checkout-eyebrow">ONE LAST STEP</p><h1>Make it yours.</h1><p>Choose how your order reaches you and how you’d like to pay.</p></div><Link to="/cart"><ArrowLeft size={14} />Edit your cart</Link></div>
    <form noValidate onSubmit={handleSubmitEnquiry} className="checkout-layout">
      <div className="checkout-main">
        <section className="checkout-panel"><div className="checkout-section-title"><span>01</span><div><h2>Contact & delivery</h2><p>Where should we send your order?</p></div></div>
          <div className="checkout-contact-delivery">
          <div className="checkout-contact-block">
          {contactComplete && !editingContact ? <div className="checkout-contact-summary"><div><strong>{accountIdentity({ ...user, fullName: contact.fullName }).label}</strong><p>{contact.email}</p><p>{contact.phone}{whatsappNumber !== contact.phone ? ` · WhatsApp ${whatsappNumber}` : ''}</p></div><button type="button" onClick={() => setEditingContact(true)}>Edit contact details</button></div> : <>
          <div className="checkout-contact-grid" onFocusCapture={() => setEditingContact(true)}>
            <Input id="enquiry-contactName" name="contactName" error={fieldErrors.contactName} label="Full Name" value={contact.fullName} onChange={e => setContact({ ...contact, fullName: e.target.value })} />
            <Input id="enquiry-contactEmail" name="contactEmail" error={fieldErrors.contactEmail} label="Email" type="email" value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} />
            <Input id="enquiry-contactPhone" name="contactPhone" error={fieldErrors.contactPhone} label="Phone" type="tel" value={contact.phone} onChange={e => setContact({ ...contact, phone: normalizeEnquiryPhone(e.target.value).slice(0,10) })} />
            <Input id="enquiry-whatsappNumber" label="WhatsApp contact number" type="tel" value={whatsappNumber} onChange={e => { setWhatsappNumber(normalizeEnquiryPhone(e.target.value).slice(0,10)); setWhatsappError(null); }} error={whatsappError || fieldErrors.whatsappNumber} />
          </div>
          {contactComplete && <button type="button" className="checkout-done" onClick={() => setEditingContact(false)}>Done</button>}</>}
          </div>
          <div id="enquiry-addressId" tabIndex={-1} className="checkout-address"><h3>Delivery Address</h3>
            {Object.entries(fieldErrors).filter(([key]) => key === 'addressId' || key.startsWith('deliveryAddress')).map(([key,value]) => <p role="alert" key={key}>{value}</p>)}
            <AddressPicker compact selectedAddressId={selectedAddressId} onSelect={(id,address) => { setSelectedAddressId(id); if(address) setDeliveryAddress({ line1:address.line1 || '',line2:address.line2 || '',city:address.city || '',state:address.state || '',pincode:address.pincode || '' }); }} />
          </div>
          </div>
        </section>
        <section className="checkout-panel"><div className="checkout-section-title"><span>02</span><div><h2>Shipping method</h2><p>A little flexibility for the way you receive your order.</p></div></div>
          <fieldset id="enquiry-shippingMethod" tabIndex={-1} className="checkout-choices"><legend className="sr-only">Shipping method</legend>
            {Object.entries(SHIPPING_METHODS).map(([value,label]) => { const Icon=value === 'courier' ? Truck : Bus; return <label key={value} className={`checkout-choice ${shippingMethod === value ? 'is-selected' : ''}`}><input required type="radio" name="shippingMethod" value={value} checked={shippingMethod === value} onChange={() => { setShippingMethod(value); setFieldErrors(current => ({...current,shippingMethod:null})); }} /><Icon size={21} strokeWidth={1.5} /><span><strong>{label}</strong><small>{value === 'courier' ? 'Delivered to your selected address.' : 'Transport freight is payable to the carrier.'}</small></span></label>; })}
          </fieldset>{fieldErrors.shippingMethod && <p role="alert" className="checkout-error">{fieldErrors.shippingMethod}</p>}
          <p className="checkout-footnote">Courier charges and dispatch arrangements will be confirmed by our team.</p>
        </section>
        <section className="checkout-panel"><div className="checkout-section-title"><span>03</span><div><h2>Payment method</h2><p>Transfer directly to VI Nexus.</p></div></div>
          <fieldset id="enquiry-paymentMethod" tabIndex={-1} className="checkout-choices"><legend className="sr-only">Payment method</legend>
            {Object.entries(PAYMENT_METHODS).map(([value,label]) => { const Icon=value === 'bank' ? Landmark : QrCode; return <label key={value} className={`checkout-choice ${paymentMethod === value ? 'is-selected' : ''}`}><input required type="radio" name="paymentMethod" value={value} checked={paymentMethod === value} onChange={() => { setPaymentMethod(value); setFieldErrors(current => ({...current,paymentMethod:null})); }} /><Icon size={21} strokeWidth={1.5} /><span><strong>{label}{value === 'upi' && upi?.upiId ? `: ${upi.upiId}` : ''}</strong><small>{value === 'bank' ? 'Pay from your bank account.' : 'Use your preferred UPI app.'}</small></span></label>; })}
          </fieldset>{fieldErrors.paymentMethod && <p role="alert" className="checkout-error">{fieldErrors.paymentMethod}</p>}
          {paymentMethod && <div className="checkout-transfer">
            {paymentMethod === 'bank' ? bank ? <dl>{[['Account holder',bank.accountName],['Bank',bank.bankName],['Account number',bank.accountNumber],['IFSC',bank.ifscCode]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl> : <p>Our team will share bank transfer details when confirming your order.</p> : upi?.upiId ? <div className="checkout-upi"><span><small>UPI ID</small><strong>{upi.upiId}</strong></span><button type="button" aria-label="Copy UPI ID" onClick={async () => { try { await navigator.clipboard.writeText(upi.upiId); toast.success('UPI ID copied.'); } catch { toast.info('Select the UPI ID to copy it.'); } }}><Copy size={15} />Copy</button></div> : <p>Our team will share the UPI ID when confirming your order.</p>}
            <Input id="enquiry-paymentReference" label="Transaction / UTR reference (optional)" value={paymentReference} maxLength={150} error={fieldErrors.paymentReference} onChange={e => setPaymentReference(e.target.value)} />
            <p className="checkout-footnote">Selecting a method does not confirm payment. Our team will verify your transfer.</p>
          </div>}
        </section>
        <section className="checkout-panel checkout-notes"><h2>Anything else we should know?</h2><Textarea id="enquiry-message" label="Order notes (optional)" error={fieldErrors.message} maxLength={1000} placeholder="Delivery instructions or a note for our team…" value={message} onChange={e => setMessage(e.target.value)} rows={3} /></section>
      </div>
      <aside className="checkout-summary checkout-panel"><p className="checkout-eyebrow">YOUR SELECTION</p><h2>Order summary</h2>
        <div className="checkout-summary-items">{items.map((item,index) => <div key={productLineKey(item.productId,item.variantId) || index}><Image src={item.productId?.images?.[0]?.url} alt={item.productId?.name || 'Product'} className="checkout-summary-image" /><span><strong>{item.productId?.name || 'Equipment'}</strong><small>{item.quantity} × {formatCurrency(item.priceSnapshot || 0)}</small></span><b>{formatCurrency((item.priceSnapshot || 0)*item.quantity)}</b></div>)}</div>
        <Link to="/cart" className="checkout-edit">Edit items<ArrowRight size={13} /></Link>
        <CartOfferRewards items={items} />
        <p className="checkout-footnote">Shipping charges are confirmed separately.</p>
        <Link className="checkout-channel" to={whatsapp ? "/account/checkout-enquiry" : "/account/checkout-enquiry?channel=whatsapp"}>{whatsapp ? 'Place order on the website instead' : 'Prefer to send your order via WhatsApp?'}</Link>
        <p className="checkout-assurance"><ShieldCheck size={15} /><span>Saved to your account. Our team will confirm availability, delivery and payment.</span></p>
      </aside>
      <div className="checkout-actionbar" role="region" aria-label="Order actions">
        <div className="checkout-actionbar-inner">
          <div className="checkout-total"><span>Product total</span><strong>{formatCurrency(subtotal)}</strong></div>
          <Button className="checkout-submit" type="submit" isLoading={isSubmitting} isDisabled={isSubmitting} rightIcon={<ArrowRight size={16} />}>{whatsapp ? 'Save & Open WhatsApp' : 'Place order'}</Button>
        </div>
      </div>
    </form>
  </div>;
};

export default CheckoutEnquiryPage;
