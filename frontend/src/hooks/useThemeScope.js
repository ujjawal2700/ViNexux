import { useContext } from 'react';
import { StorefrontScopeContext } from '../context/seasonalThemeStore';
// Portals opened from the storefront keep its colours; admin portals do not.
export const useThemeScope = () => ({ inStorefront: useContext(StorefrontScopeContext) });
