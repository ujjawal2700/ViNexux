import { categoryTypeOf } from '../../../../shared/categoryHierarchy.js';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Table from '../../components/ui/Table';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import SearchInput from '../../components/ui/SearchInput';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import FormField from '../../components/ui/FormField';
import FormError from '../../components/ui/FormError';
import { StatusBadge } from '../../components/ui/Badge';
import Skeleton from '../../components/ui/Skeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import Toast from '../../components/ui/Toast';
import Pagination from '../../components/ui/Pagination';
import CategoryIconUpload from '../../components/admin/CategoryIconUpload';
import HeaderCategoryIcon from '../../components/navigation/HeaderCategoryIcon';
import { Plus, Edit2, Trash2, GitBranch, Search, Layers, FolderTree, Info, Lock, RotateCcw } from 'lucide-react';
import { slugify, cleanCategorySlug, generateUniqueCategorySlug } from '../../utils/categoryUrls';

/**
 * Dedicated Sub Category Management Page (Tier 3 Categories - Optional)
 * Under Main Categories
 */
const AdminSubCategoriesPage = () => {
  const nameInputRef = useRef(null);
  const [allCategories, setAllCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [headerFilter, setHeaderFilter] = useState('');
  const [mainFilter, setMainFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    parentId: '',
    image: '',
    icon: '',
    description: '',
    isActive: true,
    sortOrder: 0,
    filterDefinitions: [],
  });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [categoryIconFile, setCategoryIconFile] = useState(null);
  const [categoryImageFile, setCategoryImageFile] = useState(null);
  const [formError, setFormError] = useState('');

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Toast
  const [toast, setToast] = useState(null);

  const fetchCategories = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getCategories({
        limit: 500,
        sortBy: 'sortOrder',
        sortOrder: 'asc',
      });
      setAllCategories(res.data?.categories || []);
    } catch (err) {
      console.error('Failed to load sub categories:', err);
      setError(err.response?.data?.message || 'Failed to load sub categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // 1. Header Categories (roots)
  const headerCategories = useMemo(() => {
    return allCategories.filter((c) => !c.parentId);
  }, [allCategories]);

  const headerIdsSet = useMemo(() => {
    return new Set(headerCategories.map((c) => String(c._id)));
  }, [headerCategories]);

  // 2. Main Categories: categories whose parent is in headerIdsSet
  const mainCategories = useMemo(() => {
    return allCategories.filter((cat) => {
      const pId = cat.parentId?._id || cat.parentId;
      return pId && headerIdsSet.has(String(pId)) && categoryTypeOf(cat, allCategories) === 'main';
    });
  }, [allCategories, headerIdsSet]);

  // 3. Sub Categories: categories whose parent is in mainIdsSet
  const subCategories = useMemo(() => {
    return allCategories.filter((cat) => {
      const pId = cat.parentId?._id || cat.parentId;
      return pId && categoryTypeOf(cat, allCategories) === 'sub';
    });
  }, [allCategories]);

  // Main Categories available for the selected Header Filter (for filter dropdown)
  const filteredMainOptions = useMemo(() => {
    if (!headerFilter) return mainCategories;
    return mainCategories.filter((m) => String(m.parentId?._id || m.parentId) === headerFilter);
  }, [mainCategories, headerFilter]);

  // Filtered Sub Categories
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const filteredCategories = useMemo(() => {
    return subCategories.filter((cat) => {
      const matchesSearch =
        !searchTerm.trim() ||
        cat.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        cat.slug.toLowerCase().includes(searchTerm.toLowerCase());

      const parentMainId = String(cat.parentId?._id || cat.parentId || '');
      const parentMain = mainCategories.find((m) => String(m._id) === parentMainId);
      const rootHeaderId = parentMain ? String(parentMain.parentId?._id || parentMain.parentId || '') : parentMainId;

      const matchesHeader = !headerFilter || rootHeaderId === headerFilter;
      const matchesMain = !mainFilter || parentMainId === mainFilter;

      const matchesStatus =
        statusFilter === '' ||
        (statusFilter === 'true' ? cat.isActive : !cat.isActive);

      return matchesSearch && matchesHeader && matchesMain && matchesStatus;
    });
  }, [subCategories, mainCategories, searchTerm, headerFilter, mainFilter, statusFilter]);

  const totalPages = Math.ceil(filteredCategories.length / pageSize) || 1;

  const paginatedCategories = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredCategories.slice(start, start + pageSize);
  }, [filteredCategories, page, pageSize]);

  // Reset page on filter changes
  useEffect(() => {
    setPage(1);
  }, [searchTerm, headerFilter, mainFilter, statusFilter]);

  const handleOpenCreate = () => {
    setCategoryImageFile(null);
    setCategoryIconFile(null);
    setEditingCategory(null);
    setFormData({
      name: '',
      slug: '',
      parentId: '',
      image: '',
      icon: '',
      description: '',
      isActive: true,
      sortOrder: (subCategories.length || 0) + 1,
      filterDefinitions: [],
    });
    setFormError('');
    setIsModalOpen(true);
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 120);
  };

  const handleOpenEdit = (category) => {
    setCategoryImageFile(null);
    setCategoryIconFile(null);
    setEditingCategory(category);
    setFormData({
      name: category.name || '',
      slug: cleanCategorySlug(category),
      parentId: category.parentId?._id || category.parentId || '',
      image: category.image || '',
      icon: category.icon || '',
      description: category.description || '',
      isActive: category.isActive !== undefined ? category.isActive : true,
      sortOrder: category.sortOrder || 0,
      filterDefinitions: category.filterDefinitions || [],
    });
    setFormError('');
    setIsModalOpen(true);
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 120);
  };

  const handleFormSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!formData.parentId) {
      setFormError('Please select a parent Header or Main Category for this Subcategory');
      setToast({ message: 'Please select a parent Header or Main Category.', type: 'error' });
      return;
    }
    if (!formData.name.trim()) {
      setFormError('Subcategory name is required');
      setToast({ message: 'Please enter a Subcategory Name.', type: 'error' });
      nameInputRef.current?.focus();
      return;
    }

    setFormSubmitting(true);
    setFormError('');
    try {
      const uploadedImage = categoryImageFile
        ? await adminService.uploadCategoryImage(categoryImageFile)
        : null;
      const uploadedIcon = categoryIconFile ? await adminService.uploadCategoryImage(categoryIconFile) : null;
      const computedSlug = generateUniqueCategorySlug(
        formData.name,
        formData.parentId,
        allCategories,
        editingCategory?._id
      ) || cleanCategorySlug(formData);
      const payload = {
        name: formData.name.trim(),
        slug: computedSlug,
        parentId: formData.parentId,
        categoryType: 'sub',
        image: uploadedImage?.data?.url || formData.image.trim() || undefined,
        icon: uploadedIcon?.data?.url || formData.icon || '',
        description: formData.description.trim() || undefined,
        isActive: formData.isActive,
        sortOrder: Number(formData.sortOrder) || 0,
      };

      if (editingCategory) {
        await adminService.updateCategory(editingCategory._id, payload);
        setToast({ message: `Subcategory "${formData.name}" updated successfully!`, type: 'success' });
      } else {
        await adminService.createCategory(payload);
        setToast({ message: `Subcategory "${formData.name}" created successfully!`, type: 'success' });
      }

      setIsModalOpen(false);
      fetchCategories();
    } catch (err) {
      console.error('Sub category save error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to save subcategory';
      setFormError(msg);
      setToast({ message: msg, type: 'error' });
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await adminService.deleteCategory(deleteTarget._id);
      setToast({
        message: res.message || 'Sub category deleted successfully',
        type: 'success',
      });
      setDeleteTarget(null);
      fetchCategories();
    } catch (err) {
      console.error('Delete error:', err);
      setToast({
        message: err.response?.data?.message || 'Failed to delete sub category',
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <AdminPageHeader
        title="Sub Categories"
        subtitle="Manage detailed product subcategories classified under Main Categories (Tier 3)"
        badge={`${subCategories.length} Categories`}
        action={
          <Button variant="primary" size="sm" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Sub Category
          </Button>
        }
      />

      {/* Optional Hierarchy Notification Banner */}
      <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-3 sm:px-4 flex items-center gap-3 text-xs text-amber-900 shadow-xs">
        <Info className="w-4 h-4 text-amber-600 shrink-0" />
        <span className="font-medium">
          <strong>Note:</strong> Sub Categories are <strong>optional</strong>. You can directly add and assign products inside <strong>Main Categories</strong> without creating subcategories if your catalog does not require deeper nesting.
        </span>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-gray-200 rounded-2xl p-3 sm:p-4 shadow-2xs">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          {/* Search Input on the left */}
          <div className="flex-1 min-w-[220px] max-w-md">
            <SearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search sub categories by name or slug..."
            />
          </div>

          {/* Filter Dropdowns on the right */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full xl:w-auto">
            {/* Header Category Filter */}
            <div className="w-full sm:w-48 shrink-0">
              <Select
                value={headerFilter}
                onChange={(e) => {
                  setHeaderFilter(e.target.value);
                  setMainFilter(''); // reset main filter when header changes
                }}
                options={[
                  { value: '', label: 'All Header Categories' },
                  ...headerCategories.map((h) => ({
                    value: h._id,
                    label: `Header: ${h.name}`,
                  })),
                ]}
              />
            </div>

            {/* Main Category Filter */}
            <div className="w-full sm:w-48 shrink-0">
              <Select
                value={mainFilter}
                onChange={(e) => setMainFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Main Categories' },
                  ...filteredMainOptions.map((m) => ({
                    value: m._id,
                    label: `Main: ${m.name}`,
                  })),
                ]}
              />
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-36 shrink-0">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'true', label: 'Active Only' },
                  { value: 'false', label: 'Inactive Only' },
                ]}
              />
            </div>

            {/* Reset Button */}
            {(searchTerm || headerFilter || mainFilter || statusFilter) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  setHeaderFilter('');
                  setMainFilter('');
                  setStatusFilter('');
                }}
                className="text-xs shrink-0 h-10 px-3 rounded-xl border-gray-200 text-gray-600 hover:text-[#800020] hover:border-[#800020]/30"
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Table Content */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 rounded-lg bg-card border border-border" />
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Failed to load sub categories" message={error} onRetry={fetchCategories} />
      ) : filteredCategories.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No Sub Categories found"
          description={
            headerFilter || mainFilter
              ? "No sub categories found matching your selected filters."
              : "No sub categories created yet. Click below to add a sub category."
          }
          action={
            <Button variant="primary" size="sm" onClick={handleOpenCreate}>
              <Plus className="w-4 h-4 mr-1.5" /> Add Sub Category
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>Order</Table.Head>
              <Table.Head>Sub Category Name</Table.Head>
              <Table.Head>Slug</Table.Head>
              <Table.Head>Main Category (Parent)</Table.Head>
              <Table.Head>Header Category</Table.Head>
              <Table.Head>Status</Table.Head>
              <Table.Head className="text-right">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {paginatedCategories.map((cat) => {
              const parentMain = mainCategories.find(
                (m) => m._id === (cat.parentId?._id || cat.parentId)
              );
              const rootHeader = parentMain
                ? headerCategories.find((h) => h._id === (parentMain.parentId?._id || parentMain.parentId))
                : headerCategories.find(h => h._id === (cat.parentId?._id || cat.parentId));

              return (
                <Table.Row key={cat._id}>
                  <Table.Cell className="font-mono text-xs text-muted-foreground font-bold">
                    #{cat.sortOrder || 0}
                  </Table.Cell>
                  <Table.Cell className="font-bold text-foreground text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 overflow-hidden">
                        <HeaderCategoryIcon name={cat.name} icon={cat.icon} size={22} fallback={<GitBranch className="w-4 h-4" />} />
                      </div>
                      <div>
                        <div className="font-bold text-foreground text-xs">{cat.name}</div>
                        {cat.description && (
                          <div className="text-[10px] text-muted-foreground font-normal truncate max-w-xs">
                            {cat.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <span className="font-mono text-xs text-primary font-semibold bg-primary/5 px-2 py-0.5 rounded border border-primary/20">
                      /{cleanCategorySlug(cat)}
                    </span>
                  </Table.Cell>
                  <Table.Cell>
                    {parentMain ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                        <FolderTree className="w-3 h-3" />
                        <span>{parentMain.name}</span>
                      </span>
                    ) : (
                      <span className="text-gray-400 font-mono text-xs">—</span>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    {rootHeader ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-50 text-[#800020] border border-rose-200">
                        <Layers className="w-3 h-3" />
                        <span>{rootHeader.name}</span>
                      </span>
                    ) : (
                      <span className="text-gray-400 font-mono text-xs">—</span>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <StatusBadge status={cat.isActive ? 'active' : 'inactive'} />
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleOpenEdit(cat)}
                        title="Edit Sub Category"
                        className="bg-muted/80 hover:bg-primary/20 text-foreground hover:text-primary border border-border"
                      >
                        <Edit2 className="w-4 h-4 shrink-0" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => setDeleteTarget(cat)}
                        title="Delete Sub Category"
                        className="bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-200"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                      </Button>
                    </div>
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={filteredCategories.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    )}

      {/* Add / Edit Sub Category Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCategory ? 'Edit Subcategory' : 'Create New Subcategory'}
        description="Subcategories placed directly inside a Header or Main Category (e.g. CCTV Cameras > Dome Cameras, Bullet Cameras)."
        size="xl"
        className="max-w-3xl sm:max-w-4xl"
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="button"
              onClick={handleFormSubmit}
              isLoading={formSubmitting}
            >
              {editingCategory ? 'Save Changes' : 'Create Subcategory'}
            </Button>
          </div>
        }
      >
        <form id="sub-category-form" noValidate onSubmit={handleFormSubmit} className="space-y-4 pt-1">
          <FormError message={formError} />

          <FormField
            label="Header or Main Category (Parent)"
            required
            error={formError && !formData.parentId ? 'Please select a parent Header or Main Category' : undefined}
            helperText="Choose a header directly or a main category for this subcategory."
          >
            <Select
              value={formData.parentId}
              onChange={(e) => {
                const newParentId = e.target.value;
                const autoSlug = generateUniqueCategorySlug(
                  formData.name,
                  newParentId,
                  allCategories,
                  editingCategory?._id
                );
                setFormData((prev) => ({
                  ...prev,
                  parentId: newParentId,
                  slug: autoSlug,
                }));
                if (formError) setFormError('');
              }}
              placeholder="Select a Header or Main Category..."
              options={[...headerCategories.map(h => ({ value: h._id, label: `${h.name} (directly under header)` })), ...mainCategories.map((m) => {
                const root = headerCategories.find((h) => h._id === (m.parentId?._id || m.parentId));
                return {
                  value: m._id,
                  label: `${m.name} (under ${root?.name || 'Department'})`,
                };
              })]}
            />
          </FormField>

          <FormField
            label="Subcategory Name"
            required
            error={formError && !formData.name.trim() ? 'Subcategory name is required' : undefined}
            helperText="The specific subgroup name (e.g. Dome Cameras, Bullet Cameras, PTZ Cameras)."
          >
            <input
              ref={nameInputRef}
              type="text"
              value={formData.name}
              onChange={(e) => {
                const newName = e.target.value;
                const autoSlug = generateUniqueCategorySlug(
                  newName,
                  formData.parentId,
                  allCategories,
                  editingCategory?._id
                );
                setFormData((prev) => ({
                  ...prev,
                  name: newName,
                  slug: autoSlug,
                }));
                if (formError) setFormError('');
              }}
              placeholder="e.g. Dome Cameras, Bullet Cameras, PTZ Cameras"
              className={`w-full bg-card border ${
                formError && !formData.name.trim()
                  ? 'border-rose-500 ring-1 ring-rose-500'
                  : 'border-border focus:border-primary focus:ring-1 focus:ring-primary/20'
              } rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground/70 transition-all`}
            />
          </FormField>

          {/* Web Address Link (URL Slug - Auto-Generated & Locked) */}
          <FormField
            label="Web Address Link (URL Slug - Auto-Generated)"
            hint={
              formData.slug
                ? `Storefront URL: /categories/${formData.slug}`
                : 'Automatically generated from subcategory name'
            }
          >
            <div className="relative">
              <Input
                value={formData.slug}
                readOnly
                disabled
                placeholder="auto-generated-slug"
                className="font-mono text-xs bg-muted/60 text-muted-foreground cursor-not-allowed select-none pr-9"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/70 pointer-events-none">
                <Lock className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground/80 mt-1 flex items-center gap-1">
              <Lock className="w-3 h-3 text-muted-foreground/60 inline shrink-0" />
              <span>Slug is locked and automatically managed from Subcategory Name to prevent broken URLs.</span>
            </p>
          </FormField>

          <CategoryIconUpload level="Sub" name={formData.name} icon={formData.icon} file={categoryIconFile} disabled={formSubmitting} onChange={(file, icon) => { setCategoryIconFile(file); setFormData(current => ({ ...current, icon })); }}/>

          <FormField
            label="Subcategory Photo or Banner (Optional)"
            helperText="Upload an image (PNG, JPG, WebP, SVG) or enter an external image URL."
          >
            <div className="space-y-2">
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml,.svg"
                onChange={(e) => setCategoryImageFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-gray-700 hover:file:bg-gray-200 cursor-pointer"
              />
              <Input
                value={formData.image}
                onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                placeholder="Or paste external image URL (e.g. https://...)"
              />
            </div>
          </FormField>

          <FormField
            label="Subcategory Description (Optional)"
            helperText="A brief overview of the products in this subcategory."
          >
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Brief overview of products in this subcategory..."
              rows={3}
            />
          </FormField>


          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Sort Order Position"
              helperText="Lower numbers appear first within the main category."
            >
              <Input
                type="number"
                min="0"
                value={formData.sortOrder}
                onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
              />
            </FormField>

            <FormField
              label="Website Visibility"
              helperText="Control whether this category is active and visible to shoppers."
            >
              <Select
                value={formData.isActive ? 'true' : 'false'}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.value === 'true' })}
                options={[
                  { value: 'true', label: 'Visible on Website' },
                  { value: 'false', label: 'Hidden (Draft)' },
                ]}
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Sub Category"
        message={`Are you sure you want to permanently delete sub category "${deleteTarget?.name}"? This category cannot be deleted while products use it; reassign those products first. This action cannot be undone.`}
        confirmText="Delete"
        isLoading={deleteLoading}
        variant="danger"
      />
    </div>
  );
};

export default AdminSubCategoriesPage;
