import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check } from 'lucide-react';
import Logo from '../ui/Logo';
import './auth.css';

export default function AuthShell({ children, title, description, admin = false, wide = false, steps, currentStep = 1 }) {
  return (
    <section className={`auth-scene ${admin ? 'auth-scene-admin' : ''}`}>
      <div className={`auth-wrap ${wide ? 'auth-wrap-wide' : ''}`}>
        <div className="auth-brand"><Link to="/" aria-label="Go to home"><Logo className="h-12 w-auto max-w-[220px] object-contain" /></Link></div>
        <header className="auth-heading">
          {admin && <p className="auth-portal-label">Administrator access</p>}
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        <div className={`auth-frame ${wide ? 'auth-frame-wide' : ''}`}>
          {steps && <ol className="auth-progress" aria-label="Account setup progress">{steps.map((label, index) => <li key={label} aria-current={currentStep === index + 1 ? 'step' : undefined} className={currentStep >= index + 1 ? 'is-current' : ''}><span>{currentStep > index + 1 ? <Check size={12} /> : index + 1}</span>{label}</li>)}</ol>}
          <div className="auth-fields">{children}</div>
        </div>
        <div className="auth-bottomline"><Link to="/"><ArrowLeft size={13} /> Back to store</Link><Link to="/privacy">Privacy policy <ArrowUpRight size={12} /></Link></div>
      </div>
    </section>
  );
}
