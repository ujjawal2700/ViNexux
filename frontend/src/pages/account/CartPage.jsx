import CheckoutSteps from '../../components/checkout/CheckoutSteps';
import CartOfferRewards from '../../components/products/CartOfferRewards';
import { productLineKey } from '../../../../shared/productVariants.js';
import PriceGate, { LoginToViewPrices, usePriceVisibility } from '../../components/products/PriceGate';
import { getRecentViews } from '../../utils/browsingHistory';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import cartService from '../../services/cartService';
import guestCartService from '../../services/guestCartService';
import productService from '../../services/productService';
import categoryService from '../../services/categoryService';
import useToast from '../../hooks/useToast';
import ProductCard from '../../components/products/ProductCard';
import { buildProductPath } from '../../utils/categoryUrls';
import { getAvailableStock, getMaximumCartLineQuantity, isOutOfStock } from '../../utils/inventory';
import { allowsPreferences } from '../../utils/storageConsent';
import { Skeleton } from '../../components/ui/Skeleton';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  Store,
  ChevronRight,
} from 'lucide-react';


const CartQuantityInput = ({ quantity, maximum, disabled, productName, onSave, className }) => {
  const [draft, setDraft] = useState(null);

  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={maximum}
      step={1}
      aria-label={`Quantity for ${productName || 'product'}`}
      title="Enter quantity, then press Enter or click away to save"
      value={draft ?? quantity}
      disabled={disabled}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={(event) => {
        const value = event.currentTarget.value;
        setDraft(null);
        if (value !== String(quantity)) onSave(value);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.currentTarget.value = String(quantity);
          event.currentTarget.blur();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className={`appearance-none text-center focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--store-primary)] disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield] ${className}`}
    />
  );
};

export const CartPage = () => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const pricesVisible = usePriceVisibility();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const checkoutPath = `/account/checkout-enquiry${searchParams.get('channel') === 'whatsapp' ? '?channel=whatsapp' : ''}`;
  const toast = useToast();

  const [cart, setCart] = useState(null);
  // Publish committed state after rendering; state updaters stay pure.
  useEffect(() => {
    if (cart) window.dispatchEvent(new CustomEvent('cart-updated', { detail: { cart, source: 'cart-page' } }));
  }, [cart]);
  const [selectedItemIds, setSelectedItemIds] = useState(new Set());
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [primaryHeaderCategory, setPrimaryHeaderCategory] = useState(null);
  const [allCategories, setAllCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState(null);
  // Filter valid items where product exists
  const items = useMemo(() => {
    return (cart?.items || []).filter((item) => item && (item.productId?._id || item.productId));
  }, [cart?.items]);

  // Format Currency (INR ₹)
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // 1. Fetch Cart Data
  const fetchCartData = useCallback(async () => {
    if (!isAuthenticated) {
      const guestCart = guestCartService.getCart();
      setCart(guestCart);
      setSelectedItemIds(new Set(guestCart.items.filter(item => !isOutOfStock(item.productId)).map((item) => productLineKey(item.productId, item.variantId))));
      setIsLoading(false);
      return;
    }

    try {
      const res = await cartService.getCart();
      const cartData = res?.data?.cart || res?.data || res?.cart || res;
      setCart(cartData);

      // Initialize all items as selected
      const items = cartData?.items || [];
      const ids = new Set();
      items.forEach((item) => {
        const id = productLineKey(item.productId || item._id, item.variantId);
        if (id && !isOutOfStock(item.productId)) ids.add(String(id));
      });
      let chosen = [];
      if (checkoutPath.includes('whatsapp')) { try { chosen = JSON.parse(sessionStorage.getItem('vinexus_enquiry_selected_products') || '[]'); } catch { /* Ignore stale selections. */ } }
      setSelectedItemIds(Array.isArray(chosen) && chosen.length ? new Set([...ids].filter(id => chosen.includes(id))) : ids);
    } catch (err) {
      console.error('Cart fetch error:', err);
      if (err.response?.status === 401) {
        setCart({ items: [] });
      }
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, checkoutPath]);

  // 2. Fetch Recently Viewed / Popular Products for bottom section
  useEffect(() => {
    let active = true;
    const loadRecentlyViewed = async () => {
      if (!allowsPreferences()) {
        setRecentlyViewed([]);
        return;
      }
      try {
        const results = await Promise.allSettled(getRecentViews().slice(0, 6).map(id => productService.getProductById(id)));
        const stored = results.filter(result => result.status === 'fulfilled').map(result => result.value.data?.product || result.value.data || result.value.product).filter(product => product?._id && product.isActive !== false);
        if (stored.length >= 6) {
          if (active) setRecentlyViewed(stored.slice(0, 6));
          return;
        }

        // Fetch top featured / popular products as fallback / supplement
        const res = await productService.getProducts({ limit: 12, isActive: true, includeFacets: false });
        const list = res.data?.products || res.products || [];

        // Merge stored with fetched
        const merged = [...stored];
        list.forEach((p) => {
          if (!merged.some((m) => String(m._id) === String(p._id))) {
            merged.push(p);
          }
        });
        if (active) setRecentlyViewed(merged.slice(0, 6));
      } catch (err) {
        console.warn('Could not load recently viewed products:', err);
      }
    };

    loadRecentlyViewed();
    window.addEventListener('storage-choices-updated', loadRecentlyViewed);
    return () => {
      active = false;
      window.removeEventListener('storage-choices-updated', loadRecentlyViewed);
    };
  }, []);

  // 3. Load Category Tree to map categories across levels (Header -> Main -> Sub)
  useEffect(() => {
    let active = true;
    categoryService.getCategoryTree()
      .then((res) => {
        if (active) {
          setAllCategories(res.data?.categories || res.categories || []);
        }
      })
      .catch((err) => console.warn('Could not load categories for cart recommendations:', err));
    return () => { active = false; };
  }, []);

  // 4. Fetch Similar Products based on Header, Main, and Sub categories of cart items (Max 10)
  useEffect(() => {
    if (!items.length) {
      setSimilarProducts([]);
      setPrimaryHeaderCategory(null);
      return;
    }

    let active = true;
    setSimilarLoading(true);

    const loadSimilarProducts = async () => {
      try {
        const cartProductIds = new Set(
          items.filter(i => !isOutOfStock(i.productId)).map((i) => productLineKey(i.productId || i._id, i.variantId))
        );

        const cartCatIds = new Set();
        items.forEach((item) => {
          const p = item.productId || {};
          const cId = p.categoryId?._id || p.categoryId;
          if (cId) cartCatIds.add(String(cId));
        });

        const subCatIds = new Set();
        const mainCatIds = new Set();
        const rootCatMap = new Map();

        cartCatIds.forEach((cId) => {
          const cat = allCategories.find((c) => String(c._id) === cId);
          if (!cat) return;

          let curr = cat;
          const path = [curr];
          const visited = new Set([String(curr._id)]);

          while (curr.parentId) {
            const pId = String(curr.parentId?._id || curr.parentId);
            if (visited.has(pId)) break;
            visited.add(pId);
            const parent = allCategories.find((c) => String(c._id) === pId);
            if (parent) {
              path.unshift(parent);
              curr = parent;
            } else {
              break;
            }
          }

          const root = path[0];
          if (root) {
            rootCatMap.set(String(root._id), root);
          }

          if (path.length >= 3) {
            // [Header/Root, Main, Sub]
            subCatIds.add(String(path[2]._id));
            mainCatIds.add(String(path[1]._id));
          } else if (path.length === 2) {
            // [Header/Root, Main]
            mainCatIds.add(String(path[1]._id));
          }
        });

        // Resolve primary header category (from first cart item, or first resolved root)
        const firstCartItem = items[0]?.productId || {};
        const firstCId = String(firstCartItem.categoryId?._id || firstCartItem.categoryId || '');
        let targetRoot = null;

        if (firstCId) {
          let curr = allCategories.find((c) => String(c._id) === firstCId);
          const visited = new Set();
          while (curr && curr.parentId && !visited.has(String(curr._id))) {
            visited.add(String(curr._id));
            const pId = String(curr.parentId?._id || curr.parentId);
            curr = allCategories.find((c) => String(c._id) === pId);
          }
          if (curr) targetRoot = curr;
        }

        if (!targetRoot && rootCatMap.size > 0) {
          targetRoot = Array.from(rootCatMap.values())[0];
        }

        if (active) {
          setPrimaryHeaderCategory(targetRoot || null);
        }

        // Fetch candidate products from backend for root categories
        const rootIds = Array.from(rootCatMap.keys());
        const targetIds = rootIds.length > 0 ? rootIds.slice(0, 2) : (targetRoot?._id ? [targetRoot._id] : []);

        let candidateList = [];
        if (targetIds.length > 0) {
          const fetchPromises = targetIds.map((id) =>
            productService.getProducts({ categoryId: id, limit: 25, isActive: true, includeFacets: false })
              .then((res) => res.data?.products || res.products || [])
              .catch(() => [])
          );
          const results = await Promise.all(fetchPromises);
          const merged = [];
          const seen = new Set();
          results.flat().forEach((p) => {
            if (p?._id && !seen.has(String(p._id))) {
              seen.add(String(p._id));
              merged.push(p);
            }
          });
          candidateList = merged;
        } else {
          const res = await productService.getProducts({ limit: 25, isActive: true, includeFacets: false });
          candidateList = res.data?.products || res.products || [];
        }

        // Score products: subcategory match (+30), main category match (+20), header category match (+10)
        const scored = candidateList
          .filter((p) => !cartProductIds.has(String(p._id)))
          .map((p) => {
            const pCatId = String(p.categoryId?._id || p.categoryId || '');
            let score = 10;
            if (subCatIds.has(pCatId)) {
              score = 30; // exact same subcategory
            } else if (mainCatIds.has(pCatId)) {
              score = 20; // same main category
            }
            return { product: p, score };
          });

        scored.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return new Date(b.product.createdAt || 0) - new Date(a.product.createdAt || 0);
        });

        // Limit strictly to max 10 products
        const top10 = scored.slice(0, 10).map((s) => s.product);

        if (active) {
          setSimilarProducts(top10);
        }
      } catch (err) {
        console.warn('Failed to load similar products for cart:', err);
        if (active) setSimilarProducts([]);
      } finally {
        if (active) setSimilarLoading(false);
      }
    };

    loadSimilarProducts();
    return () => { active = false; };
  }, [items, allCategories]);

  // 4. Initial fetch & listen to live cart-updated events
  useEffect(() => {
    fetchCartData();
    const handleCartUpdated = (e) => {
      // Ignore self-dispatched events to prevent stale background refetches during quantity updates
      if (e?.detail?.source === 'cart-page') return;
      if (e?.detail?.cart) {
        setCart(e.detail.cart);
        return;
      }
      fetchCartData();
    };
    window.addEventListener('cart-updated', handleCartUpdated);
    return () => window.removeEventListener('cart-updated', handleCartUpdated);
  }, [fetchCartData]);

  // Checkbox Selection Handlers
  const isAllSelected = items.length > 0 && items.every((i) => {
    const id = productLineKey(i.productId || i._id, i.variantId);
    return selectedItemIds.has(id);
  });

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItemIds(new Set());
    } else {
      const allIds = new Set(
        items.filter(i => !isOutOfStock(i.productId)).map((i) => productLineKey(i.productId || i._id, i.variantId))
      );
      setSelectedItemIds(allIds);
    }
  };

  const handleToggleSelectItem = (id) => {
    const strId = String(id);
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(strId)) {
        next.delete(strId);
      } else {
        next.add(strId);
      }
      return next;
    });
  };

  // Update Item Quantity (Optimistic + Broadcast)
  const handleUpdateQuantity = async (productId, newQuantity, product) => {
    if (!/^\d+$/.test(String(newQuantity)) || !Number.isSafeInteger(Number(newQuantity)) || Number(newQuantity) < 1) {
      toast.warning('Please enter a whole number of at least 1.');
      return;
    }
    newQuantity = Number(newQuantity);
    if (!productId) return;
    const maxAllowed = getMaximumCartLineQuantity(product, cart?.items || [], String(productId).split(':')[1]);
    if (newQuantity > maxAllowed) {
      toast.warning('The quantity limit for this enquiry has been reached.');
      return;
    }
    const availableStock = getAvailableStock(product);
    if (availableStock !== null && availableStock > 0 && newQuantity > availableStock) {
      toast.warning('The quantity limit for this enquiry has been reached.');
      return;
    }
    try {
      setUpdatingItemId(productId);

      // Instant optimistic UI update (0ms latency)
      setCart((prev) => {
        if (!prev) return prev;
        const updatedItems = (prev.items || []).map((item) => {
          const id = productLineKey(item.productId || item._id, item.variantId);
          if (String(id) === String(productId)) {
            return { ...item, quantity: newQuantity };
          }
          return item;
        });
        const nextCart = { ...prev, items: updatedItems };

        return nextCart;
      });

      const res = isAuthenticated ? await cartService.updateItemQuantity(productId, newQuantity) : guestCartService.updateItem(productId, newQuantity);
      const updatedCart = isAuthenticated ? (res.data?.cart || res.data || res.cart || res) : res;
      if (updatedCart) {
        setCart(updatedCart);

      }
    } catch (err) {
      console.error('Update item quantity error:', err);
      toast.error('Failed to update item quantity.');
      fetchCartData();
    } finally {
      setUpdatingItemId(null);
    }
  };

  // Remove Item from Cart (Optimistic + Broadcast)
  const handleRemoveItem = async (productId, productName) => {
    if (!productId) return;
    try {
      setUpdatingItemId(productId);

      // Instant optimistic UI update (0ms latency)
      setCart((prev) => {
        if (!prev) return prev;
        const remaining = (prev.items || []).filter((item) => {
          const id = productLineKey(item.productId || item._id, item.variantId);
          return String(id) !== String(productId);
        });
        const nextCart = { ...prev, items: remaining };

        return nextCart;
      });

      setSelectedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(String(productId));
        return next;
      });

      const res = isAuthenticated ? await cartService.removeItem(productId) : guestCartService.removeItem(productId);
      const updatedCart = isAuthenticated ? (res?.data?.cart || res?.data || res?.cart || res) : res;
      if (updatedCart) {
        setCart(updatedCart);

      }
      toast.success(productName ? `Removed "${productName}" from cart` : 'Item removed');
    } catch (err) {
      console.error('Remove item error:', err);
      toast.error('Failed to remove item from cart.');
      fetchCartData();
    } finally {
      setUpdatingItemId(null);
    }
  };

  // Calculations for Order Summary based ONLY on selected items
  const { subtotal, grandTotal, selectedCount } = useMemo(() => {
    let sub = 0;
    let count = 0;

    items.forEach((item) => {
      const prod = item.productId || {};
      const id = productLineKey(prod._id || item.productId || item._id, item.variantId);
      if (!selectedItemIds.has(id) || isOutOfStock(prod)) return;

      const unitPrice =
        item.priceSnapshot !== undefined
          ? item.priceSnapshot
          : (prod.standardPrice || prod.price || 0);
      const qty = item.quantity || 1;

      sub += unitPrice * qty;
      count += qty;
    });

    const grand = Math.max(0, sub);
    return {
      subtotal: sub,
      grandTotal: grand,
      selectedCount: count,
    };
  }, [items, selectedItemIds]);

  const selectedLineCount = items.filter((item) => {
    const product = item.productId || {};
    return selectedItemIds.has(productLineKey(product._id || item.productId || item._id, item.variantId));
  }).length;

  const hasUnavailableSelection = items.some(item => isOutOfStock(item.productId) && selectedItemIds.has(productLineKey(item.productId, item.variantId)));

  // Proceed to Checkout Handler
  const handleProceedCheckout = () => {
    if (hasUnavailableSelection) { toast.warning('Remove unavailable products from your selection. Send an availability enquiry from the product page.'); return; }
    if (selectedItemIds.size === 0) {
      toast.warning('Please select at least one product to checkout.');
      return;
    }
    if (!isAuthenticated) {
      toast.info('Please sign up or log in to send your enquiry. Your cart will be kept.');
      navigate('/login', { state: { from: { pathname: '/account/checkout-enquiry' } } });
      return;
    }
    sessionStorage.setItem('vinexus_enquiry_selected_products', JSON.stringify([...selectedItemIds]));
    navigate(checkoutPath);
  };

  if (!isAuthenticated && !authLoading) {
    return (
      <section className="storefront-container px-4 py-12 sm:py-20">
        <div className="mx-auto max-w-md rounded-xl border border-[var(--store-border)] bg-[var(--store-surface)] p-6 text-center shadow-sm sm:p-8">
          <ShoppingCart className="mx-auto mb-4 h-10 w-10 text-[var(--store-muted)]" aria-hidden="true" />
          <h1 className="text-xl font-bold text-[var(--store-text)]">Login to access your cart</h1>
          <p className="mb-5 mt-2 text-sm text-[var(--store-muted)]">Sign in to view prices and add products to your cart.</p>
          <LoginToViewPrices />
          <Link to="/products" className="mt-4 block text-sm font-medium text-[var(--store-muted)] hover:underline">Continue browsing</Link>
        </div>
      </section>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 2xl:px-12 py-8 space-y-6 bg-white min-h-screen">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`cart-studio storefront-container px-3 sm:px-6 lg:px-8 2xl:px-12 py-6 space-y-8 bg-white text-gray-900 min-h-screen ${items.length ? 'pb-24 md:pb-6' : ''}`}>

      <CheckoutSteps step={1} />
      <div className="checkout-page-title"><div><p className="checkout-eyebrow">CHOSEN BY YOU</p><h1>My Cart</h1><p>{items.length} {items.length === 1 ? 'item' : 'items'} · Review your selection before checkout.</p></div><Link to="/products">Continue shopping<ArrowRight size={14} /></Link></div>

      {/* 2. CART CONTENT (Table Format + Order Summary) */}
      {items.length === 0 ? (
        <div className="py-16 text-center bg-gray-50/50 rounded-2xl border border-gray-200 p-8 space-y-4 max-w-xl mx-auto">
          <div className="w-16 h-16 rounded-full bg-[#420b45]/10 flex items-center justify-center mx-auto text-[#420b45]">
            <ShoppingCart className="w-8 h-8 stroke-[1.5]" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Your cart is empty</h2>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Browse our computer hardware, laptops, cameras and accessories catalog to add items.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--store-primary)] text-white text-xs font-bold uppercase tracking-wider hover:bg-[var(--store-primary-hover)] transition-all shadow-xs"
            >
              <Store className="w-4 h-4" /> Continue Shopping
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">

          {/* ========================================================
              LEFT COLUMN: PRODUCTS TABLE WITH CHECKBOXES (Matching Mega Jaipur)
             ======================================================== */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <div className="cart-products bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
              <div className="space-y-3 p-3">
                <label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs font-semibold text-gray-800">
                  <input type="checkbox" checked={selectedLineCount === items.length} onChange={handleToggleSelectAll} className="h-4 w-4 accent-[var(--store-primary)]" />
                  <span className="flex-1">Select all items</span>
                  <span className="text-gray-500">{selectedLineCount}/{items.length}</span>
                </label>
                {items.map((item) => {
                  const prod = item.productId || {};
                  const prodId = productLineKey(prod._id || item.productId || item._id, item.variantId);
                  const unitPrice = item.priceSnapshot !== undefined ? item.priceSnapshot : (prod.standardPrice || prod.price || 0);
                  const availableStock = getAvailableStock(prod);
                  const maxAllowedQty = getMaximumCartLineQuantity(prod, cart?.items || [], item.variantId);
                  const currentQty = item.quantity || 1;
                  const isAtLimit = currentQty >= maxAllowedQty || (availableStock !== null && availableStock > 0 && currentQty >= availableStock);
                  const imgUrl = prod.images?.[0]?.url || prod.image || '';
                  return (
                    <div key={prodId} data-cart-item={prodId} className={`cart-product cart-product-row ${selectedItemIds.has(prodId) ? '' : 'opacity-60'}`}>
                      <input type="checkbox" disabled={isOutOfStock(prod)} aria-label={`Select ${prod.name || 'product'}`} checked={selectedItemIds.has(prodId)} onChange={() => handleToggleSelectItem(prodId)} className="cart-row-select" />
                      <Link to={buildProductPath(prod)} className="cart-row-image">{imgUrl ? <img loading="lazy" decoding="async" src={imgUrl} alt={prod.name || 'Product'} /> : <span>No image</span>}</Link>
                      <div className="cart-row-name"><Link to={buildProductPath(prod)} title={prod.name}>{prod.name || 'VI Nexus Product'}</Link>{isOutOfStock(prod) && <Link to={buildProductPath(prod)} className="cart-row-unavailable">Out of stock · Enquire about availability</Link>}</div>
                      <span className="cart-row-price"><PriceGate>{formatCurrency(unitPrice)}</PriceGate>{pricesVisible && <small>each</small>}</span>
                      <div className="cart-row-quantity"><div className="cart-quantity-control">
                        <button type="button" onClick={() => handleUpdateQuantity(prodId,(item.quantity || 1)-1,prod)} disabled={(item.quantity || 1)<=1 || updatingItemId===prodId} aria-label="Decrease quantity"><Minus size={13}/></button>
                        <CartQuantityInput quantity={item.quantity || 1} maximum={maxAllowedQty} disabled={updatingItemId===prodId} productName={prod.name} onSave={value => handleUpdateQuantity(prodId,value,prod)} className="cart-row-quantity-input" />
                        <button type="button" onClick={() => handleUpdateQuantity(prodId,(item.quantity || 1)+1,prod)} disabled={updatingItemId===prodId || isAtLimit} aria-label="Increase quantity"><Plus size={13}/></button>
                      </div>{isAtLimit && <small title="Maximum quantity reached">Max quantity</small>}</div>
                      <span className="cart-row-total"><PriceGate>{formatCurrency(unitPrice*(item.quantity || 1))}</PriceGate></span>
                      <button type="button" onClick={() => handleRemoveItem(prodId,prod.name)} disabled={updatingItemId===prodId} aria-label={`Remove ${prod.name || 'product'}`} className="cart-row-remove"><Trash2 size={15}/></button>
                    </div>
                  );
                })}
              </div>

            </div>

            <CartOfferRewards items={items.filter(item => selectedItemIds.has(productLineKey(item.productId, item.variantId)))} />


          </div>

          {/* ========================================================
              RIGHT COLUMN: ORDER SUMMARY CARD (Matching Reference Image)
             ======================================================== */}
          <div className="cart-summary min-w-0 lg:col-span-4 space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-2xs space-y-4 text-left">
              <h2 className="text-base font-semibold text-[#420b45] tracking-tight">
                Order Summary
              </h2>

              <PriceGate>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-gray-600">
                  <span className="uppercase font-medium">SUBTOTAL ({selectedCount} ITEM{selectedCount === 1 ? '' : 'S'})</span>
                  <span className="font-bold text-gray-900"><PriceGate>{formatCurrency(subtotal)}</PriceGate></span>
                </div>


              </div>

              <div className="border-t border-gray-200 pt-3 flex items-baseline justify-between">
                <span className="text-sm font-semibold text-gray-900">Product total</span>
                <span className="text-xl sm:text-2xl font-bold text-[var(--store-primary)]">
                  <PriceGate>{formatCurrency(grandTotal)}</PriceGate>
                </span>
              </div>

              </PriceGate>
              {/* Primary cart actions */}
              <div className="space-y-2.5 pt-2">
                <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                  Orders placed before 5:00 pm IST are dispatched the same day. Orders placed at or after 5:00 pm IST are dispatched the next day only for out of kota addresses.
                </p>
                <button type="button" onClick={handleProceedCheckout} disabled={selectedCount === 0 || hasUnavailableSelection} className="cart-continue"><span>Continue to checkout</span><ArrowRight size={16} /></button>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-500 font-medium pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 stroke-[2]" />
                <span>Choose delivery and payment in the next step</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SIMILAR PRODUCTS SECTION (Same Header, Main & Sub Category - Max 10)
         ======================================================== */}
      {items.length > 0 && (similarLoading || similarProducts.length > 0) && (
        <div className="space-y-4 pt-10 border-t border-gray-200 text-left">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#420b45] tracking-tight">
                Similar Products{primaryHeaderCategory?.name ? ` in ${primaryHeaderCategory.name}` : ''}
              </h2>
              <p className="text-xs text-gray-500">
                Products from the same category you can add directly to your order
              </p>
            </div>
            <Link
              to={primaryHeaderCategory?.slug ? `/${primaryHeaderCategory.slug}` : '/products'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[var(--store-primary)] bg-white text-xs sm:text-sm font-semibold text-[var(--store-primary)] hover:bg-[var(--store-primary)] hover:text-white shadow-2xs transition-all cursor-pointer"
            >
              <span>View All Products</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {similarLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-64 rounded-md" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {similarProducts.map((prod) => (
                <ProductCard
                  key={prod._id}
                  product={prod}
                  onCartUpdated={fetchCartData}
                  className="bg-white border-gray-200 shadow-2xs hover:shadow-md transition-shadow"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          3. RECENTLY VIEWED SECTION (Matching Reference Image)
         ======================================================== */}
      {recentlyViewed.length > 0 && (
        <div className="space-y-4 pt-10 border-t border-gray-200 text-left">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-[#420b45] tracking-tight">
              Recently Viewed
            </h2>
            <Link
              to="/"
              className="text-xs font-semibold text-[var(--store-primary)] hover:underline flex items-center gap-1"
            >
              See all products <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
            {recentlyViewed.map((prod) => (
              <ProductCard
                key={prod._id}
                product={prod}
                className="bg-white border-gray-200 shadow-2xs hover:shadow-md transition-shadow"
              />
            ))}
          </div>
        </div>
      )}

      {items.length > 0 && <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-6px_20px_rgba(0,0,0,0.08)] md:hidden">
        <div className="min-w-0 flex-1"><p className="text-[10px] text-gray-600">TOTAL ({selectedCount} ITEMS)</p><p className="truncate text-base font-bold text-[var(--store-primary)]"><PriceGate>{formatCurrency(grandTotal)}</PriceGate></p></div>
        <button type="button" onClick={handleProceedCheckout} disabled={selectedCount === 0} className="min-h-10 rounded-md bg-[var(--store-primary)] px-4 text-xs font-bold text-white disabled:opacity-50">Continue to checkout</button>
      </div>}

      {/* 4. FOOTER is rendered automatically by PublicLayout below this main container */}
    </div>
  );
};

export default CartPage;
