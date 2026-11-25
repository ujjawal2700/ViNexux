import React, { useState, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { canVisitAdmin } from '../../../../shared/adminAccess.js';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import StatsCard from '../../components/admin/StatsCard';
import Table from '../../components/ui/Table';
import { StatusBadge } from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Skeleton from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import QuickStockUpdater from '../../components/admin/QuickStockUpdater';
import { 
  Inbox, 
  Users, 
  UserCheck, 
  Package, 
  FolderTree, 
  Clock, 
  ArrowRight,
  Sparkles,
  PackagePlus,
  ShoppingBag,
  Receipt,
} from 'lucide-react';

const AdminDashboardPage = () => {
  const { adminAccess } = useOutletContext() || {};
  const [summary, setSummary] = useState(null);
  const [recentEnquiries, setRecentEnquiries] = useState([]);
  const [pendingDealers, setPendingDealers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboardData = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [summaryRes, enquiriesRes, dealersRes] = await Promise.all([
        adminService.getDashboardSummary({ skipGlobalLoader: silent }),
        adminService.getEnquiries({ limit: 5 }, { skipGlobalLoader: silent }),
        adminService.getDealers({ status: 'pending', limit: 5 }, { skipGlobalLoader: silent }),
      ]);

      setSummary(summaryRes.data || summaryRes);
      setRecentEnquiries(enquiriesRes.data?.enquiries || []);
      setPendingDealers(dealersRes.data?.dealers || []);
    } catch (err) {
      console.error('Error fetching admin dashboard data:', err);
      if (!silent) setError(err.response?.data?.message || 'Failed to load admin dashboard overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const refresh = () => fetchDashboardData(true);
    window.addEventListener('admin-arrival-received', refresh);
    return () => window.removeEventListener('admin-arrival-received', refresh);
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <AdminPageHeader title="Admin Dashboard" subtitle="System Control Center Overview" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <AdminPageHeader title="Admin Dashboard" subtitle="System Control Center Overview" />
        <ErrorState
          title="Failed to load dashboard data"
          message={error}
          onRetry={() => fetchDashboardData()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Admin Dashboard"
        subtitle="Real-time system health, lead analytics & verification queue"
        badge="Live System"
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatsCard title="Orders" value={summary?.orders?.total || 0}
          subtext={<><span className="block">{summary?.orders?.new || 0} New WhatsApp order leads</span><Link className="font-semibold text-primary hover:underline" to="/admin/whatsapp-orders">WhatsApp ({summary?.orders?.whatsapp || 0})</Link>{' · '}<Link className="font-semibold text-primary hover:underline" to="/admin/pos?tab=sales">POS ({summary?.orders?.pos || 0})</Link></>}
          icon={ShoppingBag} color="emerald" />
        <StatsCard
          title="B2B Enquiries"
          value={summary?.enquiries?.b2b?.total || 0}
          subtext={`${summary?.enquiries?.b2b?.new || 0} New Dealer Leads`}
          icon={Inbox}
          color="crimson"
          to="/admin/enquiries/dealers"
        />
        <StatsCard
          title="B2C Enquiries"
          value={summary?.enquiries?.b2c?.total || 0}
          subtext={`${summary?.enquiries?.b2c?.new || 0} New Customer Leads`}
          icon={Inbox}
          color="purple"
          to="/admin/enquiries/customers"
        />
        <StatsCard
          title="Pending KYC Queue"
          value={summary?.dealers?.pending || 0}
          subtext={
            summary?.dealers?.pending > 0
              ? 'Awaiting your review'
              : `${summary?.dealers?.approved || 0} Verified Dealers Active`
          }
          icon={Clock}
          color="amber"
          attention={(summary?.dealers?.pending || 0) > 0}
          to="/admin/dealers?status=pending"
        />
        <StatsCard
          title="Customer Accounts"
          value={summary?.customers?.total || 0}
          subtext={`${summary?.dealers?.total || 0} Total B2B Dealer Accounts`}
          icon={UserCheck}
          color="emerald"
          to="/admin/customers"
        />
        <StatsCard
          title="Product Catalog"
          value={summary?.products?.total || 0}
          subtext={`${summary?.products?.active || 0} Active / ${summary?.categories?.active || 0} Categories`}
          icon={Package}
          color="blue"
          to="/admin/products"
        />
      </div>

      {canVisitAdmin(adminAccess, '/admin/pos') && <StatsCard
        title="POS Billing"
        value="New sale"
        subtext="Create a bill, collect payment and print an invoice"
        icon={Receipt}
        color="blue"
        to="/admin/pos"
      />}

      {/* Quick Action Bar */}
      <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-muted text-primary flex items-center justify-center font-bold">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Quick Control Actions</h4>
            <p className="text-[11px] text-muted-foreground">Direct shortcuts to critical admin workflows</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="text-xs" onClick={() => {
            document.getElementById('dashboard-stock-updater')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            document.getElementById('dashboard-stock-search')?.focus({ preventScroll: true });
          }}><PackagePlus className="w-3.5 h-3.5 mr-1.5 text-primary" /> Update Stock</Button>
          <Link to="/admin/categories">
            <Button variant="outline" size="sm" className="text-xs">
              <FolderTree className="w-3.5 h-3.5 mr-1.5 text-primary" />
              Categories
            </Button>
          </Link>
          <Link to="/admin/enquiries/customers">
            <Button variant="outline" size="sm" className="text-xs">
              <Inbox className="w-3.5 h-3.5 mr-1.5 text-primary" />
              Manage Leads
            </Button>
          </Link>
          <Link to="/admin/sessions">
            <Button variant="outline" size="sm" className="text-xs">
              <Users className="w-3.5 h-3.5 mr-1.5 text-primary" />
              Active Sessions
            </Button>
          </Link>
        </div>
      </div>

      <QuickStockUpdater />

      {/* Two Column Layout: Recent Enquiries & Pending Dealer KYC Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Enquiries */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-foreground tracking-wider uppercase flex items-center gap-2">
                <Inbox className="w-4 h-4 text-primary" />
                Recent Enquiries
              </h3>
              <p className="text-[11px] text-muted-foreground">Latest 5 leads submitted across portal</p>
            </div>
            <Link to="/admin/enquiries/customers" className="text-xs text-primary hover:text-accent font-bold flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentEnquiries.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">No recent enquiries found</p>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Lead #</Table.Head>
                  <Table.Head>Contact</Table.Head>
                  <Table.Head>Status</Table.Head>
                  <Table.Head className="text-right">Action</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {recentEnquiries.map((enq) => (
                  <Table.Row key={enq._id}>
                    <Table.Cell className="font-mono text-xs font-bold text-foreground">
                      {enq.enquiryNumber}
                    </Table.Cell>
                    <Table.Cell>
                      <div className="text-xs font-bold text-foreground">{enq.contactName}</div>
                      <div className="text-[10px] text-muted-foreground">{enq.userType}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <StatusBadge status={enq.status} />
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <Link to={`/admin/enquiries/${enq._id}`}>
                        <Button variant="ghost" size="sm" className="text-xs h-7 px-2 text-primary hover:bg-muted">
                          Inspect
                        </Button>
                      </Link>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>

        {/* Pending Dealer KYC Queue */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-foreground tracking-wider uppercase flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                Pending Dealer KYC Queue
              </h3>
              <p className="text-[11px] text-muted-foreground">Dealers awaiting document verification</p>
            </div>
            <Link to="/admin/dealers?status=pending" className="text-xs text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1">
              View Queue <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {pendingDealers.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">No pending dealer KYC applications</p>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Company</Table.Head>
                  <Table.Head>GSTIN</Table.Head>
                  <Table.Head>Status</Table.Head>
                  <Table.Head className="text-right">Action</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {pendingDealers.map((dlr) => (
                  <Table.Row key={dlr._id}>
                    <Table.Cell className="text-xs font-bold text-foreground">
                      {dlr.companyName}
                    </Table.Cell>
                    <Table.Cell className="font-mono text-[11px] text-muted-foreground">
                      {dlr.gstin || 'N/A'}
                    </Table.Cell>
                    <Table.Cell>
                      <StatusBadge status={dlr.status} />
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <Link to={`/admin/dealers/${dlr._id}`}>
                        <Button variant="outline" size="sm" className="text-xs h-7 px-2 border-border text-primary">
                          Verify
                        </Button>
                      </Link>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
