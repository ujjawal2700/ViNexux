import { useState } from 'react';
import { Segmented } from './EditorControls';

// The store's own light and dark colours (styles/appearance.css), set here so
// the preview does not follow the admin panel's theme.
const palettes = {
  Light: { '--store-primary': '#800020', '--store-background': '#f7f8fa', '--store-surface': '#fff', '--store-text': '#232b3a', '--store-muted': '#5f6b7c', '--store-border': '#dfe4ec' },
  Dark: { '--store-primary': '#f2a1bb', '--store-background': '#121722', '--store-surface': '#1c2230', '--store-text': '#eef1f7', '--store-muted': '#b0bacb', '--store-border': '#364154' },
};

const Spot = ({ label, className = '', children }) => <figure className={`flex min-w-0 flex-col ${className}`}>
  <div className="flex flex-1 items-center justify-center">{children}</div>
  <figcaption className="mt-2 text-center text-xs text-[var(--store-muted)]">{label}</figcaption>
</figure>;
const Line = ({ className }) => <span aria-hidden="true" className={`block rounded bg-[var(--store-border)] ${className}`} />;

/** Shows a brand logo at the sizes the storefront uses. Keep each box in step with the component named beside it. */
export default function StorefrontLogoPreview({ src, brandName }) {
  const [theme, setTheme] = useState('Light');
  const name = brandName?.trim() || 'Brand name';
  const logo = (place, className) => <img src={src} alt={`${name} logo on the ${place}`} className={className} />;
  return <section aria-label="Storefront preview">
    <div className="mb-2 flex items-center justify-between gap-3">
      <h3 className="text-xs font-semibold">How it looks in the store</h3>
      <Segmented label="Preview theme" name="logo-preview-theme" value={theme} onChange={setTheme} options={Object.keys(palettes).map(value => ({ value, label: value }))} />
    </div>
    <div style={palettes[theme]} className="grid grid-cols-2 gap-x-3 gap-y-5 rounded-lg border border-[var(--store-border)] bg-[var(--store-background)] p-3 text-[var(--store-text)]">
      {/* BrandCarousel */}
      <Spot label="Home page brand row" className="col-span-2">
        <div className="flex w-full items-center justify-center gap-3">
          <Line className="h-6 w-16 shrink-0" />
          <div className="flex h-16 w-28 shrink-0 items-center px-3"><div className="h-12 w-full">{logo('home page', 'h-full w-full object-contain')}</div></div>
          <Line className="h-6 w-16 shrink-0" />
        </div>
      </Spot>
      {/* BrandsPage */}
      <Spot label="Brands page">
        <div className="flex aspect-square w-full max-w-[150px] items-center justify-center rounded-lg border border-[var(--store-border)] bg-[var(--store-surface)] p-3">{logo('brands page', 'h-16 w-full object-contain')}</div>
      </Spot>
      {/* ProductCard */}
      <Spot label="Product card">
        <div className="w-full max-w-[190px] rounded-xl border border-[var(--store-border)] bg-[var(--store-surface)]">
          <Line className="m-3 h-14" />
          <div className="space-y-1.5 border-t border-[var(--store-border)] p-3">
            <Line className="h-2 w-full" /><Line className="h-2 w-2/3" />
            <div className="flex min-h-9 items-center justify-between gap-2"><span className="text-lg font-bold leading-none">₹999</span>{logo('product card', 'h-8 w-[30%] max-w-16 shrink-0 object-contain object-right')}</div>
          </div>
        </div>
      </Spot>
      {/* StorefrontBrowseNav, .catalog-brand-mark */}
      <Spot label="Shop by Brand menu">
        <div className="flex min-h-[58px] w-full min-w-0 items-center gap-[9px] rounded-lg bg-[var(--store-surface)] px-2">
          <span className="h-[30px] w-[50px] shrink-0 rounded-[5px] bg-white p-[3px]">{logo('brand menu', 'h-full w-full object-contain')}</span>
          <span className="min-w-0 truncate text-[15px] font-medium">{name}</span>
        </div>
      </Spot>
      {/* ProductDetailPage, .product-brand-logo */}
      <Spot label="Product page">
        <div className="flex min-w-[70px] items-center justify-center rounded-lg border border-[var(--store-border)] bg-[var(--store-surface)] px-3 py-1.5">{logo('product page', `max-h-12 max-w-24 object-contain ${theme === 'Dark' ? 'rounded-[5px] bg-white p-[3px]' : ''}`)}</div>
      </Spot>
    </div>
  </section>;
}
