import {useContext} from 'react';
import {ProductSchemesContext} from '../context/productSchemesStore';
import {offerIsLive,offerProductEligible} from '../../../shared/offerRewards.js';
export const useProductSchemes=product=>useContext(ProductSchemesContext).filter(offer=>product&&offerIsLive(offer)&&offerProductEligible(offer,product));
