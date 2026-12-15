import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import './checkout.css';
export default function CheckoutSteps({ step }) {
  return <nav aria-label="Order progress" className="checkout-steps">
    <Link to="/cart" aria-current={step === 1 ? 'step' : undefined} className={step === 1 ? 'is-current' : 'is-complete'}><i>{step === 2 ? <Check size={13} /> : '01'}</i><span>Your cart</span></Link>
    <ChevronRight size={14} aria-hidden="true" /><span aria-current={step === 2 ? 'step' : undefined} className={step === 2 ? 'is-current' : ''}><i>02</i><span>Delivery & payment</span></span>
  </nav>;
}
