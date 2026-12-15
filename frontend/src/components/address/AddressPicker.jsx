import React, { useState, useEffect, useCallback } from 'react';
import addressService from '../../services/addressService';
import useToast from '../../hooks/useToast';
import { AddressCard } from './AddressCard';
import { AddressForm } from './AddressForm';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { Plus, MapPin } from 'lucide-react';

/**
 * Checkout-specific address selector: pick one saved address, or add a new
 * one inline (which saves it to the address book and auto-selects it).
 * When adding a new address, shows only the address form for focused entry.
 * After saving, displays all saved address cards with the new one selected.
 */
export const AddressPicker = ({ selectedAddressId, onSelect, compact = false }) => {
  const toast = useToast();
  const [addresses, setAddresses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState(null);

  const fetchAddresses = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await addressService.listAddresses();
      const list = res.data?.addresses || res.addresses || (Array.isArray(res.data) ? res.data : []);
      setAddresses(list);

      // Pre-select the default address (or the only one) if nothing is
      // selected yet - a sane starting point, not a hard requirement.
      if (!selectedAddressId && list.length > 0) {
        const defaultAddr = list.find((a) => a.isDefault) || list[0];
        onSelect(defaultAddr._id, defaultAddr);
      }
    } catch (err) {
      console.error('Failed to load saved addresses:', err);
      toast.error('Unable to load your saved addresses.');
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const handleCreate = async (data) => {
    setIsSaving(true);
    try {
      const res = await addressService.createAddress(data);
      const list = res.data?.addresses || res.addresses || (Array.isArray(res.data) ? res.data : []);
      setAddresses(list);
      setIsAdding(false);
      if (compact) setChoosing(false);
      // Auto-select the newly created address (it's the last entry returned).
      const newest = list[list.length - 1];
      if (newest) onSelect(newest._id, newest);
      toast.success('Address saved and selected.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save address.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = async data => {
    setIsSaving(true);
    try {
      const res = await addressService.updateAddress(editing._id,data);
      const list = res.data?.addresses || res.addresses || (Array.isArray(res.data) ? res.data : []);
      setAddresses(list);
      const updated = list.find(row => row._id === editing._id);
      if (updated) onSelect(updated._id,updated);
      setEditing(null);setChoosing(false);toast.success('Delivery address updated.');
    } catch(err) { toast.error(err.response?.data?.message || 'Unable to update this address.'); }
    finally { setIsSaving(false); }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  const selected = addresses.find(row => row._id === selectedAddressId);
  if (editing) return <AddressForm key={editing._id} initialValues={editing} onSubmit={handleEdit} onCancel={() => setEditing(null)} isSaving={isSaving} />;
  if (compact && selected && !choosing && !isAdding) return <div className="checkout-address-summary"><MapPin size={17}/><div><strong>Deliver to {selected.label || 'selected address'}</strong><p>{[selected.line1,selected.line2,selected.city,selected.state,selected.pincode].filter(Boolean).join(', ')}</p></div><button type="button" onClick={() => setChoosing(true)}>Edit delivery address</button></div>;

  // When adding a new address, show ONLY the clean new address form
  if (isAdding) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between pb-1 border-b border-border">
          <span className="text-xs font-bold text-foreground">Add New Delivery Address</span>
        </div>
        <AddressForm
          isSaving={isSaving}
          onCancel={() => setIsAdding(false)}
          onSubmit={handleCreate}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {addresses.length === 0 && (
        <div className="p-6 text-center bg-background rounded-xl border border-dashed border-border">
          <MapPin className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
          <p className="text-xs text-muted-foreground">
            You don't have any saved addresses yet. Add one to continue.
          </p>
        </div>
      )}

      {addresses.map((addr) => (
        <AddressCard
          key={addr._id}
          address={addr}
          selectable
          selected={selectedAddressId === addr._id}
          onSelect={() => { onSelect(addr._id, addr); if(compact) setChoosing(false); }}
        />
      ))}

      {compact && selected && <div className="checkout-address-actions"><button type="button" onClick={() => setEditing(selected)}>Edit selected address</button><button type="button" onClick={() => setChoosing(false)}>Done</button></div>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        leftIcon={<Plus className="w-3.5 h-3.5" />}
        onClick={() => setIsAdding(true)}
      >
        Add New Address
      </Button>
    </div>
  );
};

export default AddressPicker;
